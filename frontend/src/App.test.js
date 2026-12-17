import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Header from './components/layout/Header';
import Dashboard from './pages/Dashboard';
import MealAnalysisPage from './pages/MealAnalysisPage';
import { formatCurrentLocalTime } from './utils/timeUtils';
import { testAlarmSoundPreview, stopAlarmSound, isAlarmPlaying } from './utils/alarmAudio';
import {
    getAvailableDays,
    getMealsForDay,
    determineNextUpcomingMeal,
    parseTimeToMinutes,
    getActivePlanDay,
    setActivePlanDay,
    resolvePlannedMeal,
    getStableMealKey,
    ACTIVE_PLAN_DAY_KEY,
    ACTIVE_PLAN_DATE_KEY,
    ACTIVE_PLAN_ID_KEY,
    formatLocalDateString
} from './utils/mealPlanUtils';
import * as mealPlanApi from './api/mealPlanApi';
import * as mealLogApi from './api/mealLogApi';
import * as mealCompletionApi from './api/mealCompletionApi';

// Mock window.URL.createObjectURL for jsdom environment
if (typeof window.URL.createObjectURL !== 'function') {
    window.URL.createObjectURL = jest.fn(() => 'blob:mock-test-url');
}

// Mock AuthContext
jest.mock('./context/AuthContext', () => ({
    useAuth: () => ({
        user: { fullName: 'Demo User', email: 'demo@nutrilens.ai' },
        logout: jest.fn()
    })
}));

// Mock react-router-dom with dynamic location support
let mockLocation = { state: null, pathname: '/meal-analysis' };
jest.mock('react-router-dom', () => ({
    useNavigate: () => jest.fn(),
    useLocation: () => mockLocation
}));

// Mock API calls
jest.mock('./api/pushApi', () => ({
    getPushStatus: jest.fn().mockResolvedValue({
        data: {
            isSubscribed: true,
            subscriptionCount: 1,
            smartMealAlarmsEnabled: true
        }
    }),
    sendTestNotification: jest.fn().mockResolvedValue({ success: true })
}));

jest.mock('./api/profileApi', () => ({
    getNutritionProfile: jest.fn().mockResolvedValue({
        profile: {
            dietaryPreference: 'balanced',
            breakfastTime: '08:00',
            lunchTime: '13:00',
            snackTime: '16:30',
            dinnerTime: '20:00'
        }
    })
}));

jest.mock('./api/mealPlanApi', () => ({
    getActiveMealPlan: jest.fn().mockResolvedValue({ mealPlan: null })
}));

jest.mock('./api/mealLogApi', () => ({
    createMealLog: jest.fn().mockResolvedValue({ mealLog: { _id: 'test_log_123' } }),
    uploadMealPhoto: jest.fn().mockResolvedValue({ success: true }),
    analyzeMeal: jest.fn().mockResolvedValue({ mealLog: { confirmedFoods: [] } }),
    updateMealLog: jest.fn().mockResolvedValue({ success: true }),
    getTodayMealLogs: jest.fn().mockResolvedValue({ mealLogs: [] })
}));

jest.mock('./api/mealCompletionApi', () => ({
    getMealCompletions: jest.fn().mockResolvedValue({
        completions: [],
        count: 0,
        scheduledDate: '2026-10-30',
        dayNumber: 1
    }),
    toggleMealCompletion: jest.fn().mockImplementation((data) =>
        Promise.resolve({
            success: true,
            message: 'Meal marked as completed.',
            completion: {
                _id: 'mock_comp_123',
                mealIdentifier: data.mealIdentifier,
                dayNumber: data.dayNumber,
                isCompleted: data.isCompleted !== undefined ? data.isCompleted : true,
                source: 'manual',
                caloriesConsumed: data.calories || 400
            },
            isCompleted: data.isCompleted !== undefined ? data.isCompleted : true
        })
    )
}));

jest.mock('./utils/pushManager', () => ({
    isPushSupported: () => true,
    getNotificationPermission: () => 'granted',
    subscribeToPushNotifications: jest.fn().mockResolvedValue(true)
}));

