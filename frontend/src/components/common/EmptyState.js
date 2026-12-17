import React from "react";
import "./common.css";

const EmptyState = ({
    icon = "🥗",
    title = "No data yet",
    description = "There is no information to display at this time.",
    action,
    className = ""
}) => {
    return (
        <div className={`nl-empty-state ${className}`}>
            <div className="nl-empty-state__icon">{icon}</div>
            <h3 className="nl-empty-state__title">{title}</h3>
            <p className="nl-empty-state__description">{description}</p>
            {action && <div className="nl-empty-state__action">{action}</div>}
        </div>
    );
};

export default EmptyState;
