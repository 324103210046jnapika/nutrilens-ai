import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const ProtectedRoute = ({ children }) => {
    const { token, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: "100vh",
                background: "#f7faf8",
                color: "#15803d",
                fontFamily: "'Inter', sans-serif",
                fontSize: "16px",
                fontWeight: 600
            }}>
                <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: "36px", marginBottom: "12px" }}>🥗</div>
                    <div>Loading NutriLens AI...</div>
                </div>
            </div>
        );
    }

    if (!token) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    return children;
};

export default ProtectedRoute;
