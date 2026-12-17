import os
import json
from pathlib import Path
from PIL import Image
from ultralytics import YOLO

def main():
    base_dir = Path(__file__).resolve().parent.parent
    model_path = base_dir / "models" / "best.pt"
    dataset_dir = base_dir / "dataset"
    meals_dir = base_dir.parent / "uploads" / "meals"
    
    print("=" * 80)
    print("DETAILED PER-CLASS EVALUATION ON VALIDATION AND TEST SPLITS")
    print("=" * 80)
    
    model = YOLO(str(model_path))
    
    # Run validation on val and test splits
    print("\n--- Validation Split Metrics ---")
    val_metrics = model.val(data=str(base_dir / "dataset.yaml"), split="val", verbose=False)
    print(f"Overall mAP50: {val_metrics.box.map50:.4f}")
    print(f"Overall mAP50-95: {val_metrics.box.map:.4f}")
    print(f"Overall Precision: {val_metrics.box.mp:.4f}")
    print(f"Overall Recall: {val_metrics.box.mr:.4f}")
    
    print("\nPer-Class Validation AP50:")
    for cls_id, cls_name in model.names.items():
        if cls_id < len(val_metrics.box.maps):
            ap50 = val_metrics.box.maps[cls_id]
            print(f"  Class {cls_id:2d} ({cls_name:<16}): AP={ap50:.4f}")
            
    print("\n--- Test Split Metrics ---")
    test_metrics = model.val(data=str(base_dir / "dataset.yaml"), split="test", verbose=False)
    print(f"Overall mAP50: {test_metrics.box.map50:.4f}")
    print(f"Overall mAP50-95: {test_metrics.box.map:.4f}")
    print(f"Overall Precision: {test_metrics.box.mp:.4f}")
    print(f"Overall Recall: {test_metrics.box.mr:.4f}")

    print("\nPer-Class Test AP50:")
    for cls_id, cls_name in model.names.items():
        if cls_id < len(test_metrics.box.maps):
            ap50 = test_metrics.box.maps[cls_id]
            print(f"  Class {cls_id:2d} ({cls_name:<16}): AP={ap50:.4f}")

if __name__ == "__main__":
    main()
