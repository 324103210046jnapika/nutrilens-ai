"""
NutriLens AI - Real Computer Vision Food Detector Inference Engine
Performs object detection using fine-tuned YOLO model on input meal images.
Returns structured JSON with food names, bounding boxes (0-1000 scale), confidence,
inference time, and bounding-box validation (rejecting suspicious full-image false positives).
"""

import os
import sys
import json
import time
import math
import argparse
from PIL import Image

# Food class mapping to generic culinary display name, standard portion, and category.
# No cooking method or preparation is assumed for generic ingredient classes.
FOOD_INFO_MAP = {
    "oatmeal": {
        "displayName": "Oatmeal",
        "estimatedPortion": "1 bowl cooked",
        "estimatedGrams": 220,
        "category": "Grains"
    },
    "berries": {
        "displayName": "Berries",
        "estimatedPortion": "1/2 cup fresh",
        "estimatedGrams": 75,
        "category": "Fruits"
    },
    "almond_butter": {
        "displayName": "Almond Butter",
        "estimatedPortion": "2 tbsp",
        "estimatedGrams": 32,
        "category": "Healthy Fats"
    },
    "chicken": {
        "displayName": "Chicken",
        "estimatedPortion": "1 fillet",
        "estimatedGrams": 150,
        "category": "Poultry"
    },
    "rice": {
        "displayName": "Rice",
        "estimatedPortion": "1 cup cooked",
        "estimatedGrams": 150,
        "category": "Grains"
    },
    "broccoli": {
        "displayName": "Broccoli",
        "estimatedPortion": "1 cup florets",
        "estimatedGrams": 100,
        "category": "Vegetables"
    },
    "dal": {
        "displayName": "Dal",
        "estimatedPortion": "1 cup cooked",
        "estimatedGrams": 180,
        "category": "Legumes"
    },
    "egg": {
        "displayName": "Egg",
        "estimatedPortion": "1 large egg",
        "estimatedGrams": 50,
        "category": "Eggs"
    },
    "salmon": {
        "displayName": "Salmon",
        "estimatedPortion": "1 fillet",
        "estimatedGrams": 150,
        "category": "Seafood"
    },
    "avocado": {
        "displayName": "Avocado",
        "estimatedPortion": "1/2 avocado",
        "estimatedGrams": 80,
        "category": "Healthy Fats"
    },
    "bread": {
        "displayName": "Bread",
        "estimatedPortion": "1 slice",
        "estimatedGrams": 40,
        "category": "Breads"
    },
    "quinoa": {
        "displayName": "Quinoa",
        "estimatedPortion": "3/4 cup cooked",
        "estimatedGrams": 130,
        "category": "Grains"
    },
    "asparagus": {
        "displayName": "Asparagus",
        "estimatedPortion": "6 spears",
        "estimatedGrams": 90,
        "category": "Vegetables"
    },
    "salad": {
        "displayName": "Salad",
        "estimatedPortion": "1 bowl",
        "estimatedGrams": 100,
        "category": "Salads"
    },
    "tofu": {
        "displayName": "Tofu",
        "estimatedPortion": "1 cup cubed",
        "estimatedGrams": 120,
        "category": "Soy Protein"
    },
    "sweet_potato": {
        "displayName": "Sweet Potato",
        "estimatedPortion": "1 medium",
        "estimatedGrams": 130,
        "category": "Tubers"
    },
    "idli": {
        "displayName": "Idli",
        "estimatedPortion": "2 pieces",
        "estimatedGrams": 120,
        "category": "Breakfast & Fermented"
    },
    "sambar": {
        "displayName": "Sambar",
        "estimatedPortion": "1 bowl",
        "estimatedGrams": 180,
        "category": "Lentils & Curries"
    },
    "chutney": {
        "displayName": "Coconut Chutney",
        "estimatedPortion": "2 tbsp",
        "estimatedGrams": 50,
        "category": "Condiments & Dips"
    },
    "dosa": {
        "displayName": "Dosa",
        "estimatedPortion": "1 medium dosa",
        "estimatedGrams": 120,
        "category": "Breakfast & Fermented"
    },
    "roti": {
        "displayName": "Roti / Chapati",
        "estimatedPortion": "2 pieces",
        "estimatedGrams": 100,
        "category": "Breads"
    },
    "paneer": {
        "displayName": "Paneer",
        "estimatedPortion": "1 cup cubes",
        "estimatedGrams": 120,
        "category": "Dairy"
    },
    "vegetable_curry": {
        "displayName": "Vegetable Curry",
        "estimatedPortion": "1 cup",
        "estimatedGrams": 150,
        "category": "Vegetables"
    },
    "biryani": {
        "displayName": "Biryani",
        "estimatedPortion": "1 plate",
        "estimatedGrams": 250,
        "category": "Grains & Rice"
    }
}

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MODEL_PATH = os.path.join(BASE_DIR, "models", "best.pt")

