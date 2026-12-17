# NutriLens AI - Prioritized Critical Issues Register

**Date**: October 29, 2026  
**Auditor Roles**: Senior ML Engineer, Computer Vision Specialist, Backend Systems Engineer, QA Lead  
**Project Root**: `D:\nutrition-app`  
**CV Workspace**: `D:\nutrition-app\backend\python_cv`  

---

## Issue Priority Matrix

| ID | Priority | Category | Component | Status | Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P0-1** | **P0 - Blocker** | ML / Dataset | `dataset_candidate_v4` | Open | 78.8% of bounding boxes are synthetic dummy templates (`[0.5, 0.5, 0.92, 0.92]`). |
| **P0-2** | **P0 - Blocker** | ML / Model | `models/best.pt` | Open (Frozen) | Production checkpoint limited to 16 classes; lacks all 8 Indian food categories. |
| **P0-3** | **P0 - Blocker** | ML / Safety | `runs_candidate_v3_1` | Quarantined | Candidate V3.1 chicken precision collapsed to 7.34%; high false positives on vegetarian meals. |
| **P1-1** | **P1 - Critical** | Backend / Nutrition | `nutritionDatabaseService.js` | **Resolved** | Nutrition database lacked entries for Indian dishes; defaulted to generic 120 kcal / 8g protein. |
| **P1-2** | **P1 - Critical** | CV / Inference | `predict_foods.py` | Open | Full-frame crutch bounding boxes (`[0, 0, 1000, 1000]`) obscure distinct food items. |
| **P1-3** | **P1 - Critical** | Backend / API | `mealLogController.js` | Open | Low-confidence detections (< 0.35) require defensive uncertainty flags in UI response. |
| **P2-1** | **P2 - Maintenance**| Architecture | `trainedCvRecognitionProvider.js` | Open | Spawning `python` subprocess per request incurs 1.2–1.8s latency overhead. |
| **P2-2** | **P2 - Maintenance**| QA / CI | `backend/package.json` | Open | No automated unit/integration test runner configured in backend `package.json`. |
| **P2-3** | **P2 - Maintenance**| ML / Data | `annotation_pilot` | Open | 22 out of 24 pilot images still require human annotation and bounding box review. |

---

## Detailed Issue Analysis

### [P0-1] Synthetic Dummy Template Poisoning in V4 Dataset

- **Files Affected**:
  - `D:\nutrition-app\backend\python_cv\dataset_candidate_v4\train\labels\*.txt`
  - `D:\nutrition-app\backend\python_cv\dataset_candidate_v4\val\labels\*.txt`
  - `D:\nutrition-app\backend\python_cv\dataset_candidate_v4\test\labels\*.txt`
- **Severity**: **P0 (Critical Training Blocker)**
- **Concrete Impact**:
  - 883 out of 1,120 bounding boxes (78.8%) match exact synthetic dummy coordinates `[0.50, 0.50, 0.92, 0.92]` or `[0.47, 0.47, 0.82, 0.82]`.
  - When a YOLO model trains on centered 92% canvas boxes, the localization loss forces the detector to output full-frame boxes rather than isolating individual food items on the plate.
- **Proposed Safe Fix**:
  1. Do NOT launch training on `dataset_candidate_v4` until poisoned labels are replaced.
  2. Complete human review of the 24-image pilot in `annotation_pilot/`.
  3. Expand remediation to the full dataset using a semi-automated pipeline: pre-label candidate regions with high-confidence vision APIs (e.g., Gemini Vision structured box output), followed by mandatory human bounding box tightening.
- **Risk & Regressions**:
  - High risk of wasting GPU compute and corrupting model weights if training is triggered prematurely.
- **Test Plan**:
  - Run `scratch/audit_v4_dataset.py`. Verification requires dummy template count to reach **0%** in training and validation splits.
- **Data Requirements**:
  - Minimum 1,100 authentic bounding box annotations with tight food boundaries.

---

### [P0-2] Production Checkpoint Limited to 16 Classes (Missing Indian Foods)

- **Files Affected**:
  - `D:\nutrition-app\backend\python_cv\models\best.pt` (MD5: `4CCEFC941BD8B12502631C6C51C88F6D`)
