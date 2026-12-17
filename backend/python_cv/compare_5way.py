import json
from pathlib import Path

BASE_DIR = Path('D:/nutrition-app/backend/python_cv')
exp_e_path = BASE_DIR / 'models/experiment_e_targeted_real/experiment_e_report.json'
exp_d_path = BASE_DIR / 'models/experiment_d_yolov8s/experiment_d_report.json'
exp_c_path = BASE_DIR / 'models/experiment_c_targeted_real/experiment_c_report.json'
exp_b_path = BASE_DIR / 'models/experiment_b_expanded_real/experiment_b_report.json'
exp_a_path = BASE_DIR / 'models/experiment_a_baseline/baseline_option_a_report.json'

with open(exp_e_path, 'r', encoding='utf-8') as f:
    e = json.load(f)
with open(exp_d_path, 'r', encoding='utf-8') as f:
    d = json.load(f)
with open(exp_c_path, 'r', encoding='utf-8') as f:
    c = json.load(f)
with open(exp_b_path, 'r', encoding='utf-8') as f:
    b = json.load(f)
with open(exp_a_path, 'r', encoding='utf-8') as f:
    a = json.load(f)

classes = [
    'oatmeal', 'berries', 'almond_butter', 'chicken',
    'rice', 'broccoli', 'dal', 'egg',
    'salmon', 'avocado', 'bread', 'quinoa',
    'asparagus', 'salad', 'tofu', 'sweet_potato'
]

print("=== 5-WAY OVERALL BENCHMARK COMPARISON ===")
print("Metric         | Exp A Baseline (n) | Exp B Expanded (n) | Exp C Targeted (n) | Exp D Scaled (s) | Exp E Expanded (s)")
print("---------------|--------------------|--------------------|--------------------|------------------|-------------------")
print(f"Architecture   | YOLOv8n (3.2M)     | YOLOv8n (3.2M)     | YOLOv8n (3.2M)     | YOLOv8s (11.2M)  | YOLOv8s (11.2M)")
print(f"Train Images   | 128                | 343                | 537                | 537              | 653")
print(f"mAP@50         | {a['test_metrics']['mAP50']:.4f}             | {b['test_metrics']['mAP50']:.4f}             | {c['test_metrics']['mAP50']:.4f}             | {d['test_metrics']['mAP50']:.4f}           | {e['test_metrics']['mAP50']:.4f}")
print(f"mAP@50-95      | {a['test_metrics']['mAP50_95']:.4f}             | {b['test_metrics']['mAP50_95']:.4f}             | {c['test_metrics']['mAP50_95']:.4f}             | {d['test_metrics']['mAP50_95']:.4f}           | {e['test_metrics']['mAP50_95']:.4f}")
print(f"Precision      | {a['test_metrics']['precision']:.4f}             | {b['test_metrics']['precision']:.4f}             | {c['test_metrics']['precision']:.4f}             | {d['test_metrics']['precision']:.4f}           | {e['test_metrics']['precision']:.4f}")
print(f"Recall         | {a['test_metrics']['recall']:.4f}             | {b['test_metrics']['recall']:.4f}             | {c['test_metrics']['recall']:.4f}             | {d['test_metrics']['recall']:.4f}           | {e['test_metrics']['recall']:.4f}")
print(f"Zero-Det (FN)  | {a['test_metrics']['false_negatives']} / 32             | {b['test_metrics']['false_negatives']} / 32              | {c['test_metrics']['false_negatives']} / 32              | {d['test_metrics']['false_negatives']} / 32            | {e['test_metrics']['false_negatives']} / 32")

print("\n=== PER-CLASS mAP@50 ACROSS EXPERIMENTS ===")
print("| Class | Exp A | Exp B | Exp C | Exp D | Exp E | Delta (E-D) | Delta (E-C) | Status in Exp E |")
print("|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---|")
for cls in classes:
    map_a = a.get('per_class_test_metrics', {}).get(cls, {}).get('mAP50', a.get('per_class_metrics', {}).get(cls, {}).get('mAP50', 0.0))
    map_b = b.get('per_class_test_metrics', {}).get(cls, {}).get('mAP50', 0.0)
    map_c = c.get('per_class_test_metrics', {}).get(cls, {}).get('mAP50', 0.0)
    map_d = d.get('per_class_test_metrics', {}).get(cls, {}).get('mAP50', 0.0)
    map_e = e.get('per_class_test_metrics', {}).get(cls, {}).get('mAP50', 0.0)
    prec_e = e.get('per_class_test_metrics', {}).get(cls, {}).get('precision', 0.0)
    rec_e = e.get('per_class_test_metrics', {}).get(cls, {}).get('recall', 0.0)
    status = "Mastered" if map_e >= 0.90 else ("Improved" if map_e > map_d and map_e > map_c else ("Mixed" if map_e > map_d else "Struggling"))
    print(f"| {cls:<13} | {map_a:.4f} | {map_b:.4f} | {map_c:.4f} | {map_d:.4f} | {map_e:.4f} | {map_e-map_d:+.4f} | {map_e-map_c:+.4f} | {status} |")

print("\n=== PER-CLASS RECALL & PRECISION IN EXPERIMENT E ===")
print("| Class | Exp C Rec | Exp D Rec | Exp E Rec | Exp E Prec | Exp E mAP50 |")
print("|:---|:---:|:---:|:---:|:---:|:---:|")
for cls in classes:
    rec_c = c.get('per_class_test_metrics', {}).get(cls, {}).get('recall', 0.0)
    rec_d = d.get('per_class_test_metrics', {}).get(cls, {}).get('recall', 0.0)
    rec_e = e.get('per_class_test_metrics', {}).get(cls, {}).get('recall', 0.0)
    prec_e = e.get('per_class_test_metrics', {}).get(cls, {}).get('precision', 0.0)
    map_e = e.get('per_class_test_metrics', {}).get(cls, {}).get('mAP50', 0.0)
    print(f"| {cls:<13} | {rec_c:.4f} | {rec_d:.4f} | {rec_e:.4f} | {prec_e:.4f} | {map_e:.4f} |")
