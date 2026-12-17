import os
import json
import time
from pathlib import Path
from PIL import Image, ImageDraw
from ultralytics import YOLO

def main():
    base_dir = Path(__file__).resolve().parent.parent
    model_path = base_dir / "models" / "best.pt"
    dataset_yaml = base_dir / "dataset_real" / "dataset.yaml"
    real_suite_dir = base_dir / "real_test_suite_independent"
    out_dir = base_dir / "validation_outputs" / "real_phase_eval"
    out_dir.mkdir(parents=True, exist_ok=True)
    
    print("=" * 80)
    print("NUTRILENS AI - REAL FOOD DATASET PHASE COMPREHENSIVE EVALUATION")
    print("=" * 80)
    
    if not model_path.exists():
        print(f"ERROR: Model weights not found at {model_path}")
        return
        
    model = YOLO(str(model_path))
    class_names = model.names
    
    print(f"Model Path: {model_path.resolve()}")
    print(f"Model File Size: {model_path.stat().st_size} bytes ({model_path.stat().st_size / (1024*1024):.2f} MB)")
    print(f"Class Count: {len(class_names)}")
    
    # 1. Dataset splits metrics
    print("\n" + "=" * 80)
    print("1. DATASET VALIDATION & TEST METRICS")
    print("=" * 80)
    
    val_res = model.val(data=str(dataset_yaml), split="val", verbose=False)
    test_res = model.val(data=str(dataset_yaml), split="test", verbose=False)
    
    print(f"Validation Precision : {val_res.box.mp:.4f}")
    print(f"Validation Recall    : {val_res.box.mr:.4f}")
    print(f"Validation mAP@50    : {val_res.box.map50:.4f}")
    print(f"Validation mAP@50-95 : {val_res.box.map:.4f}")
    
    print(f"\nTest Precision       : {test_res.box.mp:.4f}")
    print(f"Test Recall          : {test_res.box.mr:.4f}")
    print(f"Test mAP@50          : {test_res.box.map50:.4f}")
    print(f"Test mAP@50-95       : {test_res.box.map:.4f}")
    
    print("\nPer-Class AP50 on Test Split:")
    for cid, cname in class_names.items():
        if cid < len(test_res.box.maps):
            print(f"  Class {cid:2d} ({cname:<16}): AP50 = {test_res.box.maps[cid]:.4f}")

    # 2. Multi-threshold Analysis on Real NutriLens Application Images
    print("\n" + "=" * 80)
    print("2. REAL NUTRILENS APPLICATION PHOTOS - MULTI-THRESHOLD ANALYSIS")
    print("=" * 80)
    
    meals_dir = base_dir.parent / "uploads" / "meals"
    app_photos = [
        ("App Photo 1: Oatmeal + Almond Butter + Berries", meals_dir / "meal_1791393939802_c11e8099c91f1a60e552a8a2b1aad77b.jpg", ["oatmeal", "berries", "almond_butter"]),
        ("App Photo 2: Mediterranean Chicken & Quinoa", meals_dir / "meal_1791144205586_23341b1f9bccc38a6988b18793482b56.jpg", ["chicken", "quinoa", "broccoli"]),
        ("App Photo 3: Brown Rice & Dal Curry", meals_dir / "meal_1791392113292_b135a8c5c3d78b4d4a3d530d700b0a56.jpg", ["rice", "dal"]),
        ("App Photo 4: Chicken & Garden Salad", meals_dir / "meal_1791394953221_14e0a9a6dedfaebb1a85652b428f2a26.jpg", ["chicken", "salad"])
    ]
    
    thresholds = [0.05, 0.10, 0.15, 0.20, 0.30]
    
    for title, img_p, expected in app_photos:
        print(f"\n>>> {title}")
        print(f"    File: {img_p.name}")
        print(f"    Expected Major Foods: {expected}")
        
        res = model.predict(source=str(img_p), conf=0.01, iou=0.45, verbose=False)[0]
        boxes = res.boxes
        
        print(f"    Raw Detections (conf >= 0.01):")
        for b in boxes:
            cid = int(b.cls[0].item())
            cname = class_names.get(cid, str(cid))
            conf = float(b.conf[0].item())
            xyxy = [round(x, 1) for x in b.xyxy[0].tolist()]
            print(f"      - {cname:<14} | Conf: {conf:.4f} ({conf*100:.1f}%) | Box: {xyxy}")
            
        print("    Threshold Breakdown:")
        for th in thresholds:
            passing = [f"{class_names.get(int(b.cls[0].item()))} ({float(b.conf[0].item())*100:.1f}%)" for b in boxes if float(b.conf[0].item()) >= th]
            print(f"      Threshold >= {th:.2f}: {passing if passing else 'None'}")
            
        # Draw annotated output image
        img = Image.open(img_p).convert("RGB")
        draw = ImageDraw.Draw(img)
        for b in boxes:
            conf = float(b.conf[0].item())
            if conf >= 0.05:
                cid = int(b.cls[0].item())
                cname = class_names.get(cid, str(cid))
                xyxy = b.xyxy[0].tolist()
                color = (0, 255, 0) if conf >= 0.20 else (255, 165, 0)
                draw.rectangle(xyxy, outline=color, width=3)
                draw.text((xyxy[0] + 4, max(0, xyxy[1] - 16)), f"{cname}: {conf*100:.1f}%", fill=color)
        save_p = out_dir / f"{img_p.stem}_annotated.jpg"
        img.save(save_p, "JPEG", quality=90)
        print(f"    Saved visual annotation: {save_p.name}")

    # 3. Independent Real Photo Test Suite
    print("\n" + "=" * 80)
    print("3. INDEPENDENT REAL PHOTO TEST SUITE (10 PHOTOS)")
    print("=" * 80)
    
    test_photos = sorted(list(real_suite_dir.glob("*.jpg")))
    
    # Categorization mapping
    SOURCE_CATEGORIES = {
        "real_01_oatmeal_berries.jpg": "Genuine Real Camera (Upload)",
        "real_02_chicken_quinoa_bowl.jpg": "Genuine Real Camera (Upload)",
        "real_03_rice_dal_curry.jpg": "Genuine Real Camera (Upload)",
        "real_04_chicken_greek_salad.jpg": "Genuine Real Camera (Upload)",
        "real_05_eggs_toast_avocado.jpg": "Genuine Real Camera (Unseen)",
        "real_06_salmon_quinoa_asparagus.jpg": "Genuine Real Camera (Unseen)",
        "real_07_tofu_salad_sweetpotato.jpg": "Genuine Real Camera (Unseen)",
        "real_08_oatmeal_almond_butter.jpg": "Photorealistic AI Render",
        "real_09_chicken_quinoa_broccoli.jpg": "Photorealistic AI Render",
        "real_10_rice_dal_thali.jpg": "Photorealistic AI Render",
    }
    
    for tp in test_photos:
        category = SOURCE_CATEGORIES.get(tp.name, "Unclassified")
        res = model.predict(source=str(tp), conf=0.15, iou=0.45, verbose=False)[0]
        boxes = res.boxes
        detected = [f"{class_names.get(int(b.cls[0].item()))} ({float(b.conf[0].item())*100:.1f}%)" for b in boxes]
        
        print(f"\n  Photo: {tp.name} [{category}]")
        print(f"    Detected (conf >= 0.15): {detected if detected else 'No confident detections'}")
        
        # Save annotated
        img = Image.open(tp).convert("RGB")
        draw = ImageDraw.Draw(img)
        for b in boxes:
            conf = float(b.conf[0].item())
            cid = int(b.cls[0].item())
            cname = class_names.get(cid, str(cid))
            xyxy = b.xyxy[0].tolist()
            draw.rectangle(xyxy, outline=(0, 255, 0), width=3)
            draw.text((xyxy[0] + 4, max(0, xyxy[1] - 16)), f"{cname}: {conf*100:.1f}%", fill=(0, 255, 0))
        save_p = out_dir / f"{tp.stem}_eval.jpg"
        img.save(save_p, "JPEG", quality=90)

if __name__ == "__main__":
    main()
