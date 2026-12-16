---
name: portrait25d-rig-pipeline
description: 【步驟 1】可商用的 2.5D 動態立繪拆層與動態 CG 製作產線（Clean-Room MIT）。依畫風與動作幅度自動分流：高解析動漫立繪採「10–12 層純語意大部件（#00FF00 綠幕或透明 PNG）＋ gl.LINEAR 柔邊去綠幕 ＋ 寬度守恆髮絲與完整橢圓虹膜」；像素風與大幅度肢體動作採「無縫循環動態 CG 影片（FFmpeg VP9）」。產出可直接銜接步驟 2（step2-mz-import）匯入 RPG Maker MZ。
---

# 步驟 1：可商用 2.5D 動態立繪與動態 CG 製作產線（`step1-portrait-rig`）

本技能為**獨立研究並經 5 種路線（A/B/C/D/E）與 11 輪視覺驗收迭代後所獨立開發**之 2.5D 動態立繪製作規範（MIT License，Clean-Room）。未讀取、下載、複製或改寫任何 AGPL-3.0 專案之原始碼、技能檔或非商用素材，零專有 SDK 依賴。

> **如何銜接步驟 2**：完成本步驟產出同尺寸分層資料夾後，直接交給 [`../step2-mz-import/tools/l2dmz_from_layers.py`](../step2-mz-import/tools/l2dmz_from_layers.py) 即可自動去背、Tight-BBox 裁切並匯入 RPG Maker MZ。

---

## 零、商業授權紅線（HARD COMPLIANCE GATE）

1. **嚴禁引入 Copyleft／非商用來源**：禁止讀取、複製或整合 AGPL-3.0／CC BY-NC-ND 等非商用專案之程式碼、Prompt 或範例圖；禁止將第三方版權或同人測試圖納入商業發行。
2. **零專有 SDK 依賴**：輸出純標準圖層（`.png` / `.jpg`）與開放 JSON 清單，無需任何專有 `.moc3` 格式；商業宣傳請避免使用「Live2D」註冊商標，建議標示為「2.5D 動態立繪」。
3. **本機依賴皆採寬鬆授權**：Python 腳本僅使用 `Pillow`（HPND）、`NumPy`（BSD-3-Clause）、`OpenCV`（Apache-2.0）；動態 CG 影片優先採 **WebM VP9（BSD 授權）**。

---

## 一、商業三軌分流決策（開工前必先選型）

| 產線模式 | 最佳適用場景 | 核心技術方案 | 實測結論 |
| --- | --- | --- | --- |
| **Mode 1：高解析動漫 2.5D 互動立繪（主力）** | 二次元／賽璐璐／厚塗主角與對話立繪（需眨眼、對嘴、視線追蹤、微風髮絲） | **10–12 層純語意大部件**（`#00FF00` 綠幕或透明 PNG）＋ `gl.LINEAR` 柔邊去背 ＋ 分級網格 | 畫質達商業級、0 鋸齒、檔案小、可直接匯入步驟 2 MZ 插件。 |
| **Mode 2：輕量動態 CG（Flow-Shader）** | NPC、靜態插畫微動態、背景壁紙 | 2–4 粗層 ＋ GLSL 水波／光影 Shader | 成本最低、適合大量場景微動態。 |
| **Mode 3：動態 CG 循環影片（像素風／大動作首選）** | **低解析像素風立繪**、**大幅度肢體動作**（如無袖手臂彎肘 140° 舉手捂臉、轉身、揮劍） | 影片生成模型 ＋ [`scripts/make_cg_seamless_loop.py`](scripts/make_cg_seamless_loop.py) → 無音軌 `.webm` | 像素風眼寬過窄易露鋸齒；無袖手臂大幅彎曲易發生 2D LBS 關節塌陷，走影片最乾淨。 |

---

## 二、Mode 1 標準作業流：10–12 層語意拆層配方

> **前置去遮擋**：若原圖有手臂或道具遮擋臉部，先執行 1 次「去遮擋原畫風還原補繪」產出乾淨基準母圖，再以同一基準母圖單跳（Single-Hop）拆出各層。

### 2.1 標準圖層命名（直接對應步驟 2 `l2dmz_from_layers.py` 自動辨識）

| 序號 | 建議檔名（同畫布尺寸） | 負責部位與必守規格 |
| --- | --- | --- |
| `01` | `01_tail`（可選） | 獨立尾巴／背後飾物（若與後髮共圖且在綠幕不相連，用連通塊分離成獨立圖，**嚴禁斜線硬切**） |
| `02` | `02_back_hair` | 無馬尾版後髮本體（補繪被身體遮擋區域） |
| `02b` | `02b_left_twintail`（可選） | 獨立長馬尾／雙馬尾（凡獨立大幅擺動的馬尾必單獨拆層） |
| `03` | `03_body` | **未切斷肩膀的連續軀幹＋雙臂＋延伸頸柱（`+25~30px`）** |
| `04` | `04_face` | 純膚色素臉底（無五官、無瀏海、無斷頸切口；眨眼保留同臉底防跳頸） |
| `05` | `05_eye_sclera` | 純眼白遮罩層 |
| `06` | `06_eye_irises` | **完整橢圓／圓形虹膜層**（補齊被上眼皮遮住的上半圓弧，大角度移動 0 切平畸形） |
| `07` | `07_eyelashes_brows` | 上睫毛與雙眉（勿畫下眼瞼細線，防眨眼時臉頰浮出黑條） |
| `08` | `08_mouth` | 獨立嘴部（差分口型可命名 `08_mouth@a` / `@o` / `@e` / `@closed`） |
| `09` | `09_front_bangs` | 前瀏海與兩側長鬢角 |
| `10` | `10_hat_front` / `10_hat_back` | 頭飾／帽子（若跨後髮前後，拆為前後兩層消除交界線） |