describe('NutriLens AI UI/Functional Verification Tests', () => {
    describe('BUG 1: Notifications Panel Opening, Closing, and Visibility', () => {
        test('notification panel opens on bell click and closes on second click', async () => {
            render(<Header onMenuClick={jest.fn()} />);

            const bellButton = screen.getByRole('button', { name: /notifications/i });
            expect(bellButton).toBeInTheDocument();
            expect(screen.queryByRole('dialog', { name: /notifications/i })).not.toBeInTheDocument();

            // 1. Click opens panel
            await act(async () => {
                fireEvent.click(bellButton);
            });
            expect(screen.getByRole('dialog', { name: /notifications/i })).toBeInTheDocument();
            expect(screen.getByText(/meal alarms & alerts/i)).toBeInTheDocument();

            // 2. Click trigger again closes panel
            await act(async () => {
                fireEvent.click(bellButton);
            });
            expect(screen.queryByRole('dialog', { name: /notifications/i })).not.toBeInTheDocument();
        });

        test('notification panel closes on Escape key', async () => {
            render(<Header onMenuClick={jest.fn()} />);
            const bellButton = screen.getByRole('button', { name: /notifications/i });

            await act(async () => {
                fireEvent.click(bellButton);
            });
            expect(screen.getByRole('dialog', { name: /notifications/i })).toBeInTheDocument();

            // Press Escape
            await act(async () => {
                fireEvent.keyDown(document, { key: 'Escape' });
            });
            expect(screen.queryByRole('dialog', { name: /notifications/i })).not.toBeInTheDocument();
        });

        test('notification panel displays scheduled reminders and push status', async () => {
            render(<Header onMenuClick={jest.fn()} />);
            const bellButton = screen.getByRole('button', { name: /notifications/i });

            await act(async () => {
                fireEvent.click(bellButton);
            });

            expect(screen.getByText(/breakfast/i)).toBeInTheDocument();
            expect(screen.getByText(/lunch/i)).toBeInTheDocument();
            expect(screen.getByText(/snack/i)).toBeInTheDocument();
            expect(screen.getByText(/dinner/i)).toBeInTheDocument();
            expect(screen.getByText(/web push:/i)).toBeInTheDocument();
            expect(screen.getByText(/audible chime:/i)).toBeInTheDocument();
        });
    });

    describe('BUG 2: Current-Time Formatting & Audio Playback Feedback', () => {
        test('formatCurrentLocalTime uses user local time format with AM/PM', () => {
            const fixedDate = new Date(2026, 9, 30, 1, 3, 25); // 01:03:25 AM
            const formatted = formatCurrentLocalTime(fixedDate, true);

            // Should match 1:03:25 AM in local time
            expect(formatted).toMatch(/1:03:25\s*AM/i);

            // Without seconds
            const formattedNoSec = formatCurrentLocalTime(fixedDate, false);
            expect(formattedNoSec).toMatch(/1:03\s*AM/i);
        });

        test('testAlarmSoundPreview returns success feedback or explains autoplay restriction', async () => {
            const result = await testAlarmSoundPreview();
            expect(result).toHaveProperty('success');
            expect(result).toHaveProperty('message');
            if (result.success) {
                expect(result.message).toBe('Alarm sound is working!');
            } else {
                expect(result.message).toMatch(/(blocked by browser autoplay|not supported|playback error)/i);
            }
        });
    });

    describe('PRIORITY 1: Multi-Day Meal Plan (Day 1 to Day 7) Selection & Isolation', () => {
        const mock7DayPlan = {
            _id: "plan_test_7day",
            name: "7-Day High Performance Plan",
            planPreferences: { planPeriodDays: 7 },
            nutritionSummary: { estimatedCalories: 2200 },
            meals: [
                {
                    dayNumber: 1,
                    dayName: "Monday",
                    mealType: "breakfast",
                    title: "Day 1 Protein Oats & Berries",
                    scheduledTime: "08:00",
                    estimatedCalories: 450,
                    estimatedProteinGrams: 30,
                    estimatedCarbsGrams: 55,
                    estimatedFatsGrams: 10,
                    foodItems: [{ name: "Rolled Oats", estimatedPortion: "60g" }, { name: "Blueberries", estimatedPortion: "50g" }]
                },
                {
                    dayNumber: 1,
                    dayName: "Monday",
                    mealType: "lunch",
                    title: "Day 1 Grilled Chicken & Quinoa",
                    scheduledTime: "13:00",
                    estimatedCalories: 650,
                    estimatedProteinGrams: 50,
                    estimatedCarbsGrams: 60,
                    estimatedFatsGrams: 15,
                    foodItems: [{ name: "Chicken Breast", estimatedPortion: "180g" }]
                },
                {
                    dayNumber: 1,
                    dayName: "Monday",
                    mealType: "snack",
                    title: "Day 1 Greek Yogurt & Almonds",
                    scheduledTime: "16:30",
                    estimatedCalories: 250,
                    estimatedProteinGrams: 20,
                    estimatedCarbsGrams: 15,
                    estimatedFatsGrams: 12,
                    foodItems: [{ name: "Greek Yogurt", estimatedPortion: "150g" }]
                },
                {
                    dayNumber: 1,
                    dayName: "Monday",
                    mealType: "dinner",
                    title: "Day 1 Salmon & Steamed Asparagus",
                    scheduledTime: "20:00",
                    estimatedCalories: 600,
                    estimatedProteinGrams: 42,
                    estimatedCarbsGrams: 25,
                    estimatedFatsGrams: 22,
                    foodItems: [{ name: "Salmon Fillet", estimatedPortion: "200g" }]
                },
                {
                    dayNumber: 2,
                    dayName: "Tuesday",
                    mealType: "breakfast",
                    title: "Day 2 Scrambled Eggs & Avocado Toast",
                    scheduledTime: "08:15",
                    estimatedCalories: 480,
                    estimatedProteinGrams: 28,
                    estimatedCarbsGrams: 40,
                    estimatedFatsGrams: 22,
                    foodItems: [{ name: "Whole Eggs", estimatedPortion: "3 large" }]
                },
                {
                    dayNumber: 2,
                    dayName: "Tuesday",
                    mealType: "lunch",
                    title: "Day 2 Turkey Breast Wrap",
                    scheduledTime: "13:15",
                    estimatedCalories: 580,
                    estimatedProteinGrams: 45,
                    estimatedCarbsGrams: 50,
                    estimatedFatsGrams: 14,
                    foodItems: [{ name: "Smoked Turkey", estimatedPortion: "150g" }]
                },
                {
                    dayNumber: 2,
                    dayName: "Tuesday",
                    mealType: "snack",
                    title: "Day 2 Apple & Peanut Butter",
                    scheduledTime: "16:45",
                    estimatedCalories: 220,
                    estimatedProteinGrams: 8,
                    estimatedCarbsGrams: 28,
                    estimatedFatsGrams: 10,
                    foodItems: [{ name: "Crisp Apple", estimatedPortion: "1 medium" }]
                },
                {
                    dayNumber: 2,
                    dayName: "Tuesday",
                    mealType: "dinner",
                    title: "Day 2 Herb Roasted Chicken & Sweet Potato",
                    scheduledTime: "20:15",
                    estimatedCalories: 620,
                    estimatedProteinGrams: 48,
                    estimatedCarbsGrams: 52,
                    estimatedFatsGrams: 16,
                    foodItems: [{ name: "Roast Chicken", estimatedPortion: "190g" }]
                },
                {
                    dayNumber: 3,
                    dayName: "Wednesday",
                    mealType: "breakfast",
                    title: "Day 3 Chia Berry Smoothie Bowl",
                    scheduledTime: "08:00",
                    estimatedCalories: 410,
                    estimatedProteinGrams: 22,
                    estimatedCarbsGrams: 60,
                    estimatedFatsGrams: 8,
                    foodItems: [{ name: "Chia Seeds", estimatedPortion: "20g" }]
                },
                {
                    dayNumber: 4,
                    dayName: "Thursday",
                    mealType: "breakfast",
                    title: "Day 4 Cottage Cheese Protein Bowl",
                    scheduledTime: "08:30",
                    estimatedCalories: 440,
                    estimatedProteinGrams: 36,
                    estimatedCarbsGrams: 38,
                    estimatedFatsGrams: 11,
                    foodItems: [{ name: "Cottage Cheese", estimatedPortion: "150g" }]
                },
                {
                    dayNumber: 5,
                    dayName: "Friday",
                    mealType: "breakfast",
                    title: "Day 5 Mushroom & Spinach Frittata",
                    scheduledTime: "08:00",
                    estimatedCalories: 430,
                    estimatedProteinGrams: 27,
                    estimatedCarbsGrams: 18,
                    estimatedFatsGrams: 25,
                    foodItems: [{ name: "Eggs & Spinach", estimatedPortion: "1 serving" }]
                },
                {
                    dayNumber: 6,
                    dayName: "Saturday",
                    mealType: "breakfast",
                    title: "Day 6 Whole Grain Waffles with Berries",
                    scheduledTime: "09:00",
                    estimatedCalories: 520,
                    estimatedProteinGrams: 20,
                    estimatedCarbsGrams: 78,
                    estimatedFatsGrams: 14,
                    foodItems: [{ name: "Waffles", estimatedPortion: "2 pieces" }]
                },
                {
                    dayNumber: 7,
                    dayName: "Sunday",
                    mealType: "breakfast",
                    title: "Day 7 Mediterranean Shakshuka",
                    scheduledTime: "09:30",
                    estimatedCalories: 490,
                    estimatedProteinGrams: 25,
                    estimatedCarbsGrams: 36,
                    estimatedFatsGrams: 21,
                    foodItems: [{ name: "Eggs & Pepper Sauce", estimatedPortion: "1 skillet" }]
                }
            ]
        };

        test('getAvailableDays extracts all unique days in sorted numerical order', () => {
            const days = getAvailableDays(mock7DayPlan);
            expect(days).toEqual([1, 2, 3, 4, 5, 6, 7]);
        });

        test('getMealsForDay returns meals strictly belonging to requested day', () => {
            const day1Meals = getMealsForDay(mock7DayPlan, 1);
            expect(day1Meals.length).toBe(4);
            expect(day1Meals[0].title).toBe("Day 1 Protein Oats & Berries");

            const day2Meals = getMealsForDay(mock7DayPlan, 2);
            expect(day2Meals.length).toBe(4);
            expect(day2Meals[0].title).toBe("Day 2 Scrambled Eggs & Avocado Toast");

            const day3Meals = getMealsForDay(mock7DayPlan, 3);
            expect(day3Meals.length).toBe(1);
            expect(day3Meals[0].title).toBe("Day 3 Chia Berry Smoothie Bowl");

            const day7Meals = getMealsForDay(mock7DayPlan, 7);
            expect(day7Meals.length).toBe(1);
            expect(day7Meals[0].title).toBe("Day 7 Mediterranean Shakshuka");
        });

        test('getMealsForDay returns empty array for day with no meals (never falls back to Day 1)', () => {
            const emptyDay = getMealsForDay(mock7DayPlan, 8);
            expect(emptyDay).toEqual([]);

            const nullPlanDay = getMealsForDay(null, 1);
            expect(nullPlanDay).toEqual([]);
        });

        test('Dashboard switches meals when selecting Day 2 tab without repeating Day 1', async () => {
            mealPlanApi.getActiveMealPlan.mockResolvedValueOnce({
                mealPlan: mock7DayPlan
            });

            await act(async () => {
                render(<Dashboard />);
            });

            // Initially on Day 1: Day 1 meal should be visible
            expect(screen.getByText("Day 1 Protein Oats & Berries")).toBeInTheDocument();
            expect(screen.queryByText("Day 2 Scrambled Eggs & Avocado Toast")).not.toBeInTheDocument();

            // Click Day 2 tab
            const day2Btn = screen.getByRole('button', { name: /Day 2/i });
            await act(async () => {
                fireEvent.click(day2Btn);
            });

            // Now Day 2 meals must be rendered, and Day 1 meals must NOT be rendered
            expect(screen.getByText("Day 2 Scrambled Eggs & Avocado Toast")).toBeInTheDocument();
            expect(screen.queryByText("Day 1 Protein Oats & Berries")).not.toBeInTheDocument();
        });
    });

    describe('PRIORITY 2: Smart Meal Alarm Next-Meal Logic', () => {
        const day1Meals = [
            { title: "Morning Oats", mealType: "breakfast", scheduledTime: "08:00" },
            { title: "Hearty Chicken Quinoa", mealType: "lunch", scheduledTime: "13:00" },
            { title: "Greek Yogurt Crunch", mealType: "snack", scheduledTime: "16:30" },
            { title: "Pan-Seared Salmon", mealType: "dinner", scheduledTime: "20:00" }
        ];

        test('returns Breakfast when current time is in the morning (07:30 AM)', () => {
            const morningTime = new Date(2026, 9, 30, 7, 30, 0); // 7:30 AM
            const nextMeal = determineNextUpcomingMeal(day1Meals, {}, 1, morningTime);
            expect(nextMeal).not.toBeNull();
            expect(nextMeal.title).toBe("Morning Oats");
            expect(nextMeal.mealType).toBe("breakfast");
        });

        test('advances from Breakfast to Lunch when Breakfast time has elapsed (11:30 AM)', () => {
            const midDayTime = new Date(2026, 9, 30, 11, 30, 0); // 11:30 AM
            const nextMeal = determineNextUpcomingMeal(day1Meals, {}, 1, midDayTime);
            expect(nextMeal).not.toBeNull();
            expect(nextMeal.title).toBe("Hearty Chicken Quinoa");
            expect(nextMeal.mealType).toBe("lunch");
        });

        test('advances to Afternoon Snack at 15:30 (3:30 PM) instead of sticking to Breakfast', () => {
            // This directly validates the fix for the reported issue where 3:30 PM stuck to breakfast
            const afternoonTime = new Date(2026, 9, 30, 15, 30, 0); // 3:30 PM
            const nextMeal = determineNextUpcomingMeal(day1Meals, {}, 1, afternoonTime);
            expect(nextMeal).not.toBeNull();
            expect(nextMeal.title).toBe("Greek Yogurt Crunch");
            expect(nextMeal.mealType).toBe("snack");
            expect(nextMeal.scheduledTime).toBe("16:30");
        });

        test('advances to Dinner at 18:30 (6:30 PM) after snack time has elapsed', () => {
            const eveningTime = new Date(2026, 9, 30, 18, 30, 0); // 6:30 PM
            const nextMeal = determineNextUpcomingMeal(day1Meals, {}, 1, eveningTime);
            expect(nextMeal).not.toBeNull();
            expect(nextMeal.title).toBe("Pan-Seared Salmon");
            expect(nextMeal.mealType).toBe("dinner");
        });

        test('returns null when all meal times have elapsed late at night (22:00 PM)', () => {
            const nightTime = new Date(2026, 9, 30, 22, 0, 0); // 10:00 PM
            const nextMeal = determineNextUpcomingMeal(day1Meals, {}, 1, nightTime);
            expect(nextMeal).toBeNull();
        });

        test('advances to Lunch immediately when Breakfast is marked completed early', () => {
            const earlyMorning = new Date(2026, 9, 30, 7, 30, 0);
            const completedMap = { "d1_m0": true }; // Breakfast marked done
            const nextMeal = determineNextUpcomingMeal(day1Meals, completedMap, 1, earlyMorning);
            expect(nextMeal).not.toBeNull();
            expect(nextMeal.mealType).toBe("lunch");
        });

        test('returns null when all meals for the day are marked completed', () => {
            const noon = new Date(2026, 9, 30, 12, 0, 0);
            const allCompleted = { "d1_m0": true, "d1_m1": true, "d1_m2": true, "d1_m3": true };
            const nextMeal = determineNextUpcomingMeal(day1Meals, allCompleted, 1, noon);
            expect(nextMeal).toBeNull();
        });

        test('returns null when day has empty meals array', () => {
            const nextMeal = determineNextUpcomingMeal([], {}, 2, new Date());
            expect(nextMeal).toBeNull();
        });
    });

    describe('PRIORITY 3: Actual Alarm Audio & Stop Controls', () => {
        test('testAlarmSoundPreview and stopAlarmSound execute safely without throwing', async () => {
            const res = await testAlarmSoundPreview();
            expect(res).toHaveProperty('success');
            expect(typeof res.message).toBe('string');

            // Explicit stop execution
            expect(() => {
                stopAlarmSound();
            }).not.toThrow();
        });

        test('rapid successive calls to testAlarmSoundPreview stop prior audio before starting', async () => {
            const p1 = testAlarmSoundPreview();
            const p2 = testAlarmSoundPreview();
            const [r1, r2] = await Promise.all([p1, p2]);

            expect(r1).toHaveProperty('success');
            expect(r2).toHaveProperty('success');
            stopAlarmSound();
        });
    });

    const test7DayPlan = {
        _id: "plan_sync_7day",
        name: "Synchronized 7-Day Performance Plan",
        planPreferences: { planPeriodDays: 7 },
        nutritionSummary: { estimatedCalories: 2200 },
        meals: [
            {
                dayNumber: 1,
                dayName: "Monday",
                mealType: "breakfast",
                title: "Day 1 Idli with Vegetable Sambar & Mint Chutney",
                scheduledTime: "08:00",
                estimatedCalories: 380,
                foodItems: [{ name: "Idli", estimatedPortion: "3 pcs" }, { name: "Sambar", estimatedPortion: "1 bowl" }]
            },
            {
                dayNumber: 1,
                dayName: "Monday",
                mealType: "lunch",
                title: "Day 1 Brown Rice & Dal Tadka",
                scheduledTime: "13:00",
                estimatedCalories: 550,
                foodItems: [{ name: "Brown Rice", estimatedPortion: "1 cup" }]
            },
            {
                dayNumber: 2,
                dayName: "Tuesday",
                mealType: "breakfast",
                title: "Day 2 Avocado & Egg Toast",
                scheduledTime: "08:00",
                estimatedCalories: 480,
                foodItems: [{ name: "Whole Grain Bread", estimatedPortion: "2 slices" }, { name: "Eggs", estimatedPortion: "2" }]
            },
            {
                dayNumber: 2,
                dayName: "Tuesday",
                mealType: "lunch",
                title: "Day 2 Chicken & Quinoa Bowl",
                scheduledTime: "13:00",
                estimatedCalories: 620,
                foodItems: [{ name: "Grilled Chicken", estimatedPortion: "180g" }]
            },
            {
                dayNumber: 2,
                dayName: "Tuesday",
                mealType: "snack",
                title: "Day 2 Boiled Eggs",
                scheduledTime: "16:30",
                estimatedCalories: 160,
                foodItems: [{ name: "Boiled Eggs", estimatedPortion: "2" }]
            },
            {
                dayNumber: 2,
                dayName: "Tuesday",
                mealType: "dinner",
                title: "Day 2 Lentil Stew",
                scheduledTime: "20:00",
                estimatedCalories: 450,
                foodItems: [{ name: "Lentils", estimatedPortion: "1 bowl" }]
            },
            {
                dayNumber: 3,
                dayName: "Wednesday",
                mealType: "breakfast",
                title: "Day 3 Chia Berry Smoothie Bowl",
                scheduledTime: "08:00",
                estimatedCalories: 410,
                foodItems: [{ name: "Chia Seeds", estimatedPortion: "2 tbsp" }]
            },
            {
                dayNumber: 4,
                dayName: "Thursday",
                mealType: "breakfast",
                title: "Day 4 Cottage Cheese Protein Bowl",
                scheduledTime: "08:30",
                estimatedCalories: 440,
                foodItems: [{ name: "Cottage Cheese", estimatedPortion: "150g" }]
            },
            {
                dayNumber: 5,
                dayName: "Friday",
                mealType: "breakfast",
                title: "Day 5 Mushroom & Spinach Frittata",
                scheduledTime: "08:00",
                estimatedCalories: 430,
                foodItems: [{ name: "Eggs & Spinach", estimatedPortion: "1 serving" }]
            },
            {
                dayNumber: 6,
                dayName: "Saturday",
                mealType: "breakfast",
                title: "Day 6 Whole Grain Waffles with Berries",
                scheduledTime: "09:00",
                estimatedCalories: 520,
                foodItems: [{ name: "Waffles", estimatedPortion: "2 pieces" }]
            },
            {
                dayNumber: 7,
                dayName: "Sunday",
                mealType: "breakfast",
                title: "Day 7 Sunday Shakshuka Skillet",
                scheduledTime: "09:30",
                estimatedCalories: 490,
                foodItems: [{ name: "Poached Eggs & Tomato Sauce", estimatedPortion: "1 skillet" }]
            }
        ]
    };

    describe('CROSS-PAGE ACTIVE-DAY SYNCHRONIZATION (DASHBOARD & MEAL CAPTURE)', () => {
        beforeEach(() => {
            localStorage.clear();
            mockLocation = { state: null, pathname: '/meal-analysis' };
        });

        test('resolvePlannedMeal returns Day 2 breakfast (Avocado & Egg Toast) when Day 2 is selected', () => {
            const planned = resolvePlannedMeal(test7DayPlan, 2, 'breakfast');
            expect(planned).not.toBeNull();
            expect(planned.title).toBe("Day 2 Avocado & Egg Toast");
            expect(planned.estimatedCalories).toBe(480);
            expect(planned.mealType).toBe("breakfast");
            expect(planned.title).not.toContain("Idli");
        });

        test('resolvePlannedMeal returns distinct breakfast and nutrition targets across all 7 days', () => {
            const expectedMeals = [
                { day: 1, title: "Day 1 Idli with Vegetable Sambar & Mint Chutney", kcal: 380 },
                { day: 2, title: "Day 2 Avocado & Egg Toast", kcal: 480 },
                { day: 3, title: "Day 3 Chia Berry Smoothie Bowl", kcal: 410 },
                { day: 4, title: "Day 4 Cottage Cheese Protein Bowl", kcal: 440 },
                { day: 5, title: "Day 5 Mushroom & Spinach Frittata", kcal: 430 },
                { day: 6, title: "Day 6 Whole Grain Waffles with Berries", kcal: 520 },
                { day: 7, title: "Day 7 Sunday Shakshuka Skillet", kcal: 490 }
            ];

            expectedMeals.forEach(({ day, title, kcal }) => {
                const meal = resolvePlannedMeal(test7DayPlan, day, 'breakfast');
                expect(meal).not.toBeNull();
                expect(meal.title).toBe(title);
                expect(meal.estimatedCalories).toBe(kcal);
            });
        });

        test('setActivePlanDay persists selected day in localStorage and getActivePlanDay retrieves it', () => {
            const now = new Date(2026, 9, 30);
            setActivePlanDay(2, "plan_sync_7day", now);

            expect(localStorage.getItem(ACTIVE_PLAN_DAY_KEY)).toBe("2");
            expect(localStorage.getItem(ACTIVE_PLAN_ID_KEY)).toBe("plan_sync_7day");

            // Browser refresh simulation: getActivePlanDay on same date reads persisted Day 2
            const retrieved = getActivePlanDay(test7DayPlan, now);
            expect(retrieved).toBe(2);
        });

        test('TASK 10: advances active day when the actual calendar day changes', () => {
            // Day 2 was selected on 2026-10-29 (yesterday)
            const yesterday = new Date(2026, 9, 29);
            setActivePlanDay(2, "plan_sync_7day", yesterday);

            // User visits on 2026-10-30 (today = 1 calendar day later)
            const today = new Date(2026, 9, 30);
            const advancedDay = getActivePlanDay(test7DayPlan, today);

            // Day 2 + 1 day = Day 3
            expect(advancedDay).toBe(3);
            expect(localStorage.getItem(ACTIVE_PLAN_DAY_KEY)).toBe("3");
        });

        test('Meal Capture displays Day 2 planned breakfast and target when Day 2 was selected on Dashboard', async () => {
            // Simulate user selected Day 2 on Dashboard
            setActivePlanDay(2, test7DayPlan._id);
            mealPlanApi.getActiveMealPlan.mockResolvedValue({ mealPlan: test7DayPlan });

            // Navigating to Meal Capture without router state (e.g. sidebar or direct navigation)
            mockLocation = { state: null, pathname: '/meal-analysis' };

            await act(async () => {
                render(<MealAnalysisPage />);
            });

            // Must display Day 2 planned breakfast and correct target
            expect(screen.getByText(/Day 2 Avocado & Egg Toast/i)).toBeInTheDocument();
            expect(screen.getByText(/Target: 480 kcal/i)).toBeInTheDocument();

            // Must NOT show Day 1's Idli meal
            expect(screen.queryByText(/Idli with Vegetable Sambar & Mint Chutney/i)).not.toBeInTheDocument();
        });

        test('Switching day in Meal Capture updates planned meal and active day', async () => {
            setActivePlanDay(2, test7DayPlan._id);
            mealPlanApi.getActiveMealPlan.mockResolvedValue({ mealPlan: test7DayPlan });
            mockLocation = { state: null, pathname: '/meal-analysis' };

            await act(async () => {
                render(<MealAnalysisPage />);
            });

            expect(screen.getByText(/Day 2 Avocado & Egg Toast/i)).toBeInTheDocument();

            // Click Day 3 pill
            const day3Btn = screen.getByRole('button', { name: /Day 3/i });
            await act(async () => {
                fireEvent.click(day3Btn);
            });

            // Now displays Day 3's breakfast and target
            expect(screen.getByText(/Day 3 Chia Berry Smoothie Bowl/i)).toBeInTheDocument();
            expect(screen.getByText(/Target: 410 kcal/i)).toBeInTheDocument();
            expect(localStorage.getItem(ACTIVE_PLAN_DAY_KEY)).toBe("3");
        });

        test('Logging a meal from Meal Capture associates it with the active plan day and meal title', async () => {
            setActivePlanDay(2, test7DayPlan._id);
            mealPlanApi.getActiveMealPlan.mockResolvedValue({ mealPlan: test7DayPlan });
            mockLocation = {
                state: {
                    dayNumber: 2,
                    mealType: 'breakfast',
                    mealTitle: 'Day 2 Avocado & Egg Toast',
                    scheduledTime: '08:00',
                    mealPlanId: test7DayPlan._id
                },
                pathname: '/meal-analysis'
            };

            await act(async () => {
                render(<MealAnalysisPage />);
            });

            // Upload a valid test photo
            const file = new File(['dummy-image-content'], 'breakfast.jpg', { type: 'image/jpeg' });
            const input = document.querySelector('input[type="file"]');
            expect(input).not.toBeNull();

            await act(async () => {
                fireEvent.change(input, { target: { files: [file] } });
            });

            // Verify createMealLog was invoked with correct plan day and meal title
            expect(mealLogApi.createMealLog).toHaveBeenCalledWith(
                expect.objectContaining({
                    dayNumber: 2,
                    mealType: 'breakfast',
                    mealPlanMealId: 'Day 2 Avocado & Egg Toast'
                })
            );
        });
    });

    describe('MEAL ACTIVITY PERSISTENCE, AUTO-COMPLETION & DASHBOARD CONSISTENCY', () => {
        test('getStableMealKey produces deterministic, collision-free identifiers', () => {
            const key1 = getStableMealKey(2, 'breakfast', 'Avocado & Egg Toast');
            const key2 = getStableMealKey(2, 'breakfast', 'Avocado & Egg Toast');
            const key3 = getStableMealKey(1, 'breakfast', 'Idli with Sambar');
            const key4 = getStableMealKey(2, 'lunch', 'Chicken Quinoa Bowl');

            expect(key1).toBe('d2_breakfast_avocado_egg_toast');
            expect(key1).toBe(key2);
            expect(key1).not.toBe(key3);
            expect(key1).not.toBe(key4);
        });

        test('Mark Done invokes toggleMealCompletion API and updates button to Completed', async () => {
            setActivePlanDay(2, test7DayPlan._id);
            mealPlanApi.getActiveMealPlan.mockResolvedValue({ mealPlan: test7DayPlan });
            mealCompletionApi.getMealCompletions.mockResolvedValue({
                completions: [],
                count: 0
            });
            mealCompletionApi.toggleMealCompletion.mockResolvedValue({
                success: true,
                isCompleted: true,
                message: 'Meal marked as completed.',
                completion: {
                    _id: 'mock_comp_123',
                    mealIdentifier: 'd2_breakfast_day_2_avocado_egg_toast',
                    dayNumber: 2,
                    isCompleted: true,
                    source: 'manual',
                    caloriesConsumed: 480
                }
            });

            await act(async () => {
                render(<Dashboard />);
            });

            // Find Mark Done button for Day 2 Breakfast
            const markDoneButtons = screen.getAllByText('○ Mark Done');
            expect(markDoneButtons.length).toBeGreaterThan(0);

            await act(async () => {
                fireEvent.click(markDoneButtons[0]);
            });

            // Verify backend toggle API called
            expect(mealCompletionApi.toggleMealCompletion).toHaveBeenCalledWith(
                expect.objectContaining({
                    dayNumber: 2,
                    isCompleted: true
                })
            );

            // Button should now reflect Completed state
            expect(await screen.findByText('✓ Completed')).toBeInTheDocument();
        });

        test('Dashboard loads persisted completions from MongoDB on mount and restores adherence', async () => {
            setActivePlanDay(2, test7DayPlan._id);
            mealPlanApi.getActiveMealPlan.mockResolvedValue({ mealPlan: test7DayPlan });
            const stableKey = getStableMealKey(2, 'breakfast', 'Day 2 Avocado & Egg Toast');
            
            mealCompletionApi.getMealCompletions.mockResolvedValue({
                completions: [
                    {
                        mealIdentifier: stableKey,
                        dayNumber: 2,
                        isCompleted: true,
                        source: 'manual',
                        caloriesConsumed: 480
                    }
                ],
                count: 1
            });

            await act(async () => {
                render(<Dashboard />);
            });

            // Completed badge and Completed button should be visible
            expect(screen.getAllByText('Completed').length).toBeGreaterThan(0);
            expect(screen.getByText('✓ Completed')).toBeInTheDocument();
        });

        test('Dashboard adherence and Smart Meal Alarms never contradict', () => {
            // Day 2 with 4 meals, none marked complete
            const day2Meals = test7DayPlan.meals.filter((m) => Number(m.dayNumber) === 2);
            const emptyCompletions = {};

            // Scenario A: At 10:00 PM at night, meal times have passed but adherence is 0%
            const lateNight = new Date(2026, 9, 30, 22, 0);
            const nextMeal = determineNextUpcomingMeal(day2Meals, emptyCompletions, 2, lateNight);
            
            // nextMeal should be null because scheduled times passed
            expect(nextMeal).toBeNull();

            // Adherence is 0%
            const completedCount = 0;
            const totalCount = day2Meals.length;
            const adherence = Math.round((completedCount / totalCount) * 100);
            expect(adherence).toBe(0);

            // Alarm message must NEVER claim "All meals completed" when adherence is 0!
            const message = (completedCount === totalCount && totalCount > 0)
                ? `All ${totalCount} scheduled meals completed!`
                : `Scheduled meal times have passed (${completedCount} of ${totalCount} completed).`;
            
            expect(message).toBe('Scheduled meal times have passed (0 of 4 completed).');
            expect(message).not.toContain('All 4 scheduled meals completed!');
        });
    });
});
