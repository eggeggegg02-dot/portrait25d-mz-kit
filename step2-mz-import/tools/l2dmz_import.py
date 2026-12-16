#!/usr/bin/env python3
"""L2DMZ 匯入器：吃一份 l2dmz 素材清單，把立繪裝進 RPG Maker MZ 專案。

只用 Python 標準函式庫（3.8+），任何 AI 或人都能直接跑。

用法：
  python3 l2dmz_import.py --manifest <清單.json> --mz-project <MZ專案資料夾> [選項]

選項：
  --install-plugin       把 L2DMZ_Bridge.js（及後端插件）裝進 js/plugins 並登錄到 plugins.js
  --demo-event MAP:X:Y   在 MapXXX.json 的 (X,Y) 放一個測試事件（例：1:8:5）
  --dry-run              只檢查、列出會做的事，不寫任何檔
  --force                覆蓋同 ID 的舊素材／同格的舊測試事件
  --json-report <檔>     把結果寫成 JSON（給自動化用）

結束碼：0 成功；1 清單或素材有錯；2 參數或專案有錯。
改動到的 plugins.js / MapXXX.json 會先備份到 <專案>/.l2dmz_backup/<時間>/。
"""
import argparse
import datetime
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SKILL_ROOT = os.path.dirname(HERE)
PLUGIN_DIR = os.path.join(SKILL_ROOT, "plugins")
BRIDGE = "L2DMZ_Bridge"
BACKEND_PLUGINS = {  # 後端 -> 需要排在 Bridge 下方的插件（檔名不含 .js）
    "static": [],
    "portrait25d": ["Portrait25DCore", "L2DMZ_Backend_Portrait25D"],
    "cubism4": ["L2DMZ_Backend_Cubism"],
}
ID_RE = re.compile(r"^[a-z0-9][a-z0-9_]{0,47}$")
VENDOR_LIBS = ["pixi-live2d-display-0.3.1.cubism4.min.js"]
READONLY_MARKERS = (".l2dmz-readonly", "README_不可修改.md")


class ManifestError(Exception):
    pass


def safe_rel(path, what):
    if not isinstance(path, str) or not path:
        raise ManifestError(f"{what} 不是有效的檔名")
    norm = os.path.normpath(path).replace("\\", "/")
    if os.path.isabs(path) or norm.startswith("../") or norm == ".." or ":" in norm:
        raise ManifestError(f"{what}「{path}」不能是絕對路徑或跳出清單資料夾")
    return norm


def validate(m):
    """手寫檢查，對應 schema/l2dmz.manifest.schema.json（避免依賴 jsonschema 套件）。"""
    errs, warns = [], []
    if m.get("format") != "l2dmz":
        errs.append("format 必須是 \"l2dmz\"")
    if m.get("formatVersion") != 1:
        errs.append("formatVersion 必須是 1")
    if not isinstance(m.get("id"), str) or not ID_RE.match(m["id"]):
        errs.append("id 只能用小寫英數與底線，開頭不能是底線，最長 48 字")
    be = m.get("backend")
    if be not in BACKEND_PLUGINS:
        errs.append(f"backend 必須是 {list(BACKEND_PLUGINS)} 之一")
    c = m.get("canvas") or {}
    if not (isinstance(c.get("width"), (int, float)) and c["width"] > 0 and isinstance(c.get("height"), (int, float)) and c["height"] > 0):
        errs.append("canvas 需要正數的 width、height")
    a = m.get("anchor") or {}
    if not all(isinstance(a.get(k), (int, float)) and 0 <= a[k] <= 1 for k in ("x", "y")):
        errs.append("anchor 需要 x、y，範圍 0～1")
    lic = m.get("license") or {}
    if not lic.get("assets"):
        errs.append("license.assets 必填（寫明素材授權，方便上架前核對）")
    if lic.get("runtime") not in ("none", "portrait25d", "cubism-core-user-supplied"):
        errs.append("license.runtime 必須是 none / portrait25d / cubism-core-user-supplied")
    if be and be not in m:
        errs.append(f"backend 是 {be}，但缺少 \"{be}\" 區塊")
    if be == "cubism4" and lic.get("runtime") != "cubism-core-user-supplied":
        errs.append("cubism4 素材的 license.runtime 必須是 cubism-core-user-supplied（Cubism Core 由使用者自備，本技能不附）")
    ex = m.get("expressions") or {}
    if ex and "default" not in ex:
        warns.append("expressions 沒有 default，換回預設表情時會用底圖")
    if "scale" in m and not (isinstance(m["scale"], (int, float)) and m["scale"] > 0):
        errs.append("scale 必須是正數")
    return errs, warns


