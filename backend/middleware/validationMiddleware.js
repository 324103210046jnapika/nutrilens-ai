const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const otpRegex = /^\d{6}$/;
const timeRegex = /^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/;

const validateRegister = (req, res, next) => {
    const { fullName, email, mobile, password } = req.body;

    if (!fullName || typeof fullName !== "string" || !fullName.trim()) {
        return res.status(400).json({ message: "Full name is required." });
    }

    if (!email || typeof email !== "string" || !email.trim() || !emailRegex.test(email.trim())) {
        return res.status(400).json({ message: "A valid email address is required." });
    }

    if (!mobile || typeof mobile !== "string" || !mobile.trim() || mobile.trim().length < 10) {
        return res.status(400).json({ message: "A valid mobile number (at least 10 digits) is required." });
    }

    if (!password || typeof password !== "string" || password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters long." });
    }

    next();
};

const validateLogin = (req, res, next) => {
    const { email, password } = req.body;

    if (!email || typeof email !== "string" || !email.trim() || !emailRegex.test(email.trim())) {
        return res.status(400).json({ message: "Please enter a valid email address." });
    }

    if (!password || typeof password !== "string") {
        return res.status(400).json({ message: "Password is required." });
    }

    next();
};

const validateForgotPassword = (req, res, next) => {
    const { email } = req.body;

    if (!email || typeof email !== "string" || !email.trim() || !emailRegex.test(email.trim())) {
        return res.status(400).json({ message: "Please enter a valid registered email address." });
    }

    next();
};

const validateVerifyOtp = (req, res, next) => {
    const { email, otp, emailOtp, smsOtp } = req.body;

    if (!email || typeof email !== "string" || !email.trim() || !emailRegex.test(email.trim())) {
        return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const effectiveEmailOtp = emailOtp || otp;

    if (!effectiveEmailOtp && !smsOtp) {
        return res.status(400).json({
            message: "Please provide your email OTP, mobile SMS OTP, or both to verify."
        });
    }

    if (effectiveEmailOtp && !otpRegex.test(String(effectiveEmailOtp).trim())) {
        return res.status(400).json({ message: "Email OTP must be a valid 6-digit numeric code." });
    }

    if (smsOtp && !otpRegex.test(String(smsOtp).trim())) {
        return res.status(400).json({ message: "Mobile SMS OTP must be a valid 6-digit numeric code." });
    }

    next();
};

const validateResetPassword = (req, res, next) => {
    const { email, otp, emailOtp, smsOtp, newPassword } = req.body;

    if (!email || typeof email !== "string" || !email.trim() || !emailRegex.test(email.trim())) {
        return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const effectiveEmailOtp = emailOtp || otp;
    if (effectiveEmailOtp && !otpRegex.test(String(effectiveEmailOtp).trim())) {
        return res.status(400).json({ message: "Email OTP must be a valid 6-digit numeric code." });
    }

    if (smsOtp && !otpRegex.test(String(smsOtp).trim())) {
        return res.status(400).json({ message: "Mobile SMS OTP must be a valid 6-digit numeric code." });
    }

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
        return res.status(400).json({ message: "New password must be at least 6 characters long." });
    }

    next();
};

const validateNutritionProfile = (req, res, next) => {
    const {
        age,
        heightCm,
        weightKg,
        gender,
        activityLevel,
        dietaryPreference,
        primaryGoal,
        mealsPerDay,
        dailyFoodBudget,
        foodSource,
        mealPreparationPreference,
        breakfastTime,
        lunchTime,
        snackTime,
        dinnerTime
    } = req.body;

    // Validate biometrics ranges if supplied
    if (age !== undefined && age !== null && (isNaN(age) || age < 10 || age > 125)) {
        return res.status(400).json({ message: "Age must be a valid number between 10 and 125." });
    }

    if (heightCm !== undefined && heightCm !== null && (isNaN(heightCm) || heightCm < 40 || heightCm > 300)) {
        return res.status(400).json({ message: "Height must be a valid number between 40 cm and 300 cm." });
    }

    if (weightKg !== undefined && weightKg !== null && (isNaN(weightKg) || weightKg < 20 || weightKg > 500)) {
        return res.status(400).json({ message: "Weight must be a valid number between 20 kg and 500 kg." });
    }

    // Validate enums if supplied
    const validGenders = ["male", "female", "non-binary", "other", "prefer-not-to-say"];
    if (gender && !validGenders.includes(gender)) {
        return res.status(400).json({ message: "Invalid gender selected." });
    }

    const validActivityLevels = ["sedentary", "lightly-active", "moderately-active", "very-active", "extra-active"];
    if (activityLevel && !validActivityLevels.includes(activityLevel)) {
        return res.status(400).json({ message: "Invalid activity level selected." });
    }

    const validDietaryPreferences = [
        "omnivore", "vegetarian", "vegan", "pescatarian", "keto", "paleo", "low-carb", "halal", "kosher", "other"
    ];
    if (dietaryPreference && !validDietaryPreferences.includes(dietaryPreference)) {
        return res.status(400).json({ message: "Invalid dietary preference selected." });
    }

    const validGoals = [
        "muscle-gain", "fat-loss", "maintenance", "energy-boost", "heart-health", "balanced-wellness"
    ];
    if (primaryGoal && !validGoals.includes(primaryGoal)) {
        return res.status(400).json({ message: "Invalid primary goal selected." });
    }

    if (mealsPerDay !== undefined && mealsPerDay !== null && (isNaN(mealsPerDay) || mealsPerDay < 1 || mealsPerDay > 8)) {
        return res.status(400).json({ message: "Meals per day must be an integer between 1 and 8." });
    }

    const validBudgets = ["budget-friendly", "moderate", "premium", "flexible"];
    if (dailyFoodBudget && !validBudgets.includes(dailyFoodBudget)) {
        return res.status(400).json({ message: "Invalid daily food budget option." });
    }

    const validFoodSources = ["mostly-homecooked", "mix-home-and-dining", "mostly-meal-prep", "frequent-takeout"];
    if (foodSource && !validFoodSources.includes(foodSource)) {
        return res.status(400).json({ message: "Invalid food source option." });
    }

    const validPrepStyles = ["quick-under-20min", "batch-cooking", "weekend-prep", "enjoy-cooking"];
    if (mealPreparationPreference && !validPrepStyles.includes(mealPreparationPreference)) {
        return res.status(400).json({ message: "Invalid meal preparation preference." });
    }

    // Validate meal timings format (HH:MM)
    if (breakfastTime && !timeRegex.test(breakfastTime)) {
        return res.status(400).json({ message: "Breakfast time must be in HH:MM 24-hour format." });
    }
    if (lunchTime && !timeRegex.test(lunchTime)) {
        return res.status(400).json({ message: "Lunch time must be in HH:MM 24-hour format." });
    }
    if (snackTime && !timeRegex.test(snackTime)) {
        return res.status(400).json({ message: "Snack time must be in HH:MM 24-hour format." });
    }
    if (dinnerTime && !timeRegex.test(dinnerTime)) {
        return res.status(400).json({ message: "Dinner time must be in HH:MM 24-hour format." });
    }

    next();
};

module.exports = {
    validateRegister,
    validateLogin,
    validateForgotPassword,
    validateVerifyOtp,
    validateResetPassword,
    validateNutritionProfile
};
