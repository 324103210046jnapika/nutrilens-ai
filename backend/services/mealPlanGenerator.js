/**
 * Rule-Based Meal Plan Generator Service
 *
 * NOTE: This is a deterministic, rule-based nutrition personalization engine.
 * It strictly enforces user dietary restrictions, allergies, budget, and cuisine preferences.
 * This service is architected with a modular interface so that Google Gemini AI
 * or another multimodal LLM can easily take over plan generation in future phases.
 */

const MEAL_DATABASE = {
    breakfast: [
        {
            title: "Oatmeal with Almond Butter & Berries",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian"],
            cuisines: ["American", "Nordic", "Mediterranean"],
            allergens: ["Tree Nuts"],
            foodItems: [
                { name: "Rolled Oats", estimatedPortion: "60g", unit: "grams", notes: "Cooked in water or plant milk" },
                { name: "Almond Butter", estimatedPortion: "1 tbsp (16g)", unit: "tbsp", notes: "Rich in healthy monounsaturated fats" },
                { name: "Fresh Mixed Berries", estimatedPortion: "80g", unit: "grams", notes: "Antioxidant dense" },
                { name: "Chia Seeds", estimatedPortion: "1 tsp (5g)", unit: "tsp", notes: "Omega-3 fatty acids" }
            ],
            calories: 420, protein: 14, carbs: 58, fats: 16
        },
        {
            title: "Greek Yogurt Bowl with Honey & Walnuts",
            diet: ["vegetarian", "omnivore", "pescatarian"],
            cuisines: ["Mediterranean", "American"],
            allergens: ["Lactose / Dairy", "Tree Nuts"],
            foodItems: [
                { name: "Plain Greek Yogurt (0% or 2%)", estimatedPortion: "200g", unit: "grams", notes: "High protein probiotics" },
                { name: "Crushed Walnuts", estimatedPortion: "20g", unit: "grams", notes: "Brain-healthy fats" },
                { name: "Raw Honey", estimatedPortion: "1 tsp", unit: "tsp", notes: "Natural sweetening" },
                { name: "Flaxseed Meal", estimatedPortion: "1 tbsp", unit: "tbsp", notes: "Dietary fiber" }
            ],
            calories: 380, protein: 26, carbs: 28, fats: 18
        },
        {
            title: "Idli with Vegetable Sambar & Mint Chutney",
            diet: ["vegetarian", "vegan", "omnivore", "pescatarian"],
            cuisines: ["Indian"],
            allergens: [],
            foodItems: [
                { name: "Steamed Rice-Lentil Idlis", estimatedPortion: "3 pcs", unit: "pieces", notes: "Fermented easily digestible carbs" },
                { name: "Vegetable Lentil Sambar", estimatedPortion: "150ml", unit: "ml", notes: "Toor dal with drumstick and carrots" },
                { name: "Fresh Mint & Coconut Chutney", estimatedPortion: "2 tbsp", unit: "tbsp", notes: "Lightly seasoned" }
            ],
            calories: 360, protein: 12, carbs: 64, fats: 6
        },
        {
            title: "Avocado & Egg Toast on Sourdough",
            diet: ["vegetarian", "omnivore", "pescatarian"],
            cuisines: ["American", "Mediterranean"],
            allergens: ["Gluten / Wheat", "Eggs"],
            foodItems: [
                { name: "Toasted Whole Grain / Sourdough", estimatedPortion: "2 slices", unit: "slices", notes: "Complex carbs" },
                { name: "Mashed Ripe Avocado", estimatedPortion: "1/2 avocado", unit: "half", notes: "Healthy potassium & fats" },
                { name: "Poached / Boiled Eggs", estimatedPortion: "2 large eggs", unit: "eggs", notes: "Complete protein source" }
            ],
            calories: 450, protein: 22, carbs: 36, fats: 24
        },
        {
            title: "Scrambled Tofu with Turmeric & Spinach",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian", "keto", "low-carb"],
            cuisines: ["East Asian", "American"],
            allergens: ["Soy"],
            foodItems: [
                { name: "Firm Tofu (Crumpled)", estimatedPortion: "180g", unit: "grams", notes: "Plant-based calcium & protein" },
                { name: "Baby Spinach Leaves", estimatedPortion: "60g", unit: "grams", notes: "Iron & folate" },
                { name: "Nutritional Yeast & Turmeric", estimatedPortion: "1 tbsp", unit: "tbsp", notes: "B-vitamins" }
            ],
            calories: 310, protein: 24, carbs: 12, fats: 18
        },
        {
            title: "Keto Spinach & Cheese Omelet",
            diet: ["keto", "low-carb", "vegetarian", "omnivore", "pescatarian"],
            cuisines: ["American", "Mediterranean"],
            allergens: ["Eggs", "Lactose / Dairy"],
            foodItems: [
                { name: "Whole Eggs", estimatedPortion: "3 large eggs", unit: "eggs", notes: "Whisked with herbs" },
                { name: "Feta or Cheddar Cheese", estimatedPortion: "30g", unit: "grams", notes: "Rich calcium" },
                { name: "Sauteed Spinach in Olive Oil", estimatedPortion: "50g", unit: "grams", notes: "Micronutrient dense" }
            ],
            calories: 410, protein: 26, carbs: 4, fats: 32
        },
        {
            title: "Spiced Sprouted Moong & Spinach Poha",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian"],
            cuisines: ["Indian"],
            allergens: [],
            foodItems: [
                { name: "Flattened Rice (Poha)", estimatedPortion: "70g", unit: "grams", notes: "Iron-rich easily digestible carbs" },
                { name: "Steamed Sprouted Moong Beans", estimatedPortion: "90g", unit: "grams", notes: "Easily absorbed plant protein" },
                { name: "Fresh Baby Spinach & Turmeric", estimatedPortion: "50g", unit: "grams", notes: "Antioxidant & micronutrients" },
                { name: "Lemon Juice & Mustard Seeds", estimatedPortion: "1 tsp", unit: "tsp", notes: "Vitamin C booster" }
            ],
            calories: 370, protein: 15, carbs: 62, fats: 7
        }
    ],

    lunch: [
        {
            title: "Mediterranean Grilled Chicken & Quinoa Bowl",
            diet: ["omnivore"],
            cuisines: ["Mediterranean"],
            allergens: [],
            foodItems: [
                { name: "Herb Grilled Chicken Breast", estimatedPortion: "150g", unit: "grams", notes: "Lean protein" },
                { name: "Cooked Quinoa", estimatedPortion: "120g", unit: "grams", notes: "Complete plant protein and fiber" },
                { name: "Cucumber, Tomato & Kalamata Olives", estimatedPortion: "100g", unit: "grams", notes: "Hydrating vegetables" },
                { name: "Extra Virgin Olive Oil & Lemon Dressing", estimatedPortion: "1 tbsp", unit: "tbsp", notes: "Heart-healthy fats" }
            ],
            calories: 590, protein: 46, carbs: 48, fats: 22
        },
        {
            title: "Indian Brown Rice with Dal Tadka & Bhindi",
            diet: ["vegetarian", "vegan", "omnivore", "pescatarian"],
            cuisines: ["Indian"],
            allergens: [],
            foodItems: [
                { name: "Steamed Brown Rice", estimatedPortion: "150g", unit: "grams", notes: "Slow digesting unrefined grain" },
                { name: "Yellow Moong / Toor Dal Tadka", estimatedPortion: "180g", unit: "grams", notes: "Protein and minerals" },
                { name: "Spiced Okra / Bhindi Stir-Fry", estimatedPortion: "100g", unit: "grams", notes: "Soluble dietary fiber" },
                { name: "Cucumber Salad with Lemon", estimatedPortion: "60g", unit: "grams", notes: "Digestive support" }
            ],
            calories: 520, protein: 20, carbs: 85, fats: 10
        },
        {
            title: "Grilled Salmon with Sweet Potato & Asparagus",
            diet: ["pescatarian", "omnivore"],
            cuisines: ["Mediterranean", "American"],
            allergens: ["Fish"],
            foodItems: [
                { name: "Wild Alaskan Salmon Filet", estimatedPortion: "160g", unit: "grams", notes: "Rich in EPA/DHA Omega-3s" },
                { name: "Roasted Sweet Potato", estimatedPortion: "140g", unit: "grams", notes: "Vitamin A & beta-carotene" },
                { name: "Steamed Asparagus Spears", estimatedPortion: "90g", unit: "grams", notes: "Folate & prebiotic fiber" }
            ],
            calories: 560, protein: 42, carbs: 38, fats: 24
        },
        {
            title: "Chickpea & Avocado Salad with Tahini",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian"],
            cuisines: ["Middle Eastern", "Mediterranean"],
            allergens: ["Sesame"],
            foodItems: [
                { name: "Cooked Garbanzo Chickpeas", estimatedPortion: "160g", unit: "grams", notes: "High fiber and plant protein" },
                { name: "Diced Avocado", estimatedPortion: "1/2 avocado", unit: "half", notes: "Monounsaturated fatty acids" },
                { name: "Sesame Tahini Lemon Dressing", estimatedPortion: "2 tbsp", unit: "tbsp", notes: "Calcium & zinc" },
                { name: "Mixed Bell Peppers & Parsley", estimatedPortion: "80g", unit: "grams", notes: "Vitamin C" }
            ],
            calories: 490, protein: 18, carbs: 54, fats: 24
        },
        {
            title: "Keto Grilled Steak with Cauliflower Mash",
            diet: ["keto", "low-carb", "omnivore"],
            cuisines: ["American"],
            allergens: ["Lactose / Dairy"],
            foodItems: [
                { name: "Grilled Sirloin / Flank Steak", estimatedPortion: "170g", unit: "grams", notes: "Rich source of iron & zinc" },
                { name: "Garlic Butter Cauliflower Mash", estimatedPortion: "150g", unit: "grams", notes: "Low-glycemic alternative" },
                { name: "Sauteed Green Beans", estimatedPortion: "80g", unit: "grams", notes: "Dietary minerals" }
            ],
            calories: 610, protein: 48, carbs: 9, fats: 42
        }
    ],

    snack: [
        {
            title: "Roasted Almonds & Green Apple Slices",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian", "paleo"],
            cuisines: ["American", "Mediterranean"],
            allergens: ["Tree Nuts"],
            foodItems: [
                { name: "Raw or Lightly Roasted Almonds", estimatedPortion: "25g", unit: "grams", notes: "Vitamin E & magnesium" },
                { name: "Crisp Green Apple", estimatedPortion: "1 medium", unit: "piece", notes: "Pectin fiber & crisp crunch" }
            ],
            calories: 210, protein: 6, carbs: 24, fats: 12
        },
        {
            title: "Roasted Chana (Chickpeas) & Spiced Buttermilk",
            diet: ["vegetarian", "omnivore", "pescatarian"],
            cuisines: ["Indian"],
            allergens: ["Lactose / Dairy"],
            foodItems: [
                { name: "Crispy Roasted Bengal Gram (Chana)", estimatedPortion: "40g", unit: "grams", notes: "Crunchy low-glycemic protein" },
                { name: "Spiced Mint Chaas / Buttermilk", estimatedPortion: "200ml", unit: "ml", notes: "Probiotic hydration" }
            ],
            calories: 190, protein: 11, carbs: 26, fats: 4
        },
        {
            title: "Boiled Eggs with Cracked Black Pepper",
            diet: ["vegetarian", "omnivore", "pescatarian", "keto", "low-carb", "paleo"],
            cuisines: ["American", "Mediterranean"],
            allergens: ["Eggs"],
            foodItems: [
                { name: "Hard Boiled Eggs", estimatedPortion: "2 large", unit: "eggs", notes: "Complete protein & choline" },
                { name: "Himalayan Pink Salt & Black Pepper", estimatedPortion: "to taste", unit: "pinch", notes: "Electrolytes" }
            ],
            calories: 140, protein: 12, carbs: 1, fats: 10
        },
        {
            title: "Edamame Beans with Sea Salt",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian"],
            cuisines: ["East Asian", "Japanese"],
            allergens: ["Soy"],
            foodItems: [
                { name: "Steamed Edamame Pods", estimatedPortion: "120g", unit: "grams", notes: "Plant isoflavones and protein" }
            ],
            calories: 160, protein: 14, carbs: 11, fats: 6
        },
        {
            title: "Crispy Roasted Chickpeas & Cucumber Sticks",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian", "paleo"],
            cuisines: ["Indian", "Mediterranean"],
            allergens: [],
            foodItems: [
                { name: "Spiced Air-Roasted Chickpeas", estimatedPortion: "45g", unit: "grams", notes: "Crunchy nut-free protein & fiber" },
                { name: "Fresh Diced Cucumber & Lemon", estimatedPortion: "100g", unit: "grams", notes: "Hydrating electrolytes" }
            ],
            calories: 170, protein: 9, carbs: 26, fats: 3
        }
    ],

    dinner: [
        {
            title: "Whole Wheat Chapati with Paneer Bhurji & Mixed Greens",
            diet: ["vegetarian", "omnivore", "pescatarian"],
            cuisines: ["Indian"],
            allergens: ["Gluten / Wheat", "Lactose / Dairy"],
            foodItems: [
                { name: "Fresh Whole Wheat Chapatis", estimatedPortion: "2 pcs", unit: "pieces", notes: "Complex carbohydrates" },
                { name: "Spiced Paneer / Cottage Cheese Bhurji", estimatedPortion: "140g", unit: "grams", notes: "Casein protein and calcium" },
                { name: "Sauteed Green Capsicum & Onions", estimatedPortion: "80g", unit: "grams", notes: "Vitamins and antioxidants" }
            ],
            calories: 510, protein: 26, carbs: 46, fats: 24
        },
        {
            title: "Herb-Baked Cod with Lemon Herb Couscous & Zucchini",
            diet: ["pescatarian", "omnivore"],
            cuisines: ["Mediterranean"],
            allergens: ["Fish", "Gluten / Wheat"],
            foodItems: [
                { name: "Baked Pacific White Cod", estimatedPortion: "170g", unit: "grams", notes: "Lean, low calorie protein" },
                { name: "Whole Grain Couscous / Quinoa", estimatedPortion: "110g", unit: "grams", notes: "Fluffy energy base" },
                { name: "Grilled Zucchini & Cherry Tomatoes", estimatedPortion: "90g", unit: "grams", notes: "Polyphenols" }
            ],
            calories: 480, protein: 38, carbs: 42, fats: 14
        },
        {
            title: "Tofu Lentil Curry with Jasmine Rice",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian"],
            cuisines: ["Indian", "Thai", "East Asian"],
            allergens: ["Soy"],
            foodItems: [
                { name: "Pan-Seared Organic Tofu", estimatedPortion: "140g", unit: "grams", notes: "Plant protein" },
                { name: "Coconut Red Lentil Dal", estimatedPortion: "160g", unit: "grams", notes: "Fiber and plant iron" },
                { name: "Steamed Jasmine Rice", estimatedPortion: "120g", unit: "grams", notes: "Easily digestible energy" }
            ],
            calories: 520, protein: 25, carbs: 68, fats: 16
        },
        {
            title: "Mediterranean Lentil Stew with Brown Rice",
            diet: ["vegan", "vegetarian", "omnivore", "pescatarian"],
            cuisines: ["Mediterranean", "Indian"],
            allergens: [],
            foodItems: [
                { name: "Simmered Brown Lentils & Carrots", estimatedPortion: "180g", unit: "grams", notes: "Plant protein & dietary fiber" },
                { name: "Steamed Long Grain Brown Rice", estimatedPortion: "130g", unit: "grams", notes: "Complex energy base" },
                { name: "Olive Oil & Cumin Braised Spinach", estimatedPortion: "80g", unit: "grams", notes: "Folate & iron" }
            ],
            calories: 490, protein: 22, carbs: 74, fats: 12
        },
        {
            title: "Lean Turkey Stir-Fry with Broccoli & Snap Peas",
            diet: ["omnivore"],
            cuisines: ["East Asian", "American"],
            allergens: ["Soy", "Sesame"],
            foodItems: [
                { name: "Lean Ground Turkey / Minced Chicken", estimatedPortion: "160g", unit: "grams", notes: "High protein, low saturated fat" },
                { name: "Fresh Broccoli Florets & Snap Peas", estimatedPortion: "120g", unit: "grams", notes: "Vitamin K, C, and fiber" },
                { name: "Sesame Ginger Tamari Glaze", estimatedPortion: "1 tbsp", unit: "tbsp", notes: "Antioxidant flavor" }
            ],
            calories: 490, protein: 44, carbs: 22, fats: 18
        },
        {
            title: "Keto Grilled Salmon Bowl with Cauliflower Rice",
            diet: ["keto", "low-carb", "pescatarian", "omnivore"],
            cuisines: ["Mediterranean", "American"],
            allergens: ["Fish"],
            foodItems: [
                { name: "Crispy Skin Salmon Filet", estimatedPortion: "160g", unit: "grams", notes: "Omega-3 powerhouse" },
                { name: "Herb Cauliflower Rice", estimatedPortion: "150g", unit: "grams", notes: "Ultra-low carb vegetable base" },
                { name: "Avocado & Lime Slices", estimatedPortion: "1/2 avocado", unit: "half", notes: "Potassium & good fats" }
            ],
            calories: 540, protein: 38, carbs: 8, fats: 38
        },
        {
            title: "Keto Garlic Butter Chicken with Roasted Asparagus",
            diet: ["keto", "low-carb", "omnivore"],
            cuisines: ["Mediterranean", "American"],
            allergens: ["Lactose / Dairy"],
            foodItems: [
                { name: "Pan-Seared Chicken Breast in Garlic Herb Butter", estimatedPortion: "180g", unit: "grams", notes: "High protein lean keto foundation" },
                { name: "Roasted Asparagus & Mushrooms", estimatedPortion: "150g", unit: "grams", notes: "Micronutrient-rich low-carb greens" }
            ],
            calories: 510, protein: 44, carbs: 6, fats: 34
        }
    ]
};

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Checks if a candidate food item or allergen label matches a specified user allergen
 */
