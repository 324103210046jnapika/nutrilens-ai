const fs = require("fs");
const path = require("path");
const { GoogleGenAI, Type } = require("@google/genai");
const storageService = require("../storageService");
const nutritionDatabaseService = require("../nutritionDatabaseService");
const imagePreprocessor = require("./imagePreprocessor");

// Default configuration constants
const DEFAULT_PRIMARY_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_FALLBACK_MODEL = "gemini-3.8-flash";
const DEFAULT_TIMEOUT_MS = 25000; // 25s per attempt allows sufficient VLM reasoning without hanging sessions
const DEFAULT_MAX_RETRIES = 1;     // 1 retry per model tier prevents excessive latency / cost
const DEFAULT_RETRY_BASE_MS = 1000; // 1s base backoff
const DEFAULT_QUOTA_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour default cooldown for daily quota exhaustion

// In-memory model circuit breaker tracking quota exhaustion and recovery windows
const modelCircuitBreaker = new Map();

/**
 * Records that a model has exhausted its daily quota and starts its cooldown timer.
 * 
 * @param {string} modelName
 * @param {number} [cooldownMs] - Cooldown duration in milliseconds
 * @param {string} [reason] - Reason for cooldown
 */
function recordQuotaExhaustion(modelName, cooldownMs, reason = "Daily quota exhausted") {
    if (!modelName) return;
    const duration = typeof cooldownMs === "number" && cooldownMs > 0
        ? cooldownMs
        : (parseInt(process.env.GEMINI_QUOTA_COOLDOWN_MS, 10) || DEFAULT_QUOTA_COOLDOWN_MS);
    const resetAt = Date.now() + duration;
    modelCircuitBreaker.set(modelName, {
        isExhausted: true,
        resetAt,
        duration,
        reason,
        recordedAt: Date.now()
    });
    console.warn(`[GEMINI CIRCUIT BREAKER] Model ${modelName} marked as QUOTA_EXHAUSTED. Cooldown active for ${Math.round(duration / 1000)}s (until ${new Date(resetAt).toISOString()})`);
}

/**
 * Checks whether a model is currently in a quota cooldown window.
 * 
 * @param {string} modelName
 * @returns {boolean} True if the model is in cooldown and should not be called
 */
function isModelInCooldown(modelName) {
    if (!modelName || !modelCircuitBreaker.has(modelName)) {
        return false;
    }
    const record = modelCircuitBreaker.get(modelName);
    if (Date.now() >= record.resetAt) {
        // Cooldown expired: auto-reset to allow recoverable retry
        modelCircuitBreaker.delete(modelName);
        console.log(`[GEMINI CIRCUIT BREAKER] Cooldown expired for model ${modelName}. Re-enabling for requests.`);
        return false;
    }
    return true;
}

/**
 * Gets the current circuit breaker status for a model.
 * 
 * @param {string} modelName
 * @returns {{ isExhausted: boolean, remainingMs: number, resetAt: number|null, reason: string|null }}
 */
function getModelCircuitStatus(modelName) {
    if (!modelName || !modelCircuitBreaker.has(modelName)) {
        return { isExhausted: false, remainingMs: 0, resetAt: null, reason: null };
    }
    const record = modelCircuitBreaker.get(modelName);
    const remainingMs = Math.max(0, record.resetAt - Date.now());
    if (remainingMs === 0) {
        modelCircuitBreaker.delete(modelName);
        return { isExhausted: false, remainingMs: 0, resetAt: null, reason: null };
    }
    return {
        isExhausted: true,
        remainingMs,
        resetAt: record.resetAt,
        reason: record.reason
    };
}

/**
 * Resets the circuit breaker state (useful for testing or manual administrative override).
 */
function resetCircuitBreaker() {
    modelCircuitBreaker.clear();
}

/**
 * Categorizes errors to distinguish transient (retryable) from permanent (fast-fail) errors,
 * with explicit distinction between per-minute rate limits and daily quota exhaustion.
 * 
 * @param {Error|Object} err
 * @returns {{ category: string, isTransient: boolean, isPermanent: boolean, isDailyQuotaExhausted: boolean, isModelUnsupported: boolean, statusCode: number }}
 */
