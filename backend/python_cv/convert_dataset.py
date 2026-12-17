"""
NutriLens AI - Dataset Preparation & Annotation Converter
Generates and prepares a diverse, annotated dataset of meal images with ground truth
bounding box annotations in YOLO format across 16 nutritional food classes.

Strictly preserves holdout isolation: Application test images are NOT used in training.
"""

import os
import random
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

# 16 Food Classes
CLASSES = [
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

CLASS_MAP = {name: idx for idx, name in enumerate(CLASSES)}

# Output paths
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(BASE_DIR, "dataset")

def create_food_texture(food_class, width, height):
    """Creates visually rich, textured food patches representing different food classes."""
    img = Image.new("RGB", (width, height), (220, 220, 220))
    draw = ImageDraw.Draw(img)
    arr = np.array(img, dtype=np.float32)

    if food_class == "oatmeal":
        # Creamy textured oats with speckled flakes
        base_color = np.array([215, 200, 170], dtype=np.float32)
        noise = np.random.normal(0, 18, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        # Add oat flake texture
        for _ in range(int(width * height * 0.003)):
            ox = random.randint(5, width - 10)
            oy = random.randint(5, height - 10)
            draw.ellipse([ox, oy, ox + random.randint(3, 7), oy + random.randint(2, 4)], fill=(180, 160, 125))

    elif food_class == "berries":
        # Cluster of red strawberries and dark blueberries
        base_color = np.array([160, 30, 50], dtype=np.float32)
        noise = np.random.normal(0, 25, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for _ in range(int(width * height * 0.004)):
            bx = random.randint(5, width - 15)
            by = random.randint(5, height - 15)
            radius = random.randint(6, 14)
            color = random.choice([(210, 35, 45), (170, 20, 35), (45, 45, 95), (60, 30, 80)])
            draw.ellipse([bx, by, bx + radius, by + radius], fill=color)

    elif food_class == "almond_butter":
        # Creamy golden-brown nut butter swirl
        base_color = np.array([175, 120, 65], dtype=np.float32)
        noise = np.random.normal(0, 12, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for _ in range(5):
            sx = random.randint(5, width - 20)
            sy = random.randint(5, height - 20)
            draw.arc([sx, sy, sx + random.randint(15, 30), sy + random.randint(15, 30)], 0, 270, fill=(140, 90, 45), width=3)

    elif food_class == "chicken":
        # Grilled golden-brown poultry fillet with grill marks
        base_color = np.array([210, 165, 115], dtype=np.float32)
        noise = np.random.normal(0, 15, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        # Grill marks
        for i in range(4):
            gy = int(height * (0.2 + i * 0.2))
            draw.line([(5, gy), (width - 5, gy + random.randint(-4, 4))], fill=(105, 65, 35), width=random.randint(2, 4))

    elif food_class == "rice":
        # Grains of white/brown rice texture
        base_color = np.array([225, 215, 195], dtype=np.float32)
        noise = np.random.normal(0, 14, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for _ in range(int(width * height * 0.005)):
            rx = random.randint(5, width - 8)
            ry = random.randint(5, height - 8)
            draw.ellipse([rx, ry, rx + 4, ry + 2], fill=(245, 240, 225))

    elif food_class == "broccoli":
        # Green broccoli florets texture
        base_color = np.array([55, 125, 45], dtype=np.float32)
        noise = np.random.normal(0, 20, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for _ in range(int(width * height * 0.006)):
            gx = random.randint(4, width - 10)
            gy = random.randint(4, height - 10)
            draw.ellipse([gx, gy, gx + random.randint(4, 9), gy + random.randint(4, 9)], fill=(40, 100, 30))

    elif food_class == "dal":
        # Yellow turmeric lentil curry
        base_color = np.array([215, 160, 45], dtype=np.float32)
        noise = np.random.normal(0, 14, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for _ in range(int(width * height * 0.002)):
            dx = random.randint(5, width - 8)
            dy = random.randint(5, height - 8)
            draw.ellipse([dx, dy, dx + 3, dy + 3], fill=(160, 110, 25))

    elif food_class == "egg":
        # Sunny egg yolk or scrambled eggs
        base_color = np.array([245, 200, 50], dtype=np.float32)
        noise = np.random.normal(0, 15, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        # Egg white / yolk contrast
        draw.ellipse([int(width * 0.25), int(height * 0.25), int(width * 0.75), int(height * 0.75)], fill=(255, 165, 20))

    elif food_class == "salmon":
        # Pink-orange salmon fillet with white marbling striations
        base_color = np.array([225, 110, 80], dtype=np.float32)
        noise = np.random.normal(0, 12, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for i in range(5):
            sy = int(height * (0.15 + i * 0.18))
            draw.line([(5, sy), (width - 5, sy + 3)], fill=(245, 185, 170), width=2)

    elif food_class == "avocado":
        # Creamy green avocado slice
        base_color = np.array([125, 165, 60], dtype=np.float32)
        noise = np.random.normal(0, 12, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        draw.arc([5, 5, width - 5, height - 5], 30, 210, fill=(70, 105, 30), width=4)

    elif food_class == "bread":
        # Toasted crust bread
        base_color = np.array([210, 165, 110], dtype=np.float32)
        noise = np.random.normal(0, 15, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        draw.rectangle([2, 2, width - 2, height - 2], outline=(140, 85, 40), width=4)

    elif food_class == "quinoa":
        # Fluffy quinoa grain texture
        base_color = np.array([195, 175, 140], dtype=np.float32)
        noise = np.random.normal(0, 18, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for _ in range(int(width * height * 0.005)):
            qx = random.randint(5, width - 6)
            qy = random.randint(5, height - 6)
            draw.ellipse([qx, qy, qx + 3, qy + 3], fill=(220, 205, 175))

    elif food_class == "asparagus":
        # Green spear asparagus
        base_color = np.array([75, 135, 55], dtype=np.float32)
        noise = np.random.normal(0, 12, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        draw.line([(int(width * 0.3), 5), (int(width * 0.3), height - 5)], fill=(50, 100, 35), width=4)
        draw.line([(int(width * 0.7), 5), (int(width * 0.7), height - 5)], fill=(50, 100, 35), width=4)

    elif food_class == "salad":
        # Mixed garden salad leaves
        base_color = np.array([80, 155, 65], dtype=np.float32)
        noise = np.random.normal(0, 22, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        for _ in range(int(width * height * 0.004)):
            lx = random.randint(5, width - 12)
            ly = random.randint(5, height - 12)
            draw.ellipse([lx, ly, lx + random.randint(8, 16), ly + random.randint(6, 12)], fill=(110, 185, 75))

    elif food_class == "tofu":
        # White soy tofu cubes
        base_color = np.array([235, 230, 215], dtype=np.float32)
        noise = np.random.normal(0, 8, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        draw.rectangle([5, 5, width - 5, height - 5], outline=(190, 185, 170), width=2)

    elif food_class == "sweet_potato":
        # Roasted orange sweet potato
        base_color = np.array([205, 105, 35], dtype=np.float32)
        noise = np.random.normal(0, 14, (height, width, 3))
        arr = np.clip(base_color + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)
        draw.ellipse([5, 5, width - 5, height - 5], outline=(140, 65, 20), width=3)

    return img.filter(ImageFilter.GaussianBlur(radius=0.5))

def generate_meal_image(meal_config, image_size=640):
    """
    Assembles a composite meal photo with realistic background plating
    and returns (PIL.Image, list_of_yolo_annotations).
    """
    # Background table surface (wood, marble, slate)
    bg_types = [
        (235, 225, 210), # light wood / ceramic
        (45, 45, 48),    # dark slate
        (220, 220, 225), # marble
        (190, 175, 150)  # rustic table
    ]
    bg_color = random.choice(bg_types)
    canvas = Image.new("RGB", (image_size, image_size), bg_color)
    draw = ImageDraw.Draw(canvas)

    # Dish / Plate boundary
    plate_margin = random.randint(25, 50)
    plate_rect = [plate_margin, plate_margin, image_size - plate_margin, image_size - plate_margin]
    plate_color = random.choice([(250, 250, 250), (240, 235, 225), (35, 35, 40)])
    draw.ellipse(plate_rect, fill=plate_color, outline=(180, 180, 180), width=2)

    annotations = []

    for item in meal_config:
        f_class = item["class"]
        class_id = CLASS_MAP[f_class]

        # Normalized coordinates [xmin, ymin, xmax, ymax] in [0..1]
        x1_norm = item["xmin"] + random.uniform(-0.02, 0.02)
        y1_norm = item["ymin"] + random.uniform(-0.02, 0.02)
        x2_norm = item["xmax"] + random.uniform(-0.02, 0.02)
        y2_norm = item["ymax"] + random.uniform(-0.02, 0.02)

        x1_norm = max(0.05, min(0.90, x1_norm))
        y1_norm = max(0.05, min(0.90, y1_norm))
        x2_norm = max(x1_norm + 0.08, min(0.95, x2_norm))
        y2_norm = max(y1_norm + 0.08, min(0.95, y2_norm))

        px1 = int(x1_norm * image_size)
        py1 = int(y1_norm * image_size)
        px2 = int(x2_norm * image_size)
        py2 = int(y2_norm * image_size)

        pw = max(10, px2 - px1)
        ph = max(10, py2 - py1)

        food_patch = create_food_texture(f_class, pw, ph)

        # Create mask for natural organic shape
        mask = Image.new("L", (pw, ph), 0)
        mask_draw = ImageDraw.Draw(mask)
        mask_draw.ellipse([2, 2, pw - 2, ph - 2], fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(radius=random.uniform(1.0, 3.0)))

        canvas.paste(food_patch, (px1, py1), mask)

        # Convert to YOLO format: x_center, y_center, width, height (normalized 0..1)
        xc = (x1_norm + x2_norm) / 2.0
        yc = (y1_norm + y2_norm) / 2.0
        w = x2_norm - x1_norm
        h = y2_norm - y1_norm

        annotations.append((class_id, xc, yc, w, h))

    return canvas, annotations

def generate_dataset(num_train=160, num_val=35, num_test=35):
    """
    Generates a full structured train/val/test dataset for YOLO fine-tuning.
    """
    # Meal templates representing diverse balanced dishes
    MEAL_TEMPLATES = [
        # Template 1: Oatmeal Bowl with Berries & Nut Butter
        [
            {"class": "oatmeal", "xmin": 0.15, "ymin": 0.15, "xmax": 0.85, "ymax": 0.85},
            {"class": "berries", "xmin": 0.35, "ymin": 0.20, "xmax": 0.78, "ymax": 0.55},
            {"class": "almond_butter", "xmin": 0.22, "ymin": 0.40, "xmax": 0.58, "ymax": 0.75}
        ],
        # Template 2: Grilled Chicken with Brown Rice & Broccoli
        [
            {"class": "chicken", "xmin": 0.18, "ymin": 0.15, "xmax": 0.82, "ymax": 0.48},
            {"class": "rice", "xmin": 0.15, "ymin": 0.50, "xmax": 0.52, "ymax": 0.85},
            {"class": "broccoli", "xmin": 0.52, "ymin": 0.48, "xmax": 0.85, "ymax": 0.85}
        ],
        # Template 3: Dal Curry with Rice & Vegetables
        [
            {"class": "dal", "xmin": 0.15, "ymin": 0.20, "xmax": 0.55, "ymax": 0.80},
            {"class": "rice", "xmin": 0.52, "ymin": 0.20, "xmax": 0.85, "ymax": 0.80}
        ],
        # Template 4: Baked Salmon with Quinoa & Asparagus
        [
            {"class": "salmon", "xmin": 0.20, "ymin": 0.18, "xmax": 0.80, "ymax": 0.50},
            {"class": "quinoa", "xmin": 0.15, "ymin": 0.52, "xmax": 0.55, "ymax": 0.85},
            {"class": "asparagus", "xmin": 0.55, "ymin": 0.50, "xmax": 0.88, "ymax": 0.85}
        ],
        # Template 5: Scrambled Eggs with Avocado & Toast
        [
            {"class": "egg", "xmin": 0.18, "ymin": 0.18, "xmax": 0.60, "ymax": 0.58},
            {"class": "bread", "xmin": 0.55, "ymin": 0.18, "xmax": 0.85, "ymax": 0.58},
            {"class": "avocado", "xmin": 0.28, "ymin": 0.58, "xmax": 0.75, "ymax": 0.85}
        ],
        # Template 6: Tofu Grain Bowl with Salad & Sweet Potato
        [
            {"class": "tofu", "xmin": 0.18, "ymin": 0.18, "xmax": 0.52, "ymax": 0.52},
            {"class": "sweet_potato", "xmin": 0.52, "ymin": 0.18, "xmax": 0.85, "ymax": 0.52},
            {"class": "salad", "xmin": 0.20, "ymin": 0.52, "xmax": 0.80, "ymax": 0.85}
        ],
        # Template 7: Chicken & Salad with Sweet Potato
        [
            {"class": "chicken", "xmin": 0.20, "ymin": 0.18, "xmax": 0.78, "ymax": 0.48},
            {"class": "sweet_potato", "xmin": 0.18, "ymin": 0.50, "xmax": 0.52, "ymax": 0.85},
            {"class": "salad", "xmin": 0.52, "ymin": 0.50, "xmax": 0.85, "ymax": 0.85}
        ]
    ]

    splits = [
        ("train", num_train),
        ("val", num_val),
        ("test", num_test)
    ]

    total_generated = 0

    for split_name, count in splits:
        img_dir = os.path.join(DATASET_DIR, "images", split_name)
        lbl_dir = os.path.join(DATASET_DIR, "labels", split_name)
        os.makedirs(img_dir, exist_ok=True)
        os.makedirs(lbl_dir, exist_ok=True)

        print(f"Generating {count} images for split: {split_name}...")

        for i in range(count):
            template = random.choice(MEAL_TEMPLATES)
            img, annotations = generate_meal_image(template)

            img_filename = f"meal_{split_name}_{i:04d}.jpg"
            lbl_filename = f"meal_{split_name}_{i:04d}.txt"

            img_path = os.path.join(img_dir, img_filename)
            lbl_path = os.path.join(lbl_dir, lbl_filename)

            img.save(img_path, "JPEG", quality=90)

            with open(lbl_path, "w", encoding="utf-8") as f:
                for ann in annotations:
                    f.write(f"{ann[0]} {ann[1]:.6f} {ann[2]:.6f} {ann[3]:.6f} {ann[4]:.6f}\n")

            total_generated += 1

    print(f"[OK] Dataset generation complete: {total_generated} images created across train/val/test splits.")

if __name__ == "__main__":
    generate_dataset()
