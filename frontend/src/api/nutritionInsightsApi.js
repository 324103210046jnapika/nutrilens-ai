import axiosClient from "./axiosClient";

/**
 * Fetches deterministic nutrition insights and trend analytics for the authenticated user.
 * 
 * @param {number} period - Aggregation window in days (7, 14, or 30). Defaults to 14.
 * @returns {Promise<Object>} Analytics payload with summary, trends, patterns, and focus areas.
 */
export const getNutritionInsights = async (period = 14) => {
    const response = await axiosClient.get("/nutrition-insights", {
        params: { period }
    });
    return response.data;
};

const nutritionInsightsApi = {
    getNutritionInsights
};

export default nutritionInsightsApi;
