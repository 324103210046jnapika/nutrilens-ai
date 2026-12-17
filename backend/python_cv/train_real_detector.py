"""
NutriLens AI - Real Dataset Computer Vision Fine-Tuning Pipeline
Trains YOLOv8 object detector on python_cv/dataset_real across the 16 canonical food classes.
"""

import os
import sys
import time
import json
import shutil
from pathlib import Path
from ultralytics import YOLO

BASE_DIR = Path(__file__).resolve().parent
DATASET_REAL_YAML = BASE_DIR / "dataset_real" / "dataset.yaml"
MODELS_DIR = BASE_DIR / "models"
TRAINING_DIR = BASE_DIR / "training_real"

def train():
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    TRAINING_DIR.mkdir(parents=True, exist_ok=True)

    print("=" * 80)
    print("NUTRILENS AI - FINE-TUNING COMPUTER VISION MODEL ON REAL FOOD DATASET")
    print("=" * 80)
    print(f"Dataset YAML: {DATASET_REAL_YAML}")
    
    start_time = time.time()

    # Load pretrained YOLOv8n
    model = YOLO("yolov8n.pt")

    # Train on dataset_real
    results = model.train(
        data=str(DATASET_REAL_YAML),
        epochs=15,
        imgsz=640,
        batch=16,
        workers=0,
        project=str(TRAINING_DIR),
        name="food_detector_real_run",
        exist_ok=True,
        verbose=True,
        plots=True,
        mosaic=0.8,
        mixup=0.1,
        hsv_h=0.015,
        hsv_s=0.5,
        hsv_v=0.4,
        degrees=10.0,
        scale=0.3,
        fliplr=0.5
    )

    training_time = time.time() - start_time
    print(f"\n[OK] Real dataset fine-tuning completed in {training_time:.2f} seconds.")

    # Validation evaluation
    print("\n--- Evaluating on Validation Split ---")
    val_res = model.val(data=str(DATASET_REAL_YAML), split="val")
    val_metrics = {
        "precision": float(val_res.results_dict.get("metrics/precision(B)", 0.0)),
        "recall": float(val_res.results_dict.get("metrics/recall(B)", 0.0)),
        "mAP50": float(val_res.results_dict.get("metrics/mAP50(B)", 0.0)),
        "mAP50_95": float(val_res.results_dict.get("metrics/mAP50-95(B)", 0.0))
    }

    # Test evaluation
    print("\n--- Evaluating on Test Split ---")
    test_res = model.val(data=str(DATASET_REAL_YAML), split="test")
    test_metrics = {
        "precision": float(test_res.results_dict.get("metrics/precision(B)", 0.0)),
        "recall": float(test_res.results_dict.get("metrics/recall(B)", 0.0)),
        "mAP50": float(test_res.results_dict.get("metrics/mAP50(B)", 0.0)),
        "mAP50_95": float(test_res.results_dict.get("metrics/mAP50-95(B)", 0.0))
    }

    # Copy weights to models/best.pt
    src_best = TRAINING_DIR / "food_detector_real_run" / "weights" / "best.pt"
    dst_best = MODELS_DIR / "best.pt"
    if src_best.exists():
        shutil.copy2(src_best, dst_best)
        print(f"[OK] Saved model weights to: {dst_best}")

    # Save metrics JSON
    metrics_data = {
        "architecture": "YOLOv8n Transfer Learning",
        "datasetSource": "dataset_real (Food Photography & Authentic Recipes)",
        "dataset": {
            "trainImages": 280,
            "valImages": 60,
            "testImages": 60,
            "totalImages": 400
        },
        "training": {
            "epochs": 15,
            "batchSize": 16,
            "trainingTimeSec": round(training_time, 2)
        },
        "validationMetrics": val_metrics,
        "testMetrics": test_metrics,
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    }

    metrics_path = MODELS_DIR / "training_metrics_real.json"
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics_data, f, indent=2)

    print("\n==================================================")
    print("REAL DATASET TRAINING & VALIDATION SUMMARY")
    print("==================================================")
    print(f"Validation Precision : {val_metrics['precision']:.4f}")
    print(f"Validation Recall    : {val_metrics['recall']:.4f}")
    print(f"Validation mAP@50    : {val_metrics['mAP50']:.4f}")
    print(f"Validation mAP@50-95 : {val_metrics['mAP50_95']:.4f}")
    print(f"Test mAP@50          : {test_metrics['mAP50']:.4f}")
    print(f"Training Time        : {training_time:.2f}s")
    print("==================================================")

if __name__ == "__main__":
    train()
