import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getActiveMealPlan } from "../api/mealPlanApi";
import { getNutritionProfile } from "../api/profileApi";
import { getPushStatus, sendTestNotification } from "../api/pushApi";
import { getMealCompletions, toggleMealCompletion as apiToggleMealCompletion } from "../api/mealCompletionApi";
import { getTodayMealLogs } from "../api/mealLogApi";
import {
    isPushSupported,
    getNotificationPermission,
    subscribeToPushNotifications
} from "../utils/pushManager";
import { isAudioMuted, setAudioMuted } from "../utils/mealAlarmScheduler";
import { playTestChime, testAlarmSoundPreview, stopAlarmSound } from "../utils/alarmAudio";
import { formatCurrentLocalTime } from "../utils/timeUtils";
import {
    getAvailableDays,
    getMealsForDay,
    determineNextUpcomingMeal,
    getActivePlanDay,
    setActivePlanDay,
    getStableMealKey,
    formatLocalDateString
} from "../utils/mealPlanUtils";
import PageHeader from "../components/common/PageHeader";
import Card from "../components/common/Card";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import ProgressBar from "../components/common/ProgressBar";
import LoadingState from "../components/common/LoadingState";
import EmptyState from "../components/common/EmptyState";
import "./Dashboard.css";

const MEAL_ICONS = {
    breakfast: "🌅",
    lunch: "☀️",
    snack: "🍎",
    dinner: "🌙"
};

