/**
 * NutriLens AI - Time & Timezone Utilities (Frontend)
 * 
 * Centralized helpers for Asia/Kolkata timezone handling,
 * canonical 24-hour time normalization, and timestamp conversions.
 */

export const TARGET_TIMEZONE = "Asia/Kolkata";

/**
 * Normalizes any valid time string into canonical 24-hour "HH:MM"
 * Supports:
 *   - 12-hour: "4:30 PM", "04:30 PM", "12:00 AM", "12:00 PM", "12:30 AM", "12:30 PM", "4:30 am"
 *   - 24-hour: "16:30", "08:00", "00:00", "23:59", "8:00", "0:00"
 * Returns null for invalid formats.
 */
export function normalizeTimeString(timeStr) {
    if (!timeStr || typeof timeStr !== "string") return null;
    const trimmed = timeStr.trim().toUpperCase();

    // 12-hour format: "4:30 PM", "04:30 PM", "12:00 AM", "12:00 PM"
    const match12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/);
    if (match12) {
        let hour = parseInt(match12[1], 10);
        const minute = parseInt(match12[2], 10);
        const period = match12[3];

        if (minute < 0 || minute > 59 || hour < 1 || hour > 12) {
            return null;
        }

        if (period === "AM") {
            if (hour === 12) hour = 0;
        } else if (period === "PM") {
            if (hour !== 12) hour += 12;
        }

        return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }

    // 24-hour format: "16:30", "08:00", "0:00", "23:59"
    const match24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (match24) {
        const hour = parseInt(match24[1], 10);
        const minute = parseInt(match24[2], 10);

        if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
            return null;
        }

        return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }

    return null;
}

/**
 * Returns year, month, day, hour, minute, second in Asia/Kolkata timezone
 */
export function getKolkataDateParts(date = new Date()) {
    const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: TARGET_TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    });

    const parts = formatter.formatToParts(date);
    const map = {};
    for (const p of parts) {
        map[p.type] = p.value;
    }

    let hour = parseInt(map.hour, 10);
    if (hour === 24) hour = 0; // Fix edge-case in some Intl engines

    const hourStr = String(hour).padStart(2, "0");
    const minuteStr = String(parseInt(map.minute, 10)).padStart(2, "0");
    const secondStr = String(parseInt(map.second, 10)).padStart(2, "0");

    const dateKey = `${map.year}-${map.month}-${map.day}`;
    const timeKey = `${hourStr}:${minuteStr}`;

    return {
        year: parseInt(map.year, 10),
        month: parseInt(map.month, 10),
        day: parseInt(map.day, 10),
        hour,
        minute: parseInt(map.minute, 10),
        second: parseInt(map.second, 10),
        dateKey,
        timeKey,
        secondsKey: `${hourStr}:${minuteStr}:${secondStr}`
    };
}

/**
 * Get date key string in Asia/Kolkata (YYYY-MM-DD)
 */
export function getKolkataDateKey(date = new Date()) {
    return getKolkataDateParts(date).dateKey;
}

/**
 * Get 24-hour time key string in Asia/Kolkata (HH:MM)
 */
export function getKolkataTimeKey(date = new Date()) {
    return getKolkataDateParts(date).timeKey;
}

/**
 * Constructs an exact UTC timestamp (epoch ms) for a given dateKey and time string in Asia/Kolkata.
 * Asia/Kolkata standard offset is +05:30.
 *
 * @param {string} dateKey - "YYYY-MM-DD"
 * @param {string} timeStr - Any valid 12h or 24h string (e.g. "4:30 PM" or "16:30")
 * @returns {number|null} Timestamp in milliseconds, or null if invalid
 */
export function getScheduledTimestamp(dateKey, timeStr) {
    const normalized = normalizeTimeString(timeStr);
    if (!normalized) return null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        return null;
    }

    const isoString = `${dateKey}T${normalized}:00+05:30`;
    const parsed = Date.parse(isoString);
    return isNaN(parsed) ? null : parsed;
}

/**
 * Formats canonical 24h time into user-friendly 12h display string
 * e.g. "16:30" -> "4:30 PM", "08:00" -> "8:00 AM", "00:00" -> "12:00 AM", "12:00" -> "12:00 PM"
 */
export function formatTime12Hour(timeStr) {
    const normalized = normalizeTimeString(timeStr);
    if (!normalized) return timeStr || "";
    const [hStr, mStr] = normalized.split(":");
    let h = parseInt(hStr, 10);
    const m = mStr;
    const period = h >= 12 ? "PM" : "AM";
    if (h === 0) h = 12;
    else if (h > 12) h -= 12;
    return `${h}:${m} ${period}`;
}

/**
 * Formats a Date object into user's local 12-hour time string with AM/PM.
 * Strictly uses the browser/device local time.
 * @param {Date} [date=new Date()]
 * @param {boolean} [includeSeconds=true]
 * @returns {string} e.g. "1:03:25 AM"
 */
export function formatCurrentLocalTime(date = new Date(), includeSeconds = true) {
    return date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
        ...(includeSeconds ? { second: "2-digit" } : {}),
        hour12: true
    });
}

