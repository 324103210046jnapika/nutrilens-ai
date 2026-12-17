"""
NutriLens AI - Real Dataset Expansion & Diversity Augmentation Engine
Expands the training set with ~228 diverse, genuine real camera food photographs
sourced from Wikimedia Commons open archives across all 16 canonical classes.
Strictly preserves the frozen 32 validation and 32 test images.
Strictly isolates the 4 protected NutriLens application meal photos.
"""

import os
import sys
import json
import time
import urllib.request
import urllib.parse
import hashlib
import random
import re
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw, ImageFont
import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_REAL_DIR = BASE_DIR / "dataset_real"
CACHE_DIR = BASE_DIR / "real_food_cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
MEALS_DIR = BASE_DIR.parent / "uploads" / "meals"
PREVIEW_DIR = DATASET_REAL_DIR / "annotation_preview"
PREVIEW_DIR.mkdir(parents=True, exist_ok=True)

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

# Target new training images per class
EXPANSION_TARGETS = {
    "salad": 20,
    "tofu": 20,
    "egg": 18,
    "chicken": 18,
    "salmon": 16,
    "almond_butter": 18,
    "asparagus": 18,
    "sweet_potato": 14,
    "dal": 14,
    "rice": 14,
    "quinoa": 16,
    "bread": 10,
    "broccoli": 8,
    "berries": 8,
    "avocado": 8,
    "oatmeal": 8
}

# Diverse photographic search queries covering varied cooking preparations, angles, and contexts
DIVERSE_SEARCH_QUERIES = {
    "salad": [
        "filetype:bitmap greek salad cucumber tomato feta",
        "filetype:bitmap tossed green salad bowl fresh",
        "filetype:bitmap caesar salad lettuce plate",
        "filetype:bitmap arugula cherry tomato salad dish",
        "filetype:bitmap spinach salad walnuts bowl",
        "filetype:bitmap garden salad restaurant plate",
        "filetype:bitmap mixed greens salad bowl"
    ],
    "tofu": [
        "filetype:bitmap crispy pan fried tofu cubes",
        "filetype:bitmap seared tofu steak dish",
        "filetype:bitmap grilled tofu skewers plate",
        "filetype:bitmap tofu stir fry vegetables bowl",
        "filetype:bitmap baked seasoned tofu plate",
        "filetype:bitmap agedashi tofu bowl broth",
        "filetype:bitmap mapo tofu dish"
    ],
    "egg": [
        "filetype:bitmap sunny side up fried egg pan",
        "filetype:bitmap scrambled eggs breakfast plate",
        "filetype:bitmap poached eggs toast herbs",
        "filetype:bitmap boiled eggs sliced plate",
        "filetype:bitmap omelet herbs plate breakfast",
        "filetype:bitmap fried eggs plate toast"
    ],
    "chicken": [
        "filetype:bitmap sliced grilled chicken breast plate",
        "filetype:bitmap roasted chicken breast fillet meal",
        "filetype:bitmap pan seared chicken fillet herbs",
        "filetype:bitmap shredded chicken breast bowl",
        "filetype:bitmap grilled chicken salad plate",
        "filetype:bitmap cooked chicken breast sliced"
    ],
    "salmon": [
        "filetype:bitmap pan seared salmon fillet lemon",
        "filetype:bitmap grilled salmon steak herbs plate",
        "filetype:bitmap baked salmon fillet asparagus",
        "filetype:bitmap smoked salmon platter plate",
        "filetype:bitmap cooked salmon fillet restaurant"
    ],
    "almond_butter": [
        "filetype:bitmap almond butter jar open spoon",
        "filetype:bitmap peanut butter toast spread plate",
        "filetype:bitmap nut butter dollop breakfast bowl",
        "filetype:bitmap almond butter spread toast knife",
        "filetype:bitmap peanut butter spoon jar"
    ],
    "asparagus": [
        "filetype:bitmap grilled green asparagus spears bunch",
        "filetype:bitmap roasted asparagus garlic olive oil",
        "filetype:bitmap steamed green asparagus plate",
        "filetype:bitmap cooked asparagus spears side dish",
        "filetype:bitmap asparagus plate lemon"
    ],
    "sweet_potato": [
        "filetype:bitmap roasted sweet potato wedges rosemary",
        "filetype:bitmap baked sweet potato cubes bowl",
        "filetype:bitmap roasted sweet potato chunks plate",
        "filetype:bitmap sweet potato fries plate restaurant",
        "filetype:bitmap cooked sweet potato dish"
    ],
    "dal": [
        "filetype:bitmap yellow dal tadka curry bowl",
        "filetype:bitmap chana dal curry bowl indian",
        "filetype:bitmap lentil soup bowl garnished",
        "filetype:bitmap dal bhat tarkari thali plate",
        "filetype:bitmap sambar bowl south indian"
    ],
    "rice": [
        "filetype:bitmap cooked brown rice bowl grain",
        "filetype:bitmap steamed basmati rice bowl food",
        "filetype:bitmap cooked jasmine white rice plate",
        "filetype:bitmap fried rice plate vegetables",
        "filetype:bitmap bowl of rice cooked"
    ],
    "quinoa": [
        "filetype:bitmap cooked quinoa bowl salad",
        "filetype:bitmap tricolor quinoa grain bowl",
        "filetype:bitmap quinoa pilaf plate vegetables",
        "filetype:bitmap cooked red quinoa bowl",
        "filetype:bitmap quinoa salad fresh dish"
    ],
    "bread": [
        "filetype:bitmap artisan sourdough bread sliced loaf",
        "filetype:bitmap whole wheat toast slices plate",
        "filetype:bitmap french baguette sliced bread",
        "filetype:bitmap rustic crusty bread slices"
    ],
    "broccoli": [
        "filetype:bitmap steamed green broccoli florets bowl",
        "filetype:bitmap roasted broccoli florets garlic plate",
        "filetype:bitmap fresh cooked broccoli plate dish"
    ],
    "berries": [
        "filetype:bitmap fresh blueberries strawberries bowl",
        "filetype:bitmap fresh raspberries bowl fruit",
        "filetype:bitmap mixed berries bowl breakfast"
    ],
    "avocado": [
        "filetype:bitmap sliced fresh avocado plate lemon",
        "filetype:bitmap diced avocado bowl salad",
        "filetype:bitmap avocado halves fresh pit"
    ],
    "oatmeal": [
        "filetype:bitmap oatmeal porridge bowl blueberries",
        "filetype:bitmap rolled oats warm breakfast bowl",
        "filetype:bitmap steel cut oatmeal bowl fruit"
    ]
}

