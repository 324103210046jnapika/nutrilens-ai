# NutriLens AI - Final Project Handoff Report

**Date**: October 29, 2026  
**Auditor Roles**: Senior ML Engineer, Computer Vision Specialist, Backend Systems Engineer, QA Lead  
**Project Root**: `D:\nutrition-app`  
**CV Workspace**: `D:\nutrition-app\backend\python_cv`  

---

## 1. Executive Summary & Final Verdict

### Final Verdict: **READY FOR CONTROLLED COLLEGE DEMO**

The NutriLens AI full-stack application is verified, operational, and ready for an academic capstone / college project demonstration under a controlled environment using Google Gemini Vision (`RECOGNITION_PROVIDER=gemini`) as the primary visual reasoning engine.

All core workflows—user authentication, private image upload, cloud vision object detection, deterministic nutritional calculation (including South Asian regional dishes), dynamic portion adjustment (e.g., 50% consumption scaling), and daily meal log retrieval—have been validated through live HTTP REST API execution against a running backend and MongoDB database.

> [!WARNING]
> **Enterprise Production Deployment**: **NOT READY**.
> - The local offline fallback detector (`models/best.pt`) is restricted to 16 classes and outputs full-frame crutch bounding boxes (`[0, 0, 1000, 1000]`).
> - The Candidate V4 dataset (`dataset_candidate_v4`) remains **78.8% poisoned** by legacy synthetic dummy templates (`[0.50, 0.50, 0.92, 0.92]`). Model training is **STRICTLY BLOCKED** until full human annotation remediation is achieved.

> [!IMPORTANT]
> **Medical & Operational Disclaimer**:
> - All food recognition predictions, portions, and nutritional values are computational approximations intended for personal educational demonstration. **They do not constitute medical advice, clinical dietary plans, or guaranteed measurements.**
> - Google Gemini API availability is subject to network latency, 10-second timeout limits, and API quotas. When timeouts occur, the application automatically engages the local CV fallback with an explicit uncertainty flag.

---

## 2. Exact Final Verification Results

### 2.1 Model Checksums & Frozen Asset Safeguards (PASS)
- **Production Checkpoint (`models/best.pt`)**:
  - Expected MD5: `4CCEFC941BD8B12502631C6C51C88F6D`
  - Actual MD5: `4CCEFC941BD8B12502631C6C51C88F6D` (**VERIFIED UNCHANGED**)
- **Candidate V3.1 Quarantined Checkpoint (`runs_candidate_v3_1/weights/best.pt`)**:
  - Expected MD5: `5CA3EF7E2B44FA240EB5AFF09CF3A137`
  - Actual MD5: `5CA3EF7E2B44FA240EB5AFF09CF3A137` (**VERIFIED QUARANTINED**)
- **Independent Test Suite (`real_test_suite_independent`)**:
  - Exactly 10 frozen images present; checksums and filenames verified unchanged.