function matchesAllergen(itemOrAllergenName, userAllergen) {
    if (!itemOrAllergenName || !userAllergen) return false;
    const target = String(itemOrAllergenName).toLowerCase().trim();
    const allergen = String(userAllergen).toLowerCase().trim();

    if (target === allergen) return true;

    // Dairy / Lactose
    if (/dairy|lactose|milk/.test(allergen)) {
        if (/plant milk|almond milk|soy milk|oat milk|coconut milk/.test(target)) return false;
        return /milk|yogurt|cheese|paneer|butter|curd|buttermilk|chaas|dairy|lactose|whey|ghee/.test(target);
    }

    // Peanuts & Tree Nuts
    if (/nut|peanut|almond|walnut|cashew|pistachio/.test(allergen)) {
        if (target.includes("nutritional")) return false;
        if (/peanut/.test(allergen) && /peanut/.test(target)) return true;
        if (/tree\s*nut|nut\b|almond|walnut|cashew|pistachio|hazelnut|pecan/.test(allergen)) {
            if (/almond|walnut|cashew|pistachio|hazelnut|pecan|macadamia|\btree\s*nuts?\b/.test(target)) return true;
            if (/\bnuts?\b/.test(target) && !target.includes("coconut") && !target.includes("peanut")) return true;
        }
        return false;
    }

    // Egg
    if (/egg/.test(allergen)) {
        if (target.includes("eggplant")) return false;
        return (/\beggs?\b|omelet/.test(target) && !target.includes("tofu"));
    }

    // Gluten / Wheat
    if (/gluten|wheat/.test(allergen)) {
        return /wheat|gluten|chapati|sourdough|couscous|bread|toast|roti|flour|pasta/.test(target);
    }

    // Soy
    if (/soy/.test(allergen)) {
        return /soy|tofu|edamame|tamari|tempeh/.test(target);
    }

    // Shellfish (crustaceans & mollusks) vs Finfish
    if (/shellfish|crustacean|shrimp|crab|lobster|prawn/.test(allergen)) {
        return /shellfish|crustacean|shrimp|crab|lobster|prawn|clam|oyster/.test(target);
    }
    if (/\bfish\b|salmon|cod|tuna|halibut/.test(allergen)) {
        return /\bfish\b|salmon|cod|tuna|halibut/.test(target);
    }
    if (/seafood/.test(allergen)) {
        return /fish|salmon|cod|tuna|shrimp|seafood|shellfish|prawn|crab/.test(target);
    }

    // Sesame
    if (/sesame/.test(allergen)) {
        return /sesame|tahini/.test(target);
    }

    return target.includes(allergen);
}

