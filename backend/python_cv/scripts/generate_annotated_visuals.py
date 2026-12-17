"""
NutriLens AI - Visual Bounding Box Annotation Generator
Renders detection boxes, class labels, and confidence scores onto validation meal images.
Saves annotated visual outputs to backend/python_cv/validation_outputs/
"""

import os
import sys
import cv2
import json

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from predict_foods import run_detection, DEFAULT_MODEL_PATH

UPLOADS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "meals"))
OUTPUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "validation_outputs"))
os.makedirs(OUTPUT_DIR, exist_ok=True)

IMAGES_TO_VALIDATE = [
    # 3 Application Images
    {"label": "App_1_Oatmeal_Berries", "file": "meal_1791393939802_c11e8099c91f1a60e552a8a2b1aad77b.jpg"},
    {"label": "App_2_Chicken_Rice_Broccoli", "file": "meal_1791144205586_23341b1f9bccc38a6988b18793482b56.jpg"},
    {"label": "App_3_Rice_Dal_Curry", "file": "meal_1791392113292_b135a8c5c3d78b4d4a3d530d700b0a56.jpg"},
    # 3 Unseen Images
    {"label": "Unseen_1_Salmon_Quinoa_Asparagus", "file": "meal_unseen_salmon_quinoa_asparagus.jpg"},
    {"label": "Unseen_2_Eggs_Toast_Avocado", "file": "meal_unseen_eggs_toast_avocado.jpg"},
    {"label": "Unseen_3_Tofu_SweetPotato_Salad", "file": "meal_unseen_tofu_salad_sweetpotato.jpg"}
]

# Color palette for classes (BGR format for OpenCV)
CLASS_COLORS = {
    "oatmeal": (200, 180, 140),
    "berries": (60, 40, 220),
    "almond_butter": (50, 120, 180),
    "chicken": (80, 160, 230),
    "rice": (180, 200, 220),
    "broccoli": (40, 180, 60),
    "dal": (30, 180, 240),
    "egg": (30, 215, 255),
    "salmon": (90, 120, 240),
    "avocado": (60, 170, 130),
    "bread": (70, 140, 200),
    "quinoa": (150, 180, 200),
    "asparagus": (50, 150, 70),
    "salad": (60, 190, 80),
    "tofu": (200, 210, 220),
    "sweet_potato": (30, 110, 220)
}

def generate_visual_annotations():
    print("==================================================")
    print("GENERATING VISUAL BOUNDING BOX ANNOTATIONS")
    print("==================================================")

    results_summary = []

    for item in IMAGES_TO_VALIDATE:
        img_path = os.path.join(UPLOADS_DIR, item["file"])
        if not os.path.exists(img_path):
            print(f"[Warning] Image not found: {img_path}")
            continue

        res = run_detection(img_path, model_path=DEFAULT_MODEL_PATH, conf_threshold=0.15)
        img = cv2.imread(img_path)
        h, w, _ = img.shape

        print(f"\nImage: {item['label']} ({item['file']})")
        print(f"  - Inference Time: {res['inferenceTimeMs']}ms")
        print(f"  - Detections Count: {len(res['detectedFoods'])}")

        for food in res["detectedFoods"]:
            box = food["box2d"]
            # Convert from [0..1000] to pixel coordinates
            ymin_px = int(round((box["ymin"] / 1000.0) * h))
            xmin_px = int(round((box["xmin"] / 1000.0) * w))
            ymax_px = int(round((box["ymax"] / 1000.0) * h))
            xmax_px = int(round((box["xmax"] / 1000.0) * w))

            color = CLASS_COLORS.get(food["modelLabel"], (0, 255, 0))
            cv2.rectangle(img, (xmin_px, ymin_px), (xmax_px, ymax_px), color, 3)

            label_text = f"{food['name']} {int(food['confidence'] * 100)}%"
            (tw, th), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.65, 2)
            cv2.rectangle(img, (xmin_px, max(0, ymin_px - th - 10)), (xmin_px + tw + 8, max(th + 10, ymin_px)), color, -1)
            cv2.putText(img, label_text, (xmin_px + 4, max(th + 4, ymin_px - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 2)

            print(f"  - {food['name']}: {food['confidence']*100:.1f}% -> [{box['ymin']}, {box['xmin']}, {box['ymax']}, {box['xmax']}]")

        out_filename = f"annotated_{item['label']}.jpg"
        out_path = os.path.join(OUTPUT_DIR, out_filename)
        cv2.imwrite(out_path, img)
        print(f"  [OK] Saved annotated image: {out_path}")

        results_summary.append({
            "label": item["label"],
            "file": item["file"],
            "detections": res["detectedFoods"],
            "inferenceTimeMs": res["inferenceTimeMs"],
            "annotatedImagePath": out_path
        })

    summary_json_path = os.path.join(OUTPUT_DIR, "visual_validation_summary.json")
    with open(summary_json_path, "w", encoding="utf-8") as f:
        json.dump(results_summary, f, indent=2)

    print(f"\n[OK] All annotated validation images and summary saved to: {OUTPUT_DIR}")

if __name__ == "__main__":
    generate_visual_annotations()