def validate_box(xmin_px, ymin_px, xmax_px, ymax_px, img_w, img_h, conf, raw_label):
    """
    Validates a bounding box, checks coordinate sanity, and filters out suspicious
    scene-level detections (e.g., a single box spanning >85% of image with conf < 0.70).
    
    Returns:
        (is_valid, is_suspicious, normalized_box, rejection_reason, area_ratio)
    """
    if any(math.isnan(v) or math.isinf(v) for v in (xmin_px, ymin_px, xmax_px, ymax_px)):
        return False, False, None, "Coordinates contain NaN or Inf values", 0.0

    # Ensure box coordinates are ordered
    if xmax_px <= xmin_px or ymax_px <= ymin_px:
        return False, False, None, "Degenerate box dimensions (width or height <= 0)", 0.0

    # Check if completely outside image boundaries
    if xmax_px <= 0 or ymax_px <= 0 or xmin_px >= img_w or ymin_px >= img_h:
        return False, False, None, "Bounding box completely outside image boundaries", 0.0

    # Clamp coordinates to image boundaries
    clamped_xmin = max(0.0, min(float(img_w), float(xmin_px)))
    clamped_ymin = max(0.0, min(float(img_h), float(ymin_px)))
    clamped_xmax = max(clamped_xmin, min(float(img_w), float(xmax_px)))
    clamped_ymax = max(clamped_ymin, min(float(img_h), float(ymax_px)))

    box_w = clamped_xmax - clamped_xmin
    box_h = clamped_ymax - clamped_ymin

    # Check minimum pixel dimensions (must be at least 15px by 15px)
    if box_w < 15.0 or box_h < 15.0:
        return False, False, None, "Bounding box smaller than minimum valid threshold (<15px)", 0.0

    img_area = float(img_w * img_h)
    box_area = float(box_w * box_h)
    area_ratio = box_area / img_area if img_area > 0 else 0.0

    # Stage 2 Validation Rule: Flag detection covering more than 85% of image when confidence is below 0.70
    if area_ratio > 0.85 and conf < 0.70:
        reason = (
            f"Detection '{raw_label}' covers {area_ratio*100:.1f}% of image (>85%) with "
            f"confidence {conf:.2f} (<0.70); rejected as suspicious scene-level detection."
        )
        return False, True, None, reason, round(area_ratio, 4)

    # Convert to normalized 0..1000 integer range [ymin, xmin, ymax, xmax]
    ymin_norm = max(0, min(950, int(round((clamped_ymin / img_h) * 1000))))
    xmin_norm = max(0, min(950, int(round((clamped_xmin / img_w) * 1000))))
    ymax_norm = max(ymin_norm + 15, min(1000, int(round((clamped_ymax / img_h) * 1000))))
    xmax_norm = max(xmin_norm + 15, min(1000, int(round((clamped_xmax / img_w) * 1000))))

    normalized_box = {
        "ymin": ymin_norm,
        "xmin": xmin_norm,
        "ymax": ymax_norm,
        "xmax": xmax_norm
    }

    return True, False, normalized_box, None, round(area_ratio, 4)

