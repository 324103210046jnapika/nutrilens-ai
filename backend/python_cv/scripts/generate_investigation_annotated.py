import os
import cv2
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from ultralytics import YOLO

def main():
    base_dir = Path(__file__).resolve().parent.parent
    model_path = base_dir / "models" / "best.pt"
    meals_dir = base_dir.parent / "uploads" / "meals"
    out_dir = base_dir / "validation_outputs" / "investigation_raw"
    out_dir.mkdir(parents=True, exist_ok=True)
    
    model = YOLO(str(model_path))
    class_names = model.names
    
    app_images = [
        ("app_image_1_oatmeal", meals_dir / "meal_1791393939802_c11e8099c91f1a60e552a8a2b1aad77b.jpg"),
        ("app_image_2_chicken_quinoa", meals_dir / "meal_1791144205586_23341b1f9bccc38a6988b18793482b56.jpg"),
        ("app_image_3_rice_dal", meals_dir / "meal_1791392113292_b135a8c5c3d78b4d4a3d530d700b0a56.jpg"),
    ]
    
    for prefix, img_p in app_images:
        print(f"\nProcessing {prefix}...")
        img = Image.open(img_p).convert("RGB")
        draw = ImageDraw.Draw(img)
        w, h = img.size
        
        # Raw detections at conf=0.01
        res = model.predict(source=str(img_p), conf=0.01, iou=0.45, verbose=False)[0]
        boxes = res.boxes
        
        print(f"Found {len(boxes)} raw boxes for {prefix}")
        for box in boxes:
            cid = int(box.cls[0].item())
            cname = class_names.get(cid, str(cid))
            conf = float(box.conf[0].item())
            xyxy = box.xyxy[0].tolist()
            
            x1, y1, x2, y2 = xyxy
            color = (0, 255, 0) if conf >= 0.20 else (255, 165, 0) if conf >= 0.05 else (255, 50, 50)
            draw.rectangle([x1, y1, x2, y2], outline=color, width=3)
            label_text = f"{cname}: {conf*100:.1f}%"
            draw.text((x1 + 4, max(0, y1 - 18)), label_text, fill=color)
            print(f"  {cname}: {conf:.3f} [{x1:.1f}, {y1:.1f}, {x2:.1f}, {y2:.1f}]")
            
        save_path = out_dir / f"{prefix}_raw_annotated.jpg"
        img.save(save_path, "JPEG", quality=90)
        print(f"Saved: {save_path}")

if __name__ == "__main__":
    main()
