import React, { useState, useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import { getNutritionProfile, updateNutritionProfile } from "../api/profileApi";
import { getPushStatus, sendTestNotification } from "../api/pushApi";
import {
    isPushSupported,
    getNotificationPermission,
    subscribeToPushNotifications,
    unsubscribeFromPushNotifications
} from "../utils/pushManager";
import { updateSchedulerProfile } from "../utils/mealAlarmScheduler";
import { normalizeTimeString } from "../utils/timeUtils";
import PageHeader from "../components/common/PageHeader";
import Card from "../components/common/Card";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import ProgressBar from "../components/common/ProgressBar";
import LoadingState from "../components/common/LoadingState";
import "./Profile.css";

// Wizard Step Definitions
const WIZARD_STEPS = [
    { id: 1, title: "Biometrics", icon: "👤", subtitle: "Energy baselines & measurements" },
    { id: 2, title: "Goals", icon: "🎯", subtitle: "Primary & secondary targets" },
    { id: 3, title: "Diet & Cuisines", icon: "🥗", subtitle: "Culinary style & preferred foods" },
    { id: 4, title: "Allergies & Exclusions", icon: "🛡️", subtitle: "Safety restrictions & foods to avoid" },
    { id: 5, title: "Daily Routine", icon: "⏰", subtitle: "Meal schedule & pacing" },
    { id: 6, title: "Settings & AI", icon: "🔔", subtitle: "Budget, smart alarms & push notifications" }
];

// Options & Enums
const GENDER_OPTIONS = [
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
    { value: "non-binary", label: "Non-binary" },
    { value: "other", label: "Other" },
    { value: "prefer-not-to-say", label: "Prefer not to say" }
];

const ACTIVITY_OPTIONS = [
    { value: "sedentary", label: "Sedentary (Desk job, little exercise)", multiplier: 1.2 },
    { value: "lightly-active", label: "Lightly Active (1-3 days/week exercise)", multiplier: 1.375 },
    { value: "moderately-active", label: "Moderately Active (3-5 days/week exercise)", multiplier: 1.55 },
    { value: "very-active", label: "Very Active (6-7 days/week hard exercise)", multiplier: 1.725 },
    { value: "extra-active", label: "Extra Active (Physical job or athlete)", multiplier: 1.9 }
];

const DIETARY_OPTIONS = [
    { value: "omnivore", label: "Omnivore (Standard)" },
    { value: "vegetarian", label: "Vegetarian" },
    { value: "vegan", label: "Vegan" },
    { value: "pescatarian", label: "Pescatarian" },
    { value: "keto", label: "Ketogenic (Low Carb, High Fat)" },
    { value: "paleo", label: "Paleo" },
    { value: "low-carb", label: "Low Carb" },
    { value: "halal", label: "Halal" },
    { value: "kosher", label: "Kosher" },
    { value: "other", label: "Other" }
];

const PRIMARY_GOALS = [
    { value: "muscle-gain", label: "Muscle Gain", icon: "💪", desc: "Caloric surplus with high protein for hypertrophy" },
    { value: "fat-loss", label: "Fat Loss & Leaning", icon: "🔥", desc: "Controlled deficit prioritizing satiety & lean mass" },
    { value: "maintenance", label: "Weight Maintenance", icon: "⚖️", desc: "Energy balance for steady day-to-day composition" },
    { value: "energy-boost", label: "Sustained Daily Energy", icon: "⚡", desc: "Complex carbs and steady glycemic pacing" },
    { value: "heart-health", label: "Heart & Cardio Health", icon: "❤️", desc: "Omega-3s, soluble fiber & low saturated fats" },
    { value: "balanced-wellness", label: "Balanced Longevity", icon: "🌿", desc: "Diverse micronutrients & gut-friendly fiber" }
];

const SECONDARY_GOAL_OPTIONS = [
    "Increase Daily Fiber",
    "Reduce Sugar Crashes",
    "Improve Hydration",
    "Boost Micronutrient Density",
    "Manage Late-night Cravings",
    "Plant-Based Diversity"
];

const CUISINE_OPTIONS = [
    "Mediterranean", "Indian", "East Asian", "Mexican", "Italian",
    "Middle Eastern", "American", "Japanese", "Thai", "Nordic"
];

const ALLERGY_OPTIONS = [
    "Lactose / Dairy", "Gluten / Wheat", "Peanuts", "Tree Nuts",
    "Shellfish", "Fish", "Soy", "Eggs", "Sesame"
];

const BUDGET_OPTIONS = [
    { value: "budget-friendly", label: "Budget-conscious" },
    { value: "moderate", label: "Moderate" },
    { value: "premium", label: "Premium / Organic" },
    { value: "flexible", label: "Flexible" }
];

const FOOD_SOURCE_OPTIONS = [
    { value: "mostly-homecooked", label: "Mostly Home-Cooked" },
    { value: "mix-home-and-dining", label: "Mix of Cooking & Dining Out" },
    { value: "mostly-meal-prep", label: "Batch Meal Prep" },
    { value: "frequent-takeout", label: "Frequent Takeout / Delivered" }
];

const PREP_STYLE_OPTIONS = [
    { value: "quick-under-20min", label: "Quick (< 20 mins)" },
    { value: "batch-cooking", label: "Batch Cooking (Cook once, eat 3x)" },
    { value: "weekend-prep", label: "Weekend Prep" },
    { value: "enjoy-cooking", label: "Elaborate (Enjoy cooking)" }
];

const DEFAULT_PROFILE = {
    age: "",
    heightCm: "",
    weightKg: "",
    gender: "prefer-not-to-say",
    activityLevel: "moderately-active",
    dietaryPreference: "omnivore",
    favoriteCuisines: [],
    preferredFoods: [],
    foodsToAvoid: [],
    allergiesOrIntolerances: [],
    primaryGoal: "balanced-wellness",
    secondaryGoals: [],
    breakfastTime: "08:00",
    lunchTime: "13:00",
    snackTime: "16:30",
    dinnerTime: "20:00",
    mealsPerDay: 3,
    dailyFoodBudget: "moderate",
    foodSource: "mostly-homecooked",
    mealPreparationPreference: "quick-under-20min",
    smartMealAlarms: true,
    foodSwapSuggestions: true,
    adaptiveMealPlan: true,
    weeklyInsights: true,
    aiCoachSuggestions: true
};

function ProfilePage() {
    const { user } = useAuth();

    const [activeStep, setActiveStep] = useState(1);
    const [formData, setFormData] = useState(DEFAULT_PROFILE);
    const [savedData, setSavedData] = useState(DEFAULT_PROFILE);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    // Push notification status states
    const [pushStatus, setPushStatus] = useState({ isSubscribed: false, subscriptionCount: 0 });
    const [pushSupported, setPushSupported] = useState(true);
    const [pushPermission, setPushPermission] = useState("default");
    const [pushLoading, setPushLoading] = useState(false);

    // Food tag input temporary states
    const [preferredFoodInput, setPreferredFoodInput] = useState("");
    const [avoidFoodInput, setAvoidFoodInput] = useState("");

    // Load user's profile and push status on mount
    useEffect(() => {
        const fetchProfile = async () => {
            try {
                setLoading(true);
                setPushSupported(isPushSupported());
                setPushPermission(getNotificationPermission());

                const [profileRes, pushRes] = await Promise.all([
                    getNutritionProfile().catch(() => null),
                    getPushStatus().catch(() => null)
                ]);

                if (profileRes?.profile) {
                    const loaded = {
                        ...DEFAULT_PROFILE,
                        ...profileRes.profile,
                        age: profileRes.profile.age || "",
                        heightCm: profileRes.profile.heightCm || "",
                        weightKg: profileRes.profile.weightKg || ""
                    };
                    setFormData(loaded);
                    setSavedData(loaded);
                } else {
                    setFormData(DEFAULT_PROFILE);
                    setSavedData(DEFAULT_PROFILE);
                    setIsEditing(true); // Open edit mode automatically if profile is blank
                }

                if (pushRes?.data) {
                    setPushStatus(pushRes.data);
                }
            } catch (err) {
                console.error("Failed to load profile:", err);
                setError("Unable to load profile data from the server.");
            } finally {
                setLoading(false);
            }
        };

        fetchProfile();
    }, []);

    const handleConnectPush = async () => {
        try {
            setPushLoading(true);
            const result = await subscribeToPushNotifications();
            if (result.success) {
                setPushStatus((prev) => ({ ...prev, isSubscribed: true, subscriptionCount: (prev.subscriptionCount || 0) + 1 }));
                setPushPermission(getNotificationPermission());
                setMessage("✓ Browser Web Push connected! You will receive scheduled meal alarms.");
                setTimeout(() => setMessage(""), 5000);
            } else {
                if (result.reason === "permission_denied") {
                    setPushPermission("denied");
                    setError("Notification permission was denied. Please allow notifications in your browser address bar.");
                } else {
                    setError(result.message || "Failed to connect browser push notifications.");
                }
            }
        } catch (err) {
            console.error("Error subscribing to push:", err);
            setError("Failed to connect browser notifications.");
        } finally {
            setPushLoading(false);
        }
    };

    const handleDisconnectPush = async () => {
        try {
            setPushLoading(true);
            await unsubscribeFromPushNotifications();
            setPushStatus((prev) => ({ ...prev, isSubscribed: false, subscriptionCount: 0 }));
            setMessage("✓ Browser push notifications disconnected.");
            setTimeout(() => setMessage(""), 4000);
        } catch (err) {
            console.error("Error unsubscribing:", err);
            setError("Failed to disconnect notifications.");
        } finally {
            setPushLoading(false);
        }
    };

    const handleSendTestAlarm = async () => {
        try {
            setPushLoading(true);
            const res = await sendTestNotification();
            if (res.success) {
                setMessage("🔔 Test Meal Alarm sent! Check your browser notifications.");
                setTimeout(() => setMessage(""), 5000);
            } else {
                setError(res.message || "Failed to dispatch test notification.");
            }
        } catch (err) {
            console.error("Test notification error:", err);
            setError(err.response?.data?.message || "Failed to send test alarm.");
        } finally {
            setPushLoading(false);
        }
    };

    // Dynamic completion calculation
    const completionPercentage = useMemo(() => {
        const checks = [
            Boolean(formData.age && Number(formData.age) > 0),
            Boolean(formData.heightCm && Number(formData.heightCm) > 0),
            Boolean(formData.weightKg && Number(formData.weightKg) > 0),
            Boolean(formData.gender && formData.gender !== "prefer-not-to-say"),
            Boolean(formData.activityLevel),
            Boolean(formData.dietaryPreference),
            Boolean(formData.primaryGoal),
            Boolean(Array.isArray(formData.favoriteCuisines) && formData.favoriteCuisines.length > 0),
            Boolean(Array.isArray(formData.preferredFoods) && formData.preferredFoods.length > 0),
            Boolean(
                (Array.isArray(formData.foodsToAvoid) && formData.foodsToAvoid.length > 0) ||
                (Array.isArray(formData.allergiesOrIntolerances) && formData.allergiesOrIntolerances.length > 0)
            ),
            Boolean(formData.dailyFoodBudget),
            Boolean(formData.foodSource),
            Boolean(formData.breakfastTime && formData.lunchTime && formData.dinnerTime)
        ];

        const completed = checks.filter(Boolean).length;
        return Math.round((completed / checks.length) * 100);
    }, [formData]);

    // Live estimated BMR & maintenance calories calculation (Mifflin-St Jeor)
    const energyEstimate = useMemo(() => {
        const w = Number(formData.weightKg);
        const h = Number(formData.heightCm);
        const a = Number(formData.age);
        if (w >= 20 && h >= 40 && a >= 10) {
            const base = 10 * w + 6.25 * h - 5 * a;
            const bmr = formData.gender === "male" ? Math.round(base + 5) : Math.round(base - 161);
            const act = ACTIVITY_OPTIONS.find((o) => o.value === formData.activityLevel);
            const tdee = Math.round(bmr * (act?.multiplier || 1.55));
            return { bmr, tdee };
        }
        return null;
    }, [formData.weightKg, formData.heightCm, formData.age, formData.gender, formData.activityLevel]);

    // Field change handlers
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value
        }));
    };

    const toggleArrayItem = (fieldName, item) => {
        if (!isEditing) return;
        setFormData((prev) => {
            const list = prev[fieldName] || [];
            if (list.includes(item)) {
                return { ...prev, [fieldName]: list.filter((i) => i !== item) };
            } else {
                return { ...prev, [fieldName]: [...list, item] };
            }
        });
    };

    const addFoodTag = (fieldName, inputVal, setInputFn) => {
        if (!inputVal.trim() || !isEditing) return;
        const tag = inputVal.trim();
        setFormData((prev) => {
            const list = prev[fieldName] || [];
            if (list.includes(tag)) return prev;
            return { ...prev, [fieldName]: [...list, tag] };
        });
        setInputFn("");
    };

    const removeFoodTag = (fieldName, tagToRemove) => {
        if (!isEditing) return;
        setFormData((prev) => ({
            ...prev,
            [fieldName]: (prev[fieldName] || []).filter((t) => t !== tagToRemove)
        }));
    };

    const handleCancel = () => {
        setFormData(savedData);
        setIsEditing(false);
        setError("");
        setMessage("");
    };

    // Save profile handler
    const handleSubmit = async (e) => {
        if (e) e.preventDefault();
        setError("");
        setMessage("");

        // Client-side range validation
        if (formData.age && (Number(formData.age) < 10 || Number(formData.age) > 125)) {
            setError("Age must be between 10 and 125 years.");
            return;
        }
        if (formData.heightCm && (Number(formData.heightCm) < 40 || Number(formData.heightCm) > 300)) {
            setError("Height must be between 40 cm and 300 cm.");
            return;
        }
        if (formData.weightKg && (Number(formData.weightKg) < 20 || Number(formData.weightKg) > 500)) {
            setError("Weight must be between 20 kg and 500 kg.");
            return;
        }

        try {
            setSaving(true);

            // Clean and normalize data for payload
            const payload = {
                ...formData,
                age: formData.age ? Number(formData.age) : null,
                heightCm: formData.heightCm ? Number(formData.heightCm) : null,
                weightKg: formData.weightKg ? Number(formData.weightKg) : null,
                mealsPerDay: Number(formData.mealsPerDay || 3),
                breakfastTime: normalizeTimeString(formData.breakfastTime) || formData.breakfastTime,
                lunchTime: normalizeTimeString(formData.lunchTime) || formData.lunchTime,
                snackTime: normalizeTimeString(formData.snackTime) || formData.snackTime,
                dinnerTime: normalizeTimeString(formData.dinnerTime) || formData.dinnerTime
            };

            const result = await updateNutritionProfile(payload);

            if (result?.profile) {
                const updated = {
                    ...DEFAULT_PROFILE,
                    ...result.profile,
                    age: result.profile.age || "",
                    heightCm: result.profile.heightCm || "",
                    weightKg: result.profile.weightKg || ""
                };
                setFormData(updated);
                setSavedData(updated);
                setIsEditing(false);
                setMessage("Nutrition profile saved and updated successfully.");

                // Immediately synchronize with active in-app scheduler
                updateSchedulerProfile(result.profile);

                // Auto-clear message after 4 seconds
                setTimeout(() => setMessage(""), 4000);
            }
        } catch (err) {
            console.error("Save profile error:", err);
            setError(err.response?.data?.message || "Failed to save profile. Please check your entries.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <LoadingState message="Loading your nutrition profile..." fullPage />;
    }

    const userInitial = user?.fullName ? user.fullName.charAt(0).toUpperCase() : "U";

    return (
        <div className="profile-page">
            {/* Page Title & Action Bar */}
            <PageHeader
                title="Nutrition Profile & Preferences"
                subtitle="Calibrate biometrics, dietary goals, food exclusions, and AI notification triggers."
                badge={<Badge variant="success" dot>Isolated Tenant Scoped</Badge>}
                action={
                    isEditing ? (
                        <div style={{ display: "flex", gap: "10px" }}>
                            <Button variant="secondary" onClick={handleCancel} disabled={saving}>
                                Cancel
                            </Button>
                            <Button variant="primary" onClick={handleSubmit} loading={saving}>
                                Save Preferences
                            </Button>
                        </div>
                    ) : (
                        <Button variant="primary" icon="✏️" onClick={() => setIsEditing(true)}>
                            Edit Profile
                        </Button>
                    )
                }
            />

            {/* Notification Toasts */}
            {message && (
                <div className="profile-toast profile-toast--success">
                    <span>✓</span>
                    <span>{message}</span>
                </div>
            )}
            {error && (
                <div className="profile-toast profile-toast--error">
                    <span>⚠️</span>
                    <span>{error}</span>
                </div>
            )}

            {/* Profile Hero Header Card */}
            <div className="profile-hero-card">
                <div className="profile-hero-user">
                    <div className="profile-large-avatar">{userInitial}</div>
                    <div className="profile-hero-details">
                        <h2>{user?.fullName || "User Account"}</h2>
                        <p>{user?.email} • Mobile: {user?.mobile || "Not specified"}</p>
                    </div>
                </div>

                <div className="profile-completion-box">
                    <div className="profile-completion-header">
                        <span>Profile Calibration</span>
                        <span>{completionPercentage}%</span>
                    </div>
                    <ProgressBar
                        value={completionPercentage}
                        max={100}
                        color={completionPercentage >= 80 ? "primary" : completionPercentage >= 50 ? "blue" : "warning"}
                        size="md"
                    />
                    <div style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginTop: "4px" }}>
                        {completionPercentage === 100
                            ? "✓ All key personalizations are fully calibrated."
                            : "Complete all 6 steps for maximum dietary accuracy."}
                    </div>
                </div>
            </div>

            {/* 6-Step Wizard Horizontal Navigation Tracker */}
            <div className="profile-wizard-nav">
                {WIZARD_STEPS.map((s, idx) => {
                    const isActive = activeStep === s.id;
                    const isCompleted = s.id < activeStep;
                    return (
                        <React.Fragment key={s.id}>
                            <button
                                type="button"
                                className={`wizard-step-chip ${isActive ? "active" : ""} ${isCompleted ? "completed" : ""}`}
                                onClick={() => setActiveStep(s.id)}
                            >
                                <span className="step-number">{isCompleted ? "✓" : s.id}</span>
                                <span>{s.title}</span>
                            </button>
                            {idx < WIZARD_STEPS.length - 1 && <span className="wizard-step-separator">›</span>}
                        </React.Fragment>
                    );
                })}
            </div>

            {/* Active Step Panel Body */}
            <form onSubmit={handleSubmit} className="wizard-step-container" key={activeStep}>
                {/* STEP 1: Basic Biometrics */}
                {activeStep === 1 && (
                    <Card
                        title="Step 1: Basic Biometrics & Energy Baselines"
                        subtitle="Used to calculate baseline metabolic rate (BMR) and daily energy requirements."
                        icon="👤"
                        variant="elevated"
                    >
                        <div className="step-grid-2">
                            <div>
                                <div className="form-group">
                                    <label>Age (years)</label>
                                    <input
                                        type="number"
                                        name="age"
                                        min="10"
                                        max="125"
                                        placeholder="e.g. 28"
                                        value={formData.age}
                                        onChange={handleChange}
                                        disabled={!isEditing}
                                        className="form-control"
                                    />
                                    <div className="form-hint">Must be between 10 and 125 years.</div>
                                </div>

                                <div className="form-group" style={{ marginTop: "12px" }}>
                                    <label>Gender</label>
                                    <select
                                        name="gender"
                                        value={formData.gender}
                                        onChange={handleChange}
                                        disabled={!isEditing}
                                        className="form-control"
                                    >
                                        {GENDER_OPTIONS.map((g) => (
                                            <option key={g.value} value={g.value}>{g.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <div className="form-row-2">
                                    <div className="form-group">
                                        <label>Height (cm)</label>
                                        <input
                                            type="number"
                                            name="heightCm"
                                            min="40"
                                            max="300"
                                            placeholder="e.g. 175"
                                            value={formData.heightCm}
                                            onChange={handleChange}
                                            disabled={!isEditing}
                                            className="form-control"
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label>Weight (kg)</label>
                                        <input
                                            type="number"
                                            name="weightKg"
                                            min="20"
                                            max="500"
                                            placeholder="e.g. 72"
                                            value={formData.weightKg}
                                            onChange={handleChange}
                                            disabled={!isEditing}
                                            className="form-control"
                                        />
                                    </div>
                                </div>

                                <div className="form-group" style={{ marginTop: "12px" }}>
                                    <label>Physical Activity Level</label>
                                    <select
                                        name="activityLevel"
                                        value={formData.activityLevel}
                                        onChange={handleChange}
                                        disabled={!isEditing}
                                        className="form-control"
                                    >
                                        {ACTIVITY_OPTIONS.map((act) => (
                                            <option key={act.value} value={act.value}>{act.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Live Energy Estimate Banner */}
                        {energyEstimate && (
                            <div className="energy-estimate-banner">
                                <div>
                                    <span style={{ fontSize: "0.88rem", color: "var(--color-primary-darker)", fontWeight: 700 }}>
                                        ⚡ Energy Expenditure Estimate (Mifflin-St Jeor):
                                    </span>
                                    <div style={{ fontSize: "0.88rem", color: "var(--color-text-secondary)", marginTop: "2px" }}>
                                        Basal Metabolic Rate: <strong>~{energyEstimate.bmr} kcal/day</strong> • Maintenance TDEE: <strong>~{energyEstimate.tdee} kcal/day</strong>
                                    </div>
                                </div>
                                <span className="energy-estimate-val">~{energyEstimate.tdee} kcal/day</span>
                            </div>
                        )}
                    </Card>
                )}

                {/* STEP 2: Nutrition Goals */}
                {activeStep === 2 && (
                    <Card
                        title="Step 2: Nutrition Goals & Focus"
                        subtitle="Primary and secondary nutritional objectives guiding meal plans and macro ratios."
                        icon="🎯"
                        variant="elevated"
                    >
                        <div className="form-group">
                            <label>Primary Nutrition Focus</label>
                            <div className="goal-cards-grid">
                                {PRIMARY_GOALS.map((goal) => {
                                    const isSelected = formData.primaryGoal === goal.value;
                                    return (
                                        <div
                                            key={goal.value}
                                            className={`goal-card-btn ${isSelected ? "selected" : ""}`}
                                            onClick={() => isEditing && setFormData((prev) => ({ ...prev, primaryGoal: goal.value }))}
                                            style={{ cursor: isEditing ? "pointer" : "default" }}
                                        >
                                            <span className="goal-icon">{goal.icon}</span>
                                            <span className="goal-label">{goal.label}</span>
                                            <span className="goal-desc">{goal.desc}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="form-group" style={{ marginTop: "20px" }}>
                            <label>Secondary Goals (Select all that apply)</label>
                            <div className="tag-selector-group">
                                {SECONDARY_GOAL_OPTIONS.map((goal) => {
                                    const selected = formData.secondaryGoals?.includes(goal);
                                    return (
                                        <button
                                            type="button"
                                            key={goal}
                                            className={`tag-pill-btn ${selected ? "selected" : ""}`}
                                            onClick={() => toggleArrayItem("secondaryGoals", goal)}
                                            disabled={!isEditing}
                                        >
                                            {selected ? "✓ " : "+ "}{goal}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </Card>
                )}

                {/* STEP 3: Dietary Preferences & Cuisines */}
                {activeStep === 3 && (
                    <Card
                        title="Step 3: Dietary Style & Cuisines"
                        subtitle="Your culinary style, cultural favorites, and everyday ingredients."
                        icon="🥗"
                        variant="elevated"
                    >
                        <div className="form-group">
                            <label>Dietary Model</label>
                            <select
                                name="dietaryPreference"
                                value={formData.dietaryPreference}
                                onChange={handleChange}
                                disabled={!isEditing}
                                className="form-control"
                            >
                                {DIETARY_OPTIONS.map((d) => (
                                    <option key={d.value} value={d.value}>{d.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group" style={{ marginTop: "16px" }}>
                            <label>Favorite Cuisines</label>
                            <div className="tag-selector-group">
                                {CUISINE_OPTIONS.map((c) => {
                                    const selected = formData.favoriteCuisines?.includes(c);
                                    return (
                                        <button
                                            type="button"
                                            key={c}
                                            className={`tag-pill-btn ${selected ? "selected" : ""}`}
                                            onClick={() => toggleArrayItem("favoriteCuisines", c)}
                                            disabled={!isEditing}
                                        >
                                            {selected ? "✓ " : "+ "}{c}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="form-group" style={{ marginTop: "16px" }}>
                            <label>Preferred Everyday Foods</label>
                            {isEditing && (
                                <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
                                    <input
                                        type="text"
                                        placeholder="Add food (e.g. Avocado, Quinoa, Salmon)..."
                                        value={preferredFoodInput}
                                        onChange={(e) => setPreferredFoodInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                addFoodTag("preferredFoods", preferredFoodInput, setPreferredFoodInput);
                                            }
                                        }}
                                        className="form-control"
                                        style={{ padding: "8px 12px" }}
                                    />
                                    <Button
                                        size="sm"
                                        variant="subtle"
                                        type="button"
                                        onClick={() => addFoodTag("preferredFoods", preferredFoodInput, setPreferredFoodInput)}
                                    >
                                        Add
                                    </Button>
                                </div>
                            )}
                            <div className="tag-selector-group">
                                {formData.preferredFoods?.map((food) => (
                                    <span
                                        key={food}
                                        className="tag-pill-btn selected"
                                        style={{ cursor: isEditing ? "pointer" : "default" }}
                                        onClick={() => isEditing && removeFoodTag("preferredFoods", food)}
                                    >
                                        {food} {isEditing && "✕"}
                                    </span>
                                ))}
                                {(!formData.preferredFoods || formData.preferredFoods.length === 0) && (
                                    <span style={{ fontSize: "0.88rem", color: "var(--color-text-secondary)" }}>No preferred foods added yet.</span>
                                )}
                            </div>
                        </div>
                    </Card>
                )}

                {/* STEP 4: Allergies & Exclusions */}
                {activeStep === 4 && (
                    <Card
                        title="Step 4: Safety, Allergies & Excluded Foods"
                        subtitle="User-provided restrictions strictly respected during meal generation and ingredient warnings."
                        icon="🛡️"
                        variant="elevated"
                    >
                        <div className="form-group">
                            <label>Allergies & Intolerances</label>
                            <div className="tag-selector-group">
                                {ALLERGY_OPTIONS.map((a) => {
                                    const selected = formData.allergiesOrIntolerances?.includes(a);
                                    return (
                                        <button
                                            type="button"
                                            key={a}
                                            className={`tag-pill-btn ${selected ? "selected" : ""}`}
                                            onClick={() => toggleArrayItem("allergiesOrIntolerances", a)}
                                            disabled={!isEditing}
                                            style={selected ? { borderColor: "var(--color-warning-dark)", background: "var(--color-warning-surface)", color: "var(--color-warning-dark)" } : {}}
                                        >
                                            {selected ? "⚠️ " : "+ "}{a}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="form-group" style={{ marginTop: "18px" }}>
                            <label>Disliked or Excluded Ingredients</label>
                            {isEditing && (
                                <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
                                    <input
                                        type="text"
                                        placeholder="Add ingredient to avoid (e.g. Refined Sugar, Deep Fried, Cilantro)..."
                                        value={avoidFoodInput}
                                        onChange={(e) => setAvoidFoodInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                addFoodTag("foodsToAvoid", avoidFoodInput, setAvoidFoodInput);
                                            }
                                        }}
                                        className="form-control"
                                        style={{ padding: "8px 12px" }}
                                    />
                                    <Button
                                        size="sm"
                                        variant="subtle"
                                        type="button"
                                        onClick={() => addFoodTag("foodsToAvoid", avoidFoodInput, setAvoidFoodInput)}
                                    >
                                        Add
                                    </Button>
                                </div>
                            )}
                            <div className="tag-selector-group">
                                {formData.foodsToAvoid?.map((food) => (
                                    <span
                                        key={food}
                                        className="tag-pill-btn"
                                        style={{
                                            background: "var(--color-danger-surface)",
                                            color: "var(--color-danger-dark)",
                                            borderColor: "var(--color-danger-border)",
                                            cursor: isEditing ? "pointer" : "default"
                                        }}
                                        onClick={() => isEditing && removeFoodTag("foodsToAvoid", food)}
                                    >
                                        🚫 {food} {isEditing && "✕"}
                                    </span>
                                ))}
                                {(!formData.foodsToAvoid || formData.foodsToAvoid.length === 0) && (
                                    <span style={{ fontSize: "0.88rem", color: "var(--color-text-secondary)" }}>No excluded foods specified.</span>
                                )}
                            </div>
                        </div>
                    </Card>
                )}

                {/* STEP 5: Daily Routine & Timing */}
                {activeStep === 5 && (
                    <Card
                        title="Step 5: Daily Routine & Meal Schedule"
                        subtitle="Pacing schedule for meal reminders, energy distribution, and logging alerts."
                        icon="⏰"
                        variant="elevated"
                    >
                        <div className="form-row-4">
                            <div className="form-group">
                                <label>Breakfast Window</label>
                                <input
                                    type="time"
                                    name="breakfastTime"
                                    value={formData.breakfastTime}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className="form-control"
                                />
                            </div>

                            <div className="form-group">
                                <label>Lunch Window</label>
                                <input
                                    type="time"
                                    name="lunchTime"
                                    value={formData.lunchTime}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className="form-control"
                                />
                            </div>

                            <div className="form-group">
                                <label>Snack Window</label>
                                <input
                                    type="time"
                                    name="snackTime"
                                    value={formData.snackTime}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className="form-control"
                                />
                            </div>

                            <div className="form-group">
                                <label>Dinner Window</label>
                                <input
                                    type="time"
                                    name="dinnerTime"
                                    value={formData.dinnerTime}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className="form-control"
                                />
                            </div>
                        </div>

                        <div className="form-group" style={{ marginTop: "18px" }}>
                            <label>Target Meals Per Day: <strong>{formData.mealsPerDay}</strong></label>
                            <input
                                type="range"
                                name="mealsPerDay"
                                min="1"
                                max="6"
                                value={formData.mealsPerDay}
                                onChange={handleChange}
                                disabled={!isEditing}
                                style={{ width: "100%", marginTop: "8px" }}
                            />
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--color-text-secondary)", marginTop: "4px" }}>
                                <span>1 Meal (OMAD)</span>
                                <span>3 Meals (Classic)</span>
                                <span>6 Meals (Frequent Athlete)</span>
                            </div>
                        </div>
                    </Card>
                )}

                {/* STEP 6: Practical Preferences & AI Settings */}
                {activeStep === 6 && (
                    <div className="profile-step6-grid">
                        <Card
                            title="Step 6: Practical Budget & AI Settings"
                            subtitle="Cooking constraints, automated food swaps, and meal adaptations."
                            icon="⚙️"
                            variant="elevated"
                        >
                            <div className="form-group">
                                <label>Food Budget Tier</label>
                                <select
                                    name="dailyFoodBudget"
                                    value={formData.dailyFoodBudget}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className="form-control"
                                >
                                    {BUDGET_OPTIONS.map((b) => (
                                        <option key={b.value} value={b.value}>{b.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="form-group">
                                <label>Primary Food Source</label>
                                <select
                                    name="foodSource"
                                    value={formData.foodSource}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className="form-control"
                                >
                                    {FOOD_SOURCE_OPTIONS.map((f) => (
                                        <option key={f.value} value={f.value}>{f.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="form-group">
                                <label>Meal Prep Style</label>
                                <select
                                    name="mealPreparationPreference"
                                    value={formData.mealPreparationPreference}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className="form-control"
                                >
                                    {PREP_STYLE_OPTIONS.map((p) => (
                                        <option key={p.value} value={p.value}>{p.label}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Additional AI Guidance Switches */}
                            <div className="toggle-row">
                                <div className="toggle-info">
                                    <strong>Proactive Food Swap Suggestions</strong>
                                    <span>Allow AI to propose higher nutrient-density ingredient swaps</span>
                                </div>
                                <label className="switch">
                                    <input
                                        type="checkbox"
                                        name="foodSwapSuggestions"
                                        checked={formData.foodSwapSuggestions}
                                        onChange={handleChange}
                                        disabled={!isEditing}
                                    />
                                    <span className="slider"></span>
                                </label>
                            </div>

                            <div className="toggle-row">
                                <div className="toggle-info">
                                    <strong>Adaptive Meal Plan Regeneration</strong>
                                    <span>Automatically adjust future meals if caloric intake exceeds or undershoots targets</span>
                                </div>
                                <label className="switch">
                                    <input
                                        type="checkbox"
                                        name="adaptiveMealPlan"
                                        checked={formData.adaptiveMealPlan}
                                        onChange={handleChange}
                                        disabled={!isEditing}
                                    />
                                    <span className="slider"></span>
                                </label>
                            </div>

                            <div className="toggle-row">
                                <div className="toggle-info">
                                    <strong>Weekly Longitudinal Insights</strong>
                                    <span>Generate multi-week micronutrient and macronutrient trend reports</span>
                                </div>
                                <label className="switch">
                                    <input
                                        type="checkbox"
                                        name="weeklyInsights"
                                        checked={formData.weeklyInsights}
                                        onChange={handleChange}
                                        disabled={!isEditing}
                                    />
                                    <span className="slider"></span>
                                </label>
                            </div>
                        </Card>

                        <Card
                            title="Meal Alarms & Notifications"
                            subtitle="Device push notifications and scheduled meal reminder alerts."
                            icon="🔔"
                            variant="elevated"
                        >
                            {/* Smart Meal Alarms Master Switch */}
                            <div className="toggle-row" style={{ marginBottom: "16px" }}>
                                <div className="toggle-info">
                                    <strong>Smart Meal Alarms (Master Toggle)</strong>
                                    <span>Receive gentle reminders around your planned meal windows</span>
                                </div>
                                <label className="switch">
                                    <input
                                        type="checkbox"
                                        name="smartMealAlarms"
                                        checked={formData.smartMealAlarms}
                                        onChange={handleChange}
                                        disabled={!isEditing}
                                    />
                                    <span className="slider"></span>
                                </label>
                            </div>

                            {/* Browser Web Push Device Registration Box */}
                            <div style={{
                                padding: "14px 18px",
                                background: "var(--color-bg)",
                                border: "1px solid var(--color-border)",
                                borderRadius: "var(--radius-lg)",
                                display: "flex",
                                flexDirection: "column",
                                gap: "10px"
                            }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                        <span style={{ fontSize: "1.1rem" }}>🔔</span>
                                        <strong style={{ fontSize: "0.92rem", color: "var(--color-text-primary)" }}>
                                            Browser Web Push Notifications
                                        </strong>
                                    </div>
                                    <div>
                                        {pushStatus.isSubscribed && pushPermission === "granted" ? (
                                            <Badge variant="success" dot>Connected</Badge>
                                        ) : pushPermission === "denied" ? (
                                            <Badge variant="danger" dot>Permission Denied</Badge>
                                        ) : !pushSupported ? (
                                            <Badge variant="neutral">Unsupported</Badge>
                                        ) : (
                                            <Badge variant="warning" dot>Not Enabled</Badge>
                                        )}
                                    </div>
                                </div>

                                <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--color-text-secondary)", lineHeight: 1.45 }}>
                                    {!pushSupported ? (
                                        "Your current browser does not support Service Worker Web Push notifications."
                                    ) : pushStatus.isSubscribed && pushPermission === "granted" ? (
                                        `Device registered for push alarms: Breakfast (${formData.breakfastTime || "08:00"}), Lunch (${formData.lunchTime || "13:00"}), Snack (${formData.snackTime || "16:30"}), Dinner (${formData.dinnerTime || "20:00"}).`
                                    ) : pushPermission === "denied" ? (
                                        "Notification permission is blocked in your browser. Allow notifications in your browser address bar tune icon."
                                    ) : (
                                        "NutriLens can notify you when it's time to log meals even when this tab is not actively open."
                                    )}
                                </p>

                                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                                    {pushSupported && pushPermission !== "denied" && !pushStatus.isSubscribed && (
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            icon="🔔"
                                            onClick={handleConnectPush}
                                            loading={pushLoading}
                                        >
                                            Connect Browser Notifications
                                        </Button>
                                    )}
                                    {pushStatus.isSubscribed && pushPermission === "granted" && (
                                        <>
                                            <Button
                                                type="button"
                                                variant="subtle"
                                                size="sm"
                                                icon="⚡"
                                                onClick={handleSendTestAlarm}
                                                loading={pushLoading}
                                            >
                                                Send Test Meal Alarm
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                size="sm"
                                                onClick={handleDisconnectPush}
                                                loading={pushLoading}
                                            >
                                                Disconnect
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </Card>

                        {/* Privacy & Multi-User Isolation Transparency */}
                        <div className="profile-step6-full">
                            <Card
                                title="Privacy & Multi-User Isolation"
                                subtitle="Protected tenant data boundary"
                                icon="🔒"
                                variant="subtle"
                            >
                                <p style={{ fontSize: "0.88rem", color: "var(--color-text-secondary)", lineHeight: 1.5, margin: 0 }}>
                                    NutriLens AI uses your nutrition profile strictly to calculate personalized energy targets and meal alarms.
                                    All health preferences, allergy tags, and biometric metrics are isolated strictly to your authenticated account ID (<code>{user?.id || user?._id || "Active Session"}</code>)
                                    and are never shared across tenant boundaries.
                                </p>
                            </Card>
                        </div>
                    </div>
                )}

                {/* Wizard Navigation Footer */}
                <div className="wizard-footer-nav">
                    <Button
                        variant="secondary"
                        type="button"
                        onClick={() => setActiveStep((prev) => Math.max(1, prev - 1))}
                        disabled={activeStep === 1}
                    >
                        ← Previous Step
                    </Button>

                    <div className="wizard-footer-counter">
                        Step {activeStep} of {WIZARD_STEPS.length} • {WIZARD_STEPS[activeStep - 1].title}
                    </div>

                    {activeStep < WIZARD_STEPS.length ? (
                        <Button
                            variant="primary"
                            type="button"
                            onClick={() => setActiveStep((prev) => Math.min(WIZARD_STEPS.length, prev + 1))}
                        >
                            Next Step ➔
                        </Button>
                    ) : (
                        <Button
                            variant="primary"
                            type="button"
                            onClick={handleSubmit}
                            loading={saving}
                        >
                            Save Nutrition Profile ✓
                        </Button>
                    )}
                </div>
            </form>
        </div>
    );
}

export default ProfilePage;