def run_detection(image_path, model_path=None, conf_threshold=0.25):
    if not os.path.exists(image_path):
        return {
            "status": "error",
            "message": f"Image file not found: {image_path}",
            "detectedFoods": []
        }

    target_model = model_path or DEFAULT_MODEL_PATH
    if not os.path.exists(target_model):
        alt_model = os.path.join(BASE_DIR, "models", "last.pt")
        if os.path.exists(alt_model):
            target_model = alt_model
        else:
            target_model = "yolov8n.pt"

    from ultralytics import YOLO

    try:
        model = YOLO(target_model)
    except Exception as e:
        return {
            "status": "error",
            "message": f"Failed to load model from {target_model}: {str(e)}",
            "detectedFoods": []
        }

    # Open image to get dimensions
    with Image.open(image_path) as img:
        img_w, img_h = img.size

    # Run inference with precise timer
    t0 = time.perf_counter()
    results = model.predict(
        source=image_path,
        conf=conf_threshold,
        imgsz=640,
        verbose=False
    )
    inference_time_ms = (time.perf_counter() - t0) * 1000.0

    detected_foods = []
    rejected_detections = []
    names_dict = model.names if hasattr(model, "names") else {}

    if results and len(results) > 0:
        result = results[0]
        boxes = result.boxes

        if boxes is not None and len(boxes) > 0:
            for box in boxes:
                cls_id = int(box.cls[0].item())
                raw_label = names_dict.get(cls_id, str(cls_id))
                conf = float(box.conf[0].item())

                # xyxy format in pixels: [xmin, ymin, xmax, ymax]
                xyxy = box.xyxy[0].tolist()
                xmin_px, ymin_px, xmax_px, ymax_px = xyxy

                is_valid, is_suspicious, norm_box, reason, area_ratio = validate_box(
                    xmin_px, ymin_px, xmax_px, ymax_px, img_w, img_h, conf, raw_label
                )

                if not is_valid:
                    rejected_detections.append({
                        "modelLabel": raw_label,
                        "confidence": round(conf, 4),
                        "areaRatio": area_ratio,
                        "isSuspicious": is_suspicious,
                        "reason": reason
                    })
                    continue

                info = FOOD_INFO_MAP.get(raw_label, {
                    "displayName": raw_label.replace("_", " ").title(),
                    "estimatedPortion": "1 serving",
                    "estimatedGrams": 100,
                    "category": "General Food"
                })

                # Categorize confidence level
                conf_level = "high" if conf >= 0.70 else ("moderate" if conf >= 0.45 else "low")

                detected_foods.append({
                    "modelLabel": raw_label,
                    "name": info["displayName"],
                    "estimatedPortion": info["estimatedPortion"],
                    "estimatedGrams": info["estimatedGrams"],
                    "category": info["category"],
                    "confidence": round(conf, 4),
                    "confidenceLevel": conf_level,
                    "isLowConfidence": conf < 0.45,
                    "areaRatio": area_ratio,
                    "box2d": norm_box
                })

    # Sort by confidence descending
    detected_foods.sort(key=lambda x: x["confidence"], reverse=True)

    # Uncertainty checks:
    # 1. Zero valid detections
    # 2. Rejection of suspicious full-image false positive
    # 3. All remaining detections have low confidence (< 0.45)
    has_suspicious_rejection = any(r.get("isSuspicious") for r in rejected_detections)
    all_low_confidence = len(detected_foods) > 0 and all(f["confidence"] < 0.45 for f in detected_foods)
    is_uncertain = len(detected_foods) == 0 or has_suspicious_rejection or all_low_confidence

    uncertainty_reason = None
    if len(detected_foods) == 0 and has_suspicious_rejection:
        uncertainty_reason = rejected_detections[0]["reason"]
    elif len(detected_foods) == 0:
        uncertainty_reason = "No food items detected above confidence threshold."
    elif all_low_confidence:
        uncertainty_reason = "All detected food items have low visual confidence (< 0.45)."

    return {
        "status": "success",
        "modelUsed": os.path.basename(target_model),
        "inferenceTimeMs": round(inference_time_ms, 2),
        "detectedCount": len(detected_foods),
        "uncertain": is_uncertain,
        "uncertaintyReason": uncertainty_reason,
        "rejectedDetections": rejected_detections,
        "detectedFoods": detected_foods
    }

def main():
    parser = argparse.ArgumentParser(description="NutriLens AI Real Computer Vision Food Detector")
    parser.add_argument("image_path", help="Path to image file for food detection")
    parser.add_argument("--model", default=None, help="Path to trained YOLO model weights")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold")

    args = parser.parse_args()
    res = run_detection(args.image_path, model_path=args.model, conf_threshold=args.conf)
    print(json.dumps(res, indent=2))

if __name__ == "__main__":
    main()
