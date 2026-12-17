/**
 * NutriLens AI - Plan-Aware Food Recognition & Meal Comparison Service
 * 
 * Compares visually recognized food items against the user's active MealPlan
 * for the target day and meal slot with intelligent name normalization,
 * synonym matching, semantic guardrails, and explicit state categorization:
 * 
 * 1. Recognized: Visually detected by AI (source: "ai_detected")
 * 2. Not Detected: In active plan for this slot, but not identified in photo (status: "not_detected")
 * 3. User Confirmed: Confirmed by user manually (source: "user_confirmed")
 * 
 * Core Invariants:
 * - NEVER fabricate visual detections or inject planned foods into visually recognized lists.
 * - NEVER automatically mark a not-detected food as eaten or absent.
 * - Strictly preserve user-data isolation (multi-tenant safety).
 * - Prevent duplicate confirmations of the same food item.
 */

const MealPlan = require("../models/MealPlan");
const nutritionDatabaseService = require("./nutritionDatabaseService");
const { getStableMealKey } = require("../utils/mealIdentifierUtils");

/**
 * Semantic Food Categories for strict negative guardrails.
 * Items in different categories MUST NEVER match each other, even with token overlap.
 */
const SEMANTIC_CATEGORIES = {
    POULTRY: ["chicken", "turkey", "poultry"],
    FISH: ["salmon", "tuna", "fish", "trout", "cod", "mackerel", "sardine", "shrimp", "seafood", "prawn"],
    RED_MEAT: ["beef", "steak", "pork", "lamb", "mutton", "bacon"],
    EGGS: ["egg", "eggs", "omelet", "omelette"],
    SOY_DAIRY_PROTEIN: ["tofu", "paneer", "tempeh", "cottage cheese"],
    RICE: ["rice", "brown rice", "white rice", "basmati", "biryani"],
    QUINOA: ["quinoa"],
    OATS: ["oat", "oats", "oatmeal", "porridge"],
    BREAD: ["bread", "toast", "roti", "chapati", "chapatti", "naan", "flatbread", "sourdough", "pita", "wrap"],
    LEGUMES: ["dal", "daal", "dhal", "lentil", "lentils", "chickpea", "chickpeas", "chana", "bean", "beans", "edamame", "sambar"],
    DAIRY_CULTURE: ["curd", "dahi", "yogurt", "greek yogurt"],
    BROCCOLI: ["broccoli"],
    ASPARAGUS: ["asparagus"],
    GREENS: ["spinach", "kale", "lettuce", "greens", "palak", "collards"],
    CARROT: ["carrot", "carrots"],
    POTATO: ["potato", "potatoes"],
    SWEET_POTATO: ["sweet potato", "sweet potatoes", "yam"],
    AVOCADO: ["avocado"],
    BERRIES: ["berry", "berries", "blueberry", "blueberries", "strawberry", "strawberries", "raspberry", "raspberries", "blackberry", "blackberries"],
    BANANA: ["banana", "bananas"],
    APPLE: ["apple", "apples"],
    NUTS_SEEDS: ["almond", "almonds", "walnut", "walnuts", "peanut", "peanuts", "nut", "nuts", "chia", "flax", "seeds", "seed", "almond butter", "peanut butter"],
    SALAD: ["salad", "cucumber salad", "garden salad", "green salad", "tomato salad"]
};

/**
 * Returns the semantic category key for a given food name, or null if unclassified.
 */
function getSemanticCategory(foodName) {
    if (!foodName || typeof foodName !== "string") return null;
    const clean = foodName.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();
    const words = clean.split(/\s+/).filter(Boolean);

    for (const [category, members] of Object.entries(SEMANTIC_CATEGORIES)) {
        // Multi-word exact match first (e.g. "sweet potato", "almond butter", "cucumber salad")
        for (const member of members) {
            if (member.includes(" ") && clean.includes(member)) {
                return category;
            }
        }
        // Single word matching
        for (const member of members) {
            if (!member.includes(" ") && words.includes(member)) {
                return category;
            }
        }
    }
    return null;
}

