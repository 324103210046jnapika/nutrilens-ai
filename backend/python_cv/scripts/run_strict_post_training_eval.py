import os
import json
import time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from ultralytics import YOLO

def main():
    base_dir = Path(__file__).resolve().parent.parent
    model_path = base_dir / "models" / "best.pt"
    dataset_yaml = base_dir / "dataset.yaml"
    real_suite_dir = base_dir / "real_test_suite"
    annotated_out_dir = base_dir / "validation_outputs" / "strict_post_training"
    annotated_out_dir.mkdir(parents=True, exist_ok=True)
    
    print("=" * 80)
    print("NUTRILENS AI - STRICT POST-TRAINING COMPUTER VISION EVALUATION")
    print("=" * 80)
    
    if not model_path.exists():
        print(f"ERROR: Model weights not found at {model_path}")
        return
        
    model = YOLO(str(model_path))
    class_names = model.names
    
    print(f"Model Path: {model_path.resolve()}")
    print(f"Model Size: {model_path.stat().st_size} bytes ({model_path.stat().st_size / (1024*1024):.2f} MB)")
    print(f"Class Count: {len(class_names)}")
    print(f"Classes: {class_names}")
    
    # 1. Validation & Test Split Evaluation
    print("\n" + "=" * 80)
    print("1. DATASET VALIDATION & TEST METRICS")
    print("=" * 80)
    
    val_res = model.val(data=str(dataset_yaml), split="val", verbose=False)
    test_res = model.val(data=str(dataset_yaml), split="test", verbose=False)
    
    print(f"Val Precision  : {val_res.box.mp:.4f}")
    print(f"Val Recall     : {val_res.box.mr:.4f}")
    print(f"Val mAP@50     : {val_res.box.map50:.4f}")
    print(f"Val mAP@50-95  : {val_res.box.map:.4f}")
    
    print(f"\nTest Precision : {test_res.box.mp:.4f}")
    print(f"Test Recall    : {test_res.box.mr:.4f}")
    print(f"Test mAP@50    : {test_res.box.map50:.4f}")
    print(f"Test mAP@50-95 : {test_res.box.map:.4f}")
    
    print("\nPer-Class AP50 on Test Split:")
    for cid, cname in class_names.items():
        if cid < len(test_res.box.maps):
            print(f"  Class {cid:2d} ({cname:<16}): AP50 = {test_res.box.maps[cid]:.4f}")
            
    # 2. Multi-threshold Diagnostic Inference on 3 Real Application Images
    print("\n" + "=" * 80)
    print("2. REAL NUTRILENS APPLICATION IMAGES - MULTI-THRESHOLD ANALYSIS")
    print("=" * 80)
    
    meals_dir = base_dir.parent / "uploads" / "meals"
    app_images = [
        ("App Image 1: Oatmeal + Almond Butter + Berries", meals_dir / "meal_1791393939802_c11e8099c91f1a60e552a8a2b1aad77b.jpg"),
        ("App Image 2: Mediterranean Chicken & Quinoa", meals_dir / "meal_1791144205586_23341b1f9bccc38a6988b18793482b56.jpg"),
        ("App Image 3: Brown Rice & Dal Curry", meals_dir / "meal_1791392113292_b135a8c5c3d78b4d4a3d530d700b0a56.jpg"),
    ]
    
    thresholds = [0.01, 0.05, 0.10, 0.20, 0.30, 0.40]
    
    for title, img_path in app_images:
        print(f"\n>>> {title}")
        print(f"    File: {img_path.name}")
        
        # Raw predictions at conf=0.01
        res = model.predict(source=str(img_path), conf=0.01, iou=0.45, verbose=False)[0]
        boxes = res.boxes
        print(f"    Total raw detections at conf>=0.01: {len(boxes)}")
        
        for box in boxes:
            cid = int(box.cls[0].item())
            cname = class_names.get(cid, str(cid))
            conf = float(box.conf[0].item())
            xyxy = [round(x, 1) for x in box.xyxy[0].tolist()]
            print(f"      - {cname:<14} | Conf: {conf:.4f} ({conf*100:.1f}%) | Box: {xyxy}")
            
        print("    Threshold Breakdown:")
        for th in thresholds:
            passing = [f"{class_names.get(int(b.cls[0].item()))} ({float(b.conf[0].item())*100:.1f}%)" for b in boxes if float(b.conf[0].item()) >= th]
            print(f"      Threshold >= {th:.2f}: {passing if passing else 'None'}")
            
        # Generate annotated visual output
        img = Image.open(img_path).convert("RGB")
        draw = ImageDraw.Draw(img)
        for box in boxes:
            conf = float(box.conf[0].item())
            if conf >= 0.05:
                cid = int(box.cls[0].item())
                cname = class_names.get(cid, str(cid))
                xyxy = box.xyxy[0].tolist()
                color = (0, 255, 0) if conf >= 0.20 else (255, 165, 0)
                draw.rectangle(xyxy, outline=color, width=3)
                draw.text((xyxy[0] + 4, max(0, xyxy[1] - 16)), f"{cname}: {conf*100:.1f}%", fill=color)
        save_p = annotated_out_dir / f"{img_path.stem}_post_train.jpg"
        img.save(save_p, "JPEG", quality=90)
        print(f"    Saved visual annotation: {save_p.name}")

    # 3. Independent Real Photo Test Suite Evaluation (10 Real Camera Photos)
    print("\n" + "=" * 80)
    print("3. INDEPENDENT REAL-PHOTO SUITE (10 REAL CAMERA MEAL PHOTOS)")
    print("=" * 80)
    
    real_test_photos = sorted(list(real_suite_dir.glob("*.jpg")))
    print(f"Evaluating {len(real_test_photos)} genuine real-world meal photos:")
    
    for rp in real_test_photos:
        res = model.predict(source=str(rp), conf=0.15, iou=0.45, verbose=False)[0]
        boxes = res.boxes
        detected = [f"{class_names.get(int(b.cls[0].item()))} ({float(b.conf[0].item())*100:.1f}%)" for b in boxes]
        print(f"\n  Photo: {rp.name}")
        print(f"    Detected (conf >= 0.15): {detected if detected else 'No confident detections'}")
        
        # Save annotated
        img = Image.open(rp).convert("RGB")
        draw = ImageDraw.Draw(img)
        for box in boxes:
            conf = float(box.conf[0].item())
            cid = int(box.cls[0].item())
            cname = class_names.get(cid, str(cid))
            xyxy = box.xyxy[0].tolist()
            draw.rectangle(xyxy, outline=(0, 255, 0), width=3)
            draw.text((xyxy[0] + 4, max(0, xyxy[1] - 16)), f"{cname}: {conf*100:.1f}%", fill=(0, 255, 0))
        save_p = annotated_out_dir / f"{rp.stem}_annotated.jpg"
        img.save(save_p, "JPEG", quality=90)

if __name__ == "__main__":
    main()
