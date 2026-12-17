const nutritionInsightsService = require("../services/nutritionInsightsService");

/**
 * Controller for retrieving deterministic nutrition insights and historical trends
 * 
 * Scoped strictly to the authenticated user from JWT (req.userId).
 */
const getNutritionInsights = async (req, res, next) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required to view nutrition insights."
            });
        }

        const rawPeriod = req.query.period;
        let period = 14;

        if (rawPeriod !== undefined && rawPeriod !== null && rawPeriod !== "") {
            const parsed = parseInt(rawPeriod, 10);
            if (isNaN(parsed) || ![7, 14, 30].includes(parsed)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid period requested. Supported periods are 7, 14, or 30 days."
                });
            }
            period = parsed;
        }

        const insights = await nutritionInsightsService.getNutritionInsights(userId, period);

        return res.status(200).json({
            success: true,
            period: insights.period,
            summary: insights.summary,
            nutritionTrend: insights.nutritionTrend,
            nutritionStatus: insights.nutritionStatus,
            patterns: insights.patterns,
            focusAreas: insights.focusAreas,
            positiveTrends: insights.positiveTrends,
            recommendation: insights.recommendation,
            quickFoodSwaps: insights.quickFoodSwaps,
            disclaimer: insights.disclaimer
        });
    } catch (error) {
        console.error("Error in getNutritionInsights controller:", error.message);
        next(error);
    }
};

module.exports = {
    getNutritionInsights
};
