import sys
import json
from pathlib import Path

import cv2
import numpy as np
from shapely.geometry import Point, Polygon
from ultralytics import YOLO

HERE = Path(__file__).parent
model = YOLO(str(HERE / "yolo11m-obb.pt"))
VEHICLES = {"small vehicle", "large vehicle"}

# Corners of each row of parking spots, in pixels (measure in Paint).
# Images not listed here count every vehicle.
ZONES = {
    "testimg5.png": [
        ("zone1", Polygon([(30, 85), (1065, 85), (1065, 330), (30, 330)])),
        ("zone2", Polygon([(30, 480), (1065, 480), (1065, 600), (30, 600)])),
    ],
}


def count_available(image_path, total_spaces, min_conf=0.15, save=False):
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
TILE = 2048     # tiled mode: YOLO looks at 1024 px pieces so tiny cars in zoomed-out images show up
OVERLAP = 256
IMGSZ = 1024   # pieces overlap so a car on an edge is seen whole in one of them
EDGE = 4        # a box touching an inner tile edge is a cut-off car; the next tile sees it whole
MIN_CONF = 0.15  # YOLO confidence threshold for counting a car
MARGIN = 150     # extra pixels kept around zone
TILE_ABOVE = 2048 # baseline for tiling, anything wider is auto tiled


def load_lot(lot_key):
    lots = json.loads(DIRECTORY.read_text())
    return lots.get(lot_key)


def pick_snapshot(lot, image_name):
    """Ryan's lots have one "image" or a list of "images" (same angle, different years).
    Use the entry with the same file name if there is one, otherwise the first."""
    snaps = lot.get("images") or [{"file": lot.get("image")}]
    snaps = [s if isinstance(s, dict) else {"file": s} for s in snaps]
    return next((s for s in snaps if s.get("file") == image_name), snaps[0])


def order_corners(corners, direction="horizontal"):
    """Put 4 corners in TL, TR, BR, BL order (same as draw_zones.py)."""
    if direction == "vertical":
        pts = sorted(corners, key=lambda p: p[0])
        left = sorted(pts[:2], key=lambda p: p[1])
        right = sorted(pts[2:], key=lambda p: p[1])
        return [left[0], right[0], right[1], left[1]]
    pts = sorted(corners, key=lambda p: p[1])
    top = sorted(pts[:2], key=lambda p: p[0])
    bottom = sorted(pts[2:], key=lambda p: p[0])
    return [top[0], top[1], bottom[1], bottom[0]]

def lerp(p,q, f):
    return (p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)

def spot_polygons(lot, snap):
    """Every parking spot as a Polygon, skipped spots left out (same math as draw_zones.py).
    Rows with "direction": "vertical" stack spots top to bottom; no direction = horizontal."""
    spots = []
    dx, dy = snap.get("offset", [0, 0])
    for row in snap.get("rows", lot["rows"]):
        direction = row.get("direction", "horizontal")
        rdx, rdy = row.get("offset", [0, 0])
        tl, tr, br, bl = [(x + dx + rdx, y + dy + rdy)
                          for x, y in order_corners(row["corners"], direction)]
        n = row["spots"]
        skip = set(row.get("skip", []))
        for i in range(n):
            if i in skip:
                continue
            a, b = i / n, (i + 1) / n
            if direction == "vertical":
                pts = [lerp(tl, bl, a), lerp(tr, br, a), lerp(tr, br, b), lerp(tl, bl, b)]
            else:
                pts = [lerp(tl, tr, a), lerp(tl, tr, b), lerp(bl, br, b), lerp(bl, br, a)]
            spots.append(Polygon(pts))
    return spots


