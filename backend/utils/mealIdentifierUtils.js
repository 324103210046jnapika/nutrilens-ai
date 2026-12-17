/**
 * NutriLens AI - Stable Meal Identifier Utilities
 * 
 * Generates deterministic, persistent identifiers for scheduled meals
 * across meal plans and days, independent of array index or schema _id: false.
 */

/**
 * Returns a stable, deterministic key for a scheduled meal.
 * Format: d{dayNumber}_{mealType}_{slugifiedTitle}
 * 
 * @param {number|string} dayNumber - Plan day number (1 to 30)
 * @param {string} mealType - e.g. "breakfast", "lunch", "snack", "dinner"
 * @param {string} title - e.g. "Avocado & Egg Toast"
 * @returns {string} e.g. "d2_breakfast_avocado_egg_toast"
 */
function getStableMealKey(dayNumber, mealType, title) {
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
 * Extracts normalized YYYY-MM-DD local date string from Date or string.
 * @param {Date|string} dateInput
 * @returns {string} e.g. "2026-10-30"
 */
function toLocalDateString(dateInput = new Date()) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

module.exports = {
    getStableMealKey,
    toLocalDateString
};
