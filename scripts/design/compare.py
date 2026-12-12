"""Reference vs implementation at 1672x941: global + per-region SSIM (grayscale,
Gaussian window, Wang et al. 2004), side-by-side, 50% overlay and diff heatmap.
No masks; the numbers are reported as measured.
Usage: python scripts/design/compare.py <after.png> <outdir>"""
import json, os, sys
import cv2, numpy as np
REF = "design/reference/AIFekr-Design.png"
REGIONS = {"left_rail": (0, 0, 277, 941), "greeting": (322, 60, 900, 170), "core": (596, 150, 1076, 350),
           "composer": (348, 340, 1270, 500), "chips": (348, 505, 1270, 565), "carousel": (300, 600, 1330, 900),
           "right_panels": (1330, 90, 1672, 941), "header": (1418, 0, 1672, 75)}
def ssim(a, b):
    a, b = a.astype(np.float64), b.astype(np.float64)
    C1, C2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    g = lambda x: cv2.GaussianBlur(x, (11, 11), 1.5)
    ma, mb = g(a), g(b)
    va, vb, cov = g(a * a) - ma ** 2, g(b * b) - mb ** 2, g(a * b) - ma * mb
    m = ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma ** 2 + mb ** 2 + C1) * (va + vb + C2))
    return float(m.mean())
after, out = sys.argv[1], sys.argv[2]
r, a = cv2.imread(REF), cv2.imread(after)
a = cv2.resize(a, (r.shape[1], r.shape[0])) if a.shape != r.shape else a
gr, ga = cv2.cvtColor(r, cv2.COLOR_BGR2GRAY), cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)
res = {"global": round(ssim(gr, ga), 4)}
for k, (x0, y0, x1, y1) in REGIONS.items():
    res[k] = round(ssim(gr[y0:y1, x0:x1], ga[y0:y1, x0:x1]), 4)
os.makedirs(out, exist_ok=True)
base = os.path.splitext(os.path.basename(after))[0]
cv2.imwrite(f"{out}/{base}-side.jpg", np.hstack([r, a]), [cv2.IMWRITE_JPEG_QUALITY, 80])
cv2.imwrite(f"{out}/{base}-overlay.jpg", cv2.addWeighted(r, .5, a, .5, 0), [cv2.IMWRITE_JPEG_QUALITY, 80])
d = cv2.absdiff(r, a).max(axis=2)
cv2.imwrite(f"{out}/{base}-heat.jpg", cv2.applyColorMap(cv2.GaussianBlur(d, (0, 0), 3), cv2.COLORMAP_JET), [cv2.IMWRITE_JPEG_QUALITY, 80])
json.dump(res, open(f"{out}/{base}-ssim.json", "w"), indent=1)
print(json.dumps(res))
