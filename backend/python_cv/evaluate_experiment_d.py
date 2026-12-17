"""
NutriLens AI - Experiment D Evaluation and Post-Training Analysis Pipeline
Evaluates Experiment D (YOLOv8s, 11.2M parameters) against Experiment A, B, and C baselines
Generates:
1. Frozen 32-image test benchmark metrics (P, R, mAP50, mAP50-95, per-class metrics)
2. Confusion family breakdown (Protein, Green, Smooth, Grain)
3. Multi-food composite meal scene inspection
4. Visual test prediction renderings saved to models/experiment_d_yolov8s/test_predictions/
5. Full 4-way comparison report (Exp A vs B vs C vs D)
6. Structured experiment_d_report.json and experiment_d_report.md
"""

import os
import sys
import json
import time
import shutil
import hashlib
from pathlib import Path
from ultralytics import YOLO
import cv2
import numpy as np

BASE_DIR = Path("D:/nutrition-app/backend/python_cv")
DATASET_DIR = BASE_DIR / "dataset_real"
YAML_PATH = DATASET_DIR / "dataset.yaml"
OUTPUT_DIR = BASE_DIR / "models/experiment_d_yolov8s"
WEIGHTS_DIR = OUTPUT_DIR / "weights"
TEST_PRED_DIR = OUTPUT_DIR / "test_predictions"
TEST_PRED_DIR.mkdir(parents=True, exist_ok=True)
RUNS_DIR = BASE_DIR / "runs_experiment_d"

BENCHMARK_HASHES_FILE = BASE_DIR / "models/experiment_a_baseline/frozen_benchmark_hashes.json"
EXP_A_REPORT_FILE = BASE_DIR / "models/experiment_a_baseline/experiment_a_report.json"
EXP_B_REPORT_FILE = BASE_DIR / "models/experiment_b_expanded_real/experiment_b_report.json"
EXP_C_REPORT_FILE = BASE_DIR / "models/experiment_c_targeted_real/experiment_c_report.json"

CLASSES = [
    "oatmeal", "berries", "almond_butter", "chicken",
    "rice", "broccoli", "dal", "egg",
    "salmon", "avocado", "bread", "quinoa",
    "asparagus", "salad", "tofu", "sweet_potato"
]

