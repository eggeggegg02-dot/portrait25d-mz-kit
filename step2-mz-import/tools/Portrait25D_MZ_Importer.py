#!/usr/bin/env python3
"""
Portrait25D_MZ_Importer.py — Zero-AI Offline One-Click Packer & Importer for RPG Maker MZ
Supports both GUI mode (double-click .bat, no CLI needed) and CLI mode (--src --mz-project --char-id).

Features:
  - Accepts either chroma-green .jpg layers (auto soft-feathered key + despill + RGB dilation)
    OR pre-keyed transparent .png layers (from Photoshop / artists)
  - Auto Tight-BBox cropping (4px transparent margin) while preserving original canvas coordinate system
  - Auto-generates data/portraits25d/<charId>.json and img/portraits25d/<charId>/*.png
    (100% compatible with RPG Maker MZ "Deploy -> Encrypt Images")
  - Optionally installs/updates Portrait25DCore.js & Portrait25D_MZ.js into <MZ>/js/plugins/
"""

from __future__ import annotations
import argparse
import json
import shutil
from pathlib import Path
import numpy as np
from PIL import Image

SKILL_ROOT = Path(__file__).resolve().parent.parent
PLUGIN_SRC_DIR = SKILL_ROOT / "plugins"

# Default layer recognition map (matches pixel-live2d-local-rig naming OR generic artist PNG names)
DEFAULT_LAYER_RULES = [
    {"id": "hat_back", "patterns": ["10_sunhat", "hat_back"], "kind": "hat", "gridX": 6, "gridY": 6, "hat_pass": "back"},
    {"id": "cat_tail", "patterns": ["01a_cat_tail", "cat_tail"], "kind": "cat_tail", "gridX": 14, "gridY": 14},
    {"id": "shark_tail", "patterns": ["02a_shark_tail", "shark_tail"], "kind": "shark_tail", "gridX": 16, "gridY": 16},
    {"id": "back_hair", "patterns": ["01b_back_hair", "01_back_hair", "02c_back_hair", "02_back_hair", "back_hair"], "kind": "back_hair", "gridX": 20, "gridY": 24},
    {"id": "left_twintail", "patterns": ["02b_left_twintail", "twintail", "ponytail"], "kind": "twintail", "gridX": 14, "gridY": 24, "clip_twintail": True},
    {"id": "cat_ear_left", "patterns": ["02a_cat_ear_left", "cat_ear_left"], "kind": "cat_ear_left", "gridX": 8, "gridY": 8},
    {"id": "cat_ear_right", "patterns": ["02b_cat_ear_right", "cat_ear_right"], "kind": "cat_ear_right", "gridX": 8, "gridY": 8},
    {"id": "body", "patterns": ["02_body", "03_body", "body"], "kind": "body", "gridX": 18, "gridY": 20},
    {"id": "face", "patterns": ["03_face", "04_face", "face"], "kind": "face", "gridX": 16, "gridY": 16},
    {"id": "eye_sclera", "patterns": ["04_eye_sclera", "05_eye_sclera", "sclera"], "kind": "sclera", "gridX": 8, "gridY": 6},
    {"id": "eye_irises", "patterns": ["05_eye_irises", "06_eye_irises", "irises", "iris"], "kind": "irises", "gridX": 8, "gridY": 6, "maskSource": "eye_sclera"},
    {"id": "eyelashes_brows", "patterns": ["06_eyelashes", "07_eyelashes", "eyelash", "lashes"], "kind": "lashes", "gridX": 10, "gridY": 8, "is_lash": True},
    {"id": "eyes_shy", "patterns": ["07b_eyes_shy", "eyes_shy"], "kind": "eyes_shy", "gridX": 8, "gridY": 6},
    {"id": "mouth", "patterns": ["07_mouth", "08_mouth", "mouth"], "kind": "mouth", "gridX": 6, "gridY": 6},
    {"id": "front_bangs", "patterns": ["08_front_bangs", "09_front_bangs", "bangs", "front_hair"], "kind": "bangs", "gridX": 20, "gridY": 24},
    {"id": "hat_front", "patterns": ["10_sunhat", "hat_front", "hat"], "kind": "hat", "gridX": 10, "gridY": 8, "hat_pass": "front"},
]


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def dilate_rgb_soft(rgb: np.ndarray, alpha: np.ndarray, iterations: int = 4) -> np.ndarray:
    out = rgb.copy()
    valid = alpha > 0.35
    for _ in range(iterations):
        if np.all(valid):
            break
        acc = np.zeros_like(out, dtype=np.float32)
        cnt = np.zeros(alpha.shape, dtype=np.float32)
        h, w = alpha.shape
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sy0, sy1 = max(0, -dy), h - max(0, dy)
            sx0, sx1 = max(0, -dx), w - max(0, dx)
            ty0, ty1 = max(0, dy), h - max(0, -dy)
            tx0, tx1 = max(0, dx), w - max(0, -dx)
            sv = valid[sy0:sy1, sx0:sx1]
            m = (~valid[ty0:ty1, tx0:tx1]) & sv
            if np.any(m):
                acc[ty0:ty1, tx0:tx1][m] += out[sy0:sy1, sx0:sx1][m]
                cnt[ty0:ty1, tx0:tx1][m] += 1.0
        fill = (~valid) & (cnt > 0)
        if not np.any(fill):
            break
        out[fill] = acc[fill] / cnt[fill, None]
        valid[fill] = True
    return out


