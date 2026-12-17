import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { getNutritionInsights } from "../api/nutritionInsightsApi";
import PageHeader from "../components/common/PageHeader";
import Card from "../components/common/Card";
import Badge from "../components/common/Badge";
import Button from "../components/common/Button";
import LoadingState from "../components/common/LoadingState";
import EmptyState from "../components/common/EmptyState";
import "./NutritionInsights.css";

const METRIC_CONFIGS = {
    protein: { label: "Protein", unit: "g", key: "protein", color: "primary", icon: "💪" },
    iron: { label: "Iron", unit: "mg", key: "iron", color: "warning", icon: "🩸" },
    calcium: { label: "Calcium", unit: "mg", key: "calcium", color: "blue", icon: "🥛" },
    fiber: { label: "Fiber", unit: "g", key: "fiber", color: "purple", icon: "🌾" },
    calories: { label: "Calories", unit: "kcal", key: "calories", color: "danger", icon: "🔥" }
};

function NutritionInsightsPage() {
    const navigate = useNavigate();
    const [period, setPeriod] = useState(14);
    const [selectedMetric, setSelectedMetric] = useState("protein");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [insights, setInsights] = useState(null);

    const loadInsights = useCallback(async (periodDays) => {
        try {
            setLoading(true);
            setError("");
            const data = await getNutritionInsights(periodDays);
            setInsights(data);
        } catch (err) {
            console.error("Failed to load nutrition insights:", err);
            setError(err.response?.data?.message || "Failed to load nutrition insights. Please try again.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadInsights(period);
    }, [period, loadInsights]);

    const handlePeriodChange = (newPeriod) => {
        if (newPeriod !== period) {
            setPeriod(newPeriod);
        }
    };

    if (loading && !insights) {
        return <LoadingState message="Calculating personalized nutrition insights & trends..." />;
    }

    const summary = insights?.summary || {
        plannedMeals: 0,
        loggedMeals: 0,
        analyzedMeals: 0,
        confirmedMeals: 0,
        adherencePercentage: 0,
        loggedDaysCount: 0
    };

    const nutritionTrend = insights?.nutritionTrend || [];
    const nutritionStatus = insights?.nutritionStatus || {};
    const patterns = insights?.patterns || [];
    const focusAreas = insights?.focusAreas || [];
    const positiveTrends = insights?.positiveTrends || [];
    const recommendation = insights?.recommendation || { text: "", actions: [] };
    const quickFoodSwaps = insights?.quickFoodSwaps || [];

    // Calculate max value for chart scaling
    const activeConfig = METRIC_CONFIGS[selectedMetric] || METRIC_CONFIGS.protein;
    const metricValues = nutritionTrend.map((t) => t[activeConfig.key] || 0);
    const maxVal = Math.max(...metricValues, 10);
    const targetVal = nutritionStatus[selectedMetric]?.target || 0;
    const chartMax = Math.max(maxVal, targetVal) * 1.15;

    // Helper for badge variant mapping
    const getBadgeVariant = (status) => {
        if (status === "within-target") return "success";
        if (status === "slightly-below") return "warning";
        if (status === "attention") return "danger";
        return "neutral";
    };

    return (
        <div className="insights-container">
            {/* Header with Period Controls */}
            <PageHeader
                title="Nutrition Insights"
                subtitle="See how your meals and nutrition patterns are changing over time."
                badge={
                    <div className="period-selector-container">
                        <button
                            type="button"
                            className={`period-btn ${period === 7 ? "active" : ""}`}
                            onClick={() => handlePeriodChange(7)}
                        >
                            7 Days
                        </button>
                        <button
                            type="button"
                            className={`period-btn ${period === 14 ? "active" : ""}`}
                            onClick={() => handlePeriodChange(14)}
                        >
                            14 Days
                        </button>
                        <button
                            type="button"
                            className={`period-btn ${period === 30 ? "active" : ""}`}
                            onClick={() => handlePeriodChange(30)}
                        >
                            30 Days
                        </button>
                    </div>
                }
            />

            {error && (
                <div style={{
                    padding: "14px",
                    background: "var(--color-danger-surface)",
                    border: "1px solid var(--color-danger-border)",
                    borderRadius: "var(--radius-md)",
                    color: "var(--color-danger-dark)"
                }}>
                    {error}
                </div>
            )}

            {/* Empty State when no meals logged */}
            {summary.loggedMeals === 0 ? (
                <Card variant="elevated">
                    <EmptyState
                        icon="📊"
                        title="No meal logs yet"
                        description="Log a few meals to start seeing personalized nutrition patterns, adherence trends, and micro-gap analytics."
                        action={
                            <div style={{ display: "flex", gap: "12px", marginTop: "10px" }}>
                                <Button variant="primary" onClick={() => navigate("/meal-analysis")}>
                                    Log a Meal Photo
                                </Button>
                                <Button variant="secondary" onClick={() => navigate("/meal-planner-builder")}>
                                    Create Meal Plan
                                </Button>
                            </div>
                        }
                    />
                </Card>
            ) : (
                <>
                    {/* Summary Cards Grid */}
                    <div className="insights-summary-grid">
                        <div className="summary-stat-card">
                            <span className="summary-stat-label">Meals Logged</span>
                            <span className="summary-stat-value">{summary.loggedMeals}</span>
                            <span className="summary-stat-sub">Across {summary.loggedDaysCount} logged days</span>
                        </div>

                        <div className="summary-stat-card">
                            <span className="summary-stat-label">Meals Analyzed</span>
                            <span className="summary-stat-value">{summary.analyzedMeals}</span>
                            <span className="summary-stat-sub">With AI Food Vision</span>
                        </div>

                        <div className="summary-stat-card">
                            <span className="summary-stat-label">Plan Match Adherence</span>
                            <span className="summary-stat-value" style={{ color: summary.adherencePercentage >= 75 ? "var(--color-primary)" : "var(--color-warning-dark)" }}>
                                {summary.adherencePercentage}%
                            </span>
                            <span className="summary-stat-sub">Planned vs Actual alignment</span>
                        </div>

                        <div className="summary-stat-card">
                            <span className="summary-stat-label">Confirmed Meals</span>
                            <span className="summary-stat-value">{summary.confirmedMeals}</span>
                            <span className="summary-stat-sub">Verified portions</span>
                        </div>
                    </div>

                    {/* Main Two-Column Analytics Layout */}
                    <div className="insights-main-grid">
                        {/* LEFT COLUMN: Charts, Adherence & Patterns */}
                        <div className="insights-left-col">
                            {/* Interactive Nutrition Trend Chart */}
                            <div className="trend-chart-card">
                                <div className="chart-header">
                                    <div>
                                        <h3 style={{ margin: "0 0 4px 0", fontSize: "1.1rem", fontWeight: 700 }}>
                                            Estimated {activeConfig.label} Intake
                                        </h3>
                                        <span style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>
                                            Daily breakdown across the last {period} days
                                        </span>
                                    </div>

                                    {/* Metric Selector Tabs */}
                                    <div className="metric-tabs">
                                        {Object.keys(METRIC_CONFIGS).map((mKey) => {
                                            const cfg = METRIC_CONFIGS[mKey];
                                            return (
                                                <button
                                                    key={mKey}
                                                    type="button"
                                                    className={`metric-tab-btn ${selectedMetric === mKey ? "active" : ""}`}
                                                    onClick={() => setSelectedMetric(mKey)}
                                                >
                                                    {cfg.icon} {cfg.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Custom Bar Chart Visual */}
                                <div className="chart-visual-wrapper">
                                    <div className="chart-bars-container">
                                        {nutritionTrend.map((dayItem, idx) => {
                                            const val = dayItem[activeConfig.key] || 0;
                                            const heightPct = Math.min(Math.round((val / chartMax) * 100), 100);
                                            const tooltipText = `${dayItem.date}: ${val} ${activeConfig.unit}`;

                                            return (
                                                <div key={idx} className="chart-bar-column">
                                                    <div
                                                        className="chart-bar-fill"
                                                        style={{ height: `${Math.max(heightPct, 4)}%` }}
                                                        data-tooltip={tooltipText}
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Dates along X-Axis */}
                                    <div className="chart-x-labels">
                                        {nutritionTrend.map((dayItem, idx) => {
                                            // Show every 2nd or 3rd label on larger periods
                                            const showLabel = period === 7 || (period === 14 && idx % 2 === 0) || (period === 30 && idx % 5 === 0);
                                            return (
                                                <div key={idx} className="chart-x-label">
                                                    {showLabel ? dayItem.date.slice(5) : "·"}
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Chart Legend & Target Info */}
                                    <div className="chart-legend">
                                        <span>
                                            Avg Daily: <strong>{nutritionStatus[selectedMetric]?.actual || 0} {activeConfig.unit}</strong>
                                        </span>
                                        <span>
                                            Target: <strong>{targetVal} {activeConfig.unit}</strong>
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Meal Plan Adherence Trend */}
                            <Card
                                title="Meal Plan Adherence"
                                subtitle="Daily alignment between planned nutrition targets and actual consumption"
                                icon="📈"
                            >
                                <div className="adherence-row-list">
                                    {nutritionTrend
                                        .filter((d) => d.mealsLogged > 0)
                                        .slice(-7)
                                        .map((d, i) => (
                                            <div key={i} className="adherence-row-item">
                                                <span className="adherence-date-label">{d.date.slice(5)}</span>
                                                <div className="adherence-bar-track">
                                                    <div
                                                        className="adherence-bar-value"
                                                        style={{ width: `${d.adherence}%` }}
                                                    />
                                                </div>
                                                <span className="adherence-score-tag">{d.adherence}%</span>
                                            </div>
                                        ))}
                                </div>
                                {positiveTrends.length > 0 && (
                                    <div style={{
                                        marginTop: "14px",
                                        padding: "10px 14px",
                                        background: "var(--color-primary-surface)",
                                        borderRadius: "var(--radius-md)",
                                        fontSize: "0.85rem",
                                        color: "var(--color-primary-darker)",
                                        fontWeight: 500
                                    }}>
                                        💡 {positiveTrends[0].description}
                                    </div>
                                )}
                            </Card>

                            {/* Patterns NutriLens Found */}
                            <Card
                                title="Patterns NutriLens Found"
                                subtitle="Recurring nutrition behaviors and routines identified from your logged data"
                                icon="🔍"
                            >
                                <div className="pattern-cards-list">
                                    {patterns.map((pat) => (
                                        <div key={pat.id} className="pattern-item-card">
                                            <div className="pattern-item-icon">{pat.icon}</div>
                                            <div className="pattern-item-content">
                                                <h4 className="pattern-item-title">{pat.title}</h4>
                                                <p className="pattern-item-desc">{pat.description}</p>
                                                {pat.recommendation && (
                                                    <div className="pattern-item-recom">
                                                        👉 {pat.recommendation}
                                                    </div>
                                                )}
                                                {pat.action && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => navigate(pat.action.targetRoute)}
                                                    >
                                                        {pat.action.label}
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>

                            {/* Quick Food Swaps Catalog */}
                            {quickFoodSwaps.length > 0 && (
                                <Card
                                    title="Quick Food Swaps"
                                    subtitle="Practical food alternatives to bridge nutrient gaps seamlessly"
                                    icon="🔄"
                                >
                                    <table className="swaps-table">
                                        <thead>
                                            <tr>
                                                <th>Focus Area</th>
                                                <th>Recommended Food Swaps</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {quickFoodSwaps.map((swap, idx) => (
                                                <tr key={idx}>
                                                    <td>
                                                        <strong>{swap.category}</strong>
                                                        <div style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>
                                                            {swap.missingFood}
                                                        </div>
                                                    </td>
                                                    <td>{swap.options.join(" • ")}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </Card>
                            )}
                        </div>

                        {/* RIGHT COLUMN: Gaps, Recommendations, Focus Areas & Positive Routine */}
                        <div className="insights-right-col">
                            {/* NutriLens Recommendation Hero Box */}
                            <div className="recommendation-card">
                                <div className="recommendation-title">
                                    <span>🌱</span>
                                    <span>NutriLens Recommendation</span>
                                </div>
                                <p className="recommendation-text">{recommendation.text}</p>
                                <div className="recommendation-actions">
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() => navigate("/meal-planner-builder")}
                                    >
                                        Adjust Meal Plan
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => navigate("/ai-coach")}
                                    >
                                        Ask AI Coach
                                    </Button>
                                </div>
                            </div>

                            {/* Possible Nutrition Gaps (Nutrition Pattern Card) */}
                            <Card
                                title="Possible Nutrition Gaps"
                                subtitle="Estimated daily intake vs planned targets"
                                icon="🎯"
                            >
                                <div className="status-grid">
                                    {["protein", "iron", "calcium", "fiber"].map((key) => {
                                        const stat = nutritionStatus[key];
                                        if (!stat) return null;
                                        const cfg = METRIC_CONFIGS[key];

                                        return (
                                            <div key={key} className="status-card">
                                                <div className="status-card-header">
                                                    <span className="status-card-name">
                                                        {cfg.icon} {cfg.label}
                                                    </span>
                                                    <Badge variant={getBadgeVariant(stat.status)}>
                                                        {stat.label}
                                                    </Badge>
                                                </div>
                                                <div className="status-card-values">
                                                    {stat.actual} <span style={{ fontSize: "0.85rem", fontWeight: 500 }}>{stat.unit}</span>
                                                </div>
                                                <span className="status-card-target">
                                                    Target: {stat.target} {stat.unit}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                                <div style={{
                                    marginTop: "12px",
                                    fontSize: "0.85rem",
                                    color: "var(--color-text-secondary)",
                                    lineHeight: 1.4
                                }}>
                                    ⚠️ NutriLens identifies patterns from logged meals. These estimates are not a medical diagnosis.
                                </div>
                            </Card>

                            {/* Top Focus Areas */}
                            <Card
                                title="Your Top Focus Areas"
                                subtitle="Highest-leverage habit adjustments driven by your logged data"
                                icon="🎯"
                            >
                                <div className="focus-areas-list">
                                    {focusAreas.map((fa, i) => (
                                        <div key={fa.id || i} className="focus-area-card">
                                            <div>
                                                <h4 className="focus-area-title">{fa.title}</h4>
                                                <p className="focus-area-desc">{fa.description}</p>
                                            </div>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => navigate(fa.targetRoute || "/ai-coach")}
                                            >
                                                {fa.actionLabel || "Ask AI Coach"}
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </Card>

                            {/* Positive Routine Trend Card */}
                            <div className="positive-trends-card">
                                <div className="positive-trends-header">
                                    <span>🌟</span>
                                    <span>You're Building a Consistent Routine</span>
                                </div>
                                <div className="positive-trends-list">
                                    {positiveTrends.map((pt, i) => (
                                        <div key={i} className="positive-trend-item">
                                            <span>✓</span>
                                            <span>{pt.description}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Medical & Data Explanation Footer */}
                    <div className="insights-disclaimer">
                        {insights?.disclaimer ||
                            "Nutrition values shown here are estimates based on your logged meals, confirmed foods, estimated portions, and available nutrition reference data. These estimates are not a medical diagnosis."}
                    </div>
                </>
            )}
        </div>
    );
}

export default NutritionInsightsPage;
