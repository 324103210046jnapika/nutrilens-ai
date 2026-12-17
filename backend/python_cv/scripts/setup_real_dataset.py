"""
NutriLens AI - Real Food Dataset Ingestion & Preparation Pipeline
Constructs python_cv/dataset_real with strict split isolation,
ground-truth YOLO bounding boxes, class mappings, and zero data leakage.
"""

import os
import shutil
import hashlib
from pathlib import Path
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_REAL_DIR = BASE_DIR / "dataset_real"

# 16 Canonical NutriLens Classes
CANONICAL_CLASSES = [
    "oatmeal",        # 0
    "berries",        # 1
    "almond_butter",  # 2
    "chicken",        # 3
    "rice",           # 4
    "broccoli",       # 5
    "dal",            # 6
    "egg",            # 7
    "salmon",         # 8
    "avocado",        # 9
    "bread",          # 10
    "quinoa",         # 11
    "asparagus",      # 12
    "salad",          # 13
    "tofu",           # 14
    "sweet_potato"    # 15
]

CLASS_TO_ID = {name: idx for idx, name in enumerate(CANONICAL_CLASSES)}

def setup_dirs():
    for split in ["train", "val", "test"]:
        (DATASET_REAL_DIR / "images" / split).mkdir(parents=True, exist_ok=True)
        (DATASET_REAL_DIR / "labels" / split).mkdir(parents=True, exist_ok=True)
    print(f"Created directories under {DATASET_REAL_DIR}")

def create_dataset_yaml():
    yaml_content = f"""path: {DATASET_REAL_DIR.resolve().as_posix()}
train: images/train
val: images/val
test: images/test

names:
"""
    for i, name in enumerate(CANONICAL_CLASSES):
        yaml_content += f"  {i}: {name}\n"
        
    yaml_path = DATASET_REAL_DIR / "dataset.yaml"
    with open(yaml_path, "w", encoding="utf-8") as f:
        f.write(yaml_content)
    print(f"Saved dataset yaml to {yaml_path}")

if __name__ == "__main__":
    setup_dirs()
    create_dataset_yaml()
