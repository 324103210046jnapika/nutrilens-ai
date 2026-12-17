const mongoose = require("mongoose");
const MealCompletion = require("../models/MealCompletion");
const MealPlan = require("../models/MealPlan");
const MealLog = require("../models/MealLog");
const { getStableMealKey, toLocalDateString } = require("../utils/mealIdentifierUtils");

/**
 * Executes a MongoDB operation with automated retry for transient E11000 duplicate key
 * collisions that occur during concurrent upserts on non-existent documents.
 */
const executeWithUpsertRetry = async (fn, maxRetries = 5) => {
    let attempt = 0;
    while (true) {
        try {
            return await fn();
        } catch (err) {
            const isDuplicateKey = err.code === 11000 || (err.message && err.message.includes("E11000"));
            if (isDuplicateKey && attempt < maxRetries) {
                attempt++;
                await new Promise((resolve) => setTimeout(resolve, 15 * attempt + Math.floor(Math.random() * 25)));
                continue;
            }
            throw err;
        }
    }
};

/**
 * 1. Toggle or explicitly set meal completion status.
 * POST /api/meal-completions/toggle
 */
const toggleMealCompletion = async (req, res, next) => {
    try {
        const {
            mealPlanId,
            dayNumber,
            mealType,
            mealTitle,
            scheduledDate,
            isCompleted,
            source = "manual",
            mealLogId,
            calories,
            notes
        } = req.body;

        if (!mealPlanId || !mongoose.Types.ObjectId.isValid(mealPlanId)) {
            return res.status(400).json({ message: "Valid mealPlanId is required." });
        }

        const numDay = Number(dayNumber);
        if (isNaN(numDay) || numDay < 1 || numDay > 30) {
            return res.status(400).json({ message: "Valid dayNumber (1-30) is required." });
        }

        if (!mealType) {
            return res.status(400).json({ message: "mealType is required." });
        }

        // Strict authorization: Ensure user owns the referenced meal plan
        const plan = await MealPlan.findOne({ _id: mealPlanId, user: req.userId });
        if (!plan) {
            return res.status(404).json({ message: "Referenced meal plan not found or not owned by authenticated user." });
        }

        const targetDate = scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)
            ? scheduledDate
            : toLocalDateString(new Date());

        const mealIdentifier = req.body.mealIdentifier || getStableMealKey(numDay, mealType, mealTitle || "");

        // Determine calories to record
        let caloriesToRecord = typeof calories === "number" ? calories : 0;
        if (caloriesToRecord === 0 && plan.meals) {
            const plannedMeal = plan.meals.find(
                (m) => Number(m.dayNumber) === numDay &&
                       (m.title === mealTitle || m.mealType?.toLowerCase() === mealType.toLowerCase())
            );
            if (plannedMeal && plannedMeal.estimatedCalories) {
                caloriesToRecord = plannedMeal.estimatedCalories;
            }
        }

        let verifiedLogId = null;
        if (mealLogId && mongoose.Types.ObjectId.isValid(mealLogId)) {
            const verifiedLog = await MealLog.findOne({ _id: mealLogId, user: req.userId });
            if (verifiedLog) {
                verifiedLogId = verifiedLog._id;
                if (verifiedLog.totalEstimatedCalories) {
                    caloriesToRecord = verifiedLog.totalEstimatedCalories;
                }
            }
        }

        const userObjectId = new mongoose.Types.ObjectId(req.userId);
        const planObjectId = new mongoose.Types.ObjectId(plan._id);

        const filter = {
            user: userObjectId,
            mealPlan: planObjectId,
            scheduledDate: targetDate,
            dayNumber: numDay,
            mealIdentifier
        };

        let updatedRecord;
        let targetCompleted;

        if (typeof isCompleted === "boolean") {
            // Path A: Explicit state assignment (idempotent atomic upsert without read-then-write)
            targetCompleted = isCompleted;
            updatedRecord = await executeWithUpsertRetry(() =>
                MealCompletion.findOneAndUpdate(
                    filter,
                    {
                        $set: {
                            mealType: mealType.toLowerCase(),
                            mealTitle: mealTitle || "",
                            isCompleted: targetCompleted,
                            completedAt: targetCompleted ? new Date() : null,
                            source: targetCompleted ? (source === "photo" ? "photo" : "manual") : "manual",
                            mealLog: targetCompleted ? verifiedLogId : null,
                            caloriesConsumed: targetCompleted ? caloriesToRecord : 0,
                            notes: notes ? String(notes).trim() : ""
                        }
                    },
                    {
                        upsert: true,
                        returnDocument: "after",
                        setDefaultsOnInsert: true
                    }
                )
            );
        } else {
            // Path B: Relative toggle without explicit isCompleted (Atomic Aggregation Pipeline Update)
            // Eliminates TOCTOU read-then-write race condition by negating isCompleted in-storage.
            const pipeline = [
                {
                    $set: {
                        mealType: mealType.toLowerCase(),
                        mealTitle: mealTitle ? mealTitle : { $ifNull: ["$mealTitle", ""] },
                        isCompleted: {
                            $cond: [{ $eq: ["$isCompleted", true] }, false, true]
                        },
                        completedAt: {
                            $cond: [{ $eq: ["$isCompleted", true] }, null, new Date()]
                        },
                        source: {
                            $cond: [
                                { $eq: ["$isCompleted", true] },
                                { $ifNull: ["$source", "manual"] },
                                source === "photo" ? "photo" : "manual"
                            ]
                        },
                        mealLog: {
                            $cond: [
                                { $eq: ["$isCompleted", true] },
                                null,
                                verifiedLogId
                            ]
                        },
                        caloriesConsumed: {
                            $cond: [
                                { $eq: ["$isCompleted", true] },
                                0,
                                caloriesToRecord
                            ]
                        },
                        notes: notes ? String(notes).trim() : { $ifNull: ["$notes", ""] }
                    }
                }
            ];

            updatedRecord = await executeWithUpsertRetry(() =>
                MealCompletion.findOneAndUpdate(
                    filter,
                    pipeline,
                    {
                        upsert: true,
                        returnDocument: "after",
                        updatePipeline: true
                    }
                )
            );
            targetCompleted = Boolean(updatedRecord.isCompleted);
        }

        return res.status(200).json({
            success: true,
            message: targetCompleted ? "Meal marked as completed." : "Meal completion removed.",
            completion: updatedRecord,
            isCompleted: targetCompleted
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 2. Get meal completions for a user, plan, date, and optional dayNumber.
 * GET /api/meal-completions
 */
const getMealCompletions = async (req, res, next) => {
    try {
        let { mealPlanId, scheduledDate, dayNumber } = req.query;

        let plan = null;
        if (mealPlanId && mongoose.Types.ObjectId.isValid(mealPlanId)) {
            plan = await MealPlan.findOne({ _id: mealPlanId, user: req.userId });
        }
        if (!plan) {
            plan = await MealPlan.findOne({ user: req.userId, status: "active" });
        }

        if (!plan) {
            return res.status(200).json({
                completions: [],
                count: 0,
                scheduledDate: scheduledDate || toLocalDateString(new Date()),
                dayNumber: dayNumber ? Number(dayNumber) : null,
                stats: {
                    totalScheduledMeals: 0,
                    completedMeals: 0,
                    pendingMeals: 0,
                    adherencePercent: 0,
                    caloriesConsumed: 0
                }
            });
        }

        const targetDate = scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)
            ? scheduledDate
            : toLocalDateString(new Date());

        const query = {
            user: req.userId,
            mealPlan: plan._id,
            scheduledDate: targetDate,
            isCompleted: true
        };

        if (dayNumber !== undefined && dayNumber !== "") {
            const numDay = Number(dayNumber);
            if (!isNaN(numDay) && numDay > 0) {
                query.dayNumber = numDay;
            }
        }

        const completions = await MealCompletion.find(query).sort({ completedAt: 1 });

        // Calculate statistics for the requested day if dayNumber is specified
        let stats = null;
        if (query.dayNumber) {
            const dayMeals = Array.isArray(plan.meals)
                ? plan.meals.filter((m) => Number(m.dayNumber) === query.dayNumber)
                : [];
            
            const totalScheduledMeals = dayMeals.length;
            const completedMealsCount = completions.length;
            const pendingMealsCount = Math.max(0, totalScheduledMeals - completedMealsCount);
            const adherencePercent = totalScheduledMeals > 0
                ? Math.round((completedMealsCount / totalScheduledMeals) * 100)
                : 0;

            const caloriesConsumed = completions.reduce(
                (sum, c) => sum + (Number(c.caloriesConsumed) || 0),
                0
            );

            stats = {
                totalScheduledMeals,
                completedMeals: completedMealsCount,
                pendingMeals: pendingMealsCount,
                adherencePercent,
                caloriesConsumed
            };
        }

        return res.status(200).json({
            completions,
            count: completions.length,
            scheduledDate: targetDate,
            dayNumber: query.dayNumber || null,
            mealPlanId: plan._id,
            stats
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    toggleMealCompletion,
    getMealCompletions
};
