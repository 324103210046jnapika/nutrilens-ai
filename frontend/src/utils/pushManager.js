import { getVapidPublicKey, subscribeToPush, unsubscribeFromPush } from "../api/pushApi";

/**
 * Check if the current browser environment supports Service Workers and Web Push
 */
export const isPushSupported = () => {
    return Boolean(
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
    );
};

/**
 * Get current browser notification permission state ('default' | 'granted' | 'denied')
 */
export const getNotificationPermission = () => {
    if (!isPushSupported()) return "unsupported";
    return Notification.permission;
};

/**
 * Convert VAPID public key from URL-safe Base64 to Uint8Array
 */
export const urlBase64ToUint8Array = (base64String) => {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
};

/**
 * Register Service Worker for Web Push
 */
export const registerServiceWorker = async () => {
    if (!isPushSupported()) {
        throw new Error("Service Workers are not supported in this browser.");
    }

    try {
        const registration = await navigator.serviceWorker.register("/service-worker.js", {
            scope: "/"
        });
        return registration;
    } catch (error) {
        console.error("Service Worker registration failed:", error);
        throw error;
    }
};

/**
 * Subscribe current browser to Web Push notifications
 */
export const subscribeToPushNotifications = async () => {
    if (!isPushSupported()) {
        return {
            success: false,
            reason: "unsupported",
            message: "Browser does not support push notifications."
        };
    }

    // 1. Request user permission
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
        return {
            success: false,
            reason: permission === "denied" ? "permission_denied" : "permission_dismissed",
            message: permission === "denied"
                ? "Notification permission was denied. Please enable notifications in your browser settings."
                : "Notification prompt was dismissed."
        };
    }

    // 2. Register / Ensure Service Worker is active
    const registration = await registerServiceWorker();
    await navigator.serviceWorker.ready;

    // 3. Fetch server VAPID public key
    const vapidRes = await getVapidPublicKey();
    if (!vapidRes.success || !vapidRes.publicKey) {
        throw new Error("Could not retrieve VAPID public key from server.");
    }

    const applicationServerKey = urlBase64ToUint8Array(vapidRes.publicKey);

    // 4. Subscribe with PushManager
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey
        });
    }

    const subscriptionJson = subscription.toJSON();

    // 5. Send subscription to NutriLens backend
    await subscribeToPush({
        endpoint: subscriptionJson.endpoint,
        keys: {
            p256dh: subscriptionJson.keys?.p256dh,
            auth: subscriptionJson.keys?.auth
        },
        userAgent: navigator.userAgent
    });

    return {
        success: true,
        subscription
    };
};

/**
 * Unsubscribe current browser from Web Push notifications
 */
export const unsubscribeFromPushNotifications = async () => {
    if (!isPushSupported()) {
        return { success: true };
    }

    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();

        if (subscription) {
            const endpoint = subscription.endpoint;
            await subscription.unsubscribe();
            try {
                await unsubscribeFromPush(endpoint);
            } catch (apiErr) {
                console.warn("Backend unsubscribe sync failed:", apiErr.message);
            }
        }

        return { success: true };
    } catch (error) {
        console.error("Error during push unsubscribe:", error);
        return { success: false, error: error.message };
    }
};

/**
 * Get active browser push subscription if present
 */
export const getActiveBrowserSubscription = async () => {
    if (!isPushSupported()) return null;
    try {
        const registration = await navigator.serviceWorker.ready;
        return await registration.pushManager.getSubscription();
    } catch (error) {
        return null;
    }
};