function categorizeError(err) {
    if (!err) {
        return { category: "UNKNOWN", isTransient: false, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: 500 };
    }
    const msg = String(err.message || "");
    const code = String(err.code || err.status || "");
    const status = Number(err.statusCode || err.status || 0);

    // 1. Internal validation failures (fast-fail)
    if (code === "MISSING_GEMINI_API_KEY" || code === "IMAGE_NOT_FOUND" || code === "EMPTY_IMAGE_FILE") {
        return { category: code, isTransient: false, isPermanent: true, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: 400 };
    }

    // 2. Authentication & Authorization (401, 403) - Fast fail immediately
    if (status === 401 || status === 403 || /401|403|unauthenticated|permission_denied|api key not valid/i.test(msg)) {
        return { category: "AUTH_OR_PERMISSION_ERROR", isTransient: false, isPermanent: true, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: status || 401 };
    }

    // 3. Client Invalid Request (400) - Fast fail immediately
    if (status === 400 || /400|invalid_argument|bad request/i.test(msg)) {
        return { category: "INVALID_REQUEST", isTransient: false, isPermanent: true, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: 400 };
    }

    // 4. Model not found or deprecated (404) - Not retryable on same model, but eligible for alternate model fallback
    if (status === 404 || /404|not found|no longer available|is not supported/i.test(msg)) {
        return { category: "MODEL_NOT_FOUND", isTransient: false, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: true, statusCode: 404 };
    }

    // 5. Timeouts (ETIMEDOUT, 504) - Transient
    if (code === "ETIMEDOUT" || err.isTimeout || /timed out|timeout/i.test(msg)) {
        return { category: "TIMEOUT", isTransient: true, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: 504 };
    }

    // 6. Rate limits & Quota (429 / RESOURCE_EXHAUSTED)
    if (status === 429 || /429|resource_exhausted|quota|rate limit/i.test(msg)) {
        // Inspect for daily quota exhaustion (e.g., Free Tier daily limit or GenerateRequestsPerDayPerModel)
        const combinedText = [
            msg,
            JSON.stringify(err?.errorDetails || ""),
            JSON.stringify(err?.details || ""),
            JSON.stringify(err?.error || "")
        ].join(" ").toLowerCase();

        const isDailyQuota = /generaterequestsperday|perday|per[_\s-]?day|daily[_\s-]?quota|daily[_\s-]?limit|quota[_\s-]?exceeded[_\s\S]*day/i.test(combinedText);

        if (isDailyQuota) {
            return {
                category: "DAILY_QUOTA_EXHAUSTED",
                isTransient: false, // NOT retryable on short timeframe: do not retry same model!
                isPermanent: false, // Bounded and recoverable after cooldown window
                isDailyQuotaExhausted: true,
                isModelUnsupported: false,
                statusCode: 429
            };
        }

        // Per-minute / per-second transient rate limit (RPM/TPM)
        return {
            category: "RATE_LIMIT_EXCEEDED",
            isTransient: true,
            isPermanent: false,
            isDailyQuotaExhausted: false,
            isModelUnsupported: false,
            statusCode: 429
        };
    }

    // 7. Service Unavailable & Overloaded (503) - Transient
    if (status === 503 || /503|unavailable|high demand|overloaded/i.test(msg)) {
        return { category: "SERVICE_UNAVAILABLE", isTransient: true, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: 503 };
    }

    // 8. Gateway & Server Errors (500, 502) - Transient
    if (status === 502 || /502|bad gateway/i.test(msg)) {
        return { category: "BAD_GATEWAY", isTransient: true, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: 502 };
    }
    if (code === "ECONNRESET" || code === "ENOTFOUND" || code === "ECONNREFUSED") {
        return { category: "NETWORK_ERROR", isTransient: true, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: 502 };
    }
    if (status >= 500) {
        return { category: "SERVER_ERROR", isTransient: true, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: status };
    }

    return { category: "GENERIC_FAILURE", isTransient: false, isPermanent: false, isDailyQuotaExhausted: false, isModelUnsupported: false, statusCode: status || 500 };
}

/**
 * Checks whether an error is transient and eligible for retry.
 */
function isTransientError(err) {
    return categorizeError(err).isTransient;
}

/**
 * Calculates retry backoff delay with jitter, respecting rate-limit retry hints if present.
 * 
 * @param {Error} err
 * @param {number} attempt - Zero-based attempt count
 * @param {number} baseMs
 * @returns {number} Delay in milliseconds (capped at 5000ms)
 */
