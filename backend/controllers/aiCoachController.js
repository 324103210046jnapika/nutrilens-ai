const aiCoachService = require("../services/aiCoachService");

/**
 * Controller for NutriLens AI Coach & 14-Day Insights
 */

/**
 * 1. Send message to AI Coach
 * POST /api/ai-coach/message
 */
const sendMessage = async (req, res, next) => {
    try {
        const { message, sessionId, previousInteractionId, context } = req.body;

        const result = await aiCoachService.sendMessage({
            userId: req.userId,
            sessionId,
            message,
            previousInteractionId,
            context
        });

        return res.status(200).json({
            message: "Response generated successfully.",
            data: result
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 2. Get conversation history for active session
 * GET /api/ai-coach/history
 */
const getHistory = async (req, res, next) => {
    try {
        const { sessionId } = req.query;

        const messages = await aiCoachService.getHistory(req.userId, sessionId);

        return res.status(200).json({
            message: "Conversation history retrieved successfully.",
            messages
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 3. Clear conversation history for active session
 * DELETE /api/ai-coach/history
 */
const clearHistory = async (req, res, next) => {
    try {
        const { sessionId } = req.query;

        const result = await aiCoachService.clearHistory(req.userId, sessionId);

        return res.status(200).json({
            message: "Conversation history cleared successfully.",
            deletedCount: result.deletedCount
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * 4. Get deterministic 14-day nutrition pattern and insights
 * GET /api/ai-coach/insights
 */
const getInsights = async (req, res, next) => {
    try {
        const insights = await aiCoachService.get14DayInsights(req.userId);

        return res.status(200).json({
            message: "14-day insights retrieved successfully.",
            insights
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    sendMessage,
    getHistory,
    clearHistory,
    getInsights
};
