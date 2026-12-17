const mongoose = require("mongoose");

const mealCompletionSchema = new mongoose.Schema(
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
            required: true,
            index: true
        },
        dayNumber: {
            type: Number,
            required: true,
            min: 1,
            max: 30
        },
        mealIdentifier: {
            type: String,
            required: true,
            trim: true
        },
        mealType: {
            type: String,
            enum: ["breakfast", "lunch", "snack", "dinner", "pre-workout", "post-workout"],
            required: true
        },
        mealTitle: {
            type: String,
            default: ""
        },
        scheduledDate: {
            type: String, // Format: YYYY-MM-DD (user's local calendar date)
            required: true,
            index: true
        },
        isCompleted: {
            type: Boolean,
            default: true,
            required: true
        },
        completedAt: {
            type: Date,
            default: Date.now
        },
        source: {
            type: String,
            enum: ["manual", "photo"],
            default: "manual",
            required: true
        },
        mealLog: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "MealLog",
            default: null
        },
        caloriesConsumed: {
            type: Number,
            default: 0
        },
        notes: {
            type: String,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

// Idempotency: Unique compound index preventing duplicate completion records for the same meal on the same date
mealCompletionSchema.index(
    { user: 1, mealPlan: 1, scheduledDate: 1, dayNumber: 1, mealIdentifier: 1 },
    { unique: true }
);

// Compound queries for dashboard fetching & date isolation
mealCompletionSchema.index({ user: 1, scheduledDate: 1, dayNumber: 1 });
mealCompletionSchema.index({ user: 1, mealPlan: 1 });

module.exports = mongoose.model("MealCompletion", mealCompletionSchema);
