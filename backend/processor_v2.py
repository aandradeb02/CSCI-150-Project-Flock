import sys
import json
from pathlib import Path

import cv2
import numpy as np
from shapely.geometry import Point, Polygon
from ultralytics import YOLO

HERE = Path(__file__).parent
model = YOLO(str(HERE / "yolo11s-obb.pt"))
VEHICLES = {"small vehicle", "large vehicle"}

# Corners of each row of parking spots, in pixels (measure in Paint).
# Images not listed here count every vehicle.
ZONES = {
    "testimg5.png": [
        ("zone1", Polygon([(30, 85), (1065, 85), (1065, 330), (30, 330)])),
        ("zone2", Polygon([(30, 480), (1065, 480), (1065, 600), (30, 600)])),
    ],
}


def count_available(image_path, total_spaces, min_conf=0.4, save=False):
    r = model(str(image_path), verbose=False, save=save)[0]
    print("YOLO found", len(r.obb), "objects")
    zones = ZONES.get(Path(image_path).name, [])

    img = r.orig_img.copy()
    for name, poly in zones:
        cv2.polylines(img, [np.array(poly.exterior.coords, np.int32)], True, (255, 0, 0), 2)

    cars = 0
    for (cx, cy, w, h, angle), corners, c, conf in zip(
            r.obb.xywhr.tolist(), r.obb.xyxyxyxy.tolist(), r.obb.cls, r.obb.conf):
        if r.names[int(c)] not in VEHICLES or conf < min_conf:
            continue
        counted = not zones or any(poly.contains(Point(cx, cy)) for name, poly in zones)
        color = (0, 200, 0) if counted else (0, 0, 255)  # green = counted, red = skipped
        cv2.polylines(img, [np.array(corners, np.int32)], True, color, 2)
        if counted:
            cars += 1

    out = HERE / f"zone_check_{Path(image_path).stem}.png"
    cv2.imwrite(str(out), img)
    print("Saved", out)

    available = max(total_spaces - cars, 0)
    return {"cars": cars, "available": available,
            "percent_open": round(available / total_spaces * 100, 1)}


# ---------------------------------------------------------------------------
# Lot-directory version: zones and spot counts come from lot_directory.json
# ---------------------------------------------------------------------------
DIRECTORY = HERE / "lot_directory.json"
TILE = 1024     # tiled mode: YOLO looks at 1024 px pieces so tiny cars in zoomed-out images show up
OVERLAP = 128   # pieces overlap so a car on an edge is seen whole in one of them


def load_lot(lot_key):
    lots = json.loads(DIRECTORY.read_text())
    return lots.get(lot_key)


def pick_snapshot(lot, image_name):
    """Ryan's lots have one "image" or a list of "images" (same angle, different years).
    Use the entry with the same file name if there is one, otherwise the first."""
    snaps = lot.get("images") or [{"file": lot.get("image")}]
    snaps = [s if isinstance(s, dict) else {"file": s} for s in snaps]
    return next((s for s in snaps if s.get("file") == image_name), snaps[0])


def order_corners(corners):
    """Put 4 corners in TL, TR, BR, BL order (same as draw_zones.py)."""
    pts = sorted(corners, key=lambda p: p[1])
    top = sorted(pts[:2], key=lambda p: p[0])
    bottom = sorted(pts[2:], key=lambda p: p[0])
    return [top[0], top[1], bottom[1], bottom[0]]


def spot_polygons(lot, snap):
    """Every parking spot as a Polygon, skipped spots left out (same math as draw_zones.py)."""
    spots = []
    dx, dy = snap.get("offset", [0, 0])
    for row in snap.get("rows", lot["rows"]):
        rdx, rdy = row.get("offset", [0, 0])
        tl, tr, br, bl = [(x + dx + rdx, y + dy + rdy) for x, y in order_corners(row["corners"])]
        n = row["spots"]
        for i in range(n):
            if i in row.get("skip", []):
                continue
            a, b = i / n, (i + 1) / n
            spots.append(Polygon([
                (tl[0] + (tr[0] - tl[0]) * a, tl[1] + (tr[1] - tl[1]) * a),
                (tl[0] + (tr[0] - tl[0]) * b, tl[1] + (tr[1] - tl[1]) * b),
                (bl[0] + (br[0] - bl[0]) * b, bl[1] + (br[1] - bl[1]) * b),
                (bl[0] + (br[0] - bl[0]) * a, bl[1] + (br[1] - bl[1]) * a),
            ]))
    return spots


def detect_cars(img, tiled=False, min_conf=0.25):
    """Return (center_x, center_y) of every vehicle YOLO finds.
    tiled=False: one pass on the whole image (good when cars look big, e.g. P16).
    tiled=True:  overlapping 1024 px pieces (needed for zoomed-out lots with tiny cars, e.g. P20)."""
    if not tiled:
        r = model(img, conf=min_conf, max_det=2000, verbose=False)[0]
        return [(cx, cy) for (cx, cy, w, h, a), c in zip(r.obb.xywhr.tolist(), r.obb.cls)
                if r.names[int(c)] in VEHICLES]

    H, W = img.shape[:2]
    step = TILE - OVERLAP
    cars = []
    for y in range(0, max(H - OVERLAP, 1), step):
        for x in range(0, max(W - OVERLAP, 1), step):
            r = model(img[y:y + TILE, x:x + TILE], imgsz=TILE, conf=min_conf, verbose=False)[0]
            for (cx, cy, w, h, a), c in zip(r.obb.xywhr.tolist(), r.obb.cls):
                if r.names[int(c)] in VEHICLES:
                    cars.append((cx + x, cy + y))
    return cars


def count_lot(image_path, lot_key):
    """Count open spots in one lot image using the rows mapped in lot_directory.json."""
    lot = load_lot(lot_key)
    if lot is None:
        raise ValueError(f"{lot_key} is not in lot_directory.json")
    if any(len(row["corners"]) != 4 or any(len(c) != 2 for c in row["corners"]) for row in lot["rows"]):
        raise ValueError(f"{lot_key} doesn't have its row corners filled in yet in lot_directory.json")

    img = cv2.imread(str(image_path))
    if img is None:
        raise ValueError("Could not read the image file")

    spots = spot_polygons(lot, pick_snapshot(lot, Path(image_path).name))
    cars = detect_cars(img, tiled=lot.get("tiled", False))

    # A spot is taken if a detected car's center is inside it.
    # (Duplicate detections from overlapping tiles land in the same spot, so they count once.)
    taken = [any(spot.contains(Point(cx, cy)) for cx, cy in cars) for spot in spots]

    # Check image: green = open spot, red = taken spot
    for spot, is_taken in zip(spots, taken):
        color = (0, 0, 255) if is_taken else (0, 200, 0)
        cv2.polylines(img, [np.array(spot.exterior.coords, np.int32)], True, color, 3)
    cv2.imwrite(str(HERE / f"zone_check_{Path(image_path).stem}.png"), img)

    total = len(spots)
    occupied = sum(taken)
    available = total - occupied
    return {"lot": lot_key, "cars": occupied, "available": available, "total_spaces": total,
            "percent_open": round(available / total * 100, 1) if total else 0}


if __name__ == "__main__":
    name = sys.argv[1] if len(sys.argv) > 1 else "testimg5.png"
    total_spaces = int(sys.argv[2]) if len(sys.argv) > 2 else 107
    print(count_available(HERE / "images" / name, total_spaces, save=True))