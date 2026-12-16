#!/usr/bin/env python3
"""L2DMZ 入口 A：Live2D Cubism 3/4 模型（*.model3.json）→ l2dmz 素材資料夾。

不轉檔：.moc3／貼圖／physics／motion／expression 原樣複製，另外產生 l2dmz.manifest.json，
把模型裡的 Expressions、Motions 列成語意名稱（之後可以手改成 smile、nod 這種好記的名字）。

用法：
  python3 l2dmz_from_cubism.py --model3 <模型.model3.json> --id <素材ID> --out <輸出資料夾> --license "<模型授權>"
  加 --import-to <MZ專案> [--install-plugin] [--demo-event 1:8:5] [--force] 就直接接著匯入。

只用標準函式庫。Cubism Core 不在這裡處理：要在 MZ 專案的 js/libs/ 自備 live2dcubismcore.min.js。
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def die(msg, code=1):
    print("錯誤：" + msg)
    sys.exit(code)


def main():
    ap = argparse.ArgumentParser(description="Cubism 模型 → l2dmz 素材資料夾")
    ap.add_argument("--model3", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--name", default="")
    ap.add_argument("--license", required=True, help="模型的使用授權（例：自製／購買自 XX，可商用）")
    ap.add_argument("--box", default="600x900", help="立繪在 MZ 裡的邏輯方框（寬x高），模型等比縮進去、底部置中")
    ap.add_argument("--lip-param", default="ParamMouthOpenY")
    ap.add_argument("--import-to")
    ap.add_argument("--install-plugin", action="store_true")
    ap.add_argument("--demo-event")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    if not re.match(r"^[a-z0-9][a-z0-9_]{0,47}$", a.id):
        die("--id 只能用小寫英數與底線", 2)
    src = os.path.abspath(a.model3)
    if not src.endswith(".model3.json") or not os.path.isfile(src):
        die("--model3 要指向存在的 *.model3.json（Cubism 2 的 .model.json 不支援）", 2)
    with open(src, encoding="utf-8") as fh:
        md = json.load(fh)
    fr = md.get("FileReferences") or {}
    if not fr.get("Moc"):
        die("model3.json 沒有 FileReferences.Moc")
    base = os.path.dirname(src)
    refs = [fr.get("Moc"), fr.get("Physics"), fr.get("Pose"), fr.get("DisplayInfo"), fr.get("UserData")]
    refs += fr.get("Textures", [])
    refs += [e.get("File") for e in fr.get("Expressions", [])]
    for grp in (fr.get("Motions") or {}).values():
        for mo in grp:
            refs += [mo.get("File"), mo.get("Sound")]
    refs = sorted({r for r in refs if r})
    for r in refs:
        n = os.path.normpath(r).replace("\\", "/")
        if n.startswith("../") or os.path.isabs(r):
            die(f"model3.json 引用了資料夾外的檔 {r}，請把模型整理在同一個資料夾")
        if not os.path.isfile(os.path.join(base, r)):
            die(f"缺檔：{r}")
    out = os.path.abspath(a.out)
    if os.path.exists(out):
        if not a.force:
            die(f"{out} 已存在，要覆蓋請加 --force", 2)
        shutil.rmtree(out)
    mdir = os.path.join(out, "model")
    os.makedirs(mdir)
    model_name = os.path.basename(src)
    shutil.copy2(src, os.path.join(mdir, model_name))
    for r in refs:
        dst = os.path.join(mdir, r)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(base, r), dst)
    exprs = {"default": None}
    for e in fr.get("Expressions", []):
        exprs[re.sub(r"[^a-z0-9_]", "_", e["Name"].lower()) or e["Name"]] = e["Name"]
    motions = {}
    for grp, items in (fr.get("Motions") or {}).items():
        for i, _ in enumerate(items):
            key = re.sub(r"[^a-z0-9_]", "_", grp.lower()) + (f"_{i}" if len(items) > 1 else "")
            motions[key] = {"group": grp, "index": i}
    bw, bh = (int(v) for v in a.box.lower().split("x"))
    manifest = {
        "$schema": "l2dmz.manifest.schema.json",
        "format": "l2dmz", "formatVersion": 1, "id": a.id, "name": a.name or a.id,
        "backend": "cubism4",
        "canvas": {"width": bw, "height": bh},
        "anchor": {"x": 0.5, "y": 1.0},
        "scale": 1.0,
        "expressions": exprs,
        "motions": motions,
        "cubism4": {"model3": "model/" + model_name, "lipSyncParam": a.lip_param},
        "license": {"assets": a.license, "runtime": "cubism-core-user-supplied"},
        "credits": [],
    }
    with open(os.path.join(out, "l2dmz.manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=1)
    total = sum(os.path.getsize(os.path.join(mdir, r)) for r in refs)
    print(f"完成：{out}（{len(refs) + 1} 個檔，{total/1024/1024:.1f} MB；表情 {len(exprs) - 1} 個、動作 {len(motions)} 個）")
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
