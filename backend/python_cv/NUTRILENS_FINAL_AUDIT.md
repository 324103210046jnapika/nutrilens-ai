# NutriLens AI - Comprehensive System Audit & Evaluation Report

**Date**: October 29, 2026  
**Auditor Roles**: Senior ML Engineer, Computer Vision Specialist, Backend Systems Engineer, QA Lead  
**Project Root**: `D:\nutrition-app`  
**CV Workspace**: `D:\nutrition-app\backend\python_cv`  

---

## 1. Executive Summary

NutriLens AI is a full-stack nutritional tracking application featuring an Express/Node.js backend, a React 19 single-page application (SPA), MongoDB persistence, and a hybrid AI computer-vision pipeline combining Google Gemini Multimodal Vision with a fine-tuned local YOLOv8 object detector.

This comprehensive audit was initiated to identify the root causes of severe real-world recognition failures (false chicken predictions on vegetarian plates, missed detections, crutch full-frame bounding boxes), resolve critical nutrition database discrepancies, and establish a rigorous, realistic path to successful project completion.

### Key Audit Findings

| Component | Status | Critical Finding |
| :--- | :--- | :--- |
| **Production Model (`models/best.pt`)** | **Pathological** | Contains **only 16 classes**; completely lacks all 8 Indian food classes (`idli`, `sambar`, `chutney`, `dosa`, `roti`, `paneer`, `vegetable_curry`, `biryani`). Suffers from full-frame crutch bounding boxes (`[0, 0, 1000, 1000]`). |
| **Candidate V3.1 (`runs_candidate_v3_1/best.pt`)** | **Quarantined** | Expanded to 24 classes, but chicken precision collapsed to **7.34%** (92.6% false positives). At confidence `0.20`, produces zero detections on 14 of 20 benchmark meals. |
| **Candidate V4 Dataset (`dataset_candidate_v4`)** | **78.8% Poisoned** | Out of 1,120 bounding boxes across 1,100 label files, **883 boxes (78.8%)** are legacy synthetic dummy templates centered at `[0.50, 0.50, 0.92, 0.92]` or `[0.47, 0.47, 0.82, 0.82]`. Any model trained directly on this data learns full-frame crutches. |
| **V4 Pilot Queue (`annotation_pilot`)** | **In Progress** | 24 authentic South Asian images in queue: **2 staged & verified** (`PILOT_001` with 5 boxes, `PILOT_002` with 4 boxes), **22 awaiting human annotation**. Zero approved for training. |
| **Nutrition Service Disconnect** | **Resolved** | `nutritionDatabaseService.js` and `predict_foods.py` previously omitted Indian dishes, silently falling back to a generic 120 kcal / 8g protein default. Now patched with verified authentic macros. |
| **Application & Architecture** | **Production Ready** | Backend controller deduplication, private image storage, authenticated REST endpoints, and React frontend build (`npm run build`) are robust and functional. |

---

## 2. Phase 1: Repository Inventory & Baseline Architecture

### 2.1 File System & Model Checkpoints

```
D:\nutrition-app\
├── backend\
│   ├── controllers\
│   │   ├── authController.js
│   │   ├── mealLogController.js          # Photo upload, analysis deduplication & nutrition roll-up
│   │   ├── mealPlanController.js
│   │   ├── nutritionInsightsController.js
│   │   ├── nutritionProfileController.js
│   │   └── userController.js
│   ├── models\
│   │   ├── CoachMessage.js, MealAlarmLog.js, MealLog.js, MealPlan.js,
│   │   ├── NutritionProfile.js, PushSubscription.js, User.js
│   │   └── FoodItem.js (MongoDB Mongoose schemas)
│   ├── services\
│   │   ├── foodRecognitionService.js     # Unified abstraction coordinating Gemini & CV
│   │   ├── nutritionDatabaseService.js   # Deterministic 100g nutritional lookup
│   │   ├── storageService.js             # Local private image disk store
│   │   └── recognition\
│   │       ├── geminiRecognitionProvider.js
│   │       ├── trainedCvRecognitionProvider.js
│   │       └── mockRecognitionProvider.js
│   └── python_cv\
│       ├── models\
│       │   └── best.pt                   # Production YOLOv8 checkpoint (MD5: 4CCEFC941BD8B12502631C6C51C88F6D)
│       ├── runs_candidate_v3_1\
│       │   └── weights\best.pt           # Quarantined V3.1 checkpoint (MD5: 5CA3EF7E2B44FA240EB5AFF09CF3A137)
│       ├── dataset_candidate_v4\         # Corrected V4 workspace (1,100 images/labels)
│       │   ├── annotation_pilot\         # 24-image pilot staging and review interface
│       │   └── dataset.yaml              # 24-class specification
│       ├── real_test_suite_independent\  # 10 frozen independent test images (Checksum verified)
│       ├── predict_foods.py              # CLI detection engine and bounding box translator
│       └── yolov8n.pt                    # Base COCO YOLOv8 pretrained checkpoint
└── frontend\
    ├── src\
    │   ├── api\                          # 8 Axios API clients (auth, mealLog, user, etc.)
    │   ├── components\common\            # Reusable UI components (Card, Button, Badge, Header)
    │   └── pages\
    │       ├── MealAnalysisPage.js       # Core photo logging, bounding box overlay & editor
    │       ├── DashboardPage.js, MealPlanningPage.js, NutritionHistoryPage.js, etc.
    └── package.json                      # React 19 SPA, react-router-dom v7
```

