const express = require("express");
const rateLimit = require("express-rate-limit");
const protect = require("../middleware/authMiddleware");
const aiCoachController = require("../controllers/aiCoachController");

const router = express.Router();

// Dedicated rate limiter for AI Coach conversations (protects quota & compute)
const aiCoachLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 40, // max 40 requests per 15 minutes window
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        message: "Too many AI Coach requests from this user/IP. Please try again in a few minutes."
    }
});

// All routes require verified JWT authentication
router.use(protect);

// 1. Send message to AI Coach (rate-limited)
router.post("/message", aiCoachLimiter, aiCoachController.sendMessage);

// 2. Get conversation history
router.get("/history", aiCoachController.getHistory);

// 3. Clear conversation history
router.delete("/history", aiCoachController.clearHistory);

// 4. Get deterministic 14-day nutrition insights & patterns
router.get("/insights", aiCoachController.getInsights);

module.exports = router;
