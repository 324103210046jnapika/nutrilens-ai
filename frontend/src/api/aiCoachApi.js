import axiosClient from "./axiosClient";

/**
 * Sends a message turn to the NutriLens AI Coach.
 * @param {Object} params
 * @param {string} params.message
 * @param {string} params.sessionId
 * @param {string} [params.previousInteractionId]
 */
export const sendCoachMessage = async ({ message, sessionId, previousInteractionId }) => {
    const response = await axiosClient.post("/ai-coach/message", {
        message,
        sessionId,
        previousInteractionId
    });
    return response.data;
};

/**
 * Fetches active conversation history for the current session.
 * @param {string} sessionId
 */
export const getCoachHistory = async (sessionId) => {
    const response = await axiosClient.get("/ai-coach/history", {
        params: { sessionId }
    });
    return response.data;
};

/**
 * Clears conversation history for a session.
 * @param {string} sessionId
 */
export const clearCoachHistory = async (sessionId) => {
    const response = await axiosClient.delete("/ai-coach/history", {
        params: { sessionId }
    });
    return response.data;
};

/**
 * Fetches deterministic 14-day longitudinal nutrition patterns and food swaps.
 */
export const getCoachInsights = async () => {
    const response = await axiosClient.get("/ai-coach/insights");
    return response.data;
};