*(表情差分檔名格式：`<部位檔名>@<表情名>`，例如 `07_eyelashes_brows@smile.jpg` ＋ `08_mouth@smile.jpg`，步驟 2 匯入器會自動合成 `smile` 表情。)*

### 2.2 AI 拆層呼叫紀律與斷點續跑
1. **單跳提取、嚴禁自動重試**：每層以同一無遮擋基準母圖單跳生成，提示詞鎖定 `Call generate_image ONCE ONLY`，並附通用鎖格尾綴：
   > `Strict 0px coordinate lock, exact same aspect ratio and framing, solid flat pure chroma green background #00FF00 (no gradient, no shadow), preserve exact anime lineart and colors.`
2. **省額度連通塊合生**：在 `#00FF00` 綠幕上彼此不相連的孤島（如後髮＋尾巴、左右獸耳、左右腿、AIUEO 五嘴型），可合生 1 張再用 OpenCV 連通塊 0 額度拆分。
3. **跨輪斷點進度表（`progress.json`）**：凡拆解 `≥12 張` 先建立 `progress.json` 記錄各層 `done`/`pending` 狀態，遇 API 配額上限（`429`）立即落盤停跑，重置後僅補跑 `pending` 層，確保 0 報廢。

---

## 三、10 條實戰踩坑鐵律

1. **淘汰 Python 多邊形硬切重疊層**：重疊區一律語意拆層；Python 僅用於綠幕孤島連通塊分離與去背驗收（[`scripts/chroma_clean_and_verify.py`](scripts/chroma_clean_and_verify.py)）。
2. **嚴禁幾何斜線硬切共用動態層**：後髮與尾巴等不相連孤島一律走連通塊分離成獨立圖。
3. **長馬尾／雙馬尾／獸耳必獨立拆層**：避免擺動時拉扯肩旁後髮或頭部網格。
4. **髮絲寬度守恆 1D 擺盪**：前瀏海與兩側鬢角之水平位移 `swayX(y)` 僅依垂直距離 `y` 變化，嚴禁同髮束寬度內跨 `x` 設相位差（防「水波忽寬忽細」），並加弧長守恆微抬 `swayY`。
5. **高解析動漫採 `gl.LINEAR` ＋ `smoothstep` 柔邊去綠幕 ＋ RGB 邊緣外擴**：搭配上睫毛半透明邊壓暗與濾除下眼瞼細線。
6. **完整橢圓虹膜 ＋ 遮罩裁切**：虹膜必補齊上半圓弧並微上提藏入上睫毛下緣。
7. **上半身 35% 腰部聯動 ＋ 頸部 Glue 縫合 ＋ 同臉底閉眼**：根除僵硬搖頭與斷頸閃跳。
8. **裸露無袖手臂不切肩、不做 >90° LBS 彎折**：防止 Candy-Wrapper 體積壓扁塌陷；大幅度肢體動作走 Mode 3 影片。
9. **低解析像素風直接走 Mode 3 動畫**：避免極窄眼睛與 JPEG 綠邊鋸齒。
10. **每層視覺閉環驗收**：每產出一層必先檢視原圖與 2× 放大特寫，確認 0 綠邊、0 切角、0 錯位才進入步驟 2。

---

## 四、Mode 3：動態 CG 無縫循環影片規範

- **鎖鏡頭微動態 4 段公式**：
  1. `[Block 0]` `Locked static tripod camera, zero camera pan, zero zoom, zero tilt, zero scene drift.`
  2. `[Block 1]` 1–2 個輕微主體動作（髮絲輕拂、緩慢眨眼、呼吸起伏）。
  3. `[Block 2]` 1–2 個可循環環境粒子（花瓣、細雨、水波、光塵）。
  4. `[Block 3]` `Preserve exact art style, lighting, architecture, and facial identity of the first frame. Seamless tranquil loop.`
- **本機 FFmpeg 無音軌無縫循環＋3×2 抽幀驗片**：
  ```bash
  python3 scripts/make_cg_seamless_loop.py \
    --input "<原始動態CG影片>" \
    --output "<輸出無縫循環.webm>" \
    --mode xfade --xfade 1.2 --codec vp9 --crf 26 \
    --contact-sheet "<輸出3x2驗片圖.png>"
  ```

詳細 5 種路線對照見 [`references/decomposition_benchmark_log.md`](references/decomposition_benchmark_log.md)；進階骨架分層規格見 [`references/rig_schema_and_layers.md`](references/rig_schema_and_layers.md)。
