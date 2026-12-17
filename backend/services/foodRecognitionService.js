/**
 * NutriLens AI - Unified Food Recognition Service
 * 
 * Abstraction layer coordinating between the configured vision provider
 * (Gemini multimodal vision in production, Mock provider in testing)
 * and the deterministic nutrition database service.
 */

const geminiRecognitionProvider = require("./recognition/geminiRecognitionProvider");
const trainedCvRecognitionProvider = require("./recognition/trainedCvRecognitionProvider");
const mockRecognitionProvider = require("./recognition/mockRecognitionProvider");
const nutritionDatabaseService = require("./nutritionDatabaseService");

/**
 * Recognizes food items from a meal image using the active provider with resilient fallback.
 * 
 * @param {Object} params
 * @param {string} params.storageKey - Image storage key in private storage
 * @param {string} params.mimeType - MIME type of the uploaded image
 * @param {Object} [params.context] - Contextual meal information
 * @returns {Promise<{ engine: string, disclaimer: string, detectedFoods: Array, isFallback?: boolean, fallbackReason?: string, uncertain?: boolean }>}
 */
const recognizeMeal = async ({ storageKey, mimeType, context = {} }) => {
    const configuredProvider = (process.env.RECOGNITION_PROVIDER || "trained_cv").toLowerCase();

    // 1. Direct mock provider request for unit testing
    if (context.useMock || configuredProvider === "mock") {
        return mockRecognitionProvider.recognizeMeal({ storageKey, mimeType, context });
    }

    // 2. Direct trained CV provider request
    if (configuredProvider === "trained_cv" || configuredProvider === "cv" || context.useTrainedCv) {
        console.log("⚡ [VISION ENGINE] Utilizing trained computer vision model (Configured Primary: YOLOv8)");
        const result = await trainedCvRecognitionProvider.recognizeMeal({ storageKey, mimeType, context });
        result.isFallback = false;
        return result;
    }

    // 3. Gemini Vision configured as primary
    try {
        const primaryModel = process.env.GEMINI_PRIMARY_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
        console.log(`📸 [VISION ENGINE] Attempting primary recognition via Gemini Vision (${primaryModel})`);
        const geminiResult = await geminiRecognitionProvider.recognizeMeal({ storageKey, mimeType, context });
        geminiResult.isFallback = false;
        return geminiResult;
    } catch (err) {
        // Redact any secrets from logged error
        const safeErrMsg = String(err.message || "").replace(/key=[^&\s]+/gi, "key=REDACTED");
        const attempted = err.attemptedModels ? err.attemptedModels.join(", ") : "primary model";
        console.warn(`[VISION ENGINE] Gemini vision attempts exhausted on [${attempted}] (${err.code || "FAILED"}: ${safeErrMsg}). Activating trained CV fallback.`);

        // Determine specific fallback reason
        const timeoutSeconds = Math.round((parseInt(process.env.GEMINI_TIMEOUT_MS, 10) || 25000) / 1000);
        let fallbackReason = "Gemini vision service temporarily unavailable";
        if (err.code === "ETIMEDOUT" || safeErrMsg.includes("timed out")) {
            fallbackReason = `Gemini request timed out (${timeoutSeconds}s limit)`;
        } else if (err.code === "SERVICE_UNAVAILABLE" || safeErrMsg.includes("503") || safeErrMsg.includes("high demand")) {
            fallbackReason = "Gemini service at capacity (HTTP 503)";
        } else if (err.code === "DAILY_QUOTA_EXHAUSTED" || err.code === "ALL_MODELS_QUOTA_EXHAUSTED" || safeErrMsg.includes("daily quota") || safeErrMsg.includes("GenerateRequestsPerDayPerModel")) {
            fallbackReason = "Gemini daily quota reached (HTTP 429)";
        } else if (err.code === "RATE_LIMIT_EXCEEDED" || safeErrMsg.includes("429") || safeErrMsg.includes("quota")) {
            fallbackReason = "Gemini API rate limit reached (HTTP 429)";
        }

        try {
            const cvResult = await trainedCvRecognitionProvider.recognizeMeal({ storageKey, mimeType, context });
            cvResult.isFallback = true;
            cvResult.fallbackReason = fallbackReason;
            if (cvResult.detectedCount === 0) {
                cvResult.disclaimer = `AI recognition completed via local computer-vision detector (${fallbackReason}). No distinct items were confidently detected; please review and enter your meal below.`;
                cvResult.uncertain = true;
            } else {
                cvResult.disclaimer = `AI recognition completed via local computer-vision detector (${fallbackReason}). Detections may be partial; please review and adjust your meal below.`;
            }
            return cvResult;
        } catch (cvErr) {
            console.error("[VISION ENGINE] Both Gemini Vision and trained CV fallback failed:", cvErr.message);
            const compoundError = new Error(`All vision recognition providers failed: ${safeErrMsg}`);
            compoundError.statusCode = 502;
            compoundError.code = "ALL_VISION_PROVIDERS_FAILED";
            compoundError.primaryError = safeErrMsg;
            compoundError.fallbackError = cvErr.message;
            throw compoundError;
        }
    }
};

/**
 * Convenience helper providing deterministic nutrition lookup.
 */
const estimateNutrients = (name, grams) => {
    return nutritionDatabaseService.lookupNutrition(name, grams);
};

module.exports = {
    recognizeMeal,
    estimateNutrients
};
