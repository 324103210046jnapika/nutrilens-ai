/**
 * NutriLens AI - Audible Meal Alarm Web Audio Synthesizer
 * 
 * Generates pleasant, native harmonic chime chords using Web Audio API.
 * Requires 0 external audio assets, 0 network requests, and handles browser
 * autoplay restrictions safely with explicit user gesture unlocking.
 */

let audioCtx = null;
let activeAlarmTimer = null;
let testAudioTimer = null;
let testRepeatTimer = null;
let testAudioEndedCallback = null;
let activeOscillators = [];
let isPlayingAlarm = false;

/**
 * Get or initialize the global AudioContext
 */
export const getAudioContext = () => {
    if (typeof window === "undefined") return null;

    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
            audioCtx = new AudioContextClass();
        }
    }
    return audioCtx;
};

/**
 * Checks whether audio has been initialized and unlocked by a user gesture
 */
export const isAudioUnlocked = () => {
    if (!audioCtx) return false;
    return audioCtx.state === "running";
};

/**
 * Unlock AudioContext after a user gesture (button click, modal action)
 */
export const unlockAudio = async () => {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
        try {
            await ctx.resume();
        } catch (e) {
            console.warn("Failed to resume AudioContext:", e);
            return false;
        }
    }
    return ctx.state === "running";
};

/**
 * Synthesizes a single gentle harmonic chime chord (C5 - E5 - G5 - C6)
 * @param {AudioContext} ctx
 * @param {number} [duration=1.4] - Duration of chord decay in seconds
 */
const playChimeChord = (ctx, duration = 1.4) => {
    if (!ctx || ctx.state !== "running") return;

    // Harmonic bell frequencies (C Major chime)
    const notes = [
        { freq: 523.25, gain: 0.18 }, // C5
        { freq: 659.25, gain: 0.14 }, // E5
        { freq: 783.99, gain: 0.12 }, // G5
        { freq: 1046.50, gain: 0.08 } // C6
    ];

    const now = ctx.currentTime;

    notes.forEach((note, index) => {
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();

        // Sine wave with subtle triangle warmth
        osc.type = index % 2 === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(note.freq, now);

        // Gentle envelope: instant attack, exponential natural decay
        const startTime = now + (index * 0.06); // Subtle harp-like arpeggio offset
        gainNode.gain.setValueAtTime(0.0001, startTime);
        gainNode.gain.linearRampToValueAtTime(note.gain, startTime + 0.03);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc.connect(gainNode);
        gainNode.connect(ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + duration + 0.05);

        activeOscillators.push(osc);
        osc.onended = () => {
            activeOscillators = activeOscillators.filter((o) => o !== osc);
        };
    });
};

/**
 * Starts repeating alarm chime until explicitly stopped
 * @returns {Promise<{ success: boolean, blocked?: boolean }>}
 */
export const startAlarmSound = async () => {
    const ctx = getAudioContext();
    if (!ctx) {
        return { success: false, blocked: true, reason: "Web Audio not supported" };
    }

    if (ctx.state === "suspended") {
        try {
            await ctx.resume();
        } catch (e) {
            console.warn("Autoplay policy blocked alarm audio:", e);
            return { success: false, blocked: true, reason: "Autoplay blocked by browser policy" };
        }
    }

    if (ctx.state !== "running") {
        return { success: false, blocked: true, reason: "AudioContext is suspended" };
    }

    stopAlarmSound();
    isPlayingAlarm = true;

    // Play first chime immediately
    playChimeChord(ctx, 1.5);

    // Repeat pleasant chime every 3 seconds
    activeAlarmTimer = setInterval(() => {
        if (!isPlayingAlarm || !audioCtx || audioCtx.state !== "running") {
            stopAlarmSound();
            return;
        }
        playChimeChord(audioCtx, 1.5);
    }, 3000);

    return { success: true, blocked: false };
};

/**
 * Immediately stops any playing alarm audio, test previews, and clears repeat timers
 */
export const stopAlarmSound = () => {
    isPlayingAlarm = false;

    if (activeAlarmTimer) {
        clearInterval(activeAlarmTimer);
        activeAlarmTimer = null;
    }

    if (testAudioTimer) {
        clearTimeout(testAudioTimer);
        testAudioTimer = null;
    }

    if (testRepeatTimer) {
        clearTimeout(testRepeatTimer);
        testRepeatTimer = null;
    }

    // Stop and disconnect any ringing oscillators
    activeOscillators.forEach((osc) => {
        try {
            osc.stop();
            osc.disconnect();
        } catch (e) {
            // Oscillator may have already finished
        }
    });
    activeOscillators = [];

    if (testAudioEndedCallback) {
        const cb = testAudioEndedCallback;
        testAudioEndedCallback = null;
        try {
            cb();
        } catch (e) {
            // Ignore callback errors
        }
    }
};

/**
 * Plays a single short test chime to verify speaker audio and unlock browser autoplay
 * @returns {Promise<boolean>}
 */
export const playTestChime = async () => {
    await unlockAudio();
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== "running") {
        return false;
    }
    playChimeChord(ctx, 1.2);
    return true;
};

/**
 * Executes an isolated sound-preview test with explicit success/failure detection.
 * - Stops any existing playback or timer to prevent overlapping audio on repeated clicks.
 * - Unlocks AudioContext via user gesture.
 * - Plays pleasant harmonic chime chords with optional stop support.
 * - Returns clear success / error feedback.
 * @param {Object} [options]
 * @param {Function} [options.onEnded] - Callback when sound finishes playing or is stopped
 * @returns {Promise<{ success: boolean, message: string, reason?: string }>}
 */
export const testAlarmSoundPreview = async (options = {}) => {
    // Stop any currently sounding alarm or test playback
    stopAlarmSound();

    const ctx = getAudioContext();
    if (!ctx) {
        return {
            success: false,
            message: "Web Audio is not supported in this browser.",
            reason: "unsupported"
        };
    }

    try {
        const unlocked = await unlockAudio();
        if (!unlocked || ctx.state !== "running") {
            return {
                success: false,
                message: "Playback was blocked by browser autoplay policy. Please click anywhere on the page to enable sound.",
                reason: "autoplay_blocked"
            };
        }

        isPlayingAlarm = true;
        if (typeof options.onEnded === "function") {
            testAudioEndedCallback = options.onEnded;
        }

        // Play initial harmonic chime chord immediately
        playChimeChord(ctx, 1.4);

        // Optional second harmonic confirmation chord at 1.8s
        testRepeatTimer = setTimeout(() => {
            if (isPlayingAlarm && audioCtx && audioCtx.state === "running") {
                playChimeChord(audioCtx, 1.4);
            }
        }, 1800);

        // Auto-stop preview after 4 seconds if not explicitly stopped earlier
        testAudioTimer = setTimeout(() => {
            stopAlarmSound();
        }, 4000);

        return {
            success: true,
            message: "Alarm sound is working!"
        };
    } catch (err) {
        isPlayingAlarm = false;
        return {
            success: false,
            message: `Audio playback error: ${err.message || "Failed to play sound"}. Please check your audio settings.`,
            reason: "error"
        };
    }
};

/**
 * Returns whether the alarm is actively sounding
 */
export const isAlarmPlaying = () => isPlayingAlarm;
