import axiosClient from "./axiosClient";

/**
 * Creates a new MealLog entry.
 * @param {Object} logData - { mealType, mealDate, scheduledTime, mealPlanId, mealPlanMealId, userNotes }
 */
export const createMealLog = async (logData) => {
    const response = await axiosClient.post("/meal-logs", logData);
    return response.data;
};

/**
 * Uploads a photo for an existing MealLog.
 * @param {string} id - MealLog ID
 * @param {File|Blob} file - The image file to upload
 */
export const uploadMealPhoto = async (id, file) => {
    const formData = new FormData();
    formData.append("photo", file);

    const response = await axiosClient.post(`/meal-logs/${id}/photo`, formData, {
        headers: {
            "Content-Type": "multipart/form-data"
        }
    });
    return response.data;
};

/**
 * Triggers AI food recognition analysis for an uploaded meal photo.
 * @param {string} id - MealLog ID
 * @param {Object} [context] - Optional metadata
 */
export const analyzeMeal = async (id, context = {}) => {
    const response = await axiosClient.post(`/meal-logs/${id}/analyze`, { context });
    return response.data;
};

/**
 * Updates / confirms a MealLog with confirmed foods, portions, and consumption amount.
 * @param {string} id - MealLog ID
 * @param {Object} updateData - { confirmedFoods, consumptionAmount, userNotes, recognitionStatus }
 */
export const updateMealLog = async (id, updateData) => {
    const response = await axiosClient.put(`/meal-logs/${id}`, updateData);
    return response.data;
};

/**
 * Confirms a specific food item (e.g. from planned foods not detected in photo).
 * @param {string} id - MealLog ID
 * @param {Object} foodData - { name, portion, unit, estimatedGrams }
 */
export const confirmFoodItem = async (id, foodData) => {
    const response = await axiosClient.post(`/meal-logs/${id}/confirm-food`, foodData);
    return response.data;
};

/**
 * Fetches a single MealLog by ID.
 * @param {string} id - MealLog ID
 */
export const getMealLog = async (id) => {
    const response = await axiosClient.get(`/meal-logs/${id}`);
    return response.data;
};

/**
 * Fetches all meal logs logged today for the authenticated user.
 */
export const getTodayMealLogs = async () => {
    const response = await axiosClient.get("/meal-logs/today");
    return response.data;
};

/**
 * Deletes a MealLog and its photo.
 * @param {string} id - MealLog ID
 */
export const deleteMealLog = async (id) => {
    const response = await axiosClient.delete(`/meal-logs/${id}`);
    return response.data;
};
