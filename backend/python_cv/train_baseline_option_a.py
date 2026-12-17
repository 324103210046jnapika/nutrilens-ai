"""
NutriLens AI - Option A: Baseline Real Food Computer Vision Training Run
Trains YOLOv8 Nano strictly on audited 100% genuine real-food dataset (dataset_real).
Configuration:
- Dataset: dataset_real (128 train, 32 val, 32 test)
- Model: yolov8n.pt
- Image size: 640
- Batch size: 8
- Epochs: 60 (patience=15)
- Optimizer: AdamW (lr0=0.001, weight_decay=0.0005)
- Augmentations: hsv_h=0.015, hsv_s=0.5, hsv_v=0.3, degrees=10.0, fliplr=0.5, close_mosaic=10
"""

import os
import sys
import time
import json
import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import pandas as pd
from ultralytics import YOLO

BASE_DIR = Path(__file__).resolve().parent
DATASET_REAL_YAML = BASE_DIR / "dataset_real" / "dataset.yaml"
MODELS_DIR = BASE_DIR / "models"
RUNS_DIR = BASE_DIR / "runs_real_baseline"
TEST_PRED_DIR = BASE_DIR / "test_predictions_real"

MODELS_DIR.mkdir(parents=True, exist_ok=True)
RUNS_DIR.mkdir(parents=True, exist_ok=True)
TEST_PRED_DIR.mkdir(parents=True, exist_ok=True)

CLASSES = [
    "oatmeal", "berries", "almond_butter", "chicken",
    "rice", "broccoli", "dal", "egg",
    "salmon", "avocado", "bread", "quinoa",
    "asparagus", "salad", "tofu", "sweet_potato"
]

