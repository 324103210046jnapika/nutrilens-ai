const mongoose = require("mongoose");
const MealLog = require("../models/MealLog");
const MealPlan = require("../models/MealPlan");
const MealCompletion = require("../models/MealCompletion");
const storageService = require("../services/storageService");
const foodRecognitionService = require("../services/foodRecognitionService");
const mealAnalysisService = require("../services/mealAnalysisService");
const mealComparisonService = require("../services/mealComparisonService");
const { getStableMealKey, toLocalDateString } = require("../utils/mealIdentifierUtils");

const executeWithUpsertRetry = async (fn, maxRetries = 3) => {
    let attempt = 0;
    while (true) {
        try {
            return await fn();
        } catch (err) {
            const isDuplicateKey = err.code === 11000 || (err.message && err.message.includes("E11000"));
            if (isDuplicateKey && attempt < maxRetries) {
                attempt++;
                await new Promise((resolve) => setTimeout(resolve, 20 * attempt));
                continue;
            }
            throw err;
        }
    }
};

/**
 * Synchronizes photo meal completion into MongoDB.
 * Ensures:
 * 1. Only called when mealLog is confirmed with confirmedFoods.
 * 2. Only marks completion if a matching planned meal is found.
 * 3. Does not complete unrelated meals if unmapped.
 * 4. Idempotent upsert prevents duplicate completion records.
 */