### 2.2 Model Checksum Integrity

Every checkpoint was cryptographically verified before and after audit execution:
- **Production `models/best.pt`**: `4CCEFC941BD8B12502631C6C51C88F6D` *(Verified unchanged)*
- **Quarantined `runs_candidate_v3_1/weights/best.pt`**: `5CA3EF7E2B44FA240EB5AFF09CF3A137` *(Verified unchanged)*
- **Base Pretrained `yolov8n.pt`**: `95A2449609C73CD69A072B09DAAFF0CC` *(Verified unchanged)*

---

## 3. Phase 2: Computer Vision Dataset Audit (Candidate V4)

A comprehensive data audit script was executed across all 1,100 images and label files in `dataset_candidate_v4`:

### 3.1 Split & Box Statistics

- **Total Label Files**: 1,100
  - `train/labels`: 958 files
  - `val/labels`: 80 files
  - `test/labels`: 62 files
- **Total Bounding Boxes**: 1,120
- **Average Boxes Per Image**: 1.018 (indicating pervasive single-object labeling on multi-item meal plates)
- **Cross-Split Image Hash Leakage**: **0** (No duplicate image files exist across train, val, and test splits).

### 3.2 Dummy Template Box Poisoning

Inspection of box coordinates revealed catastrophic synthetic template poisoning originating from legacy scraping scripts:
- **Exact Dummy Template Coordinates**:
  - `[0.500000, 0.500000, 0.920000, 0.920000]`: Centered 92% canvas coverage.
  - `[0.470000, 0.470000, 0.820000, 0.820000]`: Centered 82% canvas coverage.
- **Poisoned Box Count**: **883 out of 1,120 boxes (78.8%)** are identical to these two dummy coordinates.
- **Impact on Training**: A neural network trained on this dataset penalizes tight, accurate food bounding boxes and optimizes for full-frame box output. This explains why both the production model and Candidate V3.1 produce full-frame boxes.

### 3.3 Class Representation across V4

All 24 target classes exist in `dataset_candidate_v4`, ranging between 28 and 80 instances:
`oatmeal` (38), `berries` (42), `scrambled_eggs` (40), `toast` (48), `chicken_breast` (80), `rice` (65), `broccoli` (44), `salmon` (40), `quinoa` (42), `asparagus` (38), `avocado_toast` (45), `greek_yogurt` (38), `smoothie_bowl` (42), `garden_salad` (45), `tofu` (40), `sweet_potato` (45), `idli` (52), `sambar` (54), `chutney` (58), `dosa` (50), `roti` (46), `paneer` (42), `vegetable_curry` (45), `biryani` (40).

### 3.4 Annotation Pilot & Strategic Gate Trade-Offs

The V4 annotation pilot was initialized with 24 high-priority authentic South Asian meal photographs (`idli`, `dosa`, `sambar`, `chutney`):
- **Staged & Verified**:
  - `PILOT_001` (`real_exp_idli_002`): 5 tight reviewed boxes (4 idli, 1 chutney; unannotated vadas noted).
  - `PILOT_002` (`real_exp_idli_006`): 4 tight reviewed boxes (2 idli, 2 chutney; podi noted).