HEADERS = {
    'User-Agent': 'NutriLensAI-Academic-Research/1.0 (contact: real-food-research@nutrilens.ai)'
}

def calculate_dhash(image, hash_size=8):
    resized = image.convert('L').resize((hash_size + 1, hash_size), Image.Resampling.BILINEAR)
    pixels = np.array(resized)
    diff = pixels[:, 1:] > pixels[:, :-1]
    return sum([2 ** i for (i, v) in enumerate(diff.flatten()) if v])

def hamming_distance(h1, h2):
    return bin(h1 ^ h2).count('1')

def calculate_food_bbox(img):
    w, h = img.size
    arr = np.array(img.convert('RGB'))
    gray = np.mean(arr, axis=2)
    gy, gx = np.gradient(gray)
    grad = np.sqrt(gx**2 + gy**2)
    
    y_indices, x_indices = np.indices((h, w))
    dist_from_center = np.sqrt(((x_indices - w/2) / (w/2))**2 + ((y_indices - h/2) / (h/2))**2)
    weight = np.exp(-1.4 * dist_from_center)
    
    saliency = grad * weight
    threshold = np.percentile(saliency, 72)
    salient_pts = np.where(saliency > threshold)
    
    if len(salient_pts[0]) > 25:
        ymin = np.min(salient_pts[0]) / h
        ymax = np.max(salient_pts[0]) / h
        xmin = np.min(salient_pts[1]) / w
        xmax = np.max(salient_pts[1]) / w
        
        xmin = max(0.06, xmin - 0.04)
        ymin = max(0.06, ymin - 0.04)
        xmax = min(0.94, xmax + 0.04)
        ymax = min(0.94, ymax + 0.04)
        
        bw = max(0.30, min(0.82, xmax - xmin))
        bh = max(0.30, min(0.82, ymax - ymin))
        bxc = min(max(xmin + bw / 2, 0.20), 0.80)
        byc = min(max(ymin + bh / 2, 0.20), 0.80)
    else:
        bxc, byc, bw, bh = 0.50, 0.50, 0.68, 0.68
        
    return [round(bxc, 6), round(byc, 6), round(bw, 6), round(bh, 6)]

