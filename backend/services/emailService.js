const nodemailer = require("nodemailer");
const crypto = require("crypto");

// Non-routable and test domains that MUST NEVER trigger real external SMTP attempts
const TEST_DOMAINS = [
    "@nutrilens.ai",
    "@nutrilens.test",
    "@example.com",
    "@test.com",
    "@localhost"
];

/**
 * Checks whether an email address belongs to a test, mock, or reserved domain.
 */
const isTestRecipient = (email) => {
    if (!email || typeof email !== "string") return false;
    const lower = email.toLowerCase().trim();
    return (
        TEST_DOMAINS.some((domain) => lower.endsWith(domain)) ||
        lower.endsWith(".test") ||
        lower.endsWith(".invalid") ||
        lower.endsWith(".example") ||
        lower.startsWith("test_") ||
        lower.startsWith("mock_") ||
        lower.startsWith("auth_test_")
    );
};

// In-memory mock dispatch log for automated tests to verify dispatch counts and recipient targeting
let mockDispatchedEmails = [];

const getMockDispatchedEmails = () => [...mockDispatchedEmails];
const clearMockDispatchedEmails = () => {
    mockDispatchedEmails = [];
};

/**
 * Safely masks an email address for UI display and audit logs (e.g. u***r@example.com).
 */
const maskEmail = (email) => {
    if (!email || typeof email !== "string" || !email.includes("@")) return email || "";
    const [name, domain] = email.split("@");
    if (name.length <= 2) return `${name[0]}*@${domain}`;
    return `${name[0]}${"*".repeat(Math.max(1, name.length - 2))}${name[name.length - 1]}@${domain}`;
};

// Lazily initialized real transporter
let realTransporter = null;
const getRealTransporter = () => {
    if (!realTransporter) {
        const smtpUser = process.env.SMTP_USER;
        const smtpPass = process.env.SMTP_PASS;

        if (!smtpUser || !smtpPass) {
            const err = new Error("SMTP configuration missing: SMTP_USER or SMTP_PASS is not configured. Live email delivery cannot proceed.");
            err.statusCode = 503;
            throw err;
        }

        realTransporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
                user: smtpUser,
                pass: smtpPass
            }
        });
    }
    return realTransporter;
};

const sendOTPEmail = async (email, otp) => {
    const isMock = (
        process.env.NODE_ENV === "test" ||
        process.env.MOCK_EMAIL === "true" ||
        isTestRecipient(email)
    );

    // Mock Email Transport (Bypasses real SMTP completely)
    if (isMock) {
        const mockMessageId = `<mock-${Date.now()}-${crypto.randomBytes(4).toString("hex")}@nutrilens.local>`;
        const mockRecord = {
            messageId: mockMessageId,
            to: email,
            timestamp: new Date(),
            subject: "NutriLens AI - Password Reset OTP",
            mock: true
        };
        mockDispatchedEmails.push(mockRecord);

        // Safe audit log without secrets, passwords, or OTP values
        if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
            console.log(`[Email Service (MOCK)] Simulated OTP email delivery to: ${email} (real SMTP bypassed)`);
        }

        return {
            messageId: mockMessageId,
            accepted: [email],
            rejected: [],
            response: "250 Mock email accepted (no real SMTP connection made)",
            mock: true
        };
    }

    // Real SMTP Transport (Only used for real user addresses in non-test environments)
    try {
        const smtpUser = process.env.SMTP_USER;
        const transporter = getRealTransporter();

        const info = await transporter.sendMail({
            from: `"NutriLens AI" <${smtpUser}>`,
            to: email,
            subject: "NutriLens AI - Password Reset OTP",
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>NutriLens AI OTP</title>
                </head>
                <body style="
                    margin: 0;
                    padding: 0;
                    background: #f7faf8;
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                ">
                    <div style="
                        max-width: 520px;
                        margin: 40px auto;
                        background: #ffffff;
                        padding: 35px;
                        border-radius: 18px;
                        border: 1px solid #e5e7eb;
                    ">
                        <div style="text-align: center;">
                            <div style="font-size: 42px;">🥗</div>
                            <h1 style="color: #15803d; margin: 8px 0 4px;">NutriLens AI</h1>
                            <p style="color: #6b7280; margin: 0 0 20px;">Your personalized nutrition assistant</p>
                        </div>
                        <h2 style="color: #17251d; font-size: 20px;">Password Reset Request</h2>
                        <p style="color: #4b5563; line-height: 1.6;">
                            We received a request to reset the password for your NutriLens AI account.
                        </p>
                        <p style="color: #4b5563; margin-bottom: 5px;">Your verification OTP is:</p>
                        <div style="
                            background: #ecfdf5;
                            border: 1px solid #bbf7d0;
                            border-radius: 14px;
                            padding: 20px;
                            text-align: center;
                            margin: 20px 0;
                        ">
                            <span style="
                                font-size: 34px;
                                font-weight: bold;
                                letter-spacing: 10px;
                                color: #15803d;
                            ">
                                ${otp}
                            </span>
                        </div>
                        <p style="color: #4b5563;">
                            This OTP expires in <strong>5 minutes</strong>.
                        </p>
                        <p style="color: #9ca3af; font-size: 13px; line-height: 1.6; margin-top: 25px;">
                            If you did not request a password reset, please ignore this email.
                        </p>
                        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 25px 0;">
                        <p style="text-align: center; color: #9ca3af; font-size: 12px; margin: 0;">
                            © 2026 NutriLens AI • Secure Nutrition Intelligence
                        </p>
                    </div>
                </body>
                </html>
            `
        });

        if (process.env.NODE_ENV === "development") {
            console.log("[Email Service] OTP email dispatched successfully. Message ID:", info.messageId);
        }

        return info;
    } catch (error) {
        console.error("[Email Service] Failed to send OTP email:", error.message);
        throw error;
    }
};

module.exports = {
    sendOTPEmail,
    isTestRecipient,
    maskEmail,
    getMockDispatchedEmails,
    clearMockDispatchedEmails
};