function calculateRetryDelay(err, attempt, baseMs) {
    let delay = baseMs * Math.pow(2, attempt);
    const msg = String(err?.message || "");

    const matchSeconds = msg.match(/retry(?: after| in)?\s*(\d+(?:\.\d+)?)\s*s/i);
    const matchMs = msg.match(/retryDelay[:\s]+(\d+)/i);
    const headerRetryAfter = err?.headers?.["retry-after"] ||
        err?.response?.headers?.["retry-after"] ||
        (typeof err?.headers?.get === "function" ? err.headers.get("retry-after") : null);

    if (headerRetryAfter) {
        const secs = parseFloat(headerRetryAfter);
        if (!isNaN(secs) && secs > 0) {
            delay = secs * 1000;
        }
    } else if (matchSeconds) {
        const secs = parseFloat(matchSeconds[1]);
        if (!isNaN(secs) && secs > 0) {
            delay = secs * 1000;
        }
    } else if (matchMs) {
        const ms = parseInt(matchMs[1], 10);
        if (!isNaN(ms) && ms > 0) {
            delay = ms;
        }
    }

    // Add jitter (50ms - 250ms) to prevent thundering herd
    const jitter = Math.floor(Math.random() * 200) + 50;
    return Math.min(delay + jitter, 5000);
}

/**
 * Calls Gemini API generateContent wrapped in a configurable timeout promise.
 */
async function callModelWithTimeout(ai, modelName, contents, config, timeoutMs) {
    let timerId;
    const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
            const timeoutErr = new Error(`Gemini Vision request timed out after ${(timeoutMs / 1000).toFixed(0)} seconds.`);
            timeoutErr.code = "ETIMEDOUT";
            timeoutErr.isTimeout = true;
            timeoutErr.statusCode = 504;
            reject(timeoutErr);
        }, timeoutMs);
    });

    const callPromise = ai.models.generateContent({
        model: modelName,
        contents,
        config
    });

    try {
        const response = await Promise.race([callPromise, timeoutPromise]);
        clearTimeout(timerId);
        return response;
    } catch (err) {
        clearTimeout(timerId);
        throw err;
    }
}

/**
 * Calculate Intersection over Union (IoU) between two bounding boxes
 */
function calculateIoU(b1, b2) {
    if (!b1 || !b2) return 0;
    const yA = Math.max(b1.ymin, b2.ymin);
    const xA = Math.max(b1.xmin, b2.xmin);
    const yB = Math.min(b1.ymax, b2.ymax);
    const xB = Math.min(b1.xmax, b2.xmax);
    const interArea = Math.max(0, yB - yA) * Math.max(0, xB - xA);
    const areaA = (b1.ymax - b1.ymin) * (b1.xmax - b1.xmin);
    const areaB = (b2.ymax - b2.ymin) * (b2.xmax - b2.xmin);
    const unionArea = areaA + areaB - interArea;
    return unionArea > 0 ? interArea / unionArea : 0;
}

/**
 * Calculate Intersection over Minimum (IoM) bounding box area (containment ratio)
 */
function calculateIoM(b1, b2) {
    if (!b1 || !b2) return 0;
    const yA = Math.max(b1.ymin, b2.ymin);
    const xA = Math.max(b1.xmin, b2.xmin);
    const yB = Math.min(b1.ymax, b2.ymax);
    const xB = Math.min(b1.xmax, b2.xmax);
    const interArea = Math.max(0, yB - yA) * Math.max(0, xB - xA);
    const areaA = (b1.ymax - b1.ymin) * (b1.xmax - b1.xmin);
    const areaB = (b2.ymax - b2.ymin) * (b2.xmax - b2.xmin);
    const minArea = Math.min(areaA, areaB);
    return minArea > 0 ? interArea / minArea : 0;
}

/**
 * Validates and clamps bounding box coordinates to [0, 1000]
 */
