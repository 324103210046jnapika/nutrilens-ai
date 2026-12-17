import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axiosClient from "../api/axiosClient";
import "./Auth.css";

function Register() {
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        fullName: "",
        email: "",
        mobile: "",
        password: "",
        confirmPassword: ""
    });

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        setMessage("");
        setError("");

        if (
            !formData.fullName ||
            !formData.email ||
            !formData.mobile ||
            !formData.password ||
            !formData.confirmPassword
        ) {
            setError("Please fill in all fields.");
            return;
        }

        if (formData.mobile.trim().length < 10) {
            setError("Please enter a valid mobile number (at least 10 digits).");
            return;
        }

        if (formData.password !== formData.confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        if (formData.password.length < 6) {
            setError("Password must contain at least 6 characters.");
            return;
        }

        try {
            setLoading(true);

            const response = await axiosClient.post("/auth/register", {
                fullName: formData.fullName,
                email: formData.email,
                mobile: formData.mobile,
                password: formData.password
            });

            setMessage(response.data.message || "Registration successful! Redirecting to login...");

            setFormData({
                fullName: "",
                email: "",
                mobile: "",
                password: "",
                confirmPassword: ""
            });

            setTimeout(() => {
                navigate("/login");
            }, 1500);

        } catch (err) {
            if (!err.response) {
                setError("Unable to connect to the server. Please ensure the backend is running and reachable.");
            } else {
                setError(
                    err.response.data?.message ||
                    "Registration failed. Please try again."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-left">
                <div className="brand">
                    <div className="brand-icon">🥗</div>
                    <span>NutriLens AI</span>
                </div>

                <div className="hero-content">
                    <span className="badge">
                        AI-Powered Nutrition
                    </span>

                    <h1>
                        Understand your
                        <span> nutrition.</span>
                    </h1>

                    <p>
                        Analyze your meals, discover possible nutritional
                        gaps, and receive personalized food recommendations.
                    </p>

                    <div className="benefits">
                        <div className="benefit">
                            <span>📸</span>
                            <div>
                                <strong>AI Meal Analysis</strong>
                                <small>Understand what's on your plate</small>
                            </div>
                        </div>

                        <div className="benefit">
                            <span>📊</span>
                            <div>
                                <strong>Nutrition Insights</strong>
                                <small>Track your nutritional patterns</small>
                            </div>
                        </div>

                        <div className="benefit">
                            <span>🥬</span>
                            <div>
                                <strong>Food-Based Guidance</strong>
                                <small>Improve nutrition naturally</small>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="auth-right">
                <div className="auth-card">
                    <div className="mobile-brand">
                        <div className="brand-icon">🥗</div>
                        <span>NutriLens AI</span>
                    </div>

                    <h2>Create your account</h2>
                    <p className="subtitle">
                        Start your personalized nutrition journey.
                    </p>

                    {error && (
                        <div className="error-message">
                            {error}
                        </div>
                    )}

                    {message && (
                        <div className="success-message">
                            {message}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <div className="input-group">
                            <label>Full Name</label>
                            <input
                                type="text"
                                name="fullName"
                                placeholder="Enter your full name"
                                value={formData.fullName}
                                onChange={handleChange}
                                autoComplete="name"
                            />
                        </div>

                        <div className="input-group">
                            <label>Email Address</label>
                            <input
                                type="email"
                                name="email"
                                placeholder="Enter your email"
                                value={formData.email}
                                onChange={handleChange}
                                autoComplete="email"
                            />
                        </div>

                        <div className="input-group">
                            <label>Mobile Number</label>
                            <input
                                type="tel"
                                name="mobile"
                                placeholder="Enter your mobile number"
                                value={formData.mobile}
                                onChange={handleChange}
                                autoComplete="tel"
                            />
                        </div>

                        <div className="input-group">
                            <label>Password</label>
                            <input
                                type="password"
                                name="password"
                                placeholder="Create a password (min 6 chars)"
                                value={formData.password}
                                onChange={handleChange}
                                autoComplete="new-password"
                            />
                        </div>

                        <div className="input-group">
                            <label>Confirm Password</label>
                            <input
                                type="password"
                                name="confirmPassword"
                                placeholder="Confirm your password"
                                value={formData.confirmPassword}
                                onChange={handleChange}
                                autoComplete="new-password"
                            />
                        </div>

                        <button
                            type="submit"
                            className="auth-button"
                            disabled={loading}
                        >
                            {loading ? "Creating Account..." : "Create Account"}
                        </button>
                    </form>

                    <p className="switch-auth">
                        Already have an account?
                        <Link to="/login"> Login</Link>
                    </p>

                    <p className="privacy-text">
                        By creating an account, you agree to our Terms
                        and Privacy Policy.
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Register;