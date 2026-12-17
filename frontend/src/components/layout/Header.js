import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { getPushStatus } from "../../api/pushApi";
import { getNutritionProfile } from "../../api/profileApi";
import { isPushSupported, getNotificationPermission } from "../../utils/pushManager";
import { isAudioMuted, getAlarmHistory, getActiveAlarm } from "../../utils/mealAlarmScheduler";
import { formatTime12Hour } from "../../utils/timeUtils";
import "./layout.css";

const Header = ({ onMenuClick }) => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);

    const [pushData, setPushData] = useState(null);
    const [profileData, setProfileData] = useState(null);
    const [audioMuted, setAudioMutedState] = useState(false);
    const [alarmHistory, setAlarmHistory] = useState({});
    const [activeAlarm, setActiveAlarm] = useState(null);

    const notificationsRef = useRef(null);
    const userMenuRef = useRef(null);

    // Dynamic greeting based on current local hour
    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return "Good morning";
        if (hour < 17) return "Good afternoon";
        return "Good evening";
    };

    const firstName = user?.fullName ? user.fullName.split(" ")[0] : "there";
    const initial = user?.fullName ? user.fullName.charAt(0).toUpperCase() : "U";

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    // Load notification and alarm data when panel opens
    useEffect(() => {
        if (notificationsOpen) {
            setAudioMutedState(isAudioMuted());
            setAlarmHistory(getAlarmHistory());
            setActiveAlarm(getActiveAlarm());

            Promise.all([
                Promise.resolve().then(() => typeof getPushStatus === "function" ? getPushStatus() : null).catch(() => null),
                Promise.resolve().then(() => typeof getNutritionProfile === "function" ? getNutritionProfile() : null).catch(() => null)
            ]).then(([pushRes, profileRes]) => {
                if (pushRes?.data) setPushData(pushRes.data);
                if (profileRes?.profile) setProfileData(profileRes.profile);
            }).catch(() => {});
        }
    }, [notificationsOpen]);

    // Handle outside clicks and Escape key to close notifications panel
    useEffect(() => {
        if (!notificationsOpen) return;

        const handleClickOutside = (e) => {
            if (notificationsRef.current && !notificationsRef.current.contains(e.target)) {
                setNotificationsOpen(false);
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                setNotificationsOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("touchstart", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("touchstart", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [notificationsOpen]);

    // Handle outside clicks and Escape key to close user profile menu
    useEffect(() => {
        if (!userMenuOpen) return;

        const handleClickOutside = (e) => {
            if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
                setUserMenuOpen(false);
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                setUserMenuOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("touchstart", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("touchstart", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [userMenuOpen]);

    // Today's meal reminder times from saved profile
    const mealSchedules = [
        { key: "breakfast", label: "Breakfast", rawTime: profileData?.breakfastTime || "08:00", icon: "🌅" },
        { key: "lunch", label: "Lunch", rawTime: profileData?.lunchTime || "13:00", icon: "☀️" },
        { key: "snack", label: "Snack", rawTime: profileData?.snackTime || "16:30", icon: "🍎" },
        { key: "dinner", label: "Dinner", rawTime: profileData?.dinnerTime || "20:00", icon: "🌙" }
    ];

    const pushPermission = isPushSupported() ? getNotificationPermission() : "unsupported";
    const isPushActive = pushData?.isSubscribed && pushPermission === "granted";

    return (
        <header className="app-header">
            {/* Left Header Area */}
            <div className="header-left">
                <button
                    className="mobile-menu-btn"
                    onClick={onMenuClick}
                    aria-label="Open Navigation Menu"
                >
                    ☰
                </button>

                <div className="header-greeting">
                    <h2>{getGreeting()}, {firstName} 👋</h2>
                    <p>Your nutrition plan is ready for today.</p>
                </div>
            </div>

            {/* Right Header Area */}
            <div className="header-right">
                {/* AI Coach Active Pill */}
                <div className="ai-coach-pill" title="AI Nutrition Coach is online and tracking your plan">
                    <span className="ai-coach-dot"></span>
                    <span>AI Coach Active</span>
                </div>

                {/* Notifications Bell & Dropdown */}
                <div style={{ position: "relative" }} ref={notificationsRef}>
                    <button
                        className={`header-icon-btn ${notificationsOpen ? "active" : ""}`}
                        aria-label="Notifications"
                        aria-expanded={notificationsOpen}
                        aria-haspopup="dialog"
                        title="Meal Alarms & Notifications"
                        onClick={() => {
                            setNotificationsOpen((prev) => !prev);
                            setUserMenuOpen(false);
                        }}
                    >
                        🔔
                        <span className="notification-dot"></span>
                    </button>

                    {notificationsOpen && (
                        <div
                            className="header-notifications-panel"
                            role="dialog"
                            aria-label="Notifications & Alarms Panel"
                        >
                            <div className="notifications-panel-header">
                                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                    <span style={{ fontSize: "1.1rem" }}>🔔</span>
                                    <h3 style={{ margin: 0, fontSize: "0.98rem", fontWeight: 700, color: "var(--color-primary-darker)" }}>
                                        Meal Alarms & Alerts
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    className="notifications-panel-close-btn"
                                    onClick={() => setNotificationsOpen(false)}
                                    aria-label="Close notifications panel"
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="notifications-panel-content">
                                {/* System Status */}
                                <div className="notifications-panel-section">
                                    <span className="notifications-section-title">Reminder Status</span>
                                    <div className="notifications-status-row">
                                        <span>Web Push:</span>
                                        <span style={{
                                            fontWeight: 700,
                                            color: isPushActive ? "var(--color-primary-dark, #15803d)" : "var(--color-text-secondary)"
                                        }}>
                                            {isPushActive ? "✓ Enabled" : pushPermission === "denied" ? "⚠️ Blocked" : "Disabled"}
                                        </span>
                                    </div>
                                    <div className="notifications-status-row">
                                        <span>Audible Chime:</span>
                                        <span style={{
                                            fontWeight: 700,
                                            color: audioMuted ? "var(--color-text-secondary)" : "var(--color-primary-dark, #15803d)"
                                        }}>
                                            {audioMuted ? "🔇 Muted" : "🔊 Active"}
                                        </span>
                                    </div>
                                </div>

                                {/* Today's Scheduled Meal Reminders */}
                                <div className="notifications-panel-section">
                                    <span className="notifications-section-title">Today's Meal Reminders</span>
                                    <div style={{ display: "flex", flexDirection: "column" }}>
                                        {mealSchedules.map((meal) => {
                                            const formatted = formatTime12Hour(meal.rawTime);
                                            // Check if fired today from alarm history
                                            const hasFired = Object.keys(alarmHistory).some((k) => k.includes(`_${meal.key}`));
                                            return (
                                                <div key={meal.key} className="notifications-meal-item">
                                                    <span style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
                                                        {meal.icon} {meal.label}
                                                    </span>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                        <span style={{ color: "var(--color-text-secondary)", fontWeight: 500 }}>
                                                            {formatted}
                                                        </span>
                                                        <span style={{
                                                            fontSize: "0.74rem",
                                                            padding: "2px 6px",
                                                            borderRadius: "4px",
                                                            background: hasFired ? "var(--color-primary-surface, #f0fdf4)" : "var(--color-surface-hover, #f8fafc)",
                                                            color: hasFired ? "var(--color-primary-dark, #15803d)" : "var(--color-text-muted)",
                                                            fontWeight: 600
                                                        }}>
                                                            {hasFired ? "✓ Fired" : "⏰ Upcoming"}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {activeAlarm && (
                                    <div style={{
                                        padding: "8px 10px",
                                        borderRadius: "var(--radius-md)",
                                        background: "var(--color-primary-surface)",
                                        border: "1px solid var(--color-primary-border)",
                                        fontSize: "0.82rem",
                                        color: "var(--color-primary-darker)"
                                    }}>
                                        🔔 <strong>Active Alarm:</strong> {activeAlarm.mealTitle} ({activeAlarm.scheduledTimeDisplay || activeAlarm.scheduledTime})
                                    </div>
                                )}
                            </div>

                            <div className="notifications-panel-footer">
                                <button
                                    type="button"
                                    className="notifications-settings-link"
                                    onClick={() => {
                                        setNotificationsOpen(false);
                                        navigate("/profile");
                                    }}
                                >
                                    ⚙️ Manage Reminder Schedules in Profile →
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* User Profile & Logout */}
                <div style={{ position: "relative" }} ref={userMenuRef}>
                    <div
                        className="user-profile-menu"
                        onClick={() => {
                            setUserMenuOpen(!userMenuOpen);
                            setNotificationsOpen(false);
                        }}
                        title="User Account Menu"
                    >
                        <div className="user-avatar-circle">
                            {initial}
                        </div>
                        <span className="user-profile-name">{user?.fullName || "User Account"}</span>
                    </div>

                    {userMenuOpen && (
                        <div style={{
                            position: "absolute",
                            right: 0,
                            top: "calc(100% + 8px)",
                            background: "var(--color-surface)",
                            border: "1px solid var(--color-border)",
                            borderRadius: "var(--radius-lg)",
                            boxShadow: "var(--shadow-lg)",
                            width: "190px",
                            padding: "6px",
                            zIndex: 110
                        }}>
                            <button
                                style={{
                                    width: "100%",
                                    padding: "9px 12px",
                                    textAlign: "left",
                                    borderRadius: "var(--radius-sm)",
                                    fontSize: "0.88rem",
                                    color: "var(--color-text-primary)",
                                    fontWeight: 500,
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px"
                                }}
                                onClick={() => {
                                    setUserMenuOpen(false);
                                    navigate("/profile");
                                }}
                            >
                                <span>👤</span> Nutrition Profile
                            </button>

                            <hr style={{ border: "none", borderTop: "1px solid var(--color-border-light)", margin: "4px 0" }} />

                            <button
                                style={{
                                    width: "100%",
                                    padding: "9px 12px",
                                    textAlign: "left",
                                    borderRadius: "var(--radius-sm)",
                                    fontSize: "0.88rem",
                                    color: "var(--color-danger-dark)",
                                    fontWeight: 600,
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px"
                                }}
                                onClick={() => {
                                    setUserMenuOpen(false);
                                    handleLogout();
                                }}
                            >
                                <span>🚪</span> Log Out
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
};

export default Header;