async function syncPhotoMealCompletion(mealLog) {
    try {
        if (!mealLog || !mealLog.user || mealLog.recognitionStatus !== "confirmed") {
            return null;
        }
        if (!Array.isArray(mealLog.confirmedFoods) || mealLog.confirmedFoods.length === 0) {
            return null;
        }

        let plan = null;
        if (mealLog.mealPlan) {
            plan = await MealPlan.findOne({ _id: mealLog.mealPlan, user: mealLog.user });
        }
        if (!plan) {
            plan = await MealPlan.findOne({ user: mealLog.user, status: "active" });
        }
        if (!plan || !Array.isArray(plan.meals)) {
            return null;
        }

        let plannedMeal = null;
        const targetDay = Number(mealLog.dayNumber) || 1;

        if (mealLog.mealPlanMealId) {
            plannedMeal = plan.meals.find((m) => {
                const sKey = getStableMealKey(m.dayNumber, m.mealType, m.title);
                const matchesIdOrTitle =
                    sKey === mealLog.mealPlanMealId ||
                    String(m._id) === String(mealLog.mealPlanMealId) ||
                    m.title?.toLowerCase() === String(mealLog.mealPlanMealId).toLowerCase();
                const matchesDay = mealLog.dayNumber ? Number(m.dayNumber) === targetDay : true;
                return matchesIdOrTitle && matchesDay;
            });
            if (!plannedMeal) {
                plannedMeal = plan.meals.find((m) => {
                    const sKey = getStableMealKey(m.dayNumber, m.mealType, m.title);
                    return (
                        sKey === mealLog.mealPlanMealId ||
                        String(m._id) === String(mealLog.mealPlanMealId) ||
                        m.title?.toLowerCase() === String(mealLog.mealPlanMealId).toLowerCase()
                    );
                });
            }
        }

        // Match by scheduled slot (day + mealType + scheduledTime) for multiple meals of same type
        if (!plannedMeal && mealLog.mealType && mealLog.scheduledTime) {
            plannedMeal = plan.meals.find(
                (m) => Number(m.dayNumber) === targetDay &&
                       m.mealType?.toLowerCase() === mealLog.mealType?.toLowerCase() &&
                       m.scheduledTime === mealLog.scheduledTime
            );
        }

        if (!plannedMeal && mealLog.mealType) {
            plannedMeal = plan.meals.find(
                (m) => Number(m.dayNumber) === targetDay &&
                       m.mealType?.toLowerCase() === mealLog.mealType?.toLowerCase()
            );
        }

        if (!plannedMeal) {
            // Unmapped meal: do not complete an unrelated meal
            return null;
        }

        const mealIdentifier = getStableMealKey(plannedMeal.dayNumber, plannedMeal.mealType, plannedMeal.title);
        const scheduledDateStr = toLocalDateString(mealLog.mealDate || new Date());

        const completion = await executeWithUpsertRetry(() =>
            MealCompletion.findOneAndUpdate(
                {
                    user: mealLog.user,
                    mealPlan: plan._id,
                    scheduledDate: scheduledDateStr,
                    dayNumber: Number(plannedMeal.dayNumber),
                    mealIdentifier
                },
                {
                    $set: {
                        mealType: plannedMeal.mealType.toLowerCase(),
                        mealTitle: plannedMeal.title,
                        isCompleted: true,
                        completedAt: new Date(),
                        source: "photo",
                        mealLog: mealLog._id,
                        caloriesConsumed: mealLog.totalEstimatedCalories || plannedMeal.estimatedCalories || 0
                    }
                },
                { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
            )
        );

        return completion;
    } catch (err) {
        console.warn("Failed to synchronize photo meal completion:", err.message);
        return null;
    }
}

// In-flight recognition request deduplication to prevent duplicate concurrent provider requests
const activeAnalyses = new Map();

// Consumption multipliers for calibrated actual nutrition calculation
const CONSUMPTION_MULTIPLIERS = {
    full: 1.0,
    most: 0.75,
    half: 0.5,
    small: 0.25,
    custom: 1.0
};

/**
 * Calculates total macros for confirmed food items based on consumption amount.
 */
function calculateTotals(confirmedFoods = [], consumptionAmount = "full", customPercentage = 100) {
    let multiplier = CONSUMPTION_MULTIPLIERS[consumptionAmount] || 1.0;
    if (consumptionAmount === "custom") {
        const pct = Number(customPercentage);
        multiplier = !isNaN(pct) && pct > 0 ? Math.min(2.0, Math.max(0.01, pct / 100)) : 1.0;
    }

    const rawTotals = confirmedFoods.reduce(
        (acc, item) => {
            const grams = Number(item.estimatedGrams) || 100;
            const nutrients = foodRecognitionService.estimateNutrients(item.name || "", grams);

            acc.calories += item.estimatedCalories !== undefined ? Number(item.estimatedCalories) : nutrients.estimatedCalories;
            acc.protein += item.estimatedProteinGrams !== undefined ? Number(item.estimatedProteinGrams) : nutrients.estimatedProteinGrams;
            acc.carbs += item.estimatedCarbsGrams !== undefined ? Number(item.estimatedCarbsGrams) : nutrients.estimatedCarbsGrams;
            acc.fats += item.estimatedFatsGrams !== undefined ? Number(item.estimatedFatsGrams) : nutrients.estimatedFatsGrams;

            return acc;
        },
        { calories: 0, protein: 0, carbs: 0, fats: 0 }
    );

    return {
        totalEstimatedCalories: Math.round(rawTotals.calories * multiplier),
        totalEstimatedProteinGrams: +(rawTotals.protein * multiplier).toFixed(1),
        totalEstimatedCarbsGrams: +(rawTotals.carbs * multiplier).toFixed(1),
        totalEstimatedFatsGrams: +(rawTotals.fats * multiplier).toFixed(1)
    };
}

/**
 * 1. Create a new MealLog entry.
 * POST /api/meal-logs
 */
const createMealLog = async (req, res, next) => {
    try {
        const { mealType, mealDate, scheduledTime, mealPlanId, mealPlanMealId, userNotes } = req.body;

        if (!mealType || !["breakfast", "lunch", "snack", "dinner"].includes(mealType.toLowerCase())) {
            return res.status(400).json({
                message: "Valid mealType is required ('breakfast', 'lunch', 'snack', 'dinner')."
            });
        }

        let verifiedPlanId = null;
        if (mealPlanId) {
            if (!mongoose.Types.ObjectId.isValid(mealPlanId)) {
                return res.status(400).json({ message: "Invalid mealPlan ID format." });
            }
            // Strict authorization check: Plan must belong to the authenticated user
            const plan = await MealPlan.findOne({ _id: mealPlanId, user: req.userId });
            if (!plan) {
                return res.status(404).json({ message: "Referenced meal plan not found or not owned by user." });
            }
            verifiedPlanId = plan._id;
        }

        const newMealLog = new MealLog({
            user: req.userId,
            mealType: mealType.toLowerCase(),
            mealDate: mealDate ? new Date(mealDate) : new Date(),
            scheduledTime: scheduledTime || "",
            mealPlan: verifiedPlanId,
            mealPlanMealId: mealPlanMealId || null,
            dayNumber: Number(req.body.dayNumber) || 1,
            userNotes: userNotes ? String(userNotes).trim() : "",
            recognitionStatus: req.body.recognitionStatus || "uploaded"
        });

        if (req.body.confirmedFoods && Array.isArray(req.body.confirmedFoods)) {
            newMealLog.confirmedFoods = req.body.confirmedFoods.map((item) => {
                const grams = Math.max(1, Number(item.estimatedGrams) || 100);
                const nutrients = foodRecognitionService.estimateNutrients(item.name || "Food Item", grams);
                return {
                    name: String(item.name || "Food Item").trim(),
                    portion: String(item.portion || "1").trim(),
                    unit: item.unit || "serving",
                    estimatedGrams: grams,
                    confidence: item.confidence !== undefined ? item.confidence : 0.85,
                    box2d: item.box2d || null,
                    estimatedCalories: item.estimatedCalories !== undefined ? Number(item.estimatedCalories) : nutrients.estimatedCalories,
                    estimatedProteinGrams: item.estimatedProteinGrams !== undefined ? Number(item.estimatedProteinGrams) : nutrients.estimatedProteinGrams,
                    estimatedCarbsGrams: item.estimatedCarbsGrams !== undefined ? Number(item.estimatedCarbsGrams) : nutrients.estimatedCarbsGrams,
                    estimatedFatsGrams: item.estimatedFatsGrams !== undefined ? Number(item.estimatedFatsGrams) : nutrients.estimatedFatsGrams
                };
            });
            newMealLog.recognitionStatus = req.body.recognitionStatus || "confirmed";
            newMealLog.consumptionAmount = req.body.consumptionAmount || "full";
            newMealLog.customConsumptionPercentage = req.body.customConsumptionPercentage || 100;

            const totals = calculateTotals(newMealLog.confirmedFoods, newMealLog.consumptionAmount, newMealLog.customConsumptionPercentage);
            newMealLog.totalEstimatedCalories = req.body.totalEstimatedCalories !== undefined ? Number(req.body.totalEstimatedCalories) : totals.totalEstimatedCalories;
            newMealLog.totalEstimatedProteinGrams = req.body.totalEstimatedProteinGrams !== undefined ? Number(req.body.totalEstimatedProteinGrams) : totals.totalEstimatedProteinGrams;
            newMealLog.totalEstimatedCarbsGrams = req.body.totalEstimatedCarbsGrams !== undefined ? Number(req.body.totalEstimatedCarbsGrams) : totals.totalEstimatedCarbsGrams;
            newMealLog.totalEstimatedFatsGrams = req.body.totalEstimatedFatsGrams !== undefined ? Number(req.body.totalEstimatedFatsGrams) : totals.totalEstimatedFatsGrams;
        }

        await newMealLog.save();

        if (newMealLog.recognitionStatus === "confirmed") {
            await syncPhotoMealCompletion(newMealLog);
        }

        return res.status(201).json({
            message: "Meal log created successfully.",
            mealLog: newMealLog
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 2. Upload photo for a MealLog entry.
 * POST /api/meal-logs/:id/photo
 */
const uploadMealPhoto = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid meal log ID format." });
        }

        if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
            return res.status(400).json({ message: "Please provide a valid, non-empty image file to upload." });
        }

        const crypto = require("crypto");
        const uploadReqId = crypto.randomBytes(4).toString("hex");
        console.log(`[UPLOAD DIAGNOSTIC] ReqID: ${uploadReqId} | MealLog: ${id} | Bytes: ${req.file.size || req.file.buffer.length} | MIME: ${req.file.mimetype}`);

        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog) {
            return res.status(404).json({ message: "Meal log not found or not owned by authenticated user." });
        }

        // Delete old photo file if one exists
        if (mealLog.photo?.storageKey) {
            await storageService.deleteMealImage(mealLog.photo.storageKey);
        }

        // Save new photo using isolated storage service
        const savedPhoto = await storageService.saveMealImage(
            req.file.buffer,
            req.file.originalname,
            req.file.mimetype
        );

        mealLog.photo = savedPhoto;
        mealLog.recognitionStatus = "uploaded";
        await mealLog.save();

        return res.status(200).json({
            message: "Meal photo uploaded successfully.",
            mealLog
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 3. Run AI Food Recognition analysis on an uploaded meal with resilient failure handling & deduplication.
 * POST /api/meal-logs/:id/analyze
 */
const analyzeMeal = async (req, res, next) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: "Invalid meal log ID format." });
    }

    const logIdKey = String(id);
    const crypto = require("crypto");
    const reqId = crypto.randomBytes(4).toString("hex");
    const startTime = Date.now();

    // Request deduplication: if an analysis for this meal log is already actively running, await that same execution
    if (activeAnalyses.has(logIdKey)) {
        console.log(`[ANALYSIS DEDUPLICATION] Reusing in-flight analysis promise for meal log ${logIdKey}`);
        try {
            const inFlightRes = await activeAnalyses.get(logIdKey);
            return res.status(200).json(inFlightRes);
        } catch (inFlightErr) {
            return next(inFlightErr);
        }
    }

    // Wrap execution in deduplication promise
    const analysisPromise = (async () => {
        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog) {
            const notFoundErr = new Error("Meal log not found or not owned by authenticated user.");
            notFoundErr.statusCode = 404;
            throw notFoundErr;
        }

        if (!mealLog.photo?.storageKey) {
            const noPhotoErr = new Error("No photo attached to this meal log. Please upload a photo first.");
            noPhotoErr.statusCode = 400;
            throw noPhotoErr;
        }

        const isExplicitRetry = req.body?.retry === true || req.body?.forceRetry === true;

        // If already analyzed for this exact photo and contains detected items, return existing analysis unless explicit retry
        if (!isExplicitRetry && mealLog.recognitionStatus === "analyzed" && mealLog.detectedFoods && mealLog.detectedFoods.length > 0) {
            console.log(`[ANALYSIS] Reusing existing valid analysis for meal log ${logIdKey} (photo: ${mealLog.photo.storageKey})`);
            const planComparison = await mealComparisonService.compareMealWithPlan({
                userId: req.userId,
                dayNumber: mealLog.dayNumber,
                mealType: mealLog.mealType,
                mealPlanMealId: mealLog.mealPlanMealId,
                mealDate: mealLog.mealDate,
                detectedFoods: mealLog.detectedFoods,
                confirmedFoods: mealLog.confirmedFoods
            });
            return {
                message: "Meal analysis retrieved.",
                success: true,
                recognitionOutcome: "success",
                engine: "cached",
                isFallback: false,
                uncertain: mealLog.detectedFoods.every((f) => f.confidence < 0.35),
                detectedCount: mealLog.detectedFoods.length,
                disclaimer: "AI recognition and portion calculations are estimates intended for personal nutrition tracking.",
                planComparison,
                mealLog
            };
        }

        mealLog.recognitionStatus = "analyzing";
        await mealLog.save();

        // Gather contextual metadata from referenced plan if available
        let plannedFoods = [];
        if (mealLog.mealPlan) {
            const plan = await MealPlan.findOne({ _id: mealLog.mealPlan, user: req.userId });
            if (plan && mealLog.mealPlanMealId) {
                const plannedMeal = plan.meals.find((m) => String(m._id) === String(mealLog.mealPlanMealId) || m.title === mealLog.mealPlanMealId);
                if (plannedMeal) {
                    plannedFoods = plannedMeal.foodItems || [];
                }
            }
        }

        // Run recognition service
        let recognitionResult;
        try {
            recognitionResult = await foodRecognitionService.recognizeMeal({
                storageKey: mealLog.photo.storageKey,
                mimeType: mealLog.photo.mimeType,
                context: {
                    mealType: mealLog.mealType,
                    plannedFoods,
                    useMock: req.body?.context?.useMock
                }
            });
        } catch (serviceErr) {
            const elapsedTimeMs = Date.now() - startTime;
            console.log(`[ANALYSIS DIAGNOSTIC] ReqID: ${reqId} | LogID: ${logIdKey} | FAILED | Elapsed: ${elapsedTimeMs}ms | Error: ${serviceErr.message}`);
            console.warn(`[ANALYSIS] Vision recognition service failed for log ${logIdKey}:`, serviceErr.message);
            mealLog.recognitionStatus = "failed";
            mealLog.detectedFoods = [];
            await mealLog.save();

            const planComparison = await mealComparisonService.compareMealWithPlan({
                userId: req.userId,
                dayNumber: mealLog.dayNumber,
                mealType: mealLog.mealType,
                mealPlanMealId: mealLog.mealPlanMealId,
                mealDate: mealLog.mealDate,
                detectedFoods: [],
                confirmedFoods: mealLog.confirmedFoods
            });

            // Return structured recoverable result so frontend allows manual entry rather than unhandled crash
            return {
                message: "Food recognition is temporarily unavailable. You can add your food items manually or try again later.",
                success: false,
                recognitionOutcome: "recognition_unavailable",
                error: serviceErr.message,
                engine: "none",
                isFallback: true,
                uncertain: true,
                detectedCount: 0,
                disclaimer: "Food recognition is temporarily unavailable. You can add your food items manually or try again later.",
                planComparison,
                mealLog
            };
        }

        const rawDetections = recognitionResult.detectedFoods || [];
        mealLog.detectedFoods = rawDetections;

        // Default confirmed foods initialized from detected foods with explicit source tagging
        mealLog.confirmedFoods = rawDetections.map((f) => ({
            name: f.name,
            portion: f.estimatedPortion || "1",
            unit: "serving",
            estimatedGrams: f.estimatedGrams || 100,
            confidence: f.confidence !== undefined ? f.confidence : 0.85,
            box2d: f.box2d || null,
            isManual: false,
            source: "ai_detected",
            estimatedCalories: f.estimatedCalories,
            estimatedProteinGrams: f.estimatedProteinGrams,
            estimatedCarbsGrams: f.estimatedCarbsGrams,
            estimatedFatsGrams: f.estimatedFatsGrams
        }));

        const totals = calculateTotals(mealLog.confirmedFoods, mealLog.consumptionAmount, mealLog.customConsumptionPercentage);
        mealLog.totalEstimatedCalories = totals.totalEstimatedCalories;
        mealLog.totalEstimatedProteinGrams = totals.totalEstimatedProteinGrams;
        mealLog.totalEstimatedCarbsGrams = totals.totalEstimatedCarbsGrams;
        mealLog.totalEstimatedFatsGrams = totals.totalEstimatedFatsGrams;

        // Determine outcome
        const detectedCount = rawDetections.length;
        const hasUncalibrated = rawDetections.some((f) => f.isCalibrated === false);
        const hasLowConfidence = rawDetections.some((f) => f.confidence < 0.50);
        const isUncertain = recognitionResult.uncertain || detectedCount === 0 || hasUncalibrated || hasLowConfidence;

        if (detectedCount === 0) {
            mealLog.recognitionStatus = "uploaded"; // Keep editable / retryable
        } else {
            mealLog.recognitionStatus = "analyzed";
        }

        await mealLog.save();

        let outcome = "success";
        let outcomeMessage = "Meal analysis completed.";
        if (detectedCount === 0) {
            outcome = recognitionResult.isFallback ? "recognition_unavailable" : "no_food_detected";
            outcomeMessage = recognitionResult.isFallback
                ? "Food recognition is temporarily unavailable. You can add your food items manually or try again later."
                : "No distinct food items could be reliably recognized in this photo. You can add items manually using the suggestions below or retry AI recognition.";
        } else if (hasUncalibrated) {
            outcome = "uncertain";
            outcomeMessage = "Uncalibrated food item detected. Nutritional estimates are generic approximations; please review and adjust your meal.";
        } else if (isUncertain) {
            outcome = "uncertain";
            outcomeMessage = recognitionResult.isFallback
                ? `Partial detections via local detector (${recognitionResult.fallbackReason || "Gemini unavailable"}). Please verify and adjust your foods below.`
                : "Low confidence detections: some items may not be fully recognized. Please verify your plate.";
        }

        const elapsedTimeMs = Date.now() - startTime;
        const errorCategory = detectedCount === 0
            ? (recognitionResult.isFallback ? "FALLBACK_EMPTY" : "EMPTY_DETECTIONS")
            : (isUncertain ? (recognitionResult.isFallback ? "FALLBACK_UNCERTAIN" : "UNCERTAIN_DETECTIONS") : "NONE");

        console.log(`[ANALYSIS DIAGNOSTIC] ReqID: ${reqId} | LogID: ${logIdKey} | Size: ${mealLog.photo?.sizeBytes || 0}B | Provider: ${recognitionResult.engine} | Elapsed: ${elapsedTimeMs}ms | Detections: ${detectedCount} | Fallback: ${!!recognitionResult.isFallback} | Category: ${errorCategory}`);

        const planComparison = await mealComparisonService.compareMealWithPlan({
            userId: req.userId,
            dayNumber: mealLog.dayNumber,
            mealType: mealLog.mealType,
            mealPlanMealId: mealLog.mealPlanMealId,
            mealDate: mealLog.mealDate,
            detectedFoods: rawDetections,
            confirmedFoods: mealLog.confirmedFoods
        });

        return {
            message: outcomeMessage,
            success: true,
            recognitionOutcome: outcome,
            engine: recognitionResult.engine,
            isFallback: !!recognitionResult.isFallback,
            fallbackReason: recognitionResult.fallbackReason || null,
            uncertain: isUncertain,
            detectedCount,
            disclaimer: recognitionResult.disclaimer,
            planComparison,
            mealLog
        };
    })();

    activeAnalyses.set(logIdKey, analysisPromise);

    try {
        const result = await analysisPromise;
        return res.status(200).json(result);
    } catch (err) {
        if (id && mongoose.Types.ObjectId.isValid(id)) {
            await MealLog.updateOne(
                { _id: id, user: req.userId },
                { $set: { recognitionStatus: "failed" } }
            ).catch(() => {});
        }
        return next(err);
    } finally {
        activeAnalyses.delete(logIdKey);
    }
};

