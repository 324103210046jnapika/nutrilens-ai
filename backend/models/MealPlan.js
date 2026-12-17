const mongoose = require("mongoose");

const foodItemSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    estimatedPortion: {
        type: String,
        default: "1 serving"
    },
    unit: {
        type: String,
        default: "serving"
    },
    notes: {
        type: String,
        default: ""
    }
}, { _id: false });

const scheduledMealSchema = new mongoose.Schema({
    dayNumber: {
        type: Number,
        required: true,
        min: 1,
        max: 30
    },
    dayName: {
        type: String,
        required: true,
        default: "Day 1"
    },
    mealType: {
        type: String,
        enum: ["breakfast", "lunch", "snack", "dinner", "pre-workout", "post-workout"],
        required: true
    },
    scheduledTime: {
        type: String,
        required: true,
        default: "08:00"
    },
    title: {
        type: String,
        required: true
    },
    foodItems: {
        type: [foodItemSchema],
        default: []
    },
    estimatedCalories: {
        type: Number,
        default: 0
    },
    estimatedProteinGrams: {
        type: Number,
        default: 0
    },
    estimatedCarbsGrams: {
        type: Number,
        default: 0
    },
    estimatedFatsGrams: {
        type: Number,
        default: 0
    },
    notes: {
        type: String,
        default: ""
    }
}, { _id: false });

const mealPlanSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        name: {
            type: String,
            required: true,
            default: "Personalized Nutrition Plan"
        },

        startDate: {
            type: Date,
            default: Date.now
        },

        endDate: {
            type: Date
        },

        status: {
            type: String,
            enum: ["draft", "active", "archived"],
            default: "active",
            index: true
        },

        planPreferences: {
            planGoal: {
                type: String,
                default: "balanced-wellness"
            },
            planPeriodDays: {
                type: Number,
                default: 7
            },
            mealsPerDay: {
                type: Number,
                default: 3
            },
            mealPreparationPreference: {
                type: String,
                default: "quick-under-20min"
            },
            availableFoodSource: {
                type: String,
                default: "mostly-homecooked"
            },
            dailyBudget: {
                type: String,
                default: "moderate"
            },
            planStyle: {
                type: String,
                default: "Balanced"
            },
            foodsToEmphasize: {
                type: [String],
                default: []
            },
            foodsToAvoid: {
                type: [String],
                default: []
            }
        },

        meals: {
            type: [scheduledMealSchema],
            default: []
        },

        nutritionSummary: {
            estimatedCalories: {
                type: Number,
                default: 2000
            },
            estimatedProtein: {
                type: String,
                default: "110g"
            },
            estimatedCarbs: {
                type: String,
                default: "220g"
            },
            estimatedFats: {
                type: String,
                default: "55g"
            },
            estimatedFiber: {
                type: String,
                default: "28g"
            },
            estimatedIron: {
                type: String,
                default: "14mg"
            },
            estimatedCalcium: {
                type: String,
                default: "850mg"
            }
        },

        metadata: {
            generatedAt: {
                type: Date,
                default: Date.now
            },
            source: {
                type: String,
                default: "rule-based-generator"
            }
        }
    },
    {
        timestamps: true
    }
);

// Compound index for fast lookup of a user's active plan
mealPlanSchema.index({ user: 1, status: 1 });

module.exports = mongoose.model("MealPlan", mealPlanSchema);
