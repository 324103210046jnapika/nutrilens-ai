import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    subscribeToAlarms,
    dismissAlarm,
    snoozeAlarm,
    isAudioMuted,
    setAudioMuted
} from "../../utils/mealAlarmScheduler";
import { stopAlarmSound, startAlarmSound, unlockAudio } from "../../utils/alarmAudio";
import "./MealAlarmModal.css";

const MEAL_ICONS = {
    breakfast: "🌅",
    lunch: "☀️",
    snack: "🍎",
    dinner: "🌙"
};

const MealAlarmModal = () => {
    const navigate = useNavigate();
    const [alarm, setAlarm] = useState(null);
    const [muted, setMuted] = useState(isAudioMuted());

    useEffect(() => {
        const unsubscribe = subscribeToAlarms((currentAlarm) => {
            setAlarm(currentAlarm);
        });
        return () => unsubscribe();
    }, []);

    if (!alarm) return null;

    const mealType = alarm.mealType || "meal";
    const mealIcon = MEAL_ICONS[mealType] || "🔔";

    const handleDismiss = () => {
        dismissAlarm();
    };

    const handleSnooze = () => {
        snoozeAlarm(5);
    };

    const handleLogMeal = () => {
        const targetMealType = alarm.mealType;
        const targetTime = alarm.scheduledTime;
        dismissAlarm();
        navigate("/meal-analysis", {
            state: {
                mealType: targetMealType,
                scheduledTime: targetTime
            }
        });
    };

    const handleToggleMute = async () => {
        const nextState = !muted;
        setMuted(nextState);
        setAudioMuted(nextState);

        if (nextState) {
            stopAlarmSound();
        } else {
            await unlockAudio();
            await startAlarmSound();
        }
    };

    return (
        <div className="meal-alarm-overlay" role="dialog" aria-modal="true" aria-labelledby="meal-alarm-heading">
            <div className="meal-alarm-backdrop" onClick={handleDismiss} />
            <div className="meal-alarm-card">
                <div className="meal-alarm-header">
                    <div className="meal-alarm-bell-wrap">
                        <span className="meal-alarm-bell-icon">🔔</span>
                        <span className="meal-alarm-bell-ping" />
                    </div>
                    <div className="meal-alarm-headings">
                        <div className="meal-alarm-badge-row">
                            {alarm.isTest ? (
                                <span className="meal-alarm-tag">
                                    🔊 ALARM SOUND TEST
                                </span>
                            ) : (
                                <span className="meal-alarm-tag">
                                    {mealIcon} {mealType.toUpperCase()} ALARM
                                </span>
                            )}
                            {alarm.isTest && (
                                <span className="meal-alarm-test-badge">Audio Preview</span>
                            )}
                        </div>
                        <h2 id="meal-alarm-heading" className="meal-alarm-title">
                            {alarm.isTest ? "Alarm Sound Test 🔔" : alarm.mealTitle}
                        </h2>
                        <div className="meal-alarm-subtitle">
                            {alarm.isTest ? (
                                <>Testing audible alarm chime • Current time: <strong>{alarm.scheduledTimeDisplay || alarm.scheduledTime}</strong></>
                            ) : (
                                <>Scheduled for <strong>{alarm.scheduledTimeDisplay || alarm.scheduledTime}</strong> • Time to log and verify your plate!</>
                            )}
                        </div>
                    </div>
                </div>

                <div className="meal-alarm-audio-status-row">
                    <span className="meal-alarm-chime-info">
                        {muted ? "🔇 Audio Chime Muted" : "🔊 Audio Chime Playing"}
                    </span>
                    <button
                        type="button"
                        className="meal-alarm-mute-btn"
                        onClick={handleToggleMute}
                        title={muted ? "Unmute chime" : "Mute chime"}
                    >
                        {muted ? "Unmute Sound 🔔" : "Mute Sound 🔇"}
                    </button>
                </div>

                <div className="meal-alarm-actions">
                    {!alarm.isTest && (
                        <>
                            <button
                                type="button"
                                className="alarm-btn-action primary"
                                onClick={handleLogMeal}
                            >
                                📸 Log Meal Photo
                            </button>
                            <button
                                type="button"
                                className="alarm-btn-action snooze"
                                onClick={handleSnooze}
                            >
                                ⏰ Snooze 5 Min
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        className="alarm-btn-action dismiss"
                        onClick={handleDismiss}
                    >
                        {alarm.isTest ? "✕ Close Sound Test" : "✕ Stop Alarm"}
                    </button>
                </div>

                <div className="meal-alarm-disclaimer">
                    <span>💡 <strong>Audio Note:</strong> Web Audio sounds while this NutriLens tab is open. If background sound was restricted by browser autoplay, clicking any button above enables playback.</span>
                </div>
            </div>
        </div>
    );
};

export default MealAlarmModal;
