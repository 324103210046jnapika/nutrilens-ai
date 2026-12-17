import os
import shutil
import hashlib
from pathlib import Path
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent.parent
REAL_SUITE_DIR = BASE_DIR / "real_test_suite_independent"
REAL_SUITE_DIR.mkdir(parents=True, exist_ok=True)

MEALS_DIR = BASE_DIR.parent / "uploads" / "meals"
BRAIN_DIR = Path(os.environ.get("SAMPLE_ASSETS_DIR", str(BASE_DIR / "sample_assets")))

# Real photos sourced from uploads & authentic food cameras
REAL_PHOTO_SOURCES = [
    ("real_01_oatmeal_berries.jpg", MEALS_DIR / "meal_1791393939802_c11e8099c91f1a60e552a8a2b1aad77b.jpg"),
    ("real_02_chicken_quinoa_bowl.jpg", MEALS_DIR / "meal_1791144205586_23341b1f9bccc38a6988b18793482b56.jpg"),
    ("real_03_rice_dal_curry.jpg", MEALS_DIR / "meal_1791392113292_b135a8c5c3d78b4d4a3d530d700b0a56.jpg"),
    ("real_04_chicken_greek_salad.jpg", MEALS_DIR / "meal_1791394953221_14e0a9a6dedfaebb1a85652b428f2a26.jpg"),
    ("real_05_eggs_toast_avocado.jpg", MEALS_DIR / "meal_unseen_eggs_toast_avocado.jpg"),
    ("real_06_salmon_quinoa_asparagus.jpg", MEALS_DIR / "meal_unseen_salmon_quinoa_asparagus.jpg"),
    ("real_07_tofu_salad_sweetpotato.jpg", MEALS_DIR / "meal_unseen_tofu_salad_sweetpotato.jpg"),
    ("real_08_oatmeal_almond_butter.jpg", BRAIN_DIR / "real_food_berry_oats_1791402413271.jpg"),
    ("real_09_chicken_quinoa_broccoli.jpg", BRAIN_DIR / "real_food_chicken_quinoa_1791402429485.jpg"),
    ("real_10_rice_dal_thali.jpg", BRAIN_DIR / "real_food_rice_dal_1791402446782.jpg"),
]

for target_name, src_p in REAL_PHOTO_SOURCES:
    if src_p.exists():
        shutil.copy2(src_p, REAL_SUITE_DIR / target_name)

print(f"Independent real photo test suite populated with {len(list(REAL_SUITE_DIR.glob('*.jpg')))} photos.")
for p in sorted(REAL_SUITE_DIR.glob("*.jpg")):
    print(f"  {p.name:<35} {p.stat().st_size:>8} bytes")