function Dashboard() {
    const navigate = useNavigate();

    const [activePlan, setActivePlan] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedDay, setSelectedDay] = useState(() => getActivePlanDay());
    const [completedMeals, setCompletedMeals] = useState({});
    const [completionRecords, setCompletionRecords] = useState([]);
    const [todayMealLogs, setTodayMealLogs] = useState([]);
    const [completingMealKey, setCompletingMealKey] = useState(null);

    // Keep selectedDay synchronized if changed externally (e.g. from Meal Capture)
    useEffect(() => {
        const handlePlanDayChanged = (e) => {
            if (e.detail?.dayNumber && e.detail.dayNumber !== selectedDay) {
                setSelectedDay(Number(e.detail.dayNumber));
            }
        };
        window.addEventListener("nutrilens:activePlanDayChanged", handlePlanDayChanged);
        return () => window.removeEventListener("nutrilens:activePlanDayChanged", handlePlanDayChanged);
    }, [selectedDay]);

    // Push Notification states
    const [pushStatus, setPushStatus] = useState({
        isSubscribed: false,
        subscriptionCount: 0,
        smartMealAlarmsEnabled: true
    });
    const [pushSupported, setPushSupported] = useState(true);
    const [permission, setPermission] = useState("default");
    const [showPermissionModal, setShowPermissionModal] = useState(false);
    const [subscribing, setSubscribing] = useState(false);
    const [audioMuted, setAudioMutedState] = useState(isAudioMuted());
    const [toastMessage, setToastMessage] = useState(null);
    const [toastType, setToastType] = useState("info");
    const [testAlarmFeedback, setTestAlarmFeedback] = useState(null);
    const [isTestingAudio, setIsTestingAudio] = useState(false);
    const [showSoundSettings, setShowSoundSettings] = useState(false);
    const testTimerRef = React.useRef(null);

    useEffect(() => {
        return () => {
            if (testTimerRef.current) {
                clearTimeout(testTimerRef.current);
            }
            stopAlarmSound();
        };
    }, []);

    const showToast = (msg, type = "info") => {
        setToastMessage(msg);
        setToastType(type);
        setTimeout(() => setToastMessage(null), 5000);
    };

    useEffect(() => {
        const loadDashboardData = async () => {
            try {
                setLoading(true);
                setPushSupported(isPushSupported());
                setPermission(getNotificationPermission());

                const [planRes, profileRes, pushRes, todayLogsRes] = await Promise.all([
                    Promise.resolve().then(() => typeof getActiveMealPlan === "function" ? getActiveMealPlan() : null).catch(() => null),
                    Promise.resolve().then(() => typeof getNutritionProfile === "function" ? getNutritionProfile() : null).catch(() => null),
                    Promise.resolve().then(() => typeof getPushStatus === "function" ? getPushStatus() : null).catch(() => null),
                    Promise.resolve().then(() => typeof getTodayMealLogs === "function" ? getTodayMealLogs() : null).catch(() => null)
                ]);

                if (todayLogsRes?.mealLogs) {
                    setTodayMealLogs(todayLogsRes.mealLogs);
                }

                if (planRes?.mealPlan || planRes?.data) {
                    const loadedPlan = planRes.mealPlan || planRes.data;
                    setActivePlan(loadedPlan);
                    const currentActiveDay = getActivePlanDay(loadedPlan);
                    setSelectedDay(currentActiveDay);

                    // Fetch persisted meal completions for current active day from MongoDB
                    try {
                        const todayStr = formatLocalDateString(new Date());
                        const compRes = await Promise.resolve().then(() =>
                            typeof getMealCompletions === "function"
                                ? getMealCompletions({
                                      mealPlanId: loadedPlan._id,
                                      scheduledDate: todayStr,
                                      dayNumber: currentActiveDay
                                  })
                                : null
                        ).catch(() => null);
                        if (compRes?.completions) {
                            setCompletionRecords(compRes.completions);
                            const map = {};
                            compRes.completions.forEach((c) => {
                                if (c.isCompleted) {
                                    map[c.mealIdentifier] = true;
                                }
                            });
                            setCompletedMeals((prev) => ({ ...prev, ...map }));
                        }
                    } catch (compErr) {
                        console.warn("Could not load persisted meal completions:", compErr);
                    }
                }
                if (profileRes?.profile) {
                    setProfile(profileRes.profile);
                }
                if (pushRes?.data) {
                    setPushStatus(pushRes.data);
                }
            } catch (err) {
                console.error("Error loading dashboard data:", err);
            } finally {
                setLoading(false);
            }
        };

        loadDashboardData();
    }, []);

    // Synchronize completions when selectedDay changes
    useEffect(() => {
        if (!activePlan?._id || typeof getMealCompletions !== "function") return;
        let isCancelled = false;

        const fetchDayCompletions = async () => {
            try {
                const todayStr = formatLocalDateString(new Date());
                const compRes = await Promise.resolve().then(() =>
                    typeof getMealCompletions === "function"
                        ? getMealCompletions({
                              mealPlanId: activePlan._id,
                              scheduledDate: todayStr,
                              dayNumber: selectedDay
                          })
                        : null
                ).catch(() => null);
                if (!isCancelled && compRes?.completions) {
                    setCompletionRecords(compRes.completions);
                    const map = {};
                    compRes.completions.forEach((c) => {
                        if (c.isCompleted) {
                            map[c.mealIdentifier] = true;
                        }
                    });
                    setCompletedMeals((prev) => ({ ...prev, ...map }));
                }
            } catch (err) {
                console.warn("Failed to load completions for day", selectedDay, err);
            }
        };

        fetchDayCompletions();
        return () => {
            isCancelled = true;
        };
    }, [selectedDay, activePlan?._id]);

    const handleToggleMealCompletion = async (meal, idx) => {
        const stableKey = getStableMealKey(selectedDay, meal.mealType, meal.title);
        if (completingMealKey === stableKey) return; // Prevent double-clicks during in-flight network requests
        const legacyKey = `d${selectedDay}_m${idx}`;
        const currentlyDone = Boolean(completedMeals[stableKey] || completedMeals[legacyKey]);
        const nextDone = !currentlyDone;

        // Persist to MongoDB backend if plan is loaded
        if (activePlan?._id && typeof apiToggleMealCompletion === "function") {
            setCompletingMealKey(stableKey);
            try {
                const todayStr = formatLocalDateString(new Date());
                const res = await apiToggleMealCompletion({
                    mealPlanId: activePlan._id,
                    dayNumber: selectedDay,
                    mealType: meal.mealType,
                    mealTitle: meal.title,
                    mealIdentifier: stableKey,
                    scheduledDate: todayStr,
                    isCompleted: nextDone,
                    calories: meal.estimatedCalories || 0
                });

                if (res && (res.success || res.isCompleted !== undefined)) {
                    const finalState = res.isCompleted !== undefined ? res.isCompleted : nextDone;
                    setCompletedMeals((prev) => ({
                        ...prev,
                        [stableKey]: finalState,
                        [legacyKey]: finalState
                    }));
                    if (res.completion) {
                        setCompletionRecords((prev) => {
                            const filtered = prev.filter((c) => c.mealIdentifier !== stableKey);
                            return finalState ? [...filtered, res.completion] : filtered;
                        });
                    }
                    showToast(
                        finalState ? `✓ Marked ${meal.title} as completed!` : `Marked ${meal.title} as pending.`,
                        "success"
                    );
                } else {
                    throw new Error(res?.message || "Failed to update completion");
                }
            } catch (err) {
                console.error("Error toggling meal completion:", err);
                showToast(
                    err.response?.data?.message || "Could not save meal completion. Please check your connection.",
                    "error"
                );
            } finally {
                setCompletingMealKey(null);
            }
        } else {
            // Local fallback for standalone tests without backend
            setCompletedMeals((prev) => ({
                ...prev,
                [stableKey]: nextDone,
                [legacyKey]: nextDone
            }));
        }
    };

    const handleEnablePush = async () => {
        try {
            setSubscribing(true);
            const result = await subscribeToPushNotifications();
            if (result.success) {
                setPushStatus((prev) => ({ ...prev, isSubscribed: true, subscriptionCount: (prev.subscriptionCount || 0) + 1 }));
                setPermission(getNotificationPermission());
                setShowPermissionModal(false);
                showToast("Smart Meal Alarms enabled! You will receive scheduled reminders.", "success");
            } else {
                if (result.reason === "permission_denied") {
                    setPermission("denied");
                    showToast("Notification permission was denied. Please allow notifications in your browser settings.", "warning");
                } else {
                    showToast(result.message || "Could not enable notifications.", "error");
                }
            }
        } catch (err) {
            console.error("Failed to subscribe to push:", err);
            showToast("Failed to enable browser notifications.", "error");
        } finally {
            setSubscribing(false);
        }
    };

    const handleSendTestNotification = async () => {
        try {
            const res = await sendTestNotification();
            if (res.success) {
                showToast("🔔 Test Meal Alarm sent! Check your browser notifications.", "success");
            } else {
                showToast(res.message || "Failed to dispatch test notification.", "warning");
            }
        } catch (err) {
            console.error("Test notification error:", err);
            showToast(err.response?.data?.message || "Failed to send test alarm.", "error");
        }
    };

    const handleToggleAudio = async () => {
        const next = !audioMuted;
        setAudioMutedState(next);
        setAudioMuted(next);
        if (!next) {
            await playTestChime();
            showToast("🔊 Audible meal alarm chime unmuted & tested.", "info");
        } else {
            showToast("🔇 Audible meal alarm chime muted.", "info");
        }
    };

    const handleTestAudibleAlarm = async () => {
        // Clear previous feedback timer if pending
        if (testTimerRef.current) {
            clearTimeout(testTimerRef.current);
            testTimerRef.current = null;
        }

        // Format CURRENT local time strictly using user's system time (e.g. 1:03:25 AM)
        const localTimeStr = formatCurrentLocalTime(new Date());

        // 1. Immediately display current local time and start test state
        setIsTestingAudio(true);
        setTestAlarmFeedback({
            status: "testing",
            time: localTimeStr,
            message: "Testing alarm sound..."
        });

        try {
            // Unmute chime if muted so user can hear the test
            if (audioMuted) {
                setAudioMutedState(false);
                setAudioMuted(false);
            }

            // 2. Play isolated alarm sound preview (stops any prior playback to prevent overlaps)
            const res = await testAlarmSoundPreview({
                onEnded: () => {
                    setIsTestingAudio(false);
                }
            });

            if (res.success) {
                setTestAlarmFeedback({
                    status: "success",
                    time: localTimeStr,
                    message: "Alarm sound is working!"
                });
                showToast("🔊 Alarm sound is working!", "success");
            } else {
                setIsTestingAudio(false);
                setTestAlarmFeedback({
                    status: "error",
                    time: localTimeStr,
                    message: res.message || "Could not play alarm sound. Please enable audio permissions."
                });
                showToast(res.message || "Could not play alarm sound.", "warning");
            }
        } catch (err) {
            setIsTestingAudio(false);
            setTestAlarmFeedback({
                status: "error",
                time: localTimeStr,
                message: "Playback failed or browser permissions/autoplay restrictions prevent sound. Please click anywhere on the page to enable sound."
            });
            showToast("Failed to play alarm sound.", "warning");
        }

        // Auto-dismiss the test feedback banner after 8 seconds
        testTimerRef.current = setTimeout(() => {
            setTestAlarmFeedback(null);
            setIsTestingAudio(false);
        }, 8000);
    };

    const handleStopAudibleAlarm = () => {
        stopAlarmSound();
        setIsTestingAudio(false);
        if (testTimerRef.current) {
            clearTimeout(testTimerRef.current);
            testTimerRef.current = null;
        }
        setTestAlarmFeedback({
            status: "info",
            time: formatCurrentLocalTime(new Date()),
            message: "Test alarm sound stopped."
        });
        showToast("Alarm sound stopped.", "info");
        testTimerRef.current = setTimeout(() => {
            setTestAlarmFeedback(null);
        }, 3000);
    };

    if (loading) {
        return <LoadingState message="Loading your daily nutrition plan..." fullPage />;
    }

    // Robust multi-day resolution (supports nested days/dailyPlans and flat meals)
    const availableDays = getAvailableDays(activePlan);
    const dayMeals = getMealsForDay(activePlan, selectedDay);

    // Nutrition stats calculations
    const targetCalories = activePlan?.nutritionSummary?.estimatedCalories || 2000;
    const completedDayMeals = dayMeals.filter((m, idx) => {
        const sKey = getStableMealKey(selectedDay, m.mealType, m.title);
        const lKey = `d${selectedDay}_m${idx}`;
        return Boolean(completedMeals[sKey] || completedMeals[lKey]);
    });

    // Consumed calories: accurately calculated from MongoDB completions & verified meal logs
    const consumedCalories = completedDayMeals.reduce((sum, m) => {
        const sKey = getStableMealKey(selectedDay, m.mealType, m.title);
        const rec = completionRecords.find((c) => c.mealIdentifier === sKey && c.isCompleted);
        if (rec && typeof rec.caloriesConsumed === "number" && rec.caloriesConsumed > 0) {
            return sum + rec.caloriesConsumed;
        }
        const matchingLog = (todayMealLogs || []).find((l) =>
            (l.mealPlanMealId === m.title || l.mealType?.toLowerCase() === m.mealType?.toLowerCase()) &&
            l.recognitionStatus === "confirmed"
        );
        if (matchingLog && matchingLog.totalEstimatedCalories) {
            return sum + matchingLog.totalEstimatedCalories;
        }
        return sum + (m.estimatedCalories || 0);
    }, 0);

    const totalDayMealsCount = dayMeals.length;
    const completedCount = completedDayMeals.length;
    const adherencePercent = totalDayMealsCount > 0
        ? Math.round((completedCount / totalDayMealsCount) * 100)
        : 0;

    // Determine next upcoming meal based on active selected day, current local time, and completed status
    const nextMeal = determineNextUpcomingMeal(dayMeals, completedMeals, selectedDay, new Date());

    const alarmsEnabledInProfile = profile?.smartMealAlarms ?? pushStatus.smartMealAlarmsEnabled;
    const isPushConnected = pushStatus.isSubscribed && permission === "granted";

    return (
        <div className="dashboard-page">
            {/* Screen 1 Header */}
            <PageHeader
                title="AI Meal Planner & Daily Checklist"
                subtitle="Your active daily nutrition roadmap and meal execution log."
                badge={
                    activePlan ? (
                        <Badge variant="success" dot>Active Plan: {activePlan.name}</Badge>
                    ) : (
                        <Badge variant="warning" dot>No Active Plan</Badge>
                    )
                }
                action={
                    <div style={{ display: "flex", gap: "10px" }}>
                        <Button
                            variant="secondary"
                            icon="⚙️"
                            onClick={() => navigate("/meal-planner-builder")}
                        >
                            {activePlan ? "Customize Plan" : "Build Meal Plan"}
                        </Button>
                        <Button
                            variant="primary"
                            icon="📸"
                            onClick={() => navigate("/meal-analysis", {
                                state: {
                                    dayNumber: selectedDay,
                                    mealType: nextMeal?.mealType || "breakfast",
                                    mealTitle: nextMeal?.title || "",
                                    scheduledTime: nextMeal?.scheduledTime || "08:00",
                                    mealPlanId: activePlan?._id,
                                    mealPlanMealId: nextMeal?.title || null
                                }
                            })}
                        >
                            Log New Meal
                        </Button>
                    </div>
                }
            />

            {/* Notification Toast */}
            {toastMessage && (
                <div className={`dashboard-toast dashboard-toast--${toastType}`}>
                    <span>{toastType === "success" ? "✓" : toastType === "warning" ? "⚠️" : "ℹ️"}</span>
                    <span>{toastMessage}</span>
                </div>
            )}

            {/* Permission Prompt Modal */}
            {showPermissionModal && (
                <div className="alarm-modal-backdrop">
                    <div className="alarm-modal-card">
                        <div className="alarm-modal-icon">🔔</div>
                        <h3 className="alarm-modal-title">Enable Smart Meal Alarms</h3>
                        <p className="alarm-modal-description">
                            NutriLens can notify you directly on this device when it is time to log
                            breakfast, lunch, snack, or dinner based on your saved schedule.
                        </p>
                        <div className="alarm-modal-actions">
                            <Button
                                variant="secondary"
                                onClick={() => setShowPermissionModal(false)}
                                disabled={subscribing}
                            >
                                Not Now
                            </Button>
                            <Button
                                variant="primary"
                                onClick={handleEnablePush}
                                loading={subscribing}
                            >
                                Enable Notifications
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Nutrition Overview Stats */}
            <div className="dashboard-stats-grid">
                <Card
                    title="Daily Calorie Target"
                    icon="🔥"
                    variant="elevated"
                >
                    <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--color-primary-darker)", margin: "8px 0" }}>
                        {consumedCalories.toLocaleString()} <span style={{ fontSize: "1rem", color: "var(--color-text-secondary)", fontWeight: 500 }}>/ {targetCalories.toLocaleString()} kcal</span>
                    </div>
                    <ProgressBar
                        value={consumedCalories}
                        max={targetCalories}
                        color="primary"
                        showLabel
                        label={`${consumedCalories} / ${targetCalories} kcal logged`}
                    />
                </Card>

                <Card
                    title="Daily Plan Adherence"
                    icon="📊"
                    variant="elevated"
                >
                    <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--color-primary-darker)", margin: "8px 0" }}>
                        {adherencePercent}% <span style={{ fontSize: "1rem", color: "var(--color-primary)", fontWeight: 600 }}>
                            {adherencePercent >= 80 ? "Optimal" : adherencePercent > 0 ? "In Progress" : "Pending"}
                        </span>
                    </div>
                    <ProgressBar
                        value={adherencePercent}
                        max={100}
                        color={adherencePercent >= 80 ? "primary" : "blue"}
                        showLabel
                        label={`${completedDayMeals.length} of ${dayMeals.length} meals completed`}
                    />
                </Card>

                <Card
                    title="Smart Meal Alarms"
                    icon="🔔"
                    variant="subtle"
                >
                    {!pushSupported ? (
                        <div style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>
                            Your browser does not support Smart Meal Alarms. You can still use the in-app meal schedule.
                        </div>
                    ) : (
                        <>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "var(--color-text-main)" }}>
                                    Web Push:
                                </span>
                                {isPushConnected ? (
                                    <Badge variant="success" dot>Enabled</Badge>
                                ) : alarmsEnabledInProfile ? (
                                    <Badge variant="warning" dot>Permission Needed</Badge>
                                ) : (
                                    <Badge variant="neutral">Disabled</Badge>
                                )}
                            </div>

                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                                <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "var(--color-text-main)" }}>
                                    Audible Chime:
                                </span>
                                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                    <span style={{ fontSize: "0.82rem", fontWeight: 600, color: audioMuted ? "var(--color-text-secondary)" : "var(--color-primary-dark)" }}>
                                        {audioMuted ? "🔇 Muted" : "🔊 Active"}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleToggleAudio}
                                        style={{
                                            border: "1px solid var(--color-border)",
                                            background: "var(--color-surface)",
                                            borderRadius: "4px",
                                            padding: "2px 6px",
                                            fontSize: "0.75rem",
                                            cursor: "pointer"
                                        }}
                                        title={audioMuted ? "Unmute chime" : "Mute chime"}
                                    >
                                        {audioMuted ? "Unmute" : "Mute"}
                                    </button>
                                </div>
                            </div>

                            {nextMeal ? (
                                <div style={{ margin: "4px 0 10px", color: "var(--color-text-secondary)", fontSize: "0.88rem" }}>
                                    Next: <strong>{nextMeal.title} • {nextMeal.scheduledTime}</strong>
                                </div>
                            ) : totalDayMealsCount === 0 ? (
                                <div style={{ margin: "4px 0 10px", color: "var(--color-text-secondary)", fontSize: "0.88rem" }}>
                                    No scheduled meals for Day {selectedDay}.
                                </div>
                            ) : completedCount === totalDayMealsCount ? (
                                <div style={{ margin: "4px 0 10px", color: "var(--color-text-secondary)", fontSize: "0.88rem" }}>
                                    All {totalDayMealsCount} scheduled meals for Day {selectedDay} completed!
                                </div>
                            ) : (
                                <div style={{ margin: "4px 0 10px", color: "var(--color-text-secondary)", fontSize: "0.88rem" }}>
                                    Scheduled meal times for Day {selectedDay} have passed ({completedCount} of {totalDayMealsCount} completed).
                                </div>
                            )}

                            {/* Test Alarm Sound Feedback Banner */}
                            {testAlarmFeedback && (
                                <div
                                    className={`alarm-test-feedback-box ${testAlarmFeedback.status}`}
                                    role="status"
                                    aria-live="polite"
                                    style={{
                                        margin: "6px 0 10px",
                                        padding: "8px 12px",
                                        borderRadius: "var(--radius-md)",
                                        background: testAlarmFeedback.status === "success"
                                            ? "var(--color-primary-surface, #f0fdf4)"
                                            : testAlarmFeedback.status === "error"
                                            ? "#fef2f2"
                                            : "var(--color-surface-hover, #f8fafc)",
                                        border: `1px solid ${
                                            testAlarmFeedback.status === "success"
                                                ? "var(--color-primary-border, #bbf7d0)"
                                                : testAlarmFeedback.status === "error"
                                                ? "#fecaca"
                                                : "var(--color-border, #e2e8f0)"
                                        }`,
                                        fontSize: "0.85rem",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "3px"
                                    }}
                                >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <span style={{ fontWeight: 700, color: "var(--color-text-secondary)", fontSize: "0.78rem" }}>
                                            🕒 Current Time: <strong>{testAlarmFeedback.time}</strong>
                                        </span>
                                        <span style={{
                                            fontSize: "0.72rem",
                                            fontWeight: 700,
                                            textTransform: "uppercase",
                                            color: testAlarmFeedback.status === "success"
                                                ? "var(--color-primary-dark, #15803d)"
                                                : testAlarmFeedback.status === "error"
                                                ? "#b91c1c"
                                                : "var(--color-text-secondary)"
                                        }}>
                                            {testAlarmFeedback.status === "testing" ? "Testing..." : testAlarmFeedback.status === "success" ? "Working" : "Notice"}
                                        </span>
                                    </div>
                                    <div style={{
                                        fontWeight: 600,
                                        color: testAlarmFeedback.status === "success"
                                            ? "var(--color-primary-darker, #14532d)"
                                            : testAlarmFeedback.status === "error"
                                            ? "#991b1b"
                                            : "var(--color-text-primary)"
                                    }}>
                                        {testAlarmFeedback.status === "testing" ? "🔊 " : testAlarmFeedback.status === "success" ? "✓ " : "⚠️ "}
                                        {testAlarmFeedback.message}
                                    </div>
                                </div>
                            )}

                            {/* In-Card Sound Settings Options */}
                            {showSoundSettings && (
                                <div
                                    className="alarm-sound-options-panel"
                                    style={{
                                        marginTop: "4px",
                                        marginBottom: "10px",
                                        padding: "8px 12px",
                                        borderRadius: "var(--radius-md)",
                                        background: "var(--color-surface)",
                                        border: "1px solid var(--color-border)",
                                        fontSize: "0.83rem"
                                    }}
                                >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                                        <span style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
                                            Sound Options:
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleToggleAudio}
                                            style={{
                                                border: "1px solid var(--color-border)",
                                                background: audioMuted ? "var(--color-surface-hover)" : "var(--color-primary-surface)",
                                                color: audioMuted ? "var(--color-text-secondary)" : "var(--color-primary-dark)",
                                                borderRadius: "var(--radius-sm)",
                                                padding: "3px 8px",
                                                fontSize: "0.78rem",
                                                fontWeight: 600,
                                                cursor: "pointer"
                                            }}
                                        >
                                            {audioMuted ? "🔇 Unmute Chime" : "🔊 Chime Active (Mute)"}
                                        </button>
                                    </div>
                                    <p style={{ margin: 0, fontSize: "0.76rem", color: "var(--color-text-secondary)", lineHeight: 1.35 }}>
                                        NutriLens Web Audio plays native harmonic bell chimes when scheduled meal alarms arrive without requiring external audio downloads.
                                    </p>
                                </div>
                            )}

                            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "10px" }}>
                                {isTestingAudio ? (
                                    <Button
                                        variant="danger"
                                        size="sm"
                                        icon="⏹️"
                                        onClick={handleStopAudibleAlarm}
                                    >
                                        Stop Test Sound
                                    </Button>
                                ) : (
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        icon="🔊"
                                        onClick={handleTestAudibleAlarm}
                                    >
                                        Test Alarm Sound
                                    </Button>
                                )}
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    icon="🎛️"
                                    onClick={() => setShowSoundSettings((prev) => !prev)}
                                    title="Adjust alarm sound options directly in this card"
                                >
                                    {showSoundSettings ? "Hide Sound Options" : "Sound Options"}
                                </Button>
                                {!isPushConnected && (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        icon="🔔"
                                        onClick={() => setShowPermissionModal(true)}
                                    >
                                        Enable Push
                                    </Button>
                                )}
                                {isPushConnected && (
                                    <Button
                                        variant="subtle"
                                        size="sm"
                                        icon="⚡"
                                        onClick={handleSendTestNotification}
                                    >
                                        Send Push Test
                                    </Button>
                                )}
                                <Button
                                    variant="subtle"
                                    size="sm"
                                    onClick={() => navigate("/profile")}
                                    title="Open complete Nutrition Profile & Account Settings"
                                >
                                    Profile Settings 👤
                                </Button>
                            </div>
                        </>
                    )}
                </Card>
            </div>

            {/* Daily Meals Checklist Section */}
            {activePlan ? (
                <Card
                    title="Today's Meal Schedule"
                    subtitle={`Scheduled nutritional plan calibrated for ${profile?.dietaryPreference ? profile.dietaryPreference.toUpperCase() : "Omnivore"} diet`}
                    icon="📋"
                    action={
                        <Button
                            variant="subtle"
                            size="sm"
                            onClick={() => navigate("/meal-planner-builder")}
                        >
                            Edit Plan
                        </Button>
                    }
                >
                    {/* Day Navigation Tabs */}
                    {availableDays.length > 1 && (
                        <div className="dashboard-day-selector">
                            {availableDays.map((dayNum) => {
                                const dayMeal = activePlan?.meals?.find((m) => Number(m.dayNumber) === Number(dayNum));
                                const dayEntry = activePlan?.days?.find((d) => Number(d.dayNumber ?? d.day) === Number(dayNum))
                                    || activePlan?.dailyPlans?.find((d) => Number(d.dayNumber ?? d.day) === Number(dayNum));
                                const dayLabel = dayEntry?.dayName || dayMeal?.dayName || `Day ${dayNum}`;
                                return (
                                    <button
                                        key={dayNum}
                                        className={`dashboard-day-btn ${selectedDay === dayNum ? "active" : ""}`}
                                        onClick={() => {
                                            setSelectedDay(dayNum);
                                            setActivePlanDay(dayNum, activePlan?._id);
                                        }}
                                    >
                                        {dayLabel.toLowerCase().startsWith("day") ? dayLabel : `Day ${dayNum} • ${dayLabel}`}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* Meal Items List */}
                    <div className="dashboard-meals-list">
                        {dayMeals.length === 0 ? (
                            <div
                                className="dashboard-empty-day-state"
                                style={{
                                    padding: "36px 20px",
                                    textAlign: "center",
                                    background: "var(--color-surface)",
                                    borderRadius: "var(--radius-lg)",
                                    border: "1px dashed var(--color-border)",
                                    color: "var(--color-text-secondary)",
                                    margin: "12px 0"
                                }}
                            >
                                <div style={{ fontSize: "2.2rem", marginBottom: "8px" }}>📅</div>
                                <h4 style={{ margin: "0 0 6px 0", color: "var(--color-text-primary)", fontSize: "1.05rem" }}>
                                    No Scheduled Meals for Day {selectedDay}
                                </h4>
                                <p style={{ margin: "0 0 16px 0", fontSize: "0.88rem", maxWidth: "450px", marginLeft: "auto", marginRight: "auto" }}>
                                    No meal items are configured for Day {selectedDay} in this plan yet. NutriLens AI will never incorrectly repeat Day 1's meals for missing days.
                                </p>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    icon="⚙️"
                                    onClick={() => navigate("/meal-planner-builder")}
                                >
                                    Customize Day {selectedDay} Schedule
                                </Button>
                            </div>
                        ) : (
                            dayMeals.map((meal, idx) => {
                                const stableKey = getStableMealKey(selectedDay, meal.mealType, meal.title);
                                const legacyKey = `d${selectedDay}_m${idx}`;
                                const isDone = Boolean(completedMeals[stableKey] || completedMeals[legacyKey]);
                                const isUpdating = completingMealKey === stableKey;

                            return (
                                <div key={idx} className={`dashboard-meal-item ${isDone ? "completed" : ""}`}>
                                    <div className="dashboard-meal-header-row">
                                        <div className="dashboard-meal-info-left">
                                            <div className="dashboard-meal-icon-box">
                                                {MEAL_ICONS[meal.mealType] || "🥗"}
                                            </div>
                                            <div>
                                                <div className="dashboard-meal-meta">
                                                    <span className="dashboard-meal-type-label">{meal.mealType}</span>
                                                    <span className="dashboard-meal-time-tag">• {meal.scheduledTime}</span>
                                                </div>
                                                <h4 className="dashboard-meal-title">{meal.title}</h4>

                                                {/* Food items chips */}
                                                <ul className="dashboard-meal-foods">
                                                    {meal.foodItems?.map((item, fIdx) => (
                                                        <li key={fIdx} className="dashboard-food-chip">
                                                            {item.name} <strong>({item.estimatedPortion})</strong>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        </div>

                                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                            {isDone ? (
                                                <Badge variant="success">Completed</Badge>
                                            ) : (
                                                <Badge variant="neutral">Upcoming</Badge>
                                            )}
                                        </div>
                                    </div>

                                    {/* Footer row with macros & actions */}
                                    <div className="dashboard-meal-footer-row">
                                        <div className="dashboard-meal-macros">
                                            <span>Calories: <strong>{meal.estimatedCalories} kcal</strong></span>
                                            <span>Protein: <strong>{meal.estimatedProteinGrams}g</strong></span>
                                            <span>Carbs: <strong>{meal.estimatedCarbsGrams}g</strong></span>
                                            <span>Fats: <strong>{meal.estimatedFatsGrams}g</strong></span>
                                        </div>

                                        <div className="dashboard-meal-actions">
                                            <button
                                                className={`toggle-complete-btn ${isDone ? "active" : ""}`}
                                                onClick={() => handleToggleMealCompletion(meal, idx)}
                                                disabled={isUpdating}
                                                title={isDone ? "Click to mark as incomplete" : "Click to mark as done"}
                                            >
                                                {isUpdating ? "..." : isDone ? "✓ Completed" : "○ Mark Done"}
                                            </button>

                                            <Button
                                                variant="primary"
                                                size="sm"
                                                icon="📸"
                                                onClick={() => navigate("/meal-analysis", {
                                                    state: {
                                                        dayNumber: selectedDay,
                                                        mealTitle: meal.title,
                                                        mealType: meal.mealType,
                                                        scheduledTime: meal.scheduledTime,
                                                        mealPlanId: activePlan?._id,
                                                        mealPlanMealId: meal.title || meal._id || null
                                                    }
                                                })}
                                            >
                                                Log Photo
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            );
                        }))}
                    </div>
                </Card>
            ) : (
                <Card variant="elevated">
                    <EmptyState
                        icon="🥗"
                        title="No Active Meal Plan Found"
                        description="You haven't generated a personalized meal plan yet. Use your saved nutrition profile to create a balanced, calibrated 7 or 14-day schedule."
                        action={
                            <Button
                                variant="primary"
                                icon="✨"
                                size="lg"
                                onClick={() => navigate("/meal-planner-builder")}
                            >
                                Build My First Meal Plan
                            </Button>
                        }
                    />
                </Card>
            )}
        </div>
    );
}

export default Dashboard;