def collect_files(m, mdir):
    """回傳要複製的相對路徑集合（依後端）。"""
    be = m["backend"]
    files = set()
    if be == "static":
        s = m["static"]
        files.add(s.get("base"))
        for f in (m.get("expressions") or {}).values():
            if f:
                files.add(f)
        mo = s.get("mouth")
        if mo:
            files.add(mo.get("closed"))
            files.update(mo.get("open") or [])
        bl = s.get("blink")
        if bl:
            files.update(bl.get("frames") or [])
        for f in list(files):
            if not str(f).lower().endswith(".png"):
                raise ManifestError(f"static 圖片必須是 .png：{f}")
    elif be == "portrait25d":
        p = m["portrait25d"]
        rig = safe_rel(p["rig"], "portrait25d.rig")
        files.add(rig)
        with open(os.path.join(mdir, rig), encoding="utf-8") as fh:
            rd = json.load(fh)
        ld = p.get("layersDir", "")
        for layer in rd.get("layers", []):
            for f in [layer["file"]] + list((layer.get("variants") or {}).values()):
                files.add(os.path.join(ld, f) if ld else f)
    elif be == "cubism4":
        model3 = safe_rel(m["cubism4"]["model3"], "cubism4.model3")
        files.add(model3)
        base = os.path.dirname(model3)
        with open(os.path.join(mdir, model3), encoding="utf-8") as fh:
            md = json.load(fh)
        fr = md.get("FileReferences", {})
        refs = [fr.get("Moc"), fr.get("Physics"), fr.get("Pose"), fr.get("DisplayInfo"), fr.get("UserData")]
        refs += fr.get("Textures", [])
        refs += [e.get("File") for e in fr.get("Expressions", [])]
        for group in (fr.get("Motions") or {}).values():
            for mo in group:
                refs += [mo.get("File"), mo.get("Sound")]
        for r in refs:
            if r:
                files.add(os.path.join(base, r) if base else r)
    files.discard(None)
    return sorted(safe_rel(f, "素材檔") for f in files)


def read_plugins_js(path):
    with open(path, encoding="utf-8") as fh:
        txt = fh.read()
    mt = re.search(r"var\s+\$plugins\s*=\s*(\[.*\])\s*;", txt, re.S)
    if not mt:
        raise RuntimeError(f"看不懂 {path} 的格式（找不到 var $plugins = [...];）")
    return json.loads(mt.group(1))


def write_plugins_js(path, plugins):
    lines = ["// Generated by RPG Maker.", "// Do not edit this file directly.", "var $plugins =", "["]
    body = [json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in plugins]
    lines.append(",\n".join(body))
    lines.append("];")
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(lines) + "\n")


def plugin_desc(js_path):
    try:
        with open(js_path, encoding="utf-8") as fh:
            head = fh.read(4000)
        mt = re.search(r"@plugindesc\s+(.*)", head)
        return mt.group(1).strip() if mt else ""
    except OSError:
        return ""


