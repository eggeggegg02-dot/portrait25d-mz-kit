---
name: live2d-mz-import
description: 把動態立繪匯入 RPG Maker MZ 並在事件裡使用。兩個入口、一個出口：入口 A 吃有授權的 Live2D Cubism 3/4 模型（.model3.json，原樣匯入不轉檔），入口 B 吃分層立繪（NB3 等 AI 拆層的同尺寸綠幕／透明分層圖，或已打包的 Portrait25D 素材）；兩者都先變成同一份 l2dmz 素材清單，再由同一個匯入器裝進 MZ，事件指令完全一樣。任何 AI 或人都能照本文件操作；工具只需要 Python 3 與 Node（測試用）。
---

# live2d-mz-import：動態立繪 → RPG Maker MZ

## 一、整體流程

```
入口 A  Cubism 模型 (*.model3.json)      ─ tools/l2dmz_from_cubism.py ─┐
入口 B  分層圖（NB3 綠幕 / 透明 PNG）     ─ tools/l2dmz_from_layers.py ─┤→ 素材資料夾（l2dmz.manifest.json＋檔案）
        已打包 Portrait25D（rig＋圖層）    ─ tools/l2dmz_from_layers.py ─┘
                                                                         │
出口    tools/l2dmz_import.py  → MZ 專案：data/l2dmz/<id>.json、img/l2dmz/<id>/ 或 live2d/<id>/、插件登錄、（可選）測試事件
驗收    tests/run_test.sh       → 無頭瀏覽器實跑：載入、淡入、對嘴、表情、暗化、視線、選單往返、錯誤訊息、0 JS 錯誤
```

使用者可以只做入口（產素材資料夾）、只做出口（已有素材清單），或一次做完（入口工具加 `--import-to`）。

## 二、資料夾

```
live2d-mz-import/
├── SKILL.md
├── schema/l2dmz.manifest.schema.json     素材清單格式（JSON Schema draft-07）
├── tools/
│   ├── l2dmz_from_layers.py              入口 B（NB3 綠幕／透明分層、已打包 Portrait25D）
│   ├── l2dmz_from_cubism.py              入口 A（Cubism 3/4）
│   └── l2dmz_import.py                   出口：匯入 MZ（只用標準函式庫）
├── plugins/
│   ├── L2DMZ_Bridge.js                   統一出口插件（事件指令、槽位、對嘴、存讀檔；內建 static 後端）
│   ├── L2DMZ_Backend_Portrait25D.js      入口 B 的顯示後端
│   ├── Portrait25DCore.js                分層網格變形核心（入口 B 需要）
│   └── L2DMZ_Backend_Cubism.js           入口 A 的顯示後端
├── vendor/pixi-live2d-display-0.3.1.cubism4.min.js   MIT（內含 Live2D Cubism Framework，Live2D Open Software License）
├── examples/placeholder_girl/            static 後端範例（占位圖）
└── tests/run_test.sh, l2dmz_headless_test.js
```

## 三、操作步驟

### 0. 先複製專案
匯入器會改 `js/plugins.js` 與 `data/MapXXX.json`（先備份到 `<專案>/.l2dmz_backup/<時間>/`）。
- 專案資料夾或上一層有 `README_不可修改.md` 或 `.l2dmz-readonly` 時，匯入器拒絕寫入。
- **MZ 編輯器開著這個專案時不要匯入**：編輯器存檔會蓋掉 plugins.js。匯入後重開專案。

### 1A. 入口 A：Cubism 模型
```
python3 tools/l2dmz_from_cubism.py --model3 <模型資料夾>/<名稱>.model3.json --id <素材ID> --out <輸出資料夾> --license "<這個模型的授權>"
```
- 模型、貼圖、physics、motion、expression 原樣複製，不轉檔。只支援 Cubism 3/4 的 `.model3.json`（Cubism 2 的 `.model.json` 不支援）。
- `--box 600x900`：立繪在 MZ 裡的邏輯方框，模型等比縮進去、底部置中。
- 產生的清單會把模型的 Expressions、Motions 列成語意名稱，可手改成 `smile`、`nod` 這種好記的名字（改鍵，不改值）。
- **Cubism Core 不在本技能內**：使用者自己到 Live2D 官網下載 Cubism SDK for Web，同意授權後把 `live2dcubismcore.min.js` 放進 MZ 專案的 `js/libs/`。AI 不要替使用者下載或同意授權。

### 1B. 入口 B：分層立繪
NB3（Gemini/Nano Banana 等 AI 拆層）或畫師輸出的分層圖：
```
python3 tools/l2dmz_from_layers.py --src <分層資料夾> --id <素材ID> --out <輸出資料夾> --license "<素材授權>"
```
已打包的 Portrait25D（`data/portraits25d/<id>.json` ＋ `img/portraits25d/<id>/`）：
```
python3 tools/l2dmz_from_layers.py --rig <rig.json> --images <圖層資料夾> --id <素材ID> --out <輸出資料夾> --license "..."
```
分層圖規則：
- 每層一張、全部同一張畫布大小（就是原立繪的尺寸）。綠幕 `#00FF00` 的 .jpg/.png 會自動柔邊去背、去綠溢色；已透明的 .png 直接用。
- 檔名裡要有部位字：`tail` `back_hair` `twintail|ponytail` `body` `face` `sclera|eye_white` `iris|pupil` `lash|brow` `mouth` `beard` `bangs|front_hair|sidelock` `hat_back` `hat|hairpin|accessor`。前面可加 `01_`、`02a_` 序號，有序號就照序號決定上下順序。
- 差分圖：`<部位檔名>@<名稱>`。嘴型 `@a @i @u @e @o @closed`（也接受 `mouth_a`）變成對嘴口型；其他名稱變成表情，同名差分會組成同一個表情（例：`07_eyelashes_brows@smile.jpg` 加 `08_mouth@smile.jpg` → 表情 smile）。
- 檔名有 `bg`/`background` 的層略過。對不到部位的檔當成不變形裝飾層（會印出注意）。
- 需要 Pillow 與 numpy（只有 `--src` 需要）。

