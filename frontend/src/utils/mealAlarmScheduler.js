/**
 * NutriLens AI - In-App Meal Alarm Scheduler
 * 
 * Manages scheduled audible alarms, idempotency per date/meal/time,
 * snooze timers, Web Audio playback, and service-worker push message sync.
 * All timing is calibrated to the user's local Asia/Kolkata timezone.
 * Outdated reminders are automatically invalidated upon schedule change.
 */

import { startAlarmSound, stopAlarmSound, isAlarmPlaying } from "./alarmAudio";
import {
    getKolkataDateKey,
    getKolkataTimeKey,
    normalizeTimeString,
    getScheduledTimestamp,
    formatTime12Hour
} from "./timeUtils";

let schedulerInterval = null;
let currentProfile = null;
let currentActivePlan = null;
let activeAlarm = null;
const subscribers = new Set();
let swMessageListenerAttached = false;
let lastKnownSchedules = {}; // { mealType: scheduledTime }

/**
 * Helper to resolve the authenticated user ID from argument or localStorage
 */
export const resolveCurrentUserId = (userId = null) => {
    if (userId) return String(userId);
    if (typeof window !== "undefined") {
        try {
            const rawUser = localStorage.getItem("user");
            if (rawUser) {
                const parsed = JSON.parse(rawUser);
                return parsed._id || parsed.id || null;
            }
        } catch (e) {}
    }
    return null;
};

const getHistoryKey = (userId = null) => {
    const uId = resolveCurrentUserId(userId);
    return uId ? `nutrilens_alarm_history_${uId}` : "nutrilens_alarm_history";
};

const getSnoozeKey = (userId = null) => {
    const uId = resolveCurrentUserId(userId);
    return uId ? `nutrilens_alarm_snoozes_${uId}` : "nutrilens_alarm_snoozes";
};

const MUTED_KEY = "nutrilens_alarm_audio_muted";

/**
 * Format Date object into local YYYY-MM-DD in Asia/Kolkata
 */
export const getLocalDateKey = (date = new Date()) => {
    return getKolkataDateKey(date);
};

/**
 * Format Date object into local HH:MM (24-hour) in Asia/Kolkata
 */
export const getLocalTimeKey = (date = new Date()) => {
    return getKolkataTimeKey(date);
};

/**
 * Clean up history entries older than 7 days
 */
const cleanupOldHistory = (history) => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const cleaned = {};
    for (const [key, timestamp] of Object.entries(history)) {
        if (typeof timestamp === "number" && timestamp >= cutoff) {
            cleaned[key] = timestamp;
        }
    }
    return cleaned;
};

/**
 * Get user-scoped alarm history from localStorage
 */
export const getAlarmHistory = (userId = null) => {
    if (typeof window === "undefined") return {};
    try {
        const key = getHistoryKey(userId);
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : {};
    } catch (e) {
        return {};
    }
};

/**
 * Mark an alarm as fired today for a specific scheduled time occurrence
 */
export const recordAlarmFired = (dateKey, mealType, scheduledTime = "", userId = null) => {
    if (typeof window === "undefined") return;
    try {
        const uId = resolveCurrentUserId(userId);
        const key = getHistoryKey(uId);
        const history = getAlarmHistory(uId);
        const normTime = normalizeTimeString(scheduledTime) || "";
        if (normTime) {
            history[`${dateKey}_${mealType}_${normTime}`] = Date.now();
        }
        history[`${dateKey}_${mealType}`] = Date.now();
        const cleaned = cleanupOldHistory(history);
        localStorage.setItem(key, JSON.stringify(cleaned));
    } catch (e) {
        console.warn("Failed to persist alarm history:", e);
    }
};

/**
 * Check if an alarm has already fired today for a specific scheduled occurrence.
 * If scheduledTime is specified, checks STRICTLY for that specific time to prevent
 * rescheduled alarms from being mistakenly blocked by old times.
 */