### 2.2 Deterministic Nutrition Database Lookup (PASS)
Verified through live Node.js execution of [`nutritionDatabaseService.lookupNutrition()`](file:///D:/nutrition-app/backend/services/nutritionDatabaseService.js):

| Food Query | Expected Calories (100g) | Actual Calories | Calibrated Flag | Generic Flag | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `idli` | 140 kcal | 140 kcal | `true` | `false` | **PASS** |
| `dosa` | 168 kcal | 168 kcal | `true` | `false` | **PASS** |
| `sambar` | 68 kcal | 68 kcal | `true` | `false` | **PASS** |
| `coconut chutney` | 235 kcal | 235 kcal | `true` | `false` | **PASS** |
| `biryani` | 185 kcal | 185 kcal | `true` | `false` | **PASS** |
| `roti` | 260 kcal | 260 kcal | `true` | `false` | **PASS** |
| `yellow dal` | 116 kcal | 116 kcal | `true` | `false` | **PASS** |
| `unrecognized_alien_dish_xyz` | 120 kcal (fallback) | 120 kcal | `false` | `true` | **PASS** |
| `alien dal soup` | 116 kcal (`dal` token) | 116 kcal | `true` | `false` | **PASS** |
| `martian kelp salad` | 30 kcal (`salad` token) | 30 kcal | `true` | `false` | **PASS** |
| `alien fungus unknown` | 120 kcal (fallback) | 120 kcal | `false` | `true` | **PASS** |

### 2.3 Live REST Workflow Verification (PASS)
Executed via [`backend/scratch/verify_all_requirements.js`](file:///D:/nutrition-app/backend/scratch/verify_all_requirements.js):
- **User Registration & Login**: HTTP 201 Created $\rightarrow$ HTTP 200 OK; JWT token generated.
- **Meal Creation & Photo Upload**: Created breakfast log; uploaded `real_01_oatmeal_berries.jpg` to private disk store ([`uploads/meals/`](file:///D:/nutrition-app/backend/uploads/meals/)).
- **Dual-Engine Vision Testing**:
  - *Run 1*: Gemini Vision (`gemini-3.1-flash-lite`) succeeded within 10s; generated 4 items with tight 2D boxes (`oatmeal with chia seeds`, `raspberries`, `blueberries`, `granola`).
  - *Run 2*: Gemini Vision timed out after 10s; gracefully engaged local fallback (`trained-cv-yolov8`) with status 200 and uncertainty disclaimers.
- **Portion Scaling & Totals**:
  - Confirmed items: 2 Idlis (120g $\rightarrow$ 168 kcal), 1 Sambar (180g $\rightarrow$ 122 kcal), 2 tbsp Chutney (50g $\rightarrow$ 118 kcal).
  - 100% meal total: **408 kcal, 12.2g Protein, 55.6g Carbs, 14.7g Fats** (exact match).
  - 50% consumption scaling: **204 kcal** (exact 50% scale).
- **Dashboard Retrieval**: `GET /api/meal-logs/today` successfully returned confirmed meal with photo and nutrient breakdown.

### 2.4 Existing Test Suites & Frontend Build Status
- **Backend `npm test`**: Exits with code 1 (`"Error: no test specified"` because no test script is configured in `backend/package.json`).
- **Trained CV Test Suite ([`test_trained_food_detector.js`](file:///D:/nutrition-app/backend/scratch/test_trained_food_detector.js))**: **All 12 tests PASSED** (verified model initialization, multi-image differentiation, filename invariance, context invariance, and bounding box constraints).
- **Frontend Production Build**: `npm run build` compiled with **0 errors** (132.48 kB gzipped JS bundle).

---

## 3. Database Cleanup Actions Executed

Following strict safety protocols, only the two identified disposable probe accounts and their test records were removed:

1. **Account 1**: `e2e_verify_1793263973299@example.com`
   - User ID: `6ae30965ad8ebcde868b0460`
   - Associated MealLog: `6ae30965ad8ebcde868b0461` (no photo on disk)
   - Status: **Deleted** (1 MealLog document removed; 1 User document removed).
2. **Account 2**: `e2e_verify_1793264120417@example.com`
   - User ID: `6ae309f8b2f8ae0af4f68a8f`
   - Associated MealLog: `6ae309f8b2f8ae0af4f68a90` (no photo on disk)
   - Status: **Deleted** (1 MealLog document removed; 1 User document removed).

**Verification of Database State**:
- Target test accounts remaining: **0**.
- Total users remaining in MongoDB: **316** (all legitimate project and user accounts preserved intact).
- No production user records, OTP settings, or database schemas were modified.

---

## 4. Files Modified & Backup Registry

| File | Backup File | Summary of Edits |
| :--- | :--- | :--- |
| `D:\nutrition-app\backend\services\nutritionDatabaseService.js` | `...nutritionDatabaseService.js.bak` | Added verified nutritional profiles for 6 South Asian dishes. Replaced underscore stripping with whitespace substitution (`.replace(/[_\-]+/g, ' ')`) and enforced whole-word token matching. Added `isCalibrated` and `isGenericEstimate`. |
| `D:\nutrition-app\backend\python_cv\predict_foods.py` | `...predict_foods.py.bak` | Added portion defaults and categories for 8 Indian food classes in `FOOD_INFO_MAP`. |
| `D:\nutrition-app\frontend\src\pages\MealAnalysisPage.js` | `...MealAnalysisPage.js.bak` | Synchronized `NUTRITION_CATALOG` and `estimateFoodNutrition()` with South Asian staples. |
| `D:\nutrition-app\backend\controllers\mealLogController.js` | `...mealLogController.js.bak` | Added defensive uncertainty evaluation (`hasUncalibrated`, `hasLowConfidence`) and user-facing warning disclaimers. |
| `D:\nutrition-app\backend\services\recognition\geminiRecognitionProvider.js` | `...geminiRecognitionProvider.js.bak` | Capped confidence to 0.45 for uncalibrated foods to trigger review warning in UI. |
| `D:\nutrition-app\backend\services\recognition\trainedCvRecognitionProvider.js` | `...trainedCvRecognitionProvider.js.bak` | Passed through `isCalibrated` flag and capped confidence for uncalibrated CV detections. |

---

## 5. Remaining Limitations & Demonstration Safeguards

1. **Intermittent Cloud Latency**:
   - Google Gemini API requests occasionally exceed the 10-second timeout threshold. When this occurs, the application automatically falls back to the local detector and informs the user via an uncertainty banner.
2. **Local Model Deficiencies**:
   - The production YOLOv8 model (`models/best.pt`) is limited to 16 classes and outputs full-frame boxes. It serves solely as an emergency fallback.
3. **Candidate V4 Training Blocker**:
   - The V4 candidate dataset has 883 poisoned dummy template boxes (78.8%). Model retraining must remain blocked until all 24 pilot images and the wider dataset are manually corrected.

---

## 6. Recommended Demonstration Sequence

1. **Architecture & Design (1 Min)**: Explain the hybrid dual-engine architecture: Google Gemini Multimodal Vision for open-vocabulary visual reasoning + local YOLOv8 detector for offline resilience.
2. **Live Photo Analysis (2 Mins)**: Upload a meal photo (e.g. Idli + Sambar + Chutney or Oatmeal + Berries). Show the 2D bounding boxes and the **calibrated South Asian macronutrient calculations**.
3. **Interactive Control & Human-in-the-Loop UI (2 Mins)**: Adjust portions (e.g., switch from Full to 50% consumption), edit grams, add a side dish, and save to the Daily Dashboard.
4. **MLOps Governance Showcase (1 Min)**: Open [`pilot_annotator_ui.html`](file:///D:/nutrition-app/backend/python_cv/dataset_candidate_v4/annotation_pilot/pilot_annotator_ui.html) to demonstrate how data poisoning was discovered and how strict data-centric governance was enforced.
