const MealPlan = require("../models/MealPlan");
const NutritionProfile = require("../models/NutritionProfile");
const MealAlarmLog = require("../models/MealAlarmLog");
const { generatePersonalizedPlan } = require("../services/mealPlanGenerator");
const { getKolkataDateKey, normalizeTimeString } = require("../utils/timeUtils");

// GET /api/meal-plans (Protected, user-scoped list)
const getMealPlans = async (req, res, next) => {
    try {
        const mealPlans = await MealPlan.find({ user: req.userId }).sort({ createdAt: -1 });
        return res.status(200).json({ mealPlans });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        return next(error);
    }
};

// GET /api/meal-plans/active (Protected, retrieves current active plan)
const getActiveMealPlan = async (req, res, next) => {
    try {
        const activePlan = await MealPlan.findOne({
            user: req.userId,
            status: "active"
        }).sort({ updatedAt: -1 });

        return res.status(200).json({
            mealPlan: activePlan || null
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        return next(error);
    }
};

// GET /api/meal-plans/:id (Protected, retrieves single plan by id owned by user)
const getMealPlanById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const mealPlan = await MealPlan.findOne({
            _id: id,
            user: req.userId
        });

        if (!mealPlan) {
            return res.status(404).json({
                message: "Meal plan not found or not owned by authenticated user."
            });
        }

        return res.status(200).json({
            mealPlan
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        return next(error);
    }
};

// POST /api/meal-plans (Generate & Save personalized plan for authenticated user)
const createMealPlan = async (req, res, next) => {
    try {
        // Fetch user's saved nutrition profile
        const profile = await NutritionProfile.findOne({ user: req.userId });

        // Generate plan using profile preferences + optional overrides
        const generated = generatePersonalizedPlan(profile, req.body);

        const status = req.body.status || "active";

        // If newly generated plan is set to active, archive any previously active plans
        if (status === "active") {
            await MealPlan.updateMany(
                { user: req.userId, status: "active" },
                { $set: { status: "archived" } }
            );

            // Invalidate today's alarm logs so new plan's schedule triggers cleanly
            const todayKey = getKolkataDateKey();
            await MealAlarmLog.deleteMany({ user: req.userId, scheduledDate: todayKey }).catch(() => {});
        }

        const mealPlan = new MealPlan({
            user: req.userId,
            name: req.body.name || generated.name,
            status,
            startDate: req.body.startDate || new Date(),
            planPreferences: generated.planPreferences,
            meals: generated.meals,
            nutritionSummary: generated.nutritionSummary,
            metadata: {
                generatedAt: new Date(),
                source: "rule-based-generator"
            }
        });

        await mealPlan.save();

        return res.status(201).json({
            message: "Personalized meal plan generated and activated successfully.",
            mealPlan
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        return next(error);
    }
};

// PUT /api/meal-plans/:id (Update or activate meal plan)
const updateMealPlan = async (req, res, next) => {
    try {
        const { id } = req.params;

        // If changing status to active, archive others first
        if (req.body.status === "active") {
            await MealPlan.updateMany(
                { user: req.userId, status: "active", _id: { $ne: id } },
                { $set: { status: "archived" } }
            );

            // Invalidate today's alarm logs so new plan's schedule triggers cleanly
            const todayKey = getKolkataDateKey();
            await MealAlarmLog.deleteMany({ user: req.userId, scheduledDate: todayKey }).catch(() => {});
        }

        const allowedUpdates = {};
        if (req.body.name) allowedUpdates.name = req.body.name;
        if (req.body.status) allowedUpdates.status = req.body.status;
        if (req.body.meals) allowedUpdates.meals = req.body.meals;
        if (req.body.nutritionSummary) allowedUpdates.nutritionSummary = req.body.nutritionSummary;

        const updatedPlan = await MealPlan.findOneAndUpdate(
            { _id: id, user: req.userId },
            { $set: allowedUpdates },
            { new: true }
        );

        if (!updatedPlan) {
            return res.status(404).json({
                message: "Meal plan not found or not owned by authenticated user."
            });
        }

        // Synchronize updated meal times to NutritionProfile and invalidate stale alarm logs
        if (req.body.meals && Array.isArray(req.body.meals) && updatedPlan.status === "active") {
            try {
                const timeMap = {};
                const modifiedMealTypes = new Set();
                req.body.meals.forEach((m) => {
                    if (m.mealType && m.scheduledTime) {
                        const norm = normalizeTimeString(m.scheduledTime);
                        if (norm) {
                            timeMap[m.mealType] = norm;
                            modifiedMealTypes.add(m.mealType);
                        }
                    }
                });

                if (Object.keys(timeMap).length > 0) {
                    const profile = await NutritionProfile.findOne({ user: req.userId });
                    if (profile) {
                        let profileChanged = false;
                        if (timeMap.breakfast && profile.breakfastTime !== timeMap.breakfast) {
                            profile.breakfastTime = timeMap.breakfast;
                            profileChanged = true;
                        }
                        if (timeMap.lunch && profile.lunchTime !== timeMap.lunch) {
                            profile.lunchTime = timeMap.lunch;
                            profileChanged = true;
                        }
                        if (timeMap.snack && profile.snackTime !== timeMap.snack) {
                            profile.snackTime = timeMap.snack;
                            profileChanged = true;
                        }
                        if (timeMap.dinner && profile.dinnerTime !== timeMap.dinner) {
                            profile.dinnerTime = timeMap.dinner;
                            profileChanged = true;
                        }
                        if (profileChanged) {
                            await profile.save();
                        }
                    }

                    // Invalidate today's alarm logs for modified meal types
                    const todayKey = getKolkataDateKey();
                    await MealAlarmLog.deleteMany({
                        user: req.userId,
                        scheduledDate: todayKey,
                        mealType: { $in: Array.from(modifiedMealTypes) }
                    }).catch(() => {});
                }
            } catch (syncErr) {
                console.warn("Failed to synchronize meal plan times to profile:", syncErr.message);
            }
        }

        return res.status(200).json({
            message: "Meal plan updated successfully.",
            mealPlan: updatedPlan
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        return next(error);
    }
};

// DELETE /api/meal-plans/:id (Delete a user's meal plan)
const deleteMealPlan = async (req, res, next) => {
    try {
        const { id } = req.params;

        const deletedPlan = await MealPlan.findOneAndDelete({
            _id: id,
            user: req.userId
        });

        if (!deletedPlan) {
            return res.status(404).json({
                message: "Meal plan not found or not owned by authenticated user."
            });
        }

        // If active plan was deleted, invalidate today's alarm logs
        if (deletedPlan.status === "active") {
            const todayKey = getKolkataDateKey();
            await MealAlarmLog.deleteMany({ user: req.userId, scheduledDate: todayKey }).catch(() => {});
        }

        return res.status(200).json({
            message: "Meal plan deleted successfully."
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        return next(error);
    }
};

module.exports = {
    getMealPlans,
    getActiveMealPlan,
    getMealPlanById,
    createMealPlan,
    updateMealPlan,
    deleteMealPlan
};
