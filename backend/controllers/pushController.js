const PushSubscription = require("../models/PushSubscription");
const NutritionProfile = require("../models/NutritionProfile");
const webPushService = require("../services/webPushService");

/**
 * Register or update a Web Push subscription for the authenticated user
 * POST /api/push/subscribe
 */
const subscribe = async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "User not authenticated."
            });
        }
        const { endpoint, keys, userAgent } = req.body;

        if (!endpoint || typeof endpoint !== "string") {
            return res.status(400).json({
                success: false,
                message: "Valid subscription endpoint is required."
            });
        }

        if (!keys || !keys.p256dh || !keys.auth) {
            return res.status(400).json({
                success: false,
                message: "Subscription keys (p256dh and auth) are required."
            });
        }

        const subscription = await PushSubscription.findOneAndUpdate(
            { user: userId, endpoint },
            {
                user: userId,
                endpoint,
                keys: {
                    p256dh: keys.p256dh,
                    auth: keys.auth
                },
                userAgent: userAgent || ""
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        return res.status(200).json({
            success: true,
            message: "Push subscription registered successfully.",
            data: {
                id: subscription._id,
                endpoint: subscription.endpoint
            }
        });
    } catch (error) {
        console.error("Error saving push subscription:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to save push subscription.",
            error: error.message
        });
    }
};

/**
 * Remove push subscription(s) for the authenticated user
 * DELETE /api/push/subscribe
 */
const unsubscribe = async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "User not authenticated."
            });
        }
        const { endpoint } = req.body || {};

        if (endpoint) {
            // Delete specific device endpoint
            await PushSubscription.deleteOne({ user: userId, endpoint });
        } else {
            // Remove all subscriptions for this user
            await PushSubscription.deleteMany({ user: userId });
        }

        return res.status(200).json({
            success: true,
            message: "Push subscription(s) removed successfully."
        });
    } catch (error) {
        console.error("Error removing push subscription:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to remove push subscription.",
            error: error.message
        });
    }
};

/**
 * Get push notification status and subscription count for the authenticated user
 * GET /api/push/status
 */
const getStatus = async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "User not authenticated."
            });
        }
        const count = await PushSubscription.countDocuments({ user: userId });
        const profile = await NutritionProfile.findOne({ user: userId }).select("smartMealAlarms");

        return res.status(200).json({
            success: true,
            data: {
                isSubscribed: count > 0,
                subscriptionCount: count,
                smartMealAlarmsEnabled: profile?.smartMealAlarms ?? false,
                isPushConfigured: webPushService.isPushConfigured(),
                publicKey: webPushService.getVapidPublicKey()
            }
        });
    } catch (error) {
        console.error("Error checking push status:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve push status.",
            error: error.message
        });
    }
};

/**
 * Get public VAPID key
 * GET /api/push/vapid-public-key
 */
const getVapidPublicKey = async (req, res) => {
    try {
        const publicKey = webPushService.getVapidPublicKey();
        return res.status(200).json({
            success: true,
            publicKey
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve VAPID public key.",
            error: error.message
        });
    }
};

/**
 * Send development test notification to the authenticated user
 * POST /api/push/test-notification
 */
const sendTestNotification = async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "User not authenticated."
            });
        }
        const result = await webPushService.sendTestNotificationToUser(userId);

        if (!result.success && result.totalSubscriptions === 0) {
            return res.status(400).json({
                success: false,
                message: "No active push subscriptions found for your account. Please enable Smart Meal Alarms in your browser first.",
                data: result
            });
        }

        return res.status(200).json({
            success: true,
            message: "Test meal alarm notification sent successfully.",
            data: result
        });
    } catch (error) {
        console.error("Error sending test notification:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to send test notification.",
            error: error.message
        });
    }
};

module.exports = {
    subscribe,
    unsubscribe,
    getStatus,
    getVapidPublicKey,
    sendTestNotification
};
