const crypto = require("crypto");
const User = require("../models/User");
const { sendOTPEmail, maskEmail } = require("../services/emailService");
const { sendSMSOTP, maskMobile } = require("../services/smsService");

// Cooldown period in seconds between password reset requests for a single account
const COOLDOWN_SECONDS = 60;

// Maximum failed verification attempts before invalidating active OTP session
const MAX_RESET_ATTEMPTS = 5;

// Helper to hash OTP with SHA-256
const hashOTP = (otp) => {
    return crypto.createHash("sha256").update(String(otp).trim()).digest("hex");
};

// Generate random 6-digit OTP
const generateOTP = () => {
    return crypto.randomInt(100000, 1000000).toString();
};

// =====================================================
// STEP 1: REQUEST PASSWORD RESET (DUAL EMAIL + SMS OTP)
// =====================================================
const forgotPassword = async (req, res, next) => {
    try {
        const { email } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(404).json({
                message: "No account found with this email address."
            });
        }

        // Mandatory Dual-Factor Requirement: User must have registered mobile
        if (!user.mobile || typeof user.mobile !== "string" || user.mobile.trim().length < 10) {
            return res.status(400).json({
                message: "No registered mobile number found for this account. Both email and mobile are required for secure verification."
            });
        }

        const now = new Date();
        const cooldownThreshold = new Date(now.getTime() - COOLDOWN_SECONDS * 1000);

        // Pre-check cooldown to return a helpful remaining time message
        if (user.resetOtpLastRequested && user.resetOtpLastRequested > cooldownThreshold) {
            const elapsedMs = now.getTime() - user.resetOtpLastRequested.getTime();
            const remainingSec = Math.max(1, Math.ceil((COOLDOWN_SECONDS * 1000 - elapsedMs) / 1000));
            return res.status(429).json({
                message: `An OTP was recently requested for this account. Please wait ${remainingSec} seconds before requesting a new one.`
            });
        }

        // Generate TWO independent cryptographically secure 6-digit OTPs
        const emailOtp = generateOTP();
        const smsOtp = generateOTP();

        const hashedEmailOtp = hashOTP(emailOtp);
        const hashedSmsOtp = hashOTP(smsOtp);
        const otpExpires = new Date(now.getTime() + 5 * 60 * 1000); // 5 minutes

        // Atomically set OTPs and update resetOtpLastRequested to prevent race conditions
        const updatedUser = await User.findOneAndUpdate(
            {
                _id: user._id,
                $or: [
                    { resetOtpLastRequested: null },
                    { resetOtpLastRequested: { $lte: cooldownThreshold } }
                ]
            },
            {
                $set: {
                    resetEmailOtp: hashedEmailOtp,
                    resetSmsOtp: hashedSmsOtp,
                    resetOtp: hashedEmailOtp, // Backward compatibility mirror
                    resetEmailOtpVerified: false,
                    resetSmsOtpVerified: false,
                    resetAttempts: 0,
                    resetOtpExpires: otpExpires,
                    resetOtpLastRequested: now
                }
            },
            { returnDocument: "after" }
        );

        // If another concurrent request beat this one to the update, reject with 429
        if (!updatedUser) {
            return res.status(429).json({
                message: `An OTP was recently requested for this account. Please wait at least ${COOLDOWN_SECONDS} seconds before requesting a new one.`
            });
        }

        // Dispatch BOTH OTPs (Email + SMS)
        // Production safety: If either fails, state is rolled back and error returned
        try {
            await sendOTPEmail(user.email, emailOtp);
            await sendSMSOTP(user.mobile, smsOtp);
        } catch (dispatchError) {
            // Revert OTP state in database if dispatch fails
            await User.updateOne(
                { _id: user._id },
                {
                    $set: {
                        resetEmailOtp: null,
                        resetSmsOtp: null,
                        resetOtp: null,
                        resetEmailOtpVerified: false,
                        resetSmsOtpVerified: false,
                        resetAttempts: 0,
                        resetOtpExpires: null,
                        resetOtpLastRequested: null
                    }
                }
            );

            console.error(`[Password Reset] OTP delivery failure:`, dispatchError.message);
            return res.status(dispatchError.statusCode || 500).json({
                message: dispatchError.message || "Unable to send verification OTPs. Please verify your email and mobile settings."
            });
        }

        // Safe audit log without secrets, plain OTPs, or credentials
        if (process.env.NODE_ENV === "development") {
            console.log("--------------------------------");
            console.log("[DEV INFO] Dual Password Reset OTPs generated for:", maskEmail(user.email), maskMobile(user.mobile));
            console.log("[DEV INFO] Expires in: 5 minutes");
            console.log("--------------------------------");
        }

        return res.status(200).json({
            message: "Verification codes sent to your registered email and mobile number.",
            maskedEmail: maskEmail(user.email),
            maskedMobile: maskMobile(user.mobile)
        });
    } catch (error) {
        return next(error);
    }
};