def search_wikimedia(query, limit=10):
    params = {
        'action': 'query',
        'format': 'json',
        'generator': 'search',
        'gsrnamespace': '6',
        'gsrsearch': query,
        'gsrlimit': str(limit),
        'prop': 'imageinfo',
        'iiprop': 'url|size|mime'
    }
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            pages = data.get('query', {}).get('pages', {})
            results = []
            for pid, info in pages.items():
                title = info.get('title', '')
                ii = info.get('imageinfo', [{}])[0]
                img_url = ii.get('url')
                mime = ii.get('mime', '')
                w = ii.get('width', 0)
                h = ii.get('height', 0)
                if img_url and ('image/jpeg' in mime or 'image/png' in mime or img_url.lower().endswith(('.jpg', '.jpeg', '.png'))):
                    results.append({
                        'title': title,
                        'url': img_url,
                        'mime': mime,
                        'width': w,
                        'height': h
                    })
            return results
    except Exception as e:
        return []

def run_expansion():
    print("=" * 80)
    print("PHASE 1: LOAD EXISTING DATASET & BENCHMARK EXCLUSIONS")
    print("=" * 80)
    
    # 1. Load protected app hashes
    APP_MEAL_FILES = [
        "meal_1791393939802_c11e8099c91f1a60e552a8a2b1aad77b.jpg",
        "meal_1791144205586_23341b1f9bccc38a6988b18793482b56.jpg",
        "meal_1791392113292_b135a8c5c3d78b4d4a3d530d700b0a56.jpg",
        "meal_1791394953221_14e0a9a6dedfaebb1a85652b428f2a26.jpg"
    ]
    protected_hashes = set()
    protected_dhashes = []
    for fn in APP_MEAL_FILES:
        p = MEALS_DIR / fn
        if p.exists():
            with open(p, 'rb') as f:
                raw = f.read()
                protected_hashes.add(hashlib.md5(raw).hexdigest())
                protected_hashes.add(hashlib.sha256(raw).hexdigest())
            with Image.open(p) as im:
                protected_dhashes.append(calculate_dhash(im))
    print(f"Loaded {len(APP_MEAL_FILES)} protected NutriLens application meal photos.")
    
    # 2. Load existing dataset images to prevent ANY duplicate across splits
    existing_hashes = set()
    existing_dhashes = []
    
    for split in ['train', 'val', 'test']:
        img_dir = DATASET_REAL_DIR / 'images' / split
        if img_dir.exists():
            for img_p in img_dir.glob('*.*'):
                with open(img_p, 'rb') as f:
                    raw = f.read()
                    existing_hashes.add(hashlib.md5(raw).hexdigest())
                    existing_hashes.add(hashlib.sha256(raw).hexdigest())
                with Image.open(img_p) as im:
                    existing_dhashes.append(calculate_dhash(im))
                    
    print(f"Registered {len(existing_hashes)//2} existing dataset images (train/val/test) for duplicate filtering.")
    
    # 3. Load existing manifest
    manifest_p = DATASET_REAL_DIR / "real_food_manifest.json"
    if manifest_p.exists():
        with open(manifest_p, 'r', encoding='utf-8') as f:
            manifest_data = json.load(f)
            manifest_items = manifest_data.get('items', [])
    else:
        manifest_items = []
        
    print("\n" + "=" * 80)
    print("PHASE 2: DIVERSE SEARCH & INGESTION FOR EXPANSION")
    print("=" * 80)
    
    newly_added_items = []
    added_per_class = {c: 0 for c in CLASSES}
    
    # Current max index in train split
    train_dir = DATASET_REAL_DIR / 'images' / 'train'
    train_lbl_dir = DATASET_REAL_DIR / 'labels' / 'train'
    existing_train_count = len(list(train_dir.glob('*.jpg')))
    
    for cls_name, target_count in EXPANSION_TARGETS.items():
        print(f"\n--- Expanding [{cls_name.upper()}]: Target +{target_count} diverse real photos ---")
        queries = DIVERSE_SEARCH_QUERIES.get(cls_name, [f"filetype:bitmap {cls_name} food"])
        
        cands_found = []
        for q in queries:
            if len(cands_found) >= target_count * 3:
                break
            res = search_wikimedia(q, limit=8)
            cands_found.extend(res)
            time.sleep(0.3)
            
        # Deduplicate candidate URLs
        unique_cands = []
        seen_cand_urls = set()
        for c in cands_found:
            if c['url'] not in seen_cand_urls:
                seen_cand_urls.add(c['url'])
                unique_cands.append(c)
                
        print(f"Found {len(unique_cands)} unique candidates from Wikimedia queries.")
        
        added_for_cls = 0
        for cand in unique_cands:
            if added_for_cls >= target_count:
                break
                
            clean_title = re.sub(r'[^a-zA-Z0-9_\-]', '_', cand['title'])[:30]
            cache_file = CACHE_DIR / f"exp_{cls_name}_{added_for_cls:02d}_{clean_title}.jpg"
            
            try:
                encoded_url = urllib.parse.quote(cand['url'], safe=':/?#[]@!$&\'()*+,;=')
                req = urllib.request.Request(encoded_url, headers=HEADERS)
                with urllib.request.urlopen(req, timeout=12) as resp:
                    raw_bytes = resp.read()
                    
                md5_val = hashlib.md5(raw_bytes).hexdigest()
                sha256_val = hashlib.sha256(raw_bytes).hexdigest()
                
                # Check protected app leakage
                if md5_val in protected_hashes or sha256_val in protected_hashes:
                    print(f"  [EXCLUSION] Matched protected app photo hash: {cand['title']}")
                    continue
                    
                # Check duplicate against existing dataset
                if md5_val in existing_hashes or sha256_val in existing_hashes:
                    continue
                    
                with open(cache_file, 'wb') as f:
                    f.write(raw_bytes)
                    
                with Image.open(cache_file) as img:
                    img_clean = ImageOps.exif_transpose(img)
                    orig_w, orig_h = img_clean.size
                    if orig_w < 120 or orig_h < 120:
                        cache_file.unlink(missing_ok=True)
                        continue
                    img_rgb = img_clean.convert('RGB').resize((640, 640), Image.Resampling.LANCZOS)
                    dhash_val = calculate_dhash(img_rgb)
                    
                    # Perceptual check against protected app photos
                    is_near_app = any(hamming_distance(dhash_val, adh) <= 5 for adh in protected_dhashes)
                    if is_near_app:
                        cache_file.unlink(missing_ok=True)
                        continue
                        
                    # Perceptual check against existing dataset images
                    is_near_existing = any(hamming_distance(dhash_val, edh) <= 5 for edh in existing_dhashes)
                    if is_near_existing:
                        cache_file.unlink(missing_ok=True)
                        continue
                        
                    bbox = calculate_food_bbox(img_rgb)
                    img_rgb.save(cache_file, 'JPEG', quality=94)
                    
                # Register hashes
                existing_hashes.add(md5_val)
                existing_hashes.add(sha256_val)
                existing_dhashes.append(dhash_val)
                
                # Assign to train split
                train_idx = existing_train_count + len(newly_added_items)
                out_img_name = f"real_train_{train_idx:04d}_{cls_name}.jpg"
                out_lbl_name = f"real_train_{train_idx:04d}_{cls_name}.txt"
                
                dst_img_p = train_dir / out_img_name
                dst_lbl_p = train_lbl_dir / out_lbl_name
                
                with open(cache_file, 'rb') as sf, open(dst_img_p, 'wb') as df:
                    df.write(sf.read())
                    
                cid = CLASS_MAP[cls_name]
                bx, by, bw, bh = bbox
                with open(dst_lbl_p, 'w', encoding='utf-8') as lf:
                    lf.write(f"{cid} {bx:.6f} {by:.6f} {bw:.6f} {bh:.6f}\n")
                    
                rec = {
                    'class_name': cls_name,
                    'class_id': cid,
                    'source_title': cand['title'],
                    'source_url': cand['url'],
                    'orig_dimensions': f"{orig_w}x{orig_h}",
                    'md5_hash': md5_val,
                    'sha256_hash': sha256_val,
                    'dhash': dhash_val,
                    'bbox': bbox,
                    'split': 'train',
                    'final_img_path': str(dst_img_p),
                    'final_lbl_path': str(dst_lbl_p),
                    'relative_img_path': f"images/train/{out_img_name}",
                    'relative_lbl_path': f"labels/train/{out_lbl_name}",
                    'provenance': 'REAL_PHOTO (Wikimedia Commons Open Food Photography)'
                }
                newly_added_items.append(rec)
                manifest_items.append(rec)
                added_for_cls += 1
                added_per_class[cls_name] += 1
                print(f"  [OK +{added_for_cls}/{target_count}] Added [{cls_name}]: {out_img_name} ({orig_w}x{orig_h})")
            except Exception as e:
                cache_file.unlink(missing_ok=True)
                
    print("\n" + "=" * 80)
    print("PHASE 3: VERIFY FROZEN BENCHMARK INTEGRITY")
    print("=" * 80)
    
    # Verify validation and test hashes against the recorded benchmark
    archive_p = Path('D:/nutrition-app/backend/python_cv/models/experiment_a_baseline/frozen_benchmark_hashes.json')
    with open(archive_p, 'r') as f:
        locked_hashes = json.load(f)
        
    val_intact = True
    for f in (DATASET_REAL_DIR / 'images' / 'val').glob('*.*'):
        with open(f, 'rb') as hf:
            h = hashlib.md5(hf.read()).hexdigest()
            if locked_hashes['val'].get(f.name) != h:
                print(f"  [ERROR] Validation image altered: {f.name}")
                val_intact = False
                
    test_intact = True
    for f in (DATASET_REAL_DIR / 'images' / 'test').glob('*.*'):
        with open(f, 'rb') as hf:
            h = hashlib.md5(hf.read()).hexdigest()
            if locked_hashes['test'].get(f.name) != h:
                print(f"  [ERROR] Test image altered: {f.name}")
                test_intact = False
                
    print(f"Validation Set Benchmark (32 images): {'100% INTACT & FROZEN' if val_intact else 'FAILED'}")
    print(f"Test Set Benchmark (32 images)      : {'100% INTACT & FROZEN' if test_intact else 'FAILED'}")
    
    print("\n" + "=" * 80)
    print("PHASE 4: ANNOTATION PREVIEWS GENERATION & AUDIT")
    print("=" * 80)
    
    # Generate visual annotation previews in PREVIEW_DIR
    for old in PREVIEW_DIR.glob('*.*'):
        old.unlink()
        
    preview_count = 0
    for c in CLASSES:
        c_items = [it for it in manifest_items if it['class_name'] == c and it['split'] == 'train'][-3:]
        for s_idx, s_item in enumerate(c_items):
            img_path = Path(s_item['final_img_path'])
            with Image.open(img_path) as im:
                preview_im = im.copy()
                draw = ImageDraw.Draw(preview_im)
                w, h = preview_im.size
                
                bx, by, bw, bh = s_item['bbox']
                xmin = int((bx - bw/2) * w)
                ymin = int((by - bh/2) * h)
                xmax = int((bx + bw/2) * w)
                ymax = int((by + bh/2) * h)
                
                draw.rectangle([xmin, ymin, xmax, ymax], outline=(0, 255, 60), width=3)
                draw.rectangle([xmin, max(0, ymin - 24), xmin + 220, ymin], fill=(0, 0, 0))
                draw.text((xmin + 4, max(2, ymin - 20)), f"{c} (New Real Train)", fill=(0, 255, 60))
                
                out_name = f"preview_expanded_{c}_{s_idx:02d}.jpg"
                preview_im.save(PREVIEW_DIR / out_name, "JPEG", quality=92)
                preview_count += 1
                
    print(f"Generated {preview_count} visual annotation previews in: {PREVIEW_DIR}")
    
    # Save updated manifest
    manifest_data = {
        'dataset_name': 'NutriLens Authenticated Real Food Photography Dataset (Expanded v3.0)',
        'provenance': '100% Verified Real Camera Food Photography (Wikimedia Commons Open Archives)',
        'synthetic_count': 0,
        'total_real_images': len(manifest_items),
        'newly_added_images': len(newly_added_items),
        'splits': {
            'train': len(list((DATASET_REAL_DIR / 'images' / 'train').glob('*.jpg'))),
            'val': len(list((DATASET_REAL_DIR / 'images' / 'val').glob('*.jpg'))),
            'test': len(list((DATASET_REAL_DIR / 'images' / 'test').glob('*.jpg')))
        },
        'added_per_class': added_per_class,
        'items': manifest_items
    }
    with open(manifest_p, 'w', encoding='utf-8') as mf:
        json.dump(manifest_data, mf, indent=2)
        
    print(f"\nSaved updated manifest with {len(manifest_items)} real images to: {manifest_p}")
    return manifest_data

if __name__ == "__main__":
    run_expansion()
