import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

/**
 * "/chat" used to show a hub of 3 cards (Staff / Client / Resource Partner)
 * that each navigated to a separate screen. That's replaced by in-page tabs
 * on ChatRoom (see pages/ChatRoom.jsx), so this route now just forwards
 * straight into the right default tab — admins land on the Staff inbox with
 * the tab bar visible, everyone else lands on their Staffoo support chat.
 */
const Chat = () => {
  const navigate = useNavigate();
  const userdata = useSelector((state) => state.auth?.userdata);

  const userType =
    userdata?.user_type?.toLowerCase() ||
    userdata?.data?.user_type?.toLowerCase() ||
    "";

  useEffect(() => {
    if (!userType) return; // wait for the user's profile to resolve first
    if (userType === "admin") {
      navigate("/chat/staff", { replace: true });
    } else {
      navigate("/chat/admin", { replace: true });
    }
  }, [userType, navigate]);

  return null;
};

export default Chat;