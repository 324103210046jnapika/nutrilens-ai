const trainedCvRecognitionProvider = require("./trainedCvRecognitionProvider");

/**
 * Mock Recognition Provider (Test Harness & Simulation Layer)
 * 
 * Supports test error simulations and delegates real analysis to trainedCvRecognitionProvider.
 */
const recognizeMeal = async ({ storageKey, mimeType, context = {} }) => {
    // Optional test error simulations
    if (context.simulateError) {
        throw new Error("Simulated recognition error for testing.");
    }

    if (context.simulateMalformed) {
        throw new Error("Failed to parse vision response as JSON: Unexpected token");
    }

    if (context.simulateEmpty) {
        return {
            engine: "trained-cv-yolov8",
            disclaimer: "AI recognition is estimated and intended for personal nutrition tracking.",
            detectedFoods: [],
            detectedCount: 0,
            uncertain: true
        };
    }

    return trainedCvRecognitionProvider.recognizeMeal({ storageKey, mimeType, context });
};

module.exports = {
    recognizeMeal
};