function validateBox2d(rawBox) {
    if (!rawBox) return null;
    let coords = null;
    if (Array.isArray(rawBox) && rawBox.length === 4) {
        coords = rawBox.map(Number);
    } else if (typeof rawBox === "object" && rawBox.ymin !== undefined && rawBox.xmin !== undefined && rawBox.ymax !== undefined && rawBox.xmax !== undefined) {
        coords = [Number(rawBox.ymin), Number(rawBox.xmin), Number(rawBox.ymax), Number(rawBox.xmax)];
    }
    if (!coords || coords.some((v) => isNaN(v))) {
        return null;
    }

    let [ymin, xmin, ymax, xmax] = coords;
    // Scale 0-1 normalized float coordinates to 0-1000
    const maxVal = Math.max(ymin, xmin, ymax, xmax);
    if (maxVal > 0 && maxVal <= 1.0) {
        ymin = Math.round(ymin * 1000);
        xmin = Math.round(xmin * 1000);
        ymax = Math.round(ymax * 1000);
        xmax = Math.round(xmax * 1000);
    }

    const cyMin = Math.max(0, Math.min(950, Math.round(ymin)));
    const cxMin = Math.max(0, Math.min(950, Math.round(xmin)));
    const cyMax = Math.max(cyMin + 15, Math.min(1000, Math.round(ymax)));
    const cxMax = Math.max(cxMin + 15, Math.min(1000, Math.round(xmax)));

    if (cyMax <= cyMin || cxMax <= cxMin) {
        return null;
    }
    return { ymin: cyMin, xmin: cxMin, ymax: cyMax, xmax: cxMax };
}

/**
 * Gemini-powered Multimodal AI Food Recognition Provider
 * 
 * Features:
 * - Safe image preprocessing: aspect-ratio resizing (max 1024px), JPEG conversion, alpha compositing
 * - Configurable timeout (default 25s) with exponential backoff & jitter retry
 * - Resilient alternate Gemini model fallback
 * - Structured JSON schema enforcement with deterministic nutrition calibration
 * - Preserves original uploaded image in private storage
 * 
 * @param {Object} params
 * @param {string} params.storageKey - Key of meal image in private storage
 * @param {string} params.mimeType - MIME type of original uploaded image
 * @param {Object} [params.context] - Optional meal context (and aiClient for testing)
 * @returns {Promise<Object>} Structured food recognition results
 */
