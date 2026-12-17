const mongoose = require("mongoose");

const mealAlarmLogSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        mealType: {
            type: String,
            enum: ["breakfast", "lunch", "snack", "dinner"],
            required: true
        },
        scheduledDate: {
            type: String, // Format: YYYY-MM-DD
            required: true,
            index: true
        },
        scheduledTime: {
            type: String, // Format: HH:MM
            required: true
        },
        status: {
            type: String,
            enum: ["sent", "failed", "skipped"],
            default: "sent"
        },
        sentAt: {
            type: Date,
            default: Date.now
        },
        details: {
            type: String,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

// Idempotency: One alarm log per user, meal type, and date
mealAlarmLogSchema.index({ user: 1, mealType: 1, scheduledDate: 1 }, { unique: true });

module.exports = mongoose.model("MealAlarmLog", mealAlarmLogSchema);
