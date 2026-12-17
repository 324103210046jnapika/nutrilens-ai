import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { getNutritionProfile } from "../api/profileApi";
import { getActiveMealPlan, createMealPlan } from "../api/mealPlanApi";
import { updateSchedulerProfile } from "../utils/mealAlarmScheduler";
import PageHeader from "../components/common/PageHeader";
import Card from "../components/common/Card";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import LoadingState from "../components/common/LoadingState";
import "./MealPlanBuilder.css";

const PLAN_PERIOD_OPTIONS = [
    { value: 7, label: "7 Days (Weekly Plan)" },
    { value: 14, label: "14 Days (Two Weeks)" }
];

const PLAN_STYLES = [
    { value: "Quick & Simple", label: "Quick & Simple (< 20 mins)" },
    { value: "Balanced", label: "Balanced & Nutrient-Dense" },
    { value: "High Protein", label: "High Protein Athletic" },
    { value: "Budget Friendly", label: "Budget Friendly" },
    { value: "Local & Seasonal", label: "Local & Seasonal Produce" }
];

const MEAL_COUNT_OPTIONS = [
    { value: 3, label: "3 Meals (Breakfast, Lunch, Dinner)" },
    { value: 4, label: "4 Meals (+ Afternoon Snack)" }
];

const MEAL_ICONS = {
    breakfast: "🌅",
    lunch: "☀️",
    snack: "🍎",
    dinner: "🌙"
};

