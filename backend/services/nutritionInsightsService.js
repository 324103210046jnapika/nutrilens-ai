const mongoose = require("mongoose");
const MealLog = require("../models/MealLog");
const MealPlan = require("../models/MealPlan");
const NutritionProfile = require("../models/NutritionProfile");
const nutritionDatabaseService = require("./nutritionDatabaseService");

/**
 * NutriLens AI - Deterministic Nutrition Insights & Trend Analytics Service
 * 
 * Aggregates user-scoped historical MealLogs, MealPlans, and NutritionProfiles
 * to produce deterministic 7/14/30-day nutrition trends, adherence rates,
 * pattern detection, focus areas, and positive trends.
 * 
 * Guiding Principles:
 * 1. Strict multi-user scoping (always by userId).
 * 2. 100% deterministic calculations (no external AI hallucinations for numbers).
 * 3. Consistent ISO YYYY-MM-DD server-side date grouping.
 * 4. Medical disclaimer & cautious language ("possible low-intake pattern").
 */

/**
 * Converts a Date object or ISO string into a canonical YYYY-MM-DD string
 */
function toDateKey(date) {
    if (!date) return "";
    const d = new Date(date);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().split("T")[0];
}

/**
 * Generates an ordered array of YYYY-MM-DD date keys for the given period ending today
 */
function getDateKeysForPeriod(periodDays) {
    const keys = [];
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    for (let i = periodDays - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setUTCDate(today.getUTCDate() - i);
        keys.push(d.toISOString().split("T")[0]);
    }
    return keys;
}

/**
 * Aggregates nutrition data and computes comprehensive insights for an authenticated user
 * 
 * @param {string|mongoose.Types.ObjectId} userId - Authenticated user ID
 * @param {number} periodDays - 7, 14, or 30 days (default 14)
 * @returns {Promise<Object>} Structured analytics response
 */