def ensure_plugins(plugins, names, after):
    """確保 names 依序登錄且啟用，Bridge 之後；回傳是否有變動。"""
    changed = False
    idx = {p.get("name"): i for i, p in enumerate(plugins)}
    for n in names:
        if n in idx:
            if not plugins[idx[n]].get("status"):
                plugins[idx[n]]["status"] = True
                changed = True
            continue
        entry = {"name": n, "status": True, "description": plugin_desc(os.path.join(PLUGIN_DIR, n + ".js")), "parameters": {}}
        plugins.append(entry)  # 新登錄的放最後，自然在既有依賴下方
        idx = {p.get("name"): i for i, p in enumerate(plugins)}
        changed = True
    # 順序檢查：每個插件都要在它的依賴下方
    names_now = [p.get("name") for p in plugins]
    for n, deps in after.items():
        for dep in deps:
            if dep in names_now and n in names_now and names_now.index(n) < names_now.index(dep):
                raise RuntimeError(f"plugins.js 裡 {n} 排在 {dep} 上方，請在插件管理器把它移到下方")
            if dep not in names_now:
                raise RuntimeError(f"{n} 需要 {dep}，但 plugins.js 沒有登錄它")
    return changed


def blank_page(char_name, cmds):
    return {
        "conditions": {"actorId": 1, "actorValid": False, "itemId": 1, "itemValid": False, "selfSwitchCh": "A",
                       "selfSwitchValid": False, "switch1Id": 1, "switch1Valid": False, "switch2Id": 1,
                       "switch2Valid": False, "variableId": 1, "variableValid": False, "variableValue": 0},
        "directionFix": False,
        "image": {"characterIndex": 0, "characterName": char_name, "direction": 2, "pattern": 1, "tileId": 0},
        "list": cmds + [{"code": 0, "indent": 0, "parameters": []}],
        "moveFrequency": 3,
        "moveRoute": {"list": [{"code": 0, "parameters": []}], "repeat": True, "skippable": False, "wait": False},
        "moveSpeed": 3, "moveType": 0, "priorityType": 1, "stepAnime": False, "through": False,
        "trigger": 0, "walkAnime": True,
    }


def plugin_cmd(cmd, label, args):
    return {"code": 357, "indent": 0, "parameters": [BRIDGE, cmd, label, {k: str(v) for k, v in args.items()}]}


def text_cmds(lines):
    out = [{"code": 101, "indent": 0, "parameters": ["", 0, 0, 2, ""]}]
    out += [{"code": 401, "indent": 0, "parameters": [ln]} for ln in lines]
    return out


def demo_commands(m):
    cid = m["id"]
    ex = [k for k in (m.get("expressions") or {}) if k != "default"]
    cmds = [plugin_cmd("Show", "顯示立繪", {"slot": "center", "id": cid, "fade": 15, "wait": "true"}),
            plugin_cmd("Speaker", "設定說話者", {"slot": "center"})]
    cmds += text_cmds([f"（L2DMZ 測試）素材 {cid} 已載入。", "說話時嘴巴應該會動。"])
    if ex:
        cmds.append(plugin_cmd("Expression", "換表情", {"slot": "center", "name": ex[0]}))
    cmds.append(plugin_cmd("Motion", "播動作", {"slot": "center", "name": "hop"}))
    cmds += text_cmds([f"表情：{ex[0] if ex else 'default'}，動作：hop。"])
    cmds.append(plugin_cmd("Expression", "換表情", {"slot": "center", "name": "default"}))
    cmds.append(plugin_cmd("Hide", "隱藏立繪", {"slot": "", "fade": 15}))
    return cmds


def place_demo_event(map_path, x, y, m, force):
    with open(map_path, encoding="utf-8") as fh:
        md = json.load(fh)
    if not (0 <= x < md["width"] and 0 <= y < md["height"]):
        raise RuntimeError(f"({x},{y}) 超出地圖範圍 {md['width']}x{md['height']}")
    events = md["events"]
    name = f"L2DMZ_demo_{m['id']}"
    for ev in events:
        if ev and ev["x"] == x and ev["y"] == y:
            if ev.get("name", "").startswith("L2DMZ_demo_") and force:
                events[ev["id"]] = None
            else:
                raise RuntimeError(f"({x},{y}) 已有事件 #{ev['id']}「{ev.get('name')}」，換個位置或加 --force（只會覆蓋 L2DMZ 測試事件）")
    if not events:
        events.append(None)  # MZ 的 events[0] 固定是 null
    while len(events) > 1 and events[-1] is None:
        events.pop()
    new_id = next((i for i in range(1, len(events)) if events[i] is None), len(events))
    ev = {"id": new_id, "name": name, "note": "由 l2dmz_import.py 產生的測試事件", "pages": [blank_page("Actor1", demo_commands(m))], "x": x, "y": y}
    if new_id == len(events):
        events.append(ev)
    else:
        events[new_id] = ev
    with open(map_path, "w", encoding="utf-8") as fh:
        json.dump(md, fh, ensure_ascii=False, separators=(",", ":"))
    return new_id


