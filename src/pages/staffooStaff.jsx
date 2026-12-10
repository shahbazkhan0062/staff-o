import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import useFetch from "../hooks/useFetch";
import useSubmit from "../hooks/useSubmit";
import Loader from "../components/Loader";
import DocumentTable from "../components/DocumentTable";
import StaffOnboardingForms from "../components/StaffOnboardingForms";
import StaffEmploymentAgreementTab from "../components/StaffEmploymentAgreementTab";
import ProfileForm from "../components/ProfileForm";
import TablePagination from "../components/TablePagination";
import { toast } from "react-toastify";
import { apiURL } from "../utils/exports";
import { getProfileImageUrlFromUserdata } from "../utils/profileImage";
import UserProfileView from "../components/UserProfileView";
import {
    validateDocument,
    isDocumentValidationApplicable,
    isDocumentNumberInText,
    isExpiryDateInText,
    isPendingRenewalExpiry,
    extractDocumentText,
} from "../utils/documentValidator";

const AUSTRALIAN_STATE_PILLS = [
    { label: "All", value: "all" },
    { label: "Victoria", value: "vic" },
    { label: "New South Wales", value: "nsw" },
    { label: "Queensland", value: "qld" },
    { label: "Western Australia", value: "wa" },
    { label: "South Australia", value: "sa" },
    { label: "Tasmania", value: "tas" },
    { label: "ACT", value: "act" },
    { label: "Northern Territory", value: "nt" },
];

/* ──────────────────────────────────────────
   Premium Modal Component (inline)
   ────────────────────────────────────────── */
const PremiumModal = ({ open, onClose, children, title, wide = false }) => {
    useEffect(() => {
        if (open) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }
        return () => {
            document.body.style.overflow = "unset";
        };
    }, [open]);

    if (!open) return null;
    return (
        <div className="modal-overlay-premium" onClick={onClose} role="dialog" aria-modal="true">
            <div className={`modal-content-premium ${wide ? "modal-wide" : ""}`} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header-premium">
                    {title && <h3 className="modal-title">{title}</h3>}
                    <button className="modal-close-btn" onClick={onClose} type="button">
                        <i className="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <div className="modal-body">{children}</div>
            </div>
            <style>{`
        :root {
          --modal-navy-950: #0a1930;
          --modal-navy-900: #0e2340;
          --modal-teal: #0A7C6E;
          --modal-teal-dark: #075e53;
          --modal-line: #e2e8f0;
          --modal-surface: #ffffff;
          --modal-text: #1e293b;
          --modal-muted: #64748b;
        }
        .modal-overlay-premium {
          position: fixed;
          inset: 0;
          background: rgba(10,20,35,0.62);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          padding: 1.5rem;
          animation: modalFadeIn 0.25s ease-out;
        }
        @keyframes modalFadeIn { from { opacity: 0; } to { opacity: 1; } }
        .modal-content-premium {
          background: var(--modal-surface);
          border-radius: 22px;
          box-shadow: 0 30px 60px -18px rgba(10,25,48,0.5);
          max-width: 600px;
          width: 100%;
          max-height: 90vh;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          border: 1px solid rgba(255,255,255,0.2);
          animation: modalPopIn 0.35s cubic-bezier(0.16,1,0.3,1);
        }
        .modal-wide { max-width: 900px; }
        @keyframes modalPopIn {
          from { opacity: 0; transform: scale(0.96) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        .modal-header-premium {
          position: relative;
          background: linear-gradient(120deg, var(--modal-navy-950), var(--modal-navy-900) 70%, #10345a);
          padding: 16px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-shrink: 0;x
          overflow: hidden;
        }
        .modal-header-premium::after {
          content: "";
          position: absolute;
          top: -30px;
          right: -30px;
          width: 120px;
          height: 120px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(10,124,110,0.5), transparent 70%);
          pointer-events: none;
        }
        .modal-title {
          margin: 0;
          font-size: 19px;
          font-weight: 700;
          letter-spacing: 0.2px;
          color: #fff;
          position: relative;
          z-index: 1;
        }
        .modal-close-btn {
          position: relative;
          z-index: 2;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          border: none;
          background: rgba(255,255,255,0.08);
          color: #fff;
          font-size: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.2s, transform 0.2s;
          flex-shrink: 0;
          margin-left: auto;
        }
        .modal-close-btn:hover {
          background: rgba(255,255,255,0.18);
          transform: rotate(90deg);
        }
        .modal-body {
          padding: 24px;
          overflow-y: auto;
          flex: 1;
          color: var(--modal-text);
        }
        @media (max-width: 576px) {
          .modal-overlay-premium { padding: 0.75rem; }
          .modal-body { padding: 16px; }
          .modal-content-premium { border-radius: 18px; }
        }
      `}</style>
        </div>
    );
};

// ========== DATE HELPERS ==========
const isoToDisplay = (val) => {
    if (!val) return "";
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) return val;
    const match = val.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
        const [, y, m, d] = match;
        return `${d}/${m}/${y}`;
    }
    return val;
};

const normalizeToDisplay = (dateStr) => {
    if (!dateStr) return "";
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) return dateStr;
    if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) return dateStr.replace(/-/g, "/");
    const iso = isoToDisplay(dateStr);
    if (iso !== dateStr) return iso;
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
        const day = String(d.getDate()).padStart(2, "0");
        const month = String(d.getMonth() + 1).padStart(2, "0");
        return `${day}/${month}/${d.getFullYear()}`;
    }
    return dateStr;
};

function capitalizeWords(str) {
    return str
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

// Helper: get initials from name
const getInitials = (name) => {
    if (!name) return "?";
    return name.split(" ").filter(Boolean).map(w => w[0]).join("").toUpperCase().slice(0, 2);
};

const getExpiryStatus = (dateString) => {
    if (!dateString) return "no-expiry";
    let expiry;
    const ddMatch = dateString.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (ddMatch) {
        const [, d, m, y] = ddMatch;
        expiry = new Date(y, m - 1, d);
    } else {
        const isoMatch = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (isoMatch) {
            const [, y, m, d] = isoMatch;
            expiry = new Date(y, m - 1, d);
        } else {
            expiry = new Date(dateString);
        }
    }
    if (isNaN(expiry.getTime())) return "no-expiry";
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = (expiry - today) / (1000 * 60 * 60 * 24);
    if (diffDays < 0) return "expired";
    if (diffDays <= 30) return "expiring";
    return "valid";
};

const getStaffDocPoints = (doc) => {
    if (!doc) return 0;
    const rawKey = (doc.document_type || doc.document_name || "").toLowerCase().trim();
    const normalizedKey = rawKey.replace(/[^a-z0-9]/g, "");

    if (normalizedKey.includes("passport")) return 70;
    if (normalizedKey.includes("citizenship") || normalizedKey.includes("citizenship")) return 70;
    if (normalizedKey.includes("medicare")) return 25;
    if (normalizedKey.includes("birthcertificate")) return 25;
    if (normalizedKey.includes("driverlicensefront")) return 70;
    if (normalizedKey.includes("driverlicenseback")) return 0;
    if (normalizedKey.includes("securitylicense")) return 40;
    if (normalizedKey.includes("workingwithchildren") || normalizedKey.includes("wwcc")) return 0;
    if (normalizedKey.includes("firstaid")) return 0;
    if (normalizedKey.includes("cpr")) return 0;
    if (normalizedKey.includes("visa")) return 0;

    return 0;
};

const checkIsDocSelfExpiry = (category, fallbackState) => {
    const cat = (category || "").trim().toLowerCase();
    if (cat) {
        if (
            cat === "tas_document" ||
            cat === "tas" ||
            cat === "tasmania" ||
            cat === "sa_document" ||
            cat === "sa" ||
            cat === "south australia"
        ) {
            return true;
        }
        if (
            cat === "contractor_document" ||
            cat === "vic" ||
            cat === "victoria" ||
            cat === "nsw_document" ||
            cat === "nsw" ||
            cat === "new south wales" ||
            cat === "qld_document" ||
            cat === "qld" ||
            cat === "queensland" ||
            cat === "wa_document" ||
            cat === "wa" ||
            cat === "western australia" ||
            cat === "act_document" ||
            cat === "act" ||
            cat === "australian capital territory" ||
            cat === "nt_document" ||
            cat === "nt" ||
            cat === "northern territory"
        ) {
            return false;
        }
    }

    const raw = (fallbackState || "").trim().toLowerCase();
    return (
        raw === "tas" ||
        raw === "tasmania" ||
        raw === "sa" ||
        raw === "south australia"
    );
};

const getNormalizedDocInfo = (docName, docType) => {
    const norm = (docName || docType || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const isSecMasterLicense =
        norm.includes("securitymasterlicense") ||
        norm.includes("securitymasterlicence") ||
        norm.includes("masterlicense") ||
        norm.includes("masterlicence");
    const isSecLicense =
        !isSecMasterLicense &&
        (norm.includes("securitylicense") ||
            norm.includes("securitylicence") ||
            norm.includes("seclic"));
    return {
        isSecLicense,
        isSecMasterLicense,
        isAnySecurityLicense: isSecLicense || isSecMasterLicense,
    };
};

// Simple Avatar component
const Avatar = ({ src, name, size = 40 }) => {
    const [imgError, setImgError] = useState(false);
    if (src && !imgError) {
        return <img src={src} onError={() => setImgError(true)} alt={name} width={size} height={size} className="rounded-circle" style={{ objectFit: "cover", flexShrink: 0 }} />;
    }
    return (
        <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: size, height: size, background: "linear-gradient(135deg, #0A7C6E, #075e53)", color: "#fff", fontWeight: 600, fontSize: size * 0.4 }}>
            {getInitials(name)}
        </div>
    );
};

const DOC_TYPES = [
    { value: "Passport", label: "Passport" },
    { value: "Visa", label: "Visa" },
    { value: "Driver License Front", label: "Driver License (Front)" },
    { value: "Driver License Back", label: "Driver License (Back)" },
    { value: "Security License", label: "Security License" },
    { value: "Working With Children Check", label: "Working with Children Check (WWCC)" },
    { value: "Employment Application Form", label: "Employment Application Form" },
    { value: "TFN Declaration", label: "TFN Declaration" },
    { value: "Superannuation Form", label: "Superannuation Form" },
    { value: "First Aid Certificate", label: "First Aid Certificate" },
    { value: "CPR Certificate", label: "CPR Certificate" },
    { value: "Vaccination Certificate", label: "Vaccination Certificate" },
    { value: "Citizen Ship", label: "Citizen Ship Certificate" },
    { value: "Medicare", label: "Medicare Certificate" },
    { value: "Birth Certificate", label: "Birth Certificate" },
    { value: "Security Master License", label: "Security Master License" },
    { value: "Public Liability", label: "Public Liability" },
    { value: "Workcover", label: "Workcover" },
    { value: "Security Industry Membership certificate", label: "Security Industry Membership certificate" },
    { value: "Labour Hire", label: "Labour Hire" },
    { value: "ASIC Report", label: "ASIC Report" },
    { value: "White Card", label: "White Card" },
    { value: "Working with Children Check", label: "Working with Children Check" },
];

