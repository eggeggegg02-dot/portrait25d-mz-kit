# Portrait25D-MZ-Kit — RPG Maker MZ 原生 2.5D 動態立繪製作與匯入工具組

**Language / 語言 / 言語：** [English](README.md) | **繁體中文** | [日本語](README.ja.md) | [🎮 Steam 工作坊完整試玩專案](https://steamcommunity.com/sharedfiles/filedetails/?id=3859663744)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.2.0-green.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/releases)
[![Steam Workshop](https://img.shields.io/badge/Steam-Workshop%20Demo-1b2838.svg)](https://steamcommunity.com/sharedfiles/filedetails/?id=3859663744)

![RPG Maker MZ 雙角色 2.5D 動態立繪實機動態預覽](samples/previews/demo_showcase.gif)

一套**模組化、零專有 SDK 依賴、程式碼採 MIT 開源授權**的 2.5D 分層動態立繪產線與 **RPG Maker MZ（PixiJS 5.3.12）** 原生 `PIXI.Mesh` 整合工具組。  
內附兩組開箱即用的原生半身像教學範例（**紅圍巾女主角 `heroine` 8 部件** 與 **貓女 `catgirl` 12 部件，含獨立雙貓耳抽動／飛機耳、右下蓬鬆貓尾擺動與 `> <` 害羞擠眼表情**），可直接複製進任意 RPG Maker MZ 專案體驗！

---

## 一、核心特色（v0.2.0）

- **100% 原生 PixiJS 5.3.12 整合**：立繪直接掛載於 `_spriteset` 與 `_windowLayer` 之間（不覆蓋對話框、不額外建立第二個 WebGL Context）。
- **完整相容 MZ「部署 → 加密圖片（`.png_`）」**：全數圖片經由原生 `ImageManager.loadBitmap` 載入，實機加密部署打包測試正常顯示。
- **多槽位對話演出**：支援 `left` / `center` / `right` 與自訂槽位、平滑淡入淡出、緩動移動、**說話者高亮＋非說話者自動暗化**、**僅高亮說話者追蹤滑鼠（黯淡角色維持自然待機）**。
- **`Window_Message` 自動對嘴**：事件無須每句手動呼叫開嘴指令，對話文字逐字顯示時自動驅動說話者嘴型同步。
- **豐富角色動態物理**：呼吸起伏、自然眨眼、眼球遮罩追蹤、寬度守恆髮絲擺動、**雙貓耳獨立週期抽動與 `±25°` 飛機耳**、**貓尾 S 曲線搖擺**、**雙頰高斯粉紅紅暈**與 **`> <` 害羞擠眼表情切換**。
- **存讀檔與跨場景持久**：立繪狀態自動寫入 `$gameSystem`，支援「地圖 ↔ 選單 ↔ 存檔 ↔ 讀檔」與戰鬥場景自動恢復，零 GPU 貼圖洩漏。
- **兩步驟自由組合**：
  - **步驟 1（[`step1-portrait-rig/`](step1-portrait-rig/)）**：單張靜態圖 → AI 語意分層素材／無縫循環動態 CG 規範。
  - **步驟 2（[`step2-mz-import/`](step2-mz-import/)）**：免 AI 離線打包匯入工具（支援自製分層 PNG／綠幕分層圖，亦支援合法授權 Cubism 3/4 模型）。

---

## 二、3 分鐘快速上手教學（原生貓女 ＋ 女主角雙人範例）

### 第 1 步：把教學範例包複製進你的 RPG Maker MZ 專案
將本儲存庫的 [`samples/mz_ready_pack/`](samples/mz_ready_pack/) 內全部資料夾（`data/`、`img/`、`js/`）直接複製並合併至你的 RPG Maker MZ 專案根目錄：

```text
<你的 MZ 專案>/
├── data/portraits25d/
│   ├── catgirl.json
│   └── heroine.json
├── img/portraits25d/
│   ├── catgirl/  (12 張去背 Tight-BBox PNG，含貓耳、貓尾、> < 害羞眼)
│   └── heroine/  (8 張去背 Tight-BBox PNG)
└── js/plugins/
    ├── Portrait25DCore.js
    └── Portrait25D_MZ.js
```

### 第 2 步：在插件管理器依序啟用兩個插件
開啟 RPG Maker MZ → **工具 → 插件管理**，新增並啟用以下兩個插件（**順序不可顛倒**）：
1. `Portrait25DCore`（必須在上方）
2. `Portrait25D_MZ`（在下方；可依需求調整 `autoLipSync` 自動對嘴與 `nonSpeakerDim` 非說話者亮度）

### 第 3 步：建立雙人互動對話事件
在地圖上建立一個 NPC 事件，依序加入以下「插件指令（`Portrait25D_MZ`）」與「顯示文章」：

1. **顯示左側紅圍巾女主角**：`ShowPortrait` → `slot: left`, `charId: heroine`, `x: 215`, `y: 320`, `scale: 0.45`, `fadeDuration: 16`, `waitForLoad: true`
2. **顯示右側貓女**：`ShowPortrait` → `slot: right`, `charId: catgirl`, `x: 600`, `y: 320`, `scale: 0.45`, `fadeDuration: 16`, `waitForLoad: true`
3. **女主角說話（自動對嘴＋高亮＋追蹤滑鼠，右側貓女自動暗化待機）**：
   - `SetSpeaker` → `slot: left`
   - 顯示文章：`紅圍巾女主角`：「我是 8 層分層動態立繪，對話時會自動對嘴！」
4. **換貓女說話＋觸發 `> <` 害羞臉紅與飛機耳**：
   - `SetSpeaker` → `slot: right`
   - `SetPose` → `slot: right`, `pose: poke`
   - 顯示文章：`貓女`：「喵呀！不要突然戳我的臉頰啦～（`> <` 害羞＋雙耳微壓）」
5. **說完恢復正常表情或退場**：
   - `SetPose` → `slot: right`, `pose: default`（立即恢復原本的琥珀貓眼與直立雙耳）
   - 結束時呼叫 `HideAllPortraits` → `fadeDuration: 16`

---

## 三、匯入你自己的角色立繪（免 AI 離線工具）

當你依照 [`step1-portrait-rig/SKILL.md`](step1-portrait-rig/SKILL.md) 或繪圖軟體準備好同尺寸分層圖（透明 `.png` 或 `#00FF00` 綠幕 `.jpg`）後，執行離線打包工具即可自動完成柔邊去背、Tight-BBox 裁切、自動樞軸計算與安裝插件：

```bash
python step2-mz-import/tools/Portrait25D_MZ_Importer.py \
  --src ./my_character_layers \
  --mz-project ./MyMZGame \
  --char-id my_hero \
  --max-size 0   # 0=維持 1024px 高解析 (<2 MB)；可改 768 (~0.9 MB) 或 512 (<0.5 MB)
```
*(直接不帶參數執行 `Portrait25D_MZ_Importer.py` 即可開啟圖形視窗介面，內建輸出畫布上限下拉選單，免輸入指令。)*

### 實測單角色容量與記憶體開銷（單角色可輕鬆壓在 **2 MB 以內**！）

受惠於自動 **Tight-BBox 緊密裁切**（裁除 78%–88% 透明廢畫素）與分級輕量網格（~2,000–2,500 頂點），完整可動的 2.5D 立繪非常省空間：

| 輸出規格（`--max-size`） | 範例實測／預估磁碟大小（含全部 PNG + JSON） | GPU 顯存（解壓貼圖） | 系統 RAM（頂點與狀態） | 適用情境 |
| --- | --- | --- | --- | --- |
| **`1024px` 原尺寸（預設）** | **`1.44 MB`**（貓女 12 層）／ **`1.87 MB`**（女主角 8 層） | `5.5 – 6.9 MB` | `< 0.2 MB` | 1080p/2K 桌機版高解析主役立繪 |
| **`768px` 平衡版** | 約 **`0.8 – 1.0 MB`** | `3.0 – 3.9 MB` | `< 0.2 MB` | 多角色長篇 RPG（推薦） |
| **`512px` 超輕量版** | 約 **`0.35 – 0.48 MB`**（不到半 MB） | `1.3 – 1.7 MB` | `< 0.2 MB` | 網頁版 / 手機版 / 30+ 角色大作（仍比 MZ 原生 `330×350` 半身像清晰 1.5 倍） |

如需同時相容合法授權的 Cubism 3/4 模型，請參閱 [`step2-mz-import/SKILL.md`](step2-mz-import/SKILL.md) 的統一橋接管線（`L2DMZ_Bridge.js`）。

---

## 四、授權與素材分離聲明（商業使用必讀）

| 項目 | 授權條款 | 說明 |
| --- | --- | --- |
| **本專案程式碼、插件、Python 工具、技能與教學文件** | **MIT License** | 可自由用於個人或商業遊戲，零授權費、無營收門檻。 |
| **`samples/mz_ready_pack/img/portraits25d/` 範例立繪圖檔** | **RPG Maker MZ RTP 範例衍生素材（非 MIT）** | 改製自 RPG Maker MZ 內建原生半身像，**僅供 RPG Maker MZ 專案與 Steam 工作坊教學示範使用**（須遵守 KADOKAWA / Gotcha Gotcha Games 之 RPG Maker MZ 使用條款）。若移作其他引擎或獨立商業散布，請替換為你自己的原創美術圖。 |

- **非關聯聲明**：RPG Maker MZ 為 KADOKAWA / Gotcha Gotcha Games 產品；「Live2D」為 Live2D Inc. 註冊商標。本儲存庫**不含** `rmmz_*.js` 或 `live2dcubismcore.min.js`。

---

## 五、AI 輔助開發聲明（AI-Assisted Notice）

本開源專案由作者結合 AI 開發工具（Antigravity / Gemini、Claude 與 GPT 跨平台審查）輔助開發，並經真實 RPG Maker MZ 加密部署與瀏覽器實機雙人互動驗證。所有自研程式碼與文件皆採 Clean-Room 獨立開發。全文（中／英／日三語）見 [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md)。

---

## 六、文件與版本紀錄

- **版本更新摘要**：[`CHANGELOG.md`](CHANGELOG.md)
- **詳細研發迭代與實測避坑紀錄（已去敏）**：[`docs/DEV_ITERATION_HISTORY.md`](docs/DEV_ITERATION_HISTORY.md)
- **Steam 工作坊三語介紹貼文（BBCode）**：[`steam_workshop/STEAM_WORKSHOP_TRILINGUAL.bbcode.txt`](steam_workshop/STEAM_WORKSHOP_TRILINGUAL.bbcode.txt)
- **範例包與素材授權說明**：[`samples/README.md`](samples/README.md)