export const hasAlarmFiredToday = (dateKey, mealType, scheduledTime = "", userId = null) => {
    const uId = resolveCurrentUserId(userId);
    const history = getAlarmHistory(uId);
    const normTime = normalizeTimeString(scheduledTime) || "";
    if (normTime) {
        return Boolean(history[`${dateKey}_${mealType}_${normTime}`]);
    }
    return Boolean(history[`${dateKey}_${mealType}`]);
};

/**
 * Clear fired alarm history for a meal type today (used when rescheduling or editing)
 */
export const clearAlarmHistoryForMeal = (mealType, userId = null) => {
    if (typeof window === "undefined") return;
    try {
        const uId = resolveCurrentUserId(userId);
        const key = getHistoryKey(uId);
        const history = getAlarmHistory(uId);
        const todayKey = getKolkataDateKey();
        let changed = false;
        for (const k of Object.keys(history)) {
            if (k.startsWith(`${todayKey}_${mealType}`)) {
                delete history[k];
                changed = true;
            }
        }
        if (changed) {
            localStorage.setItem(key, JSON.stringify(history));
        }
    } catch (e) {
        console.warn("Failed to clear alarm history for meal:", e);
    }
};

/**
 * Get active user-scoped snoozes
 */
export const getSnoozes = (userId = null) => {
    if (typeof window === "undefined") return {};
    try {
        const key = getSnoozeKey(userId);
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : {};
    } catch (e) {
        return {};
    }
};

/**
 * Set snooze for a meal until a specific timestamp
 */
export const setMealSnooze = (mealType, minutes = 5, userId = null) => {
    if (typeof window === "undefined") return;
    try {
        const uId = resolveCurrentUserId(userId);
        const key = getSnoozeKey(uId);
        const snoozes = getSnoozes(uId);
        snoozes[mealType] = Date.now() + minutes * 60 * 1000;
        localStorage.setItem(key, JSON.stringify(snoozes));
    } catch (e) {
        console.warn("Failed to persist snooze:", e);
    }
};

/**
 * Clear snooze for a meal
 */
export const clearMealSnooze = (mealType, userId = null) => {
    if (typeof window === "undefined") return;
    try {
        const uId = resolveCurrentUserId(userId);
        const key = getSnoozeKey(uId);
        const snoozes = getSnoozes(uId);
        if (snoozes[mealType]) {
            delete snoozes[mealType];
            localStorage.setItem(key, JSON.stringify(snoozes));
        }
    } catch (e) {
        console.warn("Failed to clear snooze:", e);
    }
};

/**
 * Clear all alarm history and snoozes for a user (called on logout)
 */
export const clearUserAlarmHistory = (userId = null) => {
    if (typeof window === "undefined") return;
    try {
        const uId = resolveCurrentUserId(userId);
        if (uId) {
            localStorage.removeItem(getHistoryKey(uId));
            localStorage.removeItem(getSnoozeKey(uId));
        }
        localStorage.removeItem("nutrilens_alarm_history");
        localStorage.removeItem("nutrilens_alarm_snoozes");
        if (activeAlarm) {
            dismissAlarm();
        }
        lastKnownSchedules = {};
    } catch (e) {}
};

/**
 * Invalidate and cancel outdated reminders for a specific meal
 */
export const cancelOutdatedReminders = (mealType, userId = null) => {
    const uId = resolveCurrentUserId(userId);
    if (mealType) {
        clearAlarmHistoryForMeal(mealType, uId);
        clearMealSnooze(mealType, uId);
        if (activeAlarm && activeAlarm.mealType === mealType) {
            dismissAlarm();
        }
        delete lastKnownSchedules[mealType];
    }
};

/**
 * Audio mute state
 */
export const isAudioMuted = () => {
    if (typeof window === "undefined") return false;
    try {
        return localStorage.getItem(MUTED_KEY) === "true";
    } catch (e) {
        return false;
    }
};

export const setAudioMuted = (muted) => {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(MUTED_KEY, muted ? "true" : "false");
    } catch (e) {
        console.warn("Failed to set audio mute state:", e);
    }
};

/**
 * Notify subscribers of active alarm changes
 */
const notifySubscribers = () => {
    subscribers.forEach((callback) => {
        try {
            callback(activeAlarm);
        } catch (err) {
            console.error("Subscriber notification error:", err);
        }
    });
};

