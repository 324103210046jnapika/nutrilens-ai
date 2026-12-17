const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
    getProfile,
    createProfile,
    updateProfile,
    deleteProfile
} = require("../controllers/nutritionProfileController");
const { validateNutritionProfile } = require("../middleware/validationMiddleware");

const router = express.Router();

// Apply auth protection to all nutrition profile endpoints
router.use(protect);

// GET /api/nutrition-profile
router.get("/", getProfile);

// POST /api/nutrition-profile
router.post("/", validateNutritionProfile, createProfile);

// PUT /api/nutrition-profile
router.put("/", validateNutritionProfile, updateProfile);

// DELETE /api/nutrition-profile
router.delete("/", deleteProfile);

module.exports = router;
