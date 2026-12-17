const express = require("express");
const protect = require("../middleware/authMiddleware");
const { getNutritionInsights } = require("../controllers/nutritionInsightsController");

const router = express.Router();

// Apply auth protection to all nutrition insights endpoints
router.use(protect);

// GET /api/nutrition-insights?period=14
router.get("/", getNutritionInsights);

module.exports = router;