const StaffooStaff = () => {
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(20);
    const [searchParams, setSearchParams] = useSearchParams();
    const stateFromUrl = searchParams.get("state") || "all";
    const [selectedState, setSelectedState] = useState(stateFromUrl);
    const [search, setSearch] = useState(searchParams.get("search") || "");
    const [debouncedSearch, setDebouncedSearch] = useState(search);

    useEffect(() => {
        const s = searchParams.get("state") || "all";
        if (s !== selectedState) {
            setSelectedState(s);
        }
    }, [searchParams, selectedState]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
            setPage(1);
            setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                if (search.trim()) {
                    next.set("search", search.trim());
                } else {
                    next.delete("search");
                }
                return next;
            });
        }, 350);
        return () => clearTimeout(timer);
    }, [search, setSearchParams]);

    const handleSelectState = (stateValue) => {
        setSelectedState(stateValue);
        setPage(1);
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            if (stateValue === "all") {
                next.delete("state");
            } else {
                next.set("state", stateValue);
            }
            return next;
        });
    };

    const fetchEndpoint = useMemo(() => {
        const base = `api/get-contractor-staff/1`;
        const params = new URLSearchParams();
        params.set("page", page);
        params.set("per_page", perPage);
        params.set("limit", perPage);
        if (selectedState && selectedState !== "all") {
            params.set("state", selectedState);
        }
        if (debouncedSearch && debouncedSearch.trim()) {
            params.set("search", debouncedSearch.trim());
        }
        return `${base}?${params.toString()}`;
    }, [page, perPage, selectedState, debouncedSearch]);

    const { data: apiResponse, loading, error, refetch } = useFetch(fetchEndpoint, { isAuth: true });
    const { submit, loading: submitLoading } = useSubmit({ isAuth: true });
    const { submit: uploadFile, loading: uploadLoading } = useSubmit({ isAuth: true });
    const { submit: submitSecurityLicense } = useSubmit({ isAuth: true, BaseURL: "https://apis.thescouts.com.au/" });

    const [staff, setStaff] = useState([]);
    const [totalPages, setTotalPages] = useState(1);
    const [totalItems, setTotalItems] = useState(0);

    // Per-state counts for the state filter pills (same as shown in the Resource Partner tab)
    const stateCounts = useMemo(
        () => ({ ...(apiResponse?.state_counts || {}), all: totalItems }),
        [apiResponse, totalItems]
    );

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isViewMode, setIsViewMode] = useState(false);
    const [activeModalTab, setActiveModalTab] = useState("personal");
    const [editingUser, setEditingUser] = useState(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    // Document states
    const [showDocModal, setShowDocModal] = useState(false);
    const [selectedDoc, setSelectedDoc] = useState(null);
    const [verifyingDoc, setVerifyingDoc] = useState(false);
    const [dragActiveField, setDragActiveField] = useState(null);
    const [docValidating, setDocValidating] = useState(false);
    const [docValidationStatus, setDocValidationStatus] = useState(null);
    const [docValidationError, setDocValidationError] = useState(null);
    const [docForm, setDocForm] = useState({
        notes: "", no: false, exp: false, document_no: "", document_expiry: "",
        file: null, file_path: "", file_url: "", document_name: "", is_verified: false,
        working_rights_file_path: "", working_rights_file_url: "", show_working_rights: false, work_entitlement: "",
        extracted_text: "",
    });

    const defaultFormState = useMemo(() => ({
        name: "", email: "", phone: "", gender: "", staff_document_type: "",
        security_license_no: "", address: "", city: "", state: "", country: "", coordinates: "",
        date_of_birth: "", origin_country: "", is_control_room_license: 0,
    }), []);
    const [formData, setFormData] = useState(defaultFormState);
    const [emailServerError, setEmailServerError] = useState("");
    const [showErrors, setShowErrors] = useState(false);
    const [showDocErrors, setShowDocErrors] = useState(false);

    const staffDocuments = useMemo(() => {
        if (!editingUser) return [];
        const rawDocs = editingUser.documents || editingUser.staff?.documents || [];
        const contractorCategories = ["contractor_document", "nsw_document", "qld_document", "tas_document", "wa_document", "sa_document", "act_document", "nt_document"];
        const contractorTypes = ["security_master_license", "public_liability", "workcover", "security_membership", "labour_hire", "asic_report"];
        return rawDocs.filter((doc) => {
            if (doc.document_category && contractorCategories.includes(doc.document_category)) return false;
            const normalizedType = (doc.document_type || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            const normalizedName = (doc.document_name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            if (contractorTypes.some((t) => normalizedType.includes(t.replace(/[^a-z0-9]/g, "")) || normalizedName.includes(t.replace(/[^a-z0-9]/g, "")))) return false;
            return true;
        });
    }, [editingUser]);

    const staffPointsData = useMemo(() => {
        let total = 0;
        const countedDocTypes = new Set();
        (staffDocuments || []).forEach((doc) => {
            const hasFile = Boolean(doc.file || doc.file_path);
            if (hasFile) {
                const expiryStatus = getExpiryStatus(doc.document_expiry);
                const isInvalid = expiryStatus === "expired" || doc.status === "rejected" || doc.status === "invalid" || doc.status === "error" || doc.is_valid === false;
                if (!isInvalid) {
                    const rawType = (doc.document_type || doc.document_name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
                    const pts = getStaffDocPoints(doc);
                    if (pts > 0 && !countedDocTypes.has(rawType)) {
                        countedDocTypes.add(rawType);
                        total += pts;
                    }
                }
            }
        });
        return {
            totalPoints: total,
            isComplete: total >= 100,
        };
    }, [staffDocuments]);

    const isDocumentsComplete = staffPointsData.isComplete;

    const passportDoc = useMemo(() => {
        if (!staffDocuments) return null;
        return staffDocuments.find(doc => doc.document_type?.toLowerCase() === "passport" && Boolean(doc.document_no)) || null;
    }, [staffDocuments]);

    const handleProfileFormChange = useCallback((e) => {
        const { id, value } = e.target;
        setEmailServerError("");
        setFormData(prev => ({ ...prev, [id]: value, ...(id === "address" ? { coordinates: "", city: "", state: "", country: "" } : {}) }));
    }, []);

    const getMissingPersonalFields = useCallback(() => {
        const missing = [];
        if (!formData.name) missing.push("name");
        if (!formData.email) missing.push("email");
        if (!formData.phone) missing.push("phone");
        if (!formData.address) missing.push("address");
        if (!formData.security_license_no) missing.push("security_license_no");
        return missing;
    }, [formData]);

    const handleTabClick = (tab) => {
        if (tab === "personal") {
            setActiveModalTab(tab);
            return;
        }

        if (!editingUser) {
            const missing = getMissingPersonalFields();
            if (missing.length > 0) {
                setShowErrors(false);
                setTimeout(() => setShowErrors(true), 10);
                toast.error("Please fill in all required personal information and click Save & Next first.");
            } else {
                toast.info("Please click Save & Next to save personal information before proceeding.");
            }
            return;
        }

        const missing = getMissingPersonalFields();
        if (missing.length > 0) {
            setShowErrors(false);
            setTimeout(() => setShowErrors(true), 10);
            toast.error("Please fill in all required personal information first.");
            return;
        }

        if (tab === "onboarding") {
            if (!isDocumentsComplete) {
                setShowDocErrors(false);
                setTimeout(() => setShowDocErrors(true), 10);
                toast.error(`Please reach at least 100 points by uploading required documents before continuing. (Current: ${staffPointsData.totalPoints || 0}/100 points)`);
                return;
            }
        }

        setActiveModalTab(tab);
    };

    // Lock background scroll when any modal is open
    useEffect(() => {
        const isAnyModalOpen = Boolean(
            isModalOpen || showDocModal || isDeleteModalOpen
        );
        if (isAnyModalOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }
        return () => {
            document.body.style.overflow = "unset";
        };
    }, [isModalOpen, showDocModal, isDeleteModalOpen]);

    useEffect(() => {
        if (apiResponse?.success) {
            const rawList = apiResponse.guards || apiResponse.data?.data || apiResponse.data || [];
            const fullList = Array.isArray(rawList) ? rawList : [];

            // Look for pagination metadata under a few common shapes
            // (top-level, nested under `data`, or under a `meta`/`pagination` key).
            const meta = apiResponse.meta || apiResponse.data?.meta || apiResponse.pagination || {};
            const serverTotal =
                apiResponse.total ?? apiResponse.data?.total ?? meta.total ?? null;
            const serverLastPage =
                apiResponse.last_page ?? apiResponse.data?.last_page ?? meta.last_page ?? null;
            const serverPerPage =
                apiResponse.per_page ?? apiResponse.data?.per_page ?? meta.per_page ?? null;

            // Some endpoints ignore the per_page we send and paginate with
            // their own fixed page size instead — their response's own
            // `per_page` then won't match what we asked for, and the
            // returned "page" ends up holding the entire result set. In
            // that case the server's last_page/slice are meaningless for
            // our requested per-page size, so paginate on the client.
            const backendIgnoredRequest =
                (serverPerPage !== null && Number(serverPerPage) !== Number(perPage)) ||
                (serverTotal !== null && fullList.length === serverTotal && serverTotal > perPage);

            if ((serverTotal !== null || serverLastPage !== null) && !backendIgnoredRequest) {
                // Backend is paginating correctly for our requested per-page
                // size — trust its slice and totals as-is.
                setStaff(fullList);
                setTotalItems(serverTotal ?? fullList.length);
                setTotalPages(
                    serverLastPage ?? Math.max(1, Math.ceil((serverTotal ?? fullList.length) / perPage))
                );
            } else {
                // Paginate on the client using our own page/perPage so
                // Prev/Next/page numbers work regardless of what the
                // backend did.
                const total = serverTotal ?? fullList.length;
                const start = (page - 1) * perPage;
                setStaff(fullList.slice(start, start + perPage));
                setTotalItems(total);
                setTotalPages(Math.max(1, Math.ceil(total / perPage)));
            }
        } else {
            setStaff([]); setTotalPages(1); setTotalItems(0);
        }
        // Note: page/perPage are intentionally NOT in this dependency list.
        // Changing either already changes `fetchEndpoint` and triggers a new
        // `apiResponse`, which re-runs this effect with the current values
        // via closure. Adding them directly here made this effect fire an
        // extra time immediately on click, using the stale apiResponse from
        // the previous page paired with the new page/perPage — which, in the
        // client-side-pagination fallback branch, slices the OLD,
        // already-page-sized array at the NEW page's offset and produces an
        // empty result (a "No records found" flash on page change).
    }, [apiResponse]);
    const isUserActive = (user) => {
        if (!user) return false;
        const val = user.is_active;
        if (val !== undefined && val !== null) {
            return val === 1 || val === "1" || val === true || val === "true";
        }
        const st = user.status;
        if (st !== undefined && st !== null) {
            const s = String(st).toLowerCase().trim();
            return s === "1" || s === "active" || s === "approved";
        }
        return false;
    };
    const getStatusBadgeClass = (isActive) => isActive ? "badge-premium badge-success" : "badge-premium badge-danger";

    const openModal = (user = null, viewMode = false) => {
        setIsViewMode(viewMode);
        setActiveModalTab("personal");
        setShowDocModal(false);
        setSelectedDoc(null);
        setDragActiveField(null);
        setDocValidating(false);
        setDocValidationError(null);
        setDocValidationStatus(null);
        if (user) {
            const staffData = user.staff || {};
            const rawControlRoom = staffData.is_control_room_license ?? user.is_control_room_license ?? 0;
            setEditingUser(user);
            setFormData({
                name: user.name || "", email: user.email || "",
                phone: staffData.phone || "", gender: staffData.gender || "",
                staff_document_type: staffData.staff_document_type || "",
                address: user.address || "", city: user.city || "", state: user.state || "", country: user.country || "",
                security_license_no: staffData.security_license_no || user.security_license_no || "",
                is_control_room_license: (rawControlRoom === 1 || rawControlRoom === "1" || rawControlRoom === true) ? 1 : 0,
                coordinates: user.coordinates || staffData.coordinates || "",
                date_of_birth: isoToDisplay(staffData.date_of_birth || user.date_of_birth || ""),
                origin_country: staffData.origin_country || user.origin_country || "",
            });
        } else {
            setEditingUser(null);
            setFormData(defaultFormState);
        }
        setIsModalOpen(true);
    };
    const closeModal = () => { setIsModalOpen(false); setEditingUser(null); setIsViewMode(false); setEmailServerError(""); };

    const openDocumentModal = (doc) => {
        setSelectedDoc(doc);
        setDragActiveField(null);
        if (doc) {
            const displayName = doc.document_name || doc.document_type || "";
            const workingRights = doc.working_rights || "";
            const isDocWhiteCard = (doc.document_type || "").toLowerCase() === "white_card" || (displayName || "").toLowerCase() === "white card";
            const displayExpiry = isDocWhiteCard ? "01/01/2036" : (isoToDisplay(doc.document_expiry) || "");
            setDocForm({
                notes: "", no: doc.no || false, exp: doc.exp || false,
                document_no: doc.document_no || "",
                document_expiry: displayExpiry,
                file: null, file_path: doc.file || "", file_url: doc.file || "",
                document_name: displayName,
                document_type: doc.document_type || "",
                is_verified: isDocWhiteCard || !!doc.document_expiry,
                working_rights_file_path: workingRights, working_rights_file_url: workingRights,
                show_working_rights: !!workingRights, work_entitlement: "",
                extracted_text: "",
            });
        } else {
            setDocForm({
                notes: "", no: false, exp: false, document_no: "", document_expiry: "",
                file: null, file_path: "", file_url: "", document_name: "",
                document_type: "",   // ← reset for a brand-new document
                is_verified: false,
                working_rights_file_path: "", working_rights_file_url: "", show_working_rights: false, work_entitlement: "",
                extracted_text: "",
            });
        }
        setDragActiveField(null);
        setDocValidating(false);
        setDocValidationError(null);
        setDocValidationStatus(null);
        setShowDocModal(true);
    };
    const closeDocumentModal = () => {
        setShowDocModal(false);
        setSelectedDoc(null);
        setDragActiveField(null);
        setDocValidationError(null);
        setDocValidating(false);
        setDocValidationStatus(null);
    };

    const uploadDocFile = async (file, fieldName) => {
        if (!file) return;

        const MAX_SIZE_MB = 10;
        if (file.size > MAX_SIZE_MB * 1024 * 1024) {
            toast.error(`File too large. Max ${MAX_SIZE_MB}MB.`);
            return;
        }

        const currentDocType = selectedDoc?.document_type || docForm.document_type || "";
        const currentDocName = fieldName === "working_rights_file"
            ? "working_rights_file"
            : (docForm.document_name || selectedDoc?.document_name || "");
        const userState = (editingUser?.state || editingUser?.staff?.state || formData?.state || selectedState || "").trim();

        let verifiedDocName = null;
        let extractedText = "";

        if (isDocumentValidationApplicable("staff", currentDocType, userState, currentDocName)) {
            setDocValidating(true);
            setDocValidationStatus("Checking document contents...");
            setDocValidationError(null);

            try {
                const valRes = await validateDocument(
                    file,
                    currentDocType,
                    userState,
                    currentDocName,
                    (msg) => setDocValidationStatus(msg),
                    { state: userState, documentNumber: (docForm.document_no || "").trim() }
                );

                if (!valRes.isValid) {
                    setDocValidationError(valRes.error);
                    setDocValidating(false);
                    return;
                }

                verifiedDocName = valRes.docDisplayName || "Document";
                extractedText = valRes.extractedText || "";
            } catch (err) {
                console.error("Document validation error:", err);
                const errMsg = "This file could not be read. Please upload a clearer PDF or image.";
                setDocValidationError(errMsg);
                setDocValidating(false);
                return;
            } finally {
                setDocValidating(false);
            }
        }

        setDocValidationError(null);
        const fd = new FormData();
        fd.append("file", file);
        fd.append("folder", "staff_documents");
        const res = await uploadFile("api/upload-file", fd, { method: "POST" });
        if (res?.success) {
            if (verifiedDocName) {
                toast.success(`${verifiedDocName} verified and uploaded successfully!`);
            } else {
                toast.success("File uploaded successfully!");
            }
            const filePath = res.path || res.data?.path || "";
            const fileUrl = res.url || res.data?.url || "";
            if (fieldName === "working_rights_file") {
                setDocForm((prev) => ({
                    ...prev,
                    working_rights_file_path: filePath,
                    working_rights_file_url: fileUrl,
                }));
            } else {
                setDocForm((prev) => ({
                    ...prev,
                    file: file,
                    file_path: filePath,
                    file_url: fileUrl,
                    extracted_text: extractedText,
                }));
            }
        }
    };

    const handleDragOver = (e, fieldName) => {
        e.preventDefault();
        e.stopPropagation();
        if (dragActiveField !== fieldName) {
            setDragActiveField(fieldName);
        }
    };

    const handleDragLeave = (e, fieldName) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActiveField(null);
    };

    const handleDrop = (e, fieldName) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActiveField(null);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            uploadDocFile(e.dataTransfer.files[0], fieldName);
        }
    };

    const handleDocNumberChange = (e) => {
        const value = e.target.value.replace(/[^a-zA-Z0-9\s\-_/.]/g, "").toUpperCase();
        setDocValidationError(null);
        setDocForm(prev => ({
            ...prev,
            document_no: value,
            is_verified: false,
        }));
    };

    const handleDocFormChange = async (e) => {
        const { name, value, type, checked, files } = e.target;

        if (name === "working_rights_file") {
            const file = files[0];
            if (!file) return;
            await uploadDocFile(file, "working_rights_file");
            return;
        }
        if (name === "document_expiry" && (docForm.document_name === "Security License" || docForm.document_name === "Visa" || docForm.document_name === "White Card" || docForm.document_type === "white_card")) return;
        if (type === "checkbox") setDocForm(prev => ({ ...prev, [name]: checked }));
        else if (name === "document_name") {
            setDocValidationError(null);
            setDocValidating(false);
            setDocValidationStatus(null);
            const isDocWhiteCard = value === "White Card" || value === "white_card";
            // Changing the document type mid-form must reset anything tied to
            // the previous type's verification (esp. show_working_rights,
            // which should only ever be true for a verified Visa).
            setDocForm(prev => ({
                ...prev,
                document_name: value,
                document_expiry: isDocWhiteCard ? "01/01/2036" : (prev.document_expiry || ""),
                is_verified: isDocWhiteCard,
                show_working_rights: false,
            }));
        }
        else if (type === "file") {
            const file = files[0];
            if (!file) return;
            await uploadDocFile(file, "file");
        } else setDocForm(prev => ({ ...prev, [name]: value }));
    };

    const handleVerifyDocumentNumber = async () => {
        if (!editingUser?.id) { toast.error("Please save the profile first before verifying documents."); return; }
        if (!docForm.document_no || (!docForm.document_name && !docForm.document_type)) { toast.error("Please enter a document number and select a document type."); return; }

        const { isSecMasterLicense, isAnySecurityLicense } = getNormalizedDocInfo(
            docForm.document_name,
            docForm.document_type
        );

        if (isAnySecurityLicense) {
            const cat = (docForm.document_category || selectedDoc?.document_category || "").toLowerCase();
            const rawState = (editingUser?.state || editingUser?.staff?.state || formData?.state || "").trim();
            if (checkIsDocSelfExpiry(cat, rawState)) {
                return;
            }
            const STATE_NAME_MAP = {
                contractor_document: "Victoria",
                vic: "Victoria",
                victoria: "Victoria",
                nsw_document: "New South Wales",
                nsw: "New South Wales",
                "new south wales": "New South Wales",
                qld_document: "Queensland",
                qld: "Queensland",
                queensland: "Queensland",
                tas_document: "Tasmania",
                tas: "Tasmania",
                tasmania: "Tasmania",
                wa_document: "Western Australia",
                wa: "Western Australia",
                "western australia": "Western Australia",
                sa_document: "South Australia",
                sa: "South Australia",
                "south australia": "South Australia",
                act_document: "Australian Capital Territory",
                act: "Australian Capital Territory",
                "australian capital territory": "Australian Capital Territory",
                nt_document: "Northern Territory",
                nt: "Northern Territory",
                "northern territory": "Northern Territory",
            };
            const staffState = STATE_NAME_MAP[cat] || STATE_NAME_MAP[rawState.toLowerCase()] || rawState;
            if (!staffState) { toast.error("Please add your location first."); return; }
            setVerifyingDoc(true);
            try {
                const resolvedUserType =
                    isSecMasterLicense
                        ? "contractor"
                        : editingUser?.user_type === "sub_contractor"
                            ? "contractor"
                            : editingUser?.user_type || docForm.user_type || "staff";

                const payload = {
                    document_type: isSecMasterLicense ? "Security Master License" : "Security License",
                    license_number: docForm.document_no,
                    state: staffState,
                    user_type: resolvedUserType,
                };

                const res = await submitSecurityLicense("api/documents-online-verification-staffoo", payload, { method: "POST" });
                if (res?.success && res?.expiry) {
                    const expiryStr = isoToDisplay(res.expiry.replace(/\\\//g, "/"));
                    setDocForm(prev => ({ ...prev, document_expiry: expiryStr, is_verified: true, show_working_rights: false }));
                    toast.success(`${isSecMasterLicense ? "Security Master License" : "Security License"} verified. Expiry date locked.`);

                    // If this document already has a file on record, persist the
                    // refreshed expiry right away instead of waiting for the user
                    // to separately hit Save on the document form.
                    const existingFile = selectedDoc?.file || docForm.file_path || docForm.file_url || "";
                    const isExistingRealDoc = Boolean(
                        selectedDoc?.id &&
                        typeof selectedDoc.id === "number" &&
                        !String(selectedDoc.id).startsWith("temp_")
                    );
                    if (existingFile && isExistingRealDoc) {
                        try {
                            const updatePayload = {
                                id: selectedDoc.id,
                                user_id: editingUser.id,
                                no: docForm.no,
                                exp: docForm.exp,
                                document_no: docForm.document_no,
                                document_expiry: expiryStr,
                                file: existingFile,
                                document_name: docForm.document_name,
                                document_type: selectedDoc?.document_type || docForm.document_type || "",
                            };
                            const updateRes = await submit("api/guard-update-documents", updatePayload, { method: "POST" });
                            if (updateRes?.success) {
                                setEditingUser(prev => {
                                    const currentDocs = prev?.documents || prev?.staff?.documents || [];
                                    const updatedDocs = currentDocs.map((d) =>
                                        d.id === selectedDoc.id
                                            ? { ...d, document_expiry: expiryStr, document_no: docForm.document_no }
                                            : d
                                    );
                                    return {
                                        ...prev,
                                        documents: updatedDocs,
                                        staff: prev?.staff ? { ...prev.staff, documents: updatedDocs } : prev?.staff,
                                    };
                                });
                                refetch();
                            }
                        } catch (updateErr) {
                            console.error("Failed to auto-save refreshed expiry date:", updateErr);
                        }
                    }
                } else setDocForm(prev => ({ ...prev, is_verified: false }));
            } catch (err) { toast.error("Verification request failed."); }
            finally { setVerifyingDoc(false); }
            return;
        }

        if (docForm.document_name === "Visa") {
            if (!passportDoc) { toast.error("First add the passport document first"); return; }
            const user = editingUser; const staff = user?.staff || {};
            const fullName = (user?.name || "").trim();
            let givenName = fullName, familyName = fullName;
            const nameParts = fullName.split(/\s+/);
            if (nameParts.length > 1) { givenName = nameParts.slice(0, -1).join(" "); familyName = nameParts[nameParts.length - 1]; }
            const rawDob = staff?.date_of_birth || user?.date_of_birth || formData.date_of_birth || "";
            if (!rawDob) { toast.error("Date of birth is missing."); return; }
            const dobParts = rawDob.split("/"); if (dobParts.length !== 3) { toast.error("Invalid date of birth format."); return; }
            const dobISO = `${dobParts[2]}-${dobParts[1]}-${dobParts[0]}`;
            const originCountry = staff?.origin_country || user?.origin_country || formData.origin_country || "";
            if (!originCountry) { toast.error("Please save your country of birth first."); return; }
            const countryCode = originCountry.toUpperCase().slice(0, 3);
            const passportNumber = passportDoc.document_no.toUpperCase();
            setVerifyingDoc(true);
            try {
                const res = await submit("api/admin/visa-expiry-check", { passport: passportNumber, country: countryCode, family_name: familyName, given_name: givenName, dob: dobISO }, { method: "POST" });
                if (res?.success) {
                    if (res.show_document) {
                        setDocForm(prev => ({ ...prev, document_expiry: "", is_verified: true, show_working_rights: true, working_rights_file_path: "", working_rights_file_url: "", work_entitlement: res.work_entitlement || "" }));
                        toast.success("Visa verified. Please upload your Working Rights document.");
                    } else if (res.expiry) {
                        setDocForm(prev => ({ ...prev, document_expiry: normalizeToDisplay(res.expiry), is_verified: true, show_working_rights: false }));
                        toast.success("Visa verified. Expiry date locked.");
                    }
                } else setDocForm(prev => ({ ...prev, is_verified: false }));
            } catch (err) { toast.error("Visa verification request failed."); }
            finally { setVerifyingDoc(false); }
        }
    };

    const handleDocSubmit = async (e) => {
        e.preventDefault();
        if (!editingUser?.id) { toast.error("Please save the profile first before uploading documents."); return; }

        const isWhiteCard =
            (docForm.document_type || selectedDoc?.document_type) === "white_card" ||
            (docForm.document_name || selectedDoc?.document_name) === "White Card";

        const docNo = (docForm.document_no || "").trim();
        if (!docNo) {
            setDocValidationError("Please enter Document Number.");
            toast.error("Please enter Document Number.");
            return;
        }

        const docExpiry = isWhiteCard ? "01/01/2036" : (docForm.document_expiry || "").trim();
        if (!docForm.show_working_rights && !isWhiteCard && !docExpiry) {
            setDocValidationError("Please enter Expiry Date.");
            toast.error("Please enter a valid expiry date.");
            return;
        }

        if (!docForm.file_path && !selectedDoc?.file) {
            setDocValidationError("Please upload the document file.");
            toast.error("Please upload the document file.");
            return;
        }

        // Verify document number and expiry date against uploaded document
        let rawText = docForm.extracted_text || "";
        if (!rawText && docForm.file) {
            // A new file was just selected — OCR it directly.
            setDocValidating(true);
            setDocValidationStatus("Checking document contents...");
            try {
                const ext = await extractDocumentText(docForm.file);
                if (ext?.success && ext.text) {
                    rawText = ext.text;
                    setDocForm((prev) => ({ ...prev, extracted_text: rawText }));
                }
            } catch (_) {}
            finally {
                setDocValidating(false);
            }
        } else if (!rawText && !docForm.file && (docForm.file_url || docForm.file_path || selectedDoc?.file)) {
            // No new file was selected — this is an edit of an existing,
            // already-uploaded document (e.g. just correcting the number/expiry).
            // Fetch the existing file from the server so it can still be OCR'd
            // and re-verified, instead of silently skipping the check or
            // blocking the user from ever updating metadata without re-uploading.
            setDocValidating(true);
            setDocValidationStatus("Checking existing document contents...");
            try {
                const existingPath = docForm.file_url || docForm.file_path || selectedDoc?.file;
                const fileUrl = /^https?:\/\//i.test(existingPath)
                    ? existingPath
                    : `${apiURL}staff_documents/${existingPath}`;
                const resp = await fetch(fileUrl);
                if (resp.ok) {
                    const blob = await resp.blob();
                    const fileName = existingPath.split("/").pop() || "document";
                    const existingFile = new File([blob], fileName, { type: blob.type });
                    const ext = await extractDocumentText(existingFile, (msg) => setDocValidationStatus(msg));
                    if (ext?.success && ext.text) {
                        rawText = ext.text;
                        setDocForm((prev) => ({ ...prev, extracted_text: rawText }));
                    }
                }
            } catch (err) {
                console.error("Failed to re-check existing document:", err);
            } finally {
                setDocValidating(false);
            }
        }

        if (rawText) {
            const hasDocNumber = isDocumentNumberInText(rawText, docNo);
            const hasExpiry =
                isWhiteCard || isPendingRenewalExpiry(docExpiry)
                    ? true
                    : isExpiryDateInText(rawText, docExpiry);

            if (!hasDocNumber && !hasExpiry) {
                const errMsg = `Document Number "${docNo}" and Expiry Date "${docExpiry}" were not found in the uploaded document.`;
                setDocValidationError(errMsg);
                toast.error("Both Document Number and Expiry Date do not match the uploaded document.");
                return;
            }
            if (!hasDocNumber) {
                const errMsg = `Document Number "${docNo}" was not found in the uploaded document. Please check the document number.`;
                setDocValidationError(errMsg);
                toast.error(`Document Number "${docNo}" was not found in the document.`);
                return;
            }
            if (!hasExpiry) {
                const errMsg = `Expiry Date "${docExpiry}" was not found in the uploaded document. Please check the expiry date.`;
                setDocValidationError(errMsg);
                toast.error(`Expiry Date "${docExpiry}" was not found in the document.`);
                return;
            }
        } else if (docForm.file || docForm.file_path || selectedDoc?.file) {
            const errMsg = `Could not verify Document Number "${docNo}" in the uploaded document. Please upload a clear document image or PDF.`;
            setDocValidationError(errMsg);
            toast.error("Could not verify document number. Please upload a clearer file.");
            return;
        }

        setDocValidationError(null);

        const payload = {
            user_id: editingUser.id, no: docForm.no, exp: docForm.exp, document_no: docNo,
            document_expiry: docForm.show_working_rights ? "" : docExpiry,
            file: docForm.file_path || (selectedDoc?.file ?? ""),
            document_name: docForm.document_name,
            document_type: selectedDoc?.document_type || docForm.document_type || ""
        };
        if (docForm.show_working_rights) payload.working_rights = docForm.working_rights_file_path || (selectedDoc?.working_rights ?? "");

        const isExistingRealDoc = Boolean(
            selectedDoc?.id &&
            typeof selectedDoc.id === "number" &&
            !String(selectedDoc.id).startsWith("temp_")
        );

        if (isExistingRealDoc) payload.id = selectedDoc.id;
        const url = isExistingRealDoc ? "api/guard-update-documents" : "api/guard-add-documents";
        const res = await submit(url, payload, { method: "POST" });
        if (res?.success) {
            toast.success("Document saved successfully!");
            const savedDoc = res.data?.document || res.data || {};
            const savedDocId = savedDoc.id || res.id;
            setEditingUser(prev => {
                const currentDocs = prev?.documents || prev?.staff?.documents || [];
                const updatedDoc = {
                    id: savedDocId || (isExistingRealDoc ? selectedDoc.id : Date.now()),
                    document_name: docForm.document_name,
                    document_type: payload.document_type,
                    document_no: docNo,
                    document_expiry: docForm.show_working_rights ? "" : docExpiry,
                    file: payload.file,
                    working_rights: payload.working_rights || null,
                    ...savedDoc,
                };
                const existingIndex = currentDocs.findIndex((d) => {
                    if (isExistingRealDoc && d.id === selectedDoc.id) return true;
                    const matchByType = d.document_type && d.document_type === payload.document_type;
                    const matchByName = d.document_name && d.document_name.toLowerCase() === docForm.document_name.toLowerCase();
                    return matchByType || matchByName;
                });
                let updatedDocs;
                if (existingIndex !== -1) {
                    updatedDocs = [...currentDocs];
                    updatedDocs[existingIndex] = { ...updatedDocs[existingIndex], ...updatedDoc };
                } else {
                    updatedDocs = [...currentDocs, updatedDoc];
                }
                return {
                    ...prev,
                    documents: updatedDocs,
                    staff: prev?.staff ? { ...prev.staff, documents: updatedDocs } : prev?.staff,
                };
            });
            closeDocumentModal();
            refetch();
        } else {
            toast.error(res?.message || "Failed to save document");
        }
    };

    // ========== Autocomplete, handleSubmit, delete modal (unchanged) ==========
    const autocompleteRef = useRef(null);
    const autocompleteListenerRef = useRef(null);

    useEffect(() => {
        if (!isModalOpen || activeModalTab !== "personal") return;
        let checkGoogleMaps;
        const initAutocomplete = () => {
            const addressInput = document.getElementById("address");
            if (!addressInput || !window.google?.maps?.places) return;
            if (addressInput.getAttribute("data-gmaps-initialized")) return;
            const autocomplete = new window.google.maps.places.Autocomplete(addressInput, {
                fields: ["name", "address_components", "geometry", "formatted_address"],
                componentRestrictions: { country: "au" },
            });
            addressInput.setAttribute("data-gmaps-initialized", "true");
            autocompleteRef.current = autocomplete;
            autocompleteListenerRef.current = autocomplete.addListener("place_changed", () => {
                const place = autocomplete.getPlace();
                if (!place.geometry) return;
                let newCity = "", newState = "", newCountry = "";
                place.address_components?.forEach((component) => {
                    if (component.types.includes("locality")) newCity = component.long_name;
                    if (component.types.includes("administrative_area_level_1")) newState = component.short_name.toLowerCase();
                    if (component.types.includes("country")) newCountry = component.long_name;
                });
                setFormData(prev => ({
                    ...prev,
                    address: place.formatted_address,
                    city: newCity || prev.city,
                    state: newState || prev.state,
                    country: newCountry || prev.country,
                    coordinates: `${place.geometry.location.lat()},${place.geometry.location.lng()}`,
                }));
            });
        };
        checkGoogleMaps = setInterval(() => {
            if (window.google?.maps?.places) { clearInterval(checkGoogleMaps); initAutocomplete(); }
        }, 500);
        initAutocomplete();
        return () => {
            clearInterval(checkGoogleMaps);
            if (autocompleteListenerRef.current && window.google) window.google.maps.event.removeListener(autocompleteListenerRef.current);
            const addressInput = document.getElementById("address");
            if (addressInput) addressInput.removeAttribute("data-gmaps-initialized");
            autocompleteRef.current = null; autocompleteListenerRef.current = null;
        };
    }, [isModalOpen, activeModalTab]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const missing = getMissingPersonalFields();

        if (missing.length > 0) {
            setShowErrors(false);
            setTimeout(() => setShowErrors(true), 10);
            toast.error("Please fill in all required fields.");
            return;
        }

        if (formData.phone && formData.phone.trim() !== "") {
            const phoneRegex = /^(?:\+?61|0)[2-478](?:[\s]*\d){8}$/;
            if (!phoneRegex.test(formData.phone)) { toast.error("Please enter a valid Australian phone number."); return; }
        }
        if (!editingUser && !formData.coordinates) { toast.error("Please select an address from Google suggestions to capture coordinates."); return; }
        if (formData.date_of_birth && !/^\d{2}\/\d{2}\/\d{4}$/.test(formData.date_of_birth)) { toast.error("Please enter the date of birth in DD/MM/YYYY format."); return; }
        const method = editingUser ? "PUT" : "POST";
        const url = editingUser ? `api/admin/update-staff/${editingUser.id}` : `api/admin/create-staff`;
        const payload = { ...formData };
        delete payload.password;
        payload.user_id = 1;
        payload.is_control_room_license = formData.is_control_room_license ? 1 : 0;
        setEmailServerError("");
        try {
            const res = await submit(url, payload, { method });
            if (res?.success) {
                toast.success(editingUser ? "Staff member updated successfully!" : "Staff member created successfully!");
                refetch();
                const createdUser = res.data?.user || res.data?.guard || res.data || res.user || (res.id ? res : { id: res.data?.id, ...payload });
                const newUserId = createdUser?.id || res.data?.id || res.id;
                let docs = createdUser?.documents || [];

                if ((!docs || docs.length === 0) && newUserId) {
                    try {
                        const editRes = await submit(`api/user-edit/${newUserId}`, undefined, { method: "GET" });
                        if (editRes?.data?.documents && editRes.data.documents.length > 0) {
                            docs = editRes.data.documents;
                        } else if (editRes?.documents && editRes.documents.length > 0) {
                            docs = editRes.documents;
                        }
                    } catch (fetchErr) {
                        console.error("Failed to load documents for newly created user", fetchErr);
                    }
                }

                const userToSet = {
                    ...payload,
                    id: newUserId,
                    documents: docs,
                    staff: createdUser?.staff || {
                        phone: payload.phone,
                        gender: payload.gender,
                        staff_document_type: payload.staff_document_type,
                        security_license_no: payload.security_license_no,
                        date_of_birth: payload.date_of_birth,
                        origin_country: payload.origin_country,
                    },
                    ...createdUser,
                };
                setEditingUser(userToSet);
                setActiveModalTab("documents");
            } else {
                if (/already|taken|exist/i.test(res?.error) || res?.data?.errors?.email) {
                    setEmailServerError("Email already exists.");
                }
            }
        } catch (err) { toast.error(err.message || "Submission failed"); }
    };

    const [togglingApprovalId, setTogglingApprovalId] = useState(null);
    const isUserApproved = (user) => {
        if (!user) return false;
        const candidates = [
            user.admin_approved,
            user.is_approved,
            user.approved,
            user.staff?.admin_approved,
            user.staff?.is_approved,
        ];
        const raw = candidates.find((v) => v !== undefined && v !== null);
        return [1, "1", true, "true"].includes(raw);
    };
    const handleToggleApproval = async (user) => {
        if (!user?.id) return;
        const nextApproved = isUserApproved(user) ? 0 : 1;
        setTogglingApprovalId(user.id);
        const res = await submit(
            `api/user-approved-status/${user.id}`,
            { admin_approved: nextApproved },
            { method: "POST", headers: { id: user.id } }
        );
        setTogglingApprovalId(null);
        if (!res || res.success === false) return;
        setStaff((prev) =>
            prev.map((u) =>
                u.id === user.id
                    ? {
                          ...u,
                          admin_approved: nextApproved,
                          is_approved: nextApproved,
                          staff: u.staff ? { ...u.staff, admin_approved: nextApproved } : u.staff,
                      }
                    : u
            )
        );
        toast.success(`Staff ${nextApproved ? "approved" : "unapproved"} successfully!`);
        refetch();
    };

    const USER_TYPE_LABELS = { customer: "Client", contractor: "Resource Partner", staff: "Staff" };
    // Staffoo Staff records are always user_type "staff" here, so the only valid targets are contractor and client.
    const CHANGE_TYPE_OPTIONS = ["contractor", "customer"];
    const [changingTypeId, setChangingTypeId] = useState(null);
    const [changeTypeTarget, setChangeTypeTarget] = useState(null); // { user, newType }

    const requestChangeUserType = (user, newType) => {
        if (!user?.id || !newType) return;
        setChangeTypeTarget({ user, newType });
    };

    const closeChangeTypeModal = () => {
        if (changingTypeId) return;
        setChangeTypeTarget(null);
    };

    const confirmChangeUserType = async () => {
        if (!changeTypeTarget) return;
        const { user, newType } = changeTypeTarget;

        setChangingTypeId(user.id);
        const res = await submit(
            "api/change-user-type",
            { user_id: user.id, user_type: newType },
            { method: "POST" }
        );
        setChangingTypeId(null);
        setChangeTypeTarget(null);
        if (!res || res.success === false) return;

        toast.success(`User type changed to ${USER_TYPE_LABELS[newType]} successfully!`);
        refetch();
    };

    const openDeleteModal = (user) => { setDeleteTarget(user); setIsDeleteModalOpen(true); };
    const closeDeleteModal = () => { if (deleteLoading) return; setIsDeleteModalOpen(false); setDeleteTarget(null); };
    const confirmDelete = async () => {
        if (!deleteTarget?.id) return;
        try {
            setDeleteLoading(true);
            const res = await submit(`api/admin/staff-delete/${deleteTarget.id}`, null, { method: "DELETE" });
            if (res.success) { toast.success("Staff member deleted successfully!"); refetch(); closeDeleteModal(); }
        } catch (err) { toast.error("Delete failed: " + err.message); }
        finally { setDeleteLoading(false); }
    };

    const isDocSelfExpiryState = checkIsDocSelfExpiry(
        docForm.document_category || selectedDoc?.document_category || "",
        editingUser?.state || editingUser?.staff?.state || formData?.state || ""
    );

    const { isAnySecurityLicense } = getNormalizedDocInfo(
        docForm.document_name || selectedDoc?.document_name,
        docForm.document_type || selectedDoc?.document_type
    );

    const isLicenseRequiringVerify = !isDocSelfExpiryState && isAnySecurityLicense;

    // ── Document Number field (varies by document type); reused inside a
    // two-column desktop row alongside Expiry Date / other paired fields.
    const documentNumberField = docForm.document_name === "Visa" ? (
        <>
            {passportDoc ? (
                <>
                    <label className="form-label fw-semibold">Passport Number for Verification</label>
                    <div className="input-group mb-2">
                        <input type="text" className="form-control" value={passportDoc.document_no} readOnly disabled />
                        <button type="button" className="btn btn-outline-primary" onClick={handleVerifyDocumentNumber} disabled={verifyingDoc}>{verifyingDoc ? "Verifying..." : "Verify Visa"}</button>
                    </div>
                </>
            ) : (
                <div className="alert alert-warning py-2 mb-2"><i className="fa fa-exclamation-triangle me-2" />Please add the passport document first.</div>
            )}
            <label className="form-label fw-semibold">Visa Grant Number <span className="text-danger">*</span></label>
            <input type="text" className="form-control" value={docForm.document_no} onChange={handleDocNumberChange} required />
        </>
    ) : isLicenseRequiringVerify ? (
        <>
            <label className="form-label fw-semibold">Document Number <span className="text-danger">*</span></label>
            <div className="input-group">
                <input type="text" className="form-control" value={docForm.document_no} onChange={handleDocNumberChange} required />
                <button type="button" className="btn btn-outline-primary" onClick={handleVerifyDocumentNumber} disabled={verifyingDoc || !docForm.document_no}>{verifyingDoc ? "Verifying..." : "Verify"}</button>
            </div>
        </>
    ) : (
        <>
            <label className="form-label fw-semibold">Document Number <span className="text-danger">*</span></label>
            <input type="text" className="form-control" value={docForm.document_no} onChange={handleDocNumberChange} required />
        </>
    );

    if (loading && staff.length === 0) return <Loader />;

    return (
        <div className="dashboard-main">
            <style>{`
        :root {
          --navy-950: #0a1930; --navy-900: #0e2340; --teal: #0A7C6E; --teal-dark: #075e53;
          --teal-tint: #f0fdf9; --teal-border: #d1fae5; --amber: #d97706; --success: #16a34a;
          --danger: #dc2626; --ink: #0f172a; --slate: #1e293b; --muted: #64748b;
          --line: #e2e8f0; --line-soft: #f1f5f9; --surface: #ffffff; --canvas: #f8fafc;
        }
        .staff-hero {
          position: relative;
          background: linear-gradient(135deg, var(--navy-950) 0%, var(--navy-900) 65%, #0f2f52 100%);
          border-radius: 22px; padding: 34px 36px 46px; overflow: hidden; isolation: isolate; margin-bottom: 1.5rem;
        }
        .pac-container { z-index: 10000 !important; }
        .staff-hero::before {
          content: ""; position: absolute; inset: 0;
          background-image: radial-gradient(rgba(255,255,255,0.10) 1px, transparent 1px); background-size: 22px 22px; opacity: 0.35; z-index: -1;
        }
        .staff-hero::after {
          content: ""; position: absolute; top: -60px; right: -60px; width: 260px; height: 260px; border-radius: 50%;
          background: radial-gradient(circle, rgba(10,124,110,0.45) 0%, rgba(10,124,110,0) 70%); z-index: -1;
        }
        .staff-hero-eyebrow {
          display: inline-flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #6ee7d8; margin-bottom: 10px;
        }
        .staff-hero-eyebrow .dot { width: 7px; height: 7px; border-radius: 50%; background: #34d399; box-shadow: 0 0 0 4px rgba(52,211,153,0.18); }
        .staff-hero h1 { color: #fff; font-size: 28px; font-weight: 800; letter-spacing: -0.4px; margin: 0 0 6px; }
        .staff-hero p { color: rgba(255,255,255,0.62); font-size: 14px; margin: 0; text-transform: none; }
        .content-card {
          background: var(--surface); border-radius: 18px; box-shadow: 0 4px 14px rgba(15,23,42,0.06); border: 1px solid var(--line-soft); overflow: hidden; margin-bottom: 1.5rem;
        }
        .table-modern { width: 100%; border-collapse: separate; border-spacing: 0; }
        .table-modern thead th { background: var(--teal); color: #fff; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; padding: 14px 16px; border-bottom: none; border-right: 1px solid rgba(255,255,255,0.1); }
        .table-modern thead th:last-child { border-right: none; }
        .table-modern tbody tr { transition: background 0.15s; }
        .table-modern tbody tr:hover { background: rgba(248,250,252,0.6); }
        .table-modern tbody td { padding: 16px 16px; vertical-align: middle; border-bottom: 1px solid var(--line-soft); }
        .table-modern tbody tr:last-child td { border-bottom: none; }
        .badge-premium { display: inline-flex; align-items: center; gap: 5px; padding: 4px 12px; border-radius: 20px; font-size: 11.5px; font-weight: 700; text-transform: capitalize; border: 1px solid; }
        .badge-success { background: rgba(22,163,74,0.08); color: #16a34a; border-color: rgba(22,163,74,0.3); }
        .badge-danger { background: rgba(220,38,38,0.08); color: #dc2626; border-color: rgba(220,38,38,0.3); }
        .btn-outline-premium { background: #fff; border: 1px solid var(--line); color: var(--slate); border-radius: 10px; font-weight: 600; padding: 6px 12px; transition: all 0.15s; display: inline-flex; align-items: center; gap: 5px; }
        .btn-outline-premium:hover { background: var(--line-soft); border-color: #cbd5e1; }
        .page-btn { width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--line); background: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13.5px; color: var(--slate); transition: all 0.15s; cursor: pointer; }
        .page-btn:hover { background: var(--line-soft); border-color: #cbd5e1; }
        .page-btn.active { background: var(--teal); color: #fff; border-color: var(--teal); box-shadow: 0 4px 10px -2px rgba(10,124,110,0.4); }
        .page-btn:disabled { opacity: 0.45; pointer-events: none; }
        .add-btn { background: var(--teal); color: #fff; border: none; border-radius: 30px; padding: 0.6rem 1.5rem; font-weight: 700; font-size: 0.9rem; box-shadow: 0 6px 14px -4px rgba(10,124,110,0.45); transition: transform 0.15s, box-shadow 0.15s; }
        .add-btn:hover { transform: translateY(-1px); box-shadow: 0 10px 18px -4px rgba(10,124,110,0.5); }
        @media (max-width: 767.98px) { .staff-hero { padding: 26px 20px 40px; border-radius: 18px; } .staff-hero h1 { font-size: 22px; } }
      `}</style>

            {/* Hero header */}
            <div className="staff-hero">
                <span className="staff-hero-eyebrow"><span className="dot"></span> Staffoo</span>
                <h1>Staff Management</h1>
                <p style={{ textTransform: "none" }}>Manage permissions and details for your team members.</p>
            </div>

            {/* Tabs & Add button */}
            <div className="content-card p-3">
                <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap">
                    <div className="d-flex align-items-center gap-3">
                        <div style={{ width: 36, height: 36, background: "rgba(10,124,110,0.08)", color: "#0A7C6E", borderRadius: 10 }} className="d-flex align-items-center justify-content-center">
                            <i className="fa-solid fa-users"></i>
                        </div>
                        <h3 className="mb-0 fw-bold" style={{ color: "#1e293b" }}>Team Members</h3>
                    </div>

                    <div className="d-flex align-items-center gap-2 flex-wrap flex-grow-1 justify-content-md-end">
                        {/* Search Bar */}
                        <div className="position-relative" style={{ minWidth: "220px", maxWidth: "340px", flex: "1 1 220px" }}>
                            <i className="fa-solid fa-magnifying-glass position-absolute text-muted" style={{ left: "14px", top: "50%", transform: "translateY(-50%)", fontSize: "0.85rem", pointerEvents: "none" }}></i>
                            <input
                                type="text"
                                className="form-control"
                                placeholder="Search staff..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{
                                    paddingLeft: "38px",
                                    paddingRight: search ? "36px" : "14px",
                                    height: "38px",
                                    borderRadius: "50px",
                                    border: "1px solid #cbd5e1",
                                    fontSize: "0.85rem",
                                    background: "#f8fafc",
                                    transition: "all 0.15s ease",
                                }}
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className="btn btn-link position-absolute p-0 text-muted"
                                    style={{ right: "14px", top: "50%", transform: "translateY(-50%)", textDecoration: "none", fontSize: "0.8rem" }}
                                    title="Clear search"
                                >
                                    <i className="fa-solid fa-xmark"></i>
                                </button>
                            )}
                        </div>

                        {/* Rows per page dropdown */}
                        <div className="d-flex align-items-center gap-1.5">
                            <select
                                className="form-select"
                                value={perPage}
                                onChange={(e) => {
                                    setPerPage(Number(e.target.value));
                                    setPage(1);
                                }}
                                title="Rows per page"
                                style={{
                                    height: "38px",
                                    borderRadius: "50px",
                                    borderColor: "#cbd5e1",
                                    fontSize: "0.825rem",
                                    fontWeight: 600,
                                    color: "#334155",
                                    padding: "0 28px 0 14px",
                                    cursor: "pointer",
                                    background: "#f8fafc",
                                    minWidth: "110px",
                                }}
                            >
                                <option value={20}>20 / page</option>
                                <option value={50}>50 / page</option>
                                <option value={100}>100 / page</option>
                                <option value={200}>200 / page</option>
                            </select>
                        </div>

                        <button className="btn add-btn px-4" onClick={() => openModal()} style={{ height: '38px', display: 'inline-flex', alignItems: 'center' }}>
                            <i className="fa-solid fa-plus me-1"></i> Add Staff
                        </button>
                    </div>
                </div>

                {/* State Filter Pills */}
                <div className="state-pills-bar d-flex align-items-center justify-content-between gap-3 flex-wrap mt-3 pt-3 border-top">
                    <div className="d-flex align-items-center gap-3 flex-wrap">
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                            {AUSTRALIAN_STATE_PILLS.map((pill) => {
                                const isActive = selectedState === pill.value;
                                const count = stateCounts[pill.value];
                                return (
                                    <button
                                        key={pill.value}
                                        type="button"
                                        onClick={() => handleSelectState(pill.value)}
                                        className={`state-pill-btn ${isActive ? "active" : ""}`}
                                        style={{
                                            border: isActive ? "none" : "1px solid #e2e8f0",
                                            background: isActive
                                                ? "linear-gradient(135deg, #0A7C6E 0%, #075e53 100%)"
                                                : "#ffffff",
                                            color: isActive ? "#ffffff" : "#475569",
                                            padding: count !== undefined ? "5px 10px 5px 14px" : "6px 14px",
                                            borderRadius: "50px",
                                            fontSize: "0.825rem",
                                            fontWeight: isActive ? 600 : 500,
                                            cursor: "pointer",
                                            transition: "all 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
                                            boxShadow: isActive
                                                ? "0 4px 12px rgba(10, 124, 110, 0.3)"
                                                : "0 1px 2px rgba(0,0,0,0.03)",
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "7px",
                                        }}
                                    >
                                        <span>{pill.label}</span>
                                        {count !== undefined && (
                                            <span
                                                className="badge rounded-pill state-pill-badge"
                                                style={{
                                                    fontSize: "0.72rem",
                                                    fontWeight: 700,
                                                    padding: "2px 7px",
                                                    minWidth: "20px",
                                                    height: "19px",
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    background: isActive
                                                        ? "rgba(255, 255, 255, 0.28)"
                                                        : (count || 0) > 0
                                                            ? "rgba(10, 124, 110, 0.12)"
                                                            : "#f1f5f9",
                                                    color: isActive
                                                        ? "#ffffff"
                                                        : (count || 0) > 0
                                                            ? "#0A7C6E"
                                                            : "#94a3b8",
                                                    border: isActive
                                                        ? "1px solid rgba(255, 255, 255, 0.45)"
                                                        : (count || 0) > 0
                                                            ? "1px solid rgba(10, 124, 110, 0.25)"
                                                            : "1px solid #e2e8f0",
                                                    lineHeight: 1,
                                                    transition: "all 0.15s ease",
                                                }}
                                            >
                                                {count || 0}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div className="text-muted small fw-semibold pe-2">
                        Total: <strong>{totalItems}</strong> records
                    </div>
                </div>
            </div>

            {error && (
                <div className="alert alert-danger border-0 rounded-3 d-flex align-items-center gap-2 py-3 mb-3">
                    <i className="fa-solid fa-circle-exclamation"></i> {error.message}
                </div>
            )}

            {/* Table card */}
            <div className="content-card mb-4" style={{ overflow: "hidden" }}>
                <div className="table-responsive position-relative" style={{ overflowX: "auto", minHeight: "320px" }}>
                    {loading && (
                        <div
                            className="d-flex align-items-center justify-content-center"
                            style={{
                                position: "absolute",
                                inset: 0,
                                background: "rgba(255, 255, 255, 0.65)",
                                backdropFilter: "blur(3px)",
                                zIndex: 20,
                            }}
                        >
                            <Loader />
                        </div>
                    )}
                    <table className="table-modern m-0">
                        <thead>
                            <tr>
                                <th style={{ textAlign: "center", width: "60px" }}>Photo</th>
                                <th style={{ textAlign: "left" }}>Name and Email</th>
                                <th style={{ textAlign: "left" }}>Phone</th>
                                <th style={{ textAlign: "left" }}>Status</th>
                                <th style={{ textAlign: "center" }}>Approved</th>
                                <th style={{ textAlign: "left" }}>Location</th>
                                <th style={{ textAlign: "left" }}>Created At</th>
                                <th style={{ textAlign: "center" }}>Change Type</th>
                                <th style={{ textAlign: "center" }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {staff.length > 0 ? (
                                staff.map(user => {
                                    const profileImage = user?.staff?.profile_image || null;
                                    const imageUrl = profileImage
                                        ? profileImage.startsWith("http") ? profileImage : `${apiURL}storage/${profileImage}`
                                        : null;
                                    const userCity = (user.city || "").trim();
                                    const userState = (user.state || user.staff?.state || "").trim();
                                    const displayState = userState ? (userState.length <= 3 ? userState.toUpperCase() : (userState.charAt(0).toUpperCase() + userState.slice(1))) : "";
                                    return (
                                        <tr key={user.id}>
                                            <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                                                <div className="d-flex justify-content-center"><Avatar src={imageUrl} name={user.name} size={40} /></div>
                                            </td>
                                            <td>
                                                <div className="fw-bold text-dark">{user.name}</div>
                                                <div className="text-muted small" style={{ textTransform: "none" }}>{user.email}</div>
                                            </td>
                                            <td><div className="text-dark small">{user.staff?.phone || "N/A"}</div></td>
                                            <td><span className={getStatusBadgeClass(isUserActive(user))}>{isUserActive(user) ? "Active" : "Inactive"}</span></td>
                                            <td style={{ textAlign: "center" }}>
                                                <div className="form-check form-switch d-flex justify-content-center m-0">
                                                    <input
                                                        className="form-check-input"
                                                        type="checkbox"
                                                        role="switch"
                                                        title={isUserApproved(user) ? "Approved" : "Not Approved"}
                                                        checked={isUserApproved(user)}
                                                        disabled={togglingApprovalId === user.id}
                                                        onChange={() => handleToggleApproval(user)}
                                                    />
                                                </div>
                                            </td>
                                            <td>
                                                {userCity && displayState ? (
                                                    <>
                                                        {userCity}{" "}
                                                        <span className="text-muted small">({displayState})</span>
                                                    </>
                                                ) : userCity ? (
                                                    userCity
                                                ) : displayState ? (
                                                    displayState
                                                ) : (
                                                    "—"
                                                )}
                                            </td>
                                            <td><span className="small">{user.created_at ? new Date(user.created_at).toLocaleDateString("en-AU", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—"}</span></td>
                                            <td style={{ textAlign: "center" }}>
                                                <select
                                                    className="form-select form-select-sm"
                                                    style={{ fontSize: "0.78rem", minWidth: "140px" }}
                                                    value=""
                                                    disabled={changingTypeId === user.id}
                                                    onChange={(e) => {
                                                        const newType = e.target.value;
                                                        e.target.value = "";
                                                        requestChangeUserType(user, newType);
                                                    }}
                                                >
                                                    <option value="" disabled>{changingTypeId === user.id ? "Changing..." : "Change Type"}</option>
                                                    {CHANGE_TYPE_OPTIONS.map((t) => (
                                                        <option key={t} value={t}>{USER_TYPE_LABELS[t]}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td style={{ textAlign: "center" }}>
                                                <div className="d-flex gap-2 justify-content-center">
                                                    <button className="btn btn-outline-premium btn-sm" title="View Profile" onClick={() => openModal(user, true)}><i className="fa-solid fa-eye"></i></button>
                                                    <button className="btn btn-outline-premium btn-sm" title="Edit Staff" onClick={() => openModal(user, false)}><i className="fa-solid fa-pen-to-square"></i></button>
                                                    <button className="btn btn-outline-premium btn-sm" title="Delete Staff" onClick={() => openDeleteModal(user)}><i className="fa-solid fa-trash text-danger"></i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={9} className="text-center py-5 text-muted" style={{ textTransform: "none" }}>
                                        <i className="fa-solid fa-users-slash d-block fs-3 mb-2 opacity-50"></i>
                                        No staff records found{selectedState !== 'all' ? ` for ${AUSTRALIAN_STATE_PILLS.find(p => p.value === selectedState)?.label || selectedState}` : ""}{debouncedSearch ? ` matching "${debouncedSearch}"` : ""}.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination inside card footer */}
                <TablePagination
                    currentPage={page}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    perPage={perPage}
                    onPageChange={(newPage) => setPage(newPage)}
                    onPerPageChange={(newPerPage) => {
                        setPerPage(newPerPage);
                        setPage(1);
                    }}
                    loading={loading}
                />
            </div>

            {/* Main modal (unchanged) */}
            {isModalOpen && (
                <div className="full-screen-modal" style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", zIndex: 1060, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(8px)", display: "flex", justifyContent: "center", alignItems: "center" }}>
                    <div className="modal-inner-content" style={{ width: "95%", maxWidth: "1200px", height: "90vh", background: "#ffffff", borderRadius: "20px", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
                        <div className="px-4 py-3 border-bottom bg-white d-flex justify-content-between align-items-center">
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                                <h4 className="fw-bold mb-0">
                                    {isViewMode
                                        ? `${editingUser?.name || "Staff"} Profile`
                                        : editingUser
                                        ? "Update Staff Profile"
                                        : "Add New Staff"}
                                </h4>
                            </div>
                            <button className="btn-close shadow-none" onClick={closeModal}></button>
                        </div>
                        <div className="flex-grow-1 overflow-auto px-4 py-4" onScroll={() => { if (document.activeElement?.id === "address") document.activeElement.blur(); }}>
                            {isViewMode && editingUser ? (
                                <UserProfileView
                                    user={editingUser}
                                    userType="staff"
                                    isStaffooStaff={true}
                                    documents={staffDocuments}
                                    staffPointsData={staffPointsData}
                                    renderVerificationForms={
                                        <StaffOnboardingForms submit={submit} userId={editingUser?.id} contractorId={1} />
                                    }
                                />
                            ) : (
                                <>
                                    <div className="modal-tabs-container mb-4" style={{ background: "#f3f4f6", padding: 4, borderRadius: 12, display: "inline-flex", flexWrap: "wrap", gap: 4 }}>
                                        <button type="button" className={`btn ${activeModalTab === "personal" ? "btn-dark" : "btn-light"} ${showErrors && getMissingPersonalFields().length > 0 ? "shake-red" : ""} border-0`} onClick={() => handleTabClick("personal")} style={{ borderRadius: 8, fontWeight: 600, fontSize: "0.85rem", padding: "0.5rem 1rem" }}>
                                            Personal Information
                                        </button>
                                        <button type="button" className={`btn ${activeModalTab === "documents" ? "btn-dark" : "btn-light"} ${showDocErrors && !isDocumentsComplete ? "shake-red" : ""} border-0`} onClick={() => handleTabClick("documents")} style={{ borderRadius: 8, fontWeight: 600, fontSize: "0.85rem", padding: "0.5rem 1rem" }}>Documents</button>
                                        <button type="button" className={`btn ${activeModalTab === "onboarding" ? "btn-dark" : "btn-light"} border-0`} onClick={() => handleTabClick("onboarding")} style={{ borderRadius: 8, fontWeight: 600, fontSize: "0.85rem", padding: "0.5rem 1rem" }}>Verification Forms</button>
                                        {isUserActive(editingUser) && (
                                            <button type="button" className={`btn ${activeModalTab === "agreement" ? "btn-dark" : "btn-light"} border-0`} onClick={() => handleTabClick("agreement")} style={{ borderRadius: 8, fontWeight: 600, fontSize: "0.85rem", padding: "0.5rem 1rem" }}>Employment Agreement</button>
                                        )}
                                    </div>

                                    {activeModalTab === "personal" ? (
                                        <ProfileForm
                                            showErrors={showErrors}
                                            forceShowAllStaffFields={true}
                                            profileImageUrl={getProfileImageUrlFromUserdata(editingUser)}
                                            formData={{ ...formData, abn: "", acn: "", company_name: "" }}
                                            onChange={handleProfileFormChange}
                                            onSubmit={handleSubmit}
                                            loading={submitLoading}
                                            isEdit={!!editingUser}
                                            userType="staff"
                                            onChangePhone={() => { }}
                                            isPhoneVerified={false}
                                            isStaffooStaff={true}
                                            emailServerError={emailServerError}
                                            footer={<></>}
                                        />
                                    ) : activeModalTab === "documents" ? (
                                        <div>
                                            {/* 100-Point Identification Check Progress Bar */}
                                            <div
                                                className="p-3 p-md-4 rounded-3 mb-4 shadow-sm"
                                                style={{
                                                    background: (staffPointsData.totalPoints || 0) >= 100 ? "#f0fdf4" : "#f8fafc",
                                                    border: `1px solid ${(staffPointsData.totalPoints || 0) >= 100 ? "#86efac" : "#e2e8f0"}`,
                                                    borderLeft: `5px solid ${(staffPointsData.totalPoints || 0) >= 100 ? "#16a34a" : "#0A7C6E"}`,
                                                }}
                                            >
                                                <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-3 mb-2">
                                                    <div>
                                                        <h6 className="fw-bold mb-1" style={{ color: "#0f172a" }}>
                                                            <i className="fa-solid fa-id-card me-2" style={{ color: "#0A7C6E" }}></i>
                                                            100-Point Identification Check
                                                        </h6>
                                                        <p className="text-muted small mb-0" style={{ textTransform: "none" }}>
                                                            Upload eligible identity documents to reach a minimum of <strong>100 points</strong> to proceed to verification forms.
                                                        </p>
                                                    </div>
                                                    <div className="text-end flex-shrink-0">
                                                        <span
                                                            className="badge fs-6 px-3 py-2 rounded-pill fw-bold"
                                                            style={{
                                                                backgroundColor: (staffPointsData.totalPoints || 0) >= 100 ? "#16a34a" : "#0A7C6E",
                                                                color: "#fff",
                                                            }}
                                                        >
                                                            {(staffPointsData.totalPoints || 0) >= 100
                                                                ? "100 points completed"
                                                                : `${staffPointsData.totalPoints || 0} / 100 Points`}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="progress mt-2" style={{ height: "10px", backgroundColor: "#e2e8f0", borderRadius: "10px" }}>
                                                    <div
                                                        className="progress-bar progress-bar-striped"
                                                        role="progressbar"
                                                        style={{
                                                            width: `${Math.min(100, (staffPointsData.totalPoints || 0))}%`,
                                                            backgroundColor: (staffPointsData.totalPoints || 0) >= 100 ? "#16a34a" : "#0A7C6E",
                                                            transition: "width 0.4s ease",
                                                        }}
                                                        aria-valuenow={staffPointsData.totalPoints || 0}
                                                        aria-valuemin="0"
                                                        aria-valuemax="100"
                                                    ></div>
                                                </div>
                                                {(staffPointsData.totalPoints || 0) >= 100 ? (
                                                    <div className="d-flex align-items-center gap-2 mt-2 text-success small fw-semibold">
                                                        <i className="fa-solid fa-circle-check"></i>
                                                        <span>Requirement met! You have reached 100+ points and can proceed.</span>
                                                    </div>
                                                ) : (
                                                    <div className="d-flex align-items-center gap-2 mt-2 text-muted small">
                                                        <i className="fa-solid fa-circle-info text-primary"></i>
                                                        <span>Need <strong>{Math.max(0, 100 - (staffPointsData.totalPoints || 0))} more points</strong> to unlock next step.</span>
                                                    </div>
                                                )}
                                            </div>

                                            <DocumentTable documents={staffDocuments} userType="staff" onAddFile={openDocumentModal} showDocErrors={showDocErrors} isStaffooStaff={true} readOnly={isViewMode} />
                                        </div>
                                    ) : activeModalTab === "onboarding" ? (
                                        <div><StaffOnboardingForms submit={submit} userId={editingUser?.id} contractorId={1} /></div>
                                    ) : activeModalTab === "agreement" && isUserActive(editingUser) ? (
                                        <StaffEmploymentAgreementTab userId={editingUser?.id} />
                                    ) : (
                                        <div className="text-center text-muted py-5">
                                            This staff member isn't active yet — the Employment Agreement tab becomes available once their account is activated.
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                        <div className="px-4 py-3 border-top bg-light d-flex justify-content-end gap-2">
                            {isViewMode ? (
                                <button type="button" className="btn btn-dark rounded-pill px-5 fw-bold shadow-sm" onClick={closeModal} style={{ minHeight: 44 }}>Close</button>
                            ) : (
                                <>
                                    <button type="button" className="btn btn-light rounded-pill px-5 fw-bold text-muted border" onClick={closeModal} style={{ minHeight: 44 }}>Close</button>
                                    {activeModalTab === "personal" && (
                                        <button type="submit" form="profile-form" className="btn btn-dark rounded-pill px-5 fw-bold shadow-sm" disabled={submitLoading} style={{ minHeight: 44 }}>
                                            {submitLoading ? "Saving..." : "Save & Next"}
                                        </button>
                                    )}
                                    {activeModalTab === "documents" && (
                                        <button type="button" className="btn btn-dark rounded-pill px-5 fw-bold shadow-sm" onClick={() => handleTabClick("onboarding")} style={{ minHeight: 44 }}>
                                            Next: Verification Forms
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Document Modal */}
            <PremiumModal open={showDocModal} onClose={closeDocumentModal} wide title={selectedDoc ? "Update Document" : "Add New Document"}>
                <form onSubmit={handleDocSubmit} className="d-flex flex-column gap-1">
                    {/* Document Type */}
                    <div className="mb-3">
                        <label className="form-label fw-semibold">Document Type</label>
                        <select
                            className="form-control"
                            name="document_name"
                            value={docForm.document_name}
                            onChange={handleDocFormChange}
                            required
                            disabled={!!selectedDoc}
                        >
                            <option value="">Select Type</option>
                            {DOC_TYPES.map((doc) => (
                                <option key={doc.value} value={doc.value}>
                                    {capitalizeWords(doc.label)}
                                </option>
                            ))}

                            {/* Fallback: show the actual DB value if not in DOC_TYPES */}
                            {docForm.document_name &&
                                !DOC_TYPES.some((t) => t.value === docForm.document_name) && (
                                    <option value={docForm.document_name} disabled>
                                        {capitalizeWords(docForm.document_name)}
                                    </option>
                                )}
                        </select>
                    </div>

                    {/* Working Rights block */}
                    {docForm.show_working_rights ? (
                        <>
                            <div className="mb-3">{documentNumberField}</div>

                            {/* Work Entitlement Badge */}
                            {docForm.work_entitlement && (
                                <div className="mb-3">
                                    <span
                                        className="d-inline-flex align-items-center rounded-pill px-3 py-2"
                                        style={{
                                            background: "#DCFCE7",
                                            border: "1px solid #86EFAC",
                                            color: "#166534",
                                            fontSize: "0.8rem",
                                            fontWeight: 600,
                                        }}
                                    >
                                        <i className="fa-solid fa-briefcase me-2" style={{ fontSize: "0.75rem" }} />
                                        <span style={{ opacity: 0.8, marginRight: 6 }}>Work Entitlement:</span>
                                        <strong className="text-uppercase">{docForm.work_entitlement}</strong>
                                    </span>
                                </div>
                            )}

                            {/* Attachments side-by-side on desktop */}
                            <div className="row g-3">
                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">Upload Working Rights Document <span className="text-danger">*</span></label>
                                    <label
                                        className="position-relative p-3 text-center w-100 d-flex flex-column align-items-center justify-content-center"
                                        style={{
                                            minHeight: "200px",
                                            cursor: "pointer",
                                            border: dragActiveField === "working_rights_file" ? "2px dashed #0A7C6E" : "2px dashed #cbd5e1",
                                            backgroundColor: dragActiveField === "working_rights_file" ? "#f0fdf4" : "#f8fafc",
                                            borderRadius: "12px",
                                            transition: "all 0.2s ease-in-out",
                                            overflow: "hidden"
                                        }}
                                        onDragOver={(e) => handleDragOver(e, "working_rights_file")}
                                        onDragLeave={(e) => handleDragLeave(e, "working_rights_file")}
                                        onDrop={(e) => handleDrop(e, "working_rights_file")}
                                    >
                                        {docForm.working_rights_file_url ? (
                                            <div className="d-flex flex-column align-items-center w-100 p-2">
                                                {docForm.working_rights_file_url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                                                    <img
                                                        src={docForm.working_rights_file_url.startsWith("http") ? docForm.working_rights_file_url : `${apiURL}staff_documents/${docForm.working_rights_file_url}`}
                                                        alt="Working Rights"
                                                        style={{ width: "100%", maxHeight: "140px", objectFit: "contain", borderRadius: "8px", opacity: uploadLoading ? 0.3 : 1 }}
                                                    />
                                                ) : (
                                                    <div className="text-center py-2">
                                                        <i className="fa-solid fa-file-pdf fa-3x text-danger mb-2"></i>
                                                        <div>
                                                            <a style={{ color: "#0A7C6E", fontWeight: "600", fontSize: "0.9rem" }} href={`${apiURL}staff_documents/${docForm.working_rights_file_url}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                                                                <i className="fa-solid fa-arrow-up-right-from-square me-1" style={{ fontSize: "0.75rem" }}></i>
                                                                View Uploaded Document
                                                            </a>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="mt-3 text-center">
                                                    <div className="fw-semibold small d-flex align-items-center justify-content-center gap-1" style={{ color: "#0A7C6E" }}>
                                                        <i className="fa-solid fa-cloud-arrow-up"></i> Drag & drop or click to replace file
                                                    </div>
                                                    <div className="text-muted small mt-1" style={{ fontSize: "0.75rem" }}>
                                                        Select a new file from your computer to update
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="text-center p-3 d-flex flex-column align-items-center justify-content-center">
                                                <div
                                                    className="d-inline-flex align-items-center justify-content-center mb-2 rounded-circle"
                                                    style={{
                                                        width: "52px",
                                                        height: "52px",
                                                        backgroundColor: dragActiveField === "working_rights_file" ? "#DCFCE7" : "#F1F5F9",
                                                        color: dragActiveField === "working_rights_file" ? "#15803D" : "#0A7C6E",
                                                        transition: "all 0.2s ease"
                                                    }}
                                                >
                                                    <i className="fa-solid fa-cloud-arrow-up fa-lg"></i>
                                                </div>
                                                <p className="fw-bold text-dark mb-1" style={{ fontSize: "0.925rem" }}>
                                                    Drag & drop your file here, or <span style={{ color: "#0A7C6E", textDecoration: "underline" }}>browse</span>
                                                </p>
                                                <p className="text-muted small mb-0" style={{ fontSize: "0.78rem" }}>
                                                    Supports PDF, DOC, DOCX, JPG, PNG, WEBP (Max 10MB)
                                                </p>
                                            </div>
                                        )}
                                        {docValidating && (
                                            <div
                                                className="position-absolute top-0 start-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center"
                                                style={{
                                                    backgroundColor: "rgba(255, 255, 255, 0.94)",
                                                    zIndex: 30,
                                                    borderRadius: "12px",
                                                    backdropFilter: "blur(2px)",
                                                }}
                                            >
                                                <div className="spinner-border" style={{ color: "#0A7C6E", width: "2.4rem", height: "2.4rem" }} role="status" />
                                                <p className="fw-semibold text-dark mt-2 mb-1" style={{ fontSize: "0.95rem" }}>
                                                    {docValidationStatus || "Checking document contents..."}
                                                </p>
                                                <span className="text-muted small" style={{ fontSize: "0.78rem" }}>
                                                    Verifying document category rules
                                                </span>
                                            </div>
                                        )}
                                        {uploadLoading && (
                                            <div className="position-absolute top-50 start-50 translate-middle">
                                                <div className="spinner-border text-primary" />
                                                <p className="small mt-1">Uploading...</p>
                                            </div>
                                        )}
                                        <input type="file" style={{ display: "none" }} onChange={handleDocFormChange} name="working_rights_file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.webp" disabled={uploadLoading || docValidating} />
                                    </label>
                                </div>
                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">Document/Image <span className="text-danger">*</span></label>
                                    <label
                                        className="position-relative p-3 text-center w-100 d-flex flex-column align-items-center justify-content-center"
                                        style={{
                                            minHeight: "200px",
                                            cursor: (uploadLoading || docValidating) ? "not-allowed" : "pointer",
                                            border: dragActiveField === "file_wr" ? "2px dashed #0A7C6E" : "2px dashed #cbd5e1",
                                            backgroundColor: dragActiveField === "file_wr" ? "#f0fdf4" : "#f8fafc",
                                            borderRadius: "12px",
                                            transition: "all 0.2s ease-in-out",
                                            overflow: "hidden"
                                        }}
                                        onDragOver={(e) => handleDragOver(e, "file_wr")}
                                        onDragLeave={(e) => handleDragLeave(e, "file_wr")}
                                        onDrop={(e) => handleDrop(e, "file_wr")}
                                    >
                                        {docValidating && (
                                            <div
                                                className="position-absolute top-0 start-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center"
                                                style={{
                                                    backgroundColor: "rgba(255, 255, 255, 0.94)",
                                                    zIndex: 30,
                                                    borderRadius: "12px",
                                                    backdropFilter: "blur(2px)",
                                                }}
                                            >
                                                <div className="spinner-border" style={{ color: "#0A7C6E", width: "2.4rem", height: "2.4rem" }} role="status" />
                                                <p className="fw-semibold text-dark mt-2 mb-1" style={{ fontSize: "0.95rem" }}>
                                                    {docValidationStatus || "Checking document contents..."}
                                                </p>
                                                <span className="text-muted small" style={{ fontSize: "0.78rem" }}>
                                                    Verifying document category rules
                                                </span>
                                            </div>
                                        )}
                                        {docForm.file_url ? (
                                            <div className="d-flex flex-column align-items-center w-100 p-2">
                                                {docForm.file_url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                                                    <img src={docForm.file_url.startsWith("http") ? docForm.file_url : `${apiURL}staff_documents/${docForm.file_url}`} alt="Preview" style={{ width: "100%", maxHeight: "140px", objectFit: "contain", borderRadius: "8px", opacity: (uploadLoading || docValidating) ? 0.3 : 1 }} />
                                                ) : (
                                                    <div className="text-center py-2">
                                                        <i className="fa-solid fa-file-pdf fa-3x text-danger mb-2"></i>
                                                        <div>
                                                            <a style={{ color: "#0A7C6E", fontWeight: "600", fontSize: "0.9rem" }} href={`${apiURL}staff_documents/${docForm.file_url}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                                                                <i className="fa-solid fa-arrow-up-right-from-square me-1" style={{ fontSize: "0.75rem" }}></i>
                                                                View Document
                                                            </a>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="mt-3 text-center">
                                                    <div className="fw-semibold small d-flex align-items-center justify-content-center gap-1" style={{ color: "#0A7C6E" }}>
                                                        <i className="fa-solid fa-cloud-arrow-up"></i> Drag & drop or click to replace file
                                                    </div>
                                                    <div className="text-muted small mt-1" style={{ fontSize: "0.75rem" }}>
                                                        Select a new file from your computer to update
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="text-center p-3 d-flex flex-column align-items-center justify-content-center">
                                                <div
                                                    className="d-inline-flex align-items-center justify-content-center mb-2 rounded-circle"
                                                    style={{
                                                        width: "52px",
                                                        height: "52px",
                                                        backgroundColor: dragActiveField === "file_wr" ? "#DCFCE7" : "#F1F5F9",
                                                        color: dragActiveField === "file_wr" ? "#15803D" : "#0A7C6E",
                                                        transition: "all 0.2s ease"
                                                    }}
                                                >
                                                    <i className="fa-solid fa-cloud-arrow-up fa-lg"></i>
                                                </div>
                                                <p className="fw-bold text-dark mb-1" style={{ fontSize: "0.925rem" }}>
                                                    Drag & drop your file here, or <span style={{ color: "#0A7C6E", textDecoration: "underline" }}>browse</span>
                                                </p>
                                                <p className="text-muted small mb-0" style={{ fontSize: "0.78rem" }}>
                                                    Supports PDF, DOC, DOCX, JPG, PNG, WEBP (Max 10MB)
                                                </p>
                                            </div>
                                        )}
                                        {uploadLoading && (
                                            <div className="position-absolute top-50 start-50 translate-middle">
                                                <div className="spinner-border text-primary" />
                                                <p className="small mt-1">Uploading...</p>
                                            </div>
                                        )}
                                        <input type="file" style={{ display: "none" }} onChange={handleDocFormChange} name="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.webp" disabled={uploadLoading || docValidating} />
                                    </label>
                                </div>
                            </div>

                            {docValidationError && (
                                <div
                                    className="alert alert-danger d-flex align-items-start gap-2 mt-2 p-2 px-3 small border-0 shadow-sm"
                                    style={{ borderRadius: "10px", backgroundColor: "#FEF2F2", color: "#991B1B" }}
                                >
                                    <i className="fa-solid fa-triangle-exclamation mt-1 flex-shrink-0" style={{ color: "#DC2626" }}></i>
                                    <div>
                                        <strong>Verification Notice:</strong> {docValidationError}
                                    </div>
                                </div>
                            )}

                            <div className="d-flex gap-2 mt-3">
                                <button type="button" className="btn btn-outline-secondary w-50" onClick={closeDocumentModal} disabled={uploadLoading || submitLoading || docValidating}>Cancel</button>
                                <button type="submit" className="btn btn-success w-50" disabled={uploadLoading || submitLoading || docValidating || !docForm.working_rights_file_path || !docForm.file_path}>
                                    {submitLoading ? "Saving..." : "Upload"}
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Document Number + Expiry Date side-by-side on desktop */}
                            {(() => {
                                const isWhiteCard =
                                    (docForm.document_type || selectedDoc?.document_type) === "white_card" ||
                                    (docForm.document_name || selectedDoc?.document_name) === "White Card";

                                return (
                                    <div className="row g-3">
                                        <div className={isWhiteCard ? "col-12" : "col-12 col-md-6"}>{documentNumberField}</div>
                                        {!isWhiteCard && (
                                            <div className="col-12 col-md-6">
                                                <label className="form-label fw-semibold">Expiry Date <span className="text-danger">*</span></label>
                                                <div className="input-group position-relative">
                                                    <button type="button" className="input-group-text bg-white text-muted border-end-0" onClick={(e) => { e.preventDefault(); const p = document.getElementById("doc_expiry_picker"); if (p) { try { p.showPicker(); } catch (_) { p.focus(); } } }} style={{ cursor: "pointer", zIndex: 10 }} disabled={isLicenseRequiringVerify || docForm.document_name === "Visa"} title="Open Calendar"><i className="fa-solid fa-calendar-days text-primary"></i></button>
                                                    <input type="date" id="doc_expiry_picker" className="position-absolute" style={{ opacity: 0, width: 0, height: 0, pointerEvents: "none", bottom: 0, left: 40 }}
                                                        value={docForm.document_expiry ? (() => { const parts = docForm.document_expiry.split("/"); if (parts.length === 3) { const [d, m, y] = parts; return `${y}-${m}-${d}`; } return ""; })() : ""}
                                                        onChange={(e) => { const isoDate = e.target.value; if (isoDate) { const [y, m, d] = isoDate.split("-"); setDocForm(prev => ({ ...prev, document_expiry: `${d}/${m}/${y}` })); } }}
                                                        disabled={isLicenseRequiringVerify || docForm.document_name === "Visa"} />
                                                    <input type="text" className="form-control border-start-0 ps-0" name="document_expiry" placeholder="DD/MM/YYYY"
                                                        value={docForm.document_expiry}
                                                        onChange={(e) => {
                                                            let value = e.target.value.replace(/\D/g, "");
                                                            if (value.length > 8) value = value.substring(0, 8);
                                                            if (value.length > 2 && value.length <= 4) { value = value.replace(/^(\d{2})(\d+)/, "$1/$2"); }
                                                            else if (value.length > 4) { value = value.replace(/^(\d{2})(\d{2})(\d+)/, "$1/$2/$3"); }
                                                            setDocForm(prev => ({ ...prev, document_expiry: value }));
                                                        }}
                                                        required maxLength={10} pattern="^(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[012])/\d{4}$"
                                                        disabled={isLicenseRequiringVerify || docForm.document_name === "Visa"}
                                                        style={{ backgroundColor: isLicenseRequiringVerify || docForm.document_name === "Visa" ? "#e9ecef" : "white" }} />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}
                            <div className="mb-3 mt-3">
                                <label className="form-label fw-semibold">Document/Image <span className="text-danger">*</span></label>
                                <label
                                    className="position-relative p-3 text-center w-100 d-flex flex-column align-items-center justify-content-center"
                                    style={{
                                        minHeight: "200px",
                                        cursor: "pointer",
                                        border: dragActiveField === "file" ? "2px dashed #0A7C6E" : "2px dashed #cbd5e1",
                                        backgroundColor: dragActiveField === "file" ? "#f0fdf4" : "#f8fafc",
                                        borderRadius: "12px",
                                        transition: "all 0.2s ease-in-out",
                                        overflow: "hidden"
                                    }}
                                    onDragOver={(e) => handleDragOver(e, "file")}
                                    onDragLeave={(e) => handleDragLeave(e, "file")}
                                    onDrop={(e) => handleDrop(e, "file")}
                                >
                                    {docForm.file_url ? (
                                        <div className="d-flex flex-column align-items-center w-100 p-2">
                                            {docForm.file_url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                                                <img src={docForm.file_url.startsWith("http") ? docForm.file_url : `${apiURL}staff_documents/${docForm.file_url}`} alt="Preview" style={{ maxWidth: "100%", maxHeight: "140px", objectFit: "contain", borderRadius: "8px", opacity: uploadLoading ? 0.3 : 1 }} />
                                            ) : (
                                                <div className="text-center py-2">
                                                    <i className="fa-solid fa-file-pdf fa-3x text-danger mb-2"></i>
                                                    <div>
                                                        <a style={{ color: "#0A7C6E", fontWeight: "600", fontSize: "0.9rem" }} href={`${apiURL}staff_documents/${docForm.file_url}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                                                            <i className="fa-solid fa-arrow-up-right-from-square me-1" style={{ fontSize: "0.75rem" }}></i>
                                                            View Document
                                                        </a>
                                                    </div>
                                                </div>
                                            )}
                                            <div className="mt-3 text-center">
                                                <div className="fw-semibold small d-flex align-items-center justify-content-center gap-1" style={{ color: "#0A7C6E" }}>
                                                    <i className="fa-solid fa-cloud-arrow-up"></i> Drag & drop or click to replace file
                                                </div>
                                                <div className="text-muted small mt-1" style={{ fontSize: "0.75rem" }}>
                                                    Select a new file from your computer to update
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="text-center p-3 d-flex flex-column align-items-center justify-content-center">
                                            <div
                                                className="d-inline-flex align-items-center justify-content-center mb-2 rounded-circle"
                                                style={{
                                                    width: "52px",
                                                    height: "52px",
                                                    backgroundColor: dragActiveField === "file" ? "#DCFCE7" : "#F1F5F9",
                                                    color: dragActiveField === "file" ? "#15803D" : "#0A7C6E",
                                                    transition: "all 0.2s ease"
                                                }}
                                            >
                                                <i className="fa-solid fa-cloud-arrow-up fa-lg"></i>
                                            </div>
                                            <p className="fw-bold text-dark mb-1" style={{ fontSize: "0.925rem" }}>
                                                Drag & drop your file here, or <span style={{ color: "#0A7C6E", textDecoration: "underline" }}>browse</span>
                                            </p>
                                            <p className="text-muted small mb-0" style={{ fontSize: "0.78rem" }}>
                                                Supports PDF, DOC, DOCX, JPG, PNG, WEBP (Max 10MB)
                                            </p>
                                        </div>
                                    )}
                                    {docValidating && (
                                        <div
                                            className="position-absolute top-0 start-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center"
                                            style={{
                                                backgroundColor: "rgba(255, 255, 255, 0.94)",
                                                zIndex: 30,
                                                borderRadius: "12px",
                                                backdropFilter: "blur(2px)",
                                            }}
                                        >
                                            <div className="spinner-border" style={{ color: "#0A7C6E", width: "2.4rem", height: "2.4rem" }} role="status" />
                                            <p className="fw-semibold text-dark mt-2 mb-1" style={{ fontSize: "0.95rem" }}>
                                                {docValidationStatus || "Checking document contents..."}
                                            </p>
                                            <span className="text-muted small" style={{ fontSize: "0.78rem" }}>
                                                Verifying document category rules
                                            </span>
                                        </div>
                                    )}
                                    {uploadLoading && (
                                        <div className="position-absolute top-50 start-50 translate-middle">
                                            <div className="spinner-border text-primary" />
                                            <p className="small mt-1">Uploading...</p>
                                        </div>
                                    )}
                                    <input type="file" style={{ display: "none" }} onChange={handleDocFormChange} name="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.webp" disabled={uploadLoading || docValidating} />
                                </label>

                                {docValidationError && (
                                    <div
                                        className="alert alert-danger d-flex align-items-start gap-2 mt-2 p-2 px-3 small border-0 shadow-sm"
                                        style={{ borderRadius: "10px", backgroundColor: "#FEF2F2", color: "#991B1B" }}
                                    >
                                        <i className="fa-solid fa-triangle-exclamation mt-1 flex-shrink-0" style={{ color: "#DC2626" }}></i>
                                        <div>
                                            <strong>Verification Notice:</strong> {docValidationError}
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="d-flex gap-2 mt-3">
                                <button type="button" className="btn btn-outline-secondary w-50" onClick={closeDocumentModal} disabled={uploadLoading || submitLoading || docValidating}>Cancel</button>
                                <button type="submit" className="btn btn-success w-50" disabled={uploadLoading || submitLoading || docValidating || (!(((docForm.document_type || selectedDoc?.document_type) === "white_card") || ((docForm.document_name || selectedDoc?.document_name) === "White Card")) && !docForm.document_expiry) || !docForm.file_url}>{submitLoading ? "Saving..." : "Upload"}</button>
                            </div>
                        </>
                    )}
                </form>
            </PremiumModal>

            {/* Change Type Confirm Modal */}
            {changeTypeTarget && (
                <PremiumModal open={Boolean(changeTypeTarget)} onClose={closeChangeTypeModal} title="Confirm Type Change">
                    <div className="px-4 py-4">
                        <p className="mb-0 text-dark">
                            Change <strong>{changeTypeTarget.user?.name || "this staff member"}</strong>'s type to{" "}
                            <strong>{USER_TYPE_LABELS[changeTypeTarget.newType]}</strong>?
                        </p>
                    </div>
                    <div className="px-4 py-3 border-top d-flex justify-content-end gap-2 bg-light">
                        <button
                            type="button"
                            className="btn btn-outline-secondary rounded-pill px-4 fw-bold"
                            onClick={closeChangeTypeModal}
                            disabled={changingTypeId === changeTypeTarget.user?.id}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="btn btn-dark rounded-pill px-4 fw-bold shadow-sm"
                            onClick={confirmChangeUserType}
                            disabled={changingTypeId === changeTypeTarget.user?.id}
                        >
                            {changingTypeId === changeTypeTarget.user?.id ? "Changing..." : "Yes, Change"}
                        </button>
                    </div>
                </PremiumModal>
            )}

            {/* Delete Modal */}
            {isDeleteModalOpen && (
                <PremiumModal open={isDeleteModalOpen} onClose={closeDeleteModal} title="Confirm Deletion">
                    <div className="px-4 py-4">
                        <p className="mb-0 text-dark">Delete <strong>{deleteTarget?.name || "this staff member"}</strong> from your team records?</p>
                    </div>
                    <div className="px-4 py-3 border-top d-flex justify-content-end gap-2 bg-light">
                        <button type="button" className="btn btn-outline-secondary rounded-pill px-4 fw-bold" onClick={closeDeleteModal} disabled={deleteLoading}>Cancel</button>
                        <button type="button" className="btn btn-danger rounded-pill px-4 fw-bold shadow-sm" onClick={confirmDelete} disabled={deleteLoading}>{deleteLoading ? "Deleting..." : "Yes, Delete"}</button>
                    </div>
                </PremiumModal>
            )}
        </div>
    );
};

export default StaffooStaff;