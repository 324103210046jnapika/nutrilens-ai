import React from "react";
import "./common.css";

const Button = ({
    children,
    variant = "primary", // primary, secondary, subtle, ghost, danger
    size = "md", // sm, md, lg
    icon,
    iconPosition = "left",
    fullWidth = false,
    disabled = false,
    loading = false,
    onClick,
    type = "button",
    className = "",
    style,
    ...rest
}) => {
    const btnClasses = [
        "nl-btn",
        `nl-btn--${variant}`,
        `nl-btn--${size}`,
        fullWidth ? "nl-btn--full" : "",
        className
    ].filter(Boolean).join(" ");

    return (
        <button
            type={type}
            className={btnClasses}
            disabled={disabled || loading}
            onClick={onClick}
            style={style}
            {...rest}
        >
            {loading ? (
                <>
                    <span className="nl-btn__spinner" style={{
                        width: "14px",
                        height: "14px",
                        border: "2px solid currentColor",
                        borderTopColor: "transparent",
                        borderRadius: "50%",
                        animation: "nl-spin 0.6s linear infinite",
                        display: "inline-block"
                    }}></span>
                    <span>Loading...</span>
                </>
            ) : (
                <>
                    {icon && iconPosition === "left" && <span className="nl-btn__icon">{icon}</span>}
                    <span>{children}</span>
                    {icon && iconPosition === "right" && <span className="nl-btn__icon">{icon}</span>}
                </>
            )}
        </button>
    );
};

export default Button;