### 2. 出口：匯入 MZ
```
python3 tools/l2dmz_import.py --manifest <輸出資料夾>/l2dmz.manifest.json --mz-project <MZ專案> --install-plugin [--demo-event 1:8:5]
```
- `--install-plugin`：複製並登錄需要的插件（Bridge 永遠要；入口 B 加 Portrait25DCore＋Backend_Portrait25D；入口 A 加 Backend_Cubism＋vendor 程式庫）。插件已存在且內容不同時先備份再換。
- `--demo-event 地圖:X:Y`：放一個測試事件（顯示→說話→換表情→跳一下→隱藏）。
- `--dry-run` 只檢查；`--force` 覆蓋同 ID 素材／同格的 L2DMZ 測試事件；`--json-report` 給自動化。
- 素材位置：static／分層 → `img/l2dmz/<id>/`（經 ImageManager，相容「加密圖片」部署）；Cubism → `live2d/<id>/`（PIXI 自己讀貼圖，放 img 會被加密後讀不到）。
- 入口工具加 `--import-to <MZ專案> --install-plugin --demo-event ...` 就是「1＋2 一次做完」。

### 3. 驗收（雲端或本機都可）
```
bash tests/run_test.sh <MZ專案> <輸出資料夾> --id=<素材ID>
```
第一次會在 `~/mzrunner` 用 npm 裝 `@sparticuz/chromium` 與 `puppeteer-core`（不用 apt）。需要先用 `--demo-event` 放測試事件。結束碼 0＝通過，截圖與 `report.json` 在輸出資料夾。
Cubism 素材在沒有 Core 的環境請加 `--expect-no-core`：只驗證「報錯清楚」與「程式庫能掛上 MZ 的 PixiJS」，不會顯示模型。

## 四、事件端（統一出口）

插件指令（插件 `L2DMZ_Bridge`）：

| 指令 | 參數 | 作用 |
|---|---|---|
| Show | slot, id, x, y, scale, expression, fade, wait | 顯示（預設等載入完才往下） |
| Hide | slot（空＝全部）, fade | 淡出移除 |
| Move | slot, x, y, scale, duration | 平滑移動縮放 |
| Expression | slot, name | 換表情（語意名，由清單對應） |
| Motion | slot, name | 播動作；清單沒列的 hop/shake/nod 用內建通用動作 |
| Speaker | slot（空＝全部恢復） | 說話者高亮、其他暗化、說話者移到最前 |
| Talk | slot, talking | 手動對嘴（平常不用：對話框吐字時自動對嘴說話者） |
| Gaze | slot, x, y | 視線，x 右為正、y 上為正，-1～1 |

腳本：`L2DMZ.show(slot, id, {x, y, scale, expression, fade})`、`hide`、`move`、`setExpression`、`playMotion`、`setSpeaker`、`setTalking`、`setGaze`、`debugInfo()`。
狀態存在 `$gameSystem._l2dmz`，存讀檔、進出選單都會還原。槽位預設 left/center/right（插件參數可改）。立繪預設在視窗層下方（參數 aboveWindows 可改）。

## 五、素材清單重點（完整見 schema）

```json
{
  "format": "l2dmz", "formatVersion": 1, "id": "heroine", "backend": "portrait25d",
  "canvas": {"width": 832, "height": 1248}, "anchor": {"x": 0.5, "y": 1.0}, "scale": 0.45,
  "expressions": {"default": "default", "smile": "smile", "look_right": "pose:gaze_r"},
  "motions": {"poke": "poke"},
  "portrait25d": {"rig": "rig.json", "layersDir": ""},
  "license": {"assets": "自製", "runtime": "portrait25d"}
}
```
- `backend`：`static`（底圖＋換圖）、`portrait25d`（入口 B）、`cubism4`（入口 A）。
- `anchor`：畫布上對齊槽位座標的點，(0.5,1)＝腳底踩在畫面底。
- `expressions`／`motions` 的鍵是事件用的語意名，值是各後端自己的資料。換後端不用改事件。
- `license.assets` 必填；`cubism4` 的 `license.runtime` 必須是 `cubism-core-user-supplied`。

## 六、鐵律

1. 不附帶、不下載、不散布 Cubism Core；不替使用者同意 Live2D 的任何授權。發布前請使用者自行確認 Cubism SDK Release License（官網寫：年營收未達 1,000 萬日圓的小規模事業與個人免簽約，以官網為準）。
2. MZ 1.x 的 PixiJS 是 5.3.12，只能用 pixi-live2d-display **0.3.x**（0.4 起要 PixiJS 6）。
3. 分層圖一律經 `ImageManager.loadBitmap` 讀取；不要用 fetch/new Image（會壞掉加密部署）。
4. 銷毀立繪時不銷毀共用 BaseTexture（交給 MZ 快取）。
5. 部署時**不要勾「排除未使用的檔案」**：`img/l2dmz/` 只被插件指令的文字參數引用，MZ 看不出來，會被刪掉。
6. 不在 MZ 編輯器開著專案時匯入。
7. `js/rmmz_*.js` 是 KADOKAWA 的檔案，測試專案不能放到公開位置。
