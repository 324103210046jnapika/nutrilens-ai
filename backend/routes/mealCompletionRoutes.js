const express = require("express");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const {
    toggleMealCompletion,
    getMealCompletions
} = require("../controllers/mealCompletionController");

// All completion routes require authenticated session
router.use(protect);

router.post("/toggle", toggleMealCompletion);
router.get("/", getMealCompletions);

module.exports = router;
