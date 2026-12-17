"""
NutriLens AI - Experiment E Training Pipeline
Model: YOLOv8s (yolov8s.pt - 11.2M Parameters)
Dataset: backend/python_cv/dataset_real (653 Train, 32 Frozen Val, 32 Frozen Test - 717 Total)
Identical hyperparameters to Experiment D for controlled dataset expansion comparison:
- imgsz: 640
- batch: 8
- epochs: 60 (patience: 15)
- optimizer: AdamW (lr0: 0.001, weight_decay: 0.0005)
- augmentations: hsv_h=0.015, hsv_s=0.5, hsv_v=0.3, degrees=10, fliplr=0.5, close_mosaic=10
Outputs strictly isolated to: backend/python_cv/models/experiment_e_targeted_real/
Active model models/best.pt is NOT touched.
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

if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

BASE_DIR = Path("D:/nutrition-app/backend/python_cv")
DATASET_DIR = BASE_DIR / "dataset_real"
YAML_PATH = DATASET_DIR / "dataset.yaml"
OUTPUT_DIR = BASE_DIR / "models/experiment_e_targeted_real"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
WEIGHTS_DIR = OUTPUT_DIR / "weights"
WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
TEST_PRED_DIR = OUTPUT_DIR / "test_predictions"
TEST_PRED_DIR.mkdir(parents=True, exist_ok=True)
RUNS_DIR = BASE_DIR / "runs_experiment_e"

BENCHMARK_HASHES_FILE = BASE_DIR / "models/experiment_a_baseline/frozen_benchmark_hashes.json"
EXP_A_REPORT_FILE = BASE_DIR / "models/experiment_a_baseline/baseline_option_a_report.json"
EXP_B_REPORT_FILE = BASE_DIR / "models/experiment_b_expanded_real/experiment_b_report.json"
EXP_C_REPORT_FILE = BASE_DIR / "models/experiment_c_targeted_real/experiment_c_report.json"
EXP_D_REPORT_FILE = BASE_DIR / "models/experiment_d_yolov8s/experiment_d_report.json"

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
    
    if val_ok != 32 or test_ok != 32 or train_count != 653:
        raise RuntimeError(f"Benchmark integrity violation! Train: {train_count}/653, Val: {val_ok}/32, Test: {test_ok}/32")
    print(f"      Train images: {train_count}/653 | Validation: {val_ok}/32 matched | Test: {test_ok}/32 matched (100% frozen).")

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
        print("      Resuming Experiment E training from checkpoint...")
        model = YOLO(str(src_last))
        start_time = time.time()
        results = model.train(resume=True)
        elapsed = time.time() - start_time
    else:
        print("[2/5] Initializing YOLOv8 Small (yolov8s.pt - 11.2M params) for Experiment E...")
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
        print("[3/5] Starting Experiment E Training Run (653 training images, YOLOv8s)...")
        start_time = time.time()
        results = model.train(**train_args)
        elapsed = time.time() - start_time
        
    print(f"      Training completed in {elapsed:.2f} seconds.")
    
    # Copy best and last weights into isolated Experiment E weights directory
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
    print("[4/5] Evaluating Experiment E on Frozen 32-Image Test Benchmark...")
    best_weights = WEIGHTS_DIR / "best.pt"
    model = YOLO(str(best_weights))
    
    # 1. Official YOLO validation & test splits
    val_results = model.val(data=str(YAML_PATH), split='val')
    test_results = model.val(data=str(YAML_PATH), split='test')
    
    # Extract per-class test metrics using ap50 and ap
    per_class = {}
    maps50 = test_results.box.ap50
    maps50_95 = test_results.box.ap
    precisions = test_results.box.p
    recalls = test_results.box.r
    ap_class_idx = list(test_results.box.ap_class_index)
    
    for i, c_idx in enumerate(ap_class_idx):
        cname = CLASSES[c_idx]
        per_class[cname] = {
            'class_id': int(c_idx),
            'precision': round(float(precisions[i]), 4),
            'recall': round(float(recalls[i]), 4),
            'mAP50': round(float(maps50[i]), 4),
            'mAP50_95': round(float(maps50_95[i]), 4)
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
        
    # Load baselines for 5-way comparison
    def load_metrics(report_path, default_vals):
        if report_path.exists():
            try:
                with open(report_path, 'r', encoding='utf-8') as f:
                    d = json.load(f)
                    tm = d.get('test_metrics', {})
                    return {
                        'precision': tm.get('precision', default_vals[0]),
                        'recall': tm.get('recall', default_vals[1]),
                        'mAP50': tm.get('mAP50', default_vals[2]),
                        'mAP50_95': tm.get('mAP50_95', default_vals[3])
                    }
            except Exception:
                pass
        return {'precision': default_vals[0], 'recall': default_vals[1], 'mAP50': default_vals[2], 'mAP50_95': default_vals[3]}
        
    a_m = load_metrics(EXP_A_REPORT_FILE, [0.1827, 0.3750, 0.3417, 0.2742])
    b_m = load_metrics(EXP_B_REPORT_FILE, [0.2780, 0.4120, 0.4401, 0.3838])
    c_m = load_metrics(EXP_C_REPORT_FILE, [0.3028, 0.5988, 0.4975, 0.4073])
    d_m = load_metrics(EXP_D_REPORT_FILE, [0.2452, 0.6952, 0.4548, 0.3712])

    exp_e_map = float(test_results.box.map50)
    exp_e_map95 = float(test_results.box.map)
    exp_e_prec = float(test_results.box.mp)
    exp_e_rec = float(test_results.box.mr)

    # Confusion Family Analysis
    families = {
        'Protein Family': ['chicken', 'salmon', 'tofu', 'egg'],
        'Green Family': ['broccoli', 'asparagus', 'salad'],
        'Smooth / Spread Family': ['almond_butter', 'dal'],
        'Grain / Carb Family': ['quinoa', 'rice', 'oatmeal', 'bread', 'sweet_potato', 'avocado']
    }
    
    family_analysis = {}
    for fam_name, members in families.items():
        fam_metrics = {m: per_class.get(m, {}) for m in members}
        avg_map50 = np.mean([fam_metrics[m].get('mAP50', 0.0) for m in members])
        avg_recall = np.mean([fam_metrics[m].get('recall', 0.0) for m in members])
        family_analysis[fam_name] = {
            'members': fam_metrics,
            'avg_mAP50': round(float(avg_map50), 4),
            'avg_recall': round(float(avg_recall), 4)
        }

    # Composite / Multi-Food Plate Analysis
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

    report = {
        'experiment': 'Experiment E: Targeted Real Food Expansion (717 Total Images, 653 Train, YOLOv8s)',
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'dataset': {
            'source': 'backend/python_cv/dataset_real',
            'train_images': len(list((DATASET_DIR / "images/train").glob("*.jpg"))),
            'val_images': 32,
            'test_images': 32,
            'total_images': 717,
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
            'precision': round(float(val_results.box.mp), 4),
            'recall': round(float(val_results.box.mr), 4),
            'mAP50': round(float(val_results.box.map50), 4),
            'mAP50_95': round(float(val_results.box.map), 4)
        },
        'test_metrics': {
            'precision': round(exp_e_prec, 4),
            'recall': round(exp_e_rec, 4),
            'mAP50': round(exp_e_map, 4),
            'mAP50_95': round(exp_e_map95, 4),
            'true_positives': tp_count,
            'partial_matches': partial_count,
            'false_negatives': fn_count,
            'false_positives': fp_count
        },
        'comparison_5way': {
            'exp_a_baseline': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 128, 'precision': a_m['precision'], 'recall': a_m['recall'], 'mAP50': a_m['mAP50'], 'mAP50_95': a_m['mAP50_95']},
            'exp_b_expanded': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 343, 'precision': b_m['precision'], 'recall': b_m['recall'], 'mAP50': b_m['mAP50'], 'mAP50_95': b_m['mAP50_95']},
            'exp_c_targeted': {'model': 'yolov8n', 'params': '3.2M', 'train_imgs': 537, 'precision': c_m['precision'], 'recall': c_m['recall'], 'mAP50': c_m['mAP50'], 'mAP50_95': c_m['mAP50_95']},
            'exp_d_yolov8s': {'model': 'yolov8s', 'params': '11.2M', 'train_imgs': 537, 'precision': d_m['precision'], 'recall': d_m['recall'], 'mAP50': d_m['mAP50'], 'mAP50_95': d_m['mAP50_95']},
            'exp_e_targeted': {'model': 'yolov8s', 'params': '11.2M', 'train_imgs': 653, 'precision': round(exp_e_prec, 4), 'recall': round(exp_e_rec, 4), 'mAP50': round(exp_e_map, 4), 'mAP50_95': round(exp_e_map95, 4)},
            'delta_e_vs_d_mAP50': round(exp_e_map - d_m['mAP50'], 4),
            'delta_e_vs_c_mAP50': round(exp_e_map - c_m['mAP50'], 4),
            'delta_e_vs_d_recall': round(exp_e_rec - d_m['recall'], 4),
            'delta_e_vs_c_recall': round(exp_e_rec - c_m['recall'], 4)
        },
        'per_class_test_metrics': per_class,
        'family_analysis': family_analysis,
        'composite_plate_analysis': composite_results,
        'test_inspections': inspections
    }
    
    report_file = OUTPUT_DIR / "experiment_e_report.json"
    with open(report_file, 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=2)
        
    print("\n" + "=" * 80)
    print("EXPERIMENT E EVALUATION COMPLETE")
    print(f"Test mAP@50:    {exp_e_map:.4f} (Exp C: {c_m['mAP50']:.4f} | Exp D: {d_m['mAP50']:.4f})")
    print(f"Test mAP@50-95: {exp_e_map95:.4f} (Exp C: {c_m['mAP50_95']:.4f} | Exp D: {d_m['mAP50_95']:.4f})")
    print(f"Test Precision: {exp_e_prec:.4f} (Exp C: {c_m['precision']:.4f} | Exp D: {d_m['precision']:.4f})")
    print(f"Test Recall:    {exp_e_rec:.4f} (Exp C: {c_m['recall']:.4f} | Exp D: {d_m['recall']:.4f})")
    print(f"Misses (FN):    {fn_count} / 32")
    print(f"Accurate / Partial: {tp_count + partial_count} / 32")
    print("=" * 80)
    return report

def main():
    verify_benchmark_integrity()
    ensure_yaml()
    results, elapsed = train_model()
    evaluate_and_compare(elapsed)

if __name__ == "__main__":
    main()
