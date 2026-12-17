const NutritionProfile = require("../models/NutritionProfile");
const MealPlan = require("../models/MealPlan");
const MealAlarmLog = require("../models/MealAlarmLog");
const PushSubscription = require("../models/PushSubscription");
const webPushService = require("./webPushService");
const {
    getKolkataDateKey,
    getKolkataTimeKey,
    normalizeTimeString,
    getScheduledTimestamp
} = require("../utils/timeUtils");

let schedulerInterval = null;

/**
 * Format Date object into Asia/Kolkata YYYY-MM-DD
 */
const formatDateKey = (date = new Date()) => {
    return getKolkataDateKey(date);
};

/**
 * Format Date object into Asia/Kolkata HH:MM (24-hour)
 */
const formatTimeKey = (date = new Date()) => {
    return getKolkataTimeKey(date);
};

/**
 * Build safe notification payload for a given meal type
 */
const getMealNotificationPayload = (mealType, scheduledTime = "") => {
    const normTime = normalizeTimeString(scheduledTime) || scheduledTime;
    switch (mealType) {
        case "breakfast":
            return {
                title: "Breakfast Time ☀️",
                body: "Your planned breakfast is ready. Open NutriLens to log your meal.",
                url: "/meal-analysis?mealType=breakfast",
                mealType: "breakfast",
                scheduledTime: normTime,
                tag: "meal-alarm-breakfast",
                timestamp: Date.now()
            };
        case "lunch":
            return {
                title: "Lunch Time 🍽️",
                body: "Your planned lunch is ready. Open NutriLens to log your meal.",
                url: "/meal-analysis?mealType=lunch",
                mealType: "lunch",
                scheduledTime: normTime,
                tag: "meal-alarm-lunch",
                timestamp: Date.now()
            };
        case "snack":
            return {
                title: "Snack Time 🍎",
                body: "Time for your planned snack. Open NutriLens to log your meal.",
                url: "/meal-analysis?mealType=snack",
                mealType: "snack",
                scheduledTime: normTime,
                tag: "meal-alarm-snack",
                timestamp: Date.now()
            };
        case "dinner":
            return {
                title: "Dinner Time 🍲",
                body: "Your planned dinner is ready. Open NutriLens to log your meal.",
                url: "/meal-analysis?mealType=dinner",
                mealType: "dinner",
                scheduledTime: normTime,
                tag: "meal-alarm-dinner",
                timestamp: Date.now()
            };
        default:
            return {
                title: "Meal Reminder 🥗",
                body: "Time for your planned meal. Open NutriLens to log your meal.",
                url: "/meal-analysis",
                mealType: "meal",
                scheduledTime: normTime,
                tag: "meal-alarm-general",
                timestamp: Date.now()
            };
    }
};

/**
 * Check and trigger due alarms for the specified target time in Asia/Kolkata
 * @param {Date|Object} options - Custom target time or parameters for testing
 */