/**
 * 4. Update / Confirm MealLog with user edits and consumption amount.
 * PUT /api/meal-logs/:id
 */
const updateMealLog = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { confirmedFoods, consumptionAmount, customConsumptionPercentage, userNotes, recognitionStatus } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid meal log ID format." });
        }

        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog) {
            return res.status(404).json({ message: "Meal log not found or not owned by authenticated user." });
        }

        if (confirmedFoods !== undefined) {
            if (!Array.isArray(confirmedFoods)) {
                return res.status(400).json({ message: "confirmedFoods must be an array." });
            }

            // Deduplicate incoming confirmedFoods by normalized food name to prevent duplicate confirmations
            const seenNormNames = new Set();
            const deduplicatedInputs = [];
            for (const item of confirmedFoods) {
                const norm = mealComparisonService.normalizeFoodName(item.name || "");
                if (norm) {
                    if (!seenNormNames.has(norm)) {
                        seenNormNames.add(norm);
                        deduplicatedInputs.push(item);
                    }
                } else {
                    deduplicatedInputs.push(item);
                }
            }

            mealLog.confirmedFoods = deduplicatedInputs.map((item) => {
                const grams = Math.max(1, Number(item.estimatedGrams) || 100);
                const nutrients = foodRecognitionService.estimateNutrients(item.name || "Food Item", grams);
                const isItemManual = item.isManual === true || item.source === "manual" || item.source === "quick_add" || item.source === "user_confirmed";
                const itemSource = item.source || (isItemManual ? "user_confirmed" : "ai_detected");

                return {
                    name: String(item.name || "Food Item").trim(),
                    portion: String(item.portion || item.estimatedPortion || "1").trim(),
                    unit: item.unit || "serving",
                    estimatedGrams: grams,
                    confidence: item.confidence !== undefined ? item.confidence : (isItemManual ? 1.0 : 0.85),
                    box2d: item.box2d || null,
                    isManual: isItemManual,
                    source: itemSource,
                    estimatedCalories: item.estimatedCalories !== undefined ? Number(item.estimatedCalories) : nutrients.estimatedCalories,
                    estimatedProteinGrams: item.estimatedProteinGrams !== undefined ? Number(item.estimatedProteinGrams) : nutrients.estimatedProteinGrams,
                    estimatedCarbsGrams: item.estimatedCarbsGrams !== undefined ? Number(item.estimatedCarbsGrams) : nutrients.estimatedCarbsGrams,
                    estimatedFatsGrams: item.estimatedFatsGrams !== undefined ? Number(item.estimatedFatsGrams) : nutrients.estimatedFatsGrams
                };
            });
        }

        if (consumptionAmount) {
            if (!["full", "most", "half", "small", "custom"].includes(consumptionAmount)) {
                return res.status(400).json({ message: "Invalid consumptionAmount option." });
            }
            mealLog.consumptionAmount = consumptionAmount;
        }

        if (customConsumptionPercentage !== undefined) {
            const parsedPct = Number(customConsumptionPercentage);
            if (!isNaN(parsedPct) && parsedPct >= 1 && parsedPct <= 200) {
                mealLog.customConsumptionPercentage = parsedPct;
            }
        }

        if (userNotes !== undefined) {
            mealLog.userNotes = String(userNotes).trim();
        }

        if (req.body.mealDate) {
            mealLog.mealDate = new Date(req.body.mealDate);
        }

        if (recognitionStatus) {
            if (!["uploaded", "analyzing", "analyzed", "confirmed", "failed"].includes(recognitionStatus)) {
                return res.status(400).json({ message: "Invalid recognitionStatus value." });
            }
            mealLog.recognitionStatus = recognitionStatus;
        } else if (confirmedFoods !== undefined && confirmedFoods.length > 0) {
            mealLog.recognitionStatus = "confirmed";
        }

        // Recalculate totals
        const totals = calculateTotals(mealLog.confirmedFoods, mealLog.consumptionAmount, mealLog.customConsumptionPercentage);
        mealLog.totalEstimatedCalories = totals.totalEstimatedCalories;
        mealLog.totalEstimatedProteinGrams = totals.totalEstimatedProteinGrams;
        mealLog.totalEstimatedCarbsGrams = totals.totalEstimatedCarbsGrams;
        mealLog.totalEstimatedFatsGrams = totals.totalEstimatedFatsGrams;

        await mealLog.save();

        if (mealLog.recognitionStatus === "confirmed") {
            await syncPhotoMealCompletion(mealLog);
        }

        const planComparison = await mealComparisonService.compareMealWithPlan({
            userId: req.userId,
            dayNumber: mealLog.dayNumber,
            mealType: mealLog.mealType,
            mealPlanMealId: mealLog.mealPlanMealId,
            mealDate: mealLog.mealDate,
            detectedFoods: mealLog.detectedFoods,
            confirmedFoods: mealLog.confirmedFoods
        });

        return res.status(200).json({
            message: "Meal log updated successfully.",
            planComparison,
            mealLog
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 5. Manually confirm a specific planned food item for this meal log (e.g. from not-detected items).
 * POST /api/meal-logs/:id/confirm-food
 * Body: { name, portion, unit, estimatedGrams }
 */
const confirmFoodItem = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { name, portion, unit, estimatedGrams } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid meal log ID format." });
        }

        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).json({ message: "Food item name is required." });
        }

        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog) {
            return res.status(404).json({ message: "Meal log not found or not owned by authenticated user." });
        }

        const foodName = name.trim();
        const normName = mealComparisonService.normalizeFoodName(foodName);

        // Strict duplicate confirmation prevention
        const alreadyConfirmed = (mealLog.confirmedFoods || []).some((item) =>
            mealComparisonService.normalizeFoodName(item.name) === normName
        );

        if (alreadyConfirmed) {
            return res.status(409).json({
                message: `"${foodName}" is already confirmed on your plate.`,
                duplicate: true,
                mealLog
            });
        }

        const grams = Math.max(1, Number(estimatedGrams) || 100);
        const nutrients = foodRecognitionService.estimateNutrients(foodName, grams);

        const newConfirmedItem = {
            name: foodName,
            portion: String(portion || "1").trim(),
            unit: unit || "serving",
            estimatedGrams: grams,
            confidence: 1.0,
            box2d: null,
            isManual: true,
            source: "user_confirmed",
            estimatedCalories: nutrients.estimatedCalories,
            estimatedProteinGrams: nutrients.estimatedProteinGrams,
            estimatedCarbsGrams: nutrients.estimatedCarbsGrams,
            estimatedFatsGrams: nutrients.estimatedFatsGrams
        };

        mealLog.confirmedFoods.push(newConfirmedItem);
        mealLog.recognitionStatus = "confirmed";

        // Recalculate totals
        const totals = calculateTotals(mealLog.confirmedFoods, mealLog.consumptionAmount, mealLog.customConsumptionPercentage);
        mealLog.totalEstimatedCalories = totals.totalEstimatedCalories;
        mealLog.totalEstimatedProteinGrams = totals.totalEstimatedProteinGrams;
        mealLog.totalEstimatedCarbsGrams = totals.totalEstimatedCarbsGrams;
        mealLog.totalEstimatedFatsGrams = totals.totalEstimatedFatsGrams;

        await mealLog.save();
        await syncPhotoMealCompletion(mealLog);

        const planComparison = await mealComparisonService.compareMealWithPlan({
            userId: req.userId,
            dayNumber: mealLog.dayNumber,
            mealType: mealLog.mealType,
            mealPlanMealId: mealLog.mealPlanMealId,
            mealDate: mealLog.mealDate,
            detectedFoods: mealLog.detectedFoods,
            confirmedFoods: mealLog.confirmedFoods
        });

        return res.status(200).json({
            message: `"${foodName}" confirmed successfully.`,
            confirmedItem: newConfirmedItem,
            planComparison,
            mealLog
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 5. Get all meal logs for today for the authenticated user.
 * GET /api/meal-logs/today
 */
const getTodayMealLogs = async (req, res, next) => {
    try {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);

        const endOfDay = new Date();
        endOfDay.setHours(23, 59, 59, 999);

        const logs = await MealLog.find({
            user: req.userId,
            mealDate: { $gte: startOfDay, $lte: endOfDay }
        }).sort({ createdAt: 1 });

        return res.status(200).json({
            count: logs.length,
            mealLogs: logs
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 6. Get a single meal log by ID.
 * GET /api/meal-logs/:id
 */
const getMealLog = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid meal log ID format." });
        }

        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog) {
            return res.status(404).json({ message: "Meal log not found or not owned by authenticated user." });
        }

        return res.status(200).json({ mealLog });
    } catch (error) {
        return next(error);
    }
};

/**
 * 7. Delete a meal log entry and its photo.
 * DELETE /api/meal-logs/:id
 */
const deleteMealLog = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid meal log ID format." });
        }

        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog) {
            return res.status(404).json({ message: "Meal log not found or not owned by authenticated user." });
        }

        if (mealLog.photo?.storageKey) {
            await storageService.deleteMealImage(mealLog.photo.storageKey);
        }

        await MealLog.deleteOne({ _id: id, user: req.userId });
        await MealCompletion.deleteOne({ mealLog: id, user: req.userId });

        return res.status(200).json({
            message: "Meal log and associated photo deleted successfully."
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 8. Securely stream meal photo to authorized owner only.
 * GET /api/meal-logs/:id/photo
 */
const getMealPhoto = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid meal log ID format." });
        }

        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog || !mealLog.photo?.storageKey) {
            return res.status(404).json({ message: "Photo not found or unauthorized access." });
        }

        const stream = storageService.getMealImageStream(mealLog.photo.storageKey);
        if (!stream) {
            return res.status(404).json({ message: "Photo file not found on server." });
        }

        res.setHeader("Content-Type", mealLog.photo.mimeType || "image/jpeg");
        res.setHeader("Cache-Control", "private, max-age=86400");
        stream.pipe(res);
    } catch (error) {
        return next(error);
    }
};

