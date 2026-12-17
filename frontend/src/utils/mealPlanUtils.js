/**
 * NutriLens AI - Meal Plan & Schedule Utilities (Frontend)
 * 
 * Provides robust resolution for:
 * 1. Day 1 to Day 7/14/30 multi-day meal plan navigation
 * 2. Support for both nested `days` arrays and flat `meals` arrays with `dayNumber`
 * 3. Accurate next-upcoming-meal determination based on current local time & completion status
 */

import { normalizeTimeString } from "./timeUtils";

/**
 * Generates a stable, deterministic key for a scheduled meal.
 * Format: d{dayNumber}_{mealType}_{slugifiedTitle}
 * 
 * @param {number|string} dayNumber - Plan day number
 * @param {string} mealType - e.g. "breakfast", "lunch", "snack", "dinner"
 * @param {string} title - e.g. "Avocado & Egg Toast"
 * @returns {string} e.g. "d2_breakfast_avocado_egg_toast"
 */
export function getStableMealKey(dayNumber, mealType, title) {
    const d = Number(dayNumber) || 1;
    const t = String(mealType || "").trim().toLowerCase();
    const cleanTitle = String(title || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return `d${d}_${t}_${cleanTitle || "meal"}`;
}

/**
 * Extracts and returns an array of unique, numerically sorted day numbers available in the meal plan.
 * Supports:
 * - Nested `days` array: [ { dayNumber: 1, meals: [...] } ]
 * - Nested `dailyPlans` array: [ { dayNumber: 1, meals: [...] } ]
 * - Flat `meals` array: [ { dayNumber: 1, ... }, { dayNumber: 2, ... } ]
 * 
 * @param {Object} plan - MealPlan object
 * @returns {number[]} e.g. [1, 2, 3, 4, 5, 6, 7]
 */
export function getAvailableDays(plan) {
    if (!plan) return [];
    const daySet = new Set();

    // 1. Check nested `days` array
    if (Array.isArray(plan.days)) {
        plan.days.forEach((d) => {
            const num = Number(d.dayNumber ?? d.day ?? d.id);
            if (!isNaN(num) && num > 0) daySet.add(num);
        });
    }

    // 2. Check nested `dailyPlans` array
    if (Array.isArray(plan.dailyPlans)) {
        plan.dailyPlans.forEach((d) => {
            const num = Number(d.dayNumber ?? d.day);
            if (!isNaN(num) && num > 0) daySet.add(num);
        });
    }

    // 3. Check flat `meals` array
    if (Array.isArray(plan.meals)) {
        plan.meals.forEach((m) => {
            const num = Number(m.dayNumber);
            if (!isNaN(num) && num > 0) daySet.add(num);
        });
    }

    // 4. Fallback to planPeriodDays if defined
    if (daySet.size === 0 && plan.planPreferences?.planPeriodDays) {
        for (let i = 1; i <= plan.planPreferences.planPeriodDays; i++) {
            daySet.add(i);
        }
    }

    return Array.from(daySet).sort((a, b) => a - b);
}

/**
 * Retrieves the specific meals belonging to the requested day only.
 * Guaranteed NOT to fall back silently to Day 1 meals when a later day is empty or missing.
 * 
 * @param {Object} plan - MealPlan object
 * @param {number|string} dayNum - Day number (e.g. 1, 2, 3...)
 * @returns {Array} Array of meals belonging strictly to dayNum
 */
export function getMealsForDay(plan, dayNum) {
    if (!plan) return [];
    const targetDay = Number(dayNum);
    if (isNaN(targetDay) || targetDay <= 0) return [];

    // 1. Check nested `days` array
    if (Array.isArray(plan.days) && plan.days.length > 0) {
        const dayEntry = plan.days.find(
            (d) => Number(d.dayNumber ?? d.day ?? d.id) === targetDay
        );
        if (dayEntry && Array.isArray(dayEntry.meals) && dayEntry.meals.length > 0) {
            return dayEntry.meals;
        }
    }

    // 2. Check nested `dailyPlans` array
    if (Array.isArray(plan.dailyPlans) && plan.dailyPlans.length > 0) {
        const dayEntry = plan.dailyPlans.find(
            (d) => Number(d.dayNumber ?? d.day) === targetDay
        );
        if (dayEntry && Array.isArray(dayEntry.meals) && dayEntry.meals.length > 0) {
            return dayEntry.meals;
        }
    }

    // 3. Check flat `meals` array
    if (Array.isArray(plan.meals) && plan.meals.length > 0) {
        const filtered = plan.meals.filter(
            (m) => Number(m.dayNumber) === targetDay
        );
        if (filtered.length > 0) {
            return filtered;
        }
    }

    // Missing or empty day data: return empty array
    return [];
}

/**
 * Converts a 24h or 12h time string (e.g. "08:00", "4:30 PM") into minutes from midnight.
 * @param {string} timeStr
 * @returns {number|null} Minutes from midnight (0 to 1439) or null
 */
export function parseTimeToMinutes(timeStr) {
    const normalized = normalizeTimeString(timeStr);
    if (!normalized) return null;
    const [hStr, mStr] = normalized.split(":");
    return parseInt(hStr, 10) * 60 + parseInt(mStr, 10);
}

/**
 * Determines the next upcoming incomplete meal for the selected day.
 * 
 * Rules:
 * 1. Strictly considers the selected day's meals only.
 * 2. Uses the user's current local time.
 * 3. If a meal is marked completed, it is skipped.
 * 4. If a meal's scheduled time has passed (past the 45-minute post-meal grace window)
 *    and another later incomplete meal exists today, it advances to that later meal.
 *    (e.g., at 11:30 AM, breakfast at 08:00 has passed -> advances to lunch at 13:00;
 *           at 3:30 PM, lunch has passed -> advances to snack at 16:30;
 *           at 7:00 PM, snack has passed -> advances to dinner at 20:00).
 * 5. If all scheduled meals for the selected day are completed or have passed, returns null.
 * 
 * @param {Array} dayMeals - Meals for the selected day
 * @param {Object} completedMealsMap - Map of completed meal keys
 * @param {number|string} selectedDay - Current selected day
 * @param {Date} [now=new Date()] - Reference date in user local time
 * @returns {Object|null} The next upcoming meal object or null
 */
export function determineNextUpcomingMeal(dayMeals, completedMealsMap = {}, selectedDay = 1, now = new Date()) {
    if (!Array.isArray(dayMeals) || dayMeals.length === 0) {
        return null;
    }

    // User's current local time in minutes from midnight
    const currentLocalMinutes = now.getHours() * 60 + now.getMinutes();

    // Map each meal with its completion status, scheduled minutes, and normalized index
    const mappedMeals = dayMeals.map((meal, idx) => {
        const legacyKey = `d${selectedDay}_m${idx}`;
        const stableKey = getStableMealKey(selectedDay, meal.mealType, meal.title);
        const isCompleted = Boolean(
            completedMealsMap[stableKey] ||
            completedMealsMap[legacyKey] ||
            (meal._id && completedMealsMap[meal._id])
        );
        const schedMin = parseTimeToMinutes(meal.scheduledTime) ?? (8 * 60); // default 8 AM if unparseable
        return {
            meal,
            idx,
            isCompleted,
            schedMin
        };
    });

    // 1. Find all incomplete meals
    const incompleteMeals = mappedMeals.filter((m) => !m.isCompleted);
    if (incompleteMeals.length === 0) {
        // All meals for this day are completed
        return null;
    }

    // 2. Look for the next upcoming or active meal whose scheduled time is either in the future
    //    or within the active meal window (e.g. up to 45 mins after scheduled time)
    const ACTIVE_WINDOW_MINS = 45;
    const futureOrActiveMeals = incompleteMeals.filter(
        (m) => m.schedMin + ACTIVE_WINDOW_MINS >= currentLocalMinutes
    );

    if (futureOrActiveMeals.length > 0) {
        // Sort by scheduled time to get the earliest upcoming meal
        futureOrActiveMeals.sort((a, b) => a.schedMin - b.schedMin);
        return futureOrActiveMeals[0].meal;
    }

    // 3. If current time is past all meal times today, but some meals were not marked completed:
    // If all meal scheduled times have elapsed (e.g. late at night after dinner), return null
    // so we don't display a stale morning breakfast!
    return null;
}

export const ACTIVE_PLAN_DAY_KEY = "nutrilens_active_plan_day";
export const ACTIVE_PLAN_DATE_KEY = "nutrilens_active_plan_date";
export const ACTIVE_PLAN_ID_KEY = "nutrilens_active_plan_id";

/**
 * Returns formatted YYYY-MM-DD local date string.
 * @param {Date} [d=new Date()]
 * @returns {string} e.g. "2026-10-30"
 */
export function formatLocalDateString(d = new Date()) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/**
 * Retrieves the currently active plan day, adhering to:
 * 1. Explicit user selection (persisted across navigation & browser refresh).
 * 2. Automatic calendar day advancement when a new calendar day arrives.
 * 3. Safe fallback to natural plan progression or Day 1.
 * 
 * @param {Object} [plan] - Active MealPlan object
 * @param {Date} [now=new Date()] - Reference date
 * @returns {number} Active day number (e.g. 1, 2, 3...)
 */
export function getActivePlanDay(plan = null, now = new Date()) {
    const todayStr = formatLocalDateString(now);
    let storedDay = null;
    let storedDate = null;
    let storedPlanId = null;

    try {
        if (typeof window !== "undefined" && window.localStorage) {
            storedDay = localStorage.getItem(ACTIVE_PLAN_DAY_KEY);
            storedDate = localStorage.getItem(ACTIVE_PLAN_DATE_KEY);
            storedPlanId = localStorage.getItem(ACTIVE_PLAN_ID_KEY);
        }
    } catch (e) {
        // Safe fallback if localStorage is blocked
    }

    const availableDays = getAvailableDays(plan);
    const totalDays = availableDays.length > 0
        ? availableDays.length
        : (plan?.planPreferences?.planPeriodDays || 7);

    // If plan changed, invalidate stale stored day
    if (plan?._id && storedPlanId && String(storedPlanId) !== String(plan._id)) {
        storedDay = null;
        storedDate = null;
    }

    const parsedStoredDay = storedDay ? parseInt(storedDay, 10) : NaN;

    if (!isNaN(parsedStoredDay) && parsedStoredDay > 0) {
        // Case A: Day was selected today -> respect the user's explicit selection!
        if (storedDate === todayStr) {
            if (availableDays.length === 0 || availableDays.includes(parsedStoredDay)) {
                return parsedStoredDay;
            }
        } else if (storedDate) {
            // Case B: Calendar day changed since last selection (Task 10)
            const [sY, sM, sD] = storedDate.split("-").map(Number);
            const storedMs = new Date(sY, sM - 1, sD).getTime();
            const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
            const diffDays = Math.round((todayMs - storedMs) / (1000 * 60 * 60 * 24));

            if (diffDays > 0) {
                // Advance active day by elapsed calendar days
                const newDay = ((parsedStoredDay - 1 + diffDays) % totalDays) + 1;
                const resolvedDay = availableDays.length === 0 || availableDays.includes(newDay)
                    ? newDay
                    : (availableDays[0] || 1);
                setActivePlanDay(resolvedDay, plan?._id, now);
                return resolvedDay;
            } else {
                return parsedStoredDay;
            }
        } else {
            return parsedStoredDay;
        }
    }

    // Case C: No stored day yet -> use natural plan progression or Day 1
    if (plan?.startDate) {
        try {
            const start = new Date(plan.startDate);
            const startMs = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
            const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
            const diff = Math.max(0, Math.floor((todayMs - startMs) / (1000 * 60 * 60 * 24)));
            const naturalDay = (diff % totalDays) + 1;
            const resolvedDay = availableDays.length === 0 || availableDays.includes(naturalDay)
                ? naturalDay
                : (availableDays[0] || 1);
            setActivePlanDay(resolvedDay, plan?._id, now);
            return resolvedDay;
        } catch (e) {}
    }

    const fallbackDay = availableDays[0] || 1;
    setActivePlanDay(fallbackDay, plan?._id, now);
    return fallbackDay;
}

/**
 * Persists the active plan day to localStorage and dispatches a notification event.
 * @param {number|string} dayNum - Day number to set (e.g. 2)
 * @param {string|null} [planId] - Active MealPlan ID
 * @param {Date} [now=new Date()]
 * @returns {number}
 */
export function setActivePlanDay(dayNum, planId = null, now = new Date()) {
    const num = Number(dayNum);
    if (isNaN(num) || num <= 0) return 1;

    try {
        if (typeof window !== "undefined" && window.localStorage) {
            const todayStr = formatLocalDateString(now);
            localStorage.setItem(ACTIVE_PLAN_DAY_KEY, String(num));
            localStorage.setItem(ACTIVE_PLAN_DATE_KEY, todayStr);
            if (planId) {
                localStorage.setItem(ACTIVE_PLAN_ID_KEY, String(planId));
            }
            window.dispatchEvent(new CustomEvent("nutrilens:activePlanDayChanged", {
                detail: { dayNumber: num, planId }
            }));
        }
    } catch (e) {
        // Ignore localStorage quota / access errors
    }
    return num;
}

/**
 * Resolves the planned meal for a specific day and meal type/title.
 * Guaranteed to find the meal strictly belonging to targetDay.
 * 
 * @param {Object} plan - MealPlan object
 * @param {number|string} targetDay - Day number (e.g. 2)
 * @param {string} [mealType] - Meal type (e.g. "breakfast", "lunch")
 * @param {string} [mealTitle] - Specific meal title if known
 * @returns {Object|null}
 */
export function resolvePlannedMeal(plan, targetDay, mealType = "breakfast", mealTitle = "") {
    if (!plan) return null;
    const dayMeals = getMealsForDay(plan, targetDay);
    if (dayMeals.length === 0) return null;

    const normalizedTitle = mealTitle ? mealTitle.trim().toLowerCase() : "";
    const normalizedType = mealType ? mealType.trim().toLowerCase() : "";

    // 1. Match by exact title if provided
    if (normalizedTitle) {
        const titleMatch = dayMeals.find(
            (m) => m.title?.trim().toLowerCase() === normalizedTitle
        );
        if (titleMatch) return titleMatch;

        const partialTitleMatch = dayMeals.find(
            (m) => m.title?.toLowerCase().includes(normalizedTitle)
        );
        if (partialTitleMatch) return partialTitleMatch;
    }

    // 2. Match by mealType
    if (normalizedType) {
        const typeMatch = dayMeals.find(
            (m) => m.mealType?.toLowerCase() === normalizedType
        );
        if (typeMatch) return typeMatch;
    }

    // 3. Fallback to first meal of the day
    return dayMeals[0];
}