- **Severity**: **P0 (Production Accuracy Blocker)**
- **Concrete Impact**:
  - The production model `best.pt` was trained on only 16 Western food classes (`oatmeal`, `berries`, `scrambled_eggs`, `toast`, `chicken_breast`, `rice`, `broccoli`, `salmon`, `quinoa`, `asparagus`, `avocado_toast`, `greek_yogurt`, `smoothie_bowl`, `garden_salad`, `tofu`, `sweet_potato`).
  - It completely lacks classes 16–23 (`idli`, `sambar`, `chutney`, `dosa`, `roti`, `paneer`, `vegetable_curry`, `biryani`).
  - When users upload traditional Indian meals, the local CV detector either produces zero detections or hallucinates chicken/egg/salad labels.
- **Proposed Safe Fix**:
  1. Maintain `models/best.pt` in frozen read-only status (safety safeguard).
  2. Configure production default to `RECOGNITION_PROVIDER=gemini`, which supports unrestricted multi-class food recognition.
  3. Authorize training of Candidate V4 ONLY after dataset remediation achieves clean ground-truth boxes.
- **Risk & Regressions**:
  - Retraining without clean boxes will recreate the full-frame pathology.
- **Test Plan**:
  - Test inference on `real_test_suite_independent/real_03_rice_dal_curry.jpg` and `real_10_rice_dal_thali.jpg`. Model must detect Indian classes without false chicken predictions.

---

### [P0-3] Candidate V3.1 Chicken Precision Collapse (7.34%)

- **Files Affected**:
  - `D:\nutrition-app\backend\python_cv\runs_candidate_v3_1\weights\best.pt` (MD5: `5CA3EF7E2B44FA240EB5AFF09CF3A137`)
  - `D:\nutrition-app\backend\python_cv\runs_candidate_v3_1\v3_1_evaluation_summary.json`
- **Severity**: **P0 (Safety Quarantine)**
- **Concrete Impact**:
  - V3.1 expanded to 24 classes, but chicken precision collapsed to **7.34%** (92.6% false positives).
  - Out of 20 real benchmark images, 14 produced zero detections at confidence `0.20`.
  - The model fires false chicken detections on vegetarian foods (dal, tofu, paneer, and rice).
- **Proposed Safe Fix**:
  1. Keep Candidate V3.1 strictly quarantined. Never deploy to production.
  2. Identify root cause in V3.1 training data: imbalanced negative examples for chicken and visual feature confusion with yellow/brown curry textures.
  3. Include hard negative vegetarian samples during V4 retraining.
- **Risk & Regressions**:
  - Premature deployment would cause dietary violations for vegetarian users.
- **Test Plan**:
  - Benchmark against `real_benchmark_suite_v3`: Must achieve 0 false chicken detections on all 17 vegetarian plates.

---

### [P1-1] Nutrition Database Disconnect for Regional / Indian Staples (RESOLVED)

- **Files Affected**:
  - `D:\nutrition-app\backend\services\nutritionDatabaseService.js`
  - `D:\nutrition-app\backend\python_cv\predict_foods.py`
  - `D:\nutrition-app\frontend\src\pages\MealAnalysisPage.js`
- **Severity**: **P1 (Resolved during Audit)**
- **Concrete Impact**:
  - Prior to fix, when `idli`, `dosa`, `sambar`, `chutney`, or `biryani` were identified, `lookupNutrition()` had no entry and defaulted to `120 kcal / 8.0g protein / 15.0g carbs / 3.5g fat`.
  - For example, coconut chutney (235 kcal, 22g fat per 100g) was logged with almost zero fat and misleadingly low calories.
- **Remediation Implemented**:
  1. Added authentic nutritional profiles per 100g to `nutritionDatabaseService.js` for `idli`, `dosa`, `sambar`, `chutney`, `coconut chutney`, `roti`, `chapati`, and `biryani`.
  2. Updated `predict_foods.py` `FOOD_INFO_MAP` with portion defaults and category classifications.
  3. Added Indian staples to `NUTRITION_CATALOG` and `estimateFoodNutrition()` in `MealAnalysisPage.js`.
- **Verification**:
  - Verified via live Node.js execution: `lookupNutrition('idli', 100)` returns 140 kcal, 4.2g protein, 28.5g carbs, 0.4g fat.
  - Verified React build (`npm run build`): Completed with 0 errors.

---

