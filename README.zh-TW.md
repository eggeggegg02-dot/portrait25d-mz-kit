# Portrait25D-MZ-Kit — 2.5D 動態立繪製作與 RPG Maker MZ 整合工具組

[English](README.md) · **繁體中文** · [日本語](README.ja.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.1.3-green.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/releases)

一套**模組化、可商用（MIT License）**的 2.5D 動態立繪產線與 **RPG Maker MZ（PixiJS 5.3.12）** 原生整合工具組。  
專為獨立遊戲開發者設計，將工作流拆分為可自由組合的**兩大獨立步驟**：

| 使用情境 | 你要用的目錄 | 適用對象 |
| --- | --- | --- |
| **只做步驟 1（生圖／拆層）** | [`step1-portrait-rig/`](step1-portrait-rig/) | 只有一張靜態立繪，想透過 AI 語意拆層或離線腳本產出乾淨分層圖（含高解析動漫與動態 CG 循環影片分流規範） |
| **只做步驟 2（匯入 MZ）** | [`step2-mz-import/`](step2-mz-import/) | 已經有**分層 PNG／綠幕分層圖**，或已經有**合法授權的 Live2D Cubism 3/4 模型（`.model3.json`）**，想直接匯入 RPG Maker MZ 事件使用 |
| **步驟 1 + 2 一條龍** | `step1-portrait-rig/` → `step2-mz-import/` | 從一張靜態圖一路拆層、打包、自動匯入 RPG Maker MZ 並跑自動化無頭瀏覽器驗收 |

---

## 一、整體架構（兩步驟 × 兩入口 × 統一出口）

```text
[步驟 1：單張靜態立繪 → 分層素材]（step1-portrait-rig/）
  單張高解析立繪 ──▶ 10–12 層純語意拆層（#00FF00 綠幕 .jpg 或透明 .png）
  像素風／大動作 ──▶ Mode 3 動態 CG 無縫循環影片（scripts/make_cg_seamless_loop.py）
                                    │
                                    ▼
[步驟 2：動態立繪 → RPG Maker MZ]（step2-mz-import/）
  入口 A：Cubism 3/4 模型 (*.model3.json) ── tools/l2dmz_from_cubism.py ─┐
  入口 B：步驟 1 分層圖 / 畫師 PNG / Rig  ── tools/l2dmz_from_layers.py ─┤
                                                                         ▼
                                               共用素材清單 (l2dmz.manifest.json)
                                                                         │
                                             tools/l2dmz_import.py（自動備份與登錄）
                                                                         ▼
                              RPG Maker MZ 專案（L2DMZ_Bridge.js ＋ 對應 Backend）
                     多槽位 / 淡入淡出 / 說話者高亮暗化 / 自動對嘴 / 存讀檔 / 加密圖片相容
```

---

## 二、快速開始

### 情境 A：只用步驟 1（把一張靜態立繪拆成 2.5D 分層素材）
1. 閱讀 [`step1-portrait-rig/SKILL.md`](step1-portrait-rig/SKILL.md)，依畫風與動作幅度選擇 Mode 1（高解析互動立繪）、Mode 2（輕量 Shader CG）或 Mode 3（無縫循環動態 CG 影片）。
2. 若產出為 `#00FF00` 綠幕分層圖，可搭配 [`step1-portrait-rig/scripts/chroma_clean_and_verify.py`](step1-portrait-rig/scripts/chroma_clean_and_verify.py) 驗收；若做動態 CG 影片，執行 [`step1-portrait-rig/scripts/make_cg_seamless_loop.py`](step1-portrait-rig/scripts/make_cg_seamless_loop.py)。

### 情境 B：只用步驟 2（把現成素材匯入 RPG Maker MZ）
詳見 [`step2-mz-import/SKILL.md`](step2-mz-import/SKILL.md)：
- **入口 B（分層圖 / Portrait25D，零第三方 SDK 授權風險）**：
  ```bash
  python3 step2-mz-import/tools/l2dmz_from_layers.py \
    --src <分層圖資料夾> \
    --id <角色ID> \
    --out <輸出素材資料夾> \
    --license "<素材授權>" \
    --import-to <MZ專案資料夾> --install-plugin --demo-event 1:8:5
  ```
