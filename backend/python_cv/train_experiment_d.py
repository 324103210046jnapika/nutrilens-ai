"""
NutriLens AI - Experiment D Training Pipeline
Model: YOLOv8 Small (yolov8s.pt - 11.2M Parameters)
Dataset: backend/python_cv/dataset_real (537 Train, 32 Frozen Val, 32 Frozen Test)
Identical hyperparameters to Experiments A, B, and C for controlled architecture comparison:
- imgsz: 640
- batch: 8
- epochs: 60 (patience: 15)
- optimizer: AdamW (lr0: 0.001, weight_decay: 0.0005)
- augmentations: hsv_h=0.015, hsv_s=0.5, hsv_v=0.3, degrees=10, fliplr=0.5, close_mosaic=10
Outputs isolated to: backend/python_cv/models/experiment_d_yolov8s/
"""

import os
import sys
import json
import time
import shutil
import hashlib
from pathlib import Path
from ultralytics import YOLO
import torch
import cv2
import numpy as np

BASE_DIR = Path("D:/nutrition-app/backend/python_cv")
DATASET_DIR = BASE_DIR / "dataset_real"
YAML_PATH = DATASET_DIR / "dataset.yaml"
OUTPUT_DIR = BASE_DIR / "models/experiment_d_yolov8s"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
WEIGHTS_DIR = OUTPUT_DIR / "weights"
WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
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

def verify_benchmark_integrity():
    print("[1/5] Verifying Frozen Benchmark Integrity...")
    with open(BENCHMARK_HASHES_FILE, 'r') as f:
        bench_hashes = json.load(f)
        
    val_dir = DATASET_DIR / "images/val"
    test_dir = DATASET_DIR / "images/test"
    train_dir = DATASET_DIR / "images/train"
    
    train_count = len(list(train_dir.glob("*.jpg")))
    val_ok = sum(1 for fn, h in bench_hashes['val'].items() if (val_dir / fn).exists() and hashlib.md5((val_dir / fn).read_bytes()).hexdigest() == h)
    test_ok = sum(1 for fn, h in bench_hashes['test'].items() if (test_dir / fn).exists() and hashlib.md5((test_dir / fn).read_bytes()).hexdigest() == h)
    
    if val_ok != 32 or test_ok != 32 or train_count != 537:
        raise RuntimeError(f"Benchmark integrity violation! Train: {train_count}/537, Val: {val_ok}/32, Test: {test_ok}/32")
    print(f"      Train images: {train_count}/537 | Validation: {val_ok}/32 matched | Test: {test_ok}/32 matched (100% frozen).")

def ensure_yaml():
    yaml_content = f"""path: {str(DATASET_DIR.resolve()).replace('\\', '/')}
train: images/train
val: images/val
test: images/test

names:
"""
    for idx, cname in enumerate(CLASSES):
        yaml_content += f"  {idx}: {cname}\n"
        
    with open(YAML_PATH, 'w', encoding='utf-8') as f:
        f.write(yaml_content)

