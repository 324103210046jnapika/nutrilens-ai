# NutriLens AI - College Project Demo Readiness Report

**Date**: October 29, 2026  
**Auditor Roles**: Senior ML Engineer, Computer Vision Specialist, Backend Systems Engineer, QA Lead  
**Project Root**: `D:\nutrition-app`  
**CV Workspace**: `D:\nutrition-app\backend\python_cv`  

---

## 1. Executive Summary & Final Verdict

### Final Verdict: **READY FOR CONTROLLED COLLEGE PROJECT DEMONSTRATION**

The NutriLens AI application has completed end-to-end verification across its application stack (React 19 frontend, Express/Node.js backend, MongoDB persistence, and hybrid AI vision). 

The application is **prepared for an academic / capstone demonstration** using the primary cloud vision configuration (`RECOGNITION_PROVIDER=gemini`) with local CV fallback. It accurately displays 2D bounding box overlays, calculates calibrated South Asian and Western nutritional macros deterministically, supports dynamic portion adjustments (e.g., 50% consumption scaling), and flags uncalibrated ingredients with visible uncertainty warnings.

> [!WARNING]
> **Enterprise Production Release Status**: **NOT PRODUCTION READY**.
> The local standalone detector (`models/best.pt`) is limited to 16 classes and exhibits crutch full-frame boxes. The candidate training dataset (`dataset_candidate_v4`) remains **78.8% poisoned** by legacy synthetic dummy templates (`[0.50, 0.50, 0.92, 0.92]`). **The V4 candidate dataset must NOT be used for model training until full annotation remediation is complete.** Zero models were trained during this evaluation to safeguard model integrity.

> [!IMPORTANT]
> **Medical & Dietary Disclaimer**: All food recognition outputs, portions, and nutritional values provided by NutriLens AI are approximations intended solely for personal demonstration and educational tracking. **They are not medical diagnoses, certified clinical dietary advice, or guaranteed exact measurements.** External cloud vision availability is intermittent and subject to network latency, timeouts, and quota limits; recognition accuracy is never guaranteed.

---

## 2. End-to-End Workflow Verification Matrix

