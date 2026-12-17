const NutritionProfile = require("../models/NutritionProfile");
const MealPlan = require("../models/MealPlan");
const MealAlarmLog = require("../models/MealAlarmLog");
const { normalizeTimeString, getKolkataDateKey } = require("../utils/timeUtils");

// Allowed fields that clients are permitted to modify
const ALLOWED_FIELDS = [
    "age",
    "heightCm",
    "weightKg",
    "gender",
    "activityLevel",
    "dietaryPreference",
    "favoriteCuisines",
    "preferredFoods",
    "foodsToEmphasize",
    "foodsToAvoid",
    "allergiesOrIntolerances",
    "primaryGoal",
    "secondaryGoals",
    "breakfastTime",
    "lunchTime",
    "snackTime",
    "dinnerTime",
    "mealsPerDay",
    "dailyFoodBudget",
    "foodSource",
    "mealPreparationPreference",
    "smartMealAlarms",
    "foodSwapSuggestions",
    "adaptiveMealPlan",
    "weeklyInsights",
    "aiCoachSuggestions"
];

// GET /api/nutrition-profile (Protected, scoped strictly to req.userId)
const getProfile = async (req, res, next) => {
    try {
        let profile = await NutritionProfile.findOne({ user: req.userId });

        if (!profile) {
            return res.status(200).json({
                profile: null,
                message: "No nutrition profile found for this user."
            });
        }

        return res.status(200).json({
            profile
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/nutrition-profile (Create profile for authenticated user)
const createProfile = async (req, res, next) => {
    try {
        const existingProfile = await NutritionProfile.findOne({ user: req.userId });
        if (existingProfile) {
            return res.status(400).json({
                message: "A nutrition profile already exists for your account. Please update your existing profile."
            });
        }

        const profileData = { user: req.userId };
        ALLOWED_FIELDS.forEach((field) => {
            if (req.body[field] !== undefined) {
                if (["breakfastTime", "lunchTime", "snackTime", "dinnerTime"].includes(field)) {
                    const normalized = normalizeTimeString(req.body[field]);
                    profileData[field] = normalized || req.body[field];
                } else {
                    profileData[field] = req.body[field];
                }
            }
        });

        const profile = new NutritionProfile(profileData);
        profile.calculateCompletion();
        await profile.save();

        return res.status(201).json({
            message: "Nutrition profile created successfully.",
            profile
        });
    } catch (error) {
        return next(error);
    }
};

// PUT /api/nutrition-profile (Update or upsert profile for authenticated user)
const updateProfile = async (req, res, next) => {
    try {
        let profile = await NutritionProfile.findOne({ user: req.userId });

        if (!profile) {
            // Upsert if not existing
            const profileData = { user: req.userId };
            ALLOWED_FIELDS.forEach((field) => {
                if (req.body[field] !== undefined) {
                    if (["breakfastTime", "lunchTime", "snackTime", "dinnerTime"].includes(field)) {
                        const normalized = normalizeTimeString(req.body[field]);
                        profileData[field] = normalized || req.body[field];
                    } else {
                        profileData[field] = req.body[field];
                    }
                }
            });

            profile = new NutritionProfile(profileData);
            profile.calculateCompletion();
            await profile.save();

            return res.status(200).json({
                message: "Nutrition profile created and saved successfully.",
                profile
            });
        }

        // Apply whitelisted field updates
        const timeFieldsModified = [];
        ALLOWED_FIELDS.forEach((field) => {
            if (req.body[field] !== undefined) {
                if (["breakfastTime", "lunchTime", "snackTime", "dinnerTime"].includes(field)) {
                    const normalized = normalizeTimeString(req.body[field]);
                    const finalTime = normalized || req.body[field];
                    if (profile[field] !== finalTime) {
                        timeFieldsModified.push(field);
                    }
                    profile[field] = finalTime;
                } else {
                    profile[field] = req.body[field];
                }
            }
        });

        // If reminder times changed or alarms were toggled off, clear today's alarm logs so new times can trigger
        if (timeFieldsModified.length > 0 || req.body.smartMealAlarms === false) {
            const todayKey = getKolkataDateKey();
            const mealTypes = timeFieldsModified.map(f => f.replace("Time", ""));
            const query = { user: req.userId, scheduledDate: todayKey };
            if (mealTypes.length > 0 && req.body.smartMealAlarms !== false) {
                query.mealType = { $in: mealTypes };
            }
            await MealAlarmLog.deleteMany(query).catch(() => {});

            // Synchronize updated meal times into the user's active MealPlan
            if (timeFieldsModified.length > 0) {
                try {
                    const activePlan = await MealPlan.findOne({ user: req.userId, status: "active" });
                    if (activePlan && Array.isArray(activePlan.meals)) {
                        let planUpdated = false;
                        const timeMap = {
                            breakfast: profile.breakfastTime,
                            lunch: profile.lunchTime,
                            snack: profile.snackTime,
                            dinner: profile.dinnerTime
                        };
                        activePlan.meals.forEach((meal) => {
                            if (mealTypes.includes(meal.mealType) && timeMap[meal.mealType]) {
                                meal.scheduledTime = timeMap[meal.mealType];
                                planUpdated = true;
                            }
                        });
                        if (planUpdated) {
                            await activePlan.save();
                        }
                    }
                } catch (planSyncErr) {
                    console.warn("Could not sync profile meal times to active meal plan:", planSyncErr.message);
                }
            }
        }

        profile.calculateCompletion();
        await profile.save();

        return res.status(200).json({
            message: "Nutrition profile updated successfully.",
            profile
        });
    } catch (error) {
        return next(error);
    }
};

// DELETE /api/nutrition-profile (Delete profile for authenticated user)
const deleteProfile = async (req, res, next) => {
    try {
        const profile = await NutritionProfile.findOneAndDelete({ user: req.userId });

        if (!profile) {
            return res.status(404).json({
                message: "No nutrition profile found to delete."
            });
        }

        // Clean up alarm logs for this user
        await MealAlarmLog.deleteMany({ user: req.userId }).catch(() => {});

        return res.status(200).json({
            message: "Nutrition profile deleted successfully."
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    getProfile,
    createProfile,
    updateProfile,
    deleteProfile
};
