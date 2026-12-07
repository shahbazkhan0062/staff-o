<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\{User, Customer, Contractor, Staff, Document, DocumentCategory, Questionnaire};
use App\Services\InductionAssignmentService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{Hash, DB, Log};
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use App\Mail\StaffOnboardingMail;
use Carbon\Carbon;
use Exception;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string',
            'email' => 'required|email|unique:users',
            'password' => 'required|confirmed|min:6',
            'phone' => 'nullable',
            'user_type' => 'required|string',
        ]);

        if($data['user_type'] == 'staff'){
            $capitalUser = User::where('id', 1)->where('user_type', 'contractor')
            ->where('name', 'Capital Security')
            ->firstOrFail();
        }else{
            $capitalUser = null;
        }

        $otp = rand(100000, 999999);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'user_type' => $data['user_type'],
            'is_active' => 0,
            'user_id' => $capitalUser->id ?? $capitalUser,
            'phone' => $data['phone'] ?? null,
            'phone_otp' => $otp,
            'agora_uid' => rand(100000, 999999),
            'is_online' => false,
            'last_seen' => now(),
            'phone_verified' => 0,
            'email_verified' => 0
        ]);


        $user->staffo_id = 'STAFO' . $user->id;
        $user->save();

        //  if (!empty($user->phone)) {
        //     try {

        //         $response = $this->sendOTP($user->phone, $otp);

        //         if (!$response) {
        //             Log::warning("SMS failed for guard #{$user->id}", [
        //                 'phone' => $user->phone,
        //             ]);
        //         } else {
        //             Log::info("OTP SMS sent successfully", [
        //                 'guard_id' => $user->id,
        //                 'phone'    => $user->phone,
        //                 'response' => $response,
        //             ]);
        //         }

        //     } catch (\Throwable $e) {
        //         Log::error("SMS exception for guard #{$user->id}", [
        //             'guard_id' => $user->id,
        //             'phone'    => $user->phone,
        //             'error'    => $e->getMessage(),
        //         ]);
        //     }
        // }

        $this->EmailVerify($request->email);

        // Notify internal admins whenever a new account is created, regardless
        // of user_type, so they always see name/email/phone for new signups.
        $this->notifyAdminsNewRegistration($user);

        // NEW — outbound welcome call (separate Retell voice agent from the
        // support chat agent). Short delay just so it doesn't fire before
        // this request has even finished — the agent asks for state itself
        // on the call, so there's no need to wait for it to be set here.
        // if (in_array($data['user_type'], ['customer', 'contractor'], true)) {
        //     \App\Jobs\TriggerWelcomeCallJob::dispatch($user->id)
        //         ->delay(now()->addMinutes((int) config('services.retell.welcome_call_delay_minutes', 2)));
        // }

        if($data['user_type'] == 'customer'){
            Customer::create([
                'user_id' => $user->id,
                'phone' => $data['phone'] ?? null,
            ]);
        }elseif($data['user_type'] == 'contractor'){
            Contractor::create([
                'user_id' => $user->id,
                'company_name' => $request->company_name,
                'registration_number' => $request->registration_number ?? null,
                'phone' => $request->phone ?? null,
            ]);

            // $document_categories = DocumentCategory::where('document_category', 'contractor_document')->first();

            // foreach (json_decode($document_categories->document_type) as $key => $value) {

            //     $guard_documents = new Document();
            //     $guard_documents->user_id = $user->id;
            //     $guard_documents->document_category = ($document_categories->document_category != '' ? $document_categories->document_category : 'other');
            //     $guard_documents->document_type = $key;
            //     $guard_documents->document_name = $value;
            //     $guard_documents->save();
            // }

            // Resource partners get the inductions authored for that audience.
            InductionAssignmentService::assignToUser($user->id, 'contractor');

            return response()->json([
                'token' => $user->createToken('api')->plainTextToken,
                'user' => $user
            ], 201);
        }else{
            $staff = Staff::create([
                'user_id' => $user->id,
                'profile_image' => $profileImagePath ?? $data['profile_image'] ?? null,
                'gender' => $data['gender'] ?? null,
                'phone' => $data['phone'] ?? null,
                'dob' => $data['dob'] ?? null
            ]);

            // Only inductions authored for the "staff" audience get assigned here.
            InductionAssignmentService::assignToUser($user->id, 'staff');

            return response()->json([
                'message' => 'Staff registered under Capital Security',
                'data' => [
                    'user' => $user,
                    'staff' => $staff,
                ],
                'token' => $user->createToken('api')->plainTextToken,
            ], 201);
        }

        return response()->json([
            'token' => $user->createToken('api')->plainTextToken,
            'user' => $user
        ], 201);
    }

    public function sendOTP($phone, $otp)
    {
        if (empty($phone)) {
            Log::error('OTP Error: Phone is null');
            return false;
        }

        $phone = $this->formatPhone($phone);
        $message = "{$otp} is your Staffoo OTP. Enter the code on Staffoo to verify your phone number.";
        $sendSmS = send_sms($phone, $message);

        return $sendSmS;
    }

    // ─── Resend OTP ────────────────────────────────────────────────────

 public function resendOtp(Request $request)
    {
        $user = User::where('id', $request->id)->first();

        if (!$user) {
            return response()->json(['message' => 'User not found'], 404);
        }

        if ($user->phone == $request->phone && $user->phone_verified == 1) {
            return response()->json(['message' => 'Phone already verified'], 400);
        }

        $otp = rand(100000, 999999);

        $user->update([
            'phone_otp'            => $otp,
        ]);

        $sent = $this->sendOTP($request->phone, $otp);

        if (!$sent) {
            return response()->json(['success' => false, 'message' => 'Failed to send OTP, try again'], 500);
        }

        return response()->json(['success' => true, 'message' => 'OTP resent successfully']);
    }

    // ─── Verify Phone ──────────────────────────────────────────────────

    public function verifyPhone(Request $request)
    {
        $request->validate([
            'phone' => 'required|string',
            'otp'   => 'required|string',
        ]);

        $user = User::where('id', $request->id)->first();

        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        // if ($user->phone_verified == 1) {
        //     return response()->json(['success' => false, 'message' => 'Phone already verified'], 200);
        // }

        // Check OTP expiry first
        // if (!$user->phone_otp_expires_at || now()->gt($user->phone_otp_expires_at)) {
        //     return response()->json([
        //         'message' => 'OTP expired, please request a new one',
        //     ], 400);
        // }

        // Then check OTP value
        if ($user->phone_otp != $request->otp) {
            return response()->json(['success' => false, 'message' => 'Invalid OTP'], 400);
        }

        // Update user table
        $user->update([
            'phone_verified' => 1,
            'phone_otp'      => null,
            'phone'          => $request->phone,
        ]);

        $this->updatePhoneByUserType($user, $request->phone);

        return response()->json(['success' => true, 'code' => 200, 'message' => 'Phone verified successfully']);
    }

    /**
     * Update phone number in the corresponding table based on user type.
     */
    private function updatePhoneByUserType(User $user, string $phone): void
    {
        // Adjust the user_type field name/value as per your application
        // e.g. $user->user_type could be 'staff', 'contractor', 'customer'
        $userType = $user->user_type ?? $user->type ?? null;

        switch ($userType) {
            case 'staff':
                Staff::where('user_id', $user->id)->update(['phone' => $phone]);
                break;

            case 'contractor':
                Contractor::where('user_id', $user->id)->update(['phone' => $phone]);
                break;

            case 'customer':
                Customer::where('user_id', $user->id)->update(['phone' => $phone]);
                break;
        }
    }

    // ─── Format Phone ──────────────────────────────────────────────────

    protected function formatPhone(string $phone): string
    {
        // Remove spaces, dashes, parentheses
        $phone = preg_replace('/[\s\-\(\)]/', '', $phone);

        // Australian numbers: 04xx → +614xx
        if (str_starts_with($phone, '04')) {
            return '+61' . substr($phone, 1);
        }

        // Already has country code
        if (str_starts_with($phone, '+')) {
            return $phone;
        }

        // Default: prepend + if looks like it has country code already
        return '+' . ltrim($phone, '0');
    }

    public function EmailVerify($email)
   {
        $guard = User::where('email', $email)->first();
        if($guard){
            $otp = Str::random(6);
            $guard->email_otp = $otp;
            $guard->save();
            $this->isEmailVarifay($guard->email, $guard->user_type, $otp);
        }
    }


     function isEmailVarifay($email, $userType, $token){

        if($userType == 'staff'){
           $title = "Staff Verify Email";
        }elseif($userType == 'contractor'){
          $title = "Resource Partner Verify Email";
        }elseif($userType == 'customer'){
          $title = "Client";
        }else{
          $title = "User";
        }
        $data = [
            'token' => $token,
            'email' => $email,
            'title' => $title,
            'userType' => $userType
        ];

        Mail::send('emails.isEmailVerify', $data, function($token)use($data){
            $token->from('no-reply@staffoo.com.au', 'STAFFOO')
            ->to($data['email']);
            $token->subject($data['title']);
        });
    }

    /**
     * Notify internal admins whenever a new user registers, so they
     * always see the new user's name/email/phone/type straight away.
     * Uses the resources/views/emails/new-registration-admin.blade.php
     * template (logo header + footer).
     */
    private function notifyAdminsNewRegistration(User $user): void
    {
        $adminEmails = ["Amrit.Arora@Staffoo.com.au", "skumraa@staffoo.com.au", "shahbazkhan062@gmail.com","abdulsamad.idenbrid@gmail.com"];

        $subject = 'New Registration on Staffoo - ' . ucfirst($user->user_type ?? 'user');

        $data = [
            'name'         => $user->name,
            'email'        => $user->email,
            'phone'        => $user->phone ?? 'N/A',
            'userType'     => $user->user_type ?? 'N/A',
            'registeredAt' => now()->format('Y-m-d H:i:s'),
        ];

        try {
            Mail::send('emails.new-registration-admin', $data, function ($message) use ($adminEmails, $subject) {
                $message->from('no-reply@staffoo.com.au', 'STAFFOO')
                    ->to($adminEmails)
                    ->subject($subject);
            });
        } catch (\Throwable $e) {
            Log::error('[AuthController] admin new-registration email failed: ' . $e->getMessage());
        }
    }

    public function EmailVerification($email, $token)
    {
        $user = User::where('email', $email)->first();

        if ($user) {
            if ($user->email_otp == $token) {

                $user->is_email_approved = 1;
                $user->email_otp = null;
                $user->save();

                if ($user->user_type === 'staff') {
                    Mail::to($user->email)->send(new StaffOnboardingMail());
                }

                // Clients need no documents, so email verification IS their
                // activation — don't make them wait for the nightly
                // SendProfileReminders cron to flip is_active and fire the
                // account.activated WhatsApp. Staff and resource partners are
                // left to that same cron, since theirs still depends on
                // documents/forms/charge rates being completed.
                if ($user->user_type === 'customer') {
                    try {
                        app(\App\Services\ProfileCompletionService::class)->syncStatus($user);
                    } catch (\Throwable $e) {
                        Log::error('[AuthController] client activation sync failed: ' . $e->getMessage());
                    }
                }

                return view('guard-welcome', ['guard' => $user]);

            } else {
                return redirect()->away('https://staffoo.com.au/login')
                ->with('error', 'Your OTP has expired! Please request a new verification email.')
                ->with('email', $email);
            }
        } else {
               return redirect()->away('https://staffoo.com.au/login')
               ->with('error', 'User not found! Please contact support.');
        }
    }

    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        $user = User::where('email', $request->email)->first();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'User Not Found.'
            ], 401);
        }

        if ($user->admin_approved == 0) {
            return response()->json([
                'success' => false,
                'message' => 'Your account is block. Contact support.'
            ], 403);
        }

        if ($user->is_email_approved == 0) {
            return response()->json([
                'success' => false,
                'message' => 'Please verify your email first'
            ], 403);
        }

        if ($user->user_type === 'customer') {
            $user->load(['customer']);
        } elseif ($user->user_type === 'contractor') {
            $user->load('contractor', 'documents');
        } elseif ($user->user_type === 'staff') {
            $user->load('staff', 'documents');
        }

        if (! $user || ! Hash::check($request->password, $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid credentials'
            ], 401);
        }

        // if (! $user->is_active) {
        //     return response()->json([
        //         'message' => 'Your account is inactive'
        //     ], 403);
        // }

        $user->update(['is_online' => true, 'last_seen' => now()]);

        $user->tokens()->delete();

        $token = $user->createToken('api')->plainTextToken;

        $parent = null;
        if ($user->user_type === 'staff' && $user->parent) {
            $parent = [
                'id' => $user->parent->id,
                'name' => $user->parent->name,
                'email' => $user->parent->email,
                'user_type' => $user->parent->user_type,
            ];
        }

        return response()->json([
            'token' => $token,
            'user' => [
                'data' => $user,
                'parent' => $parent,
            ]
        ], 200);
    }

    public function storeNotificationToken(Request $request)
    {
        $user = User::where('id', $request->id)->first();
        if ($user) {
            $user->notification_token = $request->notification_token;
            $user->update();
            return response()->json(['success' => true, 'msg' => 'notification token create successfully!']);
        } else {
            return response()->json(['success' => true, 'msg' => 'admin not found!']);
        }
    }

     public function handleGoogleCallback(Request $request)
    {
        // ── Step 1: Validate ─────────────────────────────────────────
        $request->validate([
            'credential' => 'required|string',
            // 'user_type'  => 'required|in:customer,staff,contractor',
        ]);

        try {
            // ── Step 2: Verify Google access token (ya29...) ─────────
            $response = Http::withHeaders([
                'Authorization' => 'Bearer ' . $request->credential,
            ])->get('https://www.googleapis.com/oauth2/v3/userinfo');

            if ($response->failed()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Invalid Google token.',
                ], 401);
            }

            $google = $response->json();
            // $google contains: sub, name, email, picture

            // ── Step 3: Check if email already exists ─────────────────
            $existingUser = User::where('email', $google['email'])->first();
            $userType = $request->user_type;

            if ($existingUser) {
                // ════════════════════════════════════════
                // LOGIN — email found in DB
                // ════════════════════════════════════════
                $existingUser->update([
                    'google_id' => $google['sub'],
                    'avatar'    => $google['picture'] ?? $existingUser->avatar,
                ]);

                $existingUser->tokens()->delete();
                $token = $existingUser->createToken('api')->plainTextToken;

                return response()->json([
                    'success' => true,
                    'is_new'  => false,
                    'message' => 'Logged in successfully.',
                    'token'   => $token,
                    'user'    => $existingUser,
                ], 200);
            }else{
                if (isset($userType) && $userType === 'customer') {
                    return $this->registerCustomerViaGoogle($google);
                }

                if (isset($userType) && $userType === 'contractor') {
                    return $this->registerContractorViaGoogle($google);
                }

                if (isset($userType) && $userType === 'staff') {
                    return $this->registerStaffViaGoogle($google);
                }

                 return response()->json([
                    'success' => false,
                    'message' => 'User not found.',
                 ], 401);
            }

            // ════════════════════════════════════════
            // REGISTER — email not found, create user
            // ════════════════════════════════════════

            if ($userType === 'customer') {
                return $this->registerCustomerViaGoogle($google);
            }

            if ($userType === 'contractor') {
                return $this->registerContractorViaGoogle($google);
            }

            if ($userType === 'staff') {
                return $this->registerStaffViaGoogle($google);
            }

        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Authentication failed. ' . $e->getMessage(),
            ], 500);
        }
    }

    private function registerCustomerViaGoogle(array $google)
    {
        $user = User::create([
            'name'      => $google['name'],
            'email'     => $google['email'],
            'google_id' => $google['sub'],
            'avatar'    => $google['picture'] ?? null,
            'password'  => null,
            'user_type' => 'customer',
            'is_email_approved' => 1,
            'is_active' => 0,
            'address'   => null,
            'city'      => null,
            'state'     => null,
            'country'   => null,
            'coordinates' => null,
        ]);

        Customer::create([
            'user_id'      => $user->id,
            'company_name' => null,
        ]);

        $this->notifyAdminsNewRegistration($user);

        return response()->json([
            'success' => true,
            'is_new'  => true,
            'message' => 'Customer registered successfully.',
            'token'   => $user->createToken('api')->plainTextToken,
            'user'    => $user,
        ], 201);
    }

    private function registerContractorViaGoogle(array $google)
    {
        $user = User::create([
            'name'      => $google['name'],
            'email'     => $google['email'],
            'google_id' => $google['sub'],
            'avatar'    => $google['picture'] ?? null,
            'password'  => null,
            'user_type' => 'contractor',
            'is_email_approved' => 1,
            'is_active' => 0,
            'address'   => null,
            'city'      => null,
            'state'     => null,
            'country'   => null,
            'coordinates' => null,
        ]);

        Contractor::create([
            'user_id'             => $user->id,
            'company_name'        => null,
            'registration_number' => null,
            'phone'               => null,
        ]);

        // Create document placeholders — same as your registerContractor()
        // $document_categories = DocumentCategory::where('document_category', 'contractor_document')->first();

        // if ($document_categories) {
        //     foreach (json_decode($document_categories->document_type) as $key => $value) {
        //         $document = new Document();
        //         $document->user_id            = $user->id;
        //         $document->document_category  = $document_categories->document_category ?: 'other';
        //         $document->document_type      = $key;
        //         $document->document_name      = $value;
        //         $document->save();
        //     }
        // }

        $this->notifyAdminsNewRegistration($user);

        return response()->json([
            'success' => true,
            'is_new'  => true,
            'message' => 'Contractor registered successfully.',
            'token'   => $user->createToken('api')->plainTextToken,
            'user'    => $user,
        ], 201);
    }

    private function registerStaffViaGoogle(array $google)
    {
        // Same logic as your registerStaff() — link to Capital Security
        $capitalUser = User::where('id', 1)->where('user_type', 'contractor')
            ->where('name', 'Capital Security')
            ->first();

        if (!$capitalUser) {
            return response()->json([
                'success' => false,
                'message' => 'Capital Security account not found.',
            ], 404);
        }

        $user = User::create([
            'name'      => $google['name'],
            'email'     => $google['email'],
            'google_id' => $google['sub'],
            'avatar'    => $google['picture'] ?? null,
            'password'  => null,
            'user_type' => 'staff',
            'is_email_approved' => 1,
            'user_id'   => $capitalUser->id,
            'is_active' => 0,
            'address'   => null,
            'city'      => null,
            'state'     => null,
            'country'   => null,
            'coordinates' => null,
        ]);

        $staff = Staff::create([
            'user_id'       => $user->id,
            'profile_image' => null,
            'gender'        => null,
            'phone'         => null,
        ]);

        if ($user->user_type === 'staff') {
            Mail::to($user->email)->send(new StaffOnboardingMail());
        }

        $this->notifyAdminsNewRegistration($user);

        return response()->json([
            'success' => true,
            'is_new'  => true,
            'message' => 'Staff registered under Capital Security.',
            'token'   => $user->createToken('api')->plainTextToken,
            'user'    => $user,
            'staff'   => $staff,
        ], 201);
    }

    public function logout($id)
    {
        try {
            // Find user by ID from URL parameter
            $user = User::find($id);

            if (!$user) {
                return response()->json([
                    'success' => false,
                    'message' => 'User not found'
                ], 404);
            }

            // Update user status
            $user->update([
                'is_online' => false,
                'last_seen' => now(),
                'notification_token' => null
            ]);

            // Delete all user tokens
            $user->tokens()->delete();

            return response()->json([
                'success' => true,
                'message' => 'Logged out successfully'
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Logout failed: ' . $e->getMessage()
            ], 500);
        }
    }

     // Reset Email send
    public function reset_pass_mail(Request $request)
    {
        try {
            $request->validate([
                'email' => 'required|email|exists:users,email',
            ]);
            $passwordReset = DB::table('password_reset_tokens')->where('email', $request->email)->first();

            if($passwordReset){

                DB::table('password_reset_tokens')->where('email', $passwordReset->email)->delete();
            }
            $token = Str::random(60);
            DB::table('password_reset_tokens')->insert([
                'email' => $request->email,
                'token' => $token,
                'created_at' => Carbon::now(),
            ]);

            Mail::send('reset', ['token' => $token], function ($message) use ($request) {
                $message->from('no-reply@staffoo.com.au', 'Staffoo');
                $message->to($request->email);
                $message->subject('Reset Your Password');
            });

            return response()->json(['success' => true, 'message' => 'Password reset email sent. Check your inbox.'], 200);

        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }
    }

    // Reset Password
    public function reset(Request $request)
    {
        try {
            $request->validate([
                'password' => 'required|min:8|confirmed',
            ]);

            $passwordReset = DB::table('password_reset_tokens')->where('token', $request->token)->first();

            if (!$passwordReset) {
                return response()->json(['success' => false, 'message' => 'This password reset token is invalid.<br>Verify with the latest link.'], 404);
            }

            $user = User::where('email', $passwordReset->email)->first();
            $user->password =Hash::make($request->password);
            $user->save();

            DB::table('password_reset_tokens')->where('email', $passwordReset->email)->delete();

            return response()->json(['success' => true, 'message' => 'Password has been successfully reset.'], 200);
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }
    }

    public function showPasswordResetForm(Request $request)
    {
        $token = $request->query('token');
        return view('passwordsave', compact('token'));
    }
}