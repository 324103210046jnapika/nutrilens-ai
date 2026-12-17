/**
 * NutriLens AI - Planned vs Actual Meal Analysis & Nutrition Delta Service
 * 
 * Provides deterministic, grounded nutritional variance calculations,
 * plan adherence scoring, and practical food swap recommendations.
 */

// Food database with macro and micronutrient density estimates (per 100g)
const FOOD_NUTRITION_DATABASE = {
    "rice": { calories: 130, protein: 2.7, carbs: 28, fats: 0.3, fiber: 0.4, iron: 0.2, calcium: 10 },
    "brown rice": { calories: 111, protein: 2.6, carbs: 23, fats: 0.9, fiber: 1.8, iron: 0.4, calcium: 10 },
    "dal": { calories: 116, protein: 9, carbs: 20, fats: 0.4, fiber: 7.9, iron: 3.3, calcium: 19 },
    "lentil soup": { calories: 116, protein: 9, carbs: 20, fats: 0.4, fiber: 7.9, iron: 3.3, calcium: 19 },
    "curd": { calories: 61, protein: 3.5, carbs: 4.7, fats: 3.3, fiber: 0, iron: 0.1, calcium: 121 },
    "yogurt": { calories: 61, protein: 3.5, carbs: 4.7, fats: 3.3, fiber: 0, iron: 0.1, calcium: 121 },
    "greek yogurt": { calories: 97, protein: 10, carbs: 3.6, fats: 5.0, fiber: 0, iron: 0.1, calcium: 110 },
    "vegetable curry": { calories: 75, protein: 2, carbs: 10, fats: 3, fiber: 2.5, iron: 1.1, calcium: 35 },
    "mixed vegetables": { calories: 50, protein: 2, carbs: 9, fats: 0.5, fiber: 3, iron: 1.0, calcium: 30 },
    "chicken": { calories: 165, protein: 31, carbs: 0, fats: 3.6, fiber: 0, iron: 1.0, calcium: 15 },
    "grilled chicken": { calories: 165, protein: 31, carbs: 0, fats: 3.6, fiber: 0, iron: 1.0, calcium: 15 },
    "salmon": { calories: 208, protein: 20, carbs: 0, fats: 13, fiber: 0, iron: 0.8, calcium: 9 },
    "baked salmon": { calories: 208, protein: 20, carbs: 0, fats: 13, fiber: 0, iron: 0.8, calcium: 9 },
    "paneer": { calories: 265, protein: 18, carbs: 1.2, fats: 20.8, fiber: 0, iron: 0.2, calcium: 208 },
    "tofu": { calories: 76, protein: 8, carbs: 1.9, fats: 4.8, fiber: 0.3, iron: 5.4, calcium: 350 },
    "eggs": { calories: 143, protein: 12.6, carbs: 0.7, fats: 9.5, fiber: 0, iron: 1.8, calcium: 56 },
    "scrambled eggs": { calories: 148, protein: 10, carbs: 1.0, fats: 11, fiber: 0, iron: 1.6, calcium: 50 },
    "spinach": { calories: 23, protein: 2.9, carbs: 3.6, fats: 0.4, fiber: 2.2, iron: 2.7, calcium: 99 },
    "broccoli": { calories: 34, protein: 2.8, carbs: 6.6, fats: 0.4, fiber: 2.6, iron: 0.7, calcium: 47 },
    "quinoa": { calories: 120, protein: 4.4, carbs: 21.3, fats: 1.9, fiber: 2.8, iron: 1.5, calcium: 17 },
    "asparagus": { calories: 20, protein: 2.2, carbs: 3.9, fats: 0.1, fiber: 2.1, iron: 2.1, calcium: 24 },
    "avocado": { calories: 160, protein: 2, carbs: 8.5, fats: 14.7, fiber: 6.7, iron: 0.6, calcium: 12 },
    "bread": { calories: 265, protein: 9, carbs: 49, fats: 3.2, fiber: 2.7, iron: 3.6, calcium: 260 },
    "sourdough": { calories: 240, protein: 8, carbs: 48, fats: 1.5, fiber: 2.4, iron: 2.8, calcium: 180 },
    "oatmeal": { calories: 68, protein: 2.4, carbs: 12, fats: 1.4, fiber: 1.7, iron: 0.9, calcium: 80 },
    "berries": { calories: 57, protein: 0.7, carbs: 14.5, fats: 0.3, fiber: 2.4, iron: 0.4, calcium: 16 },
    "almonds": { calories: 579, protein: 21, carbs: 22, fats: 50, fiber: 12.5, iron: 3.7, calcium: 269 },
    "nuts": { calories: 590, protein: 20, carbs: 20, fats: 52, fiber: 10, iron: 3.5, calcium: 250 },
    "salad": { calories: 30, protein: 1.5, carbs: 6, fats: 0.3, fiber: 2, iron: 1.2, calcium: 40 }
};

