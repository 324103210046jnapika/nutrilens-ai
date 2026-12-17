import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { getActiveMealPlan } from "../api/mealPlanApi";
import {
    getActivePlanDay,
    setActivePlanDay,
    getAvailableDays,
    resolvePlannedMeal
} from "../utils/mealPlanUtils";
import {
    createMealLog,
    uploadMealPhoto,
    analyzeMeal,
    updateMealLog,
    confirmFoodItem
} from "../api/mealLogApi";
import PageHeader from "../components/common/PageHeader";
import Card from "../components/common/Card";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import "./MealAnalysis.css";

const CONSUMPTION_OPTIONS = [
    { value: "full", label: "Full meal", sub: "100% consumed", icon: "🌟" },
    { value: "most", label: "Most of the meal", sub: "Approx. 75%", icon: "🍲" },
    { value: "half", label: "Half", sub: "Approx. 50%", icon: "🥗" },
    { value: "small", label: "Small portion", sub: "Approx. 25%", icon: "🥣" },
    { value: "custom", label: "Custom", sub: "User specified", icon: "✏️" }
];

const UNIT_OPTIONS = ["serving", "cup", "bowl", "grams", "piece", "tablespoon", "plate"];

const getConfidenceMeta = (confidence, isManual, source, isMatchedToPlan = false) => {
    if (source === "user_confirmed") {
        return {
            level: "user_confirmed",
            className: "confidence-user-confirmed",
            label: "User Confirmed",
            icon: "✓",
            isReviewNeeded: false
        };
    }
    if (isManual || source === "manual" || source === "quick_add" || confidence === null || (confidence === undefined && isManual)) {
        return {
            level: "manual",
            className: "confidence-manual",
            label: "Added by user",
            icon: "👤",
            isReviewNeeded: false
        };
    }
    const val = confidence !== undefined && confidence !== null ? Number(confidence) : 0.85;
    const pct = Math.round(val * 100);
    const planSuffix = isMatchedToPlan ? " • In Plan" : "";

    if (val >= 0.80) {
        return {
            level: "high",
            className: isMatchedToPlan ? "confidence-matched" : "confidence-high",
            label: `${pct}% confidence${planSuffix}`,
            icon: "✓",
            isReviewNeeded: false
        };
    } else if (val >= 0.60) {
        return {
            level: "medium",
            className: isMatchedToPlan ? "confidence-matched" : "confidence-medium",
            label: `${pct}% confidence${planSuffix}`,
            icon: "•",
            isReviewNeeded: false
        };
    } else {
        return {
            level: "low",
            className: "confidence-low",
            label: `${pct}% • Review suggestion`,
            icon: "⚠️",
            isReviewNeeded: true
        };
    }
};

const NUTRITION_CATALOG = [
    { name: "Oatmeal", portion: "1 bowl cooked", unit: "bowl", estimatedGrams: 220, category: "Grains" },
    { name: "Almond Butter", portion: "2 tbsp", unit: "tablespoon", estimatedGrams: 32, category: "Healthy Fats" },
    { name: "Berries", portion: "1/2 cup fresh", unit: "cup", estimatedGrams: 75, category: "Fruits" },
    { name: "Greek Yogurt", portion: "3/4 cup", unit: "cup", estimatedGrams: 150, category: "Dairy" },
    { name: "Banana", portion: "1 medium", unit: "piece", estimatedGrams: 118, category: "Fruits" },
    { name: "Scrambled Eggs", portion: "2 eggs", unit: "piece", estimatedGrams: 110, category: "Eggs" },
    { name: "Sourdough Toast", portion: "1 slice toasted", unit: "piece", estimatedGrams: 60, category: "Breads" },
    { name: "Grilled Chicken Breast", portion: "1 fillet", unit: "piece", estimatedGrams: 150, category: "Poultry" },
    { name: "Baked Salmon", portion: "1 fillet", unit: "piece", estimatedGrams: 150, category: "Seafood" },
    { name: "Brown Rice", portion: "1 cup cooked", unit: "cup", estimatedGrams: 150, category: "Grains" },
    { name: "Steamed Broccoli", portion: "1 cup florets", unit: "cup", estimatedGrams: 100, category: "Vegetables" },
    { name: "Dal", portion: "1 cup cooked", unit: "bowl", estimatedGrams: 180, category: "Legumes" },
    { name: "Avocado", portion: "1/2 avocado", unit: "piece", estimatedGrams: 80, category: "Healthy Fats" },
    { name: "Quinoa", portion: "3/4 cup cooked", unit: "cup", estimatedGrams: 130, category: "Grains" },
    { name: "Garden Salad", portion: "1.5 cups", unit: "bowl", estimatedGrams: 120, category: "Salads" },
    { name: "Tofu", portion: "1 cup cubed", unit: "bowl", estimatedGrams: 120, category: "Soy Protein" },
    { name: "Sweet Potato", portion: "1 medium roasted", unit: "piece", estimatedGrams: 130, category: "Tubers" },
    { name: "Idli", portion: "2 pieces", unit: "piece", estimatedGrams: 120, category: "Breakfast & Fermented" },
    { name: "Dosa", portion: "1 medium dosa", unit: "piece", estimatedGrams: 120, category: "Breakfast & Fermented" },
    { name: "Sambar", portion: "1 bowl", unit: "bowl", estimatedGrams: 180, category: "Lentils & Curries" },
    { name: "Coconut Chutney", portion: "2 tbsp", unit: "tablespoon", estimatedGrams: 50, category: "Condiments & Dips" },
    { name: "Biryani", portion: "1 plate", unit: "plate", estimatedGrams: 250, category: "Grains & Rice" },
    { name: "Roti / Chapati", portion: "2 pieces", unit: "piece", estimatedGrams: 100, category: "Breads" },
    { name: "Paneer", portion: "1 cup cubed", unit: "bowl", estimatedGrams: 120, category: "Dairy" }
];


const MEAL_QUICK_SUGGESTIONS = [
    { name: "Brown Rice", portion: "1 cup cooked", unit: "cup", estimatedGrams: 195 },
    { name: "Steamed White Rice", portion: "1 cup cooked", unit: "cup", estimatedGrams: 180 },
    { name: "Steamed Broccoli", portion: "1 cup", unit: "cup", estimatedGrams: 90 },
    { name: "Garden Salad", portion: "1 bowl", unit: "bowl", estimatedGrams: 120 },
    { name: "Roasted Sweet Potato", portion: "1 medium", unit: "piece", estimatedGrams: 130 },
    { name: "Grilled Chicken", portion: "1 fillet", unit: "piece", estimatedGrams: 150 },
    { name: "Sourdough Toast", portion: "1 slice", unit: "piece", estimatedGrams: 60 },
    { name: "Scrambled Eggs", portion: "2 eggs", unit: "piece", estimatedGrams: 110 },
    { name: "Oatmeal", portion: "1 bowl cooked", unit: "bowl", estimatedGrams: 220 },
    { name: "Greek Yogurt", portion: "3/4 cup", unit: "cup", estimatedGrams: 150 },
    { name: "Berries", portion: "1/2 cup fresh", unit: "cup", estimatedGrams: 75 }
];