def train_model():
    src_last = RUNS_DIR / "train/weights/last.pt"
    src_best = RUNS_DIR / "train/weights/best.pt"
    
    if src_last.exists():
        print(f"[2/5] Found existing checkpoint at {src_last}.")
        print("      Resuming Experiment D training from checkpoint...")
        model = YOLO(str(src_last))
        start_time = time.time()
        results = model.train(resume=True)
        elapsed = time.time() - start_time
    else:
        print("[2/5] Initializing YOLOv8 Small (yolov8s.pt - 11.2M params) for Experiment D...")
        model = YOLO("yolov8s.pt")
        
        train_args = {
            'data': str(YAML_PATH),
            'epochs': 60,
            'patience': 15,
            'batch': 8,
            'imgsz': 640,
            'optimizer': 'AdamW',
            'lr0': 0.001,
            'weight_decay': 0.0005,
            'hsv_h': 0.015,
            'hsv_s': 0.5,
            'hsv_v': 0.3,
            'degrees': 10.0,
            'fliplr': 0.5,
            'close_mosaic': 10,
            'project': str(RUNS_DIR),
            'name': 'train',
            'exist_ok': True,
            'plots': True,
            'save': True,
            'device': 'cuda:0' if torch.cuda.is_available() else 'cpu'
        }
        
        print(f"      Device: {train_args['device']}")
        print("[3/5] Starting Experiment D Training Run (537 training images, YOLOv8s)...")
        start_time = time.time()
        results = model.train(**train_args)
        elapsed = time.time() - start_time
        
    print(f"      Training completed in {elapsed:.2f} seconds.")
    
    # Copy best and last weights into isolated Experiment D weights directory
    if src_best.exists():
        shutil.copy2(src_best, WEIGHTS_DIR / "best.pt")
        print(f"      Saved best weights to {WEIGHTS_DIR / 'best.pt'}")
    if src_last.exists():
        shutil.copy2(src_last, WEIGHTS_DIR / "last.pt")
        
    # Copy training plots and logs to OUTPUT_DIR
    train_run_dir = RUNS_DIR / "train"
    if train_run_dir.exists():
        for item in train_run_dir.glob("*.*"):
            if item.is_file() and item.suffix in [".png", ".csv", ".yaml", ".jpg"]:
                shutil.copy2(item, OUTPUT_DIR / item.name)
        print(f"      Copied training run artifacts to {OUTPUT_DIR}")
        
    return results, elapsed