/**
 * Subscribe to alarm state changes
 */
export const subscribeToAlarms = (callback) => {
    subscribers.add(callback);
    // Immediately call with current state
    callback(activeAlarm);
    return () => {
        subscribers.delete(callback);
    };
};

/**
 * Trigger an audible alarm
 */
export const triggerAlarm = async ({
    mealType,
    mealTitle,
    scheduledTime,
    isTest = false
}) => {
    const normalizedTime = normalizeTimeString(scheduledTime) || getKolkataTimeKey();
    activeAlarm = {
        mealType,
        mealTitle: mealTitle || `${mealType.charAt(0).toUpperCase() + mealType.slice(1)} Time`,
        scheduledTime: normalizedTime,
        scheduledTimeDisplay: formatTime12Hour(normalizedTime),
        triggeredAt: Date.now(),
        isTest
    };

    // Attempt to start audio sound if not muted
    if (!isAudioMuted()) {
        try {
            await startAlarmSound();
        } catch (e) {
            console.warn("Audible alarm chime failed to start:", e);
        }
    }

    notifySubscribers();
};

/**
 * Dismiss active alarm
 */
export const dismissAlarm = () => {
    stopAlarmSound();
    if (activeAlarm) {
        const { mealType, scheduledTime, isTest } = activeAlarm;
        if (!isTest && mealType) {
            const todayKey = getKolkataDateKey();
            recordAlarmFired(todayKey, mealType, scheduledTime);
            clearMealSnooze(mealType);
        }
    }
    activeAlarm = null;
    notifySubscribers();
};

/**
 * Snooze active alarm for given minutes (default 5 min)
 */
export const snoozeAlarm = (minutes = 5) => {
    stopAlarmSound();
    if (activeAlarm) {
        const { mealType } = activeAlarm;
        if (mealType) {
            setMealSnooze(mealType, minutes);
        }
    }
    activeAlarm = null;
    notifySubscribers();
};

/**
 * Trigger immediate test alarm
 */
export const triggerTestAlarm = () => {
    return triggerAlarm({
        mealType: "test",
        mealTitle: "Alarm Sound Test 🔔",
        scheduledTime: getKolkataTimeKey(),
        isTest: true
    });
};

/**
 * Check if any meal alarm is due right now in Asia/Kolkata timezone.
 * Resolves meal times from active MealPlan first, falling back to NutritionProfile.
 * Automatically invalidates outdated reminders if any meal time was rescheduled.
 */