def load_and_key(img_path: Path, rule: dict) -> np.ndarray:
    im = Image.open(img_path)
    # If already an RGBA PNG with genuine transparency, preserve alpha directly!
    if img_path.suffix.lower() == ".png" and im.mode in ("RGBA", "LA"):
        rgba_in = np.asarray(im.convert("RGBA"), dtype=np.uint8)
        if int((rgba_in[:, :, 3] < 250).sum()) > 64:
            return rgba_in

    arr = np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    max_rb = np.maximum(r, b)
    green_excess = g - max_rb
    alpha = 1.0 - smoothstep(0.055, 0.165, green_excess)
    alpha[(g > 0.62) & (r < 0.35) & (b < 0.35)] = 0.0
    alpha[alpha < 0.03] = 0.0

    rgb = np.stack([r, np.minimum(g, max_rb + 0.005), b], axis=-1)
    yy = (np.arange(h, dtype=np.float32) + 0.5) / h
    xx = (np.arange(w, dtype=np.float32) + 0.5) / w
    ux, uy = np.meshgrid(xx, yy)

    if rule.get("clip_twintail") and img_path.name.startswith("02b_left_twintail"):
        pinch = np.exp(-np.power((uy - 0.285) / 0.055, 2.0)) * 0.042
        alpha[ux > (0.212 - pinch)] = 0.0
    if rule.get("is_lash"):
        # Only clip lower-eyelid artifact on legacy full-body 2:3 swimsuit reference
        if h > w * 1.35 and img_path.name.startswith("07_eyelashes"):
            alpha[uy > 0.269] = 0.0
        edge = (alpha > 0.0) & (alpha < 0.96)
        rgb[edge] *= (alpha[edge, None] * 0.65)
    if rule.get("hat_pass") == "back" and img_path.name.startswith("10_sunhat"):
        alpha[~((ux > 0.855) & (uy > 0.115))] = 0.0
    elif rule.get("hat_pass") == "front" and img_path.name.startswith("10_sunhat"):
        alpha[(ux > 0.855) & (uy > 0.115)] = 0.0

    rgb = dilate_rgb_soft(rgb, alpha, iterations=4)
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.clip(alpha * 255.0 + 0.5, 0, 255).astype(np.uint8)
    return rgba


