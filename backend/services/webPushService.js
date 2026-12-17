const webpush = require("web-push");
const PushSubscription = require("../models/PushSubscription");

// Initialize Web Push configuration
const configureWebPush = () => {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT || "mailto:support@nutrilens.ai";

    if (publicKey && privateKey) {
        try {
            webpush.setVapidDetails(subject, publicKey, privateKey);
            return true;
        } catch (error) {
            console.error("Failed to initialize VAPID details:", error.message);
            return false;
        }
    }
    return false;
};

// Check if push is properly configured
const isPushConfigured = () => {
    return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
};

// Retrieve public key safely (public key is safe to share with client)
const getVapidPublicKey = () => {
    return process.env.VAPID_PUBLIC_KEY || "";
};

/**
 * Send push notification to a single PushSubscription record
 * Automatically cleans up expired/unregistered endpoints (HTTP 410 / 404)
 */
const sendNotificationToSubscription = async (subscriptionDoc, payload) => {
    if (!isPushConfigured()) {
        configureWebPush();
    }

    const pushSubscription = {
        endpoint: subscriptionDoc.endpoint,
        keys: {
            p256dh: subscriptionDoc.keys.p256dh,
            auth: subscriptionDoc.keys.auth
        }
    };

    const payloadString = typeof payload === "string" ? payload : JSON.stringify(payload);

    try {
        const response = await webpush.sendNotification(pushSubscription, payloadString);
        return { success: true, statusCode: response.statusCode };
    } catch (error) {
        // HTTP 404 or 410 indicates the push service subscription has expired or unsubscribed
        if (error.statusCode === 404 || error.statusCode === 410) {
            console.warn(`Push subscription expired/invalidated (${error.statusCode}). Removing endpoint: ${subscriptionDoc.endpoint}`);
            try {
                await PushSubscription.deleteOne({ _id: subscriptionDoc._id });
            } catch (delErr) {
                console.error("Error deleting stale subscription:", delErr.message);
            }
        }
        return { success: false, statusCode: error.statusCode || 500, error: error.message };
    }
};

/**
 * Send push notification to all active devices registered to a given user
 */
const sendNotificationToUser = async (userId, payload) => {
    if (!isPushConfigured()) {
        const configured = configureWebPush();
        if (!configured) {
            return {
                success: false,
                sentCount: 0,
                failedCount: 0,
                totalSubscriptions: 0,
                message: "VAPID credentials not configured on server."
            };
        }
    }

    const subscriptions = await PushSubscription.find({ user: userId });
    if (!subscriptions || subscriptions.length === 0) {
        return {
            success: true,
            sentCount: 0,
            failedCount: 0,
            totalSubscriptions: 0,
            message: "No active push subscriptions registered for this user."
        };
    }

    let sentCount = 0;
    let failedCount = 0;

    for (const sub of subscriptions) {
        const result = await sendNotificationToSubscription(sub, payload);
        if (result.success) {
            sentCount++;
        } else {
            failedCount++;
        }
    }

    return {
        success: sentCount > 0 || failedCount === 0,
        sentCount,
        failedCount,
        totalSubscriptions: subscriptions.length
    };
};

/**
 * Send development test notification to the authenticated user
 */
const sendTestNotificationToUser = async (userId) => {
    const payload = {
        title: "Test Lunch Alarm 🔔",
        body: "Your planned lunch is ready. Open NutriLens to log your meal.",
        url: "/meal-analysis?mealType=lunch",
        mealType: "lunch",
        tag: "meal-alarm-test",
        timestamp: Date.now()
    };

    return await sendNotificationToUser(userId, payload);
};

// Initial config check
configureWebPush();

module.exports = {
    configureWebPush,
    isPushConfigured,
    getVapidPublicKey,
    sendNotificationToSubscription,
    sendNotificationToUser,
    sendTestNotificationToUser
};