export const checkDueAlarms = (arg1, arg2, arg3) => {
    let profile = null;
    let activePlan = null;
    let explicitUserId = null;

    if (arg1 && typeof arg1 === "object") {
        if ("profile" in arg1 || "activePlan" in arg1) {
            profile = arg1.profile;
            activePlan = arg1.activePlan;
            explicitUserId = arg1.userId;
        } else {
            profile = arg1;
            activePlan = arg2 || currentActivePlan;
            explicitUserId = arg3 || null;
        }
    }

    if (!profile) return;
    if (profile.smartMealAlarms === false) {
        if (activeAlarm) {
            dismissAlarm();
        }
        return;
    }
    if (activeAlarm) return; // Already displaying an alarm

    const userId = resolveCurrentUserId(explicitUserId || profile.user);
    const now = new Date();
    const currentDateKey = getKolkataDateKey(now);
    const nowMs = now.getTime();
    const snoozes = getSnoozes(userId);

    // 1. Resolve meal schedule: prefer active MealPlan for today's active day
    let mealSchedules = [];
    if (activePlan && Array.isArray(activePlan.meals) && activePlan.meals.length > 0) {
        let todayDayNumber = 1;
        if (activePlan.startDate) {
            const startMs = new Date(activePlan.startDate).setHours(0, 0, 0, 0);
            const todayMs = new Date(now).setHours(0, 0, 0, 0);
            const diffDays = Math.max(0, Math.floor((todayMs - startMs) / (1000 * 60 * 60 * 24)));
            const period = activePlan.planPreferences?.planPeriodDays || 7;
            todayDayNumber = (diffDays % period) + 1;
        }
        const todayMeals = activePlan.meals.filter((m) => Number(m.dayNumber) === todayDayNumber);
        if (todayMeals.length > 0) {
            const seen = new Set();
            todayMeals.forEach((m) => {
                if (m.mealType && !seen.has(m.mealType)) {
                    seen.add(m.mealType);
                    mealSchedules.push({
                        type: m.mealType,
                        title: m.title || `${m.mealType.charAt(0).toUpperCase() + m.mealType.slice(1)} Time`,
                        rawTime: m.scheduledTime
                    });
                }
            });
        }
    }

    // Fallback or fill missing meals from profile
    if (mealSchedules.length === 0) {
        mealSchedules = [
            { type: "breakfast", title: "Breakfast Time ☀️", rawTime: profile.breakfastTime || "08:00" },
            { type: "lunch", title: "Lunch Time 🍽️", rawTime: profile.lunchTime || "13:00" },
            { type: "snack", title: "Snack Time 🍎", rawTime: profile.snackTime || "16:30" },
            { type: "dinner", title: "Dinner Time 🍲", rawTime: profile.dinnerTime || "20:00" }
        ];
    } else {
        const seenTypes = new Set(mealSchedules.map((m) => m.type));
        const standard = [
            { type: "breakfast", title: "Breakfast Time ☀️", rawTime: profile.breakfastTime || "08:00" },
            { type: "lunch", title: "Lunch Time 🍽️", rawTime: profile.lunchTime || "13:00" },
            { type: "snack", title: "Snack Time 🍎", rawTime: profile.snackTime || "16:30" },
            { type: "dinner", title: "Dinner Time 🍲", rawTime: profile.dinnerTime || "20:00" }
        ];
        standard.forEach((item) => {
            if (!seenTypes.has(item.type)) {
                mealSchedules.push(item);
            }
        });
    }

    // 2. Check for rescheduled meal times and invalidate outdated reminders
    for (const schedule of mealSchedules) {
        const { type, rawTime } = schedule;
        const normalizedTime = normalizeTimeString(rawTime);
        if (!normalizedTime) continue;

        if (lastKnownSchedules[type] && lastKnownSchedules[type] !== normalizedTime) {
            // Meal time was rescheduled!
            clearAlarmHistoryForMeal(type, userId);
            clearMealSnooze(type, userId);
            if (activeAlarm && activeAlarm.mealType === type && activeAlarm.scheduledTime !== normalizedTime) {
                dismissAlarm();
            }
        }
        lastKnownSchedules[type] = normalizedTime;
    }

    // 3. Evaluate due alarms
    for (const schedule of mealSchedules) {
        const { type, title, rawTime } = schedule;
        const normalizedTime = normalizeTimeString(rawTime);
        if (!normalizedTime) continue;

        // Check if snooze has elapsed
        const snoozedUntil = snoozes[type];
        if (snoozedUntil && typeof snoozedUntil === "number") {
            if (nowMs >= snoozedUntil) {
                // Snooze time arrived!
                clearMealSnooze(type, userId);
                triggerAlarm({
                    mealType: type,
                    mealTitle: `${title} (Snoozed Reminder)`,
                    scheduledTime: normalizedTime
                });
                return;
            }
            // Still waiting for snooze duration to elapse
            continue;
        }

        // Scheduled timestamp comparison in Asia/Kolkata
        const scheduledMs = getScheduledTimestamp(currentDateKey, normalizedTime);
        if (!scheduledMs) continue;

        // If reminder is in the future, NEVER trigger early!
        if (nowMs < scheduledMs) {
            continue;
        }

        // How long ago was it scheduled?
        const diffMs = nowMs - scheduledMs;

        // Active due window: within 90 seconds of scheduled time
        // Prevents missing ticks on interval shifts, while strictly preventing overdue reminders from hours ago (e.g. on page refresh) from firing
        const ACTIVE_DUE_WINDOW_MS = 90 * 1000;

        if (diffMs <= ACTIVE_DUE_WINDOW_MS) {
            if (!hasAlarmFiredToday(currentDateKey, type, normalizedTime, userId)) {
                recordAlarmFired(currentDateKey, type, normalizedTime, userId);
                triggerAlarm({
                    mealType: type,
                    mealTitle: title,
                    scheduledTime: normalizedTime
                });
                return;
            }
        }
    }
};

