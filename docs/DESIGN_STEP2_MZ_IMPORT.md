# 動態立繪匯入 RPG Maker MZ（步驟 2）設計說明（2026-12-16）

## 結論
兩個入口、一個出口已完成。入口 B（分層立繪：AI 綠幕拆層、畫師透明 PNG 或已打包 Portrait25D）在雲端無頭瀏覽器與本機 MZ 實跑均會動且測試全過；入口 A（Cubism 模型）程式與流程已完備，在無真實模型與 Cubism Core 環境下已驗證「程式庫能掛上 MZ 的 PixiJS 5.3.12」與「缺 Core 時報錯清楚」。

## 架構
- 共用素材清單 `l2dmz.manifest.json`（`step2-mz-import/schema/l2dmz.manifest.schema.json`）：`id`、`backend`、`canvas`、`anchor`、`scale`、`expressions`／`motions`（語意名 → 後端資料）、各後端區塊、`license`。
- 出口插件 `L2DMZ_Bridge.js`：槽位、位置錨點、淡入淡出、移動、說話者暗化與置前、對話框自動對嘴、通用動作 `hop`/`shake`/`nod`、存讀檔與場景往返還原、載入等待、錯誤顯示在 MZ 錯誤畫面。後端登錄介面：`load(manifest, ctx) → asset`、`create(asset, manifest) → view 或 Promise<view>`；`view` 可選 `setTalking / setExpression / playMotion / setGaze / setBrightness / update / dispose`，並維護 `expression`、`talking`。
- 後端：`static`（內建：底圖＋表情換圖＋嘴型／眨眼覆蓋）、`portrait25d`（`L2DMZ_Backend_Portrait25D.js`＋`Portrait25DCore.js`）、`cubism4`（`L2DMZ_Backend_Cubism.js`＋`pixi-live2d-display 0.3.1`＋使用者自備 Core）。
- 素材位置：`static`/`portrait25d` → `img/l2dmz/<id>/`（經 `ImageManager`，加密圖片部署相容）；`cubism4` → `live2d/<id>/`（PIXI 自讀貼圖，避開加密）。匯入器會在清單寫入 `_assetRoot`。

## 授權比較
| 項目 | Cubism（入口 A） | Portrait25D 分層（入口 B） |
| --- | --- | --- |
| 執行時 | Cubism Core：Live2D 專有軟體，下載 SDK 時需同意 Proprietary Software License | 自研 `Portrait25DCore.js`（MIT），零授權費 |
| 發布 | Cubism SDK Release License：小規模事業／個人（年營收未達 1,000 萬日圓）免簽約；超過須簽 Publication License；可擴充應用另計 | 無限制，僅視美術素材本身授權 |
| 顯示程式庫 | `pixi-live2d-display 0.3.1`（MIT，內含 Cubism Framework，Live2D Open Software License） | 無 |
| 品質 | 業界標準，物理、動作、表情最完整，需會 Cubism Editor | 10–12 層網格變形，支援眨眼／對嘴／視線／呼吸／髮絲；大幅肢體動作有限 |
| 效能 | 每個模型一份 WebGL 繪製，數個同場流暢 | 分級頂點數小，單角於實機加密部署達高幀率 |
| 推薦 | 已有授權 Cubism 模型者走 A，不需轉成碎圖 | 自製或 AI 拆層立繪走 B，商業發行零 SDK 授權風險 |

## 相容性
- RPG Maker MZ 1.10.0 內建 PixiJS `5.3.12`。`pixi-live2d-display 0.3.1` 的 `peerDependencies` 為 `@pixi/* ^5.2.1`；`0.4.0` 起要求 PixiJS 6，因此鎖定 `0.3.x`。
- 雲端實測：`0.3.1` cubism4 版於 MZ 全域 `PIXI` 載入成功（35 個匯出，`Live2DModel` 繼承 `PIXI.Container`）。測試時使用空殼 Core 替身驗證載入，未繪製真實模型。
- 未驗證項目：真實 Core＋真實 `.moc3` 模型於 MZ 繪製；Cubism 5 Core 搭配 `0.3.1` 內建 Cubism 4 Framework；`0.3.1` 本身未內建對嘴，由後端於 `beforeModelUpdate` 自行推送 `ParamMouthOpenY`。

## 步驟 1 拆層與清單銜接
步驟 1（`step1-portrait-rig/`）產出的分層圖為每個語意部位各一張、與原立繪同尺寸的 `#00FF00` 綠幕 `.jpg`（或畫師透明 `.png`），檔名如 `02b_back_hair`、`08_mouth`。步驟 2 入口 B 的 `l2dmz_from_layers.py --src` 可直接讀取該資料夾：執行通用柔邊去綠演算法、Tight-BBox 裁切、自動估算樞紐點、組裝差分與表情，輸出 Portrait25D 綁定與 `l2dmz.manifest.json`。

## 測試結果（雲端無頭 Chromium，MZ 1.10.0 空白專案副本）
| 素材 | 來源 | 結果 |
| --- | --- | --- |
| `placeholder_girl` | `static` 內建占位圖 | 14/14 通過 |
| 原創測試角色 A（已打包） | 入口 B，已打包 Portrait25D（12 層，5 表情＋a/o/e 嘴型） | 14/14 通過 |
| 原創測試角色 A（綠幕還原） | 入口 B，還原為 32 張綠幕 JPG 再由工具轉檔 | 14/14 通過，BBox 與原版誤差 1–2px |
| `fake_cubism` | 入口 A，假模型 | 缺 Core 報錯清楚、程式庫掛載正常，0 非預期錯誤 |

檢查項：插件載入、測試事件、載入淡入、吐字對嘴、停字閉嘴、說話者存檔、換表情、事件結束移除、雙槽位暗化、視線／動作／移動、選單往返還原、缺素材報錯、0 JS 錯誤。

## 已知問題與限制
- MZ 部署勾選「排除未使用的檔案」可能刪掉 `img/l2dmz/`（插件指令字串參數不會被 MZ 靜態掃描辨識），部署時請勿勾選或保留該資料夾（後續規劃以 `@requiredAssets` 強化）。
- MZ 編輯器開啟專案期間執行外部匯入，編輯器存檔會覆寫 `js/plugins.js`；匯入前請先關閉編輯器或匯入後重開。
- 戰鬥場景已掛載圖層，完整自動化測試待補。
- `static` 後端之眨眼覆蓋圖座標需手動填寫。
- 入口 B `--src` 模式僅吃同尺寸整張分層，已裁切碎圖請改走 `--rig` 模式。
