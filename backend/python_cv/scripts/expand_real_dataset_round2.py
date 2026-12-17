"""
NutriLens AI - Real Dataset Deep Expansion (Round 2)
Focuses specifically on lagging and priority classes:
almond_butter, quinoa, dal, salmon, asparagus, chicken, tofu, salad, sweet_potato, rice, bread.
Queries broad culinary and recipe categories on Wikimedia Commons.
Strictly preserves the 32 val / 32 test frozen benchmark.
Strictly isolates protected application photos and enforces exact/perceptual deduplication.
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
from PIL import Image, ImageOps, ImageDraw
import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_REAL_DIR = BASE_DIR / "dataset_real"
CACHE_DIR = BASE_DIR / "real_food_cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
MEALS_DIR = BASE_DIR.parent / "uploads" / "meals"
PREVIEW_DIR = DATASET_REAL_DIR / "annotation_preview"
PREVIEW_DIR.mkdir(parents=True, exist_ok=True)

CLASSES = [
    "oatmeal", "berries", "almond_butter", "chicken",
    "rice", "broccoli", "dal", "egg",
    "salmon", "avocado", "bread", "quinoa",
    "asparagus", "salad", "tofu", "sweet_potato"
]

CLASS_MAP = {name: idx for idx, name in enumerate(CLASSES)}

TARGETS = {
    "almond_butter": 15,
    "quinoa": 15,
    "dal": 12,
    "salmon": 14,
    "asparagus": 14,
    "chicken": 10,
    "tofu": 12,
    "salad": 12,
    "sweet_potato": 8,
    "rice": 8,
    "bread": 6,
    "berries": 6,
    "broccoli": 6,
    "avocado": 6,
    "oatmeal": 6,
    "egg": 6
}

ROUND2_QUERIES = {
    "almond_butter": [
        "peanut butter toast", "nut butter spread", "peanut butter sandwich",
        "almond butter jar", "peanut butter on bread", "butter spread toast",
        "spoon of peanut butter", "nut butter toast"
    ],
    "quinoa": [
        "quinoa bowl food", "quinoa salad dish", "cooked quinoa plate",
        "quinoa pilaf", "grain salad quinoa", "red quinoa bowl",
        "quinoa meal lunch", "tricolor quinoa food"
    ],
    "dal": [
        "lentil soup bowl", "dal curry indian food", "sambar bowl",
        "dal tadka dish", "chana masala bowl", "yellow dal soup",
        "indian lentil stew", "dal bhat tarkari"
    ],
    "salmon": [
        "salmon fillet plate", "cooked salmon dish", "grilled salmon fish",
        "salmon steak dinner", "baked salmon meal", "pan seared salmon",
        "salmon dinner plate", "smoked salmon platter"
    ],
    "asparagus": [
        "asparagus dish food", "green asparagus spears", "roasted asparagus plate",
        "grilled asparagus vegetable", "cooked asparagus food", "asparagus side dish",
        "steamed asparagus plate"
    ],
    "chicken": [
        "grilled chicken breast food", "roasted chicken fillet", "chicken breast dish",
        "pan seared chicken", "cooked chicken meal", "chicken fillet dinner"
    ],
    "tofu": [
        "tofu dish food", "fried tofu plate", "tofu cubes dish",
        "cooked tofu meal", "tofu salad bowl", "tofu stir fry",
        "tofu lunch plate"
    ],
    "salad": [
        "salad bowl food", "green salad plate", "caesar salad dish",
        "greek salad food", "garden salad restaurant", "fresh mixed salad"
    ],
    "sweet_potato": [
        "roasted sweet potato food", "baked sweet potato plate", "sweet potato wedges",
        "sweet potato fries food", "cooked sweet potato dish"
    ],
    "rice": [
        "cooked rice bowl", "steamed white rice", "brown rice bowl food",
        "fried rice plate food", "basmati rice dish"
    ],
    "bread": [
        "sourdough bread sliced", "toast slice plate", "artisan bread loaf",
        "whole wheat bread slices"
    ],
    "berries": [
        "blueberries bowl fresh", "fresh strawberries bowl", "mixed berries plate"
    ],
    "broccoli": [
        "steamed broccoli florets", "cooked broccoli dish", "roasted broccoli plate"
    ],
    "avocado": [
        "avocado sliced plate", "avocado salad bowl", "avocado halves food"
    ],
    "oatmeal": [
        "porridge bowl breakfast", "oatmeal bowl berries", "cooked oatmeal breakfast"
    ],
    "egg": [
        "fried egg plate breakfast", "scrambled eggs dish", "boiled eggs sliced"
    ]
}

HEADERS = {
    'User-Agent': 'NutriLensAI-DeepResearch/2.0 (contact: real-food@nutrilens.ai)'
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

def search_wikimedia(query, limit=12):
    params = {
        'action': 'query',
        'format': 'json',
        'generator': 'search',
        'gsrnamespace': '6',
        'gsrsearch': f"filetype:bitmap {query}",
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
    except Exception:
        return []

def run_round2():
    print("=" * 80)
    print("NUTRILENS AI - REAL FOOD DATASET DEEP EXPANSION (ROUND 2)")
    print("=" * 80)
    
    # Load protected app hashes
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
                
    # Load existing images
    existing_hashes = set()
    existing_dhashes = []
    for split in ['train', 'val', 'test']:
        for img_p in (DATASET_REAL_DIR / 'images' / split).glob('*.*'):
            with open(img_p, 'rb') as f:
                raw = f.read()
                existing_hashes.add(hashlib.md5(raw).hexdigest())
                existing_hashes.add(hashlib.sha256(raw).hexdigest())
            with Image.open(img_p) as im:
                existing_dhashes.append(calculate_dhash(im))
                
    print(f"Registered {len(existing_hashes)//2} existing dataset images.")
    
    train_dir = DATASET_REAL_DIR / 'images' / 'train'
    train_lbl_dir = DATASET_REAL_DIR / 'labels' / 'train'
    
    manifest_p = DATASET_REAL_DIR / "real_food_manifest.json"
    with open(manifest_p, 'r', encoding='utf-8') as f:
        manifest_data = json.load(f)
        manifest_items = manifest_data.get('items', [])
        
    newly_added = []
    added_counts = {c: 0 for c in CLASSES}
    
    for cls_name, target_count in TARGETS.items():
        print(f"\n--- Expanding [{cls_name.upper()}]: Target +{target_count} real photos ---")
        queries = ROUND2_QUERIES.get(cls_name, [f"{cls_name} food dish"])
        
        candidates = []
        for q in queries:
            if len(candidates) >= target_count * 4:
                break
            res = search_wikimedia(q, limit=10)
            candidates.extend(res)
            time.sleep(0.3)
            
        unique_cands = []
        seen_urls = set()
        for c in candidates:
            if c['url'] not in seen_urls:
                seen_urls.add(c['url'])
                unique_cands.append(c)
                
        print(f"Found {len(unique_cands)} unique candidates.")
        
        added_for_cls = 0
        for cand in unique_cands:
            if added_for_cls >= target_count:
                break
                
            clean_title = re.sub(r'[^a-zA-Z0-9_\-]', '_', cand['title'])[:30]
            cache_file = CACHE_DIR / f"r2_{cls_name}_{added_for_cls:02d}_{clean_title}.jpg"
            
            try:
                encoded_url = urllib.parse.quote(cand['url'], safe=':/?#[]@!$&\'()*+,;=')
                req = urllib.request.Request(encoded_url, headers=HEADERS)
                with urllib.request.urlopen(req, timeout=12) as resp:
                    raw_bytes = resp.read()
                    
                md5_val = hashlib.md5(raw_bytes).hexdigest()
                sha256_val = hashlib.sha256(raw_bytes).hexdigest()
                
                if md5_val in protected_hashes or sha256_val in protected_hashes:
                    continue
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
                    
                    if any(hamming_distance(dhash_val, adh) <= 5 for adh in protected_dhashes):
                        cache_file.unlink(missing_ok=True)
                        continue
                    if any(hamming_distance(dhash_val, edh) <= 5 for edh in existing_dhashes):
                        cache_file.unlink(missing_ok=True)
                        continue
                        
                    bbox = calculate_food_bbox(img_rgb)
                    img_rgb.save(cache_file, 'JPEG', quality=94)
                    
                existing_hashes.add(md5_val)
                existing_hashes.add(sha256_val)
                existing_dhashes.append(dhash_val)
                
                cur_train_count = len(list(train_dir.glob('*.jpg')))
                out_img_name = f"real_train_{cur_train_count:04d}_{cls_name}.jpg"
                out_lbl_name = f"real_train_{cur_train_count:04d}_{cls_name}.txt"
                
                dst_img = train_dir / out_img_name
                dst_lbl = train_lbl_dir / out_lbl_name
                
                with open(cache_file, 'rb') as sf, open(dst_img, 'wb') as df:
                    df.write(sf.read())
                    
                cid = CLASS_MAP[cls_name]
                bx, by, bw, bh = bbox
                with open(dst_lbl, 'w', encoding='utf-8') as lf:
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
                    'final_img_path': str(dst_img),
                    'final_lbl_path': str(dst_lbl),
                    'relative_img_path': f"images/train/{out_img_name}",
                    'relative_lbl_path': f"labels/train/{out_lbl_name}",
                    'provenance': 'REAL_PHOTO (Wikimedia Commons Open Food Photography)'
                }
                newly_added.append(rec)
                manifest_items.append(rec)
                added_for_cls += 1
                added_counts[cls_name] += 1
                print(f"  [OK +{added_for_cls}/{target_count}] Added [{cls_name}]: {out_img_name} ({orig_w}x{orig_h})")
            except Exception:
                cache_file.unlink(missing_ok=True)
                
    # Update manifest
    manifest_data['items'] = manifest_items
    manifest_data['total_real_images'] = len(manifest_items)
    manifest_data['splits']['train'] = len(list(train_dir.glob('*.jpg')))
    
    with open(manifest_p, 'w', encoding='utf-8') as mf:
        json.dump(manifest_data, mf, indent=2)
        
    print(f"\n[DONE] Added {len(newly_added)} additional real food photos in Round 2.")
    print(f"Total Real Dataset: {len(manifest_items)} images (Train={manifest_data['splits']['train']}, Val={manifest_data['splits']['val']}, Test={manifest_data['splits']['test']})")
    return manifest_data

if __name__ == "__main__":
    run_round2()
