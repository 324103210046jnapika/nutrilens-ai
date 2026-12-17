import React from "react";
import "./common.css";

const Badge = ({
    children,
    variant = "success", // success, warning, info, purple, neutral, danger
    size = "md", // sm, md
    dot = false,
    icon,
    className = "",
    style
}) => {
    const badgeClasses = [
        "nl-badge",
        `nl-badge--${variant}`,
        `nl-badge--${size}`,
        className
    ].filter(Boolean).join(" ");

    return (
        <span className={badgeClasses} style={style}>
            {dot && <span className="nl-badge__dot"></span>}
            {icon && <span className="nl-badge__icon">{icon}</span>}
            <span>{children}</span>
        </span>
    );
};

export default Badge;
