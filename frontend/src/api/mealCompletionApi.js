import axiosClient from "./axiosClient";

/**
 * Fetch meal completions for a plan, date, and optional dayNumber.
 * @param {Object} params - { mealPlanId, scheduledDate, dayNumber }
 * @returns {Promise<Object>} { completions: Array, count: number, scheduledDate: string, dayNumber: number, stats: Object }
 */
export const getMealCompletions = async (params = {}) => {
    const response = await axiosClient.get("/meal-completions", { params });
    return response.data;
};

/**
 * Toggles or explicitly sets meal completion state.
 * @param {Object} data - { mealPlanId, dayNumber, mealType, mealTitle, mealIdentifier, scheduledDate, isCompleted, source, calories }
 * @returns {Promise<Object>} { success: boolean, message: string, completion: Object, isCompleted: boolean }
 */
export const toggleMealCompletion = async (data) => {
    const response = await axiosClient.post("/meal-completions/toggle", data);
    return response.data;
};