// Practical Food Swaps catalog for missing planned items
const FOOD_SWAP_CATALOG = {
    "curd": [
        { name: "Plain Greek Yogurt", benefit: "High protein & rich in probiotic calcium (~15g protein, 120mg calcium)" },
        { name: "Fresh Paneer Cubes", benefit: "Nutrient-dense calcium and casein protein (~18g protein)" },
        { name: "Fortified Soy Yogurt", benefit: "Plant-based calcium & gut-friendly active cultures" }
    ],
    "yogurt": [
        { name: "Cottage Cheese / Paneer", benefit: "Rich in slow-digesting protein and calcium" },
        { name: "Kefir / Buttermilk", benefit: "Probiotic digestive support and hydration" }
    ],
    "dal": [
        { name: "Boiled Chickpeas (Chana)", benefit: "High complex carbohydrates and dietary fiber (~15g protein)" },
        { name: "Edamame Beans", benefit: "Complete plant protein with essential amino acids" },
        { name: "Tofu Cubes", benefit: "Low carb, high calcium and iron alternative" }
    ],
    "chicken": [
        { name: "Grilled Salmon or White Fish", benefit: "Lean protein packed with heart-healthy Omega-3 fatty acids" },
        { name: "Tofu or Tempeh", benefit: "Plant-based lean protein with healthy isoflavones" },
        { name: "Hard Boiled Eggs", benefit: "High-quality complete protein and choline" }
    ],
    "salmon": [
        { name: "Mackerel or Sardines", benefit: "High in Omega-3 DHA/EPA and protein" },
        { name: "Walnuts + Chia Seed Pudding", benefit: "Plant-based Omega-3 alpha-linolenic acid" }
    ],
    "spinach": [
        { name: "Steamed Kale or Collards", benefit: "Dense in Vitamin K, lutein, and non-heme iron" },
        { name: "Steamed Broccoli Florets", benefit: "High in Vitamin C, folate, and digestive fiber" }
    ],
    "vegetable curry": [
        { name: "Steamed Mixed Veggies with Olive Oil", benefit: "Rich in micronutrients and antioxidants with minimal sodium" },
        { name: "Raw Garden Salad Bowl", benefit: "High fiber and hydrating phytonutrients" }
    ],
    "rice": [
        { name: "Cooked Quinoa", benefit: "Complete protein grain with lower glycemic load" },
        { name: "Roasted Sweet Potato", benefit: "Complex carbs rich in Beta-Carotene Vitamin A" },
        { name: "Cauliflower Rice", benefit: "Ultra low-carb, high fiber alternative" }
    ]
};

/**
 * Normalizes food item strings for comparison.
 */
