# draw_zones.py : check a lot's map before counting
# used to draw the corners of every row for lot_directory and so its accurate when the processor runs over the clean images
# Draws every row (blue), every spot (yellow) and skipped spots (red X)
# Rows can be "direction": "vertical"; no direction means horizontal.
# from lot_directory.json onto the lot's image. No YOLO needed.
#
# Run (from Backend):  python draw_zones.py S1          (every snapshot)
#                       python draw_zones.py S1 2021     (one snapshot)
# Saves zones_<lot>_<label>.png next to this script.

import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).parent
# Looks for the lot file and images in either place, so you don't have to edit this.
DIRECTORY = next((p for p in [HERE / "lot_directory.json",
                              HERE / "LOT_DIRECTORY" / "lot_directory.json"] if p.exists()),
                 HERE / "lot_directory.json")
IMAGES_DIRS = [HERE / "images", HERE]


def find_image(name):
    for folder in IMAGES_DIRS:
        if (folder / name).exists():
            return folder / name
    return IMAGES_DIRS[0] / name


def get_direction(row):
    """"horizontal" (stalls side by side, left to right) or "vertical"
    (stalls stacked, top to bottom). No "direction" in the JSON = horizontal."""
    return row.get("direction", "horizontal")


def order_corners(corners, direction="horizontal"):
    """Put 4 corners in TL, TR, BR, BL order, whatever order they were typed in."""
    if direction == "vertical":
        pts = sorted(corners, key=lambda p: p[0])      # sort by x
        left = sorted(pts[:2], key=lambda p: p[1])     # left two, top to bottom
        right = sorted(pts[2:], key=lambda p: p[1])    # right two, top to bottom
        return [left[0], right[0], right[1], left[1]]
    pts = sorted(corners, key=lambda p: p[1])          # sort by y
    top = sorted(pts[:2], key=lambda p: p[0])          # top two, left to right
    bottom = sorted(pts[2:], key=lambda p: p[0])       # bottom two, left to right
    return [top[0], top[1], bottom[1], bottom[0]]


def lerp(p, q, f):
    """The point f of the way from p to q (f=0 is p, f=1 is q)."""
    return (p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)


def split_row(row):
    """Yield (spot number, 4 corners) for every spot in a row, skipped ones too.
    Horizontal rows split the top and bottom edges (spots numbered left to right).
    Vertical rows split the left and right edges (spots numbered top to bottom).
    Works for slanted rows too."""
    direction = get_direction(row)
    tl, tr, br, bl = order_corners(row["corners"], direction)
    n = row["spots"]
    for i in range(n):
        a, b = i / n, (i + 1) / n
        if direction == "vertical":
            yield i, [lerp(tl, bl, a), lerp(tr, br, a), lerp(tr, br, b), lerp(tl, bl, b)]
        else:
            yield i, [lerp(tl, tr, a), lerp(tl, tr, b), lerp(bl, br, b), lerp(bl, br, a)]


def lot_images(lot):
    """Every snapshot of a lot as a list of {"file", "label", "offset"}.
    Works with the old single "image" and the new "images" list."""
    if "images" in lot:
        return lot["images"]
    return [{"file": lot["image"], "label": "1", "offset": lot.get("offset", [0, 0])}]


def shifted(corners, offset):
    dx, dy = offset
    return [[x + dx, y + dy] for x, y in corners]


lot_id = sys.argv[1] if len(sys.argv) > 1 else "T5"
want = sys.argv[2] if len(sys.argv) > 2 else None     # a label, or all images
lots = json.load(open(DIRECTORY))
lot = lots[lot_id]

for snap in lot_images(lot):
    if want and snap["label"] != want:
        continue
    path = find_image(snap["file"])
    img = cv2.imread(str(path))
    if img is None:
        print(f"Can't open {path}")
        continue
    offset = snap.get("offset", [0, 0])
    rows = snap.get("rows", lot["rows"])           # a snapshot can override rows

    thick = max(2, img.shape[1] // 1500)           # thicker lines on 8K images
    total = 0
    for row in rows:
        # image offset + this row's own offset (if it has one)
        rdx, rdy = row.get("offset", [0, 0])
        total_offset = [offset[0] + rdx, offset[1] + rdy]
        row = dict(row, corners=shifted(order_corners(row["corners"], get_direction(row)), total_offset))
        for i, corners in split_row(row):
            pts = np.array(corners, np.int32)
            if i in row.get("skip", []):
                cv2.line(img, tuple(pts[0]), tuple(pts[2]), (0, 0, 255), thick)
                cv2.line(img, tuple(pts[1]), tuple(pts[3]), (0, 0, 255), thick)
            else:
                cv2.polylines(img, [pts], True, (0, 255, 255), thick)
                total += 1
        cv2.polylines(img, [np.array(row["corners"], np.int32)], True, (255, 0, 0), thick * 2)
        x, y = row["corners"][0]
        cv2.putText(img, row["id"], (int(x), int(y) - 8), cv2.FONT_HERSHEY_SIMPLEX,
                    thick * 0.6, (255, 0, 0), thick)

    out = HERE / f"zones_{lot_id}_{snap['label']}.png"
    cv2.imwrite(str(out), img)
    print(f"{lot['name']} [{snap['label']}]: {len(rows)} rows, {total} spots, "
          f"image offset {offset} -> {out.name}")
    for row in rows:
        extras = []
        if get_direction(row) == "vertical":
            extras.append("vertical")
        if "offset" in row:
            extras.append(f"offset {row['offset']}")
        if extras:
            print(f"   {row['id']}: {', '.join(extras)}")