- **入口 A（已授權 Cubism 3/4 模型 — 實驗性）**：
  ```bash
  python3 step2-mz-import/tools/l2dmz_from_cubism.py \
    --model3 <模型資料夾>/<名稱>.model3.json \
    --id <角色ID> \
    --out <輸出素材資料夾> \
    --license "<模型授權>" \
    --import-to <MZ專案資料夾> --install-plugin --demo-event 1:8:5
  ```
  *(註：Cubism 3/4 路線目前標示為**實驗性（Experimental）**，已完成程式庫串接與語法檢查，尚待有合法授權 Live2D 模型的開發者協助實機端對端測試。Cubism Core `live2dcubismcore.min.js` 須自行至 Live2D 官網下載並放入 `<MZ專案>/js/libs/`，本儲存庫不代為散布。)*
- **自動化無頭瀏覽器驗收** *(需由使用者自備含官方引擎檔的本機 RPG Maker MZ 專案，以及 Node.js ＋ Playwright Chromium)*：
  ```bash
  bash step2-mz-import/tests/run_test.sh <MZ專案資料夾> <測試輸出資料夾> --id=<角色ID>
  ```

### 已知限制（`v0.1.x`）
- **戰鬥場景（`Scene_Battle`）**：目前主要於地圖場景（`Scene_Map`）實測通過，戰鬥場景尚未完整實測。
- **Cubism 3/4 路線**：目前為**實驗性**，歡迎持有合法授權模型的開發者回報實機測試結果。
- **步驟 1 Mode 2 / Mode 3 統一後端**：Mode 2 Shader 與 Mode 3 `.webm` 影片後端規劃於後續版本補齊。

### 情境 C：步驟 1 + 2 一條龍
1. 依 `step1-portrait-rig/SKILL.md` 產出同尺寸分層圖資料夾（檔名含部位詞如 `02b_back_hair`, `03_body`, `04_face`, `05_eye_sclera`, `06_eye_irises`, `07_eyelashes_brows`, `08_mouth`, `09_front_bangs`；表情差分用 `<部位>@<表情名>`）。
2. 直接將該資料夾餵給 `step2-mz-import/tools/l2dmz_from_layers.py --src ... --import-to <MZ專案> --install-plugin`，一步完成柔邊去背、Tight-BBox 裁切、生成 `l2dmz.manifest.json` 與匯入 MZ！

---

## 三、授權與商業使用說明

| 項目 | 入口 B（Portrait25D 分層網格） | 入口 A（Cubism 3/4 模型） |
| --- | --- | --- |
| **本專案程式碼** | MIT License（零授權費、無營收門檻） | MIT License（含 MIT `pixi-live2d-display 0.3.1`） |
| **執行期專有依賴** | **無**（純 JS `Portrait25DCore.js` ＋ MZ 原生 PixiJS） | 需使用者自備 Live2D Cubism Core（依 Live2D 官方條款） |
| **MZ「加密圖片」部署** | ✅ 相容（經 `ImageManager` 載入 `img/l2dmz/<id>/`） | 獨立目錄 `live2d/<id>/`（避開加密） |

- **非關聯聲明**：「Live2D」為 Live2D Inc. 註冊商標；RPG Maker MZ 為 KADOKAWA / Gotcha Gotcha Games 產品。本儲存庫**不含** `rmmz_*.js`、`live2dcubismcore.min.js` 或任何第三方受版權保護之角色美術圖。

---

## 四、AI 輔助開發聲明（AI-Assisted Notice）

- **繁體中文**：本開源專案由作者結合 AI 工具（Antigravity / Gemini、Claude、GPT 跨平台審查）輔助開發，並經真實 RPG Maker MZ 加密部署實測與無頭 Chromium 自動化測試（14/14 通過）驗證。所有自研程式碼與文件皆採 Clean-Room 獨立開發，不含任何 AGPL-3.0 或非商用來源。詳見 [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md)。
- **English**: This project was developed by the author with AI assistance (Antigravity / Gemini, Claude, and GPT reviews) and verified via real RPG Maker MZ encrypted-image builds and automated headless Chromium tests (14/14 passed). All original code is clean-room MIT licensed. See [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md).
- **日本語**：本プロジェクトは作者が AI 開発ツール（Antigravity / Gemini、Claude、GPT）の支援を受けて開発し、RPG Maker MZ 実機ビルドおよびヘッドレス Chromium 自動テスト（14/14 合格）で検証済みです。詳細は [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md) をご覧ください。

---

## 五、文件與版本紀錄

- **版本更新摘要**：[`CHANGELOG.md`](CHANGELOG.md)
- **詳細研發迭代與實測踩坑紀錄（已去敏）**：[`docs/DEV_ITERATION_HISTORY.md`](docs/DEV_ITERATION_HISTORY.md)
- **步驟 2 設計說明**：[`docs/DESIGN_STEP2_MZ_IMPORT.md`](docs/DESIGN_STEP2_MZ_IMPORT.md)
- **AI 輔助開發聲明全文**：[`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md)
