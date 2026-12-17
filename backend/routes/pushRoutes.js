const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const pushController = require("../controllers/pushController");

// Public route to fetch VAPID public key
router.get("/vapid-public-key", pushController.getVapidPublicKey);

// Protected routes (strictly isolated by req.userId)
router.post("/subscribe", authMiddleware, pushController.subscribe);
router.delete("/subscribe", authMiddleware, pushController.unsubscribe);
router.get("/status", authMiddleware, pushController.getStatus);
router.post("/test-notification", authMiddleware, pushController.sendTestNotification);

module.exports = router;