const recognizeMeal = async ({ storageKey, mimeType, context = {} }) => {
    const overallStartTime = Date.now();
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey || apiKey === "your_gemini_api_key_here") {
        const error = new Error("GEMINI_API_KEY is not configured on the server.");
        error.code = "MISSING_GEMINI_API_KEY";
        error.statusCode = 400;
        throw error;
    }

    // 1. Resolve safe local file path to private meal image
    const imagePath = storageService.getMealImagePath(storageKey);
    if (!imagePath || !fs.existsSync(imagePath)) {
        const error = new Error("Meal image file not found in private storage.");
        error.code = "IMAGE_NOT_FOUND";
        error.statusCode = 404;
        throw error;
    }

    // 2. Read original image buffer from disk (preserving original file on disk)
    const originalBuffer = await fs.promises.readFile(imagePath);
    if (!originalBuffer || originalBuffer.length === 0) {
        const error = new Error("Meal image file is empty.");
        error.code = "EMPTY_IMAGE_FILE";
        error.statusCode = 400;
        throw error;
    }

    // 3. Preprocess and optimize image for Gemini Vision
    console.log(`📸 [IMAGE OPTIMIZATION] Starting preprocessing for ${path.basename(imagePath)} (${(originalBuffer.length / 1024).toFixed(1)} KB)...`);
    const preprocessed = await imagePreprocessor.optimizeImageForVision(originalBuffer, mimeType);

    const base64Image = preprocessed.buffer.toString("base64");
    const visionMimeType = preprocessed.mimeType || "image/jpeg";

    console.log("📸 [IMAGE OPTIMIZATION COMPLETE]:", {
        file: path.basename(imagePath),
        originalBytes: preprocessed.originalSize,
        optimizedBytes: preprocessed.optimizedSize,
        reductionPercent: preprocessed.compressionRatio ? `${((1 - preprocessed.compressionRatio) * 100).toFixed(1)}%` : "0%",
        dimensions: preprocessed.width ? `${preprocessed.width}x${preprocessed.height}` : "unknown",
        durationMs: preprocessed.durationMs
    });

    // 4. Configuration: Models, Timeouts, and Retries
    const primaryModel = process.env.GEMINI_PRIMARY_MODEL || process.env.GEMINI_MODEL || DEFAULT_PRIMARY_MODEL;
    const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;
    const timeoutMs = parseInt(process.env.GEMINI_TIMEOUT_MS, 10) || DEFAULT_TIMEOUT_MS;
    const maxRetries = parseInt(process.env.GEMINI_MAX_RETRIES, 10) || DEFAULT_MAX_RETRIES;
    const retryBaseMs = parseInt(process.env.GEMINI_RETRY_BASE_MS, 10) || DEFAULT_RETRY_BASE_MS;

    const allConfiguredModels = [primaryModel];
    if (fallbackModel && fallbackModel !== primaryModel) {
        allConfiguredModels.push(fallbackModel);
    }

    // Filter out models currently in circuit-breaker cooldown
    const modelsToAttempt = [];
    for (const m of allConfiguredModels) {
        if (isModelInCooldown(m)) {
            const status = getModelCircuitStatus(m);
            console.warn(`[GEMINI CIRCUIT BREAKER] Skipping model ${m}: daily quota exhausted (cooldown active for ${Math.round(status.remainingMs / 1000)}s)`);
        } else {
            modelsToAttempt.push(m);
        }
    }

    if (modelsToAttempt.length === 0) {
        console.warn(`[GEMINI CIRCUIT BREAKER] All configured Gemini models (${allConfiguredModels.join(", ")}) are in quota exhaustion cooldown. Fast-failing immediately to YOLO fallback.`);
        const circuitErr = new Error(`All configured Gemini models are in daily quota exhaustion cooldown: [${allConfiguredModels.join(", ")}]`);
        circuitErr.code = "ALL_MODELS_QUOTA_EXHAUSTED";
        circuitErr.statusCode = 429;
        circuitErr.attemptedModels = [];
        circuitErr.alternateModelAttempted = false;
        throw circuitErr;
    }

    // 5. Initialize GoogleGenAI client (or reuse injected test client)
    const ai = context.aiClient || new GoogleGenAI({ apiKey });

    // 6. Construct prompt
    let promptContext = "";
    if (context.mealType) {
        promptContext += ` The meal being logged is scheduled as ${context.mealType}.`;
    }
    if (context.plannedFoods && Array.isArray(context.plannedFoods) && context.plannedFoods.length > 0) {
        promptContext += ` The user had planned: ${context.plannedFoods.map((f) => f.name).join(", ")}. Verify what is actually present in the photo.`;
    }

    const promptText = `You are the expert food recognition and object detection vision engine for NutriLens AI.${promptContext}
Analyze the plate or dish in the provided photograph.
Identify ONLY food items that are directly, distinctly visible in the photograph and detect their 2D visual bounding boxes.

For each food item:
1. "name": Concise, accurate culinary name of the actual food item observed (e.g., grain, protein, vegetable, fruit, sauce, or specific dish).
2. "visualEvidence": Brief description of the observed visual characteristics (color, shape, texture) inside this bounding box that justifies the identification.
3. "estimatedPortion": Human-readable portion description (e.g., "1 cup", "1 piece", "1 bowl", "100g").
4. "estimatedGrams": Approximate weight in grams (between 5 and 2000).
5. "confidence": Confidence score between 0.0 and 1.0 based strictly on visual clarity.
6. "box_2d": [ymin, xmin, ymax, xmax] normalized to 0-1000 enclosing ONLY this specific food item.

CRITICAL RULES:
- Ground all identifications in visible evidence. DO NOT infer or assume regional cuisines or ingredients that are not plainly visible.
- Never output names of dishes simply because they are common combinations or standard cultural meals.
- If an item is ambiguous, partially occluded, or unclear, assign an honest lower confidence score (< 0.50).
- If no distinct food items can be verified from the image, return an empty "items" array: [].
- Each bounding box must strictly enclose only the item named, with ymax > ymin + 15 and xmax > xmin + 15.`;

    const requestContents = [
        {
            role: "user",
            parts: [
                {
                    inlineData: {
                        mimeType: visionMimeType,
                        data: base64Image
                    }
                },
                {
                    text: promptText
                }
            ]
        }
    ];

    const requestConfig = {
        responseMimeType: "application/json",
        responseSchema: {
            type: Type.OBJECT,
            properties: {
                items: {
                    type: Type.ARRAY,
                    description: "List of detected food items with 2D bounding boxes on the plate",
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            name: {
                                type: Type.STRING,
                                description: "Name of the recognized food item observed in the photo"
                            },
                            visualEvidence: {
                                type: Type.STRING,
                                description: "Direct visual evidence observed (color, texture, shape)"
                            },
                            estimatedPortion: {
                                type: Type.STRING,
                                description: "Estimated portion description (e.g., 1 cup, 1 piece)"
                            },
                            estimatedGrams: {
                                type: Type.NUMBER,
                                description: "Estimated weight in grams"
                            },
                            confidence: {
                                type: Type.NUMBER,
                                description: "Visual recognition confidence between 0.0 and 1.0"
                            },
                            box_2d: {
                                type: Type.ARRAY,
                                description: "Bounding box coordinates as [ymin, xmin, ymax, xmax] normalized to 0-1000",
                                items: {
                                    type: Type.NUMBER
                                }
                            }
                        },
                        required: ["name"]
                    }
                },
                generalNotes: {
                    type: Type.STRING,
                    description: "Brief visual observations about the meal"
                }
            },
            required: ["items"]
        }
    };

    // 7. Multi-tier Model Execution with Bounded Retry and Fallback
    let response = null;
    let successfulModel = null;
    let lastError = null;
    let alternateModelAttempted = false;
    const attemptedModels = [];

    for (let modelIdx = 0; modelIdx < modelsToAttempt.length; modelIdx++) {
        const currentModel = modelsToAttempt[modelIdx];
        attemptedModels.push(currentModel);

        if (modelIdx > 0 || (currentModel !== allConfiguredModels[0])) {
            alternateModelAttempted = true;
            console.log(`🔄 [GEMINI VISION CASCADE] Attempting alternate eligible model: ${currentModel} (after ${allConfiguredModels[0]} failure/cooldown)`);
        } else {
            console.log(`📸 [GEMINI VISION REQUEST] Attempting model: ${currentModel} (Timeout: ${timeoutMs / 1000}s, Max Retries: ${maxRetries})`);
        }

        let modelSuccess = false;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            const attemptStartTime = Date.now();
            try {
                if (attempt > 0) {
                    const delayMs = calculateRetryDelay(lastError, attempt - 1, retryBaseMs);
                    console.log(`[GEMINI VISION RETRY] Model ${currentModel} - Attempt ${attempt + 1}/${maxRetries + 1} after ${delayMs}ms backoff (${lastError?.message})`);
                    await new Promise((resolve) => setTimeout(resolve, delayMs));
                }

                response = await callModelWithTimeout(ai, currentModel, requestContents, requestConfig, timeoutMs);
                successfulModel = currentModel;
                modelSuccess = true;
                const attemptElapsed = Date.now() - attemptStartTime;
                console.log(`✓ [GEMINI VISION SUCCESS] Model ${currentModel} completed recognition in ${attemptElapsed}ms (Attempt ${attempt + 1})`);
                break;
            } catch (callErr) {
                const attemptElapsed = Date.now() - attemptStartTime;
                const errorInfo = categorizeError(callErr);
                lastError = callErr;

                console.warn(`[GEMINI VISION ATTEMPT FAILED] Model: ${currentModel} | Attempt: ${attempt + 1}/${maxRetries + 1} | Category: ${errorInfo.category} | Elapsed: ${attemptElapsed}ms | Error: ${callErr.message}`);

                // Fast-fail on permanent errors (auth, bad request) - no retries, no model fallback
                if (errorInfo.isPermanent) {
                    console.error(`[GEMINI VISION PERMANENT ERROR] Non-retryable error (${errorInfo.category}). Halting cascade.`);
                    const sanitizedMsg = String(callErr.message || "").replace(/key=[^&\s]+/gi, "key=REDACTED");
                    const permErr = new Error(sanitizedMsg || "Gemini Vision request permanently failed.");
                    permErr.code = callErr.code || errorInfo.category;
                    permErr.statusCode = errorInfo.statusCode || 400;
                    throw permErr;
                }

                // If daily quota is exhausted, immediately trip circuit breaker for this model and do NOT retry it!
                if (errorInfo.category === "DAILY_QUOTA_EXHAUSTED" || errorInfo.isDailyQuotaExhausted) {
                    console.warn(`[GEMINI VISION DAILY QUOTA EXHAUSTED] Model ${currentModel} exhausted daily quota. Recording cooldown and skipping retries.`);
                    recordQuotaExhaustion(currentModel, undefined, callErr.message);
                    break; // Advance immediately to next eligible model in modelsToAttempt without retrying currentModel
                }

                // If model is 404 / unsupported, stop retrying this model and advance to alternate model immediately
                if (errorInfo.isModelUnsupported) {
                    console.warn(`[GEMINI VISION MODEL UNSUPPORTED] Model ${currentModel} is not available. Skipping remaining retries for this model.`);
                    break;
                }

                // If error is transient and retries remain, loop will retry (e.g. 503 SERVICE_UNAVAILABLE or per-minute 429 RATE_LIMIT_EXCEEDED)
                if (errorInfo.isTransient && attempt < maxRetries) {
                    continue;
                }

                // Retries exhausted for this model
                break;
            }
        }

        if (modelSuccess) {
            break;
        }
    }

    // 8. If all models and retries failed, throw structured error for YOLO fallback
    if (!response || !successfulModel) {
        const errorInfo = categorizeError(lastError);
        const sanitizedMsg = String(lastError?.message || "All Gemini vision attempts failed.").replace(/key=[^&\s]+/gi, "key=REDACTED");
        
        let safeErr;
        if (errorInfo.category === "TIMEOUT") {
            safeErr = new Error(`Gemini Vision request timed out (${(timeoutMs / 1000).toFixed(0)}s limit).`);
            safeErr.code = "ETIMEDOUT";
            safeErr.statusCode = 504;
        } else if (errorInfo.category === "SERVICE_UNAVAILABLE") {
            safeErr = new Error("Gemini Vision service temporarily unavailable (503 / high demand).");
            safeErr.code = "SERVICE_UNAVAILABLE";
            safeErr.statusCode = 503;
        } else if (errorInfo.category === "DAILY_QUOTA_EXHAUSTED") {
            safeErr = new Error("Gemini Vision API daily quota reached.");
            safeErr.code = "DAILY_QUOTA_EXHAUSTED";
            safeErr.statusCode = 429;
        } else if (errorInfo.category === "RATE_LIMIT_EXCEEDED") {
            safeErr = new Error("Gemini Vision API rate limit reached (HTTP 429).");
            safeErr.code = "RATE_LIMIT_EXCEEDED";
            safeErr.statusCode = 429;
        } else {
            safeErr = new Error(sanitizedMsg);
            safeErr.code = lastError?.code || "VISION_REQUEST_FAILED";
            safeErr.statusCode = errorInfo.statusCode || 502;
        }
        safeErr.attemptedModels = attemptedModels;
        safeErr.alternateModelAttempted = alternateModelAttempted;
        throw safeErr;
    }

    // 9. Parse and validate response JSON
    const rawResponseText = (response && (typeof response.text === "function" ? response.text() : response.text)) || "";
    if (!rawResponseText.trim()) {
        throw new Error("Empty response received from Gemini Vision model.");
    }

    let cleanedText = rawResponseText.trim();
    if (cleanedText.startsWith("```")) {
        cleanedText = cleanedText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    }
    const firstBrace = cleanedText.indexOf("{");
    const lastBrace = cleanedText.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleanedText = cleanedText.substring(firstBrace, lastBrace + 1);
    }

    let parsed;
    try {
        parsed = JSON.parse(cleanedText);
    } catch (parseErr) {
        throw new Error(`Failed to parse Gemini response as JSON: ${parseErr.message}`);
    }

    const rawItems = (parsed && (Array.isArray(parsed.items) ? parsed.items : Array.isArray(parsed.foods) ? parsed.foods : null)) || [];
    if (!parsed || (!Array.isArray(parsed.items) && !Array.isArray(parsed.foods))) {
        throw new Error("Invalid structure returned by Gemini Vision model: missing items array.");
    }

    console.log(`🤖 [GEMINI RAW MODEL ITEMS (${successfulModel})]:`, rawItems.map((f) => f.name));

    // 10. Sanitize, deduplicate, and calculate deterministic nutrition
    const sanitizedFoods = [];
    for (const food of rawItems) {
        const cleanName = String(food.name || "").trim();
        if (!cleanName || cleanName.length < 2 || cleanName.length > 70) continue;
        const lowerName = cleanName.toLowerCase();
        if (["food", "dish", "plate", "meal", "unknown", "item"].includes(lowerName)) continue;

        const cleanPortion = String(food.estimatedPortion || "1 serving").trim();
        const rawGrams = Math.max(5, Math.min(2000, Number(food.estimatedGrams) || 100));
        const rawConfidence = Number(food.confidence);
        const clampedConfidence = isNaN(rawConfidence)
            ? 0.75
            : Math.min(1.0, Math.max(0.0, +rawConfidence.toFixed(2)));

        const box2d = validateBox2d(food.box_2d || food.box2d);

        // Deduplication
        const duplicateIdx = sanitizedFoods.findIndex(existing => {
            const sameName = existing.name.toLowerCase() === lowerName || 
                existing.name.toLowerCase().includes(lowerName) || 
                lowerName.includes(existing.name.toLowerCase());
            if (!sameName) return false;

            if (!existing.box2d && !box2d) return true;
            const iou = calculateIoU(existing.box2d, box2d);
            const iom = calculateIoM(existing.box2d, box2d);
            return iou > 0.45 || iom > 0.65;
        });

        if (duplicateIdx !== -1) {
            if (clampedConfidence > sanitizedFoods[duplicateIdx].confidence) {
                sanitizedFoods[duplicateIdx] = {
                    ...sanitizedFoods[duplicateIdx],
                    confidence: clampedConfidence,
                    box2d,
                    estimatedGrams: rawGrams,
                    visualEvidence: String(food.visualEvidence || "").trim()
                };
            }
            continue;
        }

        // Deterministic nutrition lookup
        const nutrition = nutritionDatabaseService.lookupNutrition(cleanName, rawGrams);
        const effectiveConfidence = !nutrition.isCalibrated ? Math.min(clampedConfidence, 0.45) : clampedConfidence;

        sanitizedFoods.push({
            name: cleanName,
            visualEvidence: String(food.visualEvidence || "").trim(),
            estimatedPortion: cleanPortion,
            estimatedGrams: rawGrams,
            confidence: effectiveConfidence,
            isCalibrated: nutrition.isCalibrated,
            isGenericEstimate: !nutrition.isCalibrated,
            box2d,
            isManual: false,
            source: "ai_detected",
            estimatedCalories: nutrition.estimatedCalories,
            estimatedProteinGrams: nutrition.estimatedProteinGrams,
            estimatedCarbsGrams: nutrition.estimatedCarbsGrams,
            estimatedFatsGrams: nutrition.estimatedFatsGrams,
            estimatedFiberGrams: nutrition.estimatedFiberGrams,
            estimatedIronMg: nutrition.estimatedIronMg,
            estimatedCalciumMg: nutrition.estimatedCalciumMg
        });
    }

    const totalVisionDurationMs = Date.now() - overallStartTime;
    console.log(`🥗 [GEMINI PARSED FOODS (${successfulModel})]: ${sanitizedFoods.length} items in ${totalVisionDurationMs}ms`);

    const isUncertain = sanitizedFoods.length === 0 || sanitizedFoods.some(f => f.confidence < 0.50 || !f.isCalibrated);

    return {
        engine: successfulModel,
        modelUsed: successfulModel,
        disclaimer: "AI recognition and portion calculations are estimates intended for personal nutrition tracking and not medical diagnosis.",
        generalNotes: parsed.generalNotes || "",
        uncertain: isUncertain,
        detectedFoods: sanitizedFoods,
        diagnostics: {
            preprocessing: {
                originalSize: preprocessed.originalSize,
                optimizedSize: preprocessed.optimizedSize,
                compressionRatio: preprocessed.compressionRatio,
                durationMs: preprocessed.durationMs,
                optimized: preprocessed.optimized
            },
            primaryModel,
            alternateModelAttempted,
            successfulModel,
            durationMs: totalVisionDurationMs
        }
    };
};

module.exports = {
    recognizeMeal,
    categorizeError,
    isTransientError,
    calculateRetryDelay,
    callModelWithTimeout,
    validateBox2d,
    calculateIoU,
    calculateIoM,
    recordQuotaExhaustion,
    isModelInCooldown,
    getModelCircuitStatus,
    resetCircuitBreaker,
    DEFAULT_PRIMARY_MODEL,
    DEFAULT_FALLBACK_MODEL,
    DEFAULT_TIMEOUT_MS,
    DEFAULT_MAX_RETRIES,
    DEFAULT_RETRY_BASE_MS,
    DEFAULT_QUOTA_COOLDOWN_MS
};