/**
 * 9. Get detailed Planned vs Actual Nutrition Analysis for a MealLog.
 * GET /api/meal-logs/:id/analysis
 */
const getMealAnalysis = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid meal log ID format." });
        }

        const mealLog = await MealLog.findOne({ _id: id, user: req.userId });
        if (!mealLog) {
            return res.status(404).json({ message: "Meal log not found or not owned by authenticated user." });
        }

        // Fetch user's active meal plan or the referenced plan
        let plan = null;
        if (mealLog.mealPlan) {
            plan = await MealPlan.findOne({ _id: mealLog.mealPlan, user: req.userId });
        }
        if (!plan) {
            plan = await MealPlan.findOne({ user: req.userId, status: "active" });
        }

        let plannedMeal = null;
        let nextScheduledMeal = null;

        if (plan && Array.isArray(plan.meals)) {
            // Find the planned meal corresponding to this log
            if (mealLog.mealPlanMealId) {
                plannedMeal = plan.meals.find(
                    (m) => String(m._id) === String(mealLog.mealPlanMealId) || m.title === mealLog.mealPlanMealId
                );
            }

            if (!plannedMeal) {
                // Fallback to matching mealType, respecting dayNumber if specified in query/body
                const requestedDay = Number(req.query?.dayNumber || req.body?.dayNumber);
                if (!isNaN(requestedDay) && requestedDay > 0) {
                    plannedMeal = plan.meals.find(
                        (m) => Number(m.dayNumber) === requestedDay && m.mealType?.toLowerCase() === mealLog.mealType?.toLowerCase()
                    );
                }
                if (!plannedMeal) {
                    plannedMeal = plan.meals.find(
                        (m) => m.mealType?.toLowerCase() === mealLog.mealType?.toLowerCase()
                    );
                }
            }

            // Determine the next upcoming meal for the target day
            const mealOrder = ["breakfast", "lunch", "snack", "dinner"];
            const currentIdx = mealOrder.indexOf(mealLog.mealType?.toLowerCase());
            const targetDay = plannedMeal ? Number(plannedMeal.dayNumber) : null;

            if (currentIdx !== -1) {
                for (let i = currentIdx + 1; i < mealOrder.length; i++) {
                    const next = plan.meals.find((m) =>
                        (targetDay ? Number(m.dayNumber) === targetDay : true) &&
                        m.mealType?.toLowerCase() === mealOrder[i]
                    );
                    if (next) {
                        nextScheduledMeal = {
                            mealType: next.mealType,
                            scheduledTime: next.scheduledTime,
                            title: next.title,
                            foodItems: next.foodItems?.map((f) => f.name).join(" + ") || next.title
                        };
                        break;
                    }
                }
            }
        }

        // Run analysis service
        const analysis = mealAnalysisService.analyzeMealAgainstPlan({
            plannedMeal,
            mealLog
        });

        // Run plan comparison service
        const planComparison = await mealComparisonService.compareMealWithPlan({
            userId: req.userId,
            dayNumber: mealLog.dayNumber,
            mealType: mealLog.mealType,
            mealPlanMealId: mealLog.mealPlanMealId,
            mealDate: mealLog.mealDate,
            detectedFoods: mealLog.detectedFoods,
            confirmedFoods: mealLog.confirmedFoods
        });

        return res.status(200).json({
            mealLog,
            analysis,
            planComparison,
            nextScheduledMeal
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createMealLog,
    uploadMealPhoto,
    analyzeMeal,
    updateMealLog,
    confirmFoodItem,
    getTodayMealLogs,
    getMealLog,
    deleteMealLog,
    getMealPhoto,
    getMealAnalysis
};
