import React, { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import MealAlarmModal from "../common/MealAlarmModal";
import { startAlarmScheduler, stopAlarmScheduler } from "../../utils/mealAlarmScheduler";
import { getNutritionProfile } from "../../api/profileApi";
import { getActiveMealPlan } from "../../api/mealPlanApi";
import { unlockAudio } from "../../utils/alarmAudio";
import "./layout.css";

const AppLayout = ({ children }) => {
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        // Start background meal alarm scheduler for logged-in user
        startAlarmScheduler(async () => {
            try {
                const [profileRes, planRes] = await Promise.allSettled([
                    getNutritionProfile(),
                    getActiveMealPlan()
                ]);
                const profile = profileRes.status === "fulfilled" ? profileRes.value?.profile : null;
                const activePlan = planRes.status === "fulfilled" ? planRes.value?.mealPlan : null;
                return { profile, activePlan };
            } catch (e) {
                return null;
            }
        });

        // Global user interaction listener to unlock audio autoplay
        const handleUserGesture = () => {
            unlockAudio().catch(() => {});
            window.removeEventListener("click", handleUserGesture);
            window.removeEventListener("keydown", handleUserGesture);
            window.removeEventListener("touchstart", handleUserGesture);
        };

        window.addEventListener("click", handleUserGesture, { once: true });
        window.addEventListener("keydown", handleUserGesture, { once: true });
        window.addEventListener("touchstart", handleUserGesture, { once: true });

        return () => {
            stopAlarmScheduler();
            window.removeEventListener("click", handleUserGesture);
            window.removeEventListener("keydown", handleUserGesture);
            window.removeEventListener("touchstart", handleUserGesture);
        };
    }, []);

    return (
        <div
            className="app-layout"
            style={{
                backgroundImage: 'url("/images/nutrilens-background.png")'
            }}
        >
            {/* Audible & Visual Meal Alarm Modal */}
            <MealAlarmModal />

            {/* Sidebar Navigation */}
            <Sidebar
                mobileOpen={mobileOpen}
                onClose={() => setMobileOpen(false)}
            />

            {/* Main Application Shell */}
            <div className="app-main-wrapper">
                <Header onMenuClick={() => setMobileOpen(true)} />
                <main className="app-content-container">
                    {children || <Outlet />}
                </main>
            </div>
        </div>
    );
};

export default AppLayout;
