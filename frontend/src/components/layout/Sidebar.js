import React from "react";
import { NavLink, Link } from "react-router-dom";
import "./layout.css";

const navigationLinks = [
    {
        name: "Home",
        path: "/dashboard",
        icon: "🏠",
        screenInfo: "AI Meal Planner + Daily Checklist"
    },
    {
        name: "Meal Capture",
        path: "/meal-analysis",
        icon: "📸",
        screenInfo: "Meal Capture + Food Recognition"
    },
    {
        name: "Planned vs Actual",
        path: "/meal-checklist",
        icon: "⚖️",
        screenInfo: "Planned vs Actual + Nutrition Analysis"
    },
    {
        name: "AI Nutrition Coach",
        path: "/ai-coach",
        icon: "🤖",
        screenInfo: "AI Coach + 7/14-Day Guidance"
    },
    {
        name: "Meal Plan Builder",
        path: "/meal-planner-builder",
        icon: "🥗",
        screenInfo: "Personalized Meal Plan Builder"
    },
    {
        name: "Nutrition Profile",
        path: "/profile",
        icon: "👤",
        screenInfo: "Health Profile & Preferences"
    },
    {
        name: "Nutrition Insights",
        path: "/nutrition-insights",
        icon: "📈",
        screenInfo: "Progress, Trends & Gap Analysis"
    }
];

const Sidebar = ({ mobileOpen, onClose }) => {
    return (
        <>
            {/* Backdrop overlay for mobile drawer */}
            <div
                className={`sidebar-overlay ${mobileOpen ? "mobile-open" : ""}`}
                onClick={onClose}
                aria-hidden="true"
            />

            <aside className={`app-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
                {/* Brand Header */}
                <div className="sidebar-header">
                    <Link to="/dashboard" className="sidebar-brand" onClick={onClose}>
                        <div className="sidebar-brand__icon">🥗</div>
                        <div className="sidebar-brand__text">
                            <span className="sidebar-brand__name">NutriLens AI</span>
                            <span className="sidebar-brand__tag">Nutrition Intelligence</span>
                        </div>
                    </Link>

                    <button
                        className="sidebar-close-btn"
                        onClick={onClose}
                        aria-label="Close Sidebar"
                    >
                        ✕
                    </button>
                </div>

                {/* Navigation Items */}
                <nav className="sidebar-nav">
                    {navigationLinks.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={({ isActive }) =>
                                `sidebar-nav-item ${isActive ? "active" : ""}`
                            }
                            onClick={onClose}
                            title={item.screenInfo}
                        >
                            <span className="sidebar-nav-item__icon">{item.icon}</span>
                            <span>{item.name}</span>
                        </NavLink>
                    ))}
                </nav>

                {/* Bottom Smart Meal Sync Card */}
                <div className="sidebar-footer">
                    <Link
                        to="/dashboard"
                        className="sync-card"
                        onClick={onClose}
                        style={{ textDecoration: "none", display: "block" }}
                    >
                        <div className="sync-card__header">
                            <div className="sync-card__title">
                                <span className="sync-dot"></span>
                                <span>Smart Meal Sync</span>
                            </div>
                            <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--color-primary-dark)" }}>Active</span>
                        </div>
                        <div className="sync-card__details">
                            <span>Track & Log Meals</span>
                            <span className="sync-card__time">➔</span>
                        </div>
                    </Link>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;
