import React from "react";
import "./common.css";

const Card = ({
    children,
    className = "",
    title,
    subtitle,
    icon,
    action,
    variant = "default", // default, elevated, highlight, subtle, outline
    padding = "md", // none, sm, md, lg
    footer,
    onClick,
    style
}) => {
    const cardClasses = [
        "nl-card",
        `nl-card--${variant}`,
        `nl-card--padding-${padding}`,
        className
    ].filter(Boolean).join(" ");

    const hasHeader = title || subtitle || icon || action;

    return (
        <div className={cardClasses} onClick={onClick} style={style}>
            {hasHeader && (
                <div className="nl-card__header">
                    <div className="nl-card__header-left">
                        {icon && <div className="nl-card__icon">{icon}</div>}
                        <div>
                            {title && <h3 className="nl-card__title">{title}</h3>}
                            {subtitle && <p className="nl-card__subtitle">{subtitle}</p>}
                        </div>
                    </div>
                    {action && <div className="nl-card__action">{action}</div>}
                </div>
            )}

            <div className="nl-card__body">
                {children}
            </div>

            {footer && (
                <div className="nl-card__footer">
                    {footer}
                </div>
            )}
        </div>
    );
};

export default Card;