/**
 * Start background scheduler ticker
 */
export const startAlarmScheduler = (getScheduleDataFn) => {
    if (typeof window === "undefined") return;

    if (schedulerInterval) {
        clearInterval(schedulerInterval);
    }

    // Attach service worker push message listener if available
    if ("serviceWorker" in navigator && !swMessageListenerAttached) {
        navigator.serviceWorker.addEventListener("message", (event) => {
            if (event.data && event.data.type === "PUSH_MEAL_ALARM") {
                const pushData = event.data.data || {};
                const mealType = pushData.mealType || "lunch";
                const scheduledTime = normalizeTimeString(pushData.scheduledTime) || getKolkataTimeKey();
                const currentDateKey = getKolkataDateKey();

                // Duplicate prevention: If alarm is currently active or already fired today for this scheduled time, do not duplicate
                if (activeAlarm && activeAlarm.mealType === mealType) {
                    return;
                }
                if (hasAlarmFiredToday(currentDateKey, mealType, scheduledTime)) {
                    return;
                }

                recordAlarmFired(currentDateKey, mealType, scheduledTime);
                triggerAlarm({
                    mealType,
                    mealTitle: pushData.title || "Smart Meal Alarm 🔔",
                    scheduledTime
                });
            }
        });
        swMessageListenerAttached = true;
    }

    const tick = async () => {
        try {
            let profile = currentProfile;
            let activePlan = currentActivePlan;
            let userId = null;

            if (typeof getScheduleDataFn === "function") {
                const freshData = await getScheduleDataFn();
                if (freshData) {
                    if (freshData.profile || freshData.activePlan) {
                        currentProfile = freshData.profile || null;
                        currentActivePlan = freshData.activePlan || null;
                        profile = currentProfile;
                        activePlan = currentActivePlan;
                        userId = freshData.userId || null;
                    } else {
                        currentProfile = freshData;
                        profile = freshData;
                    }
                }
            }
            checkDueAlarms({ profile, activePlan, userId });
        } catch (err) {
            console.warn("Alarm scheduler tick error:", err);
        }
    };

    // Run first check after 2 seconds
    setTimeout(tick, 2000);

    // Then check every 15 seconds
    schedulerInterval = setInterval(tick, 15000);
};

/**
 * Stop background scheduler ticker
 */
export const stopAlarmScheduler = () => {
    if (schedulerInterval) {
        clearInterval(schedulerInterval);
        schedulerInterval = null;
    }
    stopAlarmSound();
    activeAlarm = null;
    notifySubscribers();
};

/**
 * Update cached profile & plan (called when profile is saved or edited)
 */
export const updateSchedulerProfile = (profile, activePlan = null) => {
    const oldProfile = currentProfile;
    currentProfile = profile;
    if (activePlan) {
        currentActivePlan = activePlan;
    }
    const userId = resolveCurrentUserId(profile?.user);

    if (!profile || profile.smartMealAlarms === false) {
        if (activeAlarm) {
            dismissAlarm();
        }
        return;
    }

    // Check if any meal times were changed in profile
    if (oldProfile) {
        ["breakfastTime", "lunchTime", "snackTime", "dinnerTime"].forEach((field) => {
            const mealType = field.replace("Time", "");
            const oldTime = normalizeTimeString(oldProfile[field]);
            const newTime = normalizeTimeString(profile[field]);
            if (oldTime !== newTime) {
                // Rescheduled: clear history and snooze so new time can fire cleanly
                cancelOutdatedReminders(mealType, userId);
            }
        });
    }

    // Immediately evaluate with the newly updated schedule
    checkDueAlarms({ profile, activePlan: currentActivePlan, userId });
};

/**
 * Get currently active alarm if any
 */
export const getActiveAlarm = () => activeAlarm;
export { isAlarmPlaying };
