import React from "react";
import "./common.css";

const PageHeader = ({
    title,
    subtitle,
    badge,
    action,
    className = ""
}) => {
    return (
        <div className={`nl-page-header ${className}`}>
            <div className="nl-page-header__content">
                <h1>
                    <span>{title}</span>
                    {badge && <span className="nl-page-header__badge">{badge}</span>}
                </h1>
                {subtitle && <p>{subtitle}</p>}
            </div>
            {action && (
                <div className="nl-page-header__actions">
                    {action}
                </div>
            )}
        </div>
    );
};

export default PageHeader;
