import React from "react";
import "./common.css";

const ProgressBar = ({
    value = 0,
    max = 100,
    color = "primary", // primary, blue, purple, warning, danger
    size = "md", // sm, md, lg
    label,
    showLabel = false,
    className = ""
}) => {
    const percentage = Math.min(Math.max(Math.round((value / max) * 100), 0), 100);

    return (
        <div className={`nl-progress nl-progress--${size} ${className}`}>
            {(showLabel || label) && (
                <div className="nl-progress__header">
                    <span>{label}</span>
                    <span>{percentage}%</span>
                </div>
            )}
            <div className="nl-progress__track">
                <div
                    className={`nl-progress__bar nl-progress__bar--${color}`}
                    style={{ width: `${percentage}%` }}
                    role="progressbar"
                    aria-valuenow={value}
                    aria-valuemin="0"
                    aria-valuemax={max}
                ></div>
            </div>
        </div>
    );
};

export default ProgressBar;
