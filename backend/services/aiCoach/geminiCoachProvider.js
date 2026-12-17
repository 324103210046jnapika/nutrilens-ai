const { GoogleGenAI } = require("@google/genai");
const crypto = require("crypto");

/**
 * Gemini Provider for NutriLens AI Coach
 * 
 * Manages multi-turn conversation sessions using GoogleGenAI models.generateContent
 * with robust timeout handling, quota fallback, and strict health-safety guardrails.
 */
class GeminiCoachProvider {
    constructor() {
        this.apiKey = process.env.GEMINI_API_KEY;
        this.model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
    }

    /**
     * Sends a message turn to Gemini API
     * 
     * @param {Object} params
     * @param {string} params.input - User query or controlled context + query
     * @param {Array<{role: string, message: string}>} [params.history] - Prior messages in the session
     * @param {string} [params.previousInteractionId] - ID of the prior interaction turn
     * @param {string} params.systemInstruction - Strict health-safety guardrails
     * @param {number} [params.timeoutMs] - Request timeout in milliseconds (default 20000ms)
     * @returns {Promise<{ message: string, interactionId: string, engine: string }>}
     */
    async sendMessage({ input, history = [], previousInteractionId, systemInstruction, timeoutMs = 20000 }) {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey || apiKey === "your_gemini_api_key_here") {
            const error = new Error("GEMINI_API_KEY is not configured on the server.");
            error.code = "MISSING_GEMINI_API_KEY";
            throw error;
        }

        const ai = new GoogleGenAI({ apiKey });
        const primaryModel = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

        // Build contents array for multi-turn conversation
        const contents = [];
        if (Array.isArray(history) && history.length > 0) {
            for (const h of history) {
                contents.push({
                    role: h.role === "assistant" ? "model" : "user",
                    parts: [{ text: String(h.message || "") }]
                });
            }
        }

        contents.push({
            role: "user",
            parts: [{ text: String(input || "").trim() }]
        });

        const config = {};
        if (systemInstruction) {
            config.systemInstruction = systemInstruction;
        }

        const executeModelCall = async (modelName) => {
            let timer = null;
            const timeoutPromise = new Promise((_, reject) => {
                timer = setTimeout(() => {
                    const timeoutErr = new Error(`Gemini Coach request timed out after ${timeoutMs}ms`);
                    timeoutErr.code = "ETIMEDOUT";
                    reject(timeoutErr);
                }, timeoutMs);
            });

            const callPromise = ai.models.generateContent({
                model: modelName,
                contents,
                config
            });

            try {
                const response = await Promise.race([callPromise, timeoutPromise]);
                return response;
            } finally {
                if (timer) clearTimeout(timer);
            }
        };

        let response;
        let usedModel = primaryModel;

        try {
            response = await executeModelCall(primaryModel);
        } catch (err) {
            // If primary model hit quota (429) or model not found (404), attempt gemini-3.1-flash-lite
            if ((err.message?.includes("429") || err.message?.includes("404")) && primaryModel !== "gemini-3.1-flash-lite") {
                console.warn(`Primary model ${primaryModel} failed (${err.message.slice(0, 100)}). Falling back to gemini-3.1-flash-lite...`);
                usedModel = "gemini-3.1-flash-lite";
                response = await executeModelCall("gemini-3.1-flash-lite");
            } else {
                throw err;
            }
        }

        const rawText = response.text || "";
        if (!rawText.trim()) {
            throw new Error("Empty response received from Gemini Coach.");
        }

        // Clean & sanitize text output
        const cleanText = rawText.trim().slice(0, 3000);
        const interactionId = `gemini_msg_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;

        return {
            message: cleanText,
            interactionId,
            engine: usedModel
        };
    }
}

module.exports = new GeminiCoachProvider();
