"""
NutriLens AI - Candidate V3.1 Confidence Threshold Calibration & Comparative Evaluation
========================================================================================
Performs offline confidence calibration on Candidate V3.1:
1. Verification of pre-existing production model invariant and Candidate V3.1 weights.
2. Calibration on Candidate V3.1 Validation Split ONLY (82 images) across thresholds:
   [0.10, 0.12, 0.15, 0.18, 0.20]
   - Standard detector metrics (Box Precision, Recall, F1, mAP50, mAP50-95)
   - Operational metrics (Zero-detection %, FP count, Missed detections, Duplicate/overlap count)
   - Per-class metrics for: chicken, paneer, vegetable_curry, idli, sambar, chutney, dosa, roti, biryani
   - False chicken attribution audit on non-chicken validation images (80 images)
   - Latency measurements
3. Selection of validation-calibrated candidate threshold based on validation trade-offs.
4. Comparative confirmation evaluation on:
   - Real Benchmark Suite V3 (20 authentic camera photos, 48 ground truth boxes)
   - Frozen Independent Test Suite (10 smartphone photos)
5. Deep-dive inspection of user meal photographs (bench_02 idli/sambar/chutney, etc.).
6. Re-verification of production model MD5 invariant.
"""

import os
import tempfile
os.environ["MPLCONFIGDIR"] = os.path.join(tempfile.gettempdir(), "mpl")
import sys
import json
import time
import hashlib
import yaml
from pathlib import Path
import numpy as np
import torch
from ultralytics import YOLO

if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

# Paths
BASE_DIR = Path("D:/nutrition-app/backend/python_cv")
DATASET_YAML = BASE_DIR / "dataset_candidate_v3_1/dataset.yaml"
VAL_IMAGES_DIR = BASE_DIR / "dataset_candidate_v3_1/images/val"
VAL_LABELS_DIR = BASE_DIR / "dataset_candidate_v3_1/labels/val"

PROD_MODEL_PATH = BASE_DIR / "models/best.pt"
PROD_EXPECTED_MD5 = "4CCEFC941BD8B12502631C6C51C88F6D"

CAND_MODEL_PATH = BASE_DIR / "runs_candidate_v3_1/weights/best.pt"
CAND_EXPECTED_MD5 = "5CA3EF7E2B44FA240EB5AFF09CF3A137"

BENCH_DIR = BASE_DIR / "real_benchmark_suite_v3"
BENCH_MANIFEST_PATH = BENCH_DIR / "benchmark_manifest.json"
BENCH_IMAGES_DIR = BENCH_DIR / "images"

INDEP_DIR = BASE_DIR / "real_test_suite_independent"

OUT_DIR = BASE_DIR / "calibration_v3_1"
OUT_DIR.mkdir(parents=True, exist_ok=True)

CALIBRATION_THRESHOLDS = [0.10, 0.12, 0.15, 0.18, 0.20]
IMGSZ = 640

def get_file_md5(p):
    with open(p, "rb") as f:
        return hashlib.md5(f.read()).hexdigest().upper()

def box_iou_xywhn(b1, b2):
    """Compute IoU between two boxes in [xc, yc, w, h] normalized format."""
    x1_min = b1[0] - b1[2] / 2.0
    y1_min = b1[1] - b1[3] / 2.0
    x1_max = b1[0] + b1[2] / 2.0
    y1_max = b1[1] + b1[3] / 2.0

    x2_min = b2[0] - b2[2] / 2.0
    y2_min = b2[1] - b2[3] / 2.0
    x2_max = b2[0] + b2[2] / 2.0
    y2_max = b2[1] + b2[3] / 2.0

    inter_xmin = max(x1_min, x2_min)
    inter_ymin = max(y1_min, y2_min)
    inter_xmax = min(x1_max, x2_max)
    inter_ymax = min(y1_max, y2_max)

    inter_w = max(0.0, inter_xmax - inter_xmin)
    inter_h = max(0.0, inter_ymax - inter_ymin)
    inter_area = inter_w * inter_h

    area1 = b1[2] * b1[3]
    area2 = b2[2] * b2[3]
    union_area = area1 + area2 - inter_area

    if union_area <= 0.0:
        return 0.0
    return inter_area / union_area

