"""
NutriLens AI - Task D: Safe Candidate Model Training & Comparative Evaluation
Model: YOLOv8n (pretrained yolov8n.pt) -> 24-Class Candidate
Dataset: backend/python_cv/dataset_candidate_v2/dataset.yaml (950 Total, 822 Train, 64 Val, 64 Test)
Outputs: backend/python_cv/runs_candidate_v2/
Candidate Weights: backend/python_cv/runs_candidate_v2/weights/best.pt
Production Weights backend/python_cv/models/best.pt are STRICTLY PRESERVED (MD5: 4CCEFC941BD8B12502631C6C51C88F6D).
"""

import os
import sys
import json
import time
import shutil
import hashlib
import random
import yaml
import torch
import numpy as np
from pathlib import Path
from ultralytics import YOLO

# Fix stdout encoding for Windows
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

# Set seeds
SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)

BASE_DIR = Path("D:/nutrition-app/backend/python_cv")
DATASET_YAML = BASE_DIR / "dataset_candidate_v2/dataset.yaml"
BASE_YOLOV8N = BASE_DIR / "yolov8n.pt"

PROD_MODEL_PATH = BASE_DIR / "models/best.pt"
PROD_EXPECTED_MD5 = "4CCEFC941BD8B12502631C6C51C88F6D"

RUNS_DIR = BASE_DIR / "runs_candidate_v2"
RUNS_DIR.mkdir(parents=True, exist_ok=True)
WEIGHTS_DIR = RUNS_DIR / "weights"
WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
EVAL_DIR = RUNS_DIR / "eval"
EVAL_DIR.mkdir(parents=True, exist_ok=True)

INDEP_TEST_DIR = BASE_DIR / "real_test_suite_independent"
UPLOADS_MEALS_DIR = Path("D:/nutrition-app/backend/uploads/meals")
CACHE_DIR = BASE_DIR / "real_food_cache"

def md5_file(filepath):
    h = hashlib.md5()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest().upper()

print("=" * 70)
print("NUTRILENS AI - TASK D: SAFE CANDIDATE TRAINING & EVALUATION")
print("=" * 70)

# -------------------------------------------------------------
# STEP 1: PRE-TRAINING SAFETY & INVARIANT CHECKS
# -------------------------------------------------------------
print("\n[STEP 1/5] Verifying Pre-Training Safety Invariants...")
assert PROD_MODEL_PATH.exists(), f"Production model not found at {PROD_MODEL_PATH}"
prod_md5_pre = md5_file(PROD_MODEL_PATH)
print(f"  Production best.pt Path: {PROD_MODEL_PATH}")
print(f"  Production best.pt Size: {PROD_MODEL_PATH.stat().st_size:,} bytes")
print(f"  Production best.pt MD5:  {prod_md5_pre}")
assert prod_md5_pre == PROD_EXPECTED_MD5, f"Hash mismatch! Got {prod_md5_pre}, expected {PROD_EXPECTED_MD5}"
print("  ✓ Production model integrity confirmed.")

assert BASE_YOLOV8N.exists(), f"Pretrained yolov8n.pt not found at {BASE_YOLOV8N}"
assert DATASET_YAML.exists(), f"Dataset config not found at {DATASET_YAML}"

with open(DATASET_YAML, "r") as f:
    yaml_cfg = yaml.safe_load(f)
CLASSES_24 = [yaml_cfg['names'][i] for i in range(yaml_cfg['nc'])]
print(f"  Dataset: {DATASET_YAML}")
print(f"  Classes: {len(CLASSES_24)} ({CLASSES_24[:4]} ... {CLASSES_24[-4:]})")
print(f"  Environment: Python {sys.version.split()[0]}, PyTorch {torch.__version__}, Threads: {torch.get_num_threads()}")

# -------------------------------------------------------------
# STEP 2: SAFE CANDIDATE MODEL TRAINING
# -------------------------------------------------------------
print("\n[STEP 2/5] Initializing & Training YOLOv8n Candidate Model...")
# Training configuration
EPOCHS = 35
PATIENCE = 7
BATCH = 8
IMGSZ = 640

