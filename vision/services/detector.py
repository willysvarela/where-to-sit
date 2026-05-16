import numpy as np
from ultralytics import YOLO

# COCO class IDs
PERSON_CLASS = 0
CHAIR_CLASS = 56

_model: YOLO | None = None


def get_model() -> YOLO:
    global _model
    if _model is None:
        _model = YOLO("yolov8n.pt")
    return _model


def detect_persons(frame: np.ndarray, confidence_threshold: float) -> list[dict]:
    model = get_model()
    results = model(frame, classes=[PERSON_CLASS], conf=confidence_threshold, verbose=False)
    boxes = []
    for r in results:
        for box in r.boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            boxes.append({
                "x": x1,
                "y": y1,
                "width": x2 - x1,
                "height": y2 - y1,
                "confidence": float(box.conf[0]),
            })
    return boxes


def detect_chairs(frame: np.ndarray) -> list[dict]:
    model = get_model()
    results = model(frame, classes=[CHAIR_CLASS], conf=0.3, verbose=False)
    boxes = []
    for r in results:
        for box in r.boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            boxes.append({
                "x": x1,
                "y": y1,
                "width": x2 - x1,
                "height": y2 - y1,
                "confidence": float(box.conf[0]),
            })
    return boxes


def compute_iou(seat: dict, person: dict) -> float:
    sx1, sy1 = seat["x"], seat["y"]
    sx2, sy2 = seat["x"] + seat["width"], seat["y"] + seat["height"]
    px1, py1 = person["x"], person["y"]
    px2, py2 = person["x"] + person["width"], person["y"] + person["height"]

    ix1 = max(sx1, px1)
    iy1 = max(sy1, py1)
    ix2 = min(sx2, px2)
    iy2 = min(sy2, py2)

    inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
    if inter == 0:
        return 0.0

    seat_area = seat["width"] * seat["height"]
    person_area = person["width"] * person["height"]
    union = seat_area + person_area - inter
    return inter / union if union > 0 else 0.0


def is_seat_occupied(seat: dict, persons: list[dict], iou_threshold: float = 0.15) -> bool:
    # Lower IoU threshold because a person sitting overlaps seat only partially
    for person in persons:
        if compute_iou(seat, person) >= iou_threshold:
            return True
        # Also check if person center is within seat bounds
        pcx = person["x"] + person["width"] / 2
        pcy = person["y"] + person["height"] / 2
        if (seat["x"] <= pcx <= seat["x"] + seat["width"] and
                seat["y"] <= pcy <= seat["y"] + seat["height"]):
            return True
    return False
