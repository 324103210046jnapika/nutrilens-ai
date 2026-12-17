const User = require("../models/User");
const jwt = require("jsonwebtoken");

// REGISTER
const registerUser = async (req, res, next) => {
    try {
        const { fullName, email, mobile, password } = req.body;

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
            return res.status(400).json({
                message: "A user already exists with this email address."
            });
        }

        const user = await User.create({
            fullName: fullName.trim(),
            email: normalizedEmail,
            mobile: mobile.trim(),
            password
        });

        return res.status(201).json({
            message: "Registration successful.",
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                mobile: user.mobile
            }
        });
    } catch (error) {
        return next(error);
    }
};

// LOGIN
const loginUser = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const isPasswordCorrect = await user.comparePassword(password);
        if (!isPasswordCorrect) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(200).json({
            message: "Login successful.",
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                mobile: user.mobile
            }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    registerUser,
    loginUser
};