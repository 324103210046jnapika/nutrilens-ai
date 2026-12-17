/**
 * NutriLens AI - Deterministic Nutrition Database & Food Normalization Service
 * 
 * Maps recognized food items to verified standardized nutritional references.
 * Values are standardized per 100g and scaled deterministically by estimated weight.
 */

// Curated reference database for common meal items (values per 100g)
const NUTRITION_DATABASE = {
    // Grains & Carbs
    "white rice": { calories: 130, protein: 2.7, carbs: 28.2, fats: 0.3, fiber: 0.4, iron: 0.2, calcium: 10, category: "Grains" },
    "brown rice": { calories: 111, protein: 2.6, carbs: 23.0, fats: 0.9, fiber: 1.8, iron: 0.4, calcium: 10, category: "Grains" },
    "quinoa": { calories: 120, protein: 4.4, carbs: 21.3, fats: 1.9, fiber: 2.8, iron: 1.5, calcium: 17, category: "Grains" },
    "oatmeal": { calories: 68, protein: 2.4, carbs: 12.0, fats: 1.4, fiber: 1.7, iron: 0.9, calcium: 80, category: "Grains" },
    "sourdough bread": { calories: 240, protein: 8.0, carbs: 48.0, fats: 1.5, fiber: 2.4, iron: 2.8, calcium: 180, category: "Breads" },
    "whole wheat chapati": { calories: 260, protein: 9.0, carbs: 48.0, fats: 3.5, fiber: 7.0, iron: 3.0, calcium: 30, category: "Breads" },
    "sweet potato": { calories: 86, protein: 1.6, carbs: 20.1, fats: 0.1, fiber: 3.0, iron: 0.6, calcium: 30, category: "Tubers" },

    // Proteins & Meats
    "grilled chicken breast": { calories: 165, protein: 31.0, carbs: 0.0, fats: 3.6, fiber: 0.0, iron: 1.0, calcium: 15, category: "Poultry" },
    "baked salmon": { calories: 208, protein: 20.0, carbs: 0.0, fats: 13.0, fiber: 0.0, iron: 0.8, calcium: 9, category: "Seafood" },
    "scrambled eggs": { calories: 148, protein: 10.0, carbs: 1.0, fats: 11.0, fiber: 0.0, iron: 1.6, calcium: 50, category: "Eggs" },
    "boiled egg": { calories: 155, protein: 12.6, carbs: 1.1, fats: 10.6, fiber: 0.0, iron: 1.8, calcium: 50, category: "Eggs" },
    "paneer": { calories: 265, protein: 18.3, carbs: 1.2, fats: 20.8, fiber: 0.0, iron: 0.2, calcium: 208, category: "Dairy" },
    "tofu": { calories: 76, protein: 8.0, carbs: 1.9, fats: 4.8, fiber: 0.3, iron: 5.4, calcium: 350, category: "Soy Protein" },
    "dal": { calories: 116, protein: 9.0, carbs: 20.0, fats: 0.4, fiber: 7.9, iron: 3.3, calcium: 19, category: "Legumes" },
    "chickpeas": { calories: 164, protein: 8.9, carbs: 27.4, fats: 2.6, fiber: 7.6, iron: 2.9, calcium: 49, category: "Legumes" },

    // Dairy & Fermented
    "curd": { calories: 61, protein: 3.5, carbs: 4.7, fats: 3.3, fiber: 0.0, iron: 0.1, calcium: 121, category: "Dairy" },
    "greek yogurt": { calories: 97, protein: 10.0, carbs: 3.6, fats: 5.0, fiber: 0.0, iron: 0.1, calcium: 110, category: "Dairy" },

    // Vegetables & Salads
    "steamed broccoli": { calories: 34, protein: 2.8, carbs: 6.6, fats: 0.4, fiber: 2.6, iron: 0.7, calcium: 47, category: "Vegetables" },
    "spinach": { calories: 23, protein: 2.9, carbs: 3.6, fats: 0.4, fiber: 2.2, iron: 2.7, calcium: 99, category: "Vegetables" },
    "steamed asparagus": { calories: 20, protein: 2.2, carbs: 3.9, fats: 0.1, fiber: 2.1, iron: 2.1, calcium: 24, category: "Vegetables" },
    "mixed vegetable curry": { calories: 75, protein: 2.0, carbs: 10.0, fats: 3.0, fiber: 2.5, iron: 1.1, calcium: 35, category: "Vegetables" },
    "vegetable curry": { calories: 75, protein: 2.0, carbs: 10.0, fats: 3.0, fiber: 2.5, iron: 1.1, calcium: 35, category: "Vegetables" },
    "garden salad": { calories: 30, protein: 1.5, carbs: 6.0, fats: 0.3, fiber: 2.0, iron: 1.2, calcium: 40, category: "Salads" },
    "avocado": { calories: 160, protein: 2.0, carbs: 8.5, fats: 14.7, fiber: 6.7, iron: 0.6, calcium: 12, category: "Healthy Fats" },

    // South Asian & Regional Staples
    "idli": { calories: 140, protein: 4.2, carbs: 28.5, fats: 0.4, fiber: 1.8, iron: 0.8, calcium: 25, category: "Breakfast & Fermented" },
    "dosa": { calories: 168, protein: 3.9, carbs: 29.0, fats: 3.7, fiber: 1.5, iron: 1.1, calcium: 18, category: "Breakfast & Fermented" },
    "sambar": { calories: 68, protein: 3.2, carbs: 9.8, fats: 1.8, fiber: 2.8, iron: 1.2, calcium: 32, category: "Lentils & Curries" },
    "chutney": { calories: 235, protein: 2.8, carbs: 7.5, fats: 22.0, fiber: 4.2, iron: 1.5, calcium: 20, category: "Condiments & Dips" },
    "coconut chutney": { calories: 235, protein: 2.8, carbs: 7.5, fats: 22.0, fiber: 4.2, iron: 1.5, calcium: 20, category: "Condiments & Dips" },
    "roti": { calories: 260, protein: 9.0, carbs: 48.0, fats: 3.5, fiber: 7.0, iron: 3.0, calcium: 30, category: "Breads" },
    "chapati": { calories: 260, protein: 9.0, carbs: 48.0, fats: 3.5, fiber: 7.0, iron: 3.0, calcium: 30, category: "Breads" },
    "biryani": { calories: 185, protein: 6.5, carbs: 24.0, fats: 7.0, fiber: 1.8, iron: 1.5, calcium: 25, category: "Grains & Rice" },

    // Nuts, Seeds & Nut Butters
    "almond butter": { calories: 614, protein: 21.0, carbs: 18.8, fats: 55.5, fiber: 10.3, iron: 3.5, calcium: 347, category: "Healthy Fats" },
    "peanut butter": { calories: 588, protein: 25.1, carbs: 20.0, fats: 50.4, fiber: 6.0, iron: 1.9, calcium: 43, category: "Healthy Fats" },
    "almonds": { calories: 579, protein: 21.2, carbs: 21.6, fats: 49.9, fiber: 12.5, iron: 3.7, calcium: 269, category: "Nuts & Seeds" },
    "walnuts": { calories: 654, protein: 15.2, carbs: 13.7, fats: 65.2, fiber: 6.7, iron: 2.9, calcium: 98, category: "Nuts & Seeds" },
    "mixed nuts": { calories: 607, protein: 20.0, carbs: 21.0, fats: 54.0, fiber: 7.0, iron: 2.6, calcium: 117, category: "Nuts & Seeds" },
    "chia seeds": { calories: 486, protein: 16.5, carbs: 42.1, fats: 30.7, fiber: 34.4, iron: 7.7, calcium: 631, category: "Nuts & Seeds" },
    "olive oil": { calories: 884, protein: 0.0, carbs: 0.0, fats: 100.0, fiber: 0.0, iron: 0.6, calcium: 1, category: "Oils & Dressings" },

    // Fruits & Berries
    "berries": { calories: 57, protein: 0.7, carbs: 14.5, fats: 0.3, fiber: 2.4, iron: 0.4, calcium: 16, category: "Fruits" },
    "mixed berries": { calories: 57, protein: 0.7, carbs: 14.5, fats: 0.3, fiber: 2.4, iron: 0.4, calcium: 16, category: "Fruits" },
    "blueberries": { calories: 57, protein: 0.7, carbs: 14.5, fats: 0.3, fiber: 2.4, iron: 0.3, calcium: 6, category: "Fruits" },
    "strawberries": { calories: 32, protein: 0.7, carbs: 7.7, fats: 0.3, fiber: 2.0, iron: 0.4, calcium: 16, category: "Fruits" },
    "raspberries": { calories: 52, protein: 1.2, carbs: 11.9, fats: 0.7, fiber: 6.5, iron: 0.7, calcium: 25, category: "Fruits" },
    "banana": { calories: 89, protein: 1.1, carbs: 22.8, fats: 0.3, fiber: 2.6, iron: 0.3, calcium: 5, category: "Fruits" },
    "apple": { calories: 52, protein: 0.3, carbs: 13.8, fats: 0.2, fiber: 2.4, iron: 0.1, calcium: 6, category: "Fruits" }
};

