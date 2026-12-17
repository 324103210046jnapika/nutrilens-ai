const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");
const dotenv = require("dotenv");

const path = require("path");

dotenv.config({ path: path.resolve(__dirname, ".env") });

const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

const app = express();

// Secure HTTP response headers via Helmet
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: "cross-origin" }, // Allows authenticated photo streaming from /api/meal-logs/:id/photo
        contentSecurityPolicy: process.env.NODE_ENV === "production" ? undefined : false
    })
);

// Configure CORS: supports comma-separated CLIENT_URL origins and standard local development ports
const configuredOrigins = (process.env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const defaultAllowedOrigins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001"
];

const allowedOrigins = Array.from(new Set([...configuredOrigins, ...defaultAllowedOrigins]));

app.use(
    cors({
        origin: function (origin, callback) {
            // Allow requests with no origin (e.g. mobile apps, curl, Postman, server-to-server)
            if (!origin || allowedOrigins.includes(origin)) {
                callback(null, true);
            } else {
                callback(null, false);
            }
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"]
    })
);

app.use(express.json());

// Mount API routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/user", require("./routes/userRoutes"));
app.use("/api/password", require("./routes/passwordRoutes"));
app.use("/api/nutrition-profile", require("./routes/nutritionProfileRoutes"));
app.use("/api/meal-plans", require("./routes/mealPlanRoutes"));
app.use("/api/meal-logs", require("./routes/mealLogRoutes"));
app.use("/api/ai-coach", require("./routes/aiCoachRoutes"));
app.use("/api/nutrition-insights", require("./routes/nutritionInsightRoutes"));
app.use("/api/push", require("./routes/pushRoutes"));
app.use("/api/meal-completions", require("./routes/mealCompletionRoutes"));

// Catch 404 for unhandled API routes
app.use(notFoundHandler);

// Centralized error-handling middleware
app.use(errorHandler);

// Database connection and server initialization
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/nutrition_app";
const { startAlarmScheduler } = require("./services/mealAlarmService");

mongoose
    .connect(MONGO_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully.");
        startAlarmScheduler();
        console.log("Smart Meal Alarm Scheduler initialized.");
        app.listen(PORT, () => {
            console.log(`NutriLens API Server running on port ${PORT} [${process.env.NODE_ENV || "development"}]`);
        });
    })
    .catch((error) => {
        console.error("MongoDB Connection Fatal Error:", error.message);
        process.exit(1);
    });