def run_full_evaluation():
    print("=" * 80)
    print("STARTING EXPERIMENT D POST-TRAINING EVALUATION SUITE")
    print("=" * 80)
    
    best_weights = WEIGHTS_DIR / "best.pt"
    if not best_weights.exists():
        src_best = RUNS_DIR / "train/weights/best.pt"
        if src_best.exists():
            shutil.copy2(src_best, best_weights)
        else:
            raise FileNotFoundError(f"Cannot find best.pt at {best_weights} or {src_best}")
            
    model = YOLO(str(best_weights))
    print(f"Loaded YOLOv8s from: {best_weights}")
    
    # 1. Official YOLO Validation & Test Metrics
    print("\n[1/5] Running Validation on 32 Frozen Val Images...")
    val_results = model.val(data=str(YAML_PATH), split='val')
    
    print("\n[2/5] Running Benchmark Evaluation on 32 Frozen Test Images...")
    test_results = model.val(data=str(YAML_PATH), split='test')
    
    ap50 = test_results.box.ap50
    ap = test_results.box.ap
    p = test_results.box.p
    r = test_results.box.r
    ap_class_idx = list(test_results.box.ap_class_index)
    
    per_class = {}
    for i, c_idx in enumerate(ap_class_idx):
        cname = CLASSES[c_idx]
        per_class[cname] = {
            'class_id': int(c_idx),
            'precision': round(float(p[i]), 4),
            'recall': round(float(r[i]), 4),
            'mAP50': round(float(ap50[i]), 4),
            'mAP50_95': round(float(ap[i]), 4)
        }
        
    for c_idx, cname in enumerate(CLASSES):
        if cname not in per_class:
            per_class[cname] = {
                'class_id': int(c_idx),
                'precision': 0.0,
                'recall': 0.0,
                'mAP50': 0.0,
                'mAP50_95': 0.0
            }

    # 2. Visual Inference and Ground Truth inspection on the 32 test images
    print("\n[3/5] Generating Visual Test Prediction Artifacts...")
    test_img_dir = DATASET_DIR / "images/test"
    test_lbl_dir = DATASET_DIR / "labels/test"
    test_imgs = sorted(test_img_dir.glob("*.jpg"))
    
    tp_count = 0
    partial_count = 0
    fn_count = 0
    fp_count = 0
    inspections = []
    
    for img_path in test_imgs:
        lbl_path = test_lbl_dir / f"{img_path.stem}.txt"
        gt_classes = []
        if lbl_path.exists():
            with open(lbl_path, 'r', encoding='utf-8') as f:
                for line in f:
                    parts = line.strip().split()
                    if parts:
                        gt_classes.append(CLASSES[int(parts[0])])
                        
        pred_res = model.predict(source=str(img_path), conf=0.15, iou=0.45, verbose=False)[0]
        preds = []
        pred_classes = []
        for box in pred_res.boxes:
            c_idx = int(box.cls[0])
            conf = float(box.conf[0])
            c_name = CLASSES[c_idx]
            preds.append({'class': c_name, 'confidence': round(conf, 4)})
            pred_classes.append(c_name)
            
        if not preds:
            status = "FALSE NEGATIVE (Missed)"
            fn_count += 1
        elif any(gc in pred_classes for gc in gt_classes):
            if set(gt_classes) == set(pred_classes):
                status = "TRUE POSITIVE (Accurate)"
                tp_count += 1
            else:
                status = "PARTIAL MATCH"
                partial_count += 1
        else:
            status = "FALSE POSITIVE (Misclassified)"
            fp_count += 1
            
        vis_img = pred_res.plot()
        vis_save_path = TEST_PRED_DIR / f"pred_{img_path.name}"
        cv2.imwrite(str(vis_save_path), vis_img)
        
        inspections.append({
            'image': img_path.name,
            'ground_truth': gt_classes,
            'predictions': preds,
            'status': status,
            'vis_file': str(vis_save_path)
        })

    # Copy all training artifacts from runs_experiment_d/train
    train_run_dir = RUNS_DIR / "train"
    if train_run_dir.exists():
        for item in train_run_dir.glob("*.*"):
            if item.is_file() and item.suffix in [".png", ".csv", ".yaml", ".jpg"]:
                shutil.copy2(item, OUTPUT_DIR / item.name)

    # 3. Load baseline metrics
    exp_a_map, exp_a_map95, exp_a_prec, exp_a_rec = 0.3417, 0.2742, 0.1827, 0.3750
    if EXP_A_REPORT_FILE.exists():
        with open(EXP_A_REPORT_FILE, 'r', encoding='utf-8') as f:
            eda = json.load(f)
            exp_a_map = eda.get('test_metrics', {}).get('mAP50', exp_a_map)
            exp_a_map95 = eda.get('test_metrics', {}).get('mAP50_95', exp_a_map95)
            exp_a_prec = eda.get('test_metrics', {}).get('precision', exp_a_prec)
            exp_a_rec = eda.get('test_metrics', {}).get('recall', exp_a_rec)
            
    exp_b_map, exp_b_map95, exp_b_prec, exp_b_rec = 0.4401, 0.3838, 0.2780, 0.4120
    if EXP_B_REPORT_FILE.exists():
        with open(EXP_B_REPORT_FILE, 'r', encoding='utf-8') as f:
            edb = json.load(f)
            exp_b_map = edb.get('test_metrics', {}).get('mAP50', exp_b_map)
            exp_b_map95 = edb.get('test_metrics', {}).get('mAP50_95', exp_b_map95)
            exp_b_prec = edb.get('test_metrics', {}).get('precision', exp_b_prec)
            exp_b_rec = edb.get('test_metrics', {}).get('recall', exp_b_rec)

    exp_c_map, exp_c_map95, exp_c_prec, exp_c_rec = 0.4975, 0.4073, 0.3028, 0.5988
    if EXP_C_REPORT_FILE.exists():
        with open(EXP_C_REPORT_FILE, 'r', encoding='utf-8') as f:
            edc = json.load(f)
            exp_c_map = edc.get('test_metrics', {}).get('mAP50', exp_c_map)
            exp_c_map95 = edc.get('test_metrics', {}).get('mAP50_95', exp_c_map95)
            exp_c_prec = edc.get('test_metrics', {}).get('precision', exp_c_prec)
            exp_c_rec = edc.get('test_metrics', {}).get('recall', exp_c_rec)

    exp_d_map = float(test_results.box.map50)
    exp_d_map95 = float(test_results.box.map)
    exp_d_prec = float(test_results.box.mp)
    exp_d_rec = float(test_results.box.mr)

    # 4. Confusion Family Analysis
    families = {
        'Protein Family': ['chicken', 'salmon', 'tofu', 'egg'],
        'Green Family': ['broccoli', 'asparagus', 'salad'],
        'Smooth / Spread Family': ['almond_butter', 'dal'],
        'Grain / Carb Family': ['quinoa', 'rice', 'oatmeal', 'bread', 'sweet_potato', 'avocado']
    }
    
    family_analysis = {}
    for fam_name, members in families.items():
        fam_metrics = {}
        for m in members:
            fam_metrics[m] = per_class.get(m, {})
        avg_map50 = np.mean([fam_metrics[m].get('mAP50', 0.0) for m in members])
        avg_recall = np.mean([fam_metrics[m].get('recall', 0.0) for m in members])
        family_analysis[fam_name] = {
            'members': fam_metrics,
            'avg_mAP50': round(float(avg_map50), 4),
            'avg_recall': round(float(avg_recall), 4)
        }

    # 5. Composite / Multi-Food Plate Analysis
    composite_cases = [
        {"name": "Salmon + Rice + Broccoli Plate", "expected": ["salmon", "rice", "broccoli"]},
        {"name": "Chicken + Quinoa + Salad Plate", "expected": ["chicken", "quinoa", "salad"]},
        {"name": "Tofu + Rice + Asparagus Plate", "expected": ["tofu", "rice", "asparagus"]},
        {"name": "Egg + Bread + Avocado Breakfast", "expected": ["egg", "bread", "avocado"]},
        {"name": "Dal + Rice + Salad Bowl", "expected": ["dal", "rice", "salad"]},
        {"name": "Oatmeal + Berries Bowl", "expected": ["oatmeal", "berries"]},
        {"name": "Sweet Potato + Chicken + Salad Plate", "expected": ["sweet_potato", "chicken", "salad"]}
    ]
    
    composite_results = []
    for case in composite_cases:
        matched_inspections = []
        for insp in inspections:
            if any(exp in insp['ground_truth'] for exp in case['expected']):
                matched_inspections.append({
                    'image': insp['image'],
                    'ground_truth': insp['ground_truth'],
                    'predictions': [p['class'] for p in insp['predictions']],
                    'status': insp['status']
                })
        composite_results.append({
            'meal_type': case['name'],
            'expected_foods': case['expected'],
            'test_samples': matched_inspections
        })

    # Construct JSON Report
    report = {
        'experiment': 'Experiment D: YOLOv8s Architecture Scaling (601 Total Images, 537 Train, 11.2M Parameters)',
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'dataset': {
            'source': 'backend/python_cv/dataset_real',
            'train_images': len(list((DATASET_DIR / "images/train").glob("*.jpg"))),
            'val_images': 32,
            'test_images': 32,
            'total_images': 601,
            'classes_count': 16
        },
        'training_configuration': {
            'model': 'yolov8s.pt',
            'parameters': 11166560,
            'epochs_max': 60,
            'early_stopping_patience': 15,
            'batch_size': 8,
            'imgsz': 640,
            'optimizer': 'AdamW',
            'lr0': 0.001,
            'weight_decay': 0.0005,
            'hsv_h': 0.015,
            'hsv_s': 0.5,
            'hsv_v': 0.3,
            'degrees': 10.0,
            'fliplr': 0.5,
            'close_mosaic': 10
        },
        'validation_metrics': {
            'precision': round(float(val_results.box.mp), 4),
            'recall': round(float(val_results.box.mr), 4),
            'mAP50': round(float(val_results.box.map50), 4),
            'mAP50_95': round(float(val_results.box.map), 4)
        },
        'test_metrics': {
            'precision': round(exp_d_prec, 4),
            'recall': round(exp_d_rec, 4),
            'mAP50': round(exp_d_map, 4),
            'mAP50_95': round(exp_d_map95, 4),
            'true_positives': tp_count,
            'partial_matches': partial_count,
            'false_negatives': fn_count,
            'false_positives': fp_count
        },
        'comparison_4way': {
            'exp_a_baseline': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 128, 'precision': exp_a_prec, 'recall': exp_a_rec, 'mAP50': exp_a_map, 'mAP50_95': exp_a_map95},
            'exp_b_expanded': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 343, 'precision': exp_b_prec, 'recall': exp_b_rec, 'mAP50': exp_b_map, 'mAP50_95': exp_b_map95},
            'exp_c_targeted': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 537, 'precision': exp_c_prec, 'recall': exp_c_rec, 'mAP50': exp_c_map, 'mAP50_95': exp_c_map95},
            'exp_d_yolov8s': {'model': 'yolov8s', 'params': '11.2M', 'train_imgs': 537, 'precision': round(exp_d_prec, 4), 'recall': round(exp_d_rec, 4), 'mAP50': round(exp_d_map, 4), 'mAP50_95': round(exp_d_map95, 4)},
            'delta_d_vs_c_mAP50': round(exp_d_map - exp_c_map, 4),
            'delta_d_vs_c_recall': round(exp_d_rec - exp_c_rec, 4),
            'delta_d_vs_b_mAP50': round(exp_d_map - exp_b_map, 4),
            'delta_d_vs_a_mAP50': round(exp_d_map - exp_a_map, 4)
        },
        'per_class_test_metrics': per_class,
        'family_analysis': family_analysis,
        'composite_plate_analysis': composite_results,
        'test_inspections': inspections
    }
    
    report_file = OUTPUT_DIR / "experiment_d_report.json"
    with open(report_file, 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=2)
        
    print(f"\n[OK] Structured report saved to {report_file}")
    
    print("\n" + "=" * 80)
    print("EXPERIMENT D EVALUATION COMPLETE")
    print(f"Test mAP@50:    {exp_d_map:.4f} (Exp A: {exp_a_map:.4f} | Exp B: {exp_b_map:.4f} | Exp C: {exp_c_map:.4f})")
    print(f"Test mAP@50-95: {exp_d_map95:.4f} (Exp A: {exp_a_map95:.4f} | Exp B: {exp_b_map95:.4f} | Exp C: {exp_c_map95:.4f})")
    print(f"Test Precision: {exp_d_prec:.4f} (Exp A: {exp_a_prec:.4f} | Exp B: {exp_b_prec:.4f} | Exp C: {exp_c_prec:.4f})")
    print(f"Test Recall:    {exp_d_rec:.4f} (Exp A: {exp_a_rec:.4f} | Exp B: {exp_b_rec:.4f} | Exp C: {exp_c_rec:.4f})")
    print(f"Misses (FN):    {fn_count} / 32")
    print(f"Accurate / Partial: {tp_count + partial_count} / 32")
    print("=" * 80)
    
    return report

if __name__ == "__main__":
    run_full_evaluation()
