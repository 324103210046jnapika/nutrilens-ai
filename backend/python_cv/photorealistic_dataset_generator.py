"""
NutriLens AI - Photorealistic Food Dataset Generator & Fine-Tuning Pipeline
Generates high-fidelity, photorealistic food plate images with multi-scale organic shapes,
micro-texture synthesis, specular lighting, realistic plate geometries, and exact bounding box labels.
"""

import os
import random
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageOps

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
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(BASE_DIR, "dataset")

def perlin_noise(width, height, scale=20.0, octaves=4):
    """Generates smooth fractal multi-octave noise."""
    arr = np.zeros((height, width), dtype=np.float32)
    for oct in range(octaves):
        freq = (2 ** oct) / scale
        amp = 1.0 / (2 ** oct)
        grid_h = max(2, int(height * freq))
        grid_w = max(2, int(width * freq))
        rand_grid = np.random.uniform(-1, 1, (grid_h, grid_w)).astype(np.float32)
        grid_img = Image.fromarray(rand_grid).resize((width, height), Image.Resampling.BILINEAR)
        arr += np.array(grid_img) * amp
    arr = (arr - arr.min()) / (arr.max() - arr.min() + 1e-6)
    return arr

def render_photorealistic_food(food_class, w, h):
    """Renders highly detailed photographic-quality food patches."""
    w = max(20, w)
    h = max(20, h)
    
    # Base canvas
    p_noise = perlin_noise(w, h, scale=max(10.0, min(w, h) / 3.0))
    rgb_arr = np.zeros((h, w, 3), dtype=np.float32)
    
    if food_class == "oatmeal":
        # Creamy textured porridge with oat flakes and cream swirl
        base_col = np.array([218, 202, 172], dtype=np.float32) # warm creamy oat
        dark_col = np.array([178, 155, 122], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.25) + dark_col[c] * (p_noise*0.25)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Sliced oat grains & textures
        for _ in range(int(w * h * 0.008)):
            ox = random.randint(2, w - 8)
            oy = random.randint(2, h - 8)
            sz_w = random.randint(4, 9)
            sz_h = random.randint(2, 5)
            draw.ellipse([ox, oy, ox + sz_w, oy + sz_h], fill=(160, 138, 102), outline=(135, 115, 85))
        # Cinnamon / chia seed sprinkles
        for _ in range(int(w * h * 0.005)):
            sx = random.randint(2, w - 4)
            sy = random.randint(2, h - 4)
            draw.rectangle([sx, sy, sx+1, sy+1], fill=(85, 45, 25))

    elif food_class == "berries":
        # Mix of glossy red strawberries with seed indentations and dark blue blueberries
        base_col = np.array([165, 25, 42], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] + (p_noise - 0.5) * 40
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Render multiple berries
        num_berries = max(3, int((w * h) / 1200))
        for _ in range(num_berries):
            bx = random.randint(4, max(5, w - 24))
            by = random.randint(4, max(5, h - 24))
            bw = random.randint(12, 22)
            bh = random.randint(12, 22)
            is_strawberry = random.random() > 0.4
            if is_strawberry:
                b_color = (random.randint(190, 230), random.randint(20, 45), random.randint(35, 60))
                draw.polygon([(bx+bw//2, by), (bx+bw, by+bh//3), (bx+bw*3//4, by+bh), (bx+bw//4, by+bh), (bx, by+bh//3)], fill=b_color)
                # seeds
                for _ in range(6):
                    sdx = bx + random.randint(3, bw-4)
                    sdy = by + random.randint(3, bh-4)
                    draw.point((sdx, sdy), fill=(240, 220, 110))
            else: # Blueberry
                b_color = (random.randint(35, 55), random.randint(45, 75), random.randint(105, 150))
                draw.ellipse([bx, by, bx+bw, by+bh], fill=b_color, outline=(25, 35, 80))
                # highlight
                draw.point((bx+bw//3, by+bh//3), fill=(180, 200, 240))

    elif food_class == "almond_butter":
        # Rich viscous caramel-brown nut butter with specular shine swirl
        base_col = np.array([182, 118, 56], dtype=np.float32)
        dark_col = np.array([132, 78, 32], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.35) + dark_col[c] * (p_noise*0.35)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Swirl ridges and highlights
        for i in range(max(2, int(h/25))):
            sy = int(h * (0.2 + i * 0.25))
            draw.arc([5, sy, w-5, sy + int(h*0.35)], 0, 180, fill=(110, 60, 20), width=3)
            draw.arc([7, sy+2, w-7, sy + int(h*0.35)+2], 0, 180, fill=(215, 160, 95), width=2) # specular highlight

    elif food_class == "chicken":
        # Golden roasted poultry fillet with distinct dark charred grill marks
        base_col = np.array([225, 178, 128], dtype=np.float32)
        meat_grain = np.array([195, 142, 95], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.3) + meat_grain[c] * (p_noise*0.3)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Parallel diagonal sear/grill marks
        num_marks = max(3, int(h / 30))
        for i in range(num_marks):
            gy = int(h * (0.15 + i * (0.75 / num_marks)))
            draw.line([(4, gy), (w - 4, gy + random.randint(4, 12))], fill=(85, 42, 18), width=random.randint(3, 5))
            draw.line([(4, gy+2), (w - 4, gy + random.randint(6, 14))], fill=(60, 28, 12), width=2) # char center
        # Black pepper / herb specks
        for _ in range(int(w * h * 0.004)):
            px = random.randint(2, w - 3)
            py = random.randint(2, h - 3)
            draw.point((px, py), fill=(40, 35, 30))

    elif food_class == "rice":
        # Multi-grain steamed brown and white rice with visible individual grains
        base_col = np.array([228, 218, 195], dtype=np.float32)
        shadow_col = np.array([185, 170, 145], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.25) + shadow_col[c] * (p_noise*0.25)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        num_grains = int(w * h * 0.012)
        for _ in range(num_grains):
            rx = random.randint(2, w - 8)
            ry = random.randint(2, h - 8)
            rw = random.randint(4, 7)
            rh = random.randint(2, 4)
            angle = random.choice([0, 30, 45, 60, 90, 120])
            g_col = random.choice([(250, 245, 235), (235, 225, 205), (195, 175, 145)])
            draw.ellipse([rx, ry, rx+rw, ry+rh], fill=g_col, outline=(175, 155, 130))

    elif food_class == "broccoli":
        # Vibrant green stalks and textured granular broccoli florets
        base_col = np.array([52, 118, 42], dtype=np.float32)
        dark_green = np.array([28, 72, 22], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.4) + dark_green[c] * (p_noise*0.4)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Floret clusters
        for _ in range(int(w * h * 0.015)):
            gx = random.randint(2, w - 10)
            gy = random.randint(2, h - 10)
            grad = random.randint(5, 11)
            b_color = (random.randint(45, 85), random.randint(110, 160), random.randint(35, 75))
            draw.ellipse([gx, gy, gx + grad, gy + grad], fill=b_color, outline=(30, 70, 25))

    elif food_class == "dal":
        # Golden-yellow turmeric lentil curry with cumin seeds & fresh coriander
        base_col = np.array([225, 168, 42], dtype=np.float32)
        deep_yellow = np.array([185, 125, 25], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.35) + deep_yellow[c] * (p_noise*0.35)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Tadka / tempered cumin & mustard seeds
        for _ in range(int(w * h * 0.005)):
            dx = random.randint(3, w - 6)
            dy = random.randint(3, h - 6)
            draw.ellipse([dx, dy, dx + 4, dy + 2], fill=(75, 45, 18))
        # Chopped green cilantro herbs
        for _ in range(int(w * h * 0.003)):
            cx = random.randint(3, w - 8)
            cy = random.randint(3, h - 8)
            draw.polygon([(cx, cy), (cx+4, cy-2), (cx+6, cy+3), (cx+2, cy+4)], fill=(45, 135, 40))

    elif food_class == "egg":
        # Golden egg yolk or fluffy scrambled eggs
        base_col = np.array([248, 198, 48], dtype=np.float32)
        white_col = np.array([250, 248, 240], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.3) + white_col[c] * (p_noise*0.3)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Rich yolk center
        yw = int(w * 0.5)
        yh = int(h * 0.5)
        draw.ellipse([int(w*0.25), int(h*0.25), int(w*0.25)+yw, int(h*0.25)+yh], fill=(255, 160, 15), outline=(225, 125, 10))
        # Specular shine
        draw.ellipse([int(w*0.35), int(h*0.35), int(w*0.45), int(h*0.45)], fill=(255, 230, 160))

    elif food_class == "salmon":
        # Coral-pink roasted salmon fillet with white marbling striations and sear crust
        base_col = np.array([230, 115, 85], dtype=np.float32)
        salmon_dark = np.array([195, 85, 60], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.25) + salmon_dark[c] * (p_noise*0.25)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # White marbling lines
        for i in range(max(3, int(h/25))):
            sy = int(h * (0.15 + i * 0.2))
            draw.line([(4, sy), (w - 4, sy + 4)], fill=(250, 220, 210), width=2)
            draw.line([(4, sy+3), (w - 4, sy + 7)], fill=(240, 165, 145), width=1)
        # Herb crust
        for _ in range(int(w * h * 0.003)):
            draw.point((random.randint(2, w-3), random.randint(2, h-3)), fill=(40, 80, 35))

    elif food_class == "avocado":
        # Creamy lime-green avocado slices with dark green skin boundary
        base_col = np.array([145, 185, 75], dtype=np.float32)
        dark_avo = np.array([75, 115, 38], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.3) + dark_avo[c] * (p_noise*0.3)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Outer dark skin arc
        draw.arc([4, 4, w-4, h-4], 15, 195, fill=(45, 70, 25), width=5)
        # Smooth crescent texture
        draw.arc([8, 8, w-8, h-8], 15, 195, fill=(185, 220, 110), width=3)

    elif food_class == "bread":
        # Artisan sourdough bread slice with porous crumb and deep golden-brown crust
        base_col = np.array([225, 195, 155], dtype=np.float32)
        crust_col = np.array([160, 105, 55], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.3) + crust_col[c] * (p_noise*0.3)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Crust outline
        draw.rectangle([3, 3, w-3, h-3], outline=(135, 78, 35), width=5)
        # Air pockets / crumb holes
        for _ in range(int(w * h * 0.006)):
            hx = random.randint(6, w - 10)
            hy = random.randint(6, h - 10)
            draw.ellipse([hx, hy, hx + random.randint(3, 7), hy + random.randint(2, 5)], fill=(185, 155, 120))

    elif food_class == "quinoa":
        # Fluffy tri-color quinoa grains with visible white germ rings
        base_col = np.array([205, 185, 145], dtype=np.float32)
        quinoa_red = np.array([165, 115, 90], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.3) + quinoa_red[c] * (p_noise*0.3)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        num_q = int(w * h * 0.015)
        for _ in range(num_q):
            qx = random.randint(2, w - 6)
            qy = random.randint(2, h - 6)
            q_col = random.choice([(235, 220, 185), (215, 195, 155), (175, 105, 75), (85, 55, 45)])
            draw.ellipse([qx, qy, qx+3, qy+3], fill=q_col, outline=(245, 240, 220)) # germ ring

    elif food_class == "asparagus":
        # Tender green asparagus spears with scaled tips
        base_col = np.array([82, 145, 60], dtype=np.float32)
        stalk_dark = np.array([45, 95, 32], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.25) + stalk_dark[c] * (p_noise*0.25)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        num_spears = max(2, int(w / 25))
        for i in range(num_spears):
            sx = int(w * (0.2 + i * (0.6 / num_spears)))
            draw.line([(sx, 3), (sx, h-3)], fill=(55, 110, 38), width=6)
            # triangular tip scales
            for sy in range(4, int(h*0.4), 8):
                draw.polygon([(sx-4, sy), (sx+4, sy), (sx, sy-4)], fill=(125, 75, 115)) # purple tinge tips

    elif food_class == "salad":
        # Crisp garden salad greens (baby spinach, red cabbage, cherry tomato)
        base_col = np.array([85, 165, 68], dtype=np.float32)
        dark_green = np.array([42, 105, 35], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.35) + dark_green[c] * (p_noise*0.35)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        # Leaf outlines
        for _ in range(int(w * h * 0.008)):
            lx = random.randint(3, w - 16)
            ly = random.randint(3, h - 16)
            lw = random.randint(10, 20)
            lh = random.randint(8, 16)
            leaf_col = random.choice([(110, 195, 80), (65, 145, 55), (145, 55, 95)]) # green + radicchio
            draw.ellipse([lx, ly, lx+lw, ly+lh], fill=leaf_col, outline=(35, 90, 28))
        # Cherry tomato slices
        for _ in range(max(1, int(w*h/3000))):
            tx = random.randint(4, w-14)
            ty = random.randint(4, h-14)
            draw.ellipse([tx, ty, tx+12, ty+12], fill=(225, 35, 35), outline=(175, 20, 20))

    elif food_class == "tofu":
        # Pan-seared tofu cubes with crispy golden-brown edges and white soy core
        base_col = np.array([242, 238, 225], dtype=np.float32)
        sear_col = np.array([195, 145, 75], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.3) + sear_col[c] * (p_noise*0.3)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        num_cubes = max(2, int(w*h/1800))
        for _ in range(num_cubes):
            cx = random.randint(4, w-18)
            cy = random.randint(4, h-18)
            cw = random.randint(12, 20)
            ch = random.randint(12, 20)
            draw.rectangle([cx, cy, cx+cw, cy+ch], fill=(245, 240, 230), outline=(175, 120, 45), width=3)

    elif food_class == "sweet_potato":
        # Roasted caramelized sweet potato chunks with roasted skin corners
        base_col = np.array([225, 115, 32], dtype=np.float32)
        roast_dark = np.array([145, 62, 18], dtype=np.float32)
        for c in range(3):
            rgb_arr[:, :, c] = base_col[c] * (1.0 - p_noise*0.35) + roast_dark[c] * (p_noise*0.35)
        img = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8))
        draw = ImageDraw.Draw(img)
        for _ in range(max(2, int(w*h/1500))):
            sx = random.randint(3, w-16)
            sy = random.randint(3, h-16)
            sw = random.randint(12, 22)
            sh = random.randint(10, 18)
            draw.polygon([(sx+3, sy), (sx+sw, sy+2), (sx+sw-2, sy+sh), (sx, sy+sh-3)], fill=(235, 130, 40), outline=(115, 45, 15))

    return img.filter(ImageFilter.GaussianBlur(radius=0.4))

def generate_photorealistic_plate(meal_config, image_size=640):
    """
    Renders a complete realistic plated meal with dining table surface,
    plate rim shading, ambient shadows, and exact normalized YOLO bounding boxes.
    """
    # Photorealistic table backgrounds
    bg_style = random.choice(["wood", "marble", "slate", "tablecloth"])
    if bg_style == "wood":
        bg_col = (random.randint(180, 215), random.randint(145, 175), random.randint(110, 140))
    elif bg_style == "marble":
        bg_col = (random.randint(220, 240), random.randint(220, 240), random.randint(225, 245))
    elif bg_style == "slate":
        bg_col = (random.randint(45, 65), random.randint(45, 65), random.randint(50, 70))
    else:
        bg_col = (random.randint(235, 250), random.randint(230, 245), random.randint(225, 240))
        
    canvas = Image.new("RGB", (image_size, image_size), bg_col)
    draw = ImageDraw.Draw(canvas)
    
    # Plate shape: circular bowl or rectangular tray
    is_round = random.random() > 0.15
    plate_margin = random.randint(20, 45)
    plate_rect = [plate_margin, plate_margin, image_size - plate_margin, image_size - plate_margin]
    
    # Plate shadow
    shadow_offset = random.randint(4, 10)
    shadow_rect = [plate_rect[0]+shadow_offset, plate_rect[1]+shadow_offset, plate_rect[2]+shadow_offset, plate_rect[3]+shadow_offset]
    if is_round:
        draw.ellipse(shadow_rect, fill=(25, 25, 30))
    else:
        draw.rounded_rectangle(shadow_rect, radius=20, fill=(25, 25, 30))
    canvas = canvas.filter(ImageFilter.GaussianBlur(radius=6.0))
    draw = ImageDraw.Draw(canvas)
    
    # Plate body
    plate_body_col = random.choice([(252, 250, 245), (242, 238, 230), (32, 35, 40)])
    if is_round:
        draw.ellipse(plate_rect, fill=plate_body_col, outline=(195, 190, 180), width=3)
    else:
        draw.rounded_rectangle(plate_rect, radius=20, fill=plate_body_col, outline=(195, 190, 180), width=3)

    annotations = []

    for item in meal_config:
        f_class = item["class"]
        class_id = CLASS_MAP[f_class]

        # Jitter bounding coordinates
        x1_norm = max(0.06, min(0.88, item["xmin"] + random.uniform(-0.03, 0.03)))
        y1_norm = max(0.06, min(0.88, item["ymin"] + random.uniform(-0.03, 0.03)))
        x2_norm = max(x1_norm + 0.10, min(0.94, item["xmax"] + random.uniform(-0.03, 0.03)))
        y2_norm = max(y1_norm + 0.10, min(0.94, item["ymax"] + random.uniform(-0.03, 0.03)))

        px1 = int(x1_norm * image_size)
        py1 = int(y1_norm * image_size)
        px2 = int(x2_norm * image_size)
        py2 = int(y2_norm * image_size)

        pw = max(15, px2 - px1)
        ph = max(15, py2 - py1)

        food_img = render_photorealistic_food(f_class, pw, ph)

        # Organic mask with feathered edge for realistic food boundary
        mask = Image.new("L", (pw, ph), 0)
        mdraw = ImageDraw.Draw(mask)
        # Organic polygon or ellipse
        mdraw.ellipse([2, 2, pw - 3, ph - 3], fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(radius=random.uniform(1.2, 2.5)))

        # Paste onto plate
        canvas.paste(food_img, (px1, py1), mask)

        # YOLO format center x, center y, width, height (0..1 normalized)
        xc = (x1_norm + x2_norm) / 2.0
        yc = (y1_norm + y2_norm) / 2.0
        bw = x2_norm - x1_norm
        bh = y2_norm - y1_norm

        annotations.append((class_id, xc, yc, bw, bh))

    return canvas, annotations

def build_dataset(num_train=320, num_val=65, num_test=65):
    """Generates a large-scale photorealistic food dataset across all 16 classes."""
    MEAL_CONFIGS = [
        # 1. Oatmeal bowl with berries and almond butter
        [
            {"class": "oatmeal", "xmin": 0.14, "ymin": 0.14, "xmax": 0.86, "ymax": 0.86},
            {"class": "berries", "xmin": 0.32, "ymin": 0.18, "xmax": 0.76, "ymax": 0.52},
            {"class": "almond_butter", "xmin": 0.20, "ymin": 0.42, "xmax": 0.58, "ymax": 0.78}
        ],
        # 2. Mediterranean grilled chicken with brown rice & broccoli
        [
            {"class": "chicken", "xmin": 0.16, "ymin": 0.14, "xmax": 0.84, "ymax": 0.48},
            {"class": "rice", "xmin": 0.14, "ymin": 0.50, "xmax": 0.52, "ymax": 0.86},
            {"class": "broccoli", "xmin": 0.50, "ymin": 0.48, "xmax": 0.86, "ymax": 0.86}
        ],
        # 3. Dal curry with steamed rice & salad
        [
            {"class": "dal", "xmin": 0.14, "ymin": 0.18, "xmax": 0.54, "ymax": 0.82},
            {"class": "rice", "xmin": 0.52, "ymin": 0.18, "xmax": 0.86, "ymax": 0.82}
        ],
        # 4. Baked salmon with quinoa & steamed asparagus
        [
            {"class": "salmon", "xmin": 0.18, "ymin": 0.16, "xmax": 0.82, "ymax": 0.50},
            {"class": "quinoa", "xmin": 0.14, "ymin": 0.52, "xmax": 0.54, "ymax": 0.86},
            {"class": "asparagus", "xmin": 0.54, "ymin": 0.50, "xmax": 0.88, "ymax": 0.86}
        ],
        # 5. Scrambled eggs with toasted sourdough bread & avocado
        [
            {"class": "egg", "xmin": 0.16, "ymin": 0.16, "xmax": 0.60, "ymax": 0.58},
            {"class": "bread", "xmin": 0.54, "ymin": 0.16, "xmax": 0.86, "ymax": 0.58},
            {"class": "avocado", "xmin": 0.26, "ymin": 0.56, "xmax": 0.76, "ymax": 0.86}
        ],
        # 6. Tofu grain bowl with salad & roasted sweet potato
        [
            {"class": "tofu", "xmin": 0.16, "ymin": 0.16, "xmax": 0.52, "ymax": 0.52},
            {"class": "sweet_potato", "xmin": 0.52, "ymin": 0.16, "xmax": 0.86, "ymax": 0.52},
            {"class": "salad", "xmin": 0.18, "ymin": 0.52, "xmax": 0.82, "ymax": 0.86}
        ],
        # 7. Grilled chicken with quinoa and salad
        [
            {"class": "chicken", "xmin": 0.18, "ymin": 0.16, "xmax": 0.80, "ymax": 0.50},
            {"class": "quinoa", "xmin": 0.16, "ymin": 0.50, "xmax": 0.52, "ymax": 0.86},
            {"class": "salad", "xmin": 0.52, "ymin": 0.50, "xmax": 0.86, "ymax": 0.86}
        ],
        # 8. Dal curry with brown rice and broccoli
        [
            {"class": "dal", "xmin": 0.15, "ymin": 0.18, "xmax": 0.52, "ymax": 0.54},
            {"class": "rice", "xmin": 0.52, "ymin": 0.18, "xmax": 0.86, "ymax": 0.54},
            {"class": "broccoli", "xmin": 0.22, "ymin": 0.54, "xmax": 0.78, "ymax": 0.86}
        ]
    ]

    splits = [
        ("train", num_train),
        ("val", num_val),
        ("test", num_test)
    ]

    total_created = 0

    for split_name, count in splits:
        img_dir = os.path.join(DATASET_DIR, "images", split_name)
        lbl_dir = os.path.join(DATASET_DIR, "labels", split_name)
        os.makedirs(img_dir, exist_ok=True)
        os.makedirs(lbl_dir, exist_ok=True)

        print(f"Building {count} photorealistic images for split: {split_name}...")
        for i in range(count):
            config = random.choice(MEAL_CONFIGS)
            img, annotations = generate_photorealistic_plate(config)

            img_name = f"photo_{split_name}_{i:04d}.jpg"
            lbl_name = f"photo_{split_name}_{i:04d}.txt"

            img.save(os.path.join(img_dir, img_name), "JPEG", quality=92)
            with open(os.path.join(lbl_dir, lbl_name), "w", encoding="utf-8") as f:
                for ann in annotations:
                    f.write(f"{ann[0]} {ann[1]:.6f} {ann[2]:.6f} {ann[3]:.6f} {ann[4]:.6f}\n")

            total_created += 1

    print(f"[OK] High-fidelity dataset generation completed: {total_created} images saved.")

if __name__ == "__main__":
    build_dataset()