train_args = {
    'data': str(DATASET_YAML).replace("\\", "/"),
    'epochs': EPOCHS,
    'patience': PATIENCE,
    'batch': BATCH,
    'imgsz': IMGSZ,
    'seed': SEED,
    'optimizer': 'AdamW',
    'lr0': 0.001,
    'weight_decay': 0.0005,
    'hsv_h': 0.015,
    'hsv_s': 0.5,
    'hsv_v': 0.3,
    'degrees': 10.0,
    'fliplr': 0.5,
    'close_mosaic': 10,
    'project': str(RUNS_DIR).replace("\\", "/"),
    'name': 'train',
    'exist_ok': True,
    'plots': True,
    'save': True,
    'device': 'cpu',
    'workers': 0,
    'verbose': True
}

print("  Training Configuration:")
for k, v in train_args.items():
    print(f"    {k}: {v}")

model = YOLO(str(BASE_YOLOV8N))
t_start = time.time()
train_results = model.train(**train_args)
t_elapsed = time.time() - t_start
print(f"\n  ✓ Training completed in {t_elapsed:.2f} seconds ({t_elapsed/60:.2f} minutes).")

# Save and verify candidate checkpoint
src_best = RUNS_DIR / "train/weights/best.pt"
src_last = RUNS_DIR / "train/weights/last.pt"
candidate_best = WEIGHTS_DIR / "best.pt"
candidate_last = WEIGHTS_DIR / "last.pt"

if src_best.exists():
    shutil.copy2(src_best, candidate_best)
    print(f"  ✓ Copied candidate best checkpoint to: {candidate_best}")
else:
    raise RuntimeError(f"Expected best.pt not found at {src_best}!")

if src_last.exists():
    shutil.copy2(src_last, candidate_last)

candidate_md5 = md5_file(candidate_best)
print(f"  Candidate best.pt size: {candidate_best.stat().st_size:,} bytes")
print(f"  Candidate best.pt MD5:  {candidate_md5}")

# Confirm production model was NOT touched during training
prod_md5_post_train = md5_file(PROD_MODEL_PATH)
assert prod_md5_post_train == PROD_EXPECTED_MD5, "CRITICAL: Production model was modified during training!"
print("  ✓ Production best.pt confirmed untouched after training.")

# -------------------------------------------------------------
# STEP 3: OFFICIAL TEST SPLIT VALIDATION (64 TEST IMAGES)
# -------------------------------------------------------------
print("\n[STEP 3/5] Evaluating Candidate Model on Official 64-Image Test Split...")
cand_model = YOLO(str(candidate_best))

val_metrics = cand_model.val(data=str(DATASET_YAML).replace("\\", "/"), split='val')
test_metrics = cand_model.val(data=str(DATASET_YAML).replace("\\", "/"), split='test')

# Extract test split performance metrics
test_prec = float(test_metrics.box.mp)
test_rec = float(test_metrics.box.mr)
test_map50 = float(test_metrics.box.map50)
test_map50_95 = float(test_metrics.box.map)

print(f"  Official Test Split Results:")
print(f"    Precision (mean): {test_prec:.4f}")
print(f"    Recall (mean):    {test_rec:.4f}")
print(f"    mAP@50:           {test_map50:.4f}")
print(f"    mAP@50-95:        {test_map50_95:.4f}")

# Extract per-class metrics
per_class_metrics = {}
ap50_arr = test_metrics.box.ap50
ap_arr = test_metrics.box.ap
p_arr = test_metrics.box.p
r_arr = test_metrics.box.r
class_indices = list(test_metrics.box.ap_class_index)

for idx_in_ap, c_idx in enumerate(class_indices):
    cname = CLASSES_24[c_idx]
    per_class_metrics[cname] = {
        'class_id': int(c_idx),
        'precision': round(float(p_arr[idx_in_ap]), 4),
        'recall': round(float(r_arr[idx_in_ap]), 4),
        'mAP50': round(float(ap50_arr[idx_in_ap]), 4),
        'mAP50_95': round(float(ap_arr[idx_in_ap]), 4)
    }

for c_idx, cname in enumerate(CLASSES_24):
    if cname not in per_class_metrics:
        per_class_metrics[cname] = {
            'class_id': int(c_idx),
            'precision': 0.0,
            'recall': 0.0,
            'mAP50': 0.0,
            'mAP50_95': 0.0
        }

