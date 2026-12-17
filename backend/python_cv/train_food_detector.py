"""
NutriLens AI - Model Training & Fine-Tuning Pipeline
Fine-tunes a YOLOv8 object detector on the nutritional food dataset using transfer learning.
Computes validation & test metrics and saves the best model weights to models/best.pt.
"""

import os
import sys
import time
import json
import shutil
from ultralytics import YOLO

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_YAML = os.path.join(BASE_DIR, "dataset.yaml")
MODELS_DIR = os.path.join(BASE_DIR, "models")
TRAINING_DIR = os.path.join(BASE_DIR, "training")

def train():
    os.makedirs(MODELS_DIR, exist_ok=True)
    os.makedirs(TRAINING_DIR, exist_ok=True)

    print("==================================================")
    print("NUTRILENS AI - TRAINING COMPUTER VISION FOOD DETECTOR")
    print("==================================================")
    print(f"Dataset config: {DATASET_YAML}")
    print(f"Base architecture: YOLOv8n (Nano - optimized for edge/mobile)")

    start_time = time.time()

    # 1. Load pretrained YOLOv8n model
    model = YOLO("yolov8n.pt")

    # 2. Fine-tune on food dataset with realistic augmentations
    results = model.train(
        data=DATASET_YAML,
        epochs=15,
        imgsz=640,
        batch=16,
        workers=0,  # Single-process data loading on Windows
        project=TRAINING_DIR,
        name="food_detector_run",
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
    print(f"\n[OK] Fine-tuning completed in {training_time:.2f} seconds.")

    # 3. Validate on validation split
    print("\n--- Running Validation Split Evaluation ---")
    val_results = model.val(data=DATASET_YAML, split="val")
    val_metrics = {
        "precision": float(val_results.results_dict.get("metrics/precision(B)", 0.0)),
        "recall": float(val_results.results_dict.get("metrics/recall(B)", 0.0)),
        "mAP50": float(val_results.results_dict.get("metrics/mAP50(B)", 0.0)),
        "mAP50_95": float(val_results.results_dict.get("metrics/mAP50-95(B)", 0.0)),
        "fitness": float(val_results.fitness) if hasattr(val_results, "fitness") else 0.0
    }

    # 4. Evaluate on unseen test split
    print("\n--- Running Test Split Evaluation (Generalization Test) ---")
    test_results = model.val(data=DATASET_YAML, split="test")
    test_metrics = {
        "precision": float(test_results.results_dict.get("metrics/precision(B)", 0.0)),
        "recall": float(test_results.results_dict.get("metrics/recall(B)", 0.0)),
        "mAP50": float(test_results.results_dict.get("metrics/mAP50(B)", 0.0)),
        "mAP50_95": float(test_results.results_dict.get("metrics/mAP50-95(B)", 0.0))
    }

    # 5. Copy best model weights to models/best.pt
    run_dir = os.path.join(TRAINING_DIR, "food_detector_run", "weights")
    src_best = os.path.join(run_dir, "best.pt")
    dst_best = os.path.join(MODELS_DIR, "best.pt")

    if os.path.exists(src_best):
        shutil.copy2(src_best, dst_best)
        print(f"[OK] Saved best model weights to: {dst_best}")
    else:
        # Fallback to last.pt if best.pt not generated
        src_last = os.path.join(run_dir, "last.pt")
        if os.path.exists(src_last):
            shutil.copy2(src_last, dst_best)
            print(f"[OK] Saved model weights (last.pt) to: {dst_best}")

    # 6. Save comprehensive training metrics artifact
    metrics_data = {
        "architecture": "YOLOv8n Transfer Learning",
        "baseWeights": "yolov8n.pt",
        "numClasses": 16,
        "classes": [
            "oatmeal", "berries", "almond_butter", "chicken", "rice",
            "broccoli", "dal", "egg", "salmon", "avocado",
            "bread", "quinoa", "asparagus", "salad", "tofu", "sweet_potato"
        ],
        "dataset": {
            "trainImages": 320,
            "valImages": 65,
            "testImages": 65,
            "totalImages": 450
        },
        "training": {
            "epochs": 15,
            "batchSize": 16,
            "imageSize": 640,
            "trainingTimeSec": round(training_time, 2)
        },
        "validationMetrics": val_metrics,
        "testMetrics": test_metrics,
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    }

    metrics_path = os.path.join(MODELS_DIR, "training_metrics.json")
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics_data, f, indent=2)

    print("\n==================================================")
    print("TRAINING & VALIDATION SUMMARY")
    print("==================================================")
    print(f"Validation Precision : {val_metrics['precision']:.4f}")
    print(f"Validation Recall    : {val_metrics['recall']:.4f}")
    print(f"Validation mAP@50    : {val_metrics['mAP50']:.4f}")
    print(f"Validation mAP@50-95 : {val_metrics['mAP50_95']:.4f}")
    print(f"Test mAP@50          : {test_metrics['mAP50']:.4f}")
    print(f"Training Time        : {training_time:.2f}s")
    print(f"Metrics JSON saved to: {metrics_path}")
    print("==================================================")

if __name__ == "__main__":
    train()