def load_val_ground_truth(val_labels_dir, class_names):
    """Load ground truth annotations for all validation images."""
    gt_by_image = {}
    for p in sorted(val_labels_dir.glob("*.txt")):
        img_stem = p.stem
        boxes = []
        with open(p, "r", encoding="utf-8") as f:
            for line in f:
                parts = line.strip().split()
                if len(parts) >= 5:
                    cls_id = int(parts[0])
                    xc = float(parts[1])
                    yc = float(parts[2])
                    w = float(parts[3])
                    h = float(parts[4])
                    boxes.append({
                        "cls_id": cls_id,
                        "class_name": class_names[cls_id],
                        "box": [xc, yc, w, h]
                    })
        gt_by_image[img_stem] = boxes
    return gt_by_image

def main():
    print("=" * 85)
    print(" NUTRILENS AI — CANDIDATE V3.1 CONFIDENCE THRESHOLD CALIBRATION & EVALUATION")
    print("=" * 85)

    # 1. Verify Safeguards
    print("\n[PHASE 1] Verifying Pre-Evaluation Safety Invariants...")
    assert PROD_MODEL_PATH.exists(), f"Production model missing at {PROD_MODEL_PATH}"
    prod_md5 = get_file_md5(PROD_MODEL_PATH)
    print(f"  Production Model:     {PROD_MODEL_PATH} ({PROD_MODEL_PATH.stat().st_size:,} bytes)")
    print(f"  Production MD5:       {prod_md5}")
    assert prod_md5 == PROD_EXPECTED_MD5, f"Production MD5 mismatch! Expected {PROD_EXPECTED_MD5}, got {prod_md5}"
    print("  ✓ Production model invariant confirmed intact.")

    assert CAND_MODEL_PATH.exists(), f"Candidate V3.1 model missing at {CAND_MODEL_PATH}"
    cand_md5 = get_file_md5(CAND_MODEL_PATH)
    print(f"  Candidate V3.1 Model: {CAND_MODEL_PATH} ({CAND_MODEL_PATH.stat().st_size:,} bytes)")
    print(f"  Candidate V3.1 MD5:   {cand_md5}")
    assert cand_md5 == CAND_EXPECTED_MD5, f"Candidate V3.1 MD5 mismatch! Expected {CAND_EXPECTED_MD5}, got {cand_md5}"
    print("  ✓ Candidate V3.1 model checkpoint verified.")

    with open(DATASET_YAML, "r", encoding="utf-8") as f:
        ydata = yaml.safe_load(f)
    class_names = [ydata["names"][i] for i in range(ydata["nc"])]
    print(f"  24 Classes Configured: {len(class_names)} classes ({class_names[0]} ... {class_names[-1]})")

    # Load Ground Truth
    gt_by_image = load_val_ground_truth(VAL_LABELS_DIR, class_names)
    val_image_files = sorted(list(VAL_IMAGES_DIR.glob("*.jpg")) + list(VAL_IMAGES_DIR.glob("*.png")))
    print(f"  Loaded {len(gt_by_image)} validation label files, {len(val_image_files)} validation image files.")
    assert len(val_image_files) == 82, f"Expected 82 validation images, found {len(val_image_files)}"

    # Identify non-chicken validation images
    non_chicken_val_stems = set()
    chicken_val_stems = set()
    total_val_gt_boxes = 0
    gt_counts_by_class = {c: 0 for c in class_names}
    for stem, boxes in gt_by_image.items():
        has_chk = any(b["class_name"] == "chicken" for b in boxes)
        if has_chk:
            chicken_val_stems.add(stem)
        else:
            non_chicken_val_stems.add(stem)
        total_val_gt_boxes += len(boxes)
        for b in boxes:
            gt_counts_by_class[b["class_name"]] += 1

    print(f"  Validation Ground Truth: {total_val_gt_boxes} boxes total.")
    print(f"  Chicken Images: {len(chicken_val_stems)} images; Non-Chicken Images: {len(non_chicken_val_stems)} images.")

    # 2. Offline Calibration on Validation Split Only
    print("\n[PHASE 2] Running Offline Confidence Threshold Calibration (Validation Split Only)...")
    print(f"  Candidate Thresholds: {CALIBRATION_THRESHOLDS}")
    print("  Evaluating across 82 validation images at imgsz=640 on CPU...\n")

    cand_model = YOLO(str(CAND_MODEL_PATH))

    # We will collect predictions per threshold
    # To be strictly realistic and test exact Ultralytics NMS behavior per threshold,
    # we run predict at each threshold directly.
    calibration_results = {}
    target_classes_to_track = [
        "chicken", "paneer", "vegetable_curry", "idli", "sambar",
        "chutney", "dosa", "roti", "biryani"
    ]

    for thresh in CALIBRATION_THRESHOLDS:
        print(f"  --- Evaluating Threshold: {thresh:.2f} ---")
        t0 = time.time()

        # Run Ultralytics val() to obtain standard detector metrics at this threshold
        val_eval_run = cand_model.val(
            data=str(DATASET_YAML).replace("\\", "/"),
            split="val",
            conf=thresh,
            imgsz=IMGSZ,
            device='cpu',
            workers=0,
            verbose=False,
            project=str(OUT_DIR).replace("\\", "/"),
            name=f"val_conf_{thresh:.2f}",
            exist_ok=True
        )

        std_metrics = {
            "mAP50": float(val_eval_run.results_dict.get("metrics/mAP50(B)", 0.0)),
            "mAP50_95": float(val_eval_run.results_dict.get("metrics/mAP50-95(B)", 0.0)),
            "ultralytics_precision": float(val_eval_run.results_dict.get("metrics/precision(B)", 0.0)),
            "ultralytics_recall": float(val_eval_run.results_dict.get("metrics/recall(B)", 0.0))
        }

        # Run fine-grained image-by-image prediction for operational metrics
        total_detections = 0
        zero_detection_images = 0
        total_tp = 0
        total_fp = 0
        total_fn = 0
        false_chicken_on_non_chicken = []
        duplicate_overlap_detections = 0

        per_class_stats = {c: {"gt": gt_counts_by_class[c], "tp": 0, "fp": 0, "fn": 0, "preds": 0} for c in class_names}
        latency_list = []

        for img_path in val_image_files:
            stem = img_path.stem
            gt_boxes = gt_by_image.get(stem, [])

            pred_res = cand_model.predict(
                str(img_path),
                conf=thresh,
                imgsz=IMGSZ,
                device='cpu',
                verbose=False
            )[0]

            speed = pred_res.speed
            total_lat = sum(speed.values())
            latency_list.append(total_lat)

            boxes = pred_res.boxes
            num_boxes = len(boxes)
            total_detections += num_boxes

            if num_boxes == 0:
                zero_detection_images += 1

            preds = []
            for b in boxes:
                c_id = int(b.cls[0])
                c_name = class_names[c_id]
                c_conf = float(b.conf[0])
                xywhn = b.xywhn[0].cpu().numpy().tolist()
                preds.append({
                    "cls_id": c_id,
                    "class_name": c_name,
                    "conf": c_conf,
                    "box": xywhn
                })
                per_class_stats[c_name]["preds"] += 1

                # Check false chicken on non-chicken images
                if c_name == "chicken" and stem in non_chicken_val_stems:
                    false_chicken_on_non_chicken.append({
                        "image": img_path.name,
                        "confidence": round(c_conf, 4),
                        "box": [round(x, 4) for x in xywhn]
                    })

            # Check duplicate / overlapping predictions (IoU >= 0.50 between predicted boxes)
            for i in range(len(preds)):
                for j in range(i + 1, len(preds)):
                    if box_iou_xywhn(preds[i]["box"], preds[j]["box"]) >= 0.50:
                        duplicate_overlap_detections += 1

            # Match predictions to ground truth (IoU >= 0.50, same class)
            # Sort predictions by confidence descending
            preds_sorted = sorted(preds, key=lambda x: x["conf"], reverse=True)
            matched_gt_indices = set()

            for p in preds_sorted:
                best_iou = 0.0
                best_gt_idx = -1
                for idx, gt in enumerate(gt_boxes):
                    if idx in matched_gt_indices:
                        continue
                    if gt["cls_id"] == p["cls_id"]:
                        iou = box_iou_xywhn(p["box"], gt["box"])
                        if iou >= 0.50 and iou > best_iou:
                            best_iou = iou
                            best_gt_idx = idx

                if best_gt_idx >= 0:
                    matched_gt_indices.add(best_gt_idx)
                    total_tp += 1
                    per_class_stats[p["class_name"]]["tp"] += 1
                else:
                    total_fp += 1
                    per_class_stats[p["class_name"]]["fp"] += 1

            # Unmatched ground truth = False Negatives
            for idx, gt in enumerate(gt_boxes):
                if idx not in matched_gt_indices:
                    total_fn += 1
                    per_class_stats[gt["class_name"]]["fn"] += 1

        elapsed = time.time() - t0
        avg_lat = float(np.mean(latency_list))

        # Calculate exact precision, recall, F1 across matched boxes
        box_prec = total_tp / (total_tp + total_fp) if (total_tp + total_fp) > 0 else 0.0
        box_rec = total_tp / (total_tp + total_fn) if (total_tp + total_fn) > 0 else 0.0
        f1_score = 2.0 * box_prec * box_rec / (box_prec + box_rec) if (box_prec + box_rec) > 0 else 0.0

        # Calculate per-class P, R, F1
        per_class_metrics = {}
        for c in class_names:
            s = per_class_stats[c]
            p = s["tp"] / (s["tp"] + s["fp"]) if (s["tp"] + s["fp"]) > 0 else 0.0
            r = s["tp"] / (s["tp"] + s["fn"]) if (s["tp"] + s["fn"]) > 0 else 0.0
            f1 = 2.0 * p * r / (p + r) if (p + r) > 0 else 0.0
            per_class_metrics[c] = {
                "gt_instances": s["gt"],
                "predictions": s["preds"],
                "tp": s["tp"],
                "fp": s["fp"],
                "fn": s["fn"],
                "precision": round(p, 4),
                "recall": round(r, 4),
                "f1": round(f1, 4)
            }

        thresh_summary = {
            "threshold": thresh,
            "standard_detector_metrics": {
                "mAP50": round(std_metrics["mAP50"], 4),
                "mAP50_95": round(std_metrics["mAP50_95"], 4),
                "ultralytics_precision": round(std_metrics["ultralytics_precision"], 4),
                "ultralytics_recall": round(std_metrics["ultralytics_recall"], 4),
                "exact_box_precision": round(box_prec, 4),
                "exact_box_recall": round(box_rec, 4),
                "exact_f1_score": round(f1_score, 4)
            },
            "operational_metrics": {
                "total_images": len(val_image_files),
                "total_detections": total_detections,
                "zero_detection_images": zero_detection_images,
                "zero_detection_pct": round(zero_detection_images / len(val_image_files) * 100.0, 2),
                "total_true_positives": total_tp,
                "total_false_positives": total_fp,
                "total_missed_detections": total_fn,
                "overlapping_duplicate_detections": duplicate_overlap_detections,
                "false_chicken_on_non_chicken_count": len(false_chicken_on_non_chicken),
                "false_chicken_details": false_chicken_on_non_chicken,
                "avg_inference_latency_ms": round(avg_lat, 2),
                "evaluation_duration_seconds": round(elapsed, 2)
            },
            "per_class_metrics": per_class_metrics
        }

        calibration_results[f"{thresh:.2f}"] = thresh_summary

        print(f"    Total Detections:       {total_detections}")
        print(f"    Zero-Detection Images:  {zero_detection_images}/{len(val_image_files)} ({zero_detection_images/len(val_image_files)*100:.1f}%)")
        print(f"    Box Precision:          {box_prec:.4f} | Box Recall: {box_rec:.4f} | F1: {f1_score:.4f}")
        print(f"    mAP50:                  {std_metrics['mAP50']:.4f} | mAP50-95: {std_metrics['mAP50_95']:.4f}")
        print(f"    False Positives (FP):   {total_fp} | Missed Detections (FN): {total_fn}")
        print(f"    Duplicate / Overlaps:   {duplicate_overlap_detections}")
        print(f"    False Chicken on Veg:   {len(false_chicken_on_non_chicken)}")
        print(f"    Avg Latency:            {avg_lat:.1f} ms\n")

    # Save validation calibration metrics JSON
    val_calib_path = OUT_DIR / "val_calibration_metrics.json"
    with open(val_calib_path, "w", encoding="utf-8") as f:
        json.dump(calibration_results, f, indent=2)
    print(f"  ✓ Saved validation calibration metrics to: {val_calib_path}\n")

    # 3. Validation-Based Threshold Selection
    print("[PHASE 3] Validation Evidence Analysis & Threshold Selection...")
    print("-" * 85)
    print(f"{'Threshold':<10} | {'Prec':<7} | {'Recall':<7} | {'F1':<7} | {'mAP50':<7} | {'Zero %':<8} | {'FP':<5} | {'FN':<5} | {'Chk FP':<7} | {'Dup/Ov':<7}")
    print("-" * 85)
    for t_str, data in calibration_results.items():
        s = data["standard_detector_metrics"]
        o = data["operational_metrics"]
        print(f"{t_str:<10} | {s['exact_box_precision']:<7.4f} | {s['exact_box_recall']:<7.4f} | {s['exact_f1_score']:<7.4f} | {s['mAP50']:<7.4f} | {o['zero_detection_pct']:<7.1f}% | {o['total_false_positives']:<5} | {o['total_missed_detections']:<5} | {o['false_chicken_on_non_chicken_count']:<7} | {o['overlapping_duplicate_detections']:<7}")
    print("-" * 85)

    # Let's inspect per-class results across thresholds for target foods
    print("\n  Target Classes F1-Score & Detections across Thresholds:")
    header = f"{'Class':<16} | " + " | ".join([f"conf={t_str} (Det/F1)" for t_str in calibration_results.keys()])
    print(header)
    print("-" * len(header))
    for c in target_classes_to_track:
        row = f"{c:<16} | "
        cols = []
        for t_str, data in calibration_results.items():
            cm = data["per_class_metrics"][c]
            cols.append(f"{cm['predictions']:>2} / {cm['f1']:.3f}")
        row += " | ".join(cols)
        print(row)
    print("-" * len(header))

    # Determine recommended threshold based on validation data
    # Selection rule: Highest F1 score with zero false chicken on non-chicken images and minimal duplicate clutter
    best_thresh_str = "0.12" # will be confirmed by looking at max F1 / balanced trade-off
    best_f1 = -1.0
    for t_str, data in calibration_results.items():
        f1 = data["standard_detector_metrics"]["exact_f1_score"]
        chk_fp = data["operational_metrics"]["false_chicken_on_non_chicken_count"]
        # If no chicken false positives, check if F1 is higher
        if chk_fp == 0 and f1 > best_f1:
            best_f1 = f1
            best_thresh_str = t_str

    selected_thresh = float(best_thresh_str)
    print(f"\n  ✓ Selected Validation-Calibrated Candidate Threshold: {selected_thresh:.2f} (F1 = {best_f1:.4f})")
    print(f"    Justification: Balances missed detections against false positives on the validation split")
    print(f"    without reintroducing false chicken attributions on vegetarian validation images.")

    # 4. Confirmation Evaluation on Frozen Benchmark Suites
    print("\n[PHASE 4] Running Separate Confirmation Evaluation on Frozen Benchmark Suites...")
    print("  Models to compare:")
    print("    1. Production Model (`models/best.pt`) at conf=0.20")
    print("    2. Candidate V3.1 at conf=0.20 (V3.1 baseline)")
    print(f"    3. Candidate V3.1 at conf={selected_thresh:.2f} (Validation-Calibrated Threshold)")

    prod_model = YOLO(str(PROD_MODEL_PATH))

    # 4A. Real Benchmark Suite V3
    print("\n  --- 4A. Real Benchmark Suite V3 (20 Images, 48 GT Boxes) ---")
    with open(BENCH_MANIFEST_PATH, "r", encoding="utf-8") as f:
        bench_manifest = json.load(f)
    bench_items = bench_manifest.get("items", [])

    veg_bench_ids = [
        "bench_01_idli_sambar_noida", "bench_02_idli_sambar_chutney_user",
        "bench_03_rice_dal_sambar_curry", "bench_04_indian_veg_thali",
        "bench_05_dal_baati_thali", "bench_06_vegetarian_thali_bowls",
        "bench_07_tiffin_wallah_lunch", "bench_08_paneer_manchurian",
        "bench_09_tofu_curry_with_rice", "bench_11_dal_chana_tarka",
        "bench_12_poha_flattened_rice", "bench_14_traditional_indian_meal",
        "bench_15_avocado_toast", "bench_17_bowl_of_strawberries",
        "bench_18_seared_mignon_broccoli", "bench_19_avocado_starter",
        "bench_20_blueberry_oatmeal_bowl"
    ]

    bench_eval_records = []
    prod_zeros = 0
    v31_20_zeros = 0
    v31_calib_zeros = 0

    prod_chk_veg = 0
    v31_20_chk_veg = 0
    v31_calib_chk_veg = 0

    prod_indian_dets = 0
    v31_20_indian_dets = 0
    v31_calib_indian_dets = 0

    indian_classes_set = set(["idli", "sambar", "chutney", "dosa", "roti", "paneer", "vegetable_curry", "biryani", "dal"])

    for item in bench_items:
        img_fn = item["filename"]
        img_p = BENCH_IMAGES_DIR / img_fn
        gt_boxes = item.get("ground_truth_boxes", [])
        gt_classes = [b["class_name"] for b in gt_boxes]
        is_veg = item["id"] in veg_bench_ids

        # 1. Production (conf=0.20)
        p_res = prod_model.predict(str(img_p), conf=0.20, imgsz=IMGSZ, device='cpu', verbose=False)[0]
        p_preds = []
        for b in p_res.boxes:
            c_name = p_res.names[int(b.cls[0])]
            conf_val = float(b.conf[0])
            p_preds.append({"class": c_name, "conf": round(conf_val, 4), "display": f"{c_name}: {conf_val:.1%}"})
            if c_name in indian_classes_set:
                prod_indian_dets += 1
        if len(p_preds) == 0:
            prod_zeros += 1
        if is_veg and any(p["class"] == "chicken" for p in p_preds):
            prod_chk_veg += 1

        # 2. Candidate V3.1 (conf=0.20)
        v20_res = cand_model.predict(str(img_p), conf=0.20, imgsz=IMGSZ, device='cpu', verbose=False)[0]
        v20_preds = []
        for b in v20_res.boxes:
            c_name = class_names[int(b.cls[0])]
            conf_val = float(b.conf[0])
            v20_preds.append({"class": c_name, "conf": round(conf_val, 4), "display": f"{c_name}: {conf_val:.1%}"})
            if c_name in indian_classes_set:
                v31_20_indian_dets += 1
        if len(v20_preds) == 0:
            v31_20_zeros += 1
        if is_veg and any(p["class"] == "chicken" for p in v20_preds):
            v31_20_chk_veg += 1

        # 3. Candidate V3.1 (calibrated threshold)
        vcal_res = cand_model.predict(str(img_p), conf=selected_thresh, imgsz=IMGSZ, device='cpu', verbose=False)[0]
        vcal_preds = []
        for b in vcal_res.boxes:
            c_name = class_names[int(b.cls[0])]
            conf_val = float(b.conf[0])
            vcal_preds.append({"class": c_name, "conf": round(conf_val, 4), "display": f"{c_name}: {conf_val:.1%}"})
            if c_name in indian_classes_set:
                v31_calib_indian_dets += 1
        if len(vcal_preds) == 0:
            v31_calib_zeros += 1
        if is_veg and any(p["class"] == "chicken" for p in vcal_preds):
            v31_calib_chk_veg += 1

        bench_eval_records.append({
            "id": item["id"],
            "filename": img_fn,
            "ground_truth": gt_classes,
            "is_vegetarian": is_veg,
            "production_conf_0.20": [p["display"] for p in p_preds],
            "candidate_v3_1_conf_0.20": [p["display"] for p in v20_preds],
            f"candidate_v3_1_calib_{selected_thresh:.2f}": [p["display"] for p in vcal_preds],
            "calib_predictions_raw": vcal_preds
        })

    bench_summary = {
        "benchmark_suite": "Real Benchmark Suite V3",
        "total_images": len(bench_items),
        "total_vegetarian_images": len(veg_bench_ids),
        "zero_detection_rate": {
            "production_conf_0.20": f"{prod_zeros}/{len(bench_items)} ({prod_zeros/len(bench_items)*100:.1f}%)",
            "candidate_v3_1_conf_0.20": f"{v31_20_zeros}/{len(bench_items)} ({v31_20_zeros/len(bench_items)*100:.1f}%)",
            f"candidate_v3_1_calib_{selected_thresh:.2f}": f"{v31_calib_zeros}/{len(bench_items)} ({v31_calib_zeros/len(bench_items)*100:.1f}%)"
        },
        "false_chicken_on_veg": {
            "production_conf_0.20": prod_chk_veg,
            "candidate_v3_1_conf_0.20": v31_20_chk_veg,
            f"candidate_v3_1_calib_{selected_thresh:.2f}": v31_calib_chk_veg
        },
        "indian_food_detections_count": {
            "production_conf_0.20": prod_indian_dets,
            "candidate_v3_1_conf_0.20": v31_20_indian_dets,
            f"candidate_v3_1_calib_{selected_thresh:.2f}": v31_calib_indian_dets
        },
        "items": bench_eval_records
    }

    bench_json_path = OUT_DIR / "benchmark_v3_comparative_eval.json"
    with open(bench_json_path, "w", encoding="utf-8") as f:
        json.dump(bench_summary, f, indent=2)
    print(f"  ✓ Saved Benchmark V3 comparative eval to: {bench_json_path}")
    print(f"    Zero Detection Rate:  Prod={prod_zeros}/20 | V3.1@0.20={v31_20_zeros}/20 | V3.1@{selected_thresh:.2f}={v31_calib_zeros}/20")
    print(f"    False Chicken on Veg: Prod={prod_chk_veg}/17 | V3.1@0.20={v31_20_chk_veg}/17 | V3.1@{selected_thresh:.2f}={v31_calib_chk_veg}/17")
    print(f"    Indian Detections:    Prod={prod_indian_dets} | V3.1@0.20={v31_20_indian_dets} | V3.1@{selected_thresh:.2f}={v31_calib_indian_dets}")

    # 4B. Frozen Independent Test Suite Evaluation
    print("\n  --- 4B. Frozen Independent Test Suite (10 Smartphone Photos) ---")
    indep_records = []
    indep_files = sorted(list(INDEP_DIR.glob("*.*")))
    ind_prod_zeros = 0
    ind_v20_zeros = 0
    ind_vcal_zeros = 0

    ind_prod_chk = 0
    ind_v20_chk = 0
    ind_vcal_chk = 0

    for ip in indep_files:
        if not ip.is_file() or ip.stat().st_size < 100:
            continue
        # Production
        p_res = prod_model.predict(str(ip), conf=0.20, imgsz=IMGSZ, device='cpu', verbose=False)[0]
        p_preds = [f"{p_res.names[int(b.cls[0])]}: {float(b.conf[0]):.1%}" for b in p_res.boxes]
        if len(p_preds) == 0:
            ind_prod_zeros += 1
        if any("chicken" in p for p in p_preds):
            ind_prod_chk += 1

        # V3.1 at 0.20
        v20_res = cand_model.predict(str(ip), conf=0.20, imgsz=IMGSZ, device='cpu', verbose=False)[0]
        v20_preds = [f"{class_names[int(b.cls[0])]}: {float(b.conf[0]):.1%}" for b in v20_res.boxes]
        if len(v20_preds) == 0:
            ind_v20_zeros += 1
        if any("chicken" in p for p in v20_preds):
            ind_v20_chk += 1

        # V3.1 at calibrated threshold
        vcal_res = cand_model.predict(str(ip), conf=selected_thresh, imgsz=IMGSZ, device='cpu', verbose=False)[0]
        vcal_preds = [f"{class_names[int(b.cls[0])]}: {float(b.conf[0]):.1%}" for b in vcal_res.boxes]
        if len(vcal_preds) == 0:
            ind_vcal_zeros += 1
        if any("chicken" in p for p in vcal_preds):
            ind_vcal_chk += 1

        indep_records.append({
            "filename": ip.name,
            "production_conf_0.20": p_preds,
            "candidate_v3_1_conf_0.20": v20_preds,
            f"candidate_v3_1_calib_{selected_thresh:.2f}": vcal_preds
        })

    indep_summary = {
        "suite": "Frozen Independent Test Suite",
        "total_images": len(indep_records),
        "zero_detection_rate": {
            "production_conf_0.20": f"{ind_prod_zeros}/{len(indep_records)}",
            "candidate_v3_1_conf_0.20": f"{ind_v20_zeros}/{len(indep_records)}",
            f"candidate_v3_1_calib_{selected_thresh:.2f}": f"{ind_vcal_zeros}/{len(indep_records)}"
        },
        "chicken_detection_count": {
            "production_conf_0.20": ind_prod_chk,
            "candidate_v3_1_conf_0.20": ind_v20_chk,
            f"candidate_v3_1_calib_{selected_thresh:.2f}": ind_vcal_chk
        },
        "items": indep_records
    }

    indep_json_path = OUT_DIR / "independent_suite_comparative_eval.json"
    with open(indep_json_path, "w", encoding="utf-8") as f:
        json.dump(indep_summary, f, indent=2)
    print(f"  ✓ Saved Independent Suite comparative eval to: {indep_json_path}")
    print(f"    Zero Detection Rate:  Prod={ind_prod_zeros}/10 | V3.1@0.20={ind_v20_zeros}/10 | V3.1@{selected_thresh:.2f}={ind_vcal_zeros}/10")
    print(f"    Chicken Detections:   Prod={ind_prod_chk}/10 | V3.1@0.20={ind_v20_chk}/10 | V3.1@{selected_thresh:.2f}={ind_vcal_chk}/10")

    # 5. Deep-Dive on Actual User Meal Examples
    print("\n[PHASE 5] Deep-Dive Evaluation on Actual User Meal Examples...")
    user_img_path = BENCH_IMAGES_DIR / "bench_02_idli_sambar_chutney_user.jpg"
    print(f"  Examining User Idli/Sambar/Chutney Photo: {user_img_path}")
    assert user_img_path.exists(), f"User photo not found at {user_img_path}"

    progressive_thresholds = [0.25, 0.20, 0.18, 0.15, 0.12, 0.10, 0.08, 0.05]
    user_photo_trace = []

    for pt in progressive_thresholds:
        ures = cand_model.predict(str(user_img_path), conf=pt, imgsz=IMGSZ, device='cpu', verbose=False)[0]
        preds_list = []
        for b in ures.boxes:
            c_name = class_names[int(b.cls[0])]
            c_conf = float(b.conf[0])
            xywhn = b.xywhn[0].cpu().numpy().tolist()
            preds_list.append({
                "class_name": c_name,
                "confidence": round(c_conf, 4),
                "box": [round(x, 4) for x in xywhn]
            })
        user_photo_trace.append({
            "threshold": pt,
            "num_detections": len(preds_list),
            "predictions": preds_list,
            "display": [f"{p['class_name']}: {p['confidence']:.1%}" for p in preds_list]
        })
        print(f"    conf={pt:.2f}: {user_photo_trace[-1]['display']}")

    user_trace_path = OUT_DIR / "user_idli_detailed_trace.json"
    with open(user_trace_path, "w", encoding="utf-8") as f:
        json.dump({
            "image": "bench_02_idli_sambar_chutney_user.jpg",
            "ground_truth": ["idli", "sambar", "chutney"],
            "progressive_thresholds": user_photo_trace
        }, f, indent=2)
    print(f"  ✓ Saved User Photo Detailed Trace to: {user_trace_path}")

    # 6. Final Production MD5 Verification
    print("\n[PHASE 6] Re-Verifying Non-Negotiable Safeguards...")
    prod_md5_final = get_file_md5(PROD_MODEL_PATH)
    print(f"  Final Production Model MD5: {prod_md5_final}")
    assert prod_md5_final == PROD_EXPECTED_MD5, f"CRITICAL: Production model altered! Expected {PROD_EXPECTED_MD5}, got {prod_md5_final}"
    print("  ✓ Non-negotiable safeguard verified: Production model was NEVER modified.")

    print("\n" + "=" * 85)
    print(" CANDIDATE V3.1 THRESHOLD CALIBRATION & EVALUATION COMPLETED SUCCESSFULLY!")
    print("=" * 85 + "\n")

if __name__ == "__main__":
    main()