print("\n  Per-Class Metrics on Test Split:")
print(f"  {'ID':<4} {'Class Name':<18} {'Precision':<10} {'Recall':<10} {'mAP50':<10} {'mAP50-95':<10}")
print("  " + "-" * 62)
for c_idx in range(24):
    cname = CLASSES_24[c_idx]
    m = per_class_metrics[cname]
    is_new = c_idx >= 16
    tag = " (NEW)" if is_new else ""
    print(f"  {c_idx:<4} {cname+tag:<18} {m['precision']:<10.4f} {m['recall']:<10.4f} {m['mAP50']:<10.4f} {m['mAP50_95']:<10.4f}")

# -------------------------------------------------------------
# STEP 4: COMPARATIVE BENCHMARK: PRODUCTION VS CANDIDATE
# -------------------------------------------------------------
print("\n[STEP 4/5] Running Comparative Benchmark: Production vs Candidate...")
prod_model = YOLO(str(PROD_MODEL_PATH))

# 4A. Evaluate on the Frozen Independent Test Suite (10 Images)
print("\n  --- 4A: Frozen Independent Test Suite (10 Images) ---")
indep_results = []
prod_zero_count = 0
cand_zero_count = 0

indep_files = sorted(INDEP_TEST_DIR.glob("*.*"))

for img_p in indep_files:
    # Run production model
    res_p = prod_model.predict(str(img_p), conf=0.20, verbose=False)
    p_dets = []
    for r in res_p:
        for b in r.boxes:
            cid = int(b.cls[0])
            c_name = prod_model.names.get(cid, str(cid))
            conf = float(b.conf[0])
            p_dets.append(f"{c_name} ({conf*100:.1f}%)")
    if len(p_dets) == 0:
        prod_zero_count += 1
        
    # Run candidate model
    res_c = cand_model.predict(str(img_p), conf=0.20, verbose=False)
    c_dets = []
    for r in res_c:
        for b in r.boxes:
            cid = int(b.cls[0])
            c_name = cand_model.names.get(cid, str(cid))
            conf = float(b.conf[0])
            c_dets.append(f"{c_name} ({conf*100:.1f}%)")
    if len(c_dets) == 0:
        cand_zero_count += 1
        
    indep_results.append({
        'filename': img_p.name,
        'prod_detections': p_dets,
        'cand_detections': c_dets
    })
    print(f"    {img_p.name}:")
    print(f"      Production: {', '.join(p_dets) if p_dets else '0 detections'}")
    print(f"      Candidate:  {', '.join(c_dets) if c_dets else '0 detections'}")

print(f"\n    Zero Detection Rate on Independent Test Suite:")
print(f"      Production Model: {prod_zero_count}/10 ({prod_zero_count*10:.1f}%)")
print(f"      Candidate Model:  {cand_zero_count}/10 ({cand_zero_count*10:.1f}%)")

# 4B. Evaluate on the Known Idli/Sambar/Chutney Incident Image
print("\n  --- 4B: Known Idli/Sambar/Chutney User Meal Photo ---")
target_user_img = UPLOADS_MEALS_DIR / "meal_1792999003072_4437ed69bacdb3b3d387bbabe5a0681b.jpg"
incident_eval = {}

if target_user_img.exists():
    res_p = prod_model.predict(str(target_user_img), conf=0.20, verbose=False)
    p_dets = []
    for r in res_p:
        for b in r.boxes:
            cid = int(b.cls[0])
            p_dets.append(f"{prod_model.names.get(cid, str(cid))} ({float(b.conf[0])*100:.1f}%)")
            
    res_c = cand_model.predict(str(target_user_img), conf=0.20, verbose=False)
    c_dets = []
    for r in res_c:
        for b in r.boxes:
            cid = int(b.cls[0])
            c_dets.append(f"{cand_model.names.get(cid, str(cid))} ({float(b.conf[0])*100:.1f}%)")
            
    incident_eval = {
        'image': target_user_img.name,
        'dimensions': [1200, 1200],
        'production_detections': p_dets,
        'candidate_detections': c_dets,
        'chicken_false_positive_eliminated': not any('chicken' in d.lower() for d in c_dets),
        'recognized_indian_staples': [d for d in c_dets if any(k in d.lower() for k in ['idli', 'sambar', 'chutney', 'dosa'])]
    }
    print(f"    Image: {target_user_img.name}")
    print(f"    Production Model (16 classes): {p_dets}")
    print(f"    Candidate Model  (24 classes): {c_dets}")
    print(f"    Eliminated Chicken False Positive: {incident_eval['chicken_false_positive_eliminated']}")
