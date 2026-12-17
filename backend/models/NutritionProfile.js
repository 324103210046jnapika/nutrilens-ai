const mongoose = require("mongoose");

const nutritionProfileSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            index: true
        },

        // Basic Biometrics
        age: {
            type: Number,
            min: 10,
            max: 125,
            default: null
        },
        heightCm: {
            type: Number,
            min: 40,
            max: 300,
            default: null
        },
        weightKg: {
            type: Number,
            min: 20,
            max: 500,
            default: null
        },
        gender: {
            type: String,
            enum: ["male", "female", "non-binary", "other", "prefer-not-to-say"],
            default: "prefer-not-to-say"
        },
        activityLevel: {
            type: String,
            enum: ["sedentary", "lightly-active", "moderately-active", "very-active", "extra-active"],
            default: "moderately-active"
        },

        // Nutrition Preferences
        dietaryPreference: {
            type: String,
            enum: [
                "omnivore",
                "vegetarian",
                "vegan",
                "pescatarian",
                "keto",
                "paleo",
                "low-carb",
                "halal",
                "kosher",
                "other"
            ],
            default: "omnivore"
        },
        favoriteCuisines: {
            type: [String],
            default: []
        },
        preferredFoods: {
            type: [String],
            default: []
        },
        foodsToEmphasize: {
            type: [String],
            default: []
        },
        foodsToAvoid: {
            type: [String],
            default: []
        },
        allergiesOrIntolerances: {
            type: [String],
            default: []
        },

        // Nutrition Goals
        primaryGoal: {
            type: String,
            enum: [
                "muscle-gain",
                "fat-loss",
                "maintenance",
                "energy-boost",
                "heart-health",
                "balanced-wellness"
            ],
            default: "balanced-wellness"
        },
        secondaryGoals: {
            type: [String],
            default: []
        },

        // Daily Routine & Timing
        breakfastTime: {
            type: String,
            default: "08:00"
        },
        lunchTime: {
            type: String,
            default: "13:00"
        },
        snackTime: {
            type: String,
            default: "16:30"
        },
        dinnerTime: {
            type: String,
            default: "20:00"
        },
        mealsPerDay: {
            type: Number,
            min: 1,
            max: 8,
            default: 3
        },

        // Practical Preferences
        dailyFoodBudget: {
            type: String,
            enum: ["budget-friendly", "moderate", "premium", "flexible"],
            default: "moderate"
        },
        foodSource: {
            type: String,
            enum: [
                "mostly-homecooked",
                "mix-home-and-dining",
                "mostly-meal-prep",
                "frequent-takeout"
            ],
            default: "mostly-homecooked"
        },
        mealPreparationPreference: {
            type: String,
            enum: [
                "quick-under-20min",
                "batch-cooking",
                "weekend-prep",
                "enjoy-cooking"
            ],
            default: "quick-under-20min"
        },

        // Recommendation & Notification Settings
        smartMealAlarms: {
            type: Boolean,
            default: true
        },
        foodSwapSuggestions: {
            type: Boolean,
            default: true
        },
        adaptiveMealPlan: {
            type: Boolean,
            default: true
        },
        weeklyInsights: {
            type: Boolean,
            default: true
        },
        aiCoachSuggestions: {
            type: Boolean,
            default: true
        },

        // Metadata & Profile Completion
        profileCompletion: {
            type: Number,
            min: 0,
            max: 100,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

// Method to calculate dynamic profile completion percentage
nutritionProfileSchema.methods.calculateCompletion = function () {
    const checks = [
        Boolean(this.age && this.age > 0),
        Boolean(this.heightCm && this.heightCm > 0),
        Boolean(this.weightKg && this.weightKg > 0),
        Boolean(this.gender && this.gender !== "prefer-not-to-say"),
        Boolean(this.activityLevel),
        Boolean(this.dietaryPreference),
        Boolean(this.primaryGoal),
        Boolean(Array.isArray(this.favoriteCuisines) && this.favoriteCuisines.length > 0),
        Boolean(Array.isArray(this.preferredFoods) && this.preferredFoods.length > 0),
        Boolean(
            (Array.isArray(this.foodsToAvoid) && this.foodsToAvoid.length > 0) ||
            (Array.isArray(this.allergiesOrIntolerances) && this.allergiesOrIntolerances.length > 0)
        ),
        Boolean(this.dailyFoodBudget),
        Boolean(this.foodSource),
        Boolean(this.breakfastTime && this.lunchTime && this.dinnerTime)
    ];

    const completedChecks = checks.filter(Boolean).length;
    this.profileCompletion = Math.round((completedChecks / checks.length) * 100);
    return this.profileCompletion;
};

// Hook: automatically recalculate completion score before saving
nutritionProfileSchema.pre("save", function () {
    this.calculateCompletion();
});

module.exports = mongoose.model("NutritionProfile", nutritionProfileSchema);