def tight_crop(rgba: np.ndarray, pad: int = 4) -> tuple[np.ndarray, dict]:
    h, w, _ = rgba.shape
    ys, xs = np.where(rgba[:, :, 3] > 2)
    if len(xs) == 0:
        return rgba[:8, :8], {"x": 0, "y": 0, "w": 8, "h": 8}
    x0, y0 = max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad)
    x1, y1 = min(w, int(xs.max()) + 1 + pad), min(h, int(ys.max()) + 1 + pad)
    return rgba[y0:y1, x0:x1], {"x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0}


def find_matching_file(files: list[Path], patterns: list[str]) -> Path | None:
    for pat in patterns:
        pl = pat.lower()
        for f in files:
            if pl in f.stem.lower() and not f.stem.lower().endswith("_orig"):
                return f
    return None


def pack_and_import(src_dir: Path, mz_project: Path, char_id: str, install_plugins: bool = True, max_size: int = 0, log_fn=print) -> dict:
    if not src_dir.is_dir():
        raise FileNotFoundError(f"找不到來源圖層資料夾：{src_dir}")
    if not (mz_project / "js").is_dir():
        raise FileNotFoundError(f"目標資料夾不像有效的 RPG Maker MZ 專案（找不到 js/）：{mz_project}")

    files = sorted([p for p in src_dir.iterdir() if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png")])
    if not files:
        raise RuntimeError(f"來源資料夾內沒有找到任何 .jpg / .png 圖層：{src_dir}")

    out_img_dir = mz_project / "img" / "portraits25d" / char_id
    out_data_dir = mz_project / "data" / "portraits25d"
    out_img_dir.mkdir(parents=True, exist_ok=True)
    out_data_dir.mkdir(parents=True, exist_ok=True)

    matched_rules = []
    for rule in DEFAULT_LAYER_RULES:
        f = find_matching_file(files, rule["patterns"])
        if f is not None:
            # Avoid duplicate hat_back if non-sunhat single hat file
            if rule["id"] == "hat_back" and not f.name.startswith("10_sunhat") and "back" not in f.stem.lower():
                continue
            matched_rules.append((rule, f))

    if not matched_rules:
        # Fallback: import every image in filename sort order as a generic layer
        for f in files:
            matched_rules.append(({"id": f.stem, "kind": "body", "gridX": 16, "gridY": 16}, f))

    orig_w, orig_h = 832, 1248
    model_layers = []
    total_orig_px, total_crop_px, total_verts = 0, 0, 0

    for rule, fpath in matched_rules:
        rgba = load_and_key(fpath, rule)
        if max_size and max(rgba.shape[0], rgba.shape[1]) > max_size:
            scale_r = max_size / float(max(rgba.shape[0], rgba.shape[1]))
            nw = max(16, int(round(rgba.shape[1] * scale_r)))
            nh = max(16, int(round(rgba.shape[0] * scale_r)))
            rgba = np.asarray(Image.fromarray(rgba, mode="RGBA").resize((nw, nh), Image.Resampling.LANCZOS), dtype=np.uint8)
        orig_h, orig_w = rgba.shape[:2]
        cropped, bbox = tight_crop(rgba, pad=4)
        out_name = f"{rule['id']}.png"
        Image.fromarray(cropped, mode="RGBA").save(out_img_dir / out_name, optimize=True)

        total_orig_px += orig_w * orig_h
        total_crop_px += bbox["w"] * bbox["h"]
        total_verts += (rule["gridX"] + 1) * (rule["gridY"] + 1)

        entry = {
            "id": rule["id"],
            "file": out_name,
            "kind": rule["kind"],
            "bbox": bbox,
            "gridX": rule["gridX"],
            "gridY": rule["gridY"],
        }
        if rule.get("maskSource"):
            entry["maskSource"] = rule["maskSource"]
        model_layers.append(entry)
        log_fn(f"  ✓ {rule['id']:16s} ← {fpath.name} ({bbox['w']}x{bbox['h']})")

    # Auto-compute accurate normalized pivots from actual Tight-BBox layer geometry!
    bbox_by_kind = {m["kind"]: m["bbox"] for m in model_layers}
    face_b = bbox_by_kind.get("face")
    sclera_b = bbox_by_kind.get("sclera")
    mouth_b = bbox_by_kind.get("mouth")

    if face_b:
        head_x = round((face_b["x"] + face_b["w"] * 0.50) / orig_w, 4)
        head_y = round((face_b["y"] + face_b["h"] * 0.96) / orig_h, 4)
        cheek_x = round((face_b["x"] + face_b["w"] * 0.72) / orig_w, 4)
        cheek_y = round((face_b["y"] + face_b["h"] * 0.66) / orig_h, 4)
    else:
        head_x, head_y, cheek_x, cheek_y = 0.52, 0.41, 0.61, 0.31

    eye_cy = round((sclera_b["y"] + sclera_b["h"] * 0.50) / orig_h, 4) if sclera_b else 0.258
    eye_half_h = round(max(0.032, (sclera_b["h"] * 0.75) / orig_h), 4) if sclera_b else 0.042
    brow_cut_y = round((sclera_b["y"] - sclera_b["h"] * 0.22) / orig_h, 4) if sclera_b else round(eye_cy - 0.043, 4)
    blink_drop = round((sclera_b["h"] * 0.58) / (orig_h / 1344.0), 1) if sclera_b else 26.0
    mouth_cy = round((mouth_b["y"] + mouth_b["h"] * 0.50) / orig_h, 4) if mouth_b else 0.358
    waist_y = 0.92 if orig_h <= orig_w * 1.25 else 0.78

    rig_json = {
        "schemaVersion": "1.0",
        "id": char_id,
        "canvas": {"width": orig_w, "height": orig_h},
        "filtering": "linear",
        "premultipliedAlpha": False,
        "pivots": {
            "waist": [head_x, waist_y],
            "head": [head_x, head_y],
            "neckLineY": round(min(0.95, head_y + 0.045), 4),
            "eyeCenterY": eye_cy,
            "eyeHalfH": eye_half_h,
            "browCutY": brow_cut_y,
            "blinkDrop": blink_drop,
            "irisOffsetY": -6.0 if orig_h > orig_w * 1.35 else 0.0,
            "mouthCenterY": mouth_cy,
            "cheekPoke": [cheek_x, cheek_y],
        },
        "layers": model_layers,
    }
    rig_path = out_data_dir / f"{char_id}.json"
    rig_path.write_text(json.dumps(rig_json, indent=2), encoding="utf-8")

    installed = []
    if install_plugins and PLUGIN_SRC_DIR.is_dir():
        dst_plugins = mz_project / "js" / "plugins"
        dst_plugins.mkdir(parents=True, exist_ok=True)
        for pname in ("Portrait25DCore.js", "Portrait25D_MZ.js"):
            psrc = PLUGIN_SRC_DIR / pname
            if psrc.is_file():
                shutil.copy2(psrc, dst_plugins / pname)
                installed.append(pname)

    reduction = (1.0 - total_crop_px / max(1, total_orig_px)) * 100.0
    summary = {
        "char_id": char_id,
        "layers": len(model_layers),
        "total_verts": total_verts,
        "pixel_reduction_pct": round(reduction, 1),
        "rig_json": str(rig_path),
        "img_dir": str(out_img_dir),
        "installed_plugins": installed,
    }
    log_fn(f"\n完成！共打包 {len(model_layers)} 層 | 頂點數 {total_verts} | Tight-BBox 節省 {reduction:.1f}% 畫素")
    log_fn(f"JSON: {rig_path}")
    log_fn(f"圖片: {out_img_dir}")
    if installed:
        log_fn(f"已同步安裝插件至 js/plugins/: {', '.join(installed)}")
        log_fn("（首次使用請至 RPG Maker MZ 插件管理器開啟 Portrait25DCore 與 Portrait25D_MZ）")
    return summary


def launch_gui() -> None:
    import tkinter as tk
    from tkinter import filedialog, messagebox

    root = tk.Tk()
    root.title("Portrait25D — RPG Maker MZ 一鍵打包匯入工具 (免 AI)")
    root.geometry("680x480")
    root.resizable(False, False)

    var_src = tk.StringVar(value="")
    var_mz = tk.StringVar(value="")
    var_id = tk.StringVar(value="catgirl")
    var_max_size = tk.StringVar(value="0 (原尺寸 / < 2 MB)")
    var_plugins = tk.BooleanVar(value=True)

    frm = tk.Frame(root, padx=16, pady=12)
    frm.pack(fill="both", expand=True)

    def add_row(row, label, var, browse_fn=None):
        tk.Label(frm, text=label, width=18, anchor="w").grid(row=row, column=0, sticky="w", pady=4)
        tk.Entry(frm, textvariable=var, width=54).grid(row=row, column=1, sticky="we", padx=6, pady=4)
        if browse_fn:
            tk.Button(frm, text="瀏覽...", width=8, command=browse_fn).grid(row=row, column=2, pady=4)

    add_row(0, "來源拆層資料夾：", var_src, lambda: var_src.set(filedialog.askdirectory() or var_src.get()))
    add_row(1, "目標 MZ 專案資料夾：", var_mz, lambda: var_mz.set(filedialog.askdirectory() or var_mz.get()))
    add_row(2, "角色 ID（英文/數字）：", var_id)

    tk.Label(frm, text="輸出畫布上限：", width=18, anchor="w").grid(row=3, column=0, sticky="w", pady=4)
    tk.OptionMenu(
        frm, var_max_size,
        "0 (原尺寸 / < 2 MB)",
        "768 (平衡 / ~0.9 MB)",
        "512 (超輕量 / < 0.5 MB)",
    ).grid(row=3, column=1, sticky="w", padx=6, pady=4)

    tk.Checkbutton(frm, text="自動複製／更新 Portrait25DCore.js 與 Portrait25D_MZ.js 至 js/plugins/", variable=var_plugins).grid(
        row=4, column=0, columnspan=3, sticky="w", pady=4
    )

    log_box = tk.Text(frm, height=13, width=78, bg="#0e1621", fg="#d9e6f2", font=("Consolas", 9))
    log_box.grid(row=6, column=0, columnspan=3, pady=6)

    def gui_log(msg: str) -> None:
        log_box.insert("end", msg + "\n")
        log_box.see("end")
        root.update_idletasks()

    def on_run() -> None:
        log_box.delete("1.0", "end")
        cid = var_id.get().strip()
        if not cid:
            messagebox.showerror("錯誤", "請填寫角色 ID！")
            return
        try:
            ms = int(var_max_size.get().split()[0])
            pack_and_import(Path(var_src.get().strip()), Path(var_mz.get().strip()), cid, var_plugins.get(), max_size=ms, log_fn=gui_log)
            messagebox.showinfo("匯入完成", f"角色 '{cid}' 已成功打包並匯入 MZ 專案！")
        except Exception as exc:
            gui_log(f"[ERROR] {exc}")
            messagebox.showerror("匯入失敗", str(exc))

    tk.Button(
        frm, text="一鍵打包並匯入 RPG Maker MZ 專案", bg="#2b6cb0", fg="white",
        font=("Microsoft JhengHei", 11, "bold"), pady=6, command=on_run
    ).grid(row=5, column=0, columnspan=3, sticky="we", pady=6)

    root.mainloop()


def main() -> None:
    parser = argparse.ArgumentParser(description="Zero-AI Portrait25D Packer & Importer for RPG Maker MZ")
    parser.add_argument("--src", help="Source layers folder (.jpg or .png)")
    parser.add_argument("--mz-project", help="Target RPG Maker MZ project folder")
    parser.add_argument("--char-id", help="Character ID")
    parser.add_argument("--no-plugins", action="store_true", help="Do not copy JS plugins")
    parser.add_argument("--max-size", type=int, default=0, help="Optional max canvas edge in px (e.g. 512 for <0.5 MB ultra-light, 768 for ~0.9 MB, 0=keep original)")
    args = parser.parse_args()

    if args.src and args.mz_project and args.char_id:
        pack_and_import(Path(args.src), Path(args.mz_project), args.char_id, install_plugins=not args.no_plugins, max_size=args.max_size)
    else:
        launch_gui()


if __name__ == "__main__":
    main()
