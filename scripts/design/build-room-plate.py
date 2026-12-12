"""Builds the Command Center's decorative room plate from the owner-supplied
concept (design/reference/AIFekr-Design.png, 1672x941). Every UI element
(text, composer, chips, cards, arrows, panels, header controls, the orb's
"AI" glyph) is masked and inpainted away, so the plate holds only decorative
scene art: room, skyline, orb sphere + orbit ring, pedestal. The left rail
(x < 277) is not part of the plate; it is rendered in CSS.

Usage: python scripts/design/build-room-plate.py
Writes public/command-center/room.webp (+ room-1280.webp) and
design/reference/plate-mask.png for review.
"""
import os
import sys

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REF = os.path.join(ROOT, "design", "reference", "AIFekr-Design.png")
OUT = os.path.join(ROOT, "public", "command-center")
RAIL = 277

# Native-pixel boxes (x0, y0, x1, y1) of foreground UI to remove.
UI = [
    (322, 88, 735, 170),     # greeting + subtitle
    (780, 210, 905, 310),    # "AI" glyph on the orb (live mark is drawn on top)
    (366, 336, 1302, 516),   # composer
    (384, 524, 1266, 586),   # suggestion chips + more
    (372, 600, 1278, 826),   # workspace cards
    (314, 668, 370, 724),    # previous arrow
    (1272, 668, 1328, 724),  # next arrow
    (1418, 6, 1668, 74),     # search / bell / profile
    (1346, 80, 1660, 812),   # agents + activity panels
]

ORB = (596, 120, 1076, 348)        # sphere + orbit ring (glyph already removed)
PEDESTAL = (300, 736, 1346, 941)   # glowing elliptical pedestal and floor reflection

def main():
    img = cv2.imread(REF, cv2.IMREAD_COLOR)
    if img is None or img.shape[:2] != (941, 1672):
        sys.exit("reference missing or wrong size")
    mask = np.zeros(img.shape[:2], np.uint8)
    for x0, y0, x1, y1 in UI:
        cv2.rectangle(mask, (x0, y0), (x1, y1), 255, -1)
    # Inpaint at half size (large regions), then upsample only the filled areas.
    small = cv2.resize(img, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    small_mask = cv2.resize(mask, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_NEAREST)
    filled = cv2.inpaint(small, small_mask, 9, cv2.INPAINT_TELEA)
    filled = cv2.resize(filled, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC)
    filled = cv2.GaussianBlur(filled, (0, 0), 6)
    soft = cv2.GaussianBlur(mask, (0, 0), 4).astype(np.float32)[..., None] / 255.0
    plate = (img * (1 - soft) + filled * soft).astype(np.uint8)
    os.makedirs(OUT, exist_ok=True)
    # Orb + orbit ring and the pedestal become their own transparent layers,
    # so the live layout can place them at any viewport size.
    def layer(name, x0, y0, x1, y1, alpha):
        rgba = cv2.cvtColor(plate[y0:y1, x0:x1], cv2.COLOR_BGR2BGRA)
        rgba[..., 3] = alpha(y1 - y0, x1 - x0)
        cv2.imwrite(os.path.join(OUT, name), rgba, [cv2.IMWRITE_WEBP_QUALITY, 85])
    def ellipse_alpha(h, w):
        yy, xx = np.mgrid[0:h, 0:w]
        d = ((xx - w / 2) / (w / 2)) ** 2 + ((yy - h * 0.62) / (h * 0.62)) ** 2
        return (np.clip((1.0 - d) / 0.35, 0, 1) * 255).astype(np.uint8)
    def fade_top(h, w):
        a = np.clip(np.arange(h) / 70.0, 0, 1)[:, None] * np.ones((1, w))
        side = np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / 60.0, 0, 1)[None, :]
        return (a * side * 255).astype(np.uint8)
    layer("orb.webp", *ORB, ellipse_alpha)
    layer("pedestal.webp", *PEDESTAL, fade_top)
    deco = np.zeros(mask.shape, np.uint8)
    for x0, y0, x1, y1 in (ORB, PEDESTAL):
        cv2.rectangle(deco, (x0, y0), (x1, y1), 255, -1)
    small = cv2.resize(plate, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    small_mask = cv2.resize(deco, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_NEAREST)
    filled = cv2.resize(cv2.inpaint(small, small_mask, 12, cv2.INPAINT_TELEA), (plate.shape[1], plate.shape[0]), interpolation=cv2.INTER_CUBIC)
    filled = cv2.GaussianBlur(filled, (0, 0), 10)
    soft = cv2.GaussianBlur(deco, (0, 0), 8).astype(np.float32)[..., None] / 255.0
    plate = (plate * (1 - soft) + filled * soft).astype(np.uint8)
    plate = plate[:, RAIL:]
    cv2.imwrite(os.path.join(OUT, "room.webp"), plate, [cv2.IMWRITE_WEBP_QUALITY, 82])
    half = cv2.resize(plate, None, fx=0.66, fy=0.66, interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(OUT, "room-1280.webp"), half, [cv2.IMWRITE_WEBP_QUALITY, 80])
    cv2.imwrite(os.path.join(ROOT, "design", "reference", "plate-mask.png"), mask)
    print("plate", plate.shape, "->", OUT)

if __name__ == "__main__":
    main()