def evaluate_and_compare(elapsed_time):
    print("[4/5] Evaluating Experiment D on Frozen 32-Image Test Benchmark...")
    best_weights = WEIGHTS_DIR / "best.pt"
    model = YOLO(str(best_weights))
    
    # 1. Official YOLO validation & test splits
    val_results = model.val(data=str(YAML_PATH), split='val')
    test_results = model.val(data=str(YAML_PATH), split='test')
    
    # Extract per-class test metrics
    per_class = {}
    maps50 = test_results.box.maps50
    maps50_95 = test_results.box.maps
    precisions = test_results.box.p
    recalls = test_results.box.r
    
    for idx, cname in enumerate(CLASSES):
        per_class[cname] = {
            'precision': float(precisions[idx]) if idx < len(precisions) else 0.0,
            'recall': float(recalls[idx]) if idx < len(recalls) else 0.0,
            'mAP50': float(maps50[idx]) if idx < len(maps50) else 0.0,
            'mAP50_95': float(maps50_95[idx]) if idx < len(maps50_95) else 0.0
        }
        
    # 2. Visual Inference on the 32 test images
    print("[5/5] Generating Visual Prediction Artifacts for 32 Test Images...")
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
            with open(lbl_path, 'r') as f:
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
            
        # Determine detection status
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
        
    # Load Exp A, Exp B, Exp C for 4-way direct comparison
    exp_a_map, exp_a_map95, exp_a_prec, exp_a_rec = 0.3417, 0.2742, 0.1827, 0.3750
    if EXP_A_REPORT_FILE.exists():
        with open(EXP_A_REPORT_FILE, 'r') as f:
            eda = json.load(f)
            exp_a_map = eda.get('test_metrics', {}).get('mAP50', exp_a_map)
            exp_a_map95 = eda.get('test_metrics', {}).get('mAP50_95', exp_a_map95)
            exp_a_prec = eda.get('test_metrics', {}).get('precision', exp_a_prec)
            exp_a_rec = eda.get('test_metrics', {}).get('recall', exp_a_rec)
            
    exp_b_map, exp_b_map95, exp_b_prec, exp_b_rec = 0.4401, 0.3838, 0.2780, 0.4120
    if EXP_B_REPORT_FILE.exists():
        with open(EXP_B_REPORT_FILE, 'r') as f:
            edb = json.load(f)
            exp_b_map = edb.get('test_metrics', {}).get('mAP50', exp_b_map)
            exp_b_map95 = edb.get('test_metrics', {}).get('mAP50_95', exp_b_map95)
            exp_b_prec = edb.get('test_metrics', {}).get('precision', exp_b_prec)
            exp_b_rec = edb.get('test_metrics', {}).get('recall', exp_b_rec)

    exp_c_map, exp_c_map95, exp_c_prec, exp_c_rec = 0.4975, 0.4073, 0.3028, 0.5988
    if EXP_C_REPORT_FILE.exists():
        with open(EXP_C_REPORT_FILE, 'r') as f:
            edc = json.load(f)
            exp_c_map = edc.get('test_metrics', {}).get('mAP50', exp_c_map)
            exp_c_map95 = edc.get('test_metrics', {}).get('mAP50_95', exp_c_map95)
            exp_c_prec = edc.get('test_metrics', {}).get('precision', exp_c_prec)
            exp_c_rec = edc.get('test_metrics', {}).get('recall', exp_c_rec)

    exp_d_map = float(test_results.box.map50)
    exp_d_map95 = float(test_results.box.map)
    exp_d_prec = float(test_results.box.mp)
    exp_d_rec = float(test_results.box.mr)
    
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
            'close_mosaic': 10,
            'training_time_seconds': round(elapsed_time, 2)
        },
        'validation_metrics': {
            'precision': float(val_results.box.mp),
            'recall': float(val_results.box.mr),
            'mAP50': float(val_results.box.map50),
            'mAP50_95': float(val_results.box.map)
        },
        'test_metrics': {
            'precision': exp_d_prec,
            'recall': exp_d_rec,
            'mAP50': exp_d_map,
            'mAP50_95': exp_d_map95,
            'true_positives': tp_count,
            'partial_matches': partial_count,
            'false_negatives': fn_count,
            'false_positives': fp_count
        },
        'comparison_4way': {
            'exp_a_baseline': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 128, 'precision': exp_a_prec, 'recall': exp_a_rec, 'mAP50': exp_a_map, 'mAP50_95': exp_a_map95},
            'exp_b_expanded': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 343, 'precision': exp_b_prec, 'recall': exp_b_rec, 'mAP50': exp_b_map, 'mAP50_95': exp_b_map95},
            'exp_c_targeted': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 537, 'precision': exp_c_prec, 'recall': exp_c_rec, 'mAP50': exp_c_map, 'mAP50_95': exp_c_map95},
            'exp_d_yolov8s': {'model': 'yolov8s', 'params': '11.2M', 'train_imgs': 537, 'precision': exp_d_prec, 'recall': exp_d_rec, 'mAP50': exp_d_map, 'mAP50_95': exp_d_map95},
            'delta_d_vs_c_mAP50': exp_d_map - exp_c_map,
            'delta_d_vs_b_mAP50': exp_d_map - exp_b_map,
            'delta_d_vs_a_mAP50': exp_d_map - exp_a_map
        },
        'per_class_test_metrics': per_class,
        'test_inspections': inspections
    }
    
    report_file = OUTPUT_DIR / "experiment_d_report.json"
    with open(report_file, 'w') as f:
        json.dump(report, f, indent=2)
        
    print("\n" + "=" * 80)
    print("EXPERIMENT D EVALUATION COMPLETE")
    print(f"Test mAP@50:    {exp_d_map:.4f} (Exp A: {exp_a_map:.4f} | Exp B: {exp_b_map:.4f} | Exp C: {exp_c_map:.4f})")
    print(f"Test mAP@50-95: {exp_d_map95:.4f} (Exp A: {exp_a_map95:.4f} | Exp B: {exp_b_map95:.4f} | Exp C: {exp_c_map95:.4f})")
    print(f"Test Precision: {exp_d_prec:.4f} (Exp A: {exp_a_prec:.4f} | Exp B: {exp_b_prec:.4f} | Exp C: {exp_c_prec:.4f})")
    print(f"Test Recall:    {exp_d_rec:.4f} (Exp A: {exp_a_rec:.4f} | Exp B: {exp_b_rec:.4f} | Exp C: {exp_c_rec:.4f})")
    print(f"Misses (FN):    {fn_count} / 32")
    print("=" * 80)
    return report

def main():
    verify_benchmark_integrity()
    ensure_yaml()
    results, elapsed = train_model()
    evaluate_and_compare(elapsed)

if __name__ == "__main__":
    main()