/**
 * Normalizes recognized food names by stripping cooking adjectives, portions, and non-alphanumeric noise.
 */
function normalizeFoodName(name) {
    if (!name || typeof name !== "string") return "";
    return name
        .toLowerCase()
        .replace(/[_\-]+/g, " ")
        .replace(/[^a-z0-9\s]/g, "")
        .replace(/\b(steamed|grilled|baked|boiled|roasted|fried|plain|fresh|organic|cooked|raw|sauteed|spiced|seasoned|herb|filet|fillet|breast|bowl|cup|plate|serving|slices?|pieces?)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Performs a deterministic lookup of nutritional values for a recognized food name.
 * 
 * @param {string} foodName - Name returned by Gemini or entered by user
 * @param {number} estimatedGrams - Gram weight estimate
 * @returns {Object} Scaled nutritional profile
 */
const lookupNutrition = (foodName, estimatedGrams = 100) => {
    const grams = Math.max(1, Number(estimatedGrams) || 100);
    const normalized = normalizeFoodName(foodName);
    const normWords = normalized.split(" ").filter(Boolean);

    // 1. Direct match
    let matchKey = Object.keys(NUTRITION_DATABASE).find((key) => key === normalized);

    // 2. Phrase containment with word boundaries (all words of key match words in normalized)
    if (!matchKey) {
        matchKey = Object.keys(NUTRITION_DATABASE).find((key) => {
            const kWords = key.split(" ");
            return kWords.every((kw) => normWords.includes(kw));
        });
    }

    // 3. Significant token overlap (length >= 3)
    if (!matchKey) {
        const sigWords = normWords.filter((w) => w.length >= 3);
        matchKey = Object.keys(NUTRITION_DATABASE).find((key) => {
            const kWords = key.split(" ");
            return sigWords.some((w) => kWords.includes(w));
        });
    }

    const base = matchKey ? NUTRITION_DATABASE[matchKey] : {
        calories: 120,
        protein: 8.0,
        carbs: 15.0,
        fats: 3.5,
        fiber: 2.0,
        iron: 1.0,
        calcium: 30,
        category: "General Food"
    };

    const ratio = grams / 100;

    return {
        matchedFoodName: matchKey || foodName,
        isCalibrated: !!matchKey,
        isGenericEstimate: !matchKey,
        category: base.category,
        estimatedGrams: grams,
        estimatedCalories: Math.round(base.calories * ratio),
        estimatedProteinGrams: +(base.protein * ratio).toFixed(1),
        estimatedCarbsGrams: +(base.carbs * ratio).toFixed(1),
        estimatedFatsGrams: +(base.fats * ratio).toFixed(1),
        estimatedFiberGrams: +(base.fiber * ratio).toFixed(1),
        estimatedIronMg: +(base.iron * ratio).toFixed(1),
        estimatedCalciumMg: Math.round(base.calcium * ratio)
    };
};

module.exports = {
    lookupNutrition,
    normalizeFoodName,
    NUTRITION_DATABASE
};
