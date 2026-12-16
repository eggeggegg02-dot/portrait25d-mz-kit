#!/usr/bin/env python3
"""
Clean-room commercial-safe pixel chroma key, despill, RGB edge dilation,
and top-safe-padding verification tool for pixel-live2d-local-rig.

Dependencies: Pillow (MIT-CMU/HPND), NumPy (BSD-3-Clause).
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image


def is_chroma_pixel(r: np.ndarray, g: np.ndarray, b: np.ndarray, key: str, tol: int) -> np.ndarray:
    """Detect chroma background pixels (#00FF00 green or #FF00FF magenta)."""
    ri = r.astype(np.int16)
    gi = g.astype(np.int16)
    bi = b.astype(np.int16)
    if key == "green":
        return (gi >= 255 - tol) & (ri <= tol) & (bi <= tol) | ((gi - np.maximum(ri, bi)) >= max(40, 120 - tol))
    if key == "magenta":
        return (ri >= 255 - tol) & (bi >= 255 - tol) & (gi <= tol) | ((np.minimum(ri, bi) - gi) >= max(40, 120 - tol))
    raise ValueError(f"Unsupported key color: {key}")


def flood_fill_exterior(mask: np.ndarray) -> np.ndarray:
    """Return boolean mask of chroma pixels connected to image borders."""
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if mask[0, x] and not visited[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if mask[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if mask[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if mask[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))
    return visited


def despill_rgb(rgb: np.ndarray, key: str) -> np.ndarray:
    """Apply pixel-safe chroma despill: g = min(g, max(r, b) + 4) for green."""
    out = rgb.copy()
    r = out[:, :, 0].astype(np.int16)
    g = out[:, :, 1].astype(np.int16)
    b = out[:, :, 2].astype(np.int16)
    if key == "green":
        cap = np.minimum(255, np.maximum(r, b) + 4)
        out[:, :, 1] = np.minimum(g, cap).astype(np.uint8)
    elif key == "magenta":
        cap = np.minimum(255, g + 4)
        spill = (np.minimum(r, b) > cap)
        out[:, :, 0] = np.where(spill, np.minimum(r, cap), r).astype(np.uint8)
        out[:, :, 2] = np.where(spill, np.minimum(b, cap), b).astype(np.uint8)
    return out


def dilate_rgb_into_transparent(rgba: np.ndarray, iterations: int = 3) -> np.ndarray:
    """Extrude opaque edge RGB values into transparent neighbors to prevent WebGL fringe bleeding."""
    out = rgba.copy()
    rgb = out[:, :, :3].copy()
    valid = out[:, :, 3] > 0
    for _ in range(iterations):
        if np.all(valid):
            break
        acc = np.zeros((rgb.shape[0], rgb.shape[1], 3), dtype=np.int32)
        cnt = np.zeros((rgb.shape[0], rgb.shape[1]), dtype=np.int32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            shifted_v = np.zeros_like(valid)
            shifted_rgb = np.zeros_like(rgb)
            sy0 = max(0, -dy)
            sy1 = rgb.shape[0] - max(0, dy)
            sx0 = max(0, -dx)
            sx1 = rgb.shape[1] - max(0, dx)
            ty0 = max(0, dy)
            ty1 = rgb.shape[0] - max(0, -dy)
            tx0 = max(0, dx)
            tx1 = rgb.shape[1] - max(0, -dx)
            shifted_v[ty0:ty1, tx0:tx1] = valid[sy0:sy1, sx0:sx1]
            shifted_rgb[ty0:ty1, tx0:tx1] = rgb[sy0:sy1, sx0:sx1]
            mask = (~valid) & shifted_v
            acc[mask] += shifted_rgb[mask]
            cnt[mask] += 1
        fill = (~valid) & (cnt > 0)
        if not np.any(fill):
            break
        rgb[fill] = (acc[fill] // cnt[fill, None]).astype(np.uint8)
        valid[fill] = True
    out[:, :, :3] = rgb
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Pixel-safe chroma key, despill, RGB dilation & audit.")
    parser.add_argument("--input", required=True, help="Input PNG path")
    parser.add_argument("--output", required=True, help="Output RGBA PNG path")
    parser.add_argument("--key", choices=["green", "magenta"], default="green", help="Chroma background color")
    parser.add_argument("--tol", type=int, default=48, help="Chroma tolerance (default: 48)")
    parser.add_argument("--keep-enclosed", action="store_true", help="Only remove border-connected chroma (default removes enclosed gaps too, e.g. between legs)")
    parser.add_argument("--dilate", type=int, default=3, help="RGB edge dilation iterations (default: 3)")
    parser.add_argument("--min-top-pad", type=int, default=48, help="Minimum required top transparent padding in px")
    args = parser.parse_args()

    img = Image.open(args.input).convert("RGBA")
    arr = np.array(img)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]

    chroma = is_chroma_pixel(r, g, b, args.key, args.tol) & (a > 0)
    bg_mask = flood_fill_exterior(chroma) if args.keep_enclosed else chroma

    out_rgba = arr.copy()
    out_rgba[bg_mask, 3] = 0
    out_rgba[:, :, :3] = despill_rgb(out_rgba[:, :, :3], args.key)
    out_rgba = dilate_rgb_into_transparent(out_rgba, iterations=args.dilate)

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(out_rgba, mode="RGBA").save(out_path)

    opaque_ys, opaque_xs = np.where(out_rgba[:, :, 3] > 0)
    top_pad = int(opaque_ys.min()) if len(opaque_ys) > 0 else int(arr.shape[0])
    bbox = [int(opaque_xs.min()), int(opaque_ys.min()), int(opaque_xs.max()), int(opaque_ys.max())] if len(opaque_ys) > 0 else None

    report = {
        "input": str(Path(args.input).resolve()),
        "output": str(out_path.resolve()),
        "size": [int(arr.shape[1]), int(arr.shape[0])],
        "key": args.key,
        "removedBgPixels": int(bg_mask.sum()),
        "opaquePixels": int((out_rgba[:, :, 3] > 0).sum()),
        "bbox": bbox,
        "topPaddingPx": top_pad,
        "topPaddingPass": top_pad >= args.min_top_pad,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
