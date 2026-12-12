# Visual comparison — reference vs implementation (1672×941)

Reference: `design/reference/AIFekr-Design.png` (sha256 c01408b3…5c98). Capture: `scripts/design/capture.mjs` (local preview, synthetic data, animations frozen). Metrics: `scripts/design/compare.py` (grayscale SSIM, 11px Gaussian window, no masks).

| Region | SSIM (en, final pass) |
|---|---|
| global | 0.602 |
| left_rail | 0.636 |
| greeting | 0.660 |
| core | 0.389 |
| composer | 0.559 |
| chips | 0.528 |
| carousel | 0.536 |
| right_panels | 0.634 |
| header | 0.620 |

**Target ≥ 0.90 is NOT met — fidelity is blocked**, mainly by these intentional or unavoidable differences:
- Data: real/synthetic text instead of the reference's "Sobhan", 124,000, fabricated agents with photos and green dots (not allowed in production).
- Brand mark: the reference's "AI" glyph is not an existing brand asset; the real ✦ AIFekr mark is used.
- Composer controls: no "+", globe, or "Deep Mode" (the chat API has no web search and the UI exposes no reasoning mode), so they are not shown rather than shown as fake buttons.
- Art: the room/orb/pedestal plate was inpainted from the reference (no image generator), so the areas behind the UI are blurred.
- Vertical rhythm: the carousel sits higher than in the reference (the floor below is empty).

Files: `*-side.jpg`, `*-overlay.jpg`, `*-heat.jpg`, `*-ssim.json`.