function normalizeName(name) {
    if (!name || typeof name !== "string") return "";
    return name
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "")
        .replace(/\b(steamed|grilled|baked|boiled|roasted|plain|fresh|organic|cooked|raw|large|small|medium|bowl|cup|plate|serving)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Checks if two food names match via exact match, substring, or token overlap.
 */
function isFoodMatch(nameA, nameB) {
    const normA = normalizeName(nameA);
    const normB = normalizeName(nameB);

    if (!normA || !normB) return false;
    if (normA === normB) return true;
    if (normA.includes(normB) || normB.includes(normA)) return true;

    const tokensA = normA.split(" ").filter((t) => t.length > 2);
    const tokensB = normB.split(" ").filter((t) => t.length > 2);

    return tokensA.some((tA) => tokensB.includes(tA));
}

const nutritionDatabaseService = require("./nutritionDatabaseService");

/**
 * Looks up nutrient density per 100g for a food item using unified database.
 */
function getNutrientProfile(name) {
    const res = nutritionDatabaseService.lookupNutrition(name, 100);
    return {
        calories: res.estimatedCalories,
        protein: res.estimatedProteinGrams,
        carbs: res.estimatedCarbsGrams,
        fats: res.estimatedFatsGrams,
        fiber: res.estimatedFiberGrams,
        iron: res.estimatedIronMg,
        calcium: res.estimatedCalciumMg
    };
}

/**
 * Sums micronutrients from food items array.
 */
function calculateAggregateNutrition(items = [], multiplier = 1.0) {
    const totals = items.reduce(
        (acc, item) => {
            const grams = Number(item.estimatedGrams) || 100;
            const profile = getNutrientProfile(item.name || "");
            const ratio = grams / 100;

            acc.calories += item.estimatedCalories !== undefined ? Number(item.estimatedCalories) : Math.round(profile.calories * ratio);
            acc.protein += item.estimatedProteinGrams !== undefined ? Number(item.estimatedProteinGrams) : +(profile.protein * ratio).toFixed(1);
            acc.carbs += item.estimatedCarbsGrams !== undefined ? Number(item.estimatedCarbsGrams) : +(profile.carbs * ratio).toFixed(1);
            acc.fats += item.estimatedFatsGrams !== undefined ? Number(item.estimatedFatsGrams) : +(profile.fats * ratio).toFixed(1);
            acc.fiber += +(profile.fiber * ratio).toFixed(1);
            acc.iron += +(profile.iron * ratio).toFixed(1);
            acc.calcium += Math.round(profile.calcium * ratio);

            return acc;
        },
        { calories: 0, protein: 0, carbs: 0, fats: 0, fiber: 0, iron: 0, calcium: 0 }
    );

    return {
        calories: Math.round(totals.calories * multiplier),
        protein: +(totals.protein * multiplier).toFixed(1),
        carbs: +(totals.carbs * multiplier).toFixed(1),
        fats: +(totals.fats * multiplier).toFixed(1),
        fiber: +(totals.fiber * multiplier).toFixed(1),
        iron: +(totals.iron * multiplier).toFixed(1),
        calcium: Math.round(totals.calcium * multiplier)
    };
}

/**
 * Main Analysis Service Function:
 * Analyzes confirmed meal log intake against active meal plan.
 * 
 * @param {Object} params
 * @param {Object} [params.plannedMeal] - Scheduled meal from active MealPlan
 * @param {Object} params.mealLog - Confirmed user MealLog document
 * @returns {Object} Structured analysis result
 */
const analyzeMealAgainstPlan = ({ plannedMeal, mealLog }) => {
    const plannedFoodList = plannedMeal?.foodItems || [];
    const actualFoodList = mealLog?.confirmedFoods || [];

    let consumptionMultiplier = 1.0;
    if (mealLog?.consumptionAmount === "custom") {
        const customPct = Number(mealLog.customConsumptionPercentage);
        consumptionMultiplier = (!isNaN(customPct) && customPct > 0) ? customPct / 100 : 1.0;
    } else {
        const multipliers = {
            full: 1.0,
            most: 0.75,
            half: 0.5,
            small: 0.25
        };
        consumptionMultiplier = multipliers[mealLog?.consumptionAmount] || 1.0;
    }

    // Matching Algorithm
    const matchedItems = [];
    const missingItems = [];
    const unmatchedActuals = [...actualFoodList];

    plannedFoodList.forEach((plannedItem) => {
        const actualIndex = unmatchedActuals.findIndex((act) => isFoodMatch(plannedItem.name, act.name));

        if (actualIndex !== -1) {
            const matchedActual = unmatchedActuals[actualIndex];
            matchedItems.push({
                plannedName: plannedItem.name,
                plannedPortion: plannedItem.estimatedPortion || "1 serving",
                actualName: matchedActual.name,
                actualPortion: `${matchedActual.portion || "1"} ${matchedActual.unit || "serving"}`,
                matched: true,
                status: "matched"
            });
            unmatchedActuals.splice(actualIndex, 1);
        } else {
            missingItems.push({
                plannedName: plannedItem.name,
                plannedPortion: plannedItem.estimatedPortion || "1 serving",
                matched: false,
                status: "missing",
                note: "Not detected or consumed"
            });
        }
    });

    const additionalItems = unmatchedActuals.map((add) => ({
        actualName: add.name,
        actualPortion: `${add.portion || "1"} ${add.unit || "serving"}`,
        matched: false,
        status: "additional",
        note: "Added to planned meal"
    }));

    // Calculate Adherence Score & Empty Data Handling
    const totalPlanned = plannedFoodList.length;
    const totalActual = actualFoodList.length;
    const hasData = totalActual > 0;
    const hasPlan = totalPlanned > 0;

    let adherencePercentage = null;
    let isInsufficientData = false;
    let isUnplanned = false;

    if (!hasData && !hasPlan) {
        adherencePercentage = null;
        isInsufficientData = true;
    } else if (!hasData && hasPlan) {
        adherencePercentage = 0;
        isInsufficientData = true;
    } else if (hasData && !hasPlan) {
        // Logged foods exist, but no planned meal was configured
        adherencePercentage = null;
        isUnplanned = true;
    } else {
        // Both planned and actual foods exist
        adherencePercentage = Math.round((matchedItems.length / totalPlanned) * 100);
    }

    // Nutrition Comparison
    const plannedNutrition = plannedMeal && hasPlan
        ? {
            calories: plannedMeal.estimatedCalories || 500,
            protein: plannedMeal.estimatedProteinGrams || 25,
            carbs: plannedMeal.estimatedCarbsGrams || 50,
            fats: plannedMeal.estimatedFatsGrams || 15,
            ...calculateAggregateNutrition(plannedFoodList, 1.0)
        }
        : hasPlan
            ? { calories: 500, protein: 25, carbs: 50, fats: 15, fiber: 5, iron: 2.0, calcium: 100 }
            : { calories: 0, protein: 0, carbs: 0, fats: 0, fiber: 0, iron: 0, calcium: 0 };

    const actualAggregated = calculateAggregateNutrition(actualFoodList, consumptionMultiplier);

    const actualNutrition = {
        calories: mealLog?.totalEstimatedCalories || actualAggregated.calories || 0,
        protein: mealLog?.totalEstimatedProteinGrams !== undefined ? mealLog.totalEstimatedProteinGrams : actualAggregated.protein,
        carbs: mealLog?.totalEstimatedCarbsGrams !== undefined ? mealLog.totalEstimatedCarbsGrams : actualAggregated.carbs,
        fats: mealLog?.totalEstimatedFatsGrams !== undefined ? mealLog.totalEstimatedFatsGrams : actualAggregated.fats,
        fiber: actualAggregated.fiber || 0,
        iron: actualAggregated.iron || 0,
        calcium: actualAggregated.calcium || 0
    };

    const nutritionComparison = [
        {
            nutrient: "Calories",
            unit: "kcal",
            planned: plannedNutrition.calories,
            actual: actualNutrition.calories,
            difference: actualNutrition.calories - plannedNutrition.calories
        },
        {
            nutrient: "Protein",
            unit: "g",
            planned: plannedNutrition.protein,
            actual: actualNutrition.protein,
            difference: +(actualNutrition.protein - plannedNutrition.protein).toFixed(1)
        },
        {
            nutrient: "Carbohydrates",
            unit: "g",
            planned: plannedNutrition.carbs,
            actual: actualNutrition.carbs,
            difference: +(actualNutrition.carbs - plannedNutrition.carbs).toFixed(1)
        },
        {
            nutrient: "Healthy Fats",
            unit: "g",
            planned: plannedNutrition.fats,
            actual: actualNutrition.fats,
            difference: +(actualNutrition.fats - plannedNutrition.fats).toFixed(1)
        },
        {
            nutrient: "Dietary Fiber",
            unit: "g",
            planned: plannedNutrition.fiber,
            actual: actualNutrition.fiber,
            difference: +(actualNutrition.fiber - plannedNutrition.fiber).toFixed(1)
        },
        {
            nutrient: "Iron",
            unit: "mg",
            planned: plannedNutrition.iron,
            actual: actualNutrition.iron,
            difference: +(actualNutrition.iron - plannedNutrition.iron).toFixed(1)
        },
        {
            nutrient: "Calcium",
            unit: "mg",
            planned: plannedNutrition.calcium,
            actual: actualNutrition.calcium,
            difference: actualNutrition.calcium - plannedNutrition.calcium
        }
    ];

    // Possible Nutrition Gaps (Relative intake status)
    const possibleNutritionGaps = nutritionComparison.map((item) => {
        if (!hasPlan && !hasData) {
            return {
                nutrient: item.nutrient,
                unit: item.unit,
                status: "Awaiting meal data",
                level: "neutral",
                difference: 0
            };
        }

        const threshold = item.planned > 0 ? item.planned * 0.15 : 5; // ±15% tolerance window
        let status = "Within planned range";
        let level = "optimal";

        if (item.difference < -threshold) {
            status = "Slightly below planned amount";
            level = "attention";
        } else if (item.difference > threshold) {
            status = "Above planned amount";
            level = "surplus";
        }

        return {
            nutrient: item.nutrient,
            unit: item.unit,
            status,
            level,
            difference: item.difference
        };
    });

    // Practical Food Swap Suggestions for missing foods
    const foodSwapSuggestions = [];
    if (hasPlan && hasData) {
        missingItems.forEach((miss) => {
            const norm = normalizeName(miss.plannedName);
            const swapKey = Object.keys(FOOD_SWAP_CATALOG).find((k) => norm.includes(k) || k.includes(norm));

            if (swapKey && FOOD_SWAP_CATALOG[swapKey]) {
                foodSwapSuggestions.push({
                    missingFood: miss.plannedName,
                    suggestions: FOOD_SWAP_CATALOG[swapKey]
                });
            } else {
                // General fallback swap suggestion
                foodSwapSuggestions.push({
                    missingFood: miss.plannedName,
                    suggestions: [
                        { name: `Fresh ${miss.plannedName} (Next snack)`, benefit: "Helps reach daily micronutrient targets" },
                        { name: "Handful of Mixed Nuts & Seeds", benefit: "Quick dense source of healthy fats and minerals" }
                    ]
                });
            }
        });
    }

    // Deterministic Product Insight Synthesis
    let insight = "";
    const mealTypeCap = (mealLog?.mealType || "meal").charAt(0).toUpperCase() + (mealLog?.mealType || "meal").slice(1);

    if (isInsufficientData || (!hasData && !hasPlan)) {
        insight = `Analysis unavailable until food items are confirmed on your plate. Upload a meal photo or manually add items to view planned vs. actual adherence.`;
    } else if (!hasData && hasPlan) {
        insight = `No actual food intake recorded for today's ${mealTypeCap}. Confirm your meal items to generate a side-by-side nutritional breakdown against your plan.`;
    } else if (hasData && !hasPlan) {
        insight = `Your ${mealTypeCap} was logged successfully with ${actualFoodList.length} food items (${actualNutrition.calories} kcal). No active planned targets were found for this meal.`;
    } else if (adherencePercentage >= 80) {
        if (missingItems.length === 0) {
            insight = `Outstanding execution! Your ${mealTypeCap} matched 100% of today's planned recipe items and delivered balanced energy and macronutrients.`;
        } else {
            const missingNames = missingItems.map((m) => m.plannedName).join(", ");
            insight = `Great job! Your ${mealTypeCap} matched most of today's planned foods (${adherencePercentage}% match). ${missingNames} was not included, resulting in a slight variance in estimated micronutrients.`;
        }
    } else if (adherencePercentage >= 50) {
        const missingNames = missingItems.map((m) => m.plannedName).join(", ");
        insight = `Your ${mealTypeCap} included key elements of today's plan (${adherencePercentage}% match). Since ${missingNames} was missing, estimated protein and micronutrient totals were lower than planned.`;
    } else {
        insight = `Your ${mealTypeCap} varied from today's planned recipe (${adherencePercentage}% plan match). Check the food swap recommendations below to balance your remaining daily meals.`;
    }

    return {
        mealType: mealLog?.mealType || "meal",
        mealDate: mealLog?.mealDate || new Date(),
        scheduledTime: mealLog?.scheduledTime || "",
        consumptionAmount: mealLog?.consumptionAmount || "full",
        userNotes: mealLog?.userNotes || "",
        adherencePercentage,
        isUnplanned,
        isInsufficientData,
        hasData,
        hasPlan,
        plannedMealTitle: plannedMeal?.title || (hasPlan ? "Scheduled Meal Plan" : "Unscheduled Meal"),
        itemsSummary: {
            totalPlanned,
            totalActual,
            matchedCount: matchedItems.length,
            missingCount: missingItems.length,
            additionalCount: additionalItems.length
        },
        matchedItems,
        missingItems,
        additionalItems,
        nutritionComparison,
        possibleNutritionGaps,
        foodSwapSuggestions,
        insight,
        disclaimer: "Estimated nutrition values and meal adherence are calculated from recognized foods, portions, and reported consumption. Single-meal differences do not constitute clinical diagnosis."
    };
};

module.exports = {
    analyzeMealAgainstPlan,
    normalizeName,
    isFoodMatch,
    getNutrientProfile,
    calculateAggregateNutrition
};
