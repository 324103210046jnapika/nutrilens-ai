import os
import sys
import json
import hashlib
from pathlib import Path
from PIL import Image
from ultralytics import YOLO

def compute_image_hash(img_path):
    try:
        with open(img_path, 'rb') as f:
            return hashlib.md5(f.read()).hexdigest()
    except Exception:
        return None

def main():
    base_dir = Path(__file__).resolve().parent.parent
    model_path = base_dir / "models" / "best.pt"
    
    print("=" * 70)
    print("STEP 1 & 2: VERIFY MODEL WEIGHTS & RAW YOLO INFERENCE")
    print("=" * 70)
    print(f"Absolute Model Path: {model_path.resolve()}")
    print(f"File Size: {model_path.stat().st_size} bytes ({model_path.stat().st_size / (1024*1024):.2f} MB)")
    
    model = YOLO(str(model_path))
    class_names = model.names
    print(f"Model Class Count: {len(class_names)}")
    print(f"Class Names: {class_names}")
    
    # 3 Application Images
    meals_dir = base_dir.parent / "uploads" / "meals"
    app_images = [
        ("Image 1: Oatmeal + Almond Butter + Berries", meals_dir / "meal_1791393939802_c11e8099c91f1a60e552a8a2b1aad77b.jpg"),
        ("Image 2: Mediterranean Chicken & Quinoa", meals_dir / "meal_1791144205586_23341b1f9bccc38a6988b18793482b56.jpg"),
        ("Image 3: Brown Rice & Dal Curry", meals_dir / "meal_1791392113292_b135a8c5c3d78b4d4a3d530d700b0a56.jpg"),
    ]
    
    for title, img_path in app_images:
        print("\n" + "-" * 60)
        print(f"RAW YOLO INFERENCE (conf=0.01): {title}")
        print(f"Path: {img_path}")
        if not img_path.exists():
            print(f"ERROR: File not found: {img_path}")
            continue
            
        results = model.predict(source=str(img_path), conf=0.01, iou=0.45, verbose=False)
        boxes = results[0].boxes
        print(f"Total Raw Detections (conf >= 0.01): {len(boxes)}")
        
        for i, box in enumerate(boxes):
            cls_id = int(box.cls[0].item())
            cls_name = class_names.get(cls_id, f"unknown_{cls_id}")
            conf = float(box.conf[0].item())
            xyxy = [round(x, 1) for x in box.xyxy[0].tolist()]
            print(f"  [{i+1}] Class ID {cls_id} ({cls_name:<14}): Conf={conf:.4f} ({conf*100:.1f}%) | xyxy={xyxy}")

    print("\n" + "=" * 70)
    print("STEP 3, 4, 5: DATASET INSPECTION, CLASS DISTRIBUTION & DUPLICATES")
    print("=" * 70)
    
    dataset_dir = base_dir / "dataset"
    splits = ["train", "val", "test"]
    split_counts = {}
    class_annotation_counts = {cls_id: {s: 0 for s in splits} for cls_id in class_names.keys()}
    class_bbox_sizes = {cls_id: [] for cls_id in class_names.keys()}
    all_image_hashes = {}
    duplicates = []
    
    for split in splits:
        img_dir = dataset_dir / "images" / split
        lbl_dir = dataset_dir / "labels" / split
        
        if not img_dir.exists():
            print(f"Split img dir missing: {img_dir}")
            continue
            
        img_files = list(img_dir.glob("*.jpg")) + list(img_dir.glob("*.png"))
        split_counts[split] = len(img_files)
        
        for img_p in img_files:
            h = compute_image_hash(img_p)
            if h in all_image_hashes:
                duplicates.append((str(img_p), all_image_hashes[h]))
            else:
                all_image_hashes[h] = str(img_p)
                
            lbl_p = lbl_dir / f"{img_p.stem}.txt"
            if lbl_p.exists():
                with open(lbl_p, 'r') as lf:
                    for line in lf:
                        parts = line.strip().split()
                        if len(parts) == 5:
                            cid = int(parts[0])
                            w = float(parts[3])
                            h_box = float(parts[4])
                            area = w * h_box
                            if cid in class_annotation_counts:
                                class_annotation_counts[cid][split] += 1
                                class_bbox_sizes[cid].append(area)

    print(f"Split Image Counts: {split_counts}")
    print(f"Duplicates found across dataset splits: {len(duplicates)}")
    if duplicates:
        for d in duplicates[:5]:
            print(f"  Duplicate: {d[0]} == {d[1]}")
            
    # Check if app images exist in dataset
    print("\nChecking if Application Images are in dataset:")
    for title, img_path in app_images:
        if img_path.exists():
            h = compute_image_hash(img_path)
            if h in all_image_hashes:
                print(f"  [DATA LEAKAGE DETECTED] {title} is in dataset at {all_image_hashes[h]}")
            else:
                print(f"  [CLEAN] {title} is NOT in the training/val/test dataset.")

    print("\n" + "-" * 70)
    print(f"{'Class ID':<10} {'Class Name':<16} {'Train':<8} {'Val':<8} {'Test':<8} {'Total':<8} {'Avg Area (%)':<12}")
    print("-" * 70)
    for cid, name in class_names.items():
        tr = class_annotation_counts[cid]["train"]
        va = class_annotation_counts[cid]["val"]
        te = class_annotation_counts[cid]["test"]
        tot = tr + va + te
        sizes = class_bbox_sizes[cid]
        avg_area = (sum(sizes) / len(sizes) * 100) if sizes else 0.0
        print(f"{cid:<10} {name:<16} {tr:<8} {va:<8} {te:<8} {tot:<8} {avg_area:<12.1f}%")
        
if __name__ == "__main__":
    main()
