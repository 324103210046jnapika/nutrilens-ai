import axiosClient from "./axiosClient";

/**
 * Fetch server VAPID public key
 */
export const getVapidPublicKey = async () => {
    const response = await axiosClient.get("/push/vapid-public-key");
    return response.data;
};

/**
 * Get current push status and subscription count for authenticated user
 */
export const getPushStatus = async () => {
    const response = await axiosClient.get("/push/status");
    return response.data;
};

/**
 * Register a Web Push subscription with the backend
 * @param {Object} subscriptionData - { endpoint, keys: { p256dh, auth }, userAgent }
 */
export const subscribeToPush = async (subscriptionData) => {
    const response = await axiosClient.post("/push/subscribe", subscriptionData);
    return response.data;
};

/**
 * Unsubscribe current browser push subscription
 * @param {string} [endpoint] - Optional specific endpoint to remove
 */
export const unsubscribeFromPush = async (endpoint) => {
    const response = await axiosClient.delete("/push/subscribe", {
        data: { endpoint }
    });
    return response.data;
};

/**
 * Send development test meal alarm notification to user's registered devices
 */
export const sendTestNotification = async () => {
    const response = await axiosClient.post("/push/test-notification");
    return response.data;
};