async function getNutritionInsights(userId, periodDays = 14) {
    const validPeriod = [7, 14, 30].includes(Number(periodDays)) ? Number(periodDays) : 14;

    // Calculate start timestamp (beginning of the day `validPeriod - 1` days ago)
    const startDate = new Date();
    startDate.setUTCHours(0, 0, 0, 0);
    startDate.setUTCDate(startDate.getUTCDate() - (validPeriod - 1));

    // Fetch user-scoped records concurrently
    const [profile, activePlan, logs] = await Promise.all([
        NutritionProfile.findOne({ user: userId }).lean(),
        MealPlan.findOne({
            user: userId,
            $or: [{ status: "active" }, { isActive: true }]
        }).lean(),
        MealLog.find({
            user: userId,
            mealDate: { $gte: startDate }
        })
            .sort({ mealDate: 1 })
            .lean()
    ]);

    // 1. Meal Logging Counts
    const totalLoggedMeals = logs.length;
    const analyzedMeals = logs.filter((l) => ["analyzed", "confirmed"].includes(l.recognitionStatus)).length;
    const confirmedMeals = logs.filter((l) => l.recognitionStatus === "confirmed").length;

    // Estimate planned meals in period
    const mealsPerDay = profile?.mealsPerDay || activePlan?.planPreferences?.mealsPerDay || 3;
    const totalPlannedMeals = activePlan?.meals?.length
        ? Math.min(activePlan.meals.length, mealsPerDay * validPeriod)
        : mealsPerDay * validPeriod;

    // 2. Date grouping and daily nutrition totals
    const dateKeys = getDateKeysForPeriod(validPeriod);
    const dayMap = {};

    dateKeys.forEach((key) => {
        dayMap[key] = {
            date: key,
            calories: 0,
            protein: 0,
            carbohydrates: 0,
            fat: 0,
            fiber: 0,
            iron: 0,
            calcium: 0,
            adherenceSum: 0,
            loggedMealsCount: 0,
            meals: []
        };
    });

    logs.forEach((log) => {
        const logDateKey = toDateKey(log.mealDate || log.createdAt);
        if (!dayMap[logDateKey]) {
            // If slightly outside window boundary, group into first/last or ignore
            return;
        }

        const day = dayMap[logDateKey];
        day.loggedMealsCount += 1;
        day.meals.push(log);

        // Calculate macro & micro nutrition from confirmed foods or fallback
        const foodItems = log.confirmedFoods?.length > 0 ? log.confirmedFoods : log.detectedFoods || [];

        let mealCalories = log.totalEstimatedCalories || 0;
        let mealProtein = log.totalEstimatedProteinGrams || 0;
        let mealCarbs = log.totalEstimatedCarbsGrams || 0;
        let mealFats = log.totalEstimatedFatsGrams || 0;
        let mealFiber = 0;
        let mealIron = 0;
        let mealCalcium = 0;

        if (foodItems.length > 0) {
            foodItems.forEach((item) => {
                const grams = Number(item.estimatedGrams) || 100;
                const dbInfo = nutritionDatabaseService.lookupNutrition(item.name, grams);
                mealFiber += dbInfo.fiber || 0;
                mealIron += dbInfo.iron || 0;
                mealCalcium += dbInfo.calcium || 0;

                if (!log.totalEstimatedCalories && dbInfo.calories) {
                    mealCalories += dbInfo.calories;
                    mealProtein += dbInfo.protein;
                    mealCarbs += dbInfo.carbs;
                    mealFats += dbInfo.fats;
                }
            });
        }

        // Apply consumption amount scaling if full meal wasn't consumed
        const consumptionMultipliers = {
            full: 1.0,
            most: 0.75,
            half: 0.5,
            small: 0.25,
            custom: 1.0
        };
        const multiplier = consumptionMultipliers[log.consumptionAmount] || 1.0;

        day.calories += Math.round(mealCalories * (log.totalEstimatedCalories ? 1.0 : multiplier));
        day.protein += +(mealProtein * (log.totalEstimatedProteinGrams ? 1.0 : multiplier)).toFixed(1);
        day.carbohydrates += +(mealCarbs * (log.totalEstimatedCarbsGrams ? 1.0 : multiplier)).toFixed(1);
        day.fat += +(mealFats * (log.totalEstimatedFatsGrams ? 1.0 : multiplier)).toFixed(1);
        day.fiber += +(mealFiber * multiplier).toFixed(1);
        day.iron += +(mealIron * multiplier).toFixed(1);
        day.calcium += Math.round(mealCalcium * multiplier);

        // Meal adherence estimate (Full=100%, Most=75%, Half=50%, Small=25%)
        const mealAdherence = Math.round(multiplier * 100);
        day.adherenceSum += mealAdherence;
    });

    // 3. Build Daily Nutrition Trend array & compute period aggregates
    const nutritionTrend = [];
    const dailyAdherences = [];
    let periodTotalCalories = 0;
    let periodTotalProtein = 0;
    let periodTotalCarbs = 0;
    let periodTotalFat = 0;
    let periodTotalFiber = 0;
    let periodTotalIron = 0;
    let periodTotalCalcium = 0;
    let totalAdherenceSum = 0;
    let totalAdherenceCount = 0;

    let weekdayAdherenceSum = 0;
    let weekdayCount = 0;
    let weekendAdherenceSum = 0;
    let weekendCount = 0;

    const loggedDaysKeys = [];

    dateKeys.forEach((key) => {
        const day = dayMap[key];
        const dayAdherence =
            day.loggedMealsCount > 0 ? Math.round(day.adherenceSum / day.loggedMealsCount) : 0;

        if (day.loggedMealsCount > 0) {
            loggedDaysKeys.push(key);
            dailyAdherences.push({ date: key, adherence: dayAdherence });
            totalAdherenceSum += dayAdherence;
            totalAdherenceCount += 1;

            periodTotalCalories += day.calories;
            periodTotalProtein += day.protein;
            periodTotalCarbs += day.carbohydrates;
            periodTotalFat += day.fat;
            periodTotalFiber += day.fiber;
            periodTotalIron += day.iron;
            periodTotalCalcium += day.calcium;

            const d = new Date(key);
            const dayOfWeek = d.getUTCDay(); // 0 = Sunday, 6 = Saturday
            if (dayOfWeek === 0 || dayOfWeek === 6) {
                weekendAdherenceSum += dayAdherence;
                weekendCount += 1;
            } else {
                weekdayAdherenceSum += dayAdherence;
                weekdayCount += 1;
            }
        }

        nutritionTrend.push({
            date: key,
            calories: day.calories,
            protein: +day.protein.toFixed(1),
            carbohydrates: +day.carbohydrates.toFixed(1),
            fat: +day.fat.toFixed(1),
            fiber: +day.fiber.toFixed(1),
            iron: +day.iron.toFixed(1),
            calcium: Math.round(day.calcium),
            adherence: dayAdherence,
            mealsLogged: day.loggedMealsCount
        });
    });

    const loggedDaysCount = loggedDaysKeys.length;
    const overallAdherence =
        totalAdherenceCount > 0 ? Math.round(totalAdherenceSum / totalAdherenceCount) : 0;

    // Average daily values across active logged days (or defaults)
    const divisor = Math.max(1, loggedDaysCount);
    const avgDailyCalories = Math.round(periodTotalCalories / divisor);
    const avgDailyProtein = +(periodTotalProtein / divisor).toFixed(1);
    const avgDailyCarbs = +(periodTotalCarbs / divisor).toFixed(1);
    const avgDailyFat = +(periodTotalFat / divisor).toFixed(1);
    const avgDailyFiber = +(periodTotalFiber / divisor).toFixed(1);
    const avgDailyIron = +(periodTotalIron / divisor).toFixed(1);
    const avgDailyCalcium = Math.round(periodTotalCalcium / divisor);

    // 4. Planned Targets (From Active Plan, Nutrition Profile, or Reference Targets)
    const targetCalories = activePlan?.targetDailyCalories || 2000;
    const targetProtein = activePlan?.targetDailyProteinGrams || (profile?.primaryGoal === "muscle-gain" ? 110 : 75);
    const targetCarbs = 220;
    const targetFat = 60;
    const targetFiber = 28;
    const targetIron = 14;
    const targetCalcium = 850;

    // 5. Categorize Nutrition Status (Grounded target comparison)
    const computeStatus = (actual, target) => {
        if (loggedDaysCount === 0) {
            return { status: "no-data", label: "No logged meals yet" };
        }
        const ratio = actual / target;
        if (ratio >= 0.85) {
            return { status: "within-target", label: "Within recent target" };
        } else if (ratio >= 0.65) {
            return { status: "slightly-below", label: "Slightly below planned target" };
        } else {
            return { status: "attention", label: "Possible low-intake pattern" };
        }
    };

    const nutritionStatus = {
        protein: {
            ...computeStatus(avgDailyProtein, targetProtein),
            actual: avgDailyProtein,
            target: targetProtein,
            unit: "g"
        },
        iron: {
            ...computeStatus(avgDailyIron, targetIron),
            actual: avgDailyIron,
            target: targetIron,
            unit: "mg"
        },
        calcium: {
            ...computeStatus(avgDailyCalcium, targetCalcium),
            actual: avgDailyCalcium,
            target: targetCalcium,
            unit: "mg"
        },
        fiber: {
            ...computeStatus(avgDailyFiber, targetFiber),
            actual: avgDailyFiber,
            target: targetFiber,
            unit: "g"
        },
        calories: {
            ...computeStatus(avgDailyCalories, targetCalories),
            actual: avgDailyCalories,
            target: targetCalories,
            unit: "kcal"
        }
    };

    // 6. Repeated Pattern Detection
    const patterns = [];

    if (loggedDaysCount < 2) {
        patterns.push({
            id: "insufficient-data",
            category: "Initial Baseline",
            icon: "🌱",
            title: "Building Your Baseline",
            description: "Not enough logged meals yet to identify a reliable pattern. Keep logging for 3-5 days to unlock personalized trend analysis.",
            recommendation: "Log your next meal to start tracking your daily progress.",
            action: { label: "Log a Meal", targetRoute: "/meal-capture" }
        });
    } else {
        // A. Breakfast Protein Pattern
        const breakfastLogs = logs.filter((l) => l.mealType === "breakfast");
        if (breakfastLogs.length >= 2) {
            const lowProteinBreakfasts = breakfastLogs.filter(
                (l) => (l.totalEstimatedProteinGrams || 0) < 15
            );
            if (lowProteinBreakfasts.length >= Math.ceil(breakfastLogs.length * 0.5)) {
                patterns.push({
                    id: "breakfast-protein",
                    category: "Breakfast Protein",
                    icon: "🍳",
                    title: "Breakfast Protein Opportunity",
                    description: `Protein was below the planned target on ${lowProteinBreakfasts.length} of your last ${breakfastLogs.length} logged breakfast days.`,
                    recommendation: "Adding a consistent morning protein source (like Greek yogurt, paneer, eggs, or sprouts) will help sustain morning energy.",
                    action: { label: "Adjust Meal Plan", targetRoute: "/meal-planner-builder" }
                });
            }
        }

        // B. Meal Logging Consistency
        if (loggedDaysCount >= Math.ceil(validPeriod * 0.5)) {
            patterns.push({
                id: "meal-consistency",
                category: "Logging Consistency",
                icon: "🥗",
                title: "Consistent Meal Tracking",
                description: `You logged meals consistently on ${loggedDaysCount} of the last ${validPeriod} days (${Math.round((loggedDaysCount / validPeriod) * 100)}% coverage).`,
                recommendation: "Maintaining this steady logging cadence gives NutriLens the most accurate picture of your nutrition.",
                action: { label: "View Logged Meals", targetRoute: "/meal-planner" }
            });
        }

        // C. Weekend vs Weekday Adherence
        if (weekdayCount >= 2 && weekendCount >= 1) {
            const avgWeekday = Math.round(weekdayAdherenceSum / weekdayCount);
            const avgWeekend = Math.round(weekendAdherenceSum / weekendCount);

            if (avgWeekday - avgWeekend >= 15) {
                patterns.push({
                    id: "weekend-adherence",
                    category: "Weekly Rhythm",
                    icon: "📅",
                    title: "Weekend vs Weekday Variance",
                    description: `Weekend meal adherence (${avgWeekend}%) has been lower than weekday adherence (${avgWeekday}%).`,
                    recommendation: "Planning quick, flexible weekend meals ahead of time can help you stay closer to your plan during leisure days.",
                    action: { label: "Ask AI Coach", targetRoute: "/ai-coach" }
                });
            }
        }
    }

    // 7. Deterministic Focus Areas (Up to 3)
    const focusAreas = [];
    if (nutritionStatus.protein.status === "attention" || nutritionStatus.protein.status === "slightly-below") {
        focusAreas.push({
            id: "focus-protein",
            title: "Increase breakfast & snack protein consistency",
            description: `Your average daily protein is ${avgDailyProtein}g (target: ${targetProtein}g). Aim to add high-protein anchors across your meals.`,
            actionLabel: "Ask AI Coach",
            targetRoute: "/ai-coach"
        });
    }

    if (nutritionStatus.iron.status === "attention" || nutritionStatus.iron.status === "slightly-below") {
        focusAreas.push({
            id: "focus-iron",
            title: "Incorporate iron-dense plant or poultry foods",
            description: "Include foods such as spinach, lentils, chickpeas, or lean meats paired with Vitamin C to support iron absorption.",
            actionLabel: "View Food Swaps",
            targetRoute: "/ai-coach"
        });
    }

    if (nutritionStatus.fiber.status === "attention" || nutritionStatus.fiber.status === "slightly-below") {
        focusAreas.push({
            id: "focus-fiber",
            title: "Maintain fiber-rich whole foods",
            description: `Current daily fiber estimate is ${avgDailyFiber}g (target: ${targetFiber}g). Focus on oats, whole wheat chapatis, and legumes.`,
            actionLabel: "Ask AI Coach",
            targetRoute: "/ai-coach"
        });
    }

    if (focusAreas.length < 3 && loggedDaysCount < Math.ceil(validPeriod * 0.6)) {
        focusAreas.push({
            id: "focus-logging",
            title: "Improve meal logging consistency",
            description: "Log at least 2 meals daily to unlock full 14-day micronutrient and trend accuracy.",
            actionLabel: "Log a Meal",
            targetRoute: "/meal-capture"
        });
    }

    if (focusAreas.length === 0) {
        focusAreas.push({
            id: "focus-maintain",
            title: "Maintain balanced meal variety",
            description: "Your logged meals are closely tracking your targets. Continue your varied protein and vegetable intake.",
            actionLabel: "Ask AI Coach",
            targetRoute: "/ai-coach"
        });
    }

    // 8. Positive Trends
    const positiveTrends = [];
    if (overallAdherence >= 75) {
        positiveTrends.push({
            title: "Strong Plan Adherence",
            description: `Your overall meal plan adherence is strong at ${overallAdherence}% across logged days.`
        });
    }

    if (loggedDaysCount >= 3) {
        const half = Math.floor(dailyAdherences.length / 2);
        const firstHalf = dailyAdherences.slice(0, half);
        const secondHalf = dailyAdherences.slice(half);

        if (firstHalf.length > 0 && secondHalf.length > 0) {
            const avg1 = Math.round(firstHalf.reduce((a, b) => a + b.adherence, 0) / firstHalf.length);
            const avg2 = Math.round(secondHalf.reduce((a, b) => a + b.adherence, 0) / secondHalf.length);
            if (avg2 >= avg1 + 5) {
                positiveTrends.push({
                    title: "Adherence Momentum",
                    description: `Meal plan adherence improved from ${avg1}% to ${avg2}% over the latter part of your logged days.`
                });
            }
        }
    }

    if (loggedDaysCount >= 4) {
        positiveTrends.push({
            title: "Building a Routine",
            description: `You logged meals consistently on ${loggedDaysCount} of the last ${validPeriod} days.`
        });
    }

    if (nutritionStatus.fiber.status === "within-target") {
        positiveTrends.push({
            title: "Consistent Fiber Intake",
            description: "Fiber intake has remained consistently aligned with your daily nutrition target."
        });
    }

    if (positiveTrends.length === 0 && loggedDaysCount > 0) {
        positiveTrends.push({
            title: "First Steps Logged",
            description: "You have started tracking your meals. Continue for several consecutive days to see positive momentum."
        });
    }

    // 9. NutriLens Core Recommendation
    let recommendationText = "Your nutrition patterns are tracking well against your planned goals. Keep up your balanced meal routine!";
    if (nutritionStatus.protein.status !== "within-target") {
        recommendationText = "Your recent meal pattern suggests adding a consistent protein source could help you stay closer to your planned target.";
    } else if (overallAdherence < 70 && loggedDaysCount >= 2) {
        recommendationText = "Focusing on 1-2 consistent planned meals per day will help build your routine without feeling overwhelming.";
    }

    // 10. Quick Food Swaps
    const quickFoodSwaps = [
        {
            missingFood: "Low Morning Protein",
            options: ["Greek Yogurt / Curd (100g)", "Paneer (80g)", "Sprouts Salad (1 cup)", "Hard Boiled Egg / Tofu"],
            category: "Protein Boost"
        },
        {
            missingFood: "Refined Grains / Low Fiber",
            options: ["Whole Wheat Chapati", "Oats Porridge with Seeds", "Cooked Quinoa", "Steamed Spinach Bowl"],
            category: "Iron & Fiber Boost"
        }
    ];

    return {
        period: validPeriod,
        summary: {
            plannedMeals: totalPlannedMeals,
            loggedMeals: totalLoggedMeals,
            analyzedMeals,
            confirmedMeals,
            adherencePercentage: overallAdherence,
            loggedDaysCount
        },
        nutritionTrend,
        nutritionStatus,
        patterns,
        focusAreas: focusAreas.slice(0, 3),
        positiveTrends: positiveTrends.slice(0, 3),
        recommendation: {
            text: recommendationText,
            actions: [
                { label: "Adjust Meal Plan", targetRoute: "/meal-planner-builder" },
                { label: "Ask AI Coach", targetRoute: "/ai-coach" }
            ]
        },
        quickFoodSwaps,
        disclaimer: "Nutrition values shown here are estimates based on your logged meals, confirmed foods, estimated portions, and available nutrition reference data. These estimates are not a medical diagnosis."
    };
}

module.exports = {
    getNutritionInsights,
    toDateKey,
    getDateKeysForPeriod
};