else:
    print(f"    Warning: User image {target_user_img} not found.")

# 4C. Evaluate on Additional Representative Indian Mixed-Meal Images
print("\n  --- 4C: Additional Representative Indian Mixed Meals ---")
extra_eval_images = [
    BASE_DIR / "real_food_cache/r3_dal_04_File_Idli_Sambar-Noida-UP-SP00.jpg",
    BASE_DIR / "real_food_cache/r3_dal_05_File_Rice_dal_sambar_curry_chh.jpg",
    BASE_DIR / "real_food_cache/r2_dal_06_File_Indian_veg_thali_20201012.jpg",
    BASE_DIR / "real_food_cache/dal_00_File_Vegetarian_Thali_02_jpg.jpg",
    BASE_DIR / "real_food_cache/tofu_00_FilePaneer Manchurian.jpg.jpg"
]

extra_results = []
for eimg in extra_eval_images:
    if not eimg.exists():
        continue
    p_dets = [f"{prod_model.names.get(int(b.cls[0]))} ({float(b.conf[0])*100:.1f}%)" for r in prod_model.predict(str(eimg), conf=0.20, verbose=False) for b in r.boxes]
    c_dets = [f"{cand_model.names.get(int(b.cls[0]))} ({float(b.conf[0])*100:.1f}%)" for r in cand_model.predict(str(eimg), conf=0.20, verbose=False) for b in r.boxes]
    extra_results.append({
        'filename': eimg.name,
        'prod_detections': p_dets,
        'cand_detections': c_dets
    })
    print(f"    {eimg.name}:")
    print(f"      Production: {', '.join(p_dets) if p_dets else '0 detections'}")
    print(f"      Candidate:  {', '.join(c_dets) if c_dets else '0 detections'}")

# -------------------------------------------------------------
# STEP 5: SAVE EVALUATION REPORT & FINAL SAFETY CHECK
# -------------------------------------------------------------
print("\n[STEP 5/5] Compiling Comprehensive Benchmark Artifacts...")

final_report = {
    'training_configuration': train_args,
    'training_time_seconds': round(t_elapsed, 2),
    'candidate_checkpoint': {
        'path': str(candidate_best),
        'size_bytes': candidate_best.stat().st_size,
        'md5': candidate_md5
    },
    'production_checkpoint': {
        'path': str(PROD_MODEL_PATH),
        'size_bytes': PROD_MODEL_PATH.stat().st_size,
        'md5': prod_md5_pre,
        'preserved_invariant': prod_md5_pre == md5_file(PROD_MODEL_PATH)
    },
    'test_metrics_official_split': {
        'samples_count': 64,
        'precision': round(test_prec, 4),
        'recall': round(test_rec, 4),
        'mAP50': round(test_map50, 4),
        'mAP50_95': round(test_map50_95, 4),
        'per_class': per_class_metrics
    },
    'independent_test_suite': {
        'samples_count': len(indep_files),
        'prod_zero_detection_rate': f"{prod_zero_count}/{len(indep_files)}",
        'cand_zero_detection_rate': f"{cand_zero_count}/{len(indep_files)}",
        'comparisons': indep_results
    },
    'idli_sambar_incident_comparison': incident_eval,
    'extra_indian_meals_comparison': extra_results
}

report_path = RUNS_DIR / "candidate_v2_evaluation.json"
with open(report_path, "w") as f:
    json.dump(final_report, f, indent=2)

print(f"  ✓ Saved evaluation summary to: {report_path}")

# Final assertion
prod_md5_final = md5_file(PROD_MODEL_PATH)
assert prod_md5_final == PROD_EXPECTED_MD5, "CRITICAL ERROR: Production model was altered!"
print(f"  ✓ FINAL INVARIANT CONFIRMED: models/best.pt is untouched (MD5: {prod_md5_final}).")
print("\nTask D training and comparative evaluation execution completed.")
