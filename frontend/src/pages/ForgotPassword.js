import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axiosClient from "../api/axiosClient";
import "./Auth.css";

function ForgotPassword() {
    const navigate = useNavigate();

    const [step, setStep] = useState(1);
    const [email, setEmail] = useState("");
    const [emailOtp, setEmailOtp] = useState("");
    const [smsOtp, setSmsOtp] = useState("");
    const [maskedEmail, setMaskedEmail] = useState("");
    const [maskedMobile, setMaskedMobile] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    // STEP 1: Request Dual OTPs (Email + SMS)
    const requestOTP = async (e) => {
        e.preventDefault();

        setError("");
        setMessage("");

        if (!email) {
            setError("Please enter your registered email address.");
            return;
        }

        try {
            setLoading(true);

            const response = await axiosClient.post("/password/forgot-password", {
                email
            });

            setMessage(
                response.data?.message || "Verification codes sent to your registered email and mobile number."
            );
            if (response.data?.maskedEmail) setMaskedEmail(response.data.maskedEmail);
            if (response.data?.maskedMobile) setMaskedMobile(response.data.maskedMobile);
            setStep(2);

        } catch (err) {
            if (!err.response) {
                setError("Unable to connect to the server. Please ensure the backend is running and reachable.");
            } else {
                setError(
                    err.response.data?.message ||
                    "Unable to send verification codes. Please verify your email and try again."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    // STEP 2: Verify Both Email & SMS OTPs
    const verifyOTP = async (e) => {
        e.preventDefault();

        setError("");
        setMessage("");

        if (!emailOtp || emailOtp.length !== 6) {
            setError("Please enter the complete 6-digit Email OTP.");
            return;
        }

        if (!smsOtp || smsOtp.length !== 6) {
            setError("Please enter the complete 6-digit Mobile SMS OTP.");
            return;
        }

        try {
            setLoading(true);

            const response = await axiosClient.post("/password/verify-otp", {
                email,
                emailOtp,
                smsOtp,
                otp: emailOtp
            });

            setMessage(response.data?.message || "Both verification codes verified. Choose your new password.");
            setStep(3);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Invalid or expired verification codes. Please check both codes and try again."
            );
        } finally {
            setLoading(false);
        }
    };

    // STEP 3: Reset Password
    const resetPassword = async (e) => {
        e.preventDefault();

        setError("");
        setMessage("");

        if (newPassword.length < 6) {
            setError("Password must contain at least 6 characters.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        try {
            setLoading(true);

            const response = await axiosClient.post("/password/reset-password", {
                email,
                emailOtp,
                smsOtp,
                otp: emailOtp,
                newPassword
            });

            setMessage(
                response.data?.message || "Password reset successfully. Redirecting to login..."
            );

            setTimeout(() => {
                navigate("/login");
            }, 1500);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to reset password. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-right" style={{ width: "100%" }}>
                <div className="auth-card" style={{ margin: "auto" }}>
                    <div className="mobile-brand" style={{ display: "flex", justifyContent: "center", marginBottom: "25px" }}>
                        <div className="brand-icon">🥗</div>
                        <span>NutriLens AI</span>
                    </div>

                    <h2>
                        {step === 1 && "Forgot your password?"}
                        {step === 2 && "Two-Factor Verification"}
                        {step === 3 && "Create new password"}
                    </h2>

                    <p className="subtitle">
                        {step === 1 && "Enter your registered email to receive verification codes on email and mobile."}
                        {step === 2 && `Enter the verification codes sent to ${maskedEmail || "your email"} and ${maskedMobile || "your mobile phone"}.`}
                        {step === 3 && "Choose a strong new password for your account."}
                    </p>

                    {error && (
                        <div className="error-message">
                            {error}
                        </div>
                    )}

                    {message && (
                        <div
                            style={{
                                background: "#ecfdf5",
                                color: "#15803d",
                                padding: "12px",
                                borderRadius: "10px",
                                marginBottom: "15px",
                                fontSize: "14px"
                            }}
                        >
                            {message}
                        </div>
                    )}

                    {step === 1 && (
                        <form onSubmit={requestOTP}>
                            <div className="input-group">
                                <label>Registered Email</label>
                                <input
                                    type="email"
                                    placeholder="Enter your registered email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    autoComplete="email"
                                />
                            </div>

                            <button
                                className="auth-button"
                                type="submit"
                                disabled={loading}
                            >
                                {loading ? "Sending Codes..." : "Send Verification Codes"}
                            </button>
                        </form>
                    )}

                    {step === 2 && (
                        <form onSubmit={verifyOTP}>
                            <div className="input-group">
                                <label>Email Verification Code {maskedEmail ? `(${maskedEmail})` : ""}</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength="6"
                                    placeholder="Enter 6-digit email OTP"
                                    value={emailOtp}
                                    onChange={(e) =>
                                        setEmailOtp(e.target.value.replace(/\D/g, ""))
                                    }
                                />
                            </div>

                            <div className="input-group">
                                <label>Mobile SMS Verification Code {maskedMobile ? `(${maskedMobile})` : ""}</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength="6"
                                    placeholder="Enter 6-digit SMS OTP"
                                    value={smsOtp}
                                    onChange={(e) =>
                                        setSmsOtp(e.target.value.replace(/\D/g, ""))
                                    }
                                />
                            </div>

                            <button
                                className="auth-button"
                                type="submit"
                                disabled={loading}
                            >
                                {loading ? "Verifying..." : "Verify Both Codes"}
                            </button>
                        </form>
                    )}

                    {step === 3 && (
                        <form onSubmit={resetPassword}>
                            <div className="input-group">
                                <label>New Password</label>
                                <input
                                    type="password"
                                    placeholder="Enter new password (min 6 chars)"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    autoComplete="new-password"
                                />
                            </div>

                            <div className="input-group">
                                <label>Confirm Password</label>
                                <input
                                    type="password"
                                    placeholder="Confirm new password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    autoComplete="new-password"
                                />
                            </div>

                            <button
                                className="auth-button"
                                type="submit"
                                disabled={loading}
                            >
                                {loading ? "Updating Password..." : "Reset Password"}
                            </button>
                        </form>
                    )}

                    <p className="switch-auth">
                        <Link to="/login">← Back to Login</Link>
                    </p>
                </div>
            </div>
        </div>
    );
}

export default ForgotPassword;
