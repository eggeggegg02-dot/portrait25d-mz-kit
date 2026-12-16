# Changelog

All notable changes to **Portrait25D-MZ-Kit** (Step 1: Layered 2.5D Portrait Rigging + Step 2: RPG Maker MZ Import) are documented in this file.

> 本紀錄已完成去敏（移除所有本機磁碟路徑、個資與第三方測試圖參考），詳細研發踩坑與逐版實驗紀錄見 [docs/DEV_ITERATION_HISTORY.md](docs/DEV_ITERATION_HISTORY.md)。

---

## [v0.1.3] - 2026-12-17

### Added & Changed
- Added GitHub Actions CI workflow (`.github/workflows/ci.yml`): Python `py_compile`, JS `node --check`, JSON schema/manifest validation, and `l2dmz_import.py --dry-run` against `examples/placeholder_girl` (without requiring official MZ engine files).
- Marked the Cubism 3/4 backend as **Experimental** across EN / ZH-TW / JA READMEs, and documented known limitations (`Scene_Battle` untested, `run_test.sh` prerequisites).
- Standardized `LICENSE` copyright holder to `eggeggegg02 and Contributors`.

---

## [v0.1.2] - 2026-12-17

### Changed — English Default Plugin Manager UI (`/*:` + `/*:zh_TW` + `/*:ja`)
- **English**: Updated `L2DMZ_Bridge.js`, `L2DMZ_Backend_Portrait25D.js`, and `L2DMZ_Backend_Cubism.js` so the default RPG Maker MZ Plugin Manager header (`/*:`) is English, with dedicated `/*:zh_TW` and `/*:ja` localized blocks (all `@param` / `@command` / `@arg` keys remain 100% unchanged).
- **繁體中文**：將三支 MZ 插件的預設插件管理器標頭（`/*:`）改為英文，並保留完整 `/*:zh_TW` 繁中與 `/*:ja` 日文語系區塊（所有參數與指令鍵名 100% 相容不變）。
- **日本語**：3 本の MZ プラグインのデフォルトヘッダー（`/*:`）を英語に変更し、`/*:zh_TW`・`/*:ja` の多言語ブロックを追加しました（パラメータ・コマンド識別子は 100% 互換）。

---

## [v0.1.1] - 2026-12-17

### Added — Trilingual Documentation (EN / ZH-TW / JA)
- **English**: Added full English-first [`README.md`](README.md), Traditional Chinese [`README.zh-TW.md`](README.zh-TW.md), and Japanese [`README.ja.md`](README.ja.md) with cross-language switcher links at the top of each guide.
- **繁體中文**：補齊中日英三語完整說明文件（英文主頁 `README.md`、繁中 `README.zh-TW.md`、日文 `README.ja.md`），並於各頁頂部加入一鍵語系切換導覽。
- **日本語**：英語メインの `README.md`、繁体字中国語版 `README.zh-TW.md`、日本語版 `README.ja.md` の三言語ドキュメントを整備し、ページ上部から相互切替できるようにしました。

---

## [v0.1.0] - 2026-12-16

### Added — Step 1 (`step1-portrait-rig/`: 單張靜態圖 → 分層 2.5D 動態立繪素材)
- 建立 100% Clean-Room 商用安全拆層與動態產線技能（`step1-portrait-rig/SKILL.md`）。
- 確立 **商業三軌分流原則**：
  - **Mode 1（高解析動漫立繪）**：10–12 層純 AI 語意大部件（`#00FF00` 綠幕或透明 PNG）＋ `gl.LINEAR` 柔邊去綠幕 ＋ 分級網格變形。
  - **Mode 2（輕量動態 CG）**：2–4 粗層 ＋ GLSL 水波／光影 Shader。
  - **Mode 3（像素風立繪與大幅度肢體動作）**：改走本機影片循環管線（`scripts/make_cg_seamless_loop.py`，輸出無音軌 VP9 `.webm` 與 3×2 抽幀驗片圖），避免像素鋸齒與 2D LBS 關節壓扁塌陷。
- 納入 11 輪實機迭代驗證之 10 條工程避坑鐵律（連通塊分離孤島、獨立長馬尾層、髮絲寬度守恆 1D 擺盪、完整橢圓虹膜補全、上睫毛抗鋸齒暗邊與濾除下眼瞼雜線、無袖肩頭不硬切、`progress.json` 跨輪斷點續跑）。
- 提供離線去背與檢查腳本 `scripts/chroma_clean_and_verify.py` 與無縫循環腳本 `scripts/make_cg_seamless_loop.py`。

### Added — Step 2 (`step2-mz-import/`: 動態立繪素材 → RPG Maker MZ 原生整合)
- 完成「**兩入口、一出口**」統一整合架構（詳見 `docs/DESIGN_STEP2_MZ_IMPORT.md` 與 `step2-mz-import/SKILL.md`）：
  - **入口 A（Cubism 3/4 模型）**：`tools/l2dmz_from_cubism.py` ＋ `plugins/L2DMZ_Backend_Cubism.js` ＋ `vendor/pixi-live2d-display-0.3.1.cubism4.min.js`（MIT；Cubism Core 由使用者自行向官方下載）。
  - **入口 B（分層立繪／Portrait25D）**：`tools/l2dmz_from_layers.py`（支援 NB3 綠幕分層圖、畫師透明 PNG、已打包 Portrait25D，自動柔邊去背、Tight-BBox 裁切與表情／嘴型差分打包）＋ `plugins/Portrait25DCore.js`（零渲染器依賴純 JS 動畫核心）＋ `plugins/L2DMZ_Backend_Portrait25D.js`。
  - **統一出口插件**：`plugins/L2DMZ_Bridge.js`（原生 PixiJS `5.3.12` 顯示樹整合，支援多槽位、錨點、淡入淡出、移動緩動、說話者高亮與暗化、`Window_Message` 自動對嘴、通用動作 `hop`/`shake`/`nod`、`$gameSystem` 存讀檔持久與場景往返還原、MZ「加密圖片」部署相容、內建 `static` 後端）。
  - **共用清單 Schema**：`schema/l2dmz.manifest.schema.json`。
  - **自動化無頭瀏覽器測試套件**：`tests/l2dmz_headless_test.js` ＋ `tests/run_test.sh`，於 RPG Maker MZ 1.10.0 空白專案驗證 `static`、已打包 `Portrait25D` 與 NB3 綠幕還原流程皆 **14/14 通過**。
- 補齊公開開源必備文件：`README.md`、`LICENSE`（MIT）、`docs/AI_ASSISTED_NOTICE.md`（繁中／英文／日文）、`docs/DEV_ITERATION_HISTORY.md`。
