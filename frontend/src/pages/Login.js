import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./Auth.css";

function Login() {
    const navigate = useNavigate();
    const { login } = useAuth();

    const [formData, setFormData] = useState({
        email: "",
        password: ""
    });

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

        setError("");

        if (!formData.email || !formData.password) {
            setError("Please enter your email and password.");
            return;
        }

        try {
            setLoading(true);
            await login(formData.email, formData.password);
            navigate("/dashboard");
        } catch (err) {
            if (!err.response) {
                setError("Unable to connect to the server. Please ensure the backend is running and reachable.");
            } else {
                setError(
                    err.response.data?.message ||
                    "Login failed. Please verify your credentials and try again."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            {/* LEFT SIDE */}
            <div className="auth-left">
                <div className="brand">
                    <div className="brand-icon">🥗</div>
                    <span>NutriLens AI</span>
                </div>

                <div className="hero-content">
                    <span className="badge">
                        Welcome Back
                    </span>

                    <h1>
                        Your nutrition,
                        <span> your journey.</span>
                    </h1>

                    <p>
                        Continue tracking your meals, understand your
                        nutrition patterns, and make healthier food choices.
                    </p>

                    <div className="benefits">
                        <div className="benefit">
                            <span>📊</span>
                            <div>
                                <strong>Track Your Progress</strong>
                                <small>See how your nutrition improves</small>
                            </div>
                        </div>

                        <div className="benefit">
                            <span>🥗</span>
                            <div>
                                <strong>Understand Your Meals</strong>
                                <small>Turn your meals into nutrition insights</small>
                            </div>
                        </div>

                        <div className="benefit">
                            <span>🤖</span>
                            <div>
                                <strong>AI Nutrition Guidance</strong>
                                <small>Get personalized food recommendations</small>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* RIGHT SIDE */}
            <div className="auth-right">
                <div className="auth-card">
                    <div className="mobile-brand">
                        <div className="brand-icon">🥗</div>
                        <span>NutriLens AI</span>
                    </div>

                    <h2>Welcome back</h2>
                    <p className="subtitle">
                        Sign in to continue your nutrition journey.
                    </p>

                    {error && (
                        <div className="error-message">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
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
                            <div className="password-label">
                                <label>Password</label>
                                <button
                                    type="button"
                                    className="forgot-button"
                                    onClick={() => navigate("/forgot-password")}
                                >
                                    Forgot password?
                                </button>
                            </div>

                            <input
                                type="password"
                                name="password"
                                placeholder="Enter your password"
                                value={formData.password}
                                onChange={handleChange}
                                autoComplete="current-password"
                            />
                        </div>

                        <button
                            type="submit"
                            className="auth-button"
                            disabled={loading}
                        >
                            {loading ? "Signing In..." : "Sign In"}
                        </button>
                    </form>

                    <p className="switch-auth">
                        Don't have an account?
                        <Link to="/register"> Create account</Link>
                    </p>

                    <p className="privacy-text">
                        Your nutrition data is kept secure and private.
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Login;