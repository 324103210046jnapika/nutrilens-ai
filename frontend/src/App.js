import React from "react";
import {
    BrowserRouter,
    Routes,
    Route,
    Navigate
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/guards/ProtectedRoute";
import AppLayout from "./components/layout/AppLayout";

// Auth Pages
import Register from "./pages/Register";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";

// NutriLens 7 Major Application Screens
import Dashboard from "./pages/Dashboard";                     // Screen 1: AI Meal Planner + Daily Checklist
import MealAnalysisPage from "./pages/MealAnalysisPage";       // Screen 2: Meal Capture + AI Food Recognition
import MealChecklistPage from "./pages/MealChecklistPage";     // Screen 3: Planned vs Actual + Nutrition Analysis
import AICoachPage from "./pages/AICoachPage";                 // Screen 4: AI Nutrition Coach + 7/14-Day Insights
import MealPlanBuilderPage from "./pages/MealPlanBuilderPage"; // Screen 5: Personalized Meal Plan Builder
import ProfilePage from "./pages/ProfilePage";                 // Screen 6: Nutrition Profile + Preferences
import NutritionInsightsPage from "./pages/NutritionInsightsPage"; // Screen 7: Nutrition Insights / Progress & Trends

// Root redirection helper
function RootRedirect() {
    const { token, loading } = useAuth();

    if (loading) {
        return null;
    }

    return token ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />;
}

function AppRoutes() {
    return (
        <Routes>
            {/* Root smart redirect */}
            <Route path="/" element={<RootRedirect />} />

            {/* Public Authentication Pages */}
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />

            {/* Authenticated NutriLens Application Shell & 7 Major Screens */}
            <Route
                element={
                    <ProtectedRoute>
                        <AppLayout />
                    </ProtectedRoute>
                }
            >
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/meal-analysis" element={<MealAnalysisPage />} />
                <Route path="/meal-checklist" element={<MealChecklistPage />} />
                <Route path="/ai-coach" element={<AICoachPage />} />
                <Route path="/meal-planner-builder" element={<MealPlanBuilderPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/nutrition-insights" element={<NutritionInsightsPage />} />
            </Route>

            {/* Fallback Catch-all Route */}
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <AppRoutes />
            </BrowserRouter>
        </AuthProvider>
    );
}

export default App;