#!/usr/bin/env python3
"""L2DMZ 入口 B：分層立繪 → l2dmz 素材資料夾（Portrait25D 綁定＋素材清單）。

吃兩種來源：
  A) NB3（Nano Banana 等 AI 拆層）或畫師輸出的「整張同尺寸分層圖」資料夾：
     每層一張，與原立繪同畫布大小；綠幕 .jpg/.png（#00FF00）或透明 .png 都可。
  B) 已打包好的 Portrait25D 素材（rig JSON ＋ 已裁切的圖層 PNG）。

檔名規則（A）：
  - 依檔名裡的語意字找部位：tail / back_hair / twintail / body / face / sclera / iris /
    lash|brow / mouth / bangs / beard / hat_back / hat …（大小寫不拘，前面可有 01_、02a_ 之類的序號）
  - 有序號就照序號排繪製順序（小的在下），沒有就照內建部位順序。
  - 差分圖：<部位>@<名稱>.png，例如 mouth@a.png、mouth@o.png、eyelashes@smile.png。
    嘴型 a/i/u/e/o/closed 會變成對嘴口型；其他名稱變成表情（同名的差分會組成同一個表情）。
    也接受 mouth_a.png 這種寫法。
  - 檔名有 bg / background 的層會略過（立繪不帶背景）。
  - 找不到部位的檔會當成不變形的裝飾層。

用法：
  python3 l2dmz_from_layers.py --src <分層資料夾> --id <素材ID> --out <輸出資料夾> [--license "..."]
  python3 l2dmz_from_layers.py --rig <rig.json> --images <圖層資料夾> --id <素材ID> --out <輸出資料夾>
  加 --import-to <MZ專案> [--install-plugin] [--demo-event 1:8:5] [--force] 就直接接著匯入（1+2 一次做完）。

需要 Pillow 與 numpy（只有來源 A 需要；B 只用標準函式庫）。
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

# 由下到上的預設順序；kind 對應 Portrait25DCore 的變形種類
RULES = [
    {"id": "hat_back", "patterns": ["hat_back", "hatback"], "kind": "hat", "gridX": 6, "gridY": 6},
    {"id": "tail", "patterns": ["tail"], "kind": "shark_tail", "gridX": 16, "gridY": 16, "exclude": ["twintail", "ponytail"]},
    {"id": "back_hair", "patterns": ["back_hair", "hair_back", "backhair"], "kind": "back_hair", "gridX": 20, "gridY": 24},
    {"id": "twintail", "patterns": ["twintail", "ponytail"], "kind": "twintail", "gridX": 14, "gridY": 24},
    {"id": "body", "patterns": ["body", "torso"], "kind": "body", "gridX": 18, "gridY": 20},
    {"id": "face", "patterns": ["face"], "kind": "face", "gridX": 16, "gridY": 16},
    {"id": "eye_sclera", "patterns": ["sclera", "eye_white", "eyewhite"], "kind": "sclera", "gridX": 8, "gridY": 6},
    {"id": "eye_irises", "patterns": ["iris", "irises", "pupil"], "kind": "irises", "gridX": 8, "gridY": 6, "maskSource": "eye_sclera"},
    {"id": "eyelashes_brows", "patterns": ["lash", "brow"], "kind": "lashes", "gridX": 10, "gridY": 8},
    {"id": "mouth", "patterns": ["mouth"], "kind": "mouth", "gridX": 6, "gridY": 6},
    {"id": "beard", "patterns": ["beard", "mustache"], "kind": "beard", "gridX": 10, "gridY": 10},
    {"id": "front_bangs", "patterns": ["bangs", "front_hair", "fronthair", "sidelock"], "kind": "bangs", "gridX": 20, "gridY": 24},
    {"id": "hat_front", "patterns": ["hat", "accessor", "hairpin"], "kind": "hat", "gridX": 10, "gridY": 8},
]
MOUTH_SHAPES = {"a": "a", "i": "e", "u": "o", "e": "e", "o": "o", "closed": "closed"}
SKIP_WORDS = ("bg", "background")
IMG_EXT = (".png", ".jpg", ".jpeg", ".webp")


def die(msg, code=1):
    print("錯誤：" + msg)
    sys.exit(code)


def parse_name(stem):
    """回傳 (序號鍵 or None, 基本名, 差分名 or None)。"""
    s = stem.strip()
    order = None
    m = re.match(r"^(\d+)([a-z]?)[_\- ]+(.*)$", s, re.I)
    if m:
        order = (int(m.group(1)), m.group(2).lower())
        s = m.group(3)
    variant = None
    if "@" in s:
        s, variant = s.split("@", 1)
    low = s.lower()
    if variant is None:
        mm = re.match(r"^(.*mouth.*?)[_\-](a|i|u|e|o|closed)$", low)
        if mm:
            low, variant = mm.group(1), mm.group(2)
    return order, low, (variant.lower() if variant else None)


def match_rule(base):
    for r in RULES:
        if any(p in base for p in r["patterns"]) and not any(x in base for x in r.get("exclude", [])):
            return r
    return None


def key_layer(path):
    """綠幕去背（柔邊＋去溢色＋邊緣色擴張）；已透明的 PNG 直接用。來自使用者 Portrait25D_MZ_Importer 的演算法，拿掉了角色專屬的特例。"""
    import numpy as np
    from PIL import Image

    im = Image.open(path)
    if path.lower().endswith(".png") and im.mode in ("RGBA", "LA", "P"):
        rgba = np.asarray(im.convert("RGBA"), dtype=np.uint8)
        if int((rgba[:, :, 3] < 250).sum()) > 64:
            return rgba
    arr = np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    max_rb = np.maximum(r, b)
    ex = g - max_rb
    t = np.clip((ex - 0.055) / (0.165 - 0.055), 0, 1)
    alpha = 1.0 - t * t * (3 - 2 * t)
    alpha[(g > 0.62) & (r < 0.35) & (b < 0.35)] = 0.0
    alpha[alpha < 0.03] = 0.0
    rgb = np.stack([r, np.minimum(g, max_rb + 0.005), b], axis=-1)
    # 邊緣色往外擴 4 圈，避免線性取樣把綠色帶回來
    valid = alpha > 0.35
    h, w = alpha.shape
    for _ in range(4):
        acc = np.zeros_like(rgb)
        cnt = np.zeros(alpha.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            src = np.roll(np.roll(valid, dy, 0), dx, 1)
            val = np.roll(np.roll(rgb, dy, 0), dx, 1)
            mk = (~valid) & src
            acc[mk] += val[mk]
            cnt[mk] += 1
        fill = (~valid) & (cnt > 0)
        if not fill.any():
            break
        rgb[fill] = acc[fill] / cnt[fill, None]
        valid = valid | fill
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha * 255 + 0.5, 0, 255).astype(np.uint8)
    return out


def bbox_of(rgba, pad=4):
    import numpy as np
    ys, xs = np.where(rgba[:, :, 3] > 2)
    if len(xs) == 0:
        return None
    h, w = rgba.shape[:2]
    return [max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad), min(w, int(xs.max()) + 1 + pad), min(h, int(ys.max()) + 1 + pad)]


def union(a, b):
    if a is None:
        return b
    if b is None:
        return a
    return [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]


def compute_pivots(layers, W, H):
    by = {L["kind"]: L["bbox"] for L in layers}
    piv = {"waist": [0.5, 0.78], "head": [0.52, 0.41], "eyeCenterY": 0.258, "mouthCenterY": 0.358, "cheekPoke": [0.61, 0.31]}
    f = by.get("face")
    if f:
        piv["head"] = [round((f["x"] + f["w"] / 2) / W, 4), round((f["y"] + f["h"] * 0.95) / H, 4)]
    e = by.get("sclera") or by.get("lashes")
    if e:
        piv["eyeCenterY"] = round((e["y"] + e["h"] / 2) / H, 4)
    mo = by.get("mouth")
    if mo:
        piv["mouthCenterY"] = round((mo["y"] + mo["h"] / 2) / H, 4)
    bd = by.get("body")
    if bd:
        piv["waist"] = [round((bd["x"] + bd["w"] / 2) / W, 4), round((bd["y"] + bd["h"] * 0.67) / H, 4)]
    if f:
        piv["cheekPoke"] = [round((f["x"] + f["w"] * 0.75) / W, 4), round(piv["eyeCenterY"] + 0.05, 4)]
    return piv


def from_nb3(src, out_dir, cid):
    try:
        from PIL import Image  # noqa: F401
        import numpy  # noqa: F401
    except ImportError:
        die("來源是分層圖時需要 Pillow 與 numpy（pip install pillow numpy）", 2)
    from PIL import Image

    files = sorted(f for f in os.listdir(src) if f.lower().endswith(IMG_EXT) and not f.startswith("."))
    if not files:
        die(f"{src} 裡沒有圖檔")
    groups = {}  # base -> {"order", "base_file", "variants": {name: file}}
    skipped = []
    for f in files:
        order, base, var = parse_name(os.path.splitext(f)[0])
        if base in SKIP_WORDS or base.endswith("_bg") or base.startswith("bg_"):
            skipped.append(f)
            continue
        g = groups.setdefault(base, {"order": None, "file": None, "variants": {}})
        if order is not None and (g["order"] is None or order < g["order"]):
            g["order"] = order
        if var:
            g["variants"][var] = f
        else:
            g["file"] = f
    used_ids, layers_src = set(), []
    for base, g in groups.items():
        if not g["file"]:
            die(f"差分 {list(g['variants'].values())} 找不到本體圖（要有 {base}.png 這種不帶 @ 的檔）")
        r = match_rule(base)
        lid = r["id"] if r and r["id"] not in used_ids else re.sub(r"[^a-z0-9_]", "_", base)[:40]
        if lid in used_ids:
            die(f"有兩個檔都對到圖層 {lid}，請改檔名")
        used_ids.add(lid)
        rule = r or {"kind": "static", "gridX": 2, "gridY": 2}
        rank = RULES.index(r) if r else len(RULES)
        layers_src.append({"id": lid, "rule": rule, "group": g, "rank": rank})
    all_ordered = all(L["group"]["order"] is not None for L in layers_src)
    layers_src.sort(key=lambda L: (L["group"]["order"], L["rank"]) if all_ordered else (L["rank"], L["id"]))

    os.makedirs(out_dir, exist_ok=True)
    canvas = None
    rig_layers, expressions = [], {}
    notes = []
    ids = {L["id"] for L in layers_src}
    for L in layers_src:
        g = L["group"]
        imgs = {"": key_layer(os.path.join(src, g["file"]))}
        for v, f in g["variants"].items():
            imgs[v] = key_layer(os.path.join(src, f))
        for v, a in imgs.items():
            size = (a.shape[1], a.shape[0])
            if canvas is None:
                canvas = size
            elif size != canvas:
                die(f"{g['variants'].get(v, g['file'])} 的尺寸 {size} 跟其他層 {canvas} 不同；所有分層必須是同一張畫布大小")
        bb = None
        for a in imgs.values():
            bb = union(bb, bbox_of(a))
        if bb is None:
            notes.append(f"{g['file']} 是全透明，略過")
            continue
        x0, y0, x1, y1 = bb
        entry = {"id": L["id"], "file": L["id"] + ".png", "kind": L["rule"]["kind"],
                 "bbox": {"x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0},
                 "gridX": L["rule"]["gridX"], "gridY": L["rule"]["gridY"]}
        ms = L["rule"].get("maskSource")
        if ms and ms in ids:
            entry["maskSource"] = ms
        Image.fromarray(imgs[""][y0:y1, x0:x1], "RGBA").save(os.path.join(out_dir, entry["file"]), optimize=True)
        if len(imgs) > 1:
            entry["variants"] = {}
            for v, a in imgs.items():
                if not v:
                    continue
                key = MOUTH_SHAPES.get(v, v) if L["rule"]["kind"] == "mouth" else v
                fn = f"{L['id']}@{v}.png"
                Image.fromarray(a[y0:y1, x0:x1], "RGBA").save(os.path.join(out_dir, fn), optimize=True)
                entry["variants"].setdefault(key, fn)
                if not (L["rule"]["kind"] == "mouth" and v in MOUTH_SHAPES):
                    expressions.setdefault(v, {})[L["id"]] = v
        rig_layers.append(entry)
        print(f"  ✓ {entry['id']:18s} ← {g['file']}  kind={entry['kind']}  bbox={x1-x0}x{y1-y0}" + (f"  差分={sorted(entry.get('variants', {}))}" if entry.get("variants") else ""))
    W, H = canvas
    rig = {"schemaVersion": "1.0", "id": cid, "canvas": {"width": W, "height": H}, "filtering": "linear",
           "premultipliedAlpha": False, "pivots": compute_pivots(rig_layers, W, H), "layers": rig_layers}
    if expressions:
        rig["expressions"] = expressions
    for f in skipped:
        notes.append(f"{f} 看起來是背景，略過")
    if not any(L["kind"] == "face" for L in rig_layers):
        notes.append("沒有找到臉（face）層：頭部轉動與臉紅不會作用")
    if any(L["kind"] == "irises" for L in rig_layers) and not any(L["kind"] == "sclera" for L in rig_layers):
        notes.append("有虹膜沒有眼白（sclera）：虹膜不會被裁在眼眶內")
    return rig, (W, H), notes


def from_packed(rig_path, img_dir, out_dir, cid):
    with open(rig_path, encoding="utf-8") as fh:
        rig = json.load(fh)
    os.makedirs(out_dir, exist_ok=True)
    files = []
    for L in rig.get("layers", []):
        files.append(L["file"])
        files += list((L.get("variants") or {}).values())
    for f in files:
        sp = os.path.join(img_dir, f)
        if not os.path.isfile(sp):
            die(f"缺圖層 {sp}")
        shutil.copy2(sp, os.path.join(out_dir, f))
    rig["id"] = cid
    return rig, (rig["canvas"]["width"], rig["canvas"]["height"]), []


def main():
    ap = argparse.ArgumentParser(description="分層立繪 → l2dmz 素材資料夾")
    ap.add_argument("--src", help="NB3／畫師分層圖資料夾（同尺寸整張圖）")
    ap.add_argument("--rig", help="已打包的 Portrait25D 綁定 JSON")
    ap.add_argument("--images", help="--rig 對應的圖層資料夾")
    ap.add_argument("--id", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--name", default="")
    ap.add_argument("--license", default="", help="素材授權說明（上架前必填）")
    ap.add_argument("--scale", type=float, default=0.0, help="MZ 裡的預設縮放；不填就依畫布高度自動算到約 560px")
    ap.add_argument("--import-to")
    ap.add_argument("--install-plugin", action="store_true")
    ap.add_argument("--demo-event")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    if not re.match(r"^[a-z0-9][a-z0-9_]{0,47}$", a.id):
        die("--id 只能用小寫英數與底線", 2)
    if bool(a.src) == bool(a.rig):
        die("--src 與 --rig 二選一", 2)
    out = os.path.abspath(a.out)
    if os.path.exists(out) and os.listdir(out) and not a.force:
        die(f"{out} 已經有東西，要覆蓋請加 --force", 2)
    if os.path.exists(out) and a.force:
        shutil.rmtree(out)
    if a.src:
        rig, (W, H), notes = from_nb3(os.path.abspath(a.src), out, a.id)
    else:
        if not a.images:
            die("--rig 要搭配 --images", 2)
        rig, (W, H), notes = from_packed(a.rig, a.images, out, a.id)
    with open(os.path.join(out, "rig.json"), "w", encoding="utf-8") as fh:
        json.dump(rig, fh, ensure_ascii=False, indent=1)
    exprs = {"default": "default"}
    for k in (rig.get("expressions") or {}):
        exprs[k] = k
    for pose in ("gaze_r", "gaze_l", "gaze_up", "gaze_dn", "turn_l", "turn_r"):
        exprs.setdefault(pose, "pose:" + pose)
    manifest = {
        "$schema": "l2dmz.manifest.schema.json",
        "format": "l2dmz", "formatVersion": 1, "id": a.id, "name": a.name or a.id,
        "backend": "portrait25d",
        "canvas": {"width": W, "height": H},
        "anchor": {"x": 0.5, "y": 1.0},
        "scale": round(a.scale if a.scale > 0 else min(1.0, 560.0 / H), 3),
        "filtering": rig.get("filtering", "linear"),
        "expressions": exprs,
        "motions": {"poke": "poke"},
        "portrait25d": {"rig": "rig.json", "layersDir": ""},
        "license": {"assets": a.license or "未填寫（上架前請補上素材來源與授權）", "runtime": "portrait25d"},
        "credits": [],
    }
    with open(os.path.join(out, "l2dmz.manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=1)
    for n in notes:
        print("注意：" + n)
    if not a.license:
        print("注意：沒有填 --license，清單裡先寫「未填寫」")
    print(f"完成：{out}（{len(rig['layers'])} 層，畫布 {W}x{H}）")
    if a.import_to:
        cmd = [sys.executable, os.path.join(HERE, "l2dmz_import.py"), "--manifest", os.path.join(out, "l2dmz.manifest.json"), "--mz-project", a.import_to]
        if a.install_plugin:
            cmd.append("--install-plugin")
        if a.demo_event:
            cmd += ["--demo-event", a.demo_event]
        if a.force:
            cmd.append("--force")
        sys.exit(subprocess.call(cmd))


if __name__ == "__main__":
    main()
