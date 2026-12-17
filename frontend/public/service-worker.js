/* eslint-disable no-restricted-globals */
// NutriLens AI — Service Worker for Web Push Smart Meal Alarms

self.addEventListener("install", (event) => {
    // Activate worker immediately without waiting for old clients to close
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    // Become available to all active clients immediately
    event.waitUntil(self.clients.claim());
});

// Listen for incoming Web Push events
self.addEventListener("push", (event) => {
    let data = {};
    if (event.data) {
        try {
            data = event.data.json();
        } catch (e) {
            data = {
                title: "Meal Reminder 🥗",
                body: event.data.text()
            };
        }
    }

    const title = data.title || "Smart Meal Alarm 🔔";
    const options = {
        body: data.body || "Time for your scheduled meal. Open NutriLens to log your meal.",
        icon: "/logo192.png",
        badge: "/favicon.ico",
        tag: data.tag || "nutrilens-meal-alarm",
        renotify: true,
        data: {
            url: data.url && data.url.startsWith("/") ? data.url : "/meal-analysis",
            mealType: data.mealType || "meal",
            timestamp: data.timestamp || Date.now()
        },
        actions: [
            {
                action: "log-meal",
                title: "Log Meal Photo 📸"
            },
            {
                action: "dismiss",
                title: "Dismiss"
            }
        ]
    };

    event.waitUntil(
        Promise.all([
            self.registration.showNotification(title, options),
            self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
                windowClients.forEach((client) => {
                    try {
                        client.postMessage({
                            type: "PUSH_MEAL_ALARM",
                            data: {
                                title,
                                body: options.body,
                                mealType: options.data?.mealType || "meal",
                                scheduledTime: data.scheduledTime || options.data?.scheduledTime || "",
                                url: options.data?.url
                            }
                        });
                    } catch (e) {
                        // Ignore message post failure to inactive client
                    }
                });
            })
        ])
    );
});

// Handle user clicking on a notification
self.addEventListener("notificationclick", (event) => {
    event.notification.close();

    // If user clicked dismiss action, just close
    if (event.action === "dismiss") {
        return;
    }

    const rawUrl = event.notification.data && event.notification.data.url;
    // Security: Only allow internal relative navigation (prevent open redirect attacks)
    const targetRelativeUrl = rawUrl && rawUrl.startsWith("/") ? rawUrl : "/meal-analysis";

    event.waitUntil(
        clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
            // Check if there is already a window open with NutriLens
            for (let i = 0; i < windowClients.length; i++) {
                const client = windowClients[i];
                if (client.url && "focus" in client) {
                    client.focus();
                    if ("navigate" in client) {
                        return client.navigate(targetRelativeUrl);
                    }
                    return client;
                }
            }
            // If no window is open, open a new window at the target route
            if (clients.openWindow) {
                return clients.openWindow(targetRelativeUrl);
            }
        })
    );
});