def detect_cars(img, tiled=False, min_conf=0.15):
    """Return (center_x, center_y) of every vehicle YOLO finds.
    tiled=False: one pass on the whole image (good when cars look big, e.g. P16).
    tiled=True:  overlapping 1024 px pieces (needed for zoomed-out lots with tiny cars, e.g. P20)."""
    if not tiled:
        r = model(img, conf=min_conf, max_det=2000, verbose=False)[0]
        return [(cx, cy) for (cx, cy, w, h, a), c in zip(r.obb.xywhr.tolist(), r.obb.cls)
                if r.names[int(c)] in VEHICLES]

    H, W = img.shape[:2]
    step = TILE - OVERLAP
    tiles, offsets = [], []
    for y in range(0, max(H - OVERLAP, 1), step):
        for x in range(0, max(W - OVERLAP, 1), step):
            tiles.append(img[y:y + TILE, x:x + TILE])
            offsets.append((x, y))

        cars =[]
        for i in range(0, len(tiles), 8):
            results = model(tiles[i:i +8], imgsz= IMGSZ,conf=min_conf, verbose=False)
            for r, (ox, oy) in zip(results, offsets[i:i +8]):
                th, tw = r.orig_img.shape[:2]
                for (cx, cy, w, h, a), corners, c in zip(r.obb.xywhr.tolist(), r.obb.xyxyxyxy.tolist(), r.obb.cls):
                    if r.names[int(c)] not in VEHICLES:
                        continue
                    xs = [p[0] for p in corners]
                    ys = [p[1] for p in corners] 
                    """Skip the half cars here that are cut off by the tile edge; the next tile sees them whole."""
                    if ((min(xs) < EDGE and ox > 0) or (min(ys) < EDGE and oy > 0) or (max(xs) > tw - EDGE and ox + tw < W) or (max(ys) > th - EDGE and oy + th < H)):
                        continue
                    cars.append((cx + ox, cy + oy))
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
    H, W = img.shape[:2]

    spots = spot_polygons(lot, pick_snapshot(lot, Path(image_path).name))

    """Only look at the part of the image the zpones cover (faster ignores other cars, streets)"""
    xs = [x for s in spots for x, _ in s.exterior.coords]
    ys = [y for s in spots for _, y in s.exterior.coords]
    x1, y1 = max(0, int(min(xs))- MARGIN), max(0, int(min(ys))- MARGIN)
    x2, y2 = min(W, int(max(xs))+ MARGIN), min(H, int(max(ys))+ MARGIN)
    crop = img[y1:y2, x1:x2]

    tiled = lot.get("tiled", W > TILE_ABOVE)
    cars = [(cx + x1, cy + y1) for cx, cy in detect_cars(crop, tiled=tiled)]
    print(f"YOLO found {len(cars)} vehicles {'tiled' if tiled else 'one pass'})")

    """A spot is taken if a detected car's center is inside it."""
    """(Duplicate detections from overlapping tiles land in the same spot, so they count once.)"""
    taken = [any(spot.contains(Point(cx, cy)) for cx, cy in cars) for spot in spots]

    """Check image: green = open spot, red = taken spot, white dot = car center"""
    thick = max(2, W // 1500)
    for spot, is_taken in zip(spots, taken):
        color = (0, 0, 255) if is_taken else (0, 200, 0)
        cv2.polylines(img, [np.array(spot.exterior.coords, np.int32)], True, color, thick)
    for cx, cy in cars:
        cv2.circle(img, (int(cx), int(cy)), 25, (255, 0, 255), -1)
    out = HERE / f"zone_check_{Path(image_path).stem}.png"
    cv2.imwrite(str(out), img)
    print ("Saved", out)

    total = len(spots)
    occupied = sum(taken)
    available = total - occupied
    return {"lot": lot_key, "cars": occupied, "available": available, "total_spaces": total,
            "percent_open": round(available / total * 100, 1) if total else 0}


if __name__ == "__main__":
    """ python processor_v2.py student_p15_1.jpg P15 -> shows a real lot from lot_directory.json"""
    name = sys.argv[1] if len(sys.argv) > 1 else "testimg5.png"
    arg = sys.argv[2] if len(sys.argv) > 2 else "107"
    if arg.isdigit():
        print(count_available(HERE / "images" / name, int(arg), save=True))
    else:
        print(count_lot(HERE / "images" / name, arg))