/**
 * Normalizes a food name for robust matching:
 * 1. Lowercase, strip punctuation and underscores
 * 2. Strip preparation/cooking prefixes and container words
 * 3. Normalize common plurals
 */
function normalizeFoodName(name) {
    if (!name || typeof name !== "string") return "";

    let str = name
        .toLowerCase()
        .replace(/[_\-]+/g, " ")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    // Strip cooking, preparation, portion, and descriptor words
    const stopWordsRegex = /\b(steamed|grilled|baked|boiled|roasted|saut[eé]ed|pan-seared|pan seared|fried|deep-fried|raw|fresh|organic|cooked|dry-roasted|toasted|warm|cold|chilled|homemade|shredded|chopped|diced|sliced|mashed|creamy|spiced|seasoned|herb|fillet of|fillet|filet|breast of|breast|bowl of|cup of|plate of|serving of|pieces? of|slices? of|tablespoons? of|tbsp of|spoons? of|scoops? of|style|dish|curry|gravy|stew|soup|florets?|wedges?|large|medium|small|plain|regular|whole|white|green|red|yellow)\b/gi;
    
    // Perform replacement while preserving key multi-word foods like "sweet potato" or "green salad"
    str = str.replace(stopWordsRegex, " ").replace(/\s+/g, " ").trim();

    // Pluralization / Stemming reductions
    str = str
        .replace(/\bcarrots\b/g, "carrot")
        .replace(/\blentils\b/g, "lentil")
        .replace(/\beggs\b/g, "egg")
        .replace(/\bblueberries\b/g, "blueberry")
        .replace(/\bstrawberries\b/g, "strawberry")
        .replace(/\braspberries\b/g, "raspberry")
        .replace(/\bblackberries\b/g, "blackberry")
        .replace(/\bberries\b/g, "berry")
        .replace(/\btomatoes\b/g, "tomato")
        .replace(/\bpotatoes\b/g, "potato")
        .replace(/\bsweet potatoes\b/g, "sweet potato")
        .replace(/\balmonds\b/g, "almond")
        .replace(/\bwalnuts\b/g, "walnut")
        .replace(/\bchickpeas\b/g, "chickpea")
        .replace(/\bbeans\b/g, "bean")
        .replace(/\bpeas\b/g, "pea")
        .replace(/\bseeds\b/g, "seed")
        .replace(/\bapples\b/g, "apple")
        .replace(/\bbananas\b/g, "banana")
        .replace(/\bflorets\b/g, "floret");

    return str.trim();
}

/**
 * Checks whether two food names are culinary equivalents.
 * Respects strict negative guardrails to avoid equating unrelated foods (e.g. chicken != salmon).
 */
function areFoodNamesEquivalent(nameA, nameB) {
    if (!nameA || !nameB) return false;

    const catA = getSemanticCategory(nameA);
    const catB = getSemanticCategory(nameB);

    // Negative guardrail: If both have categorized food types and categories differ, NEVER match
    if (catA && catB && catA !== catB) {
        return false;
    }

    // Positive guardrail: If both belong to the same semantic category, they are equivalent
    // (e.g. "Mediterranean Lentil Stew" and "dal" -> both LEGUMES)
    // (e.g. "Scrambled Eggs" and "Egg" -> both EGGS)
    // (e.g. "Whole Wheat Chapati" and "Roti" -> both BREAD)
    // (e.g. "Curd" and "Greek Yogurt" -> both DAIRY_CULTURE)
    // (e.g. "Fresh Blueberries" and "Berries" -> both BERRIES)
    if (catA && catB && catA === catB) {
        return true;
    }

    const normA = normalizeFoodName(nameA);
    const normB = normalizeFoodName(nameB);

    if (!normA || !normB) return false;
    if (normA === normB) return true;

    // Substring or token containment if neither belongs to a conflicting known category
    if (normA.includes(normB) || normB.includes(normA)) {
        return true;
    }

    const wordsA = normA.split(" ").filter((w) => w.length > 2);
    const wordsB = normB.split(" ").filter((w) => w.length > 2);

    const hasCommonWord = wordsA.some((w) => wordsB.includes(w));
    if (hasCommonWord && (!catA || !catB || catA === catB)) {
        return true;
    }

    return false;
}

