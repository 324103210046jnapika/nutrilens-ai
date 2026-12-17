const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const { uploadSingleMealPhoto } = require("../middleware/uploadMiddleware");
const { analysisLimiter } = require("../middleware/rateLimiter");
const {
    createMealLog,
    uploadMealPhoto,
    analyzeMeal,
    updateMealLog,
    confirmFoodItem,
    getTodayMealLogs,
    getMealLog,
    deleteMealLog,
    getMealPhoto,
    getMealAnalysis
} = require("../controllers/mealLogController");

// All MealLog routes require active authenticated JWT session
router.use(protect);

// MealLog collections & today's logs
router.post("/", createMealLog);
router.get("/today", getTodayMealLogs);

// Individual MealLog lifecycle
router.get("/:id", getMealLog);
router.put("/:id", updateMealLog);
router.post("/:id/confirm-food", confirmFoodItem);
router.delete("/:id", deleteMealLog);

// Photo upload, streaming, and AI recognition analysis
router.post("/:id/photo", uploadSingleMealPhoto, uploadMealPhoto);
router.get("/:id/photo", getMealPhoto);
// Protect high-cost AI vision analysis endpoint with analysisLimiter
router.post("/:id/analyze", analysisLimiter, analyzeMeal);
router.get("/:id/analysis", getMealAnalysis);

module.exports = router;
