const express = require("express");
const { registerUser, loginUser } = require("../controllers/authController");
const { authLimiter } = require("../middleware/rateLimiter");
const { validateRegister, validateLogin } = require("../middleware/validationMiddleware");

const router = express.Router();

// POST /api/auth/register
router.post("/register", authLimiter, validateRegister, registerUser);

// POST /api/auth/login
router.post("/login", authLimiter, validateLogin, loginUser);

module.exports = router;