### [P1-2] Full-Frame Crutch Bounding Boxes in CV Fallback Engine

- **Files Affected**:
  - `D:\nutrition-app\backend\python_cv\predict_foods.py` (lines 176–181)
- **Severity**: **P1 (Visual UX & Precision Gap)**
- **Concrete Impact**:
  - When `models/best.pt` predicts full-plate coordinates (`[ymin=0, xmin=0, ymax=1000, xmax=1000]`), the frontend draws a box over the entire meal image.
  - Users cannot distinguish which specific food item the model recognized.
- **Proposed Safe Fix**:
  - Add defensive coordinate filtering in `predict_foods.py`:
    ```python
    # Flag full-frame crutches where box area exceeds 85% of image
    box_area_ratio = ((ymax_px - ymin_px) * (xmax_px - xmin_px)) / (img_w * img_h)
    if box_area_ratio > 0.85:
        # Mark as full-plate scene prediction rather than isolated object
        is_full_frame = True
    ```
- **Test Plan**:
  - Run inference on `real_01_oatmeal_berries.jpg`. Inspect whether the resulting JSON clearly labels full-plate predictions.

---

### [P1-3] Low-Confidence Uncertainty Transparency Flag in API Response

- **Files Affected**:
  - `D:\nutrition-app\backend\controllers\mealLogController.js` (lines 307–316)
- **Severity**: **P1 (Safety & User Trust)**
- **Concrete Impact**:
  - If a model returns detections with low confidence (e.g., 0.20–0.34), the backend marks the log as `analyzed` without explicitly informing the user that human verification is advised.
- **Proposed Safe Fix**:
  - Update `analyzeMeal` to return `uncertain: true` and an explicit disclaimer whenever any detected food has confidence $< 0.50$ or when CV fallback was activated.
- **Test Plan**:
  - Send POST request to `/api/meal-logs/:id/analyze` on a low-confidence test image. Confirm `uncertain: true` is present in the response body.

---

### [P2-1] Child Process Spawning Latency in CV Inference

- **Files Affected**:
  - `D:\nutrition-app\backend\services\recognition\trainedCvRecognitionProvider.js`
- **Severity**: **P2 (Performance Optimization)**
- **Concrete Impact**:
  - Each CV inference executes `execFile("python", ...)` which initializes Python, imports PyTorch, loads YOLO weights from disk, and runs inference, adding 1.2–1.8 seconds per request.
- **Proposed Safe Fix**:
  - For long-term production, migrate to an ONNX runtime directly in Node.js (`onnxruntime-node`) or run a lightweight persistent FastAPI/Flask inference sidecar.
- **Test Plan**:
  - Benchmark inference latency across 10 consecutive requests. Target: $< 300\text{ms}$ per request.

---

### [P2-2] Missing Automated Backend Test Suite Runner

- **Files Affected**:
  - `D:\nutrition-app\backend\package.json`
- **Severity**: **P2 (Engineering QA)**
- **Concrete Impact**:
  - `backend/package.json` has `"test": "echo \"Error: no test specified\" && exit 1"`. Tests in `scratch/test_trained_food_detector.js` must be run manually.
- **Proposed Safe Fix**:
  - Configure Jest in `backend/package.json` with an automated test suite covering authentication, meal log creation, nutrition database lookup, and image upload.
- **Test Plan**:
  - Run `npm test` in `backend/`. Confirm all unit tests pass with zero failures.

---

### [P2-3] Incomplete Human Review of Remaining 22 Pilot Images

- **Files Affected**:
  - `D:\nutrition-app\backend\python_cv\dataset_candidate_v4\annotation_pilot\pilot_manifest.json`
- **Severity**: **P2 (Dataset Milestone)**
- **Concrete Impact**:
  - 22 out of 24 pilot images still have status `needs_correction`.
  - While PILOT_001 and PILOT_002 are reviewed and staged, the pilot cannot be closed until the remaining 22 images are inspected via `pilot_annotator_ui.html`.
- **Proposed Safe Fix**:
  - Complete review of the remaining 22 images using the fixed `pilot_annotator_ui.html` canvas.
  - Run `validate_pilot_annotations.py` to confirm 24/24 approved.
- **Test Plan**:
  - Run `python validate_pilot_annotations.py`. Verification requires 24/24 reviewed and 0 dummy template violations in pilot queue.