// =====================================================
// STEP 2: VERIFY OTP (DUAL EMAIL + SMS OTP)
// =====================================================
const verifyOtp = async (req, res, next) => {
    try {
        const { email, otp, emailOtp, smsOtp } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        if (!user.resetOtpExpires || (!user.resetEmailOtp && !user.resetOtp)) {
            return res.status(400).json({
                message: "No password reset was requested for this account."
            });
        }

        if (user.resetOtpExpires < new Date()) {
            return res.status(400).json({
                message: "OTP has expired. Please request a new one."
            });
        }

        // Check attempt limits
        if (user.resetAttempts && user.resetAttempts >= MAX_RESET_ATTEMPTS) {
            await User.updateOne(
                { _id: user._id },
                {
                    $set: {
                        resetEmailOtp: null,
                        resetSmsOtp: null,
                        resetOtp: null,
                        resetEmailOtpVerified: false,
                        resetSmsOtpVerified: false,
                        resetOtpExpires: null,
                        resetOtpLastRequested: null
                    }
                }
            );
            return res.status(429).json({
                message: "Too many failed verification attempts. Please request a new verification code."
            });
        }

        const effectiveEmailOtp = emailOtp || otp;
        const hasDualRequirement = !!user.resetSmsOtp;

        let emailMatch = false;
        let smsMatch = false;

        if (effectiveEmailOtp) {
            const incomingHashedEmail = hashOTP(effectiveEmailOtp);
            emailMatch = (user.resetEmailOtp && user.resetEmailOtp === incomingHashedEmail) ||
                         (user.resetOtp && user.resetOtp === incomingHashedEmail);
        }

        if (smsOtp && user.resetSmsOtp) {
            const incomingHashedSms = hashOTP(smsOtp);
            smsMatch = (user.resetSmsOtp === incomingHashedSms);
        }

        // Scenario A: Both OTPs provided in single request
        if (effectiveEmailOtp && smsOtp) {
            if (!emailMatch && !smsMatch) {
                await User.updateOne({ _id: user._id }, { $inc: { resetAttempts: 1 } });
                return res.status(400).json({ message: "Both Email OTP and Mobile SMS OTP are invalid." });
            }
            if (!emailMatch) {
                await User.updateOne({ _id: user._id }, { $inc: { resetAttempts: 1 } });
                return res.status(400).json({ message: "Invalid Email OTP." });
            }
            if (!smsMatch) {
                await User.updateOne({ _id: user._id }, { $inc: { resetAttempts: 1 } });
                return res.status(400).json({ message: "Invalid Mobile SMS OTP." });
            }

            // Both match!
            await User.updateOne(
                { _id: user._id },
                { $set: { resetEmailOtpVerified: true, resetSmsOtpVerified: true } }
            );

            return res.status(200).json({
                message: "Both email and mobile OTPs verified successfully. You can now set your new password.",
                emailVerified: true,
                smsVerified: true,
                verified: true
            });
        }

        // Scenario B: Only Email OTP provided
        if (effectiveEmailOtp && !smsOtp) {
            if (!emailMatch) {
                await User.updateOne({ _id: user._id }, { $inc: { resetAttempts: 1 } });
                return res.status(400).json({ message: "Invalid OTP." });
            }

            await User.updateOne({ _id: user._id }, { $set: { resetEmailOtpVerified: true } });

            // If user only had single OTP (legacy test suite) or SMS was already verified
            if (!hasDualRequirement || user.resetSmsOtpVerified) {
                return res.status(200).json({
                    message: "OTP verified successfully.",
                    emailVerified: true,
                    smsVerified: true,
                    verified: true
                });
            }

            return res.status(200).json({
                message: "Email OTP verified. Please enter your mobile SMS OTP to complete verification.",
                emailVerified: true,
                smsVerified: false,
                verified: false
            });
        }

        // Scenario C: Only SMS OTP provided
        if (smsOtp && !effectiveEmailOtp) {
            if (!smsMatch) {
                await User.updateOne({ _id: user._id }, { $inc: { resetAttempts: 1 } });
                return res.status(400).json({ message: "Invalid Mobile SMS OTP." });
            }

            await User.updateOne({ _id: user._id }, { $set: { resetSmsOtpVerified: true } });

            if (user.resetEmailOtpVerified) {
                return res.status(200).json({
                    message: "Both email and mobile OTPs verified successfully. You can now set your new password.",
                    emailVerified: true,
                    smsVerified: true,
                    verified: true
                });
            }

            return res.status(200).json({
                message: "Mobile SMS OTP verified. Please enter your email OTP to complete verification.",
                emailVerified: false,
                smsVerified: true,
                verified: false
            });
        }

        return res.status(400).json({
            message: "Please provide your email OTP, mobile SMS OTP, or both to verify."
        });
    } catch (error) {
        return next(error);
    }
};