/**
 * Compares detected food items against the user's active meal plan for a specific slot.
 * 
 * @param {Object} options
 * @param {string} options.userId - User ObjectId string
 * @param {number|string} [options.dayNumber=1] - Day number (e.g. 1 to 30)
 * @param {string} [options.mealType="breakfast"] - Meal slot ("breakfast", "lunch", "snack", "dinner")
 * @param {string} [options.mealPlanMealId=null] - Specific planned meal ID or stable key
 * @param {Date|string} [options.mealDate] - Date of the meal
 * @param {Array} [options.detectedFoods=[]] - Food items returned by AI vision
 * @param {Array} [options.confirmedFoods=[]] - Existing confirmed items for this meal log
 * @param {Object} [options.plan=null] - Optional injected MealPlan (for testing or caching)
 * @returns {Promise<Object>} Structured plan comparison
 */
async function compareMealWithPlan({
    userId,
    dayNumber = 1,
    mealType = "breakfast",
    mealPlanMealId = null,
    mealDate = new Date(),
    detectedFoods = [],
    confirmedFoods = [],
    plan = null
}) {
    const targetDay = Math.max(1, Number(dayNumber) || 1);
    const targetMealType = String(mealType || "breakfast").trim().toLowerCase();

    // 1. Fetch user's active meal plan if not injected
    let activePlan = plan;
    if (!activePlan && userId) {
        activePlan = await MealPlan.findOne({
            user: userId,
            status: "active"
        }).sort({ updatedAt: -1 });
    }

    // Graceful response if user has no active plan
    if (!activePlan || !Array.isArray(activePlan.meals) || activePlan.meals.length === 0) {
        return {
            hasActivePlan: false,
            hasMatchingMeal: false,
            planId: null,
            dayNumber: targetDay,
            mealType: targetMealType,
            mealTitle: null,
            plannedMeal: null,
            matchedItems: [],
            unmatchedPlanned: [],
            unmatchedDetected: (detectedFoods || []).map((f) => ({
                ...f,
                status: "recognized",
                source: f.source || "ai_detected"
            })),
            userConfirmedItems: (confirmedFoods || []).filter((f) => f.source === "user_confirmed"),
            summary: {
                totalPlanned: 0,
                totalDetected: (detectedFoods || []).length,
                totalMatched: 0,
                totalMissing: 0,
                totalExtra: (detectedFoods || []).length,
                totalConfirmed: (confirmedFoods || []).length,
                isFullyMatched: false,
                isPartialMatch: false,
                isUncertain: (detectedFoods || []).length === 0 || (detectedFoods || []).every((f) => (f.confidence !== undefined && f.confidence < 0.45))
            },
            explanation: "No active meal plan found for your account. Visual detections are recorded as standalone plate items."
        };
    }

    // 2. Locate target planned meal in active plan
    let plannedMeal = null;

    if (mealPlanMealId) {
        plannedMeal = activePlan.meals.find((m) => {
            const sKey = getStableMealKey(m.dayNumber, m.mealType, m.title);
            const matchesId = sKey === mealPlanMealId || String(m._id) === String(mealPlanMealId) || m.title?.toLowerCase() === String(mealPlanMealId).toLowerCase();
            const matchesDay = Number(m.dayNumber) === targetDay;
            return matchesId && matchesDay;
        });

        if (!plannedMeal) {
            plannedMeal = activePlan.meals.find((m) => {
                const sKey = getStableMealKey(m.dayNumber, m.mealType, m.title);
                return sKey === mealPlanMealId || String(m._id) === String(mealPlanMealId) || m.title?.toLowerCase() === String(mealPlanMealId).toLowerCase();
            });
        }
    }

    if (!plannedMeal) {
        plannedMeal = activePlan.meals.find(
            (m) => Number(m.dayNumber) === targetDay && m.mealType?.toLowerCase() === targetMealType
        );
    }

    if (!plannedMeal) {
        // Fallback: match by mealType across all days if targetDay has no matching slot
        plannedMeal = activePlan.meals.find(
            (m) => m.mealType?.toLowerCase() === targetMealType
        );
    }

    if (!plannedMeal) {
        return {
            hasActivePlan: true,
            hasMatchingMeal: false,
            planId: String(activePlan._id),
            dayNumber: targetDay,
            mealType: targetMealType,
            mealTitle: null,
            plannedMeal: null,
            matchedItems: [],
            unmatchedPlanned: [],
            unmatchedDetected: (detectedFoods || []).map((f) => ({
                ...f,
                status: "recognized",
                source: f.source || "ai_detected"
            })),
            userConfirmedItems: (confirmedFoods || []).filter((f) => f.source === "user_confirmed"),
            summary: {
                totalPlanned: 0,
                totalDetected: (detectedFoods || []).length,
                totalMatched: 0,
                totalMissing: 0,
                totalExtra: (detectedFoods || []).length,
                totalConfirmed: (confirmedFoods || []).length,
                isFullyMatched: false,
                isPartialMatch: false,
                isUncertain: (detectedFoods || []).length === 0
            },
            explanation: `No scheduled ${targetMealType} found in your Day ${targetDay} meal plan.`
        };
    }

    // 3. Perform Plan-Aware Food Matching
    const plannedFoodItems = Array.isArray(plannedMeal.foodItems) ? plannedMeal.foodItems : [];
    const detections = Array.isArray(detectedFoods) ? detectedFoods : [];
    const confirmedList = Array.isArray(confirmedFoods) ? confirmedFoods : [];

    const matchedItems = [];
    const unmatchedPlanned = [];
    const usedDetectionIndices = new Set();

    plannedFoodItems.forEach((plannedItem) => {
        let matchIdx = -1;

        for (let i = 0; i < detections.length; i++) {
            if (usedDetectionIndices.has(i)) continue;
            if (areFoodNamesEquivalent(plannedItem.name, detections[i].name)) {
                matchIdx = i;
                break;
            }
        }

        if (matchIdx !== -1) {
            usedDetectionIndices.add(matchIdx);
            const detected = detections[matchIdx];
            matchedItems.push({
                plannedName: plannedItem.name,
                detectedName: detected.name,
                name: detected.name,
                status: "recognized",
                source: "ai_detected",
                confidence: detected.confidence !== undefined ? detected.confidence : 0.85,
                box2d: detected.box2d || null,
                portion: detected.estimatedPortion || plannedItem.estimatedPortion || "1 serving",
                unit: detected.unit || plannedItem.unit || "serving",
                estimatedGrams: detected.estimatedGrams || 100,
                estimatedCalories: detected.estimatedCalories || 0,
                estimatedProteinGrams: detected.estimatedProteinGrams || 0,
                estimatedCarbsGrams: detected.estimatedCarbsGrams || 0,
                estimatedFatsGrams: detected.estimatedFatsGrams || 0
            });
        } else {
            // Food in plan but not detected in photo
            const defaultGrams = 100;
            const fallbackNutrients = nutritionDatabaseService.lookupNutrition(plannedItem.name, defaultGrams);
            
            // Check if user has already confirmed this item
            const isUserConfirmed = confirmedList.some((c) =>
                (c.source === "user_confirmed" || c.isManual) &&
                areFoodNamesEquivalent(c.name, plannedItem.name)
            );

            unmatchedPlanned.push({
                name: plannedItem.name,
                status: isUserConfirmed ? "user_confirmed" : "not_detected",
                isUserConfirmed,
                estimatedPortion: plannedItem.estimatedPortion || "1 serving",
                unit: plannedItem.unit || "serving",
                notes: plannedItem.notes || "",
                estimatedGrams: defaultGrams,
                estimatedCalories: fallbackNutrients.estimatedCalories,
                estimatedProteinGrams: fallbackNutrients.estimatedProteinGrams,
                estimatedCarbsGrams: fallbackNutrients.estimatedCarbsGrams,
                estimatedFatsGrams: fallbackNutrients.estimatedFatsGrams
            });
        }
    });

    // 4. Any detected food not matched to the plan is an extra detected food
    const unmatchedDetected = [];
    detections.forEach((det, idx) => {
        if (!usedDetectionIndices.has(idx)) {
            unmatchedDetected.push({
                ...det,
                status: "extra_detected",
                source: det.source || "ai_detected"
            });
        }
    });

    // 5. User-confirmed items
    const userConfirmedItems = confirmedList.filter(
        (f) => f.source === "user_confirmed" || f.isManual
    );

    // 6. Summary metrics
    const totalPlanned = plannedFoodItems.length;
    const totalDetected = detections.length;
    const totalMatched = matchedItems.length;
    const pendingNotDetected = unmatchedPlanned.filter((p) => !p.isUserConfirmed).length;
    const totalExtra = unmatchedDetected.length;
    const isFullyMatched = totalPlanned > 0 && pendingNotDetected === 0 && totalExtra === 0;
    const isPartialMatch = totalMatched > 0 && pendingNotDetected > 0;
    const isUncertain = totalDetected === 0 || detections.every((f) => f.confidence !== undefined && f.confidence < 0.45);

    // 7. Explanatory messaging
    let explanation = "";
    if (totalDetected === 0) {
        explanation = `No food items were visually recognized in this photo. Your planned foods for Day ${plannedMeal.dayNumber} ${plannedMeal.mealType} are listed below so you can review and confirm what you ate.`;
    } else if (isFullyMatched) {
        explanation = `All ${totalMatched} planned food items for Day ${plannedMeal.dayNumber} ${plannedMeal.mealType} were recognized on your plate!`;
    } else if (isPartialMatch) {
        const missingNames = unmatchedPlanned.filter((p) => !p.isUserConfirmed).map((p) => p.name).join(", ");
        explanation = `${totalMatched} of ${totalPlanned} planned items recognized. Missing from photo: [${missingNames}]. You can confirm what you ate below.`;
    } else if (totalMatched === 0 && totalPlanned > 0) {
        explanation = `None of your planned foods for Day ${plannedMeal.dayNumber} ${plannedMeal.mealType} were detected in this photo. Review the planned items below and confirm your actual intake.`;
    } else {
        explanation = "Meal analysis complete. Review detected items and adjust portions below.";
    }

    if (totalExtra > 0) {
        const extraNames = unmatchedDetected.map((e) => e.name).join(", ");
        explanation += ` Additional food detected: [${extraNames}].`;
    }

    return {
        hasActivePlan: true,
        hasMatchingMeal: true,
        planId: String(activePlan._id),
        dayNumber: Number(plannedMeal.dayNumber),
        mealType: plannedMeal.mealType,
        mealTitle: plannedMeal.title,
        plannedMeal: {
            title: plannedMeal.title,
            dayNumber: Number(plannedMeal.dayNumber),
            mealType: plannedMeal.mealType,
            scheduledTime: plannedMeal.scheduledTime,
            foodItems: plannedFoodItems
        },
        matchedItems,
        unmatchedPlanned,
        unmatchedDetected,
        userConfirmedItems,
        summary: {
            totalPlanned,
            totalDetected,
            totalMatched,
            totalMissing: pendingNotDetected,
            totalExtra,
            totalConfirmed: confirmedList.length,
            isFullyMatched,
            isPartialMatch,
            isUncertain
        },
        explanation
    };
}

module.exports = {
    compareMealWithPlan,
    normalizeFoodName,
    areFoodNamesEquivalent,
    getSemanticCategory,
    SEMANTIC_CATEGORIES
};