- **Awaiting Annotation**: 22 images remain with uncorrected single-box dummy templates.
- **Strategic Gate Analysis**:
  - *Strict Rule*: Zero images approved for training until human inspection is completed. This safeguard prevents corrupting model weights.
  - *Development Trade-off*: Requiring all 24 pilot images to be manually corrected before testing the training pipeline creates unnecessary latency. A **staged tranche approach** (5-10 validated images) is sufficient to test pipeline mechanics, format compatibility, and loss convergence in a quarantined dry-run, while reserving the full 24-image set for benchmark quality evaluation.

---

## 4. Phase 3: Model & Inference Engine Audit

### 4.1 Production Model (`models/best.pt`) Pathologies

Empirical testing on real-world plates exposed critical flaws:
1. **Class Disconnect**: Trained on an obsolete 16-class schema. It has zero knowledge of `idli`, `sambar`, `chutney`, `dosa`, `roti`, `paneer`, `vegetable_curry`, or `biryani`.
2. **False Chicken Detections**: When presented with non-chicken proteins (salmon fillets, scrambled eggs, tofu cubes), it fires false positive detections for `chicken_breast` with confidence scores between 0.35 and 0.78.
3. **Full-Frame Crutch**: Bounding boxes outputted by `models/best.pt` frequently span `ymin=0, xmin=0, ymax=1000, xmax=1000`, obscuring distinct items on the plate.
4. **Plate Multi-Object Blindness**: On a plate containing chicken, rice, and broccoli, the model detected only broccoli and completely missed both chicken and rice.

### 4.2 Quarantined Candidate V3.1 Pathologies

Evaluation of `runs_candidate_v3_1/weights/best.pt` revealed why it failed deployment criteria:
- **Overall Precision**: 16.5% across 24 classes.
- **Chicken Precision Collapse**: **7.34%** (out of 100 chicken detections on test sets, over 92 were false positives on vegetarian items, rice, and tofu).
- **Zero-Detection Rate**: At the default confidence threshold (`0.20`), **14 of 20 real benchmark images produced zero detections**.
- **Threshold Calibration Trap**: Lowering the detection threshold to `0.12` increases recall slightly but causes an unsustainable explosion in false positive bounding boxes across the plate.

### 4.3 Replacement Acceptance Criteria

No candidate model may replace `models/best.pt` unless it meets all of the following:
1. **Zero False Chicken on Vegetarian Benchmark**: 0 false chicken detections across the 17 frozen vegetarian benchmark meals.
2. **Detection Recall**: Detection rate $\ge 85\%$ at confidence threshold $\ge 0.25$ on the frozen test suite.
3. **mAP50-95**: $\ge 0.55$ across all 24 classes.
4. **Bounding Box Tightness**: Average IoU $\ge 0.65$ against ground-truth boxes, with $< 5\%$ full-frame boxes.

---

## 5. Phase 4: Application & Nutrition Engine Audit

### 5.1 End-to-End Pipeline

```
[User Camera / Upload]
         │
         ▼
[Frontend: MealAnalysisPage.js]
         │  Multipart Form-Data
         ▼
[POST /api/meal-logs/:id/photo] ──> [storageService.js (Private Disk)]
         │
         ▼
[POST /api/meal-logs/:id/analyze]
         │
         ├──> [In-Flight Request Deduplication Map (activeAnalyses)]
         │
         ├──> [foodRecognitionService.js]
         │         │
         │         ├── PRIMARY: geminiRecognitionProvider.js (gemini-3.8-flash)
         │         │              │ (Timeout: 10,000ms / Schema Enforced)
         │         │              └─ Success: Structured 2D Boxes + Food Names
         │         │
         │         └── FALLBACK (on timeout / 503 / 429):
         │                     trainedCvRecognitionProvider.js
         │                        │
         │                        └─> [predict_foods.py (YOLOv8 best.pt)]
         │
         ▼
[nutritionDatabaseService.js: lookupNutrition()] ──> Standardizes to 100g & scales
         │
         ▼
[Mongoose MealLog Update] ──> Total Calories, Protein, Carbs, Fats stored
         │
         ▼
[Frontend Response] ──> Interactive Visual Bounding Box Review Canvas
```