function MealPlanBuilderPage() {
    const navigate = useNavigate();

    const [profile, setProfile] = useState(null);
    const [activePlan, setActivePlan] = useState(null);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [selectedDay, setSelectedDay] = useState(1);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    // Builder Form Configuration
    const [planSettings, setPlanSettings] = useState({
        planPeriodDays: 7,
        planStyle: "Balanced",
        mealsPerDay: 3,
        dailyBudget: "moderate",
        availableFoodSource: "mostly-homecooked",
        foodsToEmphasize: [],
        foodsToAvoid: []
    });

    const [emphasizeInput, setEmphasizeInput] = useState("");

    // Load user's saved profile & existing active plan
    useEffect(() => {
        const loadInitialData = async () => {
            try {
                setLoading(true);
                const [profileRes, activePlanRes] = await Promise.all([
                    getNutritionProfile(),
                    getActiveMealPlan()
                ]);

                if (profileRes?.profile) {
                    setProfile(profileRes.profile);
                    setPlanSettings((prev) => ({
                        ...prev,
                        mealsPerDay: profileRes.profile.mealsPerDay || 3,
                        dailyBudget: profileRes.profile.dailyFoodBudget || "moderate",
                        availableFoodSource: profileRes.profile.foodSource || "mostly-homecooked",
                        foodsToAvoid: profileRes.profile.foodsToAvoid || []
                    }));
                }

                if (activePlanRes?.mealPlan) {
                    setActivePlan(activePlanRes.mealPlan);
                }
            } catch (err) {
                console.error("Failed to load builder data:", err);
                setError("Unable to load profile preferences. Please refresh the page.");
            } finally {
                setLoading(false);
            }
        };

        loadInitialData();
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setPlanSettings((prev) => ({
            ...prev,
            [name]: name === "planPeriodDays" || name === "mealsPerDay" ? Number(value) : value
        }));
    };

    const addEmphasizeTag = () => {
        if (!emphasizeInput.trim()) return;
        const tag = emphasizeInput.trim();
        setPlanSettings((prev) => {
            if (prev.foodsToEmphasize.includes(tag)) return prev;
            return { ...prev, foodsToEmphasize: [...prev.foodsToEmphasize, tag] };
        });
        setEmphasizeInput("");
    };

    const removeEmphasizeTag = (tag) => {
        setPlanSettings((prev) => ({
            ...prev,
            foodsToEmphasize: prev.foodsToEmphasize.filter((t) => t !== tag)
        }));
    };

    // Generate Meal Plan action
    const handleGeneratePlan = async (e) => {
        if (e) e.preventDefault();
        setError("");
        setMessage("");

        try {
            setGenerating(true);

            const result = await createMealPlan(planSettings);

            if (result?.mealPlan) {
                setActivePlan(result.mealPlan);
                setSelectedDay(1);
                setMessage("New personalized meal plan generated and activated!");

                // Synchronize in-app alarm scheduler to the new active plan immediately
                updateSchedulerProfile(profile, result.mealPlan);

                // Scroll to preview smoothly
                setTimeout(() => {
                    const previewEl = document.getElementById("plan-preview-section");
                    if (previewEl) {
                        previewEl.scrollIntoView({ behavior: "smooth" });
                    }
                }, 100);
            }
        } catch (err) {
            console.error("Failed to generate meal plan:", err);
            setError(err.response?.data?.message || "Failed to generate meal plan. Please try again.");
        } finally {
            setGenerating(false);
        }
    };

    if (loading) {
        return <LoadingState message="Loading your meal plan preferences..." fullPage />;
    }

    // Filter meals for the currently selected preview day
    const currentDayMeals = activePlan?.meals?.filter((m) => m.dayNumber === selectedDay) || [];

    // Distinct days in the active plan
    const availableDays = Array.from(
        new Set(activePlan?.meals?.map((m) => m.dayNumber) || [])
    );

    return (
        <div className="builder-page">
            {/* Page Header */}
            <PageHeader
                title="Personalized Meal Plan Builder"
                subtitle="Create a practical, personalized nutrition plan based on your saved health profile."
                badge={<Badge variant="success" dot>Screen 5 • Profile Connected</Badge>}
                action={
                    activePlan && (
                        <Button
                            variant="primary"
                            icon="🚀"
                            onClick={() => navigate("/dashboard")}
                        >
                            Use This Plan
                        </Button>
                    )
                }
            />

            {/* Notification Toasts */}
            {message && (
                <div style={{
                    padding: "12px 18px",
                    background: "var(--color-primary-surface)",
                    color: "var(--color-primary-dark)",
                    border: "1px solid var(--color-primary-border)",
                    borderRadius: "var(--radius-md)",
                    fontWeight: 600,
                    fontSize: "0.9rem"
                }}>
                    ✓ {message}
                </div>
            )}

            {error && (
                <div style={{
                    padding: "12px 18px",
                    background: "var(--color-danger-surface)",
                    color: "var(--color-danger-dark)",
                    border: "1px solid var(--color-danger-border)",
                    borderRadius: "var(--radius-md)",
                    fontWeight: 600,
                    fontSize: "0.9rem"
                }}>
                    ⚠️ {error}
                </div>
            )}

            {/* Saved Profile Summary Card */}
            <div className="preferences-banner">
                <div className="preferences-summary-left">
                    <span className="preferences-title">
                        <span>📋</span> Saved Profile Preferences:
                    </span>
                    <span className="preference-pill-tag">
                        Diet: {profile?.dietaryPreference ? profile.dietaryPreference.toUpperCase() : "Omnivore"}
                    </span>
                    <span className="preference-pill-tag">
                        Goal: {profile?.primaryGoal || "Balanced Wellness"}
                    </span>
                    <span className="preference-pill-tag">
                        Budget: {profile?.dailyFoodBudget || "Moderate"}
                    </span>
                    <span className="preference-pill-tag">
                        Breakfast: {profile?.breakfastTime || "08:00"} • Lunch: {profile?.lunchTime || "13:00"} • Dinner: {profile?.dinnerTime || "20:00"}
                    </span>
                    {profile?.allergiesOrIntolerances?.length > 0 && (
                        <span className="preference-pill-tag" style={{ borderColor: "var(--color-warning-border)", color: "var(--color-warning-dark)" }}>
                            ⚠️ Excludes: {profile.allergiesOrIntolerances.join(", ")}
                        </span>
                    )}
                </div>

                <Link to="/profile" style={{ fontSize: "0.85rem", fontWeight: 700, textDecoration: "underline", color: "var(--color-primary-dark)" }}>
                    Edit Profile ↗
                </Link>
            </div>

            {/* Plan-Specific Settings Card */}
            <Card
                title="Plan Configuration & Fine-Tuning"
                subtitle="Customize plan duration, meal frequency, and specific emphasis without altering your base profile"
                icon="⚙️"
                variant="elevated"
            >
                <form onSubmit={handleGeneratePlan}>
                    <div className="builder-config-grid">
                        <div className="form-group">
                            <label>Plan Period</label>
                            <select
                                name="planPeriodDays"
                                value={planSettings.planPeriodDays}
                                onChange={handleChange}
                                className="form-control"
                            >
                                {PLAN_PERIOD_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group">
                            <label>Plan Focus & Style</label>
                            <select
                                name="planStyle"
                                value={planSettings.planStyle}
                                onChange={handleChange}
                                className="form-control"
                            >
                                {PLAN_STYLES.map((style) => (
                                    <option key={style.value} value={style.value}>{style.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group">
                            <label>Meals Per Day</label>
                            <select
                                name="mealsPerDay"
                                value={planSettings.mealsPerDay}
                                onChange={handleChange}
                                className="form-control"
                            >
                                {MEAL_COUNT_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="form-group" style={{ marginTop: "16px" }}>
                        <label>Foods to Emphasize (Optional)</label>
                        <div style={{ display: "flex", gap: "8px", marginBottom: "8px", maxWidth: "450px" }}>
                            <input
                                type="text"
                                placeholder="e.g. Greek Yogurt, Quinoa, Salmon..."
                                value={emphasizeInput}
                                onChange={(e) => setEmphasizeInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        addEmphasizeTag();
                                    }
                                }}
                                className="form-control"
                                style={{ padding: "8px 12px" }}
                            />
                            <Button size="sm" variant="subtle" onClick={addEmphasizeTag}>
                                + Add
                            </Button>
                        </div>
                        <div className="tag-selector-group">
                            {planSettings.foodsToEmphasize.map((item) => (
                                <span
                                    key={item}
                                    className="tag-pill-btn selected"
                                    onClick={() => removeEmphasizeTag(item)}
                                    style={{ cursor: "pointer" }}
                                >
                                    ★ {item} ✕
                                </span>
                            ))}
                        </div>
                    </div>

                    <div style={{ marginTop: "24px", display: "flex", justifyContent: "flex-end" }}>
                        <Button
                            variant="primary"
                            size="lg"
                            icon="✨"
                            type="submit"
                            loading={generating}
                        >
                            {activePlan ? "Regenerate Meal Plan" : "Generate My Meal Plan"}
                        </Button>
                    </div>
                </form>
            </Card>

            {/* Plan Preview Section */}
            {activePlan && (
                <div id="plan-preview-section" style={{ marginTop: "var(--space-4)" }}>
                    <Card
                        title={activePlan.name}
                        subtitle="Estimated daily nutrition calibrated to your biometric targets and restrictions"
                        icon="📅"
                        variant="default"
                    >
                        {/* Day Selector Tabs */}
                        <div className="day-tabs-container">
                            {availableDays.map((dayNum) => {
                                const dayObj = activePlan.meals?.find((m) => m.dayNumber === dayNum);
                                return (
                                    <button
                                        key={dayNum}
                                        className={`day-tab-btn ${selectedDay === dayNum ? "active" : ""}`}
                                        onClick={() => setSelectedDay(dayNum)}
                                    >
                                        Day {dayNum} • {dayObj?.dayName || `Day ${dayNum}`}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Scheduled Meals for Selected Day */}
                        <div className="preview-meals-grid">
                            {currentDayMeals.map((meal, idx) => (
                                <div key={idx} className="preview-meal-card">
                                    <div>
                                        <div className="preview-meal-header">
                                            <span className="preview-meal-type">
                                                <span>{MEAL_ICONS[meal.mealType] || "🥗"}</span>
                                                <span>{meal.mealType}</span>
                                            </span>
                                            <span className="preview-meal-time">{meal.scheduledTime}</span>
                                        </div>

                                        <h4 className="preview-meal-title">{meal.title}</h4>

                                        <ul className="preview-food-items">
                                            {meal.foodItems?.map((food, fIdx) => (
                                                <li key={fIdx} className="preview-food-item">
                                                    <span>{food.name}</span>
                                                    <span className="preview-food-portion">{food.estimatedPortion}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <div className="preview-meal-macros">
                                        <span>Estimated Energy: <strong>{meal.estimatedCalories} kcal</strong></span>
                                        <span>Protein: <strong>{meal.estimatedProteinGrams}g</strong></span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Estimated Nutrition Summary */}
                        <div style={{ marginTop: "var(--space-6)" }}>
                            <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "var(--color-primary-darker)" }}>
                                📊 Estimated Average Daily Nutrition:
                            </div>
                            <div className="plan-nutrition-strip">
                                <div className="nutrition-stat-pill">
                                    <strong>{activePlan.nutritionSummary?.estimatedCalories} kcal</strong>
                                    <span>Calories / Day</span>
                                </div>
                                <div className="nutrition-stat-pill">
                                    <strong>{activePlan.nutritionSummary?.estimatedProtein}</strong>
                                    <span>Protein Goal</span>
                                </div>
                                <div className="nutrition-stat-pill">
                                    <strong>{activePlan.nutritionSummary?.estimatedCarbs}</strong>
                                    <span>Carbohydrates</span>
                                </div>
                                <div className="nutrition-stat-pill">
                                    <strong>{activePlan.nutritionSummary?.estimatedFats}</strong>
                                    <span>Healthy Fats</span>
                                </div>
                                <div className="nutrition-stat-pill">
                                    <strong>{activePlan.nutritionSummary?.estimatedFiber}</strong>
                                    <span>Dietary Fiber</span>
                                </div>
                                <div className="nutrition-stat-pill">
                                    <strong>{activePlan.nutritionSummary?.estimatedIron}</strong>
                                    <span>Iron</span>
                                </div>
                                <div className="nutrition-stat-pill">
                                    <strong>{activePlan.nutritionSummary?.estimatedCalcium}</strong>
                                    <span>Calcium</span>
                                </div>
                            </div>
                            <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginTop: "8px" }}>
                                * Estimated nutrition values based on standard dietary reference intakes. Not intended as medical diagnosis or treatment.
                            </p>
                        </div>
                    </Card>

                    {/* Bottom CTA Action Strip */}
                    <div className="plan-actions-bar">
                        <div>
                            <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-primary-darker)" }}>
                                Active Plan Configured
                            </div>
                            <div style={{ fontSize: "0.88rem", color: "var(--color-text-secondary)" }}>
                                Ready to track and log today's scheduled meals on your dashboard.
                            </div>
                        </div>

                        <div style={{ display: "flex", gap: "10px" }}>
                            <Button
                                variant="primary"
                                size="md"
                                icon="✓"
                                onClick={() => navigate("/dashboard")}
                            >
                                Use This Plan on Dashboard
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default MealPlanBuilderPage;
