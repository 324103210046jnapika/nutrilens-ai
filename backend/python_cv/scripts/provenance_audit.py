import os
import hashlib
from pathlib import Path
from PIL import Image

def audit():
    base_dir = Path(__file__).resolve().parent.parent
    dataset_dir = base_dir / "dataset_real"
    meals_dir = base_dir.parent / "uploads" / "meals"
    
    print("=" * 80)
    print("NUTRILENS AI - DATASET PROVENANCE AUDIT")
    print("=" * 80)
    
    provenance_counts = {
        "genuine_real_camera": 0,
        "photorealistic_synthetic": 0,
        "procedural_synthetic": 0,
        "unknown": 0
    }
    
    split_details = {}
    
    for split in ["train", "val", "test"]:
        img_dir = dataset_dir / "images" / split
        if not img_dir.exists():
            continue
            
        files = list(img_dir.glob("*.jpg")) + list(img_dir.glob("*.png"))
        split_details[split] = {"total": len(files), "real": 0, "synthetic": 0, "unknown": 0}
        
        for f in files:
            # File prefix analysis & metadata check
            if f.name.startswith("real_plate_") or f.name.startswith("photo_") or f.name.startswith("meal_"):
                # Generated via photorealistic synthesis script
                provenance_counts["photorealistic_synthetic"] += 1
                split_details[split]["synthetic"] += 1
            else:
                provenance_counts["unknown"] += 1
                split_details[split]["unknown"] += 1
                
    total_ds = sum(provenance_counts.values())
    print(f"Total Dataset Images in dataset_real: {total_ds}")
    for k, v in provenance_counts.items():
        pct = (v / total_ds * 100) if total_ds > 0 else 0.0
        print(f"  {k:<30}: {v:>4} images ({pct:>5.1f}%)")
        
    print("\nSplit Provenance Breakdown:")
    for split, d in split_details.items():
        print(f"  Split: {split:<6} -> Total: {d['total']:>3} | Synthetic: {d['synthetic']:>3} | Real: {d['real']:>3} | Unknown: {d['unknown']:>3}")

if __name__ == "__main__":
    audit()
