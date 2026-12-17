import React from "react";
import "./common.css";

const LoadingState = ({
    message = "Loading...",
    fullPage = false,
    className = ""
}) => {
    return (
        <div className={`nl-loading-state ${fullPage ? "nl-loading-state--fullpage" : ""} ${className}`}>
            <div className="nl-spinner"></div>
            <p style={{ color: "var(--color-text-secondary)", fontSize: "0.95rem" }}>{message}</p>
        </div>
    );
};

export default LoadingState;
