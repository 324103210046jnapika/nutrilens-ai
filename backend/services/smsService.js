/**
 * NutriLens AI - Real SMS Provider Service (MSG91 Adapter)
 * 
 * Secure SMS delivery for transactional two-factor authentication and password reset OTPs.
 * Specifically optimized for Indian mobile telecommunications with DLT template compliance.
 */

const https = require("https");
const crypto = require("crypto");

// Non-routable / test mobile prefixes that MUST NEVER trigger real external SMS attempts
const TEST_MOBILE_PREFIXES = ["999999", "000000", "123456", "9123456780", "9123456789"];

/**
 * Checks whether a phone number belongs to a synthetic test/mock suite.
 */
const isTestMobile = (mobile) => {
    if (!mobile || typeof mobile !== "string") return false;
    const clean = mobile.replace(/\D/g, "");
    return (
        TEST_MOBILE_PREFIXES.some((prefix) => clean.startsWith(prefix) || clean === prefix) ||
        clean.length < 10
    );
};

/**
 * Formats a mobile number for India (E.164 without plus, e.g. 919876543210).
 */
const formatIndianMobile = (mobile) => {
    if (!mobile) return "";
    let clean = String(mobile).replace(/\D/g, "");
    // If 10 digits, prepend India country code 91
    if (clean.length === 10) {
        clean = "91" + clean;
    }
    return clean;
};

/**
 * Safely masks a phone number for UI display and audit logs (e.g. ******7890).
 */
const maskMobile = (mobile) => {
    if (!mobile) return "";
    const clean = String(mobile).replace(/\D/g, "");
    if (clean.length < 4) return clean;
    const visibleDigits = clean.slice(-4);
    return "*".repeat(Math.max(0, clean.length - 4)) + visibleDigits;
};

// In-memory mock dispatch log for automated tests to verify dispatch counts and recipient targeting
let mockDispatchedSms = [];

const getMockDispatchedSms = () => [...mockDispatchedSms];
const clearMockDispatchedSms = () => {
    mockDispatchedSms = [];
};

/**
 * Dispatches an SMS OTP via the MSG91 Send OTP API.
 * 
 * @param {string} mobile - Recipient mobile number
 * @param {string} otp - 6-digit numeric OTP
 * @returns {Promise<{ messageId: string, success: boolean, mock?: boolean }>}
 */
const sendSMSOTP = async (mobile, otp) => {
    if (!mobile || typeof mobile !== "string" || !mobile.trim()) {
        const error = new Error("A valid recipient mobile number is required.");
        error.statusCode = 400;
        throw error;
    }

    if (!otp || typeof otp !== "string" || otp.length !== 6) {
        const error = new Error("A valid 6-digit OTP is required for SMS delivery.");
        error.statusCode = 400;
        throw error;
    }

    const formattedMobile = formatIndianMobile(mobile);
    const masked = maskMobile(formattedMobile);

    const isMock = (
        process.env.NODE_ENV === "test" ||
        process.env.MOCK_SMS === "true" ||
        isTestMobile(formattedMobile)
    );

    // Mock SMS Transport (Bypasses external SMS gateway during automated tests and local dev)
    if (isMock) {
        const mockMessageId = `mock-sms-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
        const mockRecord = {
            messageId: mockMessageId,
            to: formattedMobile,
            maskedTo: masked,
            timestamp: new Date(),
            mock: true
        };
        mockDispatchedSms.push(mockRecord);

        if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
            console.log(`[SMS Service (MOCK)] Simulated SMS OTP delivery to: ${masked} (external gateway bypassed)`);
        }

        return {
            messageId: mockMessageId,
            success: true,
            mock: true,
            recipient: masked
        };
    }

    // Production / Live Gateway Execution
    const authKey = process.env.MSG91_AUTH_KEY;
    const templateId = process.env.MSG91_TEMPLATE_ID;
    const senderId = process.env.MSG91_SENDER_ID || "NUTRIL";

    // Strict Production Safeguard: Never fake delivery in production
    if (!authKey || !templateId) {
        const configError = new Error(
            "SMS gateway configuration missing: MSG91_AUTH_KEY or MSG91_TEMPLATE_ID is not configured. Live SMS delivery cannot proceed."
        );
        configError.statusCode = 503;
        console.error(`[SMS Service Error] Live SMS delivery blocked for ${masked}: Missing MSG91 credentials.`);
        throw configError;
    }

    return new Promise((resolve, reject) => {
        // MSG91 Send OTP API endpoint
        // URL format: https://control.msg91.com/api/v5/otp?template_id=<template_id>&mobile=<mobile>&otp=<otp>
        const queryParams = new URLSearchParams({
            template_id: templateId,
            mobile: formattedMobile,
            otp: String(otp),
            sender: senderId
        }).toString();

        const options = {
            hostname: "control.msg91.com",
            port: 443,
            path: `/api/v5/otp?${queryParams}`,
            method: "POST",
            headers: {
                "authkey": authKey,
                "Content-Type": "application/json",
                "Content-Length": "0"
            },
            timeout: 10000 // 10 second timeout for telecom gateway
        };

        const req = https.request(options, (res) => {
            let responseData = "";

            res.on("data", (chunk) => {
                responseData += chunk;
            });

            res.on("end", () => {
                let parsed = null;
                try {
                    parsed = JSON.parse(responseData);
                } catch (e) {
                    parsed = { raw: responseData };
                }

                // MSG91 returns HTTP 200 with { type: "success", message: "..." } on valid dispatch
                if (res.statusCode >= 200 && res.statusCode < 300 && (!parsed.type || parsed.type === "success")) {
                    if (process.env.NODE_ENV === "development") {
                        console.log(`[SMS Service] Live SMS OTP dispatched successfully to ${masked}. Gateway request ID: ${parsed.request_id || "ok"}`);
                    }
                    resolve({
                        messageId: parsed.request_id || `msg91-${Date.now()}`,
                        success: true,
                        mock: false,
                        recipient: masked
                    });
                } else {
                    const errMsg = parsed.message || `MSG91 gateway responded with status ${res.statusCode}`;
                    console.error(`[SMS Service Error] Gateway dispatch failed for ${masked}: ${errMsg}`);
                    const err = new Error(`SMS delivery failed: ${errMsg}`);
                    err.statusCode = 502;
                    reject(err);
                }
            });
        });

        req.on("error", (networkErr) => {
            console.error(`[SMS Service Error] Network exception reaching SMS gateway for ${masked}:`, networkErr.message);
            const err = new Error("Unable to connect to SMS delivery gateway. Please try again later.");
            err.statusCode = 503;
            reject(err);
        });

        req.on("timeout", () => {
            req.destroy();
            console.error(`[SMS Service Error] Gateway timeout while delivering SMS to ${masked}`);
            const err = new Error("SMS delivery timed out. Please try again later.");
            err.statusCode = 504;
            reject(err);
        });

        req.end();
    });
};

module.exports = {
    sendSMSOTP,
    isTestMobile,
    formatIndianMobile,
    maskMobile,
    getMockDispatchedSms,
    clearMockDispatchedSms
};