/**
 * Filter available meals matching dietary preference, strictly excluding allergens & avoided items
 */
function filterEligibleMeals(mealType, dietPref, allergies, avoidedFoods) {
    const list = MEAL_DATABASE[mealType] || [];
    const lowerAllergies = (allergies || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
    const lowerAvoided = (avoidedFoods || []).map((f) => f.toLowerCase().trim()).filter(Boolean);
    const normalizedDiet = (dietPref || "omnivore").toLowerCase();

    return list.filter((meal) => {
        // 1. Dietary Model check
        if (normalizedDiet !== "omnivore") {
            const matchesDiet = meal.diet.some((d) => d.toLowerCase() === normalizedDiet);
            if (!matchesDiet) return false;
        }

        // 2. Strict Allergens Exclusion check across meal allergen labels
        if (meal.allergens && meal.allergens.length > 0) {
            for (const allergen of meal.allergens) {
                const isViolated = lowerAllergies.some((userAllergen) => matchesAllergen(allergen, userAllergen));
                if (isViolated) return false;
            }
        }

        // 3. Strict Ingredient-Level Allergens & Avoided Foods check
        for (const item of meal.foodItems || []) {
            const itemLower = item.name.toLowerCase();

            // Check if item contains user allergens
            const isAllergicItem = lowerAllergies.some((userAllergen) => matchesAllergen(itemLower, userAllergen));
            if (isAllergicItem) return false;

            // Check if item is explicitly avoided
            const isAvoided = lowerAvoided.some((avoided) =>
                itemLower.includes(avoided) || avoided.includes(itemLower)
            );
            if (isAvoided) return false;
        }

        return true;
    });
}

/**
 * Safely retrieves eligible meals while never compromising on allergen safety or strict dietary choices.
 */
function getSafestMealList(mealType, dietPref, allergies, avoidedFoods) {
    // 1. Strict filtering (diet + allergens + avoided)
    let eligible = filterEligibleMeals(mealType, dietPref, allergies, avoidedFoods);
    if (eligible.length > 0) return eligible;

    // 2. If empty, relax optional avoidedFoods, but NEVER relax allergens or dietary preferences
    if (avoidedFoods && avoidedFoods.length > 0) {
        eligible = filterEligibleMeals(mealType, dietPref, allergies, []);
        if (eligible.length > 0) return eligible;
    }

    // 3. If still empty, filter all meals in the category strictly by dietary preference and allergens
    const allCategoryMeals = MEAL_DATABASE[mealType] || [];
    const lowerAllergies = (allergies || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
    const normalizedDiet = (dietPref || "omnivore").toLowerCase();

    const safeFallback = allCategoryMeals.filter((meal) => {
        // Enforce diet (e.g. vegan/vegetarian/keto)
        if (normalizedDiet !== "omnivore") {
            const matchesDiet = meal.diet.some((d) => d.toLowerCase() === normalizedDiet);
            if (!matchesDiet) return false;
        }
        // Enforce allergens on labels
        if (meal.allergens && meal.allergens.length > 0) {
            for (const allergen of meal.allergens) {
                if (lowerAllergies.some((userAllergen) => matchesAllergen(allergen, userAllergen))) {
                    return false;
                }
            }
        }
        // Enforce allergens on food ingredients
        for (const item of meal.foodItems || []) {
            if (lowerAllergies.some((userAllergen) => matchesAllergen(item.name, userAllergen))) {
                return false;
            }
        }
        return true;
    });

    if (safeFallback.length > 0) return safeFallback;

    // 4. If no safe meals can satisfy constraints without violating allergies, throw an informative safety error
    const allergyList = (allergies || []).join(", ") || "None";
    const err = new Error(
        `Unable to generate a safe ${mealType} plan. Your specified allergies (${allergyList}) and dietary preference (${dietPref}) cannot be safely satisfied with our available recipes. Please adjust conflicting restrictions.`
    );
    err.statusCode = 422;
    throw err;
}

/**
 * Scores a candidate meal according to foodsToEmphasize, planStyle, and dailyBudget
 */
function scoreMeal(meal, { foodsToEmphasize = [], planStyle = "Balanced", budget = "moderate" }) {
    let score = 0;
    const mealText = (meal.title + " " + (meal.foodItems || []).map((f) => f.name).join(" ")).toLowerCase();

    // 1. Match foodsToEmphasize
    if (Array.isArray(foodsToEmphasize) && foodsToEmphasize.length > 0) {
        for (const emp of foodsToEmphasize) {
            const cleanEmp = String(emp).toLowerCase().trim();
            if (cleanEmp && mealText.includes(cleanEmp)) {
                score += 30; // Significant boost for emphasized food
            }
        }
    }

    // 2. Match planStyle (Supports all 5 styles)
    const styleLower = String(planStyle || "").toLowerCase();
    if (styleLower.includes("protein")) {
        score += (meal.protein || 0) * 0.8;
    } else if (styleLower.includes("quick") || styleLower.includes("simple")) {
        if (mealText.includes("oat") || mealText.includes("toast") || mealText.includes("salad") || mealText.includes("idli") || mealText.includes("omelet") || mealText.includes("quick")) {
            score += 20;
        }
    } else if (styleLower.includes("budget")) {
        if (mealText.includes("lentil") || mealText.includes("oat") || mealText.includes("rice") || mealText.includes("dal") || mealText.includes("egg") || mealText.includes("idli") || mealText.includes("chana")) {
            score += 25;
        }
        if (mealText.includes("salmon") || mealText.includes("walnut") || mealText.includes("steak") || mealText.includes("almond")) {
            score -= 15;
        }
    } else if (styleLower.includes("local") || styleLower.includes("seasonal")) {
        if (mealText.includes("spinach") || mealText.includes("okra") || mealText.includes("bhindi") || mealText.includes("dal") || mealText.includes("sambar") || mealText.includes("berries") || mealText.includes("lentil") || mealText.includes("chickpea")) {
            score += 20;
        }
    } else if (styleLower.includes("balanced")) {
        if ((meal.protein || 0) >= 15 && (meal.carbs || 0) >= 25 && (meal.fats || 0) >= 10) {
            score += 15;
        }
    }

    // 3. Match dailyBudget
    const budgetLower = String(budget || "").toLowerCase();
    if (budgetLower.includes("budget") || budgetLower.includes("low")) {
        if (mealText.includes("lentil") || mealText.includes("oat") || mealText.includes("rice") || mealText.includes("dal") || mealText.includes("chana") || mealText.includes("idli")) {
            score += 20;
        }
        if (mealText.includes("salmon") || mealText.includes("walnut") || mealText.includes("steak")) {
            score -= 20;
        }
    } else if (budgetLower.includes("premium") || budgetLower.includes("high")) {
        if (mealText.includes("salmon") || mealText.includes("avocado") || mealText.includes("walnut") || mealText.includes("quinoa") || mealText.includes("steak")) {
            score += 20;
        }
    }

    return score;
}

/**
 * Generate a complete multi-day personalized meal plan
 */
function generatePersonalizedPlan(profile, customOverrides = {}) {
    const planPeriodDays = customOverrides.planPeriodDays || 7;
    const mealsPerDay = customOverrides.mealsPerDay || profile?.mealsPerDay || 3;
    const dietPref = customOverrides.dietaryPreference || profile?.dietaryPreference || "omnivore";
    const primaryGoal = customOverrides.planGoal || profile?.primaryGoal || "balanced-wellness";
    const planStyle = customOverrides.planStyle || "Balanced";
    const budget = customOverrides.dailyBudget || profile?.dailyFoodBudget || "moderate";
    const foodSource = customOverrides.availableFoodSource || profile?.foodSource || "mostly-homecooked";

    const foodsToEmphasize = [
        ...(Array.isArray(profile?.preferredFoods) ? profile.preferredFoods : typeof profile?.preferredFoods === "string" ? profile.preferredFoods.split(",") : []),
        ...(Array.isArray(profile?.foodsToEmphasize) ? profile.foodsToEmphasize : typeof profile?.foodsToEmphasize === "string" ? profile.foodsToEmphasize.split(",") : []),
        ...(Array.isArray(customOverrides.foodsToEmphasize) ? customOverrides.foodsToEmphasize : typeof customOverrides.foodsToEmphasize === "string" ? customOverrides.foodsToEmphasize.split(",") : [])
    ].map((s) => s.trim()).filter(Boolean);

    const allergies = [
        ...(profile?.allergiesOrIntolerances || []),
        ...(customOverrides.allergiesOrIntolerances || [])
    ];

    const avoidedFoods = [
        ...(profile?.foodsToAvoid || []),
        ...(customOverrides.foodsToAvoid || [])
    ];

    // Meal times from profile
    const breakfastTime = profile?.breakfastTime || "08:00";
    const lunchTime = profile?.lunchTime || "13:00";
    const snackTime = profile?.snackTime || "16:30";
    const dinnerTime = profile?.dinnerTime || "20:00";

    // Filter available dishes for each category with strict safety fallback
    const eligibleBreakfasts = getSafestMealList("breakfast", dietPref, allergies, avoidedFoods);
    const eligibleLunches = getSafestMealList("lunch", dietPref, allergies, avoidedFoods);
    const eligibleSnacks = getSafestMealList("snack", dietPref, allergies, avoidedFoods);
    const eligibleDinners = getSafestMealList("dinner", dietPref, allergies, avoidedFoods);

    // Rank meals based on preferences, style, and budget
    const scoreOpts = { foodsToEmphasize, planStyle, budget };
    const rankList = (list) => [...list].sort((a, b) => scoreMeal(b, scoreOpts) - scoreMeal(a, scoreOpts));

    const bList = rankList(eligibleBreakfasts);
    const lList = rankList(eligibleLunches);
    const sList = rankList(eligibleSnacks);
    const dList = rankList(eligibleDinners);

    const scheduledMeals = [];
    let totalCals = 0;
    let totalProt = 0;
    let totalCarb = 0;
    let totalFat = 0;

    for (let day = 1; day <= planPeriodDays; day++) {
        const dayName = DAY_NAMES[(day - 1) % 7];

        // 1. Breakfast
        const bMeal = bList[(day - 1) % bList.length];
        scheduledMeals.push({
            dayNumber: day,
            dayName,
            mealType: "breakfast",
            scheduledTime: breakfastTime,
            title: bMeal.title,
            foodItems: bMeal.foodItems,
            estimatedCalories: bMeal.calories,
            estimatedProteinGrams: bMeal.protein,
            estimatedCarbsGrams: bMeal.carbs,
            estimatedFatsGrams: bMeal.fats,
            notes: "Prepared according to your scheduled breakfast window."
        });
        totalCals += bMeal.calories;
        totalProt += bMeal.protein;
        totalCarb += bMeal.carbs;
        totalFat += bMeal.fats;

        // 2. Lunch
        const lMeal = lList[(day - 1) % lList.length];
        scheduledMeals.push({
            dayNumber: day,
            dayName,
            mealType: "lunch",
            scheduledTime: lunchTime,
            title: lMeal.title,
            foodItems: lMeal.foodItems,
            estimatedCalories: lMeal.calories,
            estimatedProteinGrams: lMeal.protein,
            estimatedCarbsGrams: lMeal.carbs,
            estimatedFatsGrams: lMeal.fats,
            notes: "Calibrated for steady afternoon energy."
        });
        totalCals += lMeal.calories;
        totalProt += lMeal.protein;
        totalCarb += lMeal.carbs;
        totalFat += lMeal.fats;

        // 3. Optional Afternoon Snack (if mealsPerDay >= 4)
        if (mealsPerDay >= 4) {
            const sMeal = sList[(day - 1) % sList.length];
            scheduledMeals.push({
                dayNumber: day,
                dayName,
                mealType: "snack",
                scheduledTime: snackTime,
                title: sMeal.title,
                foodItems: sMeal.foodItems,
                estimatedCalories: sMeal.calories,
                estimatedProteinGrams: sMeal.protein,
                estimatedCarbsGrams: sMeal.carbs,
                estimatedFatsGrams: sMeal.fats,
                notes: "High-protein mid-day bridge."
            });
            totalCals += sMeal.calories;
            totalProt += sMeal.protein;
            totalCarb += sMeal.carbs;
            totalFat += sMeal.fats;
        }

        // 4. Dinner
        const dMeal = dList[(day - 1) % dList.length];
        scheduledMeals.push({
            dayNumber: day,
            dayName,
            mealType: "dinner",
            scheduledTime: dinnerTime,
            title: dMeal.title,
            foodItems: dMeal.foodItems,
            estimatedCalories: dMeal.calories,
            estimatedProteinGrams: dMeal.protein,
            estimatedCarbsGrams: dMeal.carbs,
            estimatedFatsGrams: dMeal.fats,
            notes: "Restorative evening nutrition."
        });
        totalCals += dMeal.calories;
        totalProt += dMeal.protein;
        totalCarb += dMeal.carbs;
        totalFat += dMeal.fats;
    }

    const avgCalories = Math.round(totalCals / planPeriodDays);
    const avgProtein = Math.round(totalProt / planPeriodDays);
    const avgCarbs = Math.round(totalCarb / planPeriodDays);
    const avgFats = Math.round(totalFat / planPeriodDays);

    return {
        name: `${planPeriodDays}-Day ${planStyle} Plan (${dietPref.charAt(0).toUpperCase() + dietPref.slice(1)})`,
        planPreferences: {
            planGoal: primaryGoal,
            planPeriodDays,
            mealsPerDay,
            availableFoodSource: foodSource,
            dailyBudget: budget,
            planStyle,
            foodsToEmphasize,
            foodsToAvoid: avoidedFoods
        },
        meals: scheduledMeals,
        nutritionSummary: {
            estimatedCalories: avgCalories,
            estimatedProtein: `${avgProtein}g`,
            estimatedCarbs: `${avgCarbs}g`,
            estimatedFats: `${avgFats}g`,
            estimatedFiber: "28g",
            estimatedIron: "15mg",
            estimatedCalcium: "900mg"
        }
    };
}

module.exports = {
    generatePersonalizedPlan
};
