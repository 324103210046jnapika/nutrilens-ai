const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
    getMealPlans,
    getActiveMealPlan,
    getMealPlanById,
    createMealPlan,
    updateMealPlan,
    deleteMealPlan
} = require("../controllers/mealPlanController");

const router = express.Router();

// Apply auth protection to all meal plan endpoints
router.use(protect);

// GET /api/meal-plans (List user's meal plans)
router.get("/", getMealPlans);

// GET /api/meal-plans/active (Retrieve current active meal plan)
router.get("/active", getActiveMealPlan);

// GET /api/meal-plans/:id (Retrieve specific meal plan)
router.get("/:id", getMealPlanById);

// POST /api/meal-plans (Generate & Save a new meal plan)
router.post("/", createMealPlan);

// PUT /api/meal-plans/:id (Update or activate an existing meal plan)
router.put("/:id", updateMealPlan);

// DELETE /api/meal-plans/:id (Delete a meal plan)
router.delete("/:id", deleteMealPlan);

module.exports = router;
