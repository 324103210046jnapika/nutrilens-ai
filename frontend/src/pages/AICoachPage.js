import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";
import Card from "../components/common/Card";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import LoadingState from "../components/common/LoadingState";
import { sendCoachMessage, getCoachHistory, clearCoachHistory, getCoachInsights } from "../api/aiCoachApi";
import { useAuth } from "../context/AuthContext";
import "./AICoach.css";

const QUICK_PROMPTS = [
    "What should I eat next?",
    "Why is my protein intake low?",
    "Suggest a food swap",
    "Make my meal more budget-friendly",
    "Adjust tomorrow's meal plan"
];

function AICoachPage() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const messagesEndRef = useRef(null);

    const [sessionId] = useState(() => {
        const stored = localStorage.getItem("nutrilens_coach_session");
        if (stored) return stored;
        const newId = `session_${Date.now()}`;
        localStorage.setItem("nutrilens_coach_session", newId);
        return newId;
    });

    const [messages, setMessages] = useState([]);
    const [lastInteractionId, setLastInteractionId] = useState(null);
    const [inputText, setInputText] = useState("");
    const [isLoadingHistory, setIsLoadingHistory] = useState(true);
    const [isSending, setIsSending] = useState(false);
    const [insights, setInsights] = useState(null);
    const [errorMessage, setErrorMessage] = useState("");

    // Scroll to bottom of message thread
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isSending]);

    // Load conversation history and 14-day insights on mount
    useEffect(() => {
        let isMounted = true;

        const loadData = async () => {
            setIsLoadingHistory(true);
            setErrorMessage("");
            try {
                const [histRes, insightsRes] = await Promise.all([
                    getCoachHistory(sessionId),
                    getCoachInsights()
                ]);

                if (isMounted) {
                    const loadedMessages = histRes.messages || [];
                    setMessages(loadedMessages);

                    // Restore last assistant interaction ID if present
                    const assistantMsgs = loadedMessages.filter((m) => m.role === "assistant" && m.interactionId);
                    if (assistantMsgs.length > 0) {
                        setLastInteractionId(assistantMsgs[assistantMsgs.length - 1].interactionId);
                    }

                    setInsights(insightsRes.insights || null);
                }
            } catch (err) {
                if (isMounted) {
                    console.error("Failed to load AI Coach data:", err);
                    setErrorMessage("Unable to load previous conversation. You can still ask new questions!");
                }
            } finally {
                if (isMounted) {
                    setIsLoadingHistory(false);
                }
            }
        };

        loadData();

        return () => {
            isMounted = false;
        };
    }, [sessionId]);

    // Send a message to AI Coach
    const handleSendMessage = async (textToSend) => {
        const message = String(textToSend || inputText).trim();
        if (!message || isSending) return;

        setInputText("");
        setErrorMessage("");

        // Optimistic user message addition
        const tempUserMsg = {
            _id: `temp_${Date.now()}`,
            role: "user",
            message: message,
            createdAt: new Date().toISOString()
        };

        setMessages((prev) => [...prev, tempUserMsg]);
        setIsSending(true);

        try {
            const result = await sendCoachMessage({
                message,
                sessionId,
                previousInteractionId: lastInteractionId
            });

            const data = result.data;
            if (data && data.assistantMessage) {
                setMessages((prev) => [
                    ...prev.filter((m) => m._id !== tempUserMsg._id),
                    data.userMessage,
                    data.assistantMessage
                ]);

                if (data.assistantMessage.interactionId) {
                    setLastInteractionId(data.assistantMessage.interactionId);
                }
            }
        } catch (err) {
            console.error("Error sending AI Coach message:", err);
            setErrorMessage(err.response?.data?.message || "NutriLens AI is temporarily unavailable. Please try again.");
            // Revert temporary message on error
            setMessages((prev) => prev.filter((m) => m._id !== tempUserMsg._id));
        } finally {
            setIsSending(false);
        }
    };

    // Clear active session conversation history
    const handleClearHistory = async () => {
        if (!window.confirm("Are you sure you want to clear your current conversation history?")) return;

        try {
            await clearCoachHistory(sessionId);
            setMessages([]);
            setLastInteractionId(null);
        } catch (err) {
            console.error("Failed to clear history:", err);
            setErrorMessage("Failed to clear chat history.");
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    };

    return (
        <div>
            <PageHeader
                title="AI Nutrition Coach"
                subtitle="Personalized conversational guidance and proactive longitudinal insights based on your logged meals."
                badge={<Badge variant="purple" dot>Gemini 3.8 Intelligence</Badge>}
            />

            {errorMessage && (
                <div style={{
                    padding: "12px 16px",
                    background: "#FEF2F2",
                    border: "1px solid #FCA5A5",
                    borderRadius: "var(--radius-md)",
                    color: "#991B1B",
                    marginBottom: "var(--space-4)",
                    fontSize: "0.88rem"
                }}>
                    {errorMessage}
                </div>
            )}

            <div className="ai-coach-layout">
                {/* Left Column: Conversational AI Coach Session */}
                <div className="coach-chat-card">
                    <div className="coach-chat-header">
                        <div className="coach-header-left">
                            <div className="coach-avatar-lg">🥗</div>
                            <div>
                                <h2 className="coach-header-title">Ask NutriLens AI</h2>
                                <p className="coach-header-subtitle">Your personal nutrition assistant</p>
                            </div>
                        </div>
                        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <Badge variant="success" dot>Based on your recent meals</Badge>
                            {messages.length > 0 && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={handleClearHistory}
                                    style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)" }}
                                >
                                    Clear Chat
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Scrollable Message Thread */}
                    <div className="coach-message-stream">
                        {isLoadingHistory ? (
                            <div style={{ padding: "40px 0" }}>
                                <LoadingState message="Loading your nutrition conversation..." />
                            </div>
                        ) : messages.length === 0 ? (
                            <div style={{
                                padding: "40px 20px",
                                textAlign: "center",
                                color: "var(--color-text-secondary)"
                            }}>
                                <div style={{ fontSize: "2.5rem", marginBottom: "12px" }}>🤖</div>
                                <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text-primary)", marginBottom: "6px" }}>
                                    Hello {user?.name || "there"}!
                                </h3>
                                <p style={{ fontSize: "0.88rem", maxWidth: "420px", margin: "0 auto 20px auto", lineHeight: 1.5 }}>
                                    I am your NutriLens AI Coach. Ask me anything about your recent meal logs, recipes, nutritional gaps, or healthy food substitutions.
                                </p>
                            </div>
                        ) : (
                            messages.map((msg, index) => {
                                const isUser = msg.role === "user";
                                return (
                                    <div key={msg._id || index} className={`coach-message-row ${isUser ? "user" : "assistant"}`}>
                                        <div className={`coach-bubble-avatar ${isUser ? "user-avatar" : "bot-avatar"}`}>
                                            {isUser ? (user?.name?.charAt(0) || "U") : "🥗"}
                                        </div>
                                        <div className="coach-message-bubble">
                                            <p className="coach-message-text">{msg.message}</p>

                                            {/* Actionable Plan Adjustment Trigger */}
                                            {msg.suggestedAction && (
                                                <div className="coach-action-card">
                                                    <span className="coach-action-text">{msg.suggestedAction.label || "Adjust My Meal Plan"}</span>
                                                    <Button
                                                        variant="primary"
                                                        size="sm"
                                                        onClick={() => navigate(msg.suggestedAction.targetRoute || "/meal-planner-builder")}
                                                    >
                                                        {msg.suggestedAction.label || "Adjust Plan"}
                                                    </Button>
                                                </div>
                                            )}

                                            <div className="coach-message-time">
                                                {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}

                        {isSending && (
                            <div className="coach-message-row assistant">
                                <div className="coach-bubble-avatar bot-avatar">🥗</div>
                                <div className="coach-message-bubble" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <span style={{ fontSize: "0.86rem", color: "var(--color-text-secondary)" }}>NutriLens Coach is analyzing your meals...</span>
                                    <div className="loading-spinner-sm" />
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Quick Prompts Bar */}
                    <div className="coach-quick-prompts">
                        {QUICK_PROMPTS.map((prompt, idx) => (
                            <button
                                key={idx}
                                className="quick-prompt-chip"
                                disabled={isSending}
                                onClick={() => handleSendMessage(prompt)}
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>

                    {/* Input Area */}
                    <div className="coach-input-container">
                        <div className="coach-input-row">
                            <input
                                type="text"
                                className="coach-text-input"
                                placeholder="Ask NutriLens AI anything about your meals…"
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                onKeyDown={handleKeyDown}
                                disabled={isSending}
                            />
                            <Button
                                variant="primary"
                                onClick={() => handleSendMessage()}
                                disabled={!inputText.trim() || isSending}
                            >
                                {isSending ? "Sending..." : "Send"}
                            </Button>
                        </div>
                        <p className="coach-disclaimer">
                            AI Coach provides personalized nutrition insights based on your logged history. Not intended for medical diagnosis.
                        </p>
                    </div>
                </div>

                {/* Right Column: Longitudinal 14-Day Insights & Food Swaps */}
                <div className="insights-column">
                    {/* Card 1: 14-Day Longitudinal Nutrition Pattern */}
                    <Card
                        title="Your 14-Day Nutrition Pattern"
                        subtitle="Longitudinal macro & micronutrient trajectory"
                        icon="📊"
                        variant="elevated"
                    >
                        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" }}>
                            {insights?.metrics ? (
                                insights.metrics.map((metric, idx) => (
                                    <div key={idx} className="metric-row">
                                        <span className="metric-name">{metric.name}</span>
                                        <Badge variant={metric.badgeVariant || "neutral"} size="sm">
                                            {metric.status}
                                        </Badge>
                                    </div>
                                ))
                            ) : (
                                <>
                                    <div className="metric-row">
                                        <span className="metric-name">Protein</span>
                                        <Badge variant="warning" size="sm">Slightly below target</Badge>
                                    </div>
                                    <div className="metric-row">
                                        <span className="metric-name">Iron</span>
                                        <Badge variant="warning" size="sm">Possible low-intake pattern</Badge>
                                    </div>
                                    <div className="metric-row">
                                        <span className="metric-name">Calcium</span>
                                        <Badge variant="success" size="sm">Within recent target</Badge>
                                    </div>
                                    <div className="metric-row">
                                        <span className="metric-name">Fiber</span>
                                        <Badge variant="success" size="sm">Within recent target</Badge>
                                    </div>
                                </>
                            )}
                        </div>
                    </Card>

                    {/* Card 2: Pattern Detected */}
                    <Card
                        title="Pattern Detected"
                        subtitle="Algorithmic intake correlation"
                        icon="🔍"
                    >
                        <div className="pattern-box">
                            <span className="pattern-icon">💡</span>
                            <p className="pattern-text">
                                {insights?.patternDetected || "Breakfast protein has been below the planned target on several logged days."}
                            </p>
                        </div>
                    </Card>

                    {/* Card 3: Adaptive Plan Action */}
                    <Card
                        title="Your Plan Can Adapt"
                        subtitle="Proactive plan alignment"
                        icon="⚡"
                    >
                        <div className="adaptive-plan-card">
                            <p className="adaptive-plan-desc">
                                {insights?.adaptivePlanAction?.description || "Based on your recent meal history, NutriLens can adjust future breakfast recommendations."}
                            </p>
                            <Button
                                variant="primary"
                                onClick={() => navigate("/meal-planner-builder")}
                                style={{ alignSelf: "flex-start" }}
                            >
                                Adjust My Meal Plan
                            </Button>
                        </div>
                    </Card>

                    {/* Card 4: Quick Food Swap */}
                    <Card
                        title="Quick Food Swap"
                        subtitle="Recommended nutrient-dense substitutions"
                        icon="🔄"
                    >
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "6px" }}>
                            {insights?.quickFoodSwaps ? (
                                insights.quickFoodSwaps.map((swap, idx) => (
                                    <div key={idx} className="swap-item">
                                        <div className="swap-missing">Missing: {swap.missingFood}</div>
                                        <div className="swap-options">
                                            <strong>Options:</strong> {swap.options.join(", ")}
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <>
                                    <div className="swap-item">
                                        <div className="swap-missing">Missing: Egg (Missing protein)</div>
                                        <div className="swap-options">
                                            <strong>Options:</strong> Curd (100g), Paneer (80g), Sprouts, Dal
                                        </div>
                                    </div>
                                    <div className="swap-item">
                                        <div className="swap-missing">Missing: Whole Grain Carbs</div>
                                        <div className="swap-options">
                                            <strong>Options:</strong> Steamed Brown Rice, Quinoa, Whole Wheat Chapati
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
}

export default AICoachPage;
