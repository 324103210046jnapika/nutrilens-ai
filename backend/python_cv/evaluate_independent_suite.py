"""
evaluate_independent_suite.py
------------------------------
Independent evaluation of YOLO models on frozen 10-meal real camera test suite:
- Compares:
  1. models/best.pt (Current Production YOLOv8n, 16 classes)
  2. models/experiment_c_targeted_real/weights/best.pt (Experiment C YOLOv8n)
  3. models/experiment_d_yolov8s/weights/best.pt (Experiment D YOLOv8s)
  4. models/experiment_e_targeted_real/weights/best.pt (Experiment E YOLOv8s)
- Inspects:
  - Multiple food detection capability
  - Bounding box localization and area ratios (>85% flags)
  - True detections vs false positives vs misses
  - Performance delta across models
"""

import os
import sys
import json
from pathlib import Path
from ultralytics import YOLO

BASE_DIR = Path("D:/nutrition-app/backend/python_cv")
SUITE_DIR = BASE_DIR / "real_test_suite_independent"

GROUND_TRUTH = {
    "real_01_oatmeal_berries.jpg": ["oatmeal", "berries"],
    "real_02_chicken_quinoa_bowl.jpg": ["chicken", "quinoa", "broccoli"],
    "real_03_rice_dal_curry.jpg": ["rice", "dal"],
    "real_04_chicken_greek_salad.jpg": ["chicken", "salad"],
    "real_05_eggs_toast_avocado.jpg": ["egg", "bread", "avocado"],
    "real_06_salmon_quinoa_asparagus.jpg": ["salmon", "quinoa", "asparagus"],
    "real_07_tofu_salad_sweetpotato.jpg": ["tofu", "salad", "sweet_potato"],
    "real_08_oatmeal_almond_butter.jpg": ["oatmeal", "almond_butter"],
    "real_09_chicken_quinoa_broccoli.jpg": ["chicken", "quinoa", "broccoli"],
    "real_10_rice_dal_thali.jpg": ["rice", "dal", "salad"]
}

MODELS = {
    "best_production": BASE_DIR / "models/best.pt",
    "experiment_c_yolov8n": BASE_DIR / "models/experiment_c_targeted_real/weights/best.pt",
    "experiment_d_yolov8s": BASE_DIR / "models/experiment_d_yolov8s/weights/best.pt",
    "experiment_e_yolov8s": BASE_DIR / "models/experiment_e_targeted_real/weights/best.pt"
}

def evaluate_models():
    print("=" * 80)
    print("EVALUATING YOLO MODELS ON FROZEN 10-MEAL INDEPENDENT REAL TEST SUITE")
    print(f"Suite Location: {SUITE_DIR}")
    print("=" * 80)

    results = {}

    for model_name, model_path in MODELS.items():
        if not model_path.exists():
            print(f"Skipping {model_name}: file not found at {model_path}")
            continue

        print(f"\nEvaluating: {model_name} ({model_path.name})...")
        model = YOLO(str(model_path))

        model_results = {
            "total_images": len(GROUND_TRUTH),
            "multi_food_images": 0,
            "zero_detection_images": 0,
            "suspicious_full_frame_boxes": 0,
            "total_detections": 0,
            "ground_truth_matches": 0,
            "per_image": {}
        }

        for img_name, expected_foods in GROUND_TRUTH.items():
            img_path = SUITE_DIR / img_name
            preds = model.predict(source=str(img_path), conf=0.25, verbose=False)[0]

            boxes_info = []
            detected_classes = []

            img_h, img_w = preds.orig_shape

            for box in preds.boxes:
                cls_id = int(box.cls[0])
                cls_name = model.names[cls_id]
                conf = float(box.conf[0])
                xyxy = box.xyxy[0].tolist()

                bw = xyxy[2] - xyxy[0]
                bh = xyxy[3] - xyxy[1]
                area_ratio = (bw * bh) / (img_w * img_h)

                is_suspicious = area_ratio > 0.85 and conf < 0.70

                boxes_info.append({
                    "class": cls_name,
                    "conf": round(conf, 3),
                    "area_ratio": round(area_ratio, 3),
                    "suspicious": is_suspicious
                })
                detected_classes.append(cls_name)

                if is_suspicious:
                    model_results["suspicious_full_frame_boxes"] += 1

            unique_detected = list(set(detected_classes))
            model_results["total_detections"] += len(boxes_info)

            if len(unique_detected) > 1:
                model_results["multi_food_images"] += 1
            elif len(unique_detected) == 0:
                model_results["zero_detection_images"] += 1

            matches = [f for f in unique_detected if f in expected_foods]
            model_results["ground_truth_matches"] += len(matches)

            model_results["per_image"][img_name] = {
                "expected": expected_foods,
                "detected": boxes_info,
                "matched": matches,
                "missed": [f for f in expected_foods if f not in unique_detected]
            }

        results[model_name] = model_results

    # Print summary table
    print("\n" + "=" * 80)
    print("INDEPENDENT REAL TEST SUITE EVALUATION SUMMARY (10 Images)")
    print("=" * 80)
    print(f"{'Model':<24} | {'Matches':<8} | {'Multi-Food':<10} | {'Zero-Det':<8} | {'Full-Frame (>85%)':<18}")
    print("-" * 80)
    for name, res in results.items():
        print(f"{name:<24} | {res['ground_truth_matches']:<8} | {res['multi_food_images']:<10} | {res['zero_detection_images']:<8} | {res['suspicious_full_frame_boxes']:<18}")

    out_file = BASE_DIR / "independent_evaluation_report.json"
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
    print(f"\nDetailed evaluation written to: {out_file}")

if __name__ == "__main__":
    evaluate_models()
