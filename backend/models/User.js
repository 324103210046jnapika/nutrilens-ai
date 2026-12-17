const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        mobile: {
            type: String,
            required: false,
            default: "",
            trim: true
        },

        password: {
            type: String,
            required: true
        },

        // Stores SHA-256 hash of the 6-digit reset OTP for cryptographic protection
        resetOtp: {
            type: String,
            default: null
        },

        // Stores SHA-256 hash of the 6-digit Email OTP
        resetEmailOtp: {
            type: String,
            default: null
        },

        // Stores SHA-256 hash of the 6-digit Mobile SMS OTP
        resetSmsOtp: {
            type: String,
            default: null
        },

        // Verification status flags for mandatory dual email + SMS OTP verification
        resetEmailOtpVerified: {
            type: Boolean,
            default: false
        },

        resetSmsOtpVerified: {
            type: Boolean,
            default: false
        },

        // Track invalid attempts to protect against brute-force attacks (max 5)
        resetAttempts: {
            type: Number,
            default: 0
        },

        resetOtpExpires: {
            type: Date,
            default: null
        },

        resetOtpLastRequested: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Hash password with bcrypt before saving (only when modified)
userSchema.pre("save", async function () {
    if (!this.isModified("password")) {
        return;
    }

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

// Compare entered password with hashed password
userSchema.methods.comparePassword = async function (enteredPassword) {
    return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("User", userSchema);