def main():
    ap = argparse.ArgumentParser(description="把 l2dmz 素材清單匯入 RPG Maker MZ 專案")
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--mz-project", required=True)
    ap.add_argument("--install-plugin", action="store_true")
    ap.add_argument("--demo-event")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--json-report")
    a = ap.parse_args()

    report = {"ok": False, "actions": [], "warnings": [], "errors": []}

    def finish(code):
        report["ok"] = code == 0
        if a.json_report:
            with open(a.json_report, "w", encoding="utf-8") as fh:
                json.dump(report, fh, ensure_ascii=False, indent=2)
        for w in report["warnings"]:
            print("警告：" + w)
        for e in report["errors"]:
            print("錯誤：" + e)
        print(("完成" if code == 0 else "失敗") + ("（試跑，沒有寫檔）" if a.dry_run else ""))
        sys.exit(code)

    proj = os.path.abspath(a.mz_project)
    if not (os.path.isfile(os.path.join(proj, "index.html")) and os.path.isdir(os.path.join(proj, "js")) and os.path.isfile(os.path.join(proj, "data", "System.json"))):
        report["errors"].append(f"{proj} 不像 RPG Maker MZ 專案（要有 index.html、js/、data/System.json）")
        finish(2)
    for d in (proj, os.path.dirname(proj)):
        for mk in READONLY_MARKERS:
            if os.path.exists(os.path.join(d, mk)):
                report["errors"].append(f"{d} 有 {mk}，視為唯讀基底，拒絕寫入。請先複製一份專案再匯入。")
                finish(2)

    mpath = os.path.abspath(a.manifest)
    mdir = os.path.dirname(mpath)
    try:
        with open(mpath, encoding="utf-8") as fh:
            m = json.load(fh)
    except (OSError, ValueError) as e:
        report["errors"].append(f"讀不到清單：{e}")
        finish(1)
    errs, warns = validate(m)
    report["warnings"] += warns
    if errs:
        report["errors"] += errs
        finish(1)
    try:
        files = collect_files(m, mdir)
    except (ManifestError, OSError, ValueError, KeyError) as e:
        report["errors"].append(str(e))
        finish(1)
    missing = [f for f in files if not os.path.isfile(os.path.join(mdir, f))]
    if missing:
        report["errors"] += [f"缺檔：{f}" for f in missing]
        finish(1)
    total = sum(os.path.getsize(os.path.join(mdir, f)) for f in files)
    report["files"] = files
    report["bytes"] = total

    cid = m["id"]
    # Cubism 素材放 live2d/<id>/：PIXI 自己讀貼圖，不能被 MZ「加密圖片」加密；其他放 img/l2dmz/<id>/ 走 ImageManager
    asset_root = f"live2d/{cid}/" if m["backend"] == "cubism4" else f"img/l2dmz/{cid}/"
    img_dst = os.path.join(proj, *asset_root.strip("/").split("/"))
    data_dst = os.path.join(proj, "data", "l2dmz", cid + ".json")
    if (os.path.exists(img_dst) or os.path.exists(data_dst)) and not a.force:
        report["errors"].append(f"專案裡已有素材 {cid}，要覆蓋請加 --force")
        finish(1)

    stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_dir = os.path.join(proj, ".l2dmz_backup", stamp)

    def backup(path):
        rel = os.path.relpath(path, proj)
        dst = os.path.join(backup_dir, rel)
        if not a.dry_run:
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(path, dst)
        report["actions"].append(f"備份 {rel}")

    # 1. 複製素材
    report["actions"].append(f"複製 {len(files)} 個檔（{total/1024:.1f} KB）到 {asset_root}")
    if not a.dry_run:
        if os.path.exists(img_dst):
            shutil.rmtree(img_dst)
        for f in files:
            dst = os.path.join(img_dst, f)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(os.path.join(mdir, f), dst)
    # 2. 寫清單（拿掉 $schema，其餘原樣）
    out_m = {k: v for k, v in m.items() if k != "$schema"}
    out_m["_assetRoot"] = asset_root
    report["actions"].append(f"寫入 data/l2dmz/{cid}.json")
    if not a.dry_run:
        os.makedirs(os.path.dirname(data_dst), exist_ok=True)
        with open(data_dst, "w", encoding="utf-8") as fh:
            json.dump(out_m, fh, ensure_ascii=False, indent=1)

    # 3. 插件
    if a.install_plugin:
        need = [BRIDGE] + BACKEND_PLUGINS[m["backend"]]
        for n in need:
            src = os.path.join(PLUGIN_DIR, n + ".js")
            if not os.path.isfile(src):
                report["errors"].append(f"技能裡還沒有 {n}.js（{m['backend']} 後端尚未完成）")
                finish(1)
        pj = os.path.join(proj, "js", "plugins.js")
        plugins = read_plugins_js(pj)
        for n in need:
            dst = os.path.join(proj, "js", "plugins", n + ".js")
            src = os.path.join(PLUGIN_DIR, n + ".js")
            if os.path.isfile(dst):
                with open(dst, "rb") as f1, open(src, "rb") as f2:
                    same = f1.read() == f2.read()
                if same:
                    continue
                backup(dst)
            report["actions"].append(f"複製插件 js/plugins/{n}.js")
            if not a.dry_run:
                shutil.copy2(src, dst)
        after = {n: [BRIDGE] for n in need if n not in (BRIDGE, "Portrait25DCore")}
        if m["backend"] == "portrait25d":
            after["L2DMZ_Backend_Portrait25D"].append("Portrait25DCore")
            if any(p.get("name") == "Portrait25D_MZ" and p.get("status") for p in plugins):
                report["warnings"].append("專案也啟用了 Portrait25D_MZ：兩套立繪系統並存不會衝突，但同一角色別兩邊都顯示")
        if m["backend"] == "cubism4":
            for lib in VENDOR_LIBS:
                dst = os.path.join(proj, "js", "libs", lib)
                if not os.path.isfile(dst):
                    report["actions"].append(f"複製 js/libs/{lib}（MIT）")
                    if not a.dry_run:
                        shutil.copy2(os.path.join(SKILL_ROOT, "vendor", lib), dst)
        if ensure_plugins(plugins, need, after):
            backup(pj)
            report["actions"].append("更新 js/plugins.js（登錄並啟用）")
            if not a.dry_run:
                write_plugins_js(pj, plugins)
        if m["backend"] == "cubism4" and not os.path.isfile(os.path.join(proj, "js", "libs", "live2dcubismcore.min.js")):
            report["warnings"].append("js/libs/ 還沒有 live2dcubismcore.min.js：請自行到 Live2D 官網下載 Cubism SDK for Web，確認授權條件後把 Core 放進去（本技能不附帶、不散布）")

    # 4. 測試事件
    if a.demo_event:
        try:
            mp, x, y = (int(v) for v in a.demo_event.split(":"))
        except ValueError:
            report["errors"].append("--demo-event 格式是 地圖ID:X:Y，例如 1:8:5")
            finish(2)
        map_path = os.path.join(proj, "data", f"Map{mp:03d}.json")
        if not os.path.isfile(map_path):
            report["errors"].append(f"找不到 data/Map{mp:03d}.json")
            finish(2)
        backup(map_path)
        if a.dry_run:
            report["actions"].append(f"（試跑）會在 Map{mp:03d} ({x},{y}) 放測試事件")
        else:
            try:
                eid = place_demo_event(map_path, x, y, m, a.force)
            except RuntimeError as e:
                report["errors"].append(str(e))
                finish(1)
            report["actions"].append(f"Map{mp:03d} ({x},{y}) 放入測試事件 #{eid}")

    for act in report["actions"]:
        print("・" + act)
    finish(0)


if __name__ == "__main__":
    main()
