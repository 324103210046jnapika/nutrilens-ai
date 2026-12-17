import axiosClient from "./axiosClient";

/**
 * Fetches detailed Planned vs Actual Nutrition Analysis for a specific meal log.
 * @param {string} mealLogId
 */
export const getMealAnalysis = async (mealLogId) => {
    const response = await axiosClient.get(`/meal-logs/${mealLogId}/analysis`);
    return response.data;
};

/**
 * Fetches secure image blob URL for an authenticated user's meal photo.
 * @param {string} mealLogId
 * @returns {Promise<string>} Blob URL
 */
export const getMealPhotoBlobUrl = async (mealLogId) => {
    const response = await axiosClient.get(`/meal-logs/${mealLogId}/photo`, {
        responseType: "blob"
    });
    return URL.createObjectURL(response.data);
};
