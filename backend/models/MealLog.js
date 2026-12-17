const mongoose = require("mongoose");

const Box2dSchema = new mongoose.Schema({
    ymin: { type: Number, min: 0, max: 1000 },
    xmin: { type: Number, min: 0, max: 1000 },
    ymax: { type: Number, min: 0, max: 1000 },
    xmax: { type: Number, min: 0, max: 1000 }
}, { _id: false });

const DetectedFoodItemSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    estimatedPortion: {
        type: String,
        default: "1 serving"
    },
    estimatedGrams: {
        type: Number,
        default: 100
    },
    confidence: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.85
    },
    box2d: {
        type: Box2dSchema,
        default: null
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
    isManual: {
        type: Boolean,
        default: false
    },
    source: {
        type: String,
        enum: ["ai_detected", "manual", "quick_add", "user_confirmed"],
        default: "ai_detected"
    }
}, { _id: false });

const ConfirmedFoodItemSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    portion: {
        type: String,
        default: "1"
    },
    unit: {
        type: String,
        enum: ["serving", "cup", "bowl", "grams", "piece", "tablespoon", "plate"],
        default: "serving"
    },
    estimatedGrams: {
        type: Number,
        default: 100
    },
    confidence: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.85
    },
    box2d: {
        type: Box2dSchema,
        default: null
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
    isManual: {
        type: Boolean,
        default: false
    },
    source: {
        type: String,
        enum: ["ai_detected", "manual", "quick_add", "user_confirmed"],
        default: "ai_detected"
    }
}, { _id: false });

const MealLogSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        mealPlan: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "MealPlan",
            default: null
        },
        mealPlanMealId: {
            type: String,
            default: null
        },
        dayNumber: {
            type: Number,
            min: 1,
            max: 30,
            default: 1
        },
        mealType: {
            type: String,
            enum: ["breakfast", "lunch", "snack", "dinner"],
            required: true
        },
        mealDate: {
            type: Date,
            required: true,
            default: Date.now,
            index: true
        },
        scheduledTime: {
            type: String,
            default: ""
        },
        photo: {
            storageKey: {
                type: String,
                default: null
            },
            originalFileName: {
                type: String,
                default: null
            },
            mimeType: {
                type: String,
                default: null
            },
            sizeBytes: {
                type: Number,
                default: 0
            }
        },
        recognitionStatus: {
            type: String,
            enum: ["uploaded", "analyzing", "analyzed", "confirmed", "failed"],
            default: "uploaded",
            index: true
        },
        detectedFoods: {
            type: [DetectedFoodItemSchema],
            default: []
        },
        confirmedFoods: {
            type: [ConfirmedFoodItemSchema],
            default: []
        },
        consumptionAmount: {
            type: String,
            enum: ["full", "most", "half", "small", "custom"],
            default: "full"
        },
        customConsumptionPercentage: {
            type: Number,
            min: 1,
            max: 200,
            default: 100
        },
        userNotes: {
            type: String,
            trim: true,
            default: ""
        },
        totalEstimatedCalories: {
            type: Number,
            default: 0
        },
        totalEstimatedProteinGrams: {
            type: Number,
            default: 0
        },
        totalEstimatedCarbsGrams: {
            type: Number,
            default: 0
        },
        totalEstimatedFatsGrams: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

// Compound indexes for user timeline queries & multi-tenant isolation
MealLogSchema.index({ user: 1, mealDate: -1 });
MealLogSchema.index({ user: 1, recognitionStatus: 1 });

module.exports = mongoose.model("MealLog", MealLogSchema);
