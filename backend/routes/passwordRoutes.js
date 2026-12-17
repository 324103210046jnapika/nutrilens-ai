const express = require("express");
const {
    forgotPassword,
    verifyOtp,
    resetPassword
} = require("../controllers/passwordController");
const { authLimiter, otpLimiter } = require("../middleware/rateLimiter");
const {
    validateForgotPassword,
    validateVerifyOtp,
    validateResetPassword
} = require("../middleware/validationMiddleware");

const router = express.Router();

// STEP 1: Request password reset OTP
router.post("/forgot-password", otpLimiter, validateForgotPassword, forgotPassword);

// STEP 2: Verify OTP
router.post("/verify-otp", authLimiter, validateVerifyOtp, verifyOtp);

// STEP 3: Reset password
router.post("/reset-password", authLimiter, validateResetPassword, resetPassword);

module.exports = router;