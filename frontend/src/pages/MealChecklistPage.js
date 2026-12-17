import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { getMealAnalysis, getMealPhotoBlobUrl } from "../api/mealAnalysisApi";
import { getTodayMealLogs } from "../api/mealLogApi";
import PageHeader from "../components/common/PageHeader";
import Card from "../components/common/Card";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import ProgressBar from "../components/common/ProgressBar";
import LoadingState from "../components/common/LoadingState";
import EmptyState from "../components/common/EmptyState";
import "./MealChecklist.css";

function MealChecklistPage() {
    const navigate = useNavigate();
    const location = useLocation();

    const [loading, setLoading] = useState(true);
    const [analysisData, setAnalysisData] = useState(null);
    const [photoBlobUrl, setPhotoBlobUrl] = useState(null);
    const [error, setError] = useState("");

    // Identify target meal log ID from router state or fetch latest today log
    const passedLogId = location.state?.mealLogId;

    useEffect(() => {
        let isMounted = true;

        const loadAnalysis = async () => {
            try {
                setLoading(true);
                let targetId = passedLogId;

                // If no log ID passed in state, look up latest meal log today
                if (!targetId) {
                    const todayRes = await getTodayMealLogs();
                    if (todayRes?.mealLogs && todayRes.mealLogs.length > 0) {
                        // Pick the most recent confirmed or analyzed log
                        const latest = todayRes.mealLogs[todayRes.mealLogs.length - 1];
                        targetId = latest._id;
                    }
                }

                if (!targetId) {
                    if (isMounted) setLoading(false);
                    return;
                }

                // Fetch detailed analysis
                const res = await getMealAnalysis(targetId);
                if (isMounted && res) {
                    setAnalysisData(res);

                    // Fetch protected photo blob if photo exists
                    if (res.mealLog?.photo?.storageKey) {
                        try {
                            const blobUrl = await getMealPhotoBlobUrl(targetId);
                            if (isMounted) {
                                setPhotoBlobUrl(blobUrl);
                                activeBlobUrl = blobUrl;
                            }
                        } catch (photoErr) {
                            console.warn("Could not load photo blob:", photoErr);
                        }
                    }
                }
            } catch (err) {
                console.error("Failed to load meal analysis:", err);
                if (isMounted) setError("Unable to load meal analysis details. Please try again.");
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        let activeBlobUrl = null;
        loadAnalysis();

        return () => {
            isMounted = false;
            if (activeBlobUrl) URL.revokeObjectURL(activeBlobUrl);
        };
    }, [passedLogId]);

    if (loading) {
        return <LoadingState message="Calculating planned vs. actual nutritional variance…" fullPage />;
    }

    if (!analysisData || !analysisData.analysis) {
        return (
            <div className="checklist-page">
                <PageHeader
                    title="Planned vs. Actual Analysis"
                    subtitle="Side-by-side comparison of planned nutritional targets against recognized dietary intake."
                    badge={<Badge variant="neutral" dot>No Active Log</Badge>}
                />

                <Card variant="elevated">
                    <EmptyState
                        icon="⚖️"
                        title="No Meal Analysis Available Yet"
                        description="Log a meal with photo recognition from your daily schedule to see a side-by-side nutritional breakdown against your plan."
                        action={
                            <Button
                                variant="primary"
                                icon="📸"
                                size="lg"
                                onClick={() => navigate("/meal-analysis")}
                            >
                                Log a Meal Now
                            </Button>
                        }
                    />
                </Card>
            </div>
        );
    }

    const { analysis, mealLog, nextScheduledMeal } = analysisData;
    const mealTypeCap = (analysis.mealType || "meal").charAt(0).toUpperCase() + (analysis.mealType || "meal").slice(1);
    const adherence = analysis.adherencePercentage || 0;

    return (
        <div className="checklist-page">
            {/* Screen 3 Header */}
            <PageHeader
                title={`${mealTypeCap} Analysis 🍽️`}
                subtitle={`Here's how your actual ${analysis.mealType || "meal"} compared with today's plan.`}
                badge={<Badge variant="success" dot>{mealTypeCap} • Analyzed</Badge>}
                action={
                    <div style={{ display: "flex", gap: "10px" }}>
                        <Button
                            variant="secondary"
                            onClick={() => navigate("/dashboard")}
                        >
                            ← Schedule
                        </Button>
                        <Button
                            variant="primary"
                            icon="💡"
                            onClick={() => navigate("/ai-coach")}
                        >
                            Ask AI Coach
                        </Button>
                    </div>
                }
            />

            {error && (
                <div style={{
                    padding: "12px 18px",
                    background: "var(--color-danger-surface)",
                    color: "var(--color-danger-dark)",
                    border: "1px solid var(--color-danger-border)",
                    borderRadius: "var(--radius-md)",
                    fontWeight: 600,
                    fontSize: "0.9rem"
                }}>
                    ⚠️ {error}
                </div>
            )}

            {/* Hero Summary Grid */}
            <div className="checklist-hero-grid">
                {/* Adherence Card */}
                <Card
                    title="Your Meal at a Glance"
                    icon="🎯"
                    variant="elevated"
                >
                    <div className="adherence-score-box">
                        <span className="adherence-score-number">
                            {(analysis.isInsufficientData || analysis.itemsSummary?.totalActual === 0 || analysis.isUnplanned || analysis.itemsSummary?.totalPlanned === 0) ? "--" : `${adherence}%`}
                        </span>
                        <span
                            className="adherence-score-status"
                            style={{
                                color: (analysis.isInsufficientData || analysis.itemsSummary?.totalActual === 0 || analysis.isUnplanned || analysis.itemsSummary?.totalPlanned === 0)
                                    ? "var(--color-text-secondary)"
                                    : adherence >= 80
                                        ? "var(--color-primary-dark)"
                                        : adherence >= 50
                                            ? "var(--color-warning-dark)"
                                            : "var(--color-text-secondary)"
                            }}
                        >
                            {(analysis.isInsufficientData || analysis.itemsSummary?.totalActual === 0)
                                ? "Analysis Pending"
                                : (analysis.isUnplanned || analysis.itemsSummary?.totalPlanned === 0)
                                    ? "Unplanned Meal"
                                    : adherence >= 80
                                        ? "Optimal Plan Match"
                                        : adherence >= 50
                                            ? "Moderate Match"
                                            : "Varied Intake"}
                        </span>
                    </div>

                    <ProgressBar
                        value={(analysis.isInsufficientData || analysis.itemsSummary?.totalActual === 0 || analysis.isUnplanned || analysis.itemsSummary?.totalPlanned === 0) ? 0 : adherence}
                        max={100}
                        color={(analysis.isInsufficientData || analysis.itemsSummary?.totalActual === 0 || analysis.isUnplanned || analysis.itemsSummary?.totalPlanned === 0) ? "neutral" : adherence >= 80 ? "primary" : adherence >= 50 ? "amber" : "blue"}
                        showLabel
                        label={(analysis.isUnplanned || analysis.itemsSummary?.totalPlanned === 0)
                            ? `${analysis.itemsSummary?.totalActual || 0} items logged (unplanned)`
                            : `${analysis.itemsSummary?.matchedCount || 0} of ${analysis.itemsSummary?.totalPlanned || 0} planned items matched`}
                    />

                    <div className="adherence-stats-row">
                        <div className="adherence-stat-chip">
                            <strong>{analysis.itemsSummary?.totalPlanned || 0}</strong> Planned
                        </div>
                        <div className="adherence-stat-chip">
                            <strong>{analysis.itemsSummary?.totalActual || 0}</strong> Actual
                        </div>
                        <div className="adherence-stat-chip">
                            <strong>{analysis.itemsSummary?.matchedCount || 0}</strong> Matched
                        </div>
                    </div>
                </Card>

                {/* Checklist Execution State */}
                <Card
                    title="Daily Checklist Status"
                    icon="📋"
                    variant="elevated"
                >
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", margin: "10px 0" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>{mealTypeCap} Logged</span>
                            {(mealLog?.photo?.storageKey || (mealLog?.confirmedFoods && mealLog.confirmedFoods.length > 0)) ? (
                                <Badge variant="success">✓ Completed</Badge>
                            ) : (
                                <Badge variant="warning">Incomplete</Badge>
                            )}
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>AI Food Recognition</span>
                            {(mealLog?.recognitionStatus === "confirmed" || (mealLog?.confirmedFoods && mealLog.confirmedFoods.length > 0) || (mealLog?.detectedFoods && mealLog.detectedFoods.length > 0)) ? (
                                <Badge variant="success">✓ Analyzed</Badge>
                            ) : mealLog?.recognitionStatus === "failed" ? (
                                <Badge variant="danger">Failed / Manual</Badge>
                            ) : mealLog?.recognitionStatus === "analyzing" ? (
                                <Badge variant="info">Analyzing…</Badge>
                            ) : (
                                <Badge variant="neutral">Pending</Badge>
                            )}
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>Compared with Plan</span>
                            {(analysis.itemsSummary?.totalPlanned > 0 && analysis.itemsSummary?.totalActual > 0) ? (
                                <Badge variant="success">✓ Completed</Badge>
                            ) : (analysis.itemsSummary?.totalActual > 0 && analysis.itemsSummary?.totalPlanned === 0) ? (
                                <Badge variant="info">Logged (No Plan)</Badge>
                            ) : (
                                <Badge variant="warning">Unavailable</Badge>
                            )}
                        </div>
                    </div>
                    <div style={{ fontSize: "0.88rem", color: "var(--color-text-secondary)", marginTop: "8px" }}>
                        Consumption logged: <strong>{mealLog.consumptionAmount?.toUpperCase()} (approx. {mealLog.consumptionAmount === "most" ? "75%" : mealLog.consumptionAmount === "half" ? "50%" : mealLog.consumptionAmount === "small" ? "25%" : mealLog.consumptionAmount === "custom" ? `${mealLog.customConsumptionPercentage || 100}%` : "100%"})</strong>
                    </div>
                    {(mealLog.userNotes || analysis.userNotes) && (
                        <div style={{
                            marginTop: "12px",
                            padding: "10px 14px",
                            background: "var(--color-surface-hover)",
                            borderLeft: "3px solid var(--color-primary)",
                            borderRadius: "var(--radius-sm)",
                            fontSize: "0.85rem",
                            color: "var(--color-text-main)"
                        }}>
                            <span style={{ fontWeight: 700, color: "var(--color-primary-darker)" }}>📝 Meal Notes: </span>
                            <span>{mealLog.userNotes || analysis.userNotes}</span>
                        </div>
                    )}
                </Card>

                {/* Up Next Card */}
                {nextScheduledMeal && (
                    <Card
                        title="Up Next"
                        icon="🔔"
                        variant="subtle"
                    >
                        <div style={{ fontWeight: 800, fontSize: "1.05rem", color: "var(--color-primary-darker)", marginTop: "4px" }}>
                            {nextScheduledMeal.mealType?.toUpperCase()} • {nextScheduledMeal.scheduledTime}
                        </div>
                        <div style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", margin: "4px 0 12px" }}>
                            {nextScheduledMeal.foodItems}
                        </div>
                        <Badge variant="info">Smart Meal Alarm Active</Badge>
                    </Card>
                )}
            </div>

            {/* Primary Section: Planned vs Actual Breakdown + Uploaded Photo */}
            <div style={{
                display: "grid",
                gridTemplateColumns: photoBlobUrl ? "2fr 1fr" : "1fr",
                gap: "var(--space-6)"
            }}>
                {/* Side-by-Side Comparison Card */}
                <Card
                    title="Planned vs. Actual Breakdown"
                    subtitle={`Comparing ${analysis.plannedMealTitle || "today's recipe"} against your confirmed meal intake`}
                    icon="⚖️"
                    variant="elevated"
                >
                    <div className="comparison-side-by-side">
                        {/* Planned Column */}
                        <div className="comparison-column-card">
                            <div className="comparison-col-title">
                                <span>📋</span> Planned {mealTypeCap}
                            </div>
                            <div className="comparison-items-list">
                                {analysis.matchedItems.concat(analysis.missingItems).map((item, idx) => (
                                    <div key={idx} className="comparison-item-row">
                                        <div>
                                            <div className="comparison-item-name">{item.plannedName}</div>
                                            <div className="comparison-item-portion">{item.plannedPortion}</div>
                                        </div>
                                        <Badge variant="neutral">Planned</Badge>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Actual Column */}
                        <div className="comparison-column-card">
                            <div className="comparison-col-title">
                                <span>🍽️</span> Actual Intake
                            </div>
                            <div className="comparison-items-list">
                                {analysis.matchedItems.map((item, idx) => (
                                    <div key={`m_${idx}`} className="comparison-item-row">
                                        <div>
                                            <div className="comparison-item-name">{item.actualName}</div>
                                            <div className="comparison-item-portion">{item.actualPortion}</div>
                                        </div>
                                        <Badge variant="success">✓ Matched</Badge>
                                    </div>
                                ))}

                                {analysis.missingItems.map((item, idx) => (
                                    <div key={`ms_${idx}`} className="comparison-item-row" style={{ opacity: 0.85, borderColor: "var(--color-warning-border)" }}>
                                        <div>
                                            <div className="comparison-item-name" style={{ color: "var(--color-warning-dark)" }}>{item.plannedName}</div>
                                            <div className="comparison-item-portion">Not consumed / missing</div>
                                        </div>
                                        <Badge variant="warning">⚠ Missing</Badge>
                                    </div>
                                ))}

                                {analysis.additionalItems?.map((item, idx) => (
                                    <div key={`ad_${idx}`} className="comparison-item-row" style={{ borderColor: "var(--color-blue-200)" }}>
                                        <div>
                                            <div className="comparison-item-name">{item.actualName}</div>
                                            <div className="comparison-item-portion">{item.actualPortion}</div>
                                        </div>
                                        <Badge variant="info">+ Additional</Badge>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div style={{
                        marginTop: "16px",
                        padding: "10px 14px",
                        background: "var(--color-surface-hover)",
                        borderRadius: "var(--radius-md)",
                        fontSize: "0.85rem",
                        color: "var(--color-text-secondary)",
                        fontWeight: 600
                    }}>
                        ℹ️ <strong>Result:</strong> {analysis.itemsSummary?.matchedCount || 0} of {analysis.itemsSummary?.totalPlanned || 0} planned items matched.
                    </div>
                </Card>

                {/* Photo Card (if photo exists) */}
                {photoBlobUrl && (
                    <Card
                        title="Uploaded Meal"
                        subtitle="Based on your confirmed meal photo"
                        icon="📸"
                        variant="default"
                    >
                        <div className="checklist-photo-view">
                            <img
                                src={photoBlobUrl}
                                alt="Confirmed meal plate"
                                className="checklist-photo-img"
                            />
                        </div>
                        <div style={{ fontSize: "0.88rem", color: "var(--color-text-muted)", textAlign: "center" }}>
                            Securely stored in your personal NutriLens vault.
                        </div>
                    </Card>
                )}
            </div>

            {/* Estimated Nutrition Comparison Table */}
            <Card
                title="Estimated Nutrition Comparison"
                subtitle="Calculated from recognized food items, portion sizes, and reported consumption amount"
                icon="📊"
                variant="elevated"
            >
                <div className="nutrition-table-container">
                    <table className="nutrition-delta-table">
                        <thead>
                            <tr>
                                <th>Nutrient</th>
                                <th>Planned Target</th>
                                <th>Estimated Actual</th>
                                <th>Difference (Delta)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {analysis.nutritionComparison?.map((row, idx) => {
                                const diff = row.difference;
                                const isZero = Math.abs(diff) < 0.1;
                                const isPositive = diff > 0;

                                let pillClass = "optimal";
                                if (row.nutrient === "Calories" || row.nutrient === "Protein") {
                                    if (diff < -50 || (row.nutrient === "Protein" && diff < -5)) {
                                        pillClass = "attention";
                                    } else if (diff > 50 || (row.nutrient === "Protein" && diff > 5)) {
                                        pillClass = "surplus";
                                    }
                                }

                                return (
                                    <tr key={idx}>
                                        <td style={{ fontWeight: 700 }}>{row.nutrient}</td>
                                        <td>{row.planned} {row.unit}</td>
                                        <td style={{ fontWeight: 700 }}>{row.actual} {row.unit}</td>
                                        <td>
                                            <span className={`delta-pill ${pillClass}`}>
                                                {isZero ? "0" : isPositive ? `+${diff}` : `${diff}`} {row.unit}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginTop: "14px" }}>
                    * Actual nutrition is estimated from confirmed foods, estimated portions, and selected consumption amount. Not intended as laboratory measurement.
                </p>
            </Card>

            {/* NutriLens Insight & Possible Nutrition Gap */}
            <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                gap: "var(--space-6)"
            }}>
                {/* NutriLens Insight */}
                <Card
                    title="NutriLens Insight"
                    subtitle="Rule-grounded pattern evaluation of today's meal execution"
                    icon="💡"
                    variant="elevated"
                >
                    <div style={{
                        padding: "16px",
                        background: "var(--color-primary-surface)",
                        border: "1px solid var(--color-primary-border)",
                        borderRadius: "var(--radius-lg)",
                        fontSize: "0.95rem",
                        lineHeight: 1.6,
                        color: "var(--color-primary-darker)",
                        fontWeight: 500
                    }}>
                        {analysis.insight}
                    </div>

                    <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginTop: "12px" }}>
                        ℹ️ NutriLens insights are personalized nutritional observations and do not constitute clinical health diagnoses.
                    </p>
                </Card>

                {/* Possible Nutrition Gap */}
                <Card
                    title="Possible Nutrition Gap"
                    subtitle="Single-meal relative variances against your target intake"
                    icon="🔬"
                    variant="default"
                >
                    <div className="gaps-grid">
                        {analysis.possibleNutritionGaps?.slice(0, 4).map((gap, idx) => (
                            <div key={idx} className={`gap-card-item ${gap.level === "attention" ? "attention" : ""}`}>
                                <div className="gap-nutrient-name">{gap.nutrient}</div>
                                <div
                                    className="gap-nutrient-status"
                                    style={{
                                        color: gap.level === "attention" ? "var(--color-warning-dark)" : gap.level === "surplus" ? "var(--color-blue-700)" : "var(--color-primary-dark)"
                                    }}
                                >
                                    {gap.status}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div style={{
                        fontSize: "0.88rem",
                        color: "var(--color-text-secondary)",
                        background: "var(--color-surface-hover)",
                        padding: "10px 12px",
                        borderRadius: "var(--radius-md)",
                        marginTop: "8px"
                    }}>
                        💡 <strong>Context:</strong> Single-meal differences do not establish a nutrient deficiency. NutriLens looks for repeated patterns across multiple meals.
                    </div>
                </Card>
            </div>

            {/* Food Swaps / Complete Your Meal */}
            <Card
                title="Complete Your Meal"
                subtitle="Practical, healthy food alternatives to balance missing planned nutrients"
                icon="🔄"
                variant="elevated"
            >
                {analysis.foodSwapSuggestions?.length > 0 ? (
                    <div className="swaps-list-container">
                        {analysis.foodSwapSuggestions.map((item, idx) => (
                            <div key={idx} className="swap-item-group">
                                <div className="swap-missing-header">
                                    <span>⚠️ Missing from plan:</span>
                                    <strong>{item.missingFood}</strong>
                                </div>

                                <div className="swap-options-container">
                                    {item.suggestions?.map((sug, sIdx) => (
                                        <div key={sIdx} className="swap-option-row">
                                            <div>
                                                <strong>{sug.name}</strong>
                                                <div style={{ fontSize: "0.88rem", color: "var(--color-text-secondary)", marginTop: "2px" }}>
                                                    {sug.benefit}
                                                </div>
                                            </div>
                                            <Badge variant="info">Recommended</Badge>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div style={{
                        padding: "var(--space-6)",
                        textAlign: "center",
                        color: "var(--color-text-secondary)"
                    }}>
                        <span style={{ fontSize: "2rem" }}>🎉</span>
                        <div style={{ fontWeight: 700, margin: "8px 0 4px", color: "var(--color-text-main)" }}>
                            All planned ingredients were consumed!
                        </div>
                        <div style={{ fontSize: "0.85rem" }}>
                            No food swaps needed for this meal. You're right on target with today's plan.
                        </div>
                    </div>
                )}
            </Card>

            {/* Bottom Actions Navigation */}
            <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "var(--space-4) 0",
                gap: "12px",
                flexWrap: "wrap"
            }}>
                <Button
                    variant="subtle"
                    onClick={() => navigate("/dashboard")}
                >
                    ← Back to Dashboard Schedule
                </Button>

                <div style={{ display: "flex", gap: "10px" }}>
                    <Button
                        variant="secondary"
                        icon="📸"
                        onClick={() => navigate("/meal-analysis")}
                    >
                        Log Another Meal
                    </Button>
                    <Button
                        variant="primary"
                        icon="💡"
                        onClick={() => navigate("/ai-coach")}
                    >
                        Continue to Today's Insights →
                    </Button>
                </div>
            </div>
        </div>
    );
}

export default MealChecklistPage;