const estimateFoodNutrition = (name, grams) => {
    const lower = (name || "").toLowerCase().trim();
    let calPer100 = 120, pPer100 = 5.0, cPer100 = 15.0, fPer100 = 3.0;

    if (lower.includes("chicken") || lower.includes("turkey") || lower.includes("meat")) {
        calPer100 = 165; pPer100 = 31.0; cPer100 = 0.0; fPer100 = 3.6;
    } else if (lower.includes("salmon") || lower.includes("fish") || lower.includes("tuna")) {
        calPer100 = 208; pPer100 = 20.0; cPer100 = 0.0; fPer100 = 13.0;
    } else if (lower.includes("egg")) {
        calPer100 = 148; pPer100 = 10.0; cPer100 = 1.0; fPer100 = 11.0;
    } else if (lower.includes("tofu") || lower.includes("paneer")) {
        calPer100 = 120; pPer100 = 12.0; cPer100 = 2.0; fPer100 = 7.0;
    } else if (lower.includes("almond butter")) {
        calPer100 = 614; pPer100 = 21.0; cPer100 = 18.8; fPer100 = 55.5;
    } else if (lower.includes("peanut butter")) {
        calPer100 = 588; pPer100 = 25.1; cPer100 = 20.0; fPer100 = 50.4;
    } else if (lower.includes("oat") || lower.includes("porridge")) {
        calPer100 = 68; pPer100 = 2.4; cPer100 = 12.0; fPer100 = 1.4;
    } else if (lower.includes("sweet potato") || lower.includes("yam")) {
        calPer100 = 86; pPer100 = 1.6; cPer100 = 20.1; fPer100 = 0.1;
    } else if (lower.includes("potato")) {
        calPer100 = 93; pPer100 = 2.5; cPer100 = 21.0; fPer100 = 0.1;
    } else if (lower.includes("rice") || lower.includes("quinoa")) {
        calPer100 = 130; pPer100 = 2.7; cPer100 = 28.0; fPer100 = 0.3;
    } else if (lower.includes("bread") || lower.includes("roti") || lower.includes("chapati") || lower.includes("toast")) {
        calPer100 = 250; pPer100 = 8.5; cPer100 = 48.0; fPer100 = 2.5;
    } else if (lower.includes("avocado")) {
        calPer100 = 160; pPer100 = 2.0; cPer100 = 8.5; fPer100 = 14.7;
    } else if (lower.includes("oil") || lower.includes("butter") || lower.includes("nut") || lower.includes("seed")) {
        calPer100 = 580; pPer100 = 18.0; cPer100 = 20.0; fPer100 = 50.0;
    } else if (lower.includes("salad") || lower.includes("broccoli") || lower.includes("asparagus") || lower.includes("spinach") || lower.includes("veg")) {
        calPer100 = 30; pPer100 = 2.0; cPer100 = 6.0; fPer100 = 0.3;
    } else if (lower.includes("dal") || lower.includes("lentil") || lower.includes("bean") || lower.includes("chickpea")) {
        calPer100 = 116; pPer100 = 9.0; cPer100 = 20.0; fPer100 = 0.4;
    } else if (lower.includes("idli")) {
        calPer100 = 140; pPer100 = 4.2; cPer100 = 28.5; fPer100 = 0.4;
    } else if (lower.includes("dosa")) {
        calPer100 = 168; pPer100 = 3.9; cPer100 = 29.0; fPer100 = 3.7;
    } else if (lower.includes("sambar")) {
        calPer100 = 68; pPer100 = 3.2; cPer100 = 9.8; fPer100 = 1.8;
    } else if (lower.includes("chutney")) {
        calPer100 = 235; pPer100 = 2.8; cPer100 = 7.5; fPer100 = 22.0;
    } else if (lower.includes("biryani")) {
        calPer100 = 185; pPer100 = 6.5; cPer100 = 24.0; fPer100 = 7.0;
    } else if (lower.includes("berry") || lower.includes("berries") || lower.includes("blueberry") || lower.includes("strawberry")) {
        calPer100 = 57; pPer100 = 0.7; cPer100 = 14.5; fPer100 = 0.3;
    } else if (lower.includes("banana")) {
        calPer100 = 89; pPer100 = 1.1; cPer100 = 22.8; fPer100 = 0.3;
    } else if (lower.includes("fruit") || lower.includes("apple")) {
        calPer100 = 60; pPer100 = 0.5; cPer100 = 15.0; fPer100 = 0.2;
    } else if (lower.includes("yogurt") || lower.includes("curd")) {
        calPer100 = 85; pPer100 = 8.0; cPer100 = 4.0; fPer100 = 4.0;
    }

    const factor = grams / 100;
    return {
        estimatedCalories: Math.round(calPer100 * factor),
        estimatedProteinGrams: +(pPer100 * factor).toFixed(1),
        estimatedCarbsGrams: +(cPer100 * factor).toFixed(1),
        estimatedFatsGrams: +(fPer100 * factor).toFixed(1)
    };
};

function MealAnalysisPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);

    // Active plan day: initialized from router navigation state (if passed) or persistent store
    const initialDay = location.state?.dayNumber ? Number(location.state.dayNumber) : getActivePlanDay();
    const [activeDay, setActiveDay] = useState(initialDay || 1);

    // Context passed from Screen 1 (if launched from a specific meal card)
    const passedMealType = location.state?.mealType;
    const contextMealTitle = location.state?.mealTitle || "";
    const contextMealTime = location.state?.scheduledTime || "";
    const contextMealPlanId = location.state?.mealPlanId || null;
    const contextMealPlanMealId = location.state?.mealPlanMealId || null;

    // State
    const [activePlan, setActivePlan] = useState(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [dragActive, setDragActive] = useState(false);

    const [mealLogId, setMealLogId] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [analysisStep, setAnalysisStep] = useState(0); // 0: not started, 1: received, 2: regions, 3: portions
    const [recognitionOutcome, setRecognitionOutcome] = useState("");
    const [confirmedFoods, setConfirmedFoods] = useState([]);
    const [planComparison, setPlanComparison] = useState(null);
    const [highlightedFoodIndex, setHighlightedFoodIndex] = useState(null);
    const [consumptionAmount, setConsumptionAmount] = useState("full");
    const [customConsumptionPercentage, setCustomConsumptionPercentage] = useState(80);
    const [userNotes, setUserNotes] = useState("");
    const [userAcknowledgedPartial, setUserAcknowledgedPartial] = useState(false);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");
    const [infoMessage, setInfoMessage] = useState("");

    // Modal state for editing/adding foods
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [editingFoodIndex, setEditingFoodIndex] = useState(null);
    const [foodForm, setFoodForm] = useState({
        name: "",
        portion: "1",
        unit: "serving",
        estimatedGrams: 100
    });

    // Load active plan for planned meal reference
    useEffect(() => {
        const loadPlan = async () => {
            try {
                const res = await getActiveMealPlan();
                const plan = res?.mealPlan || res?.data;
                if (plan) {
                    setActivePlan(plan);
                    if (!location.state?.dayNumber) {
                        const resolvedDay = getActivePlanDay(plan);
                        setActiveDay(resolvedDay);
                    }
                }
            } catch (err) {
                console.error("Failed to load active plan:", err);
            }
        };
        loadPlan();
    }, [location.state?.dayNumber]);

    // Handle day switching within Meal Capture
    const handleDayChange = (newDay) => {
        const num = Number(newDay);
        if (!isNaN(num) && num > 0) {
            setActiveDay(num);
            setActivePlanDay(num, activePlan?._id);
        }
    };

    // Available days in active plan
    const availableDays = getAvailableDays(activePlan);

    // Resolving planned meal strictly belonging to activeDay
    const plannedMeal = resolvePlannedMeal(
        activePlan,
        activeDay,
        passedMealType || "breakfast",
        contextMealTitle
    );

    const effectiveMealType = plannedMeal?.mealType || passedMealType || "breakfast";
    const effectiveMealTime = plannedMeal?.scheduledTime || contextMealTime || "08:00";

    // Handle File Selection
    const handleFile = async (file) => {
        if (!file) return;

        // Validation
        const validTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
        if (!validTypes.includes(file.type)) {
            setError("Invalid image format. Please select a JPEG, PNG, or WebP photo.");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError("Image size exceeds 5 MB limit. Please choose a smaller photo.");
            return;
        }

        setError("");
        setSelectedFile(file);
        const objectUrl = typeof window.URL?.createObjectURL === "function"
            ? window.URL.createObjectURL(file)
            : "blob:mock-photo-url";
        setPreviewUrl(objectUrl);

        // Create initial MealLog and upload photo immediately
        try {
            setUploading(true);
            const initialLogRes = await createMealLog({
                mealType: effectiveMealType,
                scheduledTime: effectiveMealTime,
                mealPlanId: contextMealPlanId || activePlan?._id || null,
                mealPlanMealId: plannedMeal?.title || contextMealPlanMealId || null,
                dayNumber: activeDay,
                userNotes
            });

            const newLogId = initialLogRes?.mealLog?._id || initialLogRes?.data?.mealLog?._id || initialLogRes?._id;
            if (newLogId) {
                setMealLogId(newLogId);
                // Upload the photo
                await uploadMealPhoto(newLogId, file);
                // Trigger AI analysis automatically after upload
                triggerAnalysis(newLogId);
            }
        } catch (err) {
            console.error("Failed to upload meal photo:", err);
            setError(err.response?.data?.message || "Failed to process photo upload.");
        } finally {
            setUploading(false);
        }
    };

    // AI Analysis Sequence with staged feedback & robust failure handling
    const triggerAnalysis = async (idToAnalyze, isRetry = false) => {
        const logId = idToAnalyze || mealLogId;
        if (!logId) return;

        setError("");
        setSuccessMessage("");
        setInfoMessage("");
        setAnalyzing(true);
        setAnalysisStep(1); // Step 1: Image received

        try {
            setAnalysisStep(2); // Step 2: Processing visual features

            const res = await analyzeMeal(logId, {
                mealType: effectiveMealType,
                plannedFoods: plannedMeal?.foodItems || [],
                retry: isRetry === true
            });

            if (res?.planComparison) {
                setPlanComparison(res.planComparison);
            }

            const rawList = (res?.mealLog?.confirmedFoods && res.mealLog.confirmedFoods.length > 0)
                ? res.mealLog.confirmedFoods
                : (res?.mealLog?.detectedFoods && res.mealLog.detectedFoods.length > 0)
                    ? res.mealLog.detectedFoods
                    : [];

            const recognized = rawList.map((f) => ({
                name: f.name,
                portion: f.portion || f.estimatedPortion || "1",
                unit: f.unit || "serving",
                estimatedGrams: f.estimatedGrams || 100,
                confidence: f.confidence !== undefined ? f.confidence : 0.85,
                box2d: f.box2d || null,
                isManual: f.isManual === true || f.source === "manual" || f.source === "quick_add",
                source: f.source || "ai_detected",
                estimatedCalories: f.estimatedCalories,
                estimatedProteinGrams: f.estimatedProteinGrams,
                estimatedCarbsGrams: f.estimatedCarbsGrams,
                estimatedFatsGrams: f.estimatedFatsGrams
            }));

            const outcome = res?.recognitionOutcome || (res?.success === false ? "failed" : "success");
            setRecognitionOutcome(outcome);

            if (outcome === "recognition_unavailable" || outcome === "failed" || res?.success === false) {
                setConfirmedFoods([]);
                setAnalysisStep(0);
                setError(res?.message || "Food recognition is temporarily unavailable. You can add your food items manually or try again later.");
            } else if (outcome === "no_food_detected" || recognized.length === 0) {
                setConfirmedFoods([]);
                setAnalysisStep(0);
                const emptyMsg = res?.isFallback
                    ? (res?.message || "Food recognition is temporarily unavailable. You can add your food items manually or try again later.")
                    : "No food items could be reliably recognized in this photo. You can add items manually using the suggestions below or retry AI recognition.";
                setError(emptyMsg);
            } else if (outcome === "uncertain" || res?.uncertain || recognized.every((f) => (f.confidence !== null && f.confidence < 0.40))) {
                setConfirmedFoods(recognized);
                setAnalysisStep(3); // Step 3: Estimating portions & macros complete
                const noticeMsg = res?.isFallback
                    ? `AI recognition completed via local detector (${res.fallbackReason || "Gemini unavailable"}). Detections may be partial; please review and add any missing foods.`
                    : "Low confidence detections: some ingredients on your plate may be missing. Please review and add items below.";
                setInfoMessage(noticeMsg);
                setSuccessMessage("");
            } else {
                setConfirmedFoods(recognized);
                setAnalysisStep(3);
                setSuccessMessage("AI food recognition complete! Review and adjust portions below.");
            }
        } catch (err) {
            console.error("Failed to analyze meal:", err);
            setAnalysisStep(0);
            setError(err.response?.data?.message || err.message || "AI recognition analysis failed. You can add food items manually or retry.");
        } finally {
            setAnalyzing(false);
        }
    };

    // Drag and Drop Handlers
    const handleDrag = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            setDragActive(true);
        } else if (e.type === "dragleave") {
            setDragActive(false);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFile(e.dataTransfer.files[0]);
        }
    };

    // Food editing handlers
    const openAddModal = () => {
        setEditingFoodIndex(null);
        setFoodForm({
            name: "",
            portion: "1",
            unit: "serving",
            estimatedGrams: 100
        });
        setEditModalOpen(true);
    };

    const openEditModal = (idx) => {
        setEditingFoodIndex(idx);
        const item = confirmedFoods[idx];
        setFoodForm({
            name: item.name || "",
            portion: item.portion || "1",
            unit: item.unit || "serving",
            estimatedGrams: item.estimatedGrams || 100
        });
        setEditModalOpen(true);
    };

    const saveFoodForm = (e) => {
        e.preventDefault();
        const trimmedName = foodForm.name.trim();
        if (!trimmedName) return;

        // Prevent duplicate food item names on the plate
        const isDuplicate = confirmedFoods.some(
            (f, idx) => idx !== editingFoodIndex && f.name.toLowerCase() === trimmedName.toLowerCase()
        );
        if (isDuplicate) {
            setError(`"${trimmedName}" is already on your plate. You can adjust its portion directly instead of adding a duplicate.`);
            return;
        }

        const newGrams = Math.max(1, Number(foodForm.estimatedGrams) || 100);
        const updatedItem = {
            ...foodForm,
            name: trimmedName,
            estimatedGrams: newGrams
        };

        if (editingFoodIndex !== null) {
            // Edit existing
            setConfirmedFoods((prev) => {
                const next = [...prev];
                const existing = next[editingFoodIndex];
                const oldGrams = Number(existing?.estimatedGrams) || 100;
                const ratio = oldGrams > 0 ? newGrams / oldGrams : 1;
                const updatedCalories = existing?.estimatedCalories
                    ? Math.round(existing.estimatedCalories * ratio)
                    : Math.round(newGrams * 1.2);

                const updatedProtein = existing?.estimatedProteinGrams !== undefined
                    ? +(existing.estimatedProteinGrams * ratio).toFixed(1)
                    : +(newGrams * 0.08).toFixed(1);
                const updatedCarbs = existing?.estimatedCarbsGrams !== undefined
                    ? +(existing.estimatedCarbsGrams * ratio).toFixed(1)
                    : +(newGrams * 0.15).toFixed(1);
                const updatedFats = existing?.estimatedFatsGrams !== undefined
                    ? +(existing.estimatedFatsGrams * ratio).toFixed(1)
                    : +(newGrams * 0.04).toFixed(1);

                next[editingFoodIndex] = {
                    ...existing,
                    ...updatedItem,
                    estimatedCalories: updatedCalories,
                    estimatedProteinGrams: updatedProtein,
                    estimatedCarbsGrams: updatedCarbs,
                    estimatedFatsGrams: updatedFats,
                    confidence: existing?.confidence !== undefined ? existing.confidence : 0.88,
                    box2d: existing?.box2d || null
                };
                return next;
            });
        } else {
            // Add new manually (without visual box, with manual source tagging)
            const macroEstimates = estimateFoodNutrition(trimmedName, newGrams);
            setConfirmedFoods((prev) => [...prev, {
                ...updatedItem,
                ...macroEstimates,
                confidence: null,
                isManual: true,
                source: "manual",
                box2d: null
            }]);
        }

        setError("");
        setEditModalOpen(false);
    };

    const handleQuickAdd = (preset) => {
        const isDuplicate = confirmedFoods.some(
            (f) => f.name.toLowerCase() === preset.name.toLowerCase()
        );
        if (isDuplicate) {
            setError(`"${preset.name}" is already on your plate. You can adjust its portion directly.`);
            return;
        }

        const macroEstimates = estimateFoodNutrition(preset.name, preset.estimatedGrams);
        setConfirmedFoods((prev) => [
            ...prev,
            {
                ...preset,
                ...macroEstimates,
                confidence: null,
                isManual: true,
                source: "quick_add",
                box2d: null
            }
        ]);
        setError("");
        setSuccessMessage(`Added ${preset.name} to your plate.`);
    };

    const handleConfirmPlannedFood = async (plannedItem) => {
        const itemNorm = (plannedItem.name || "").toLowerCase().trim();
        const isDuplicate = confirmedFoods.some(
            (f) => (f.name || "").toLowerCase().trim() === itemNorm
        );
        if (isDuplicate) {
            setError(`"${plannedItem.name}" is already confirmed on your plate.`);
            return;
        }

        const grams = Number(plannedItem.estimatedGrams) || 100;
        const macroEstimates = estimateFoodNutrition(plannedItem.name, grams);
        const newConfirmedItem = {
            name: plannedItem.name,
            portion: plannedItem.estimatedPortion || "1",
            unit: plannedItem.unit || "serving",
            estimatedGrams: grams,
            ...macroEstimates,
            confidence: 1.0,
            isManual: true,
            source: "user_confirmed",
            box2d: null
        };

        const updatedList = [...confirmedFoods, newConfirmedItem];
        setConfirmedFoods(updatedList);
        setError("");
        setSuccessMessage(`Confirmed "${plannedItem.name}" on your plate.`);

        if (mealLogId) {
            try {
                const res = await confirmFoodItem(mealLogId, {
                    name: plannedItem.name,
                    portion: plannedItem.estimatedPortion || "1",
                    unit: plannedItem.unit || "serving",
                    estimatedGrams: grams
                });
                if (res?.planComparison) {
                    setPlanComparison(res.planComparison);
                }
            } catch (err) {
                await updateMealLog(mealLogId, { confirmedFoods: updatedList }).catch(() => {});
            }
        }
    };

    const removeFoodItem = (idx) => {
        setConfirmedFoods((prev) => prev.filter((_, i) => i !== idx));
        setHighlightedFoodIndex(null);
    };

    // Confirmation Handler
    const handleConfirmMeal = async () => {
        if (saving || analyzing || uploading) return;

        if (!mealLogId) {
            setError("Please upload and analyze a meal photo first.");
            return;
        }

        if (confirmedFoods.length === 0) {
            setError("Please add at least one detected or confirmed food item.");
            return;
        }

        setError("");
        try {
            setSaving(true);
            const res = await updateMealLog(mealLogId, {
                confirmedFoods,
                consumptionAmount,
                customConsumptionPercentage: consumptionAmount === "custom" ? customConsumptionPercentage : undefined,
                userNotes,
                recognitionStatus: "confirmed"
            });

            if (res && (res.mealLog || res.success !== false)) {
                // Navigate to Screen 3 with saved context
                navigate("/meal-checklist", {
                    state: {
                        mealLogId,
                        mealType: effectiveMealType,
                        dayNumber: activeDay,
                        confirmed: true
                    }
                });
            } else {
                throw new Error("Unable to save confirmed meal. Please try again.");
            }
        } catch (err) {
            console.error("Failed to confirm meal log:", err);
            setError(err.response?.data?.message || err.message || "Failed to confirm meal. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const handleResetPhoto = () => {
        setSelectedFile(null);
        setPreviewUrl(null);
        setConfirmedFoods([]);
        setAnalysisStep(0);
        setError("");
        setSuccessMessage("");
        setUserAcknowledgedPartial(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const capitalizedMealType = effectiveMealType.charAt(0).toUpperCase() + effectiveMealType.slice(1);

    // Consumption multiplier and aggregated plate nutrition totals
    const consumptionMultiplier =
        consumptionAmount === "full" ? 1.0 :
        consumptionAmount === "most" ? 0.75 :
        consumptionAmount === "half" ? 0.50 :
        consumptionAmount === "small" ? 0.25 :
        (Math.max(1, Math.min(200, Number(customConsumptionPercentage) || 100)) / 100);

    const plateRawCalories = confirmedFoods.reduce(
        (sum, f) => sum + (Number(f.estimatedCalories) || Math.round((Number(f.estimatedGrams) || 100) * 1.2)),
        0
    );
    const plateRawProtein = confirmedFoods.reduce(
        (sum, f) => sum + (f.estimatedProteinGrams !== undefined && !isNaN(Number(f.estimatedProteinGrams))
            ? Number(f.estimatedProteinGrams)
            : Math.round((Number(f.estimatedGrams) || 100) * 0.08)),
        0
    );
    const plateRawCarbs = confirmedFoods.reduce(
        (sum, f) => sum + (f.estimatedCarbsGrams !== undefined && !isNaN(Number(f.estimatedCarbsGrams))
            ? Number(f.estimatedCarbsGrams)
            : Math.round((Number(f.estimatedGrams) || 100) * 0.15)),
        0
    );
    const plateRawFats = confirmedFoods.reduce(
        (sum, f) => sum + (f.estimatedFatsGrams !== undefined && !isNaN(Number(f.estimatedFatsGrams))
            ? Number(f.estimatedFatsGrams)
            : Math.round((Number(f.estimatedGrams) || 100) * 0.04)),
        0
    );

    const consumedCalories = Math.round(plateRawCalories * consumptionMultiplier);
    const consumedProtein = +(plateRawProtein * consumptionMultiplier).toFixed(1);
    const consumedCarbs = +(plateRawCarbs * consumptionMultiplier).toFixed(1);
    const consumedFats = +(plateRawFats * consumptionMultiplier).toFixed(1);

    // Plan-aware partial plate detection analysis
    const aiDetectedItems = confirmedFoods.filter((f) => !f.isManual && f.source !== "user_confirmed");
    const hasLowConfidence = aiDetectedItems.some((f) => f.confidence !== null && f.confidence < 0.50);

    // Resolve planned food items not detected on plate
    const plannedFoodList = plannedMeal?.foodItems || [];
    const unmatchedPlannedItems = planComparison?.unmatchedPlanned && planComparison.unmatchedPlanned.length > 0
        ? planComparison.unmatchedPlanned.filter((p) => !p.isUserConfirmed && !confirmedFoods.some((c) => (c.name || "").toLowerCase().trim() === (p.name || "").toLowerCase().trim()))
        : plannedFoodList.filter((planned) => !confirmedFoods.some((c) => {
            const cName = (c.name || "").toLowerCase().trim();
            const pName = (planned.name || "").toLowerCase().trim();
            return cName === pName || cName.includes(pName) || pName.includes(cName);
        }));

    const hasMissingPlannedFoods = unmatchedPlannedItems.length > 0;
    const isPartialPlate = Boolean(
        !userAcknowledgedPartial &&
        confirmedFoods.length > 0 &&
        (hasMissingPlannedFoods || hasLowConfidence)
    );

    return (
        <div className="meal-analysis-page">
            {/* Screen 2 Header */}
            <PageHeader
                title={`${capitalizedMealType} Check-in 🍽️`}
                subtitle="Let's see what's on your plate."
                badge={<Badge variant="purple" dot>Day {activeDay} • {capitalizedMealType} • {effectiveMealTime}</Badge>}
                action={
                    <Button
                        variant="subtle"
                        onClick={() => navigate("/dashboard")}
                    >
                        ← Back to Schedule
                    </Button>
                }
            />

            {/* Multi-Day Navigation Selector */}
            {availableDays.length > 1 && (
                <div
                    className="meal-analysis-day-selector"
                    style={{
                        display: "flex",
                        gap: "8px",
                        overflowX: "auto",
                        margin: "4px 0 16px",
                        paddingBottom: "4px"
                    }}
                >
                    {availableDays.map((dNum) => (
                        <button
                            key={dNum}
                            type="button"
                            className={`dashboard-day-btn ${activeDay === dNum ? "active" : ""}`}
                            style={{
                                padding: "6px 14px",
                                borderRadius: "20px",
                                border: activeDay === dNum ? "2px solid var(--color-primary, #10b981)" : "1px solid var(--color-border, #e2e8f0)",
                                background: activeDay === dNum ? "var(--color-primary-surface, #ecfdf5)" : "var(--color-surface, #ffffff)",
                                color: activeDay === dNum ? "var(--color-primary-dark, #065f46)" : "var(--color-text-secondary, #64748b)",
                                fontWeight: activeDay === dNum ? 700 : 500,
                                fontSize: "0.82rem",
                                cursor: "pointer",
                                whiteSpace: "nowrap"
                            }}
                            onClick={() => handleDayChange(dNum)}
                        >
                            Day {dNum}
                        </button>
                    ))}
                </div>
            )}

            {/* Context & Planned Reference Banner */}
            {plannedMeal && (
                <div className="meal-context-banner">
                    <div className="meal-context-info">
                        <span className="meal-context-icon">📋</span>
                        <div>
                            <div className="meal-context-title">
                                Today's Planned {capitalizedMealType} (Day {activeDay}): {plannedMeal.title}
                            </div>
                            <div className="meal-context-sub">
                                {plannedMeal.foodItems?.map((f) => `${f.name} (${f.estimatedPortion})`).join(" + ")}
                            </div>
                        </div>
                    </div>
                    <Badge variant="info">Target: {plannedMeal.estimatedCalories} kcal</Badge>
                </div>
            )}

            {/* Feedback Alerts */}
            {error && (
                <div className="alert-box-dismissible" style={{
                    background: "var(--color-danger-surface)",
                    color: "var(--color-danger-dark)",
                    border: "1px solid var(--color-danger-border)"
                }}>
                    <span>⚠️ {error}</span>
                    <button className="alert-dismiss-btn" onClick={() => setError("")} title="Dismiss">✕</button>
                </div>
            )}

            {infoMessage && (
                <div className="alert-box-dismissible" style={{
                    background: "#fffbeb",
                    color: "#92400e",
                    border: "1px solid #fde68a"
                }}>
                    <span>ℹ️ {infoMessage}</span>
                    <button className="alert-dismiss-btn" onClick={() => setInfoMessage("")} title="Dismiss">✕</button>
                </div>
            )}

            {successMessage && (
                <div className="alert-box-dismissible" style={{
                    background: "var(--color-primary-surface)",
                    color: "var(--color-primary-dark)",
                    border: "1px solid var(--color-primary-border)"
                }}>
                    <span>✓ {successMessage}</span>
                    <button className="alert-dismiss-btn" onClick={() => setSuccessMessage("")} title="Dismiss">✕</button>
                </div>
            )}

            <div className="meal-capture-grid">
                {/* Left Column: Photo Upload & Preview Card */}
                <Card
                    title={`Upload Your ${capitalizedMealType}`}
                    subtitle="Take a photo of your plate or upload an image file"
                    icon="📸"
                    variant="elevated"
                    className="meal-photo-card"
                >
                    {/* Hidden Native File Input */}
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={(e) => e.target.files && handleFile(e.target.files[0])}
                        accept="image/jpeg,image/png,image/webp,image/jpg"
                        style={{ display: "none" }}
                    />

                    {/* Drag & Drop Zone (if no preview) */}
                    {!previewUrl ? (
                        <div
                            className={`upload-dropzone ${dragActive ? "drag-active" : ""}`}
                            onDragEnter={handleDrag}
                            onDragLeave={handleDrag}
                            onDragOver={handleDrag}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <div className="upload-dropzone-icon">📷 🥗</div>
                            <div className="upload-dropzone-title">
                                Click to Take Photo or Drag & Drop
                            </div>
                            <div className="upload-dropzone-sub">
                                Supports JPG, PNG, WebP (Max 5 MB)
                            </div>
                            <div className="upload-actions-row">
                                <Button
                                    variant="primary"
                                    size="sm"
                                    icon="📁"
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        fileInputRef.current?.click();
                                    }}
                                >
                                    Upload from Device
                                </Button>
                            </div>
                        </div>
                    ) : (
                        /* Image Preview Container */
                        <div>
                            <div className="photo-preview-container">
                                <div className="photo-image-wrapper">
                                    <img
                                        src={previewUrl}
                                        alt="Meal upload preview"
                                        className="photo-preview-img"
                                    />

                                    {/* Scanning Animation Overlay */}
                                    {analyzing && (
                                        <div className="ai-scan-overlay">
                                            <div className="scan-laser-line" />
                                            <div className="scan-status-badge">
                                                <span className="scan-status-pulse" />
                                                AI Vision Scanning Plate...
                                            </div>
                                        </div>
                                    )}

                                    {/* Computer-Vision Bounding Box Detection Overlay */}
                                    {!analyzing && confirmedFoods.length > 0 && (
                                        <div className="detection-overlay-layer">
                                            {confirmedFoods.map((food, idx) => {
                                                if (!food.box2d) return null;
                                                const { ymin, xmin, ymax, xmax } = food.box2d;
                                                const left = `${(xmin / 10).toFixed(1)}%`;
                                                const top = `${(ymin / 10).toFixed(1)}%`;
                                                const width = `${Math.max(4, (xmax - xmin) / 10).toFixed(1)}%`;
                                                const height = `${Math.max(4, (ymax - ymin) / 10).toFixed(1)}%`;
                                                const isHighlighted = highlightedFoodIndex === idx;
                                                const isNearTop = ymin < 40;
                                                const isFullPlate = ymin < 50 && ymax > 900;
                                                const tagClass = isFullPlate || isNearTop ? "tag-inside-top" : "";

                                                return (
                                                    <div
                                                        key={idx}
                                                        className={`vision-bounding-box ${isHighlighted ? "highlighted" : ""} ${tagClass}`}
                                                        style={{ left, top, width, height }}
                                                        onMouseEnter={() => setHighlightedFoodIndex(idx)}
                                                        onMouseLeave={() => setHighlightedFoodIndex(null)}
                                                        onClick={() => setHighlightedFoodIndex(idx)}
                                                    >
                                                        <div className="vision-box-tag" style={{ marginLeft: `${(idx % 3) * 14}px` }}>
                                                            <span>{food.name}</span>
                                                            <span className="vision-box-tag-conf">
                                                                · {Math.round((food.confidence || 0.88) * 100)}%
                                                            </span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="photo-preview-controls">
                                <div style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>
                                    {selectedFile?.name} ({Math.round((selectedFile?.size || 0) / 1024)} KB)
                                </div>
                                <div style={{ display: "flex", gap: "8px" }}>
                                    <Button
                                        variant="subtle"
                                        size="sm"
                                        icon="📁"
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        Change Photo
                                    </Button>
                                    <Button
                                        variant="danger"
                                        size="sm"
                                        icon="🗑️"
                                        onClick={handleResetPhoto}
                                    >
                                        Remove Photo
                                    </Button>
                                </div>
                            </div>

                            <div className="photo-tips-box">
                                <span className="photo-tips-icon">💡</span>
                                <div className="photo-tips-content">
                                    <strong>NutriLens Photo Tip:</strong>
                                    <span>For best accuracy, capture the entire plate from a slight 45° angle in clear lighting. You can adjust portions or add missing ingredients on the right.</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Uploading indicator */}
                    {uploading && (
                        <div style={{
                            padding: "10px 14px",
                            background: "var(--color-primary-surface)",
                            color: "var(--color-primary-dark)",
                            borderRadius: "var(--radius-md)",
                            fontSize: "0.85rem",
                            fontWeight: 600,
                            marginBottom: "12px"
                        }}>
                            ⏳ Uploading meal photo to secure storage…
                        </div>
                    )}

                    {/* Staged Recognition Progress */}
                    {analyzing && (
                        <div className="analysis-steps-card">
                            <div style={{ fontWeight: 700, fontSize: "0.95rem", marginBottom: "8px", color: "var(--color-primary-darker)" }}>
                                🤖 NutriLens AI is analyzing your meal…
                            </div>
                            <div className={`analysis-step-item ${analysisStep >= 1 ? "done" : "active"}`}>
                                <span>{analysisStep >= 1 ? "✓" : "◌"}</span> Image received & formatted
                            </div>
                            <div className={`analysis-step-item ${analysisStep >= 2 ? "done" : analysisStep === 1 ? "active" : ""}`}>
                                <span>{analysisStep >= 2 ? "✓" : "◌"}</span> Multi-region food segmentation processed
                            </div>
                            <div className={`analysis-step-item ${analysisStep >= 3 ? "done" : analysisStep === 2 ? "active" : ""}`}>
                                <span>{analysisStep >= 3 ? "✓" : "◌"}</span> Estimating nutritional portions & macros
                            </div>
                        </div>
                    )}
                </Card>

                {/* Right Column: AI Detected Foods & Portion Editing */}
                <Card
                    title="AI Detected Foods"
                    subtitle="Review and edit recognized ingredients, portions, and amounts"
                    icon="🥗"
                    variant="elevated"
                    className="meal-detection-card"
                    action={
                        <Button
                            variant="subtle"
                            size="sm"
                            icon="+ "
                            onClick={openAddModal}
                            aria-label="Add a food item to your plate"
                        >
                            Add Food Item
                        </Button>
                    }
                >
                    {/* Disclaimer Banner */}
                    <div className="meal-ai-disclaimer">
                        ℹ️ <strong>Note:</strong> AI recognition and bounding box estimates are visual approximations intended for personal nutrition tracking and not medical diagnosis.
                    </div>

                    {/* Planned Foods Not Detected in Photo (Plan-Aware Comparison) */}
                    {unmatchedPlannedItems.length > 0 && !userAcknowledgedPartial && (
                        <div className="partial-plate-warning-banner" role="region" aria-label="Planned Foods Not Detected">
                            <div className="partial-plate-banner-header">
                                <span className="partial-plate-warning-icon">📋</span>
                                <div className="partial-plate-header-text">
                                    <div className="partial-plate-title-row">
                                        <span className="partial-plate-title">
                                            Planned Foods Not Detected ({unmatchedPlannedItems.length})
                                        </span>
                                        <button
                                            type="button"
                                            className="partial-plate-dismiss-btn"
                                            onClick={() => setUserAcknowledgedPartial(true)}
                                            title="Confirm if you only ate the detected items"
                                        >
                                            ✓ Plate Complete As Is
                                        </button>
                                    </div>
                                    <div className="partial-plate-desc">
                                        {unmatchedPlannedItems.length === 1 ? (
                                            <><strong>{unmatchedPlannedItems[0].name}</strong> ({unmatchedPlannedItems[0].estimatedPortion || "1 serving"}) is in your Day {activeDay} {capitalizedMealType} plan, but was not detected in this photo. Confirm if you consumed it:</>
                                        ) : (
                                            <>{unmatchedPlannedItems.length} items in your Day {activeDay} {capitalizedMealType} plan were not detected in this photo. Confirm any items you consumed:</>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="partial-plate-quick-add-wrap">
                                <span className="partial-plate-quick-label">
                                    💡 Confirm planned items consumed:
                                </span>
                                <div className="partial-plate-chips-row">
                                    {unmatchedPlannedItems.map((item) => (
                                        <button
                                            key={item.name}
                                            type="button"
                                            className="partial-plate-chip"
                                            onClick={() => handleConfirmPlannedFood(item)}
                                            title={`Confirm you consumed ${item.name} (${item.estimatedPortion || "1 serving"})`}
                                        >
                                            <span>✓</span> + {item.name} ({item.estimatedPortion || "1 serving"})
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Low Confidence Verification Banner (when no planned items missing) */}
                    {hasLowConfidence && unmatchedPlannedItems.length === 0 && !userAcknowledgedPartial && confirmedFoods.length > 0 && (
                        <div className="partial-plate-warning-banner" role="alert">
                            <div className="partial-plate-banner-header">
                                <span className="partial-plate-warning-icon">⚠️</span>
                                <div className="partial-plate-header-text">
                                    <div className="partial-plate-title-row">
                                        <span className="partial-plate-title">
                                            Low Confidence Plate Detections
                                        </span>
                                        <button
                                            type="button"
                                            className="partial-plate-dismiss-btn"
                                            onClick={() => setUserAcknowledgedPartial(true)}
                                        >
                                            ✓ Dismiss
                                        </button>
                                    </div>
                                    <div className="partial-plate-desc">
                                        Some items on your plate were detected with lower confidence. Please verify the portions and ingredients below.
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Plate Nutrition Summary Bar */}
                    {confirmedFoods.length > 0 && (
                        <div className="plate-nutrition-summary-bar">
                            <div className="plate-summary-header">
                                <div className="plate-summary-title">
                                    <span className="summary-title-text">
                                        📊 Plate Nutrition {isPartialPlate ? "(Partial — Review & Add Items)" : "Total"}
                                    </span>
                                    {isPartialPlate ? (
                                        <span className="plate-summary-partial-badge">
                                            ⚠️ Incomplete Plate
                                        </span>
                                    ) : (
                                        <span className="plate-summary-complete-badge">
                                            ✓ Complete Plate
                                        </span>
                                    )}
                                    <span className="plate-summary-intake-badge">
                                        Intake: {Math.round(consumptionMultiplier * 100)}%
                                    </span>
                                </div>
                                {plannedMeal && (
                                    <span className="plate-summary-target">
                                        Target: <strong>{plannedMeal.estimatedCalories} kcal</strong>
                                    </span>
                                )}
                            </div>
                            <div className="plate-macro-metrics-grid">
                                <div className="plate-macro-metric calories">
                                    <div className="macro-metric-top">
                                        <span className="macro-metric-val">{consumedCalories}</span>
                                        <span className="macro-metric-unit">kcal</span>
                                    </div>
                                    <span className="macro-metric-label">Calories</span>
                                    {consumptionMultiplier !== 1 && (
                                        <span className="macro-metric-sub">of {plateRawCalories} total</span>
                                    )}
                                </div>
                                <div className="plate-macro-metric protein">
                                    <div className="macro-metric-top">
                                        <span className="macro-metric-val">{consumedProtein}g</span>
                                    </div>
                                    <span className="macro-metric-label">Protein</span>
                                    {consumptionMultiplier !== 1 && (
                                        <span className="macro-metric-sub">of {plateRawProtein.toFixed(1)}g</span>
                                    )}
                                </div>
                                <div className="plate-macro-metric carbs">
                                    <div className="macro-metric-top">
                                        <span className="macro-metric-val">{consumedCarbs}g</span>
                                    </div>
                                    <span className="macro-metric-label">Carbs</span>
                                    {consumptionMultiplier !== 1 && (
                                        <span className="macro-metric-sub">of {plateRawCarbs.toFixed(1)}g</span>
                                    )}
                                </div>
                                <div className="plate-macro-metric fats">
                                    <div className="macro-metric-top">
                                        <span className="macro-metric-val">{consumedFats}g</span>
                                    </div>
                                    <span className="macro-metric-label">Fat</span>
                                    {consumptionMultiplier !== 1 && (
                                        <span className="macro-metric-sub">of {plateRawFats.toFixed(1)}g</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Quick Add Suggestions if model missed ingredients */}
                    <div className="quick-add-suggestions-bar">
                        <div className="quick-add-header">
                            <span className="quick-add-icon">💡</span>
                            <span className="quick-add-text">
                                Missing an ingredient? Quick-add to plate:
                            </span>
                        </div>
                        <div className="quick-add-chips">
                            {MEAL_QUICK_SUGGESTIONS
                                .filter((preset) => !confirmedFoods.some((f) => f.name.toLowerCase() === preset.name.toLowerCase()))
                                .slice(0, 5)
                                .map((preset) => (
                                    <button
                                        key={preset.name}
                                        type="button"
                                        className="quick-add-chip"
                                        onClick={() => handleQuickAdd(preset)}
                                        title={`Add ${preset.name} (${preset.estimatedGrams}g)`}
                                    >
                                        + {preset.name}
                                    </button>
                                ))}
                        </div>
                    </div>

                    {/* Foods List */}
                    {confirmedFoods.length > 0 ? (
                        <div className="detected-foods-container">
                            {confirmedFoods.map((food, idx) => {
                                const isMatchedToPlan = Boolean(
                                    plannedMeal?.foodItems?.some((p) => {
                                        const pLower = (p.name || "").toLowerCase().trim();
                                        const fLower = (food.name || "").toLowerCase().trim();
                                        return pLower === fLower || pLower.includes(fLower) || fLower.includes(pLower);
                                    })
                                );
                                const confMeta = getConfidenceMeta(food.confidence, food.isManual, food.source, isMatchedToPlan);
                                const isHighlighted = highlightedFoodIndex === idx;

                                return (
                                    <div
                                        key={idx}
                                        className={`detected-food-card ${isHighlighted ? "highlighted" : ""} ${confMeta.isReviewNeeded ? "review-needed" : ""}`}
                                        onMouseEnter={() => setHighlightedFoodIndex(idx)}
                                        onMouseLeave={() => setHighlightedFoodIndex(null)}
                                        onClick={() => setHighlightedFoodIndex(idx)}
                                    >
                                        {/* Card Top Row: Title, Confidence Badge & Actions */}
                                        <div className="food-card-top-row">
                                            <div className="food-card-title-wrap">
                                                <span className="food-card-icon" aria-hidden="true">🍲</span>
                                                <div className="food-card-heading">
                                                    <div className="food-card-name-line">
                                                        <span className="food-card-name">{food.name}</span>
                                                        <span className={`food-confidence-badge ${confMeta.className}`} title={confMeta.tooltip}>
                                                            <span className="confidence-icon">{confMeta.icon}</span>
                                                            {confMeta.label}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="food-card-actions" onClick={(e) => e.stopPropagation()}>
                                                <Button
                                                    variant="subtle"
                                                    size="sm"
                                                    icon="✏️"
                                                    onClick={() => openEditModal(idx)}
                                                    aria-label={`Edit portion for ${food.name}`}
                                                >
                                                    Edit
                                                </Button>
                                                <button
                                                    type="button"
                                                    className="remove-food-btn"
                                                    onClick={() => removeFoodItem(idx)}
                                                    aria-label={`Remove ${food.name} from plate`}
                                                    title={`Remove ${food.name}`}
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        </div>

                                        {/* Card Portion Row: Dedicated readable line */}
                                        <div className="food-card-portion-row">
                                            <span className="portion-row-label">Portion estimate:</span>
                                            <span className="portion-row-value">
                                                <strong>{food.portion} {food.unit || "serving"}</strong>
                                                <span className="portion-row-grams"> (~{food.estimatedGrams}g)</span>
                                            </span>
                                        </div>

                                        {/* Card Nutrients Row: Responsive 4-macro grid */}
                                        <div className="food-card-nutrients-grid">
                                            <div className="food-macro-cell cal">
                                                <span className="macro-cell-val">
                                                    {food.estimatedCalories || Math.round(food.estimatedGrams * 1.2)}
                                                </span>
                                                <span className="macro-cell-lbl">kcal</span>
                                            </div>
                                            <div className="food-macro-cell protein">
                                                <span className="macro-cell-val">
                                                    {food.estimatedProteinGrams !== undefined ? food.estimatedProteinGrams : +(food.estimatedGrams * 0.08).toFixed(1)}g
                                                </span>
                                                <span className="macro-cell-lbl">Protein</span>
                                            </div>
                                            <div className="food-macro-cell carbs">
                                                <span className="macro-cell-val">
                                                    {food.estimatedCarbsGrams !== undefined ? food.estimatedCarbsGrams : +(food.estimatedGrams * 0.15).toFixed(1)}g
                                                </span>
                                                <span className="macro-cell-lbl">Carbs</span>
                                            </div>
                                            <div className="food-macro-cell fats">
                                                <span className="macro-cell-val">
                                                    {food.estimatedFatsGrams !== undefined ? food.estimatedFatsGrams : +(food.estimatedFatsGrams * 0.04).toFixed(1)}g
                                                </span>
                                                <span className="macro-cell-lbl">Fat</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div style={{
                            textAlign: "center",
                            padding: "var(--space-8) var(--space-4)",
                            color: "var(--color-text-secondary)"
                        }}>
                            <div style={{ fontSize: "2rem", marginBottom: "8px" }}>
                                {recognitionOutcome === "recognition_unavailable" || recognitionOutcome === "failed" ? "⚠️" : "🍽️"}
                            </div>
                            <div style={{ fontWeight: 700, color: "var(--color-text-main)", fontSize: "1rem" }}>
                                {recognitionOutcome === "recognition_unavailable" || recognitionOutcome === "failed"
                                    ? "Recognition Temporarily Unavailable"
                                    : "No foods detected on plate"}
                            </div>
                            <div style={{ fontSize: "0.85rem", marginTop: "4px", marginBottom: "16px", maxWidth: "420px", margin: "4px auto 16px" }}>
                                {recognitionOutcome === "recognition_unavailable" || recognitionOutcome === "failed"
                                    ? "Food recognition is temporarily unavailable. You can add your food items manually or try again later."
                                    : previewUrl
                                        ? "No food items were recognized in this image. Add your meal items manually or retry AI recognition."
                                        : "Upload a meal photo to auto-detect items or click 'Add Food Item'."}
                            </div>
                            <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
                                <Button
                                    variant="primary"
                                    size="sm"
                                    icon="+ "
                                    onClick={openAddModal}
                                >
                                    Add Food Item
                                </Button>
                                {previewUrl && (
                                    <Button
                                        variant="subtle"
                                        size="sm"
                                        icon="🔄"
                                        onClick={() => triggerAnalysis(mealLogId, true)}
                                        loading={analyzing}
                                        disabled={analyzing}
                                    >
                                        Retry AI Recognition
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Consumption Amount Selector */}
                    <div className="consumption-section">
                        <label className="consumption-section-label" id="consumption-label">
                            How much did you consume?
                        </label>
                        <p className="consumption-section-sub">
                            Uploading a meal photo does not assume you ate 100%. Adjust if food was left over.
                        </p>

                        <div
                            role="radiogroup"
                            aria-labelledby="consumption-label"
                            className="consumption-options-grid"
                        >
                            {CONSUMPTION_OPTIONS.map((opt) => {
                                const isSelected = consumptionAmount === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        role="radio"
                                        aria-checked={isSelected}
                                        className={`consumption-option-btn ${isSelected ? "active" : ""}`}
                                        onClick={() => setConsumptionAmount(opt.value)}
                                    >
                                        <div className="consumption-btn-top">
                                            <span className="consumption-btn-icon" aria-hidden="true">{opt.icon}</span>
                                            {isSelected && <span className="consumption-selected-indicator" aria-hidden="true">✓</span>}
                                        </div>
                                        <span className="consumption-btn-label">{opt.label}</span>
                                        <span className="consumption-btn-sub">{opt.sub}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {consumptionAmount === "custom" && (
                            <div className="custom-consumption-input-row">
                                <div className="custom-input-header">
                                    <span className="custom-input-label">Custom Intake:</span>
                                    <span className="custom-input-sub">Scales calories & macros proportionally (1–200%)</span>
                                </div>
                                <div className="custom-input-control-group">
                                    <input
                                        type="number"
                                        min="1"
                                        max="200"
                                        value={customConsumptionPercentage}
                                        onChange={(e) => {
                                            const val = Number(e.target.value);
                                            setCustomConsumptionPercentage(Math.max(1, Math.min(200, isNaN(val) ? 100 : val)));
                                        }}
                                        className="custom-consumption-input"
                                        aria-label="Custom percentage consumed"
                                    />
                                    <span className="custom-percentage-symbol">%</span>
                                </div>
                                <div className="custom-presets-row" role="group" aria-label="Quick preset percentages">
                                    {[25, 50, 75, 100, 125, 150].map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            className={`custom-preset-chip ${customConsumptionPercentage === preset ? "active" : ""}`}
                                            onClick={() => setCustomConsumptionPercentage(preset)}
                                            aria-label={`Set consumption to ${preset}%`}
                                        >
                                            {preset}%
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* User Notes */}
                    <div className="meal-notes-section">
                        <label htmlFor="meal-user-notes" className="meal-notes-label">
                            Optional Notes
                        </label>
                        <input
                            id="meal-user-notes"
                            type="text"
                            placeholder="e.g., Cooked with 1 tsp olive oil, no extra dressing..."
                            value={userNotes}
                            onChange={(e) => setUserNotes(e.target.value)}
                            className="form-control"
                            style={{ marginTop: "6px", width: "100%" }}
                        />
                    </div>

                    {/* Bottom Sticky Action Buttons */}
                    <div className="meal-actions-sticky-bar">
                        <Button
                            variant="subtle"
                            icon="📷"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={saving || analyzing}
                            aria-label="Retake or change photo"
                        >
                            Retake / Change Photo
                        </Button>

                        <Button
                            variant="primary"
                            size="lg"
                            icon="✓"
                            onClick={handleConfirmMeal}
                            loading={saving}
                            disabled={confirmedFoods.length === 0 || saving || analyzing || uploading}
                            aria-label="Confirm plate and analyze meal against today's plan"
                        >
                            Confirm & Analyze Meal ➔
                        </Button>
                    </div>

                    <div className="meal-actions-footer-tip">
                        {confirmedFoods.length === 0
                            ? "⚠️ Please add or detect at least one food item before continuing."
                            : "Your confirmed meal will be compared with today's plan in the next step."}
                    </div>
                </Card>
            </div>

            {/* Food Edit / Add Modal */}
            {editModalOpen && (
                <div className="food-edit-modal-overlay" onClick={() => setEditModalOpen(false)}>
                    <div className="food-edit-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>{editingFoodIndex !== null ? "Edit Food Item" : "Add Food Item"}</h3>
                            <button
                                type="button"
                                className="modal-close-btn"
                                onClick={() => setEditModalOpen(false)}
                                aria-label="Close modal"
                            >
                                ✕
                            </button>
                        </div>

                        <form onSubmit={saveFoodForm}>
                            {editingFoodIndex === null && (
                                <div className="modal-presets-row">
                                    <span className="modal-presets-label">Common items:</span>
                                    <div className="modal-presets-chips">
                                        {MEAL_QUICK_SUGGESTIONS.slice(0, 6).map((preset) => (
                                            <button
                                                key={preset.name}
                                                type="button"
                                                className="modal-preset-chip"
                                                onClick={() => setFoodForm({
                                                    name: preset.name,
                                                    portion: preset.portion,
                                                    unit: preset.unit,
                                                    estimatedGrams: preset.estimatedGrams
                                                })}
                                            >
                                                {preset.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="form-group" style={{ marginBottom: "14px" }}>
                                <label>Food Name (Search database or custom entry)</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="Search e.g. Oatmeal, Almond Butter, Salmon..."
                                    value={foodForm.name}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        const catalogMatch = NUTRITION_CATALOG.find((item) => item.name.toLowerCase() === val.toLowerCase());
                                        if (catalogMatch && editingFoodIndex === null) {
                                            setFoodForm({
                                                ...foodForm,
                                                name: catalogMatch.name,
                                                portion: catalogMatch.portion,
                                                unit: catalogMatch.unit,
                                                estimatedGrams: catalogMatch.estimatedGrams
                                            });
                                        } else {
                                            setFoodForm({ ...foodForm, name: val });
                                        }
                                    }}
                                    list="food-catalog-list"
                                    className="form-control"
                                />
                                <datalist id="food-catalog-list">
                                    {NUTRITION_CATALOG.map((item) => (
                                        <option key={item.name} value={item.name}>
                                            {item.name} ({item.portion}, ~{item.estimatedGrams}g)
                                        </option>
                                    ))}
                                </datalist>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                                <div className="form-group">
                                    <label>Portion Amount</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. 1, 1/2, 2"
                                        value={foodForm.portion}
                                        onChange={(e) => setFoodForm({ ...foodForm, portion: e.target.value })}
                                        className="form-control"
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Unit</label>
                                    <select
                                        value={foodForm.unit}
                                        onChange={(e) => setFoodForm({ ...foodForm, unit: e.target.value })}
                                        className="form-control"
                                    >
                                        {UNIT_OPTIONS.map((u) => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="form-group" style={{ marginBottom: "20px" }}>
                                <label>Approximate Grams (Estimated)</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="2000"
                                    value={foodForm.estimatedGrams}
                                    onChange={(e) => setFoodForm({ ...foodForm, estimatedGrams: Number(e.target.value) })}
                                    className="form-control"
                                />
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                                <Button
                                    variant="subtle"
                                    type="button"
                                    onClick={() => setEditModalOpen(false)}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    variant="primary"
                                    type="submit"
                                >
                                    Save Item
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default MealAnalysisPage;
