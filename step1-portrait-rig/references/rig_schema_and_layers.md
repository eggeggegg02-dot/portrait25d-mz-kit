# Tier 3 拆層清單、骨架架構與 `rig.model.json` 規格

> 本參考檔為 Clean-Room 原創商業安全規格（無任何第三方受限素材或專有 `.moc3` 格式）。

---

## 一、Tier 3 標準 38–46 ArtMesh 分層表（依 Draw Order 由底至頂）

| Draw Order | ArtMesh ID | 所屬父骨架 | 類型／材質規則 |
| --- | --- | --- | --- |
| 01–04 | `BackHair_Base`, `BackHair_L`, `BackHair_R`, `BackHair_Tip` | `BackHairChain` | 6–8 段耦合軟骨鏈，單段 `±6°` |
| 05–06 | `Tail_Base`, `Tail_Tip` *(選配)* | `TailChain` | 6–8 段耦合軟骨鏈，單段 `±6°` |
| 07–08 | `Cape_Back` / `BackRibbon` *(選配)* | `Spine` | 4×4 軟布，頂排權重 `0` |
| 09–11 | `Leg_R_Thigh`, `Leg_R_Shin`, `Leg_R_Foot` | `Leg_R` | 關節球墊 `+14~20px` |
| 12–14 | `Leg_L_Thigh`, `Leg_L_Shin`, `Leg_L_Foot` | `Leg_L` | 關節球墊 `+14~20px` |
| 15–16 | `Skirt_Back`, `LowerCloth_Back` | `Pelvis` | 4×4 軟布，頂排權重 `0` |
| 17–19 | `Arm_R_Upper`, `Arm_R_Forearm`, `Arm_R_Hand` | `Arm_R` | 4 段 FK 曲線＋球墊 `+14~20px` |
| 20 | `Torso_Base` | `Torso` | 剛性核心 |
| 21–22 | `LowerClothMesh`, `SkirtMesh` | `Pelvis` | 4×4 軟布（頂排 `0`） |
| 23–24 | `UpperClothMesh`, `ChestArmor_Rigid` *(選配)* | `Torso` | 布衣 4×4 彈簧；剛性護甲權重 `0.0` |
| 25–27 | `Arm_L_Upper`, `Arm_L_Forearm`, `Arm_L_Hand` | `Arm_L` | 4 段 FK 曲線＋球墊 `+14~20px` |
| 28 | `Neck_Column` | `Neck` | 頸柱上下延伸 `+22~30px` |
| 29–30 | `Ear_L`, `Ear_R` | `Head` | 獨立旋轉彈簧 |
| 31 | `FaceBareMesh` | `Head` | 4×4 Cubic Bézier FFD (`±8°–10°`) |
| 32–33 | `EyeWhite_L`, `EyeWhite_R` | `FaceBareMesh` | 解剖眼白遮罩 |
| 34–35 | `Iris_L`, `Iris_R` | `FaceBareMesh` | 視線追蹤偏移 |
| 36–37 | `EyeHighlight_L`, `EyeHighlight_R` | `Iris_L/R` | 水靈高光二級彈簧 (`k=68, damp=7.2`) |
| 38–39 | `Eyelid_L`, `Eyelid_R` | `FaceBareMesh` | 眨眼／閉眼差分切換 |
| 40–41 | `Brow_L`, `Brow_R` | `FaceBareMesh` | 表情位移與傾斜 |
| 42 | `Mouth_AIUEO` | `FaceBareMesh` | A/I/U/E/O 5 態口型切換或變形 |
| 43–47 | `Bang_OuterL`, `Bang_InnerL`, `Bang_Center`, `Bang_InnerR`, `Bang_OuterR` | `Head` | 5 撮前瀏海錯相擺動 |
| 48 *(選配)* | `Ahoge` / `Horns` / `HairAcc` | `Head` | 獨立彈簧配件 |

*(實務依角色有無尾巴、角、護甲與披風落在 38–46 個有效 ArtMesh)*

---

## 二、一鍵降階矩陣（`T3 / T2 / T1`）

同一個 `rig.model.json` 與渲染引擎必須支援動態降階，無須重新拆圖：

| 檔位 | 適用場景 | 啟用項目 | 關閉／簡化項目 |
| --- | --- | --- | --- |
| **T3（頂規）** | 對話特寫、互動鑑賞、主畫面 | 全部 38–46 ArtMesh、4×4 FFD、6–8 段髮／尾鏈、4×4 軟布、眼高光二級彈簧、5 個 HitArea | 無 |
| **T2（中階）** | 一般探索／戰鬥立繪 | 頭身呼吸、眨眼／口型、視線追蹤、5 撮瀏海簡化擺動、基本 FK 動作 | 軟布網格鎖定靜態、髮／尾鏈降為 2 段、關閉臉頰高斯凹陷 |
| **T1（輕量）** | 低階裝置／多角色同屏 | 靜態合成＋呼吸縮放＋眨眼與口型差分切換 | 關閉所有 FFD 網格變形與物理彈簧 |

---

## 三、標準資產包結構與 `rig.model.json` 最小結構

```text
<character_id>_rig/
├─ rig.model.json        # 骨架、網格、物理與 HitArea 設定
├─ source_base.png       # 原始完整著裝像素母圖（檢核基準）
├─ layers/               # 所有 0px 鎖格去背 RGBA PNG
│  ├─ 01_back_hair_base.png
│  ├─ ...
│  └─ 47_bang_outer_r.png
└─ qa/                   # 本機閉環驗收截圖（極限轉頭、動作峰值、綠幕底對照）
```

`rig.model.json` 頂層鍵名白名單：

```json
{
  "schemaVersion": "1.0.0",
  "license": "Proprietary-Commercial-Ready",
  "characterId": "char_example",
  "canvas": { "width": 512, "height": 768, "topSafePaddingPx": 48, "sampling": "NEAREST" },
  "tierDefault": "T3",
  "skeleton": [],
  "meshes": [],
  "physics": {
    "eyeHighlight": { "k": 68.0, "damp": 7.2 },
    "hairChainMaxDegPerSeg": 6.0,
    "faceFfdMaxDeg": 10.0
  },
  "hitAreas": {
    "HitArea_Head": { "states": ["State_Happy", "State_Surprised"] },
    "HitArea_Cheek": { "gaussianIndentPx": 5.8, "states": ["State_Blush", "State_Pout"] },
    "HitArea_UpperCloth": { "states": ["State_Guard", "State_WaveAway"] },
    "HitArea_LowerSkirt": { "states": ["State_StepIn", "State_StepBack"] },
    "HitArea_Hand": { "states": ["State_Wave", "State_Alert"] }
  }
}
```
