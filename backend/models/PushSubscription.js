const mongoose = require("mongoose");

const pushSubscriptionSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        endpoint: {
            type: String,
            required: true,
            trim: true
        },
        keys: {
            p256dh: {
                type: String,
                required: true,
                trim: true
            },
            auth: {
                type: String,
                required: true,
                trim: true
            }
        },
        userAgent: {
            type: String,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

// Prevent duplicate push subscription per user and device endpoint
pushSubscriptionSchema.index({ user: 1, endpoint: 1 }, { unique: true });

module.exports = mongoose.model("PushSubscription", pushSubscriptionSchema);