The test suite ([`backend/scratch/verify_all_requirements.js`](file:///D:/nutrition-app/backend/scratch/verify_all_requirements.js)) was executed in two distinct sequential runs. The table below documents both runs transparently:

| Workflow Step | Run 1 Result | Run 2 Result | Empirical Evidence / Root Cause |
| :--- | :--- | :--- | :--- |
| **1. Model Checksums & Quarantine** | **PASS** | **PASS** | `models/best.pt`: `4CCEFC941BD8B12502631C6C51C88F6D` (Intact).<br>`runs_candidate_v3_1`: `5CA3EF7E2B44FA240EB5AFF09CF3A137` (Quarantined).<br>10 frozen independent test images verified intact. |
| **2. Auth & User Lifecycle** | **PASS** | **PASS** | Disposable test registration (`POST /api/auth/register`) and login (`POST /api/auth/login`). Status 201 Created; Status 200 OK; JWT Bearer token acquired. |
| **3. Meal Creation & Photo Upload** | **PASS** | **PASS** | `POST /api/meal-logs` followed by multipart upload `POST /api/meal-logs/:id/photo`. Photo stored in `uploads/meals/` with unique UUID key (`meal_...jpg`). |
| **4. AI Vision Provider & 2D Boxes** | **PASS (Gemini)** | **PASS (Fallback)** | **Run 1**: Real Gemini Vision call succeeded (`gemini-3.1-flash-lite`); generated 4 items with 2D boxes.<br>**Run 2**: Gemini timed out after 10s; local fallback engaged (`trained-cv-yolov8`), status 200, flagged `isFallback: true`, `uncertain: true`. |
| **5. South Asian Nutrition Lookup** | **FAIL** | **PASS** | **Run 1**: Failed because `unrecognized_alien_dish_xyz` concatenated into `unrecognize`**dal**`ien` and matched `dal`.<br>**Run 2**: Passed after token/underscore normalization fix. All 6 South Asian dishes and unknown food verified. |
| **6. Uncertainty & Uncalibrated Flagging**| **PASS** | **PASS** | Unrecognized items receive `isCalibrated: false`, `isGenericEstimate: true`; confidence capped to $\le 0.45$; UI displays `⚠️ 45% • Review suggestion`. |
| **7. Totals & Portion Scaling** | **PASS** | **PASS** | `PUT /api/meal-logs/:id` updating South Asian meal items and 50% consumption scaling.<br>100% meal total: 408 kcal, 12.2g P, 55.6g C, 14.7g F.<br>50% consumption total: 204 kcal (Exact 50%). |
| **8. Dashboard & Today's Retrieval** | **PASS** | **PASS** | `GET /api/meal-logs/today` with Bearer auth token. Status 200; retrieved logged meal with full nutrient rollup and photo metadata. |
| **9. Isolated Test Data Cleanup** | **PASS** | **PASS** | `DELETE /api/meal-logs/:id` and MongoDB user deletion. Test meal log purged from database; test photo deleted; test user removed. |
| **10. Frontend Production Build** | **PASS** | **PASS** | `npm run build` executed on React SPA (`D:\nutrition-app\frontend`). Compiled successfully with **0 errors** (132.48 kB gzipped JS). |
| **11. Backend Automated Test Runner** | **FAIL (Expected)**| **FAIL (Expected)**| `npm test` in `backend/` exits with code 1 (`"Error: no test specified"` because no test script is configured in `package.json`). |
| **12. Standalone Trained CV Detector** | **BLOCKED** | **BLOCKED** | Passed 12 structural smoke tests in `test_trained_food_detector.js`, but exhibits known full-frame crutches and false chicken on fish/eggs. |

---

## 3. Detailed Breakdown of the Two Verification Runs

### Run 1: Initial Execution (Gemini Vision Succeeded, Nutrition Lookup Failed)
- **Step 1 (Models & Checksums)**: Passed.
- **Step 2 (Nutrition Lookup)**: **FAILED**.
  - Target South Asian foods (`idli`, `dosa`, `sambar`, `coconut chutney`, `biryani`, `roti`) returned correct values.
  - However, the unknown food test string `"unrecognized_alien_dish_xyz"` incorrectly matched `"dal"` (`calories: 116, category: 'Legumes'`).
  - *Bug Analysis*: `normalizeFoodName` used `.replace(/[^a-z0-9\s]/g, "")`, which stripped underscores without replacing them with spaces. The string became `unrecognizedaliendishxyz`. The substring check `normalized.includes("dal")` matched the substring `...d` + `al...` across word boundaries.
- **Step 3 (Core REST Workflow)**: Passed with Google Gemini Vision.
  - The live API endpoint `POST /api/meal-logs/:id/analyze` called Google Gemini (`gemini-3.1-flash-lite`).
  - Gemini returned within the 10-second window, identifying:
    1. `oatmeal with chia seeds`: 170 kcal, Conf: 0.95, Box: `[203, 198, 804, 797]`
    2. `raspberries`: 31 kcal, Conf: 0.98, Box: `[236, 255, 797, 769]`
    3. `blueberries`: 23 kcal, Conf: 0.95, Box: `[267, 403, 725, 715]`
    4. `granola`: 36 kcal, Conf: 0.45, Box: `[203, 303, 750, 783]` (Uncalibrated; confidence capped to 0.45).
  - Outcome correctly marked `uncertain: true` due to the uncalibrated item.

### Run 2: Re-Test After Normalization Fix (Nutrition Passed, Gemini Timed Out)
- **Fix Applied**: `normalizeFoodName` was updated in [`nutritionDatabaseService.js`](file:///D:/nutrition-app/backend/services/nutritionDatabaseService.js) to replace underscores and hyphens with whitespace (`.replace(/[_\-]+/g, " ")`) and enforce whole-word token matching.
- **Step 1 (Models & Checksums)**: Passed.
- **Step 2 (Nutrition Lookup)**: **PASSED**.
  - `"unrecognized_alien_dish_xyz"` correctly returned `matchKey: undefined`, `isCalibrated: false`, `isGenericEstimate: true`.
  - All 6 South Asian target dishes matched exact calibrated figures.
- **Step 3 (Core REST Workflow)**: Passed with Trained CV Fallback.
  - The live call to Gemini API hit the 10-second timeout threshold (`ETIMEDOUT`).
  - The application caught the timeout gracefully and automatically invoked [`trainedCvRecognitionProvider.js`](file:///D:/nutrition-app/backend/services/recognition/trainedCvRecognitionProvider.js).
  - Output returned: `engine: "trained-cv-yolov8"`, `isFallback: true`, `fallbackReason: "Gemini request timed out (10s limit)"`, `outcome: "uncertain"`.
  - Detected items:
    1. `Berries`: 43 kcal, Conf: 0.34, Box: `[1, 5, 992, 997]` (full-frame box).
    2. `Garden Salad`: 36 kcal, Conf: 0.21, Box: `[2, 5, 986, 998]` (full-frame box).
  - Machine-readable results saved to [`e2e_verification_results.json`](file:///D:/nutrition-app/backend/python_cv/e2e_verification_results.json).

---

## 4. Architectural Findings & Data Consistency

### 4.1 Schema Persistence vs Runtime Flags
- `isCalibrated` and `isGenericEstimate` are dynamically computed attributes returned by [`nutritionDatabaseService.lookupNutrition()`](file:///D:/nutrition-app/backend/services/nutritionDatabaseService.js).
- **They are NOT persisted as dedicated fields in the MongoDB `MealLog` schema** ([`backend/models/MealLog.js`](file:///D:/nutrition-app/backend/models/MealLog.js)), preserving the strict requirement not to alter database schemas.
- **Consistency Enforcement**:
  - Uncalibrated items receive capped `confidence: 0.45`, which is stored in the database.
  - The frontend reads `confidence < 0.60` to render the `⚠️ 45% • Review suggestion` badge and `.review-needed` card styling.
  - The API response explicitly attaches `uncertain: true` and a user-facing warning disclaimer.

### 4.2 Manual Correction Without Ghost Values
- When a user edits an item on [`MealAnalysisPage.js`](file:///D:/nutrition-app/frontend/src/pages/MealAnalysisPage.js), `saveFoodEdit()` deterministically recalculates macros using `estimateFoodNutrition(name, grams)`.
- When an item is removed via `removeFoodItem()`, it is completely purged from `confirmedFoods`.
- When `PUT /api/meal-logs/:id` is submitted, [`mealLogController.js`](file:///D:/nutrition-app/backend/controllers/mealLogController.js) recalculates total calories and macronutrients strictly from the confirmed array and consumption multiplier (`full` vs `half` vs `custom`).
- Tested: Replacing detections with 2 Idlis (120g), 1 Sambar (180g), and 2 tbsp Chutney (50g) recalculated the total to exactly **408 kcal** (100%) and **204 kcal** (50%), without retaining ghost values.

---

## 5. Files Modified & Backup Registry

| File Path | Backup Path | Summary of Edits |
| :--- | :--- | :--- |
| `D:\nutrition-app\backend\services\nutritionDatabaseService.js` | `...nutritionDatabaseService.js.bak` | Added verified nutritional profiles for 6 South Asian dishes. Updated token normalization to replace underscores with spaces and enforce word-boundary matching. Added `isCalibrated` and `isGenericEstimate`. |
| `D:\nutrition-app\backend\python_cv\predict_foods.py` | `...predict_foods.py.bak` | Added portion defaults and categories for 8 Indian food classes in `FOOD_INFO_MAP`. |
| `D:\nutrition-app\frontend\src\pages\MealAnalysisPage.js` | `...MealAnalysisPage.js.bak` | Synchronized `NUTRITION_CATALOG` and `estimateFoodNutrition()` with South Asian staples. |
| `D:\nutrition-app\backend\controllers\mealLogController.js` | `...mealLogController.js.bak` | Enhanced `analyzeMeal` to detect uncalibrated items and low-confidence predictions, setting `uncertain: true` and explanatory warning disclaimers. |
| `D:\nutrition-app\backend\services\recognition\geminiRecognitionProvider.js` | `...geminiRecognitionProvider.js.bak` | Capped confidence to 0.45 for uncalibrated foods to trigger review warning in UI. |
| `D:\nutrition-app\backend\services\recognition\trainedCvRecognitionProvider.js` | `...trainedCvRecognitionProvider.js.bak` | Passed through `isCalibrated` flag and capped confidence for uncalibrated CV detections. |

---

## 6. Remaining Limitations & Demonstration Safeguards

1. **Intermittent Cloud Vision Availability**:
   - Google Gemini API latency occasionally exceeds the 10-second timeout window, automatically triggering the local CV fallback. Demonstrators should be prepared for both outcomes.
2. **Deficiencies of Local Fallback (`models/best.pt`)**:
   - The production YOLOv8 model has only 16 classes and predicts full-frame bounding boxes (`[0, 0, 1000, 1000]`). It cannot detect Indian foods and falsely predicts chicken breast or eggs on vegetarian plates.
3. **Training Blocker on Candidate V4 Dataset**:
   - 78.8% of bounding boxes in `dataset_candidate_v4` are legacy synthetic dummy templates. **Training on this dataset is strictly blocked until manual annotation review in `pilot_annotator_ui.html` is complete.**