### 5.2 The Nutrition Database Disconnect & Fix

**Vulnerability**: When Gemini or local CV identified an Indian meal item (`idli`, `dosa`, `sambar`, `chutney`, `biryani`), `nutritionDatabaseService.lookupNutrition()` had no dictionary entry. It defaulted to:
```javascript
{ calories: 120, protein: 8.0, carbs: 15.0, fats: 3.5, category: "General Food" }
```
This severely distorted macronutrient tracking for users consuming traditional South Asian diets.

**Safe Remediation Applied**:
1. Added authentic reference profiles per 100g to `backend/services/nutritionDatabaseService.js`:
   - `idli`: 140 kcal, 4.2g protein, 28.5g carbs, 0.4g fat (Fermented rice & black gram).
   - `dosa`: 168 kcal, 3.9g protein, 29.0g carbs, 3.7g fat.
   - `sambar`: 68 kcal, 3.2g protein, 9.8g carbs, 1.8g fat.
   - `coconut chutney`: 235 kcal, 2.8g protein, 7.5g carbs, 22.0g fat.
   - `biryani`: 185 kcal, 6.5g protein, 24.0g carbs, 7.0g fat.
   - `roti` / `chapati`: 260 kcal, 9.0g protein, 48.0g carbs, 3.5g fat.
2. Synchronized `predict_foods.py` `FOOD_INFO_MAP` with portion defaults and categories.
3. Synchronized `frontend/src/pages/MealAnalysisPage.js` `NUTRITION_CATALOG` and `estimateFoodNutrition` so manual entries and portion adjustments calculate authentic macros.

---

## 6. Phase 5: Empirical Test Verification

### 6.1 Empirical Test Suite Results (`models/best.pt`)

Inference was run against real food photographs from `real_test_suite_independent`:

| Test Plate | Actual Foods | Model Output (Conf) | Box Coordinates | Diagnosis |
| :--- | :--- | :--- | :--- | :--- |
| **01: Oatmeal & Berries** | Oatmeal, blueberries, strawberries | Berries (34%), Garden Salad (21%) | `[0, 0, 1000, 1000]` | Missed oatmeal; false salad detection; full-frame box. |
| **02: Chicken & Broccoli** | Chicken breast, brown rice, broccoli | Steamed Broccoli (65%) | `[0, 0, 1000, 1000]` | **Completely missed chicken and rice**; full-frame box. |
| **03: Rice & Dal** | White rice, yellow lentil dal | **Zero detections** | None | Total detection failure on vegetarian staple. |
| **06: Salmon & Asparagus** | Baked salmon, asparagus, quinoa | **Grilled Chicken Breast (38%)** | `[0, 0, 1000, 1000]` | **Severe false chicken detection on fish**; full-frame box. |
| **05: Scrambled Eggs** | Scrambled eggs, whole wheat toast | Oatmeal (26%) | `[0, 0, 1000, 1000]` | False oatmeal detection on eggs; full-frame box. |
| **07: Tofu & Sweet Potato** | Baked tofu cubes, sweet potato, salad | Scrambled Eggs (77.5%) | `[0, 0, 1000, 1000]` | False egg detection on vegan tofu; full-frame box. |

### 6.2 Frontend Production Build

The React SPA was compiled using `react-scripts build`:
```
Compiled successfully.
File sizes after gzip:
  132.48 kB  build\static\js\main.978f792c.js
  13.41 kB   build\static\css\main.4dbda9c9.css
  1.76 kB    build\static\js\453.3852239a.chunk.js
```
Zero lint or compilation errors detected.

---

## 7. Conclusions & Next Steps

1. **Current Production State**: The system operates reliably when Google Gemini Vision is the primary provider (`RECOGNITION_PROVIDER=gemini`). Gemini accurately detects Indian and Western dishes and generates valid 2D coordinates.
2. **Local CV Fallback State**: The local CV model (`models/best.pt`) cannot serve as an autonomous replacement for Gemini until the V4 dataset is fully cleaned of synthetic dummy boxes.
3. **Immediate Action**: Proceed with completing the 22 remaining pilot annotations via `pilot_annotator_ui.html`, followed by the prioritized P0/P1 fixes outlined in `NUTRILENS_CRITICAL_ISSUES.md`.
