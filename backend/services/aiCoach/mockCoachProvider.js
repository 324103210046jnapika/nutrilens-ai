const crypto = require("crypto");

/**
 * Mock AI Coach Provider for Zero-Quota Automated Testing & Fallbacks
 * 
 * Generates deterministic, health-compliant nutrition coaching responses
 * without consuming live Gemini API quota.
 */
class MockCoachProvider {
    /**
     * Generates a deterministic coaching response based on user input & context
     * 
     * @param {Object} params
     * @param {string} params.input - User query or controlled context payload
     * @param {string} [params.previousInteractionId] - Prior interaction turn ID
     * @param {string} params.systemInstruction - Guardrails
     * @returns {Promise<{ message: string, interactionId: string, engine: string }>}
     */
    async sendMessage({ input, previousInteractionId, systemInstruction }) {
        const lower = String(input || "").toLowerCase();
        const interactionId = `mock_interaction_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;

        let reply = "";

        if (lower.includes("protein") || lower.includes("breakfast")) {
            reply = "Your recent logged meals show that breakfast protein has often been below your planned target. You can try adding a suitable protein source such as boiled eggs, curd, sprouts, dal, or paneer depending on your preferences.\n\nWould you like me to adjust your next 3 breakfasts in your meal plan?";
        } else if (lower.includes("swap") || lower.includes("substitute") || lower.includes("alternative")) {
            reply = "Based on your dietary preferences and nutritional targets, here are some balanced food swaps:\n- Replace white rice with steamed brown rice or quinoa for higher fiber.\n- Replace fried snacks with roasted chickpeas or almonds.\n- Swap high-sodium dressings for olive oil and lemon dressing.";
        } else if (lower.includes("budget") || lower.includes("cost") || lower.includes("cheap")) {
            reply = "Here are practical, budget-friendly ways to meet your nutritional goals:\n1. Choose seasonal whole vegetables (spinach, cabbage, carrots).\n2. Use whole pulses, chickpeas, and eggs as cost-effective high-protein staples.\n3. Buy grains like brown rice and oats in bulk.";
        } else if (lower.includes("what should i eat") || lower.includes("next")) {
            reply = "Based on your active meal plan and today's logged nutrition, a balanced next meal could be:\n- Grilled Chicken Breast or Pan-Seared Tofu (150g)\n- Steamed Brown Rice (1 cup)\n- Steamed Broccoli or Mixed Vegetable Salad\n\nThis provides approximately 450-500 kcal with 40g+ protein.";
        } else if (previousInteractionId) {
            reply = `Following up on our previous discussion: I recommend keeping your daily hydration high and tracking your next meal carefully to ensure your macro targets stay balanced. Let me know if you would like to explore specific recipe ideas!`;
        } else {
            reply = "Hello! I am your NutriLens AI Coach. I'm here to help you understand your recent meal patterns, suggest healthy food swaps, and keep your nutrition aligned with your goals. How can I assist you today?";
        }

        return {
            message: reply,
            interactionId,
            engine: "mock-coach-engine"
        };
    }
}

module.exports = new MockCoachProvider();
