const mongoose = require("mongoose");

/**
 * CoachMessage Schema
 * 
 * Persists multi-turn conversation messages between authenticated users and the NutriLens AI Coach.
 * Strictly isolated per user via req.userId.
 */
const coachMessageSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        sessionId: {
            type: String,
            required: true,
            trim: true,
            index: true
        },
        role: {
            type: String,
            enum: ["user", "assistant"],
            required: true
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 4000
        },
        interactionId: {
            type: String,
            default: null
        },
        previousInteractionId: {
            type: String,
            default: null
        },
        suggestedAction: {
            actionType: {
                type: String,
                default: null
            },
            label: {
                type: String,
                default: null
            },
            targetRoute: {
                type: String,
                default: null
            }
        }
    },
    {
        timestamps: true
    }
);

// Compound index for fast session retrieval in chronological order
coachMessageSchema.index({ user: 1, sessionId: 1, createdAt: 1 });

module.exports = mongoose.model("CoachMessage", coachMessageSchema);
