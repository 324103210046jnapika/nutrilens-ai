const User = require("../models/User");

// GET CURRENT USER PROFILE
const getProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.userId).select("-password -resetOtp -resetOtpExpires -resetOtpLastRequested");

        if (!user) {
            return res.status(404).json({
                message: "User profile not found."
            });
        }

        return res.status(200).json({
            user
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    getProfile
};