def run_experiment():
    print("=" * 80)
    print("NUTRILENS AI - OPTION A: REAL FOOD COMPUTER VISION BASELINE TRAINING")
    print("=" * 80)
    print(f"Dataset YAML       : {DATASET_REAL_YAML}")
    print(f"Base Model         : yolov8n.pt")
    print(f"Epochs             : 60 (patience=15)")
    print(f"Batch Size         : 8")
    print(f"Image Size         : 640")
    print(f"Optimizer          : AdamW (lr0=0.001, weight_decay=0.0005)")
    print(f"Augmentations      : hsv_h=0.015, hsv_s=0.5, hsv_v=0.3, degrees=10, fliplr=0.5, close_mosaic=10")
    print("=" * 80)

    start_time = time.time()
    
    # 1. Load Pretrained YOLOv8n
    model = YOLO("yolov8n.pt")

    # 2. Train with exact required hyperparameters
    results = model.train(
        data=str(DATASET_REAL_YAML),
        epochs=60,
        patience=15,
        imgsz=640,
        batch=8,
        workers=0,
        optimizer="AdamW",
        lr0=0.001,
        weight_decay=0.0005,
        hsv_h=0.015,
        hsv_s=0.5,
        hsv_v=0.3,
        degrees=10.0,
        fliplr=0.5,
        close_mosaic=10,
        project=str(RUNS_DIR),
        name="option_a_real_baseline",
        exist_ok=True,
        verbose=True,
        plots=True,
        save=True
    )

    training_time = time.time() - start_time
    print(f"\n[SUCCESS] Baseline training completed in {training_time:.2f} seconds ({training_time/60:.2f} minutes).")

    # Locate Best Model Weights
    best_weights = RUNS_DIR / "option_a_real_baseline" / "weights" / "best.pt"
    if not best_weights.exists():
        best_weights = RUNS_DIR / "option_a_real_baseline" / "weights" / "last.pt"
        
    print(f"Loading best weights from: {best_weights}")
    best_model = YOLO(str(best_weights))
    
    # Copy best weights to models/best.pt
    dst_best = MODELS_DIR / "best.pt"
    shutil.copy2(best_weights, dst_best)
    print(f"Copied best weights to: {dst_best}")

    # 3. Read training CSV metrics & identify Best Epoch and losses
    results_csv = RUNS_DIR / "option_a_real_baseline" / "results.csv"
    best_epoch_info = {}
    if results_csv.exists():
        df = pd.read_csv(results_csv)
        df.columns = [c.strip() for c in df.columns]
        # Find epoch with highest mAP50(B)
        if "metrics/mAP50(B)" in df.columns:
            best_idx = df["metrics/mAP50(B)"].idxmax()
            best_row = df.iloc[best_idx]
            best_epoch_info = {
                "best_epoch": int(best_row.get("epoch", best_idx + 1)),
                "train_box_loss": float(best_row.get("train/box_loss", 0.0)),
                "train_cls_loss": float(best_row.get("train/cls_loss", 0.0)),
                "train_dfl_loss": float(best_row.get("train/dfl_loss", 0.0)),
                "val_box_loss": float(best_row.get("val/box_loss", 0.0)),
                "val_cls_loss": float(best_row.get("val/cls_loss", 0.0)),
                "val_dfl_loss": float(best_row.get("val/dfl_loss", 0.0)),
                "val_precision": float(best_row.get("metrics/precision(B)", 0.0)),
                "val_recall": float(best_row.get("metrics/recall(B)", 0.0)),
                "val_mAP50": float(best_row.get("metrics/mAP50(B)", 0.0)),
                "val_mAP50_95": float(best_row.get("metrics/mAP50-95(B)", 0.0))
            }

    # 4. Strict Validation Split Evaluation
    print("\n" + "=" * 60)
    print("EVALUATING ON VALIDATION SET (32 images)")
    print("=" * 60)
    val_results = best_model.val(data=str(DATASET_REAL_YAML), split="val", plots=True)
    
    val_p = float(val_results.results_dict.get("metrics/precision(B)", 0.0))
    val_r = float(val_results.results_dict.get("metrics/recall(B)", 0.0))
    val_map50 = float(val_results.results_dict.get("metrics/mAP50(B)", 0.0))
    val_map50_95 = float(val_results.results_dict.get("metrics/mAP50-95(B)", 0.0))

    # 5. Strict Independent Test Set Evaluation
    print("\n" + "=" * 60)
    print("EVALUATING ON HELD-OUT TEST SET (32 images)")
    print("=" * 60)
    test_results = best_model.val(data=str(DATASET_REAL_YAML), split="test", plots=True)
    
    test_p = float(test_results.results_dict.get("metrics/precision(B)", 0.0))
    test_r = float(test_results.results_dict.get("metrics/recall(B)", 0.0))
    test_map50 = float(test_results.results_dict.get("metrics/mAP50(B)", 0.0))
    test_map50_95 = float(test_results.results_dict.get("metrics/mAP50-95(B)", 0.0))

    # Per-Class Metrics Extraction on Test Set
    per_class_metrics = {}
    if hasattr(test_results, 'box') and hasattr(test_results.box, 'maps'):
        class_maps = test_results.box.maps
        class_p = test_results.box.p
        class_r = test_results.box.r
        for idx, cname in enumerate(CLASSES):
            if idx < len(class_maps):
                per_class_metrics[cname] = {
                    "precision": float(class_p[idx]) if idx < len(class_p) else 0.0,
                    "recall": float(class_r[idx]) if idx < len(class_r) else 0.0,
                    "mAP50": float(class_maps[idx]) if idx < len(class_maps) else 0.0,
                    "mAP50_95": float(class_maps[idx]) if idx < len(class_maps) else 0.0
                }

    # 6. Generate Predictions on Held-Out Test Set
    print("\n" + "=" * 60)
    print("GENERATING VISUAL TEST SET PREDICTIONS")
    print("=" * 60)
    
    test_img_dir = BASE_DIR / "dataset_real" / "images" / "test"
    test_lbl_dir = BASE_DIR / "dataset_real" / "labels" / "test"
    test_images = sorted(list(test_img_dir.glob("*.jpg")))
    
    test_inspections = []
    
    # Clean preview directory
    for f in TEST_PRED_DIR.glob("*.*"):
        f.unlink()

    for t_img_p in test_images:
        t_lbl_p = test_lbl_dir / f"{t_img_p.stem}.txt"
        
        # Read Ground Truth
        gt_boxes = []
        if t_lbl_p.exists():
            with open(t_lbl_p, "r", encoding="utf-8") as lf:
                for line in lf:
                    parts = line.strip().split()
                    if len(parts) == 5:
                        cid = int(parts[0])
                        gt_boxes.append({
                            "class_id": cid,
                            "class_name": CLASSES[cid],
                            "bbox": [float(x) for x in parts[1:]]
                        })
                        
        # Run YOLO Inference
        pred = best_model.predict(source=str(t_img_p), conf=0.15, verbose=False)[0]
        
        preds_list = []
        for box in pred.boxes:
            cid = int(box.cls.item())
            conf = float(box.conf.item())
            xyxy = [float(x) for x in box.xyxy[0].tolist()]
            xywhn = [float(x) for x in box.xywhn[0].tolist()]
            preds_list.append({
                "class_id": cid,
                "class_name": CLASSES[cid],
                "confidence": round(conf, 4),
                "xyxy": xyxy,
                "xywhn": xywhn
            })
            
        # Draw side-by-side or combined visual inspection
        with Image.open(t_img_p) as im:
            vis_im = im.copy()
            draw = ImageDraw.Draw(vis_im)
            w, h = vis_im.size
            
            # Draw Ground Truth (Dashed / Blue)
            for gt in gt_boxes:
                xc, yc, bw, bh = gt["bbox"]
                xmin = (xc - bw/2) * w
                ymin = (yc - bh/2) * h
                xmax = (xc + bw/2) * w
                ymax = (yc + bh/2) * h
                draw.rectangle([xmin, ymin, xmax, ymax], outline=(0, 150, 255), width=2)
                draw.text((xmin + 4, max(2, ymin - 16)), f"GT: {gt['class_name']}", fill=(0, 150, 255))
                
            # Draw Prediction (Green if correct class, Red/Orange if false)
            for pr in preds_list:
                xmin, ymin, xmax, ymax = pr["xyxy"]
                # Check if matches GT class
                is_correct = any(gt["class_id"] == pr["class_id"] for gt in gt_boxes)
                color = (0, 255, 0) if is_correct else (255, 60, 60)
                draw.rectangle([xmin, ymin, xmax, ymax], outline=color, width=3)
                draw.rectangle([xmin, min(h-20, ymax), xmin + 180, min(h, ymax + 20)], fill=(0, 0, 0))
                draw.text((xmin + 4, min(h-18, ymax + 2)), f"YOLO: {pr['class_name']} ({pr['confidence']*100:.1f}%)", fill=color)
                
            out_vis_p = TEST_PRED_DIR / f"pred_{t_img_p.name}"
            vis_im.save(out_vis_p, "JPEG", quality=92)
            
        # Determine error taxonomy
        gt_classes = [g["class_name"] for g in gt_boxes]
        pred_classes = [p["class_name"] for p in preds_list]
        
        status = "CORRECT"
        if not pred_classes:
            status = "FALSE NEGATIVE (Missed)"
        elif set(pred_classes) == set(gt_classes):
            status = "TRUE POSITIVE (Accurate)"
        elif any(c in gt_classes for c in pred_classes):
            status = "PARTIAL MATCH"
        else:
            status = "FALSE POSITIVE (Misclassified)"
            
        test_inspections.append({
            "image": t_img_p.name,
            "ground_truth": gt_classes,
            "predictions": [{"class": p["class_name"], "confidence": p["confidence"]} for p in preds_list],
            "status": status,
            "vis_file": str(out_vis_p)
        })

    # Summary Assessment
    n_tp = sum(1 for x in test_inspections if "TRUE POSITIVE" in x["status"])
    n_partial = sum(1 for x in test_inspections if "PARTIAL" in x["status"])
    n_fn = sum(1 for x in test_inspections if "FALSE NEGATIVE" in x["status"])
    n_fp = sum(1 for x in test_inspections if "FALSE POSITIVE" in x["status"])
    
    print("\n" + "=" * 80)
    print("HELD-OUT TEST SET EVALUATION SUMMARY (32 Real Food Photographs)")
    print("=" * 80)
    print(f"Total Test Images      : {len(test_images)}")
    print(f"True Positive Matches  : {n_tp} ({n_tp/len(test_images)*100:.1f}%)")
    print(f"Partial Matches        : {n_partial} ({n_partial/len(test_images)*100:.1f}%)")
    print(f"False Negatives (Miss) : {n_fn} ({n_fn/len(test_images)*100:.1f}%)")
    print(f"False Positives (Miscl): {n_fp} ({n_fp/len(test_images)*100:.1f}%)")
    print(f"Test Precision         : {test_p:.4f}")
    print(f"Test Recall            : {test_r:.4f}")
    print(f"Test mAP@50            : {test_map50:.4f}")
    print(f"Test mAP@50-95         : {test_map50_95:.4f}")
    print("=" * 80)

    # Save comprehensive metrics JSON
    summary_report = {
        "experiment": "Option A: 100% Genuine Real Food Baseline",
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "dataset": {
            "source": "backend/python_cv/dataset_real",
            "train_images": 128,
            "val_images": 32,
            "test_images": 32,
            "total_images": 192,
            "classes_count": len(CLASSES)
        },
        "training_configuration": {
            "model": "yolov8n.pt",
            "epochs_max": 60,
            "early_stopping_patience": 15,
            "batch_size": 8,
            "imgsz": 640,
            "optimizer": "AdamW",
            "lr0": 0.001,
            "weight_decay": 0.0005,
            "hsv_h": 0.015,
            "hsv_s": 0.5,
            "hsv_v": 0.3,
            "degrees": 10.0,
            "fliplr": 0.5,
            "close_mosaic": 10,
            "training_time_seconds": round(training_time, 2)
        },
        "best_epoch_info": best_epoch_info,
        "validation_metrics": {
            "precision": val_p,
            "recall": val_r,
            "mAP50": val_map50,
            "mAP50_95": val_map50_95
        },
        "test_metrics": {
            "precision": test_p,
            "recall": test_r,
            "mAP50": test_map50,
            "mAP50_95": test_map50_95,
            "true_positives": n_tp,
            "partial_matches": n_partial,
            "false_negatives": n_fn,
            "false_positives": n_fp
        },
        "per_class_test_metrics": per_class_metrics,
        "test_inspections": test_inspections
    }

    report_p = MODELS_DIR / "baseline_option_a_report.json"
    with open(report_p, "w", encoding="utf-8") as rf:
        json.dump(summary_report, rf, indent=2)

    print(f"\nSaved full report to: {report_p}")
    return summary_report

if __name__ == "__main__":
    run_experiment()