// =====================================================
// STEP 3: RESET PASSWORD (REQUIRES BOTH EMAIL & SMS VERIFICATION)
// =====================================================
const resetPassword = async (req, res, next) => {
    try {
        const { email, otp, emailOtp, smsOtp, newPassword } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        if (!user.resetOtpExpires || user.resetOtpExpires < new Date()) {
            return res.status(400).json({
                message: "Invalid or expired OTP."
            });
        }

        const effectiveEmailOtp = emailOtp || otp;
        const hasDualRequirement = !!user.resetSmsOtp;

        // Check if both channels are verified or if valid OTPs are provided in request
        let emailVerified = user.resetEmailOtpVerified;
        let smsVerified = user.resetSmsOtpVerified;

        if (!emailVerified && effectiveEmailOtp) {
            const incomingHashed = hashOTP(effectiveEmailOtp);
            if ((user.resetEmailOtp && user.resetEmailOtp === incomingHashed) ||
                (user.resetOtp && user.resetOtp === incomingHashed)) {
                emailVerified = true;
            }
        }

        if (!smsVerified && smsOtp && user.resetSmsOtp) {
            const incomingHashed = hashOTP(smsOtp);
            if (user.resetSmsOtp === incomingHashed) {
                smsVerified = true;
            }
        }

        // Enforce dual verification requirement
        if (hasDualRequirement) {
            if (!emailVerified || !smsVerified) {
                return res.status(400).json({
                    message: "Both email and mobile SMS OTP verifications are required before resetting your password."
                });
            }
        } else {
            // Legacy single-channel fallback
            if (!emailVerified) {
                return res.status(400).json({
                    message: "Invalid or expired OTP."
                });
            }
        }

        // Update password (bcrypt pre-save hook will hash newPassword)
        user.password = newPassword;
        user.resetEmailOtp = null;
        user.resetSmsOtp = null;
        user.resetOtp = null;
        user.resetEmailOtpVerified = false;
        user.resetSmsOtpVerified = false;
        user.resetAttempts = 0;
        user.resetOtpExpires = null;
        user.resetOtpLastRequested = null;
        await user.save();

        return res.status(200).json({
            message: "Password reset successfully. You can now login with your new password."
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    forgotPassword,
    verifyOtp,
    resetPassword,
    COOLDOWN_SECONDS,
    MAX_RESET_ATTEMPTS
};