const checkAndTriggerDueAlarms = async (options = {}) => {
    const now = options.date || new Date();
    const currentDateKey = options.dateKey || getKolkataDateKey(now);
    const currentTimeKey = options.timeKey || getKolkataTimeKey(now);

    // Find all profiles that have smart meal alarms enabled
    const eligibleProfiles = await NutritionProfile.find({
        smartMealAlarms: true
    }).select("user breakfastTime lunchTime snackTime dinnerTime smartMealAlarms");

    const triggered = [];
    const skipped = [];

    for (const profile of eligibleProfiles) {
        const userId = profile.user;

        // Resolve today's meal times from active MealPlan first, falling back to NutritionProfile
        let mealTimeMap = [];
        try {
            const activePlan = await MealPlan.findOne({ user: userId, status: "active" });
            if (activePlan && Array.isArray(activePlan.meals) && activePlan.meals.length > 0) {
                let todayDayNumber = 1;
                if (activePlan.startDate) {
                    const startMs = new Date(activePlan.startDate).setHours(0, 0, 0, 0);
                    const todayMs = new Date(now).setHours(0, 0, 0, 0);
                    const diffDays = Math.max(0, Math.floor((todayMs - startMs) / (1000 * 60 * 60 * 24)));
                    const period = activePlan.planPreferences?.planPeriodDays || 7;
                    todayDayNumber = (diffDays % period) + 1;
                }
                const todayMeals = activePlan.meals.filter(m => Number(m.dayNumber) === todayDayNumber);
                if (todayMeals.length > 0) {
                    const seen = new Set();
                    todayMeals.forEach(m => {
                        if (m.mealType && !seen.has(m.mealType)) {
                            seen.add(m.mealType);
                            mealTimeMap.push({
                                mealType: m.mealType,
                                rawTime: m.scheduledTime,
                                title: m.title
                            });
                        }
                    });
                }
            }
        } catch (planErr) {
            console.warn("Could not load active plan for alarm check:", planErr.message);
        }

        // If no active plan meals found, use profile meal times
        if (mealTimeMap.length === 0) {
            mealTimeMap = [
                { mealType: "breakfast", rawTime: profile.breakfastTime || "08:00" },
                { mealType: "lunch", rawTime: profile.lunchTime || "13:00" },
                { mealType: "snack", rawTime: profile.snackTime || "16:30" },
                { mealType: "dinner", rawTime: profile.dinnerTime || "20:00" }
            ];
        } else {
            // Ensure any missing standard meals are filled from profile
            const existingTypes = new Set(mealTimeMap.map(m => m.mealType));
            ["breakfast", "lunch", "snack", "dinner"].forEach(t => {
                if (!existingTypes.has(t)) {
                    mealTimeMap.push({
                        mealType: t,
                        rawTime: profile[`${t}Time`] || (t === "breakfast" ? "08:00" : t === "lunch" ? "13:00" : t === "snack" ? "16:30" : "20:00")
                    });
                }
            });
        }

        for (const item of mealTimeMap) {
            const normalizedTime = normalizeTimeString(item.rawTime);
            if (!normalizedTime) continue;

            // Only trigger if normalized time matches the current Asia/Kolkata minute
            if (normalizedTime === currentTimeKey) {
                // Check idempotency: Has this meal alarm already been sent today for this scheduled time?
                const existingLog = await MealAlarmLog.findOne({
                    user: userId,
                    mealType: item.mealType,
                    scheduledDate: currentDateKey
                });

                if (existingLog && existingLog.scheduledTime === normalizedTime) {
                    skipped.push({
                        userId,
                        mealType: item.mealType,
                        scheduledTime: normalizedTime,
                        reason: "Already triggered today (idempotent)"
                    });
                    continue;
                }

                // Check if user has active push subscriptions
                const hasSubscriptions = await PushSubscription.exists({ user: userId });
                if (!hasSubscriptions) {
                    try {
                        await MealAlarmLog.findOneAndUpdate(
                            { user: userId, mealType: item.mealType, scheduledDate: currentDateKey },
                            {
                                user: userId,
                                mealType: item.mealType,
                                scheduledDate: currentDateKey,
                                scheduledTime: normalizedTime,
                                status: "skipped",
                                details: "No active push subscriptions registered"
                            },
                            { upsert: true, returnDocument: 'after' }
                        );
                    } catch (dupErr) {
                        // Ignore duplicate key collision
                    }
                    skipped.push({
                        userId,
                        mealType: item.mealType,
                        scheduledTime: normalizedTime,
                        reason: "No push subscription"
                    });
                    continue;
                }

                // Construct and send push payload
                const payload = getMealNotificationPayload(item.mealType, normalizedTime);
                const sendResult = await webPushService.sendNotificationToUser(userId, payload);

                // Record log for idempotency (upsert to handle rescheduled times cleanly)
                try {
                    await MealAlarmLog.findOneAndUpdate(
                        { user: userId, mealType: item.mealType, scheduledDate: currentDateKey },
                        {
                            user: userId,
                            mealType: item.mealType,
                            scheduledDate: currentDateKey,
                            scheduledTime: normalizedTime,
                            status: sendResult.success ? "sent" : "failed",
                            sentAt: new Date(),
                            details: `Sent to ${sendResult.sentCount || 0} subscriptions (Failed: ${sendResult.failedCount || 0})`
                        },
                        { upsert: true, returnDocument: 'after' }
                    );
                } catch (dupErr) {
                    // Idempotent collision handling
                }

                triggered.push({
                    userId,
                    mealType: item.mealType,
                    scheduledTime: normalizedTime,
                    result: sendResult
                });
            }
        }
    }

    return {
        checkedAt: `${currentDateKey} ${currentTimeKey}`,
        timezone: "Asia/Kolkata",
        totalEligibleProfiles: eligibleProfiles.length,
        triggeredCount: triggered.length,
        skippedCount: skipped.length,
        triggered,
        skipped
    };
};

/**
 * Start the background meal alarm scheduler daemon (every 60 seconds)
 */
const startAlarmScheduler = () => {
    if (schedulerInterval) {
        clearInterval(schedulerInterval);
    }

    // Run scheduler check once a minute
    schedulerInterval = setInterval(async () => {
        try {
            await checkAndTriggerDueAlarms();
        } catch (error) {
            console.error("Error in Meal Alarm Scheduler tick:", error.message);
        }
    }, 60000);

    return schedulerInterval;
};

/**
 * Stop the background meal alarm scheduler
 */
const stopAlarmScheduler = () => {
    if (schedulerInterval) {
        clearInterval(schedulerInterval);
        schedulerInterval = null;
    }
};

/**
 * Invalidate alarm log for a user and meal type today (used when meal times change)
 */
const invalidateMealAlarm = async (userId, mealType = null, dateKey = null) => {
    const targetDateKey = dateKey || getKolkataDateKey();
    const query = { user: userId, scheduledDate: targetDateKey };
    if (mealType) {
        query.mealType = mealType;
    }
    return await MealAlarmLog.deleteMany(query).catch(() => {});
};

module.exports = {
    formatDateKey,
    formatTimeKey,
    getMealNotificationPayload,
    checkAndTriggerDueAlarms,
    startAlarmScheduler,
    stopAlarmScheduler,
    invalidateMealAlarm
};
