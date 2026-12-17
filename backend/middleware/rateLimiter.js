const rateLimit = require("express-rate-limit");

// General authentication rate limiter
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === "production" ? 50 : 500,
    message: {
        message: "Too many authentication requests from this IP. Please try again after 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
});

// Stricter rate limiter for password reset OTP requests (15 requests per 15 mins)
const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: {
        message: "Too many OTP requests from this IP. Please wait before requesting again."
    },
    standardHeaders: true,
    legacyHeaders: false
});

// Dedicated rate limiter for AI meal-photo analysis (high-cost vision inference)
// Limits requests per IP/user to prevent Gemini quota exhaustion and denial-of-service
const analysisLimiter = rateLimit({
    windowMs: 5 * 60 * 1000, // 5 minutes
    max: process.env.NODE_ENV === "production" ? 20 : 100, // 20 analyses per 5 minutes in production
    message: {
        success: false,
        message: "Analysis rate limit reached. Please wait a few minutes before analyzing another meal photo."
    },
    standardHeaders: true,
    legacyHeaders: false
});

module.exports = {
    authLimiter,
    otpLimiter,
    analysisLimiter
};
