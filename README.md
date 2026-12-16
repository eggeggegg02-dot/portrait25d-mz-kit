# Portrait25D-MZ-Kit — 2.5D Animated Portrait Pipeline & RPG Maker MZ Integration Kit

**English** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.1.3-green.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/releases)

A **modular, commercially safe (MIT License)** 2.5D animated portrait production pipeline and native **RPG Maker MZ (PixiJS 5.3.12)** integration toolkit.  
Designed for indie game developers, the workflow splits cleanly into **two independent steps** that can be used separately or end-to-end:

| Use Case | Directory to Use | Best For |
| --- | --- | --- |
| **Step 1 Only (Layer Decomposition / Rigging)** | [`step1-portrait-rig/`](step1-portrait-rig/) | You have a single static character illustration and want to produce clean layered 2.5D assets via AI semantic decomposition or offline scripts (plus seamless animated CG loops). |
| **Step 2 Only (Import to RPG Maker MZ)** | [`step2-mz-import/`](step2-mz-import/) | You already have **layered PNG / chroma-key PNGs** or a **licensed Live2D Cubism 3/4 model (`.model3.json`)** and want to import and control it in RPG Maker MZ events. |
| **Step 1 + Step 2 End-to-End** | `step1-portrait-rig/` → `step2-mz-import/` | Go from a single static portrait all the way to layered decomposition, packaging, automated RPG Maker MZ import, and headless browser verification. |

---

## 1. Architecture Overview (Two Steps × Two Inputs × One Unified Output)

```text
[Step 1: Single Static Portrait → Layered Assets] (step1-portrait-rig/)
  High-res anime portrait ──▶ 10–12 semantic layers (#00FF00 green-screen .jpg or transparent .png)
  Pixel art / big motion  ──▶ Mode 3 seamless animated CG video (scripts/make_cg_seamless_loop.py)
                                    │
                                    ▼
[Step 2: Animated Portrait → RPG Maker MZ] (step2-mz-import/)
  Input A: Cubism 3/4 model (*.model3.json) ── tools/l2dmz_from_cubism.py ─┐
  Input B: Step 1 layers / Artist PNG / Rig ── tools/l2dmz_from_layers.py ─┤
                                                                           ▼
                                               Shared Manifest (l2dmz.manifest.json)
                                                                           │
                                          tools/l2dmz_import.py (auto backup & plugin registration)
                                                                           ▼
                              RPG Maker MZ Project (L2DMZ_Bridge.js + Backend Plugin)
                   Multi-slot / Fade & Easing / Speaker Dimming / Auto Lip-Sync / Save-Load / Encrypted Images
```

---

## 2. Quick Start

### Scenario A: Step 1 Only (Static Portrait → Layered 2.5D Assets)
1. Read [`step1-portrait-rig/SKILL.md`](step1-portrait-rig/SKILL.md) and choose between **Mode 1** (high-res interactive portrait), **Mode 2** (lightweight shader CG), or **Mode 3** (seamless animated CG loop video).
2. For `#00FF00` chroma-key layers, validate with [`step1-portrait-rig/scripts/chroma_clean_and_verify.py`](step1-portrait-rig/scripts/chroma_clean_and_verify.py). For animated CG loops, run [`step1-portrait-rig/scripts/make_cg_seamless_loop.py`](step1-portrait-rig/scripts/make_cg_seamless_loop.py).

### Scenario B: Step 2 Only (Import Existing Assets into RPG Maker MZ)
See [`step2-mz-import/SKILL.md`](step2-mz-import/SKILL.md) for full details:

- **Input B (Layered PNG / Portrait25D — Zero Third-Party SDK Licensing Risk)**:
  ```bash
  python3 step2-mz-import/tools/l2dmz_from_layers.py \
    --src <layers-folder> \
    --id <character-id> \
    --out <output-asset-folder> \
    --license "<asset-license>" \
    --import-to <mz-project-dir> --install-plugin --demo-event 1:8:5
  ```
- **Input A (Licensed Live2D Cubism 3/4 Model — Experimental)**:
  ```bash
  python3 step2-mz-import/tools/l2dmz_from_cubism.py \
    --model3 <model-dir>/<name>.model3.json \
    --id <character-id> \
    --out <output-asset-folder> \
    --license "<model-license>" \
    --import-to <mz-project-dir> --install-plugin --demo-event 1:8:5
  ```
  *(Note: The Cubism 3/4 backend is currently **experimental**—verified at the library/API integration level, pending end-to-end testing with a real licensed `.model3.json` + Cubism Core. You must download `live2dcubismcore.min.js` directly from Live2D's official website and place it in `<mz-project>/js/libs/`. This repository does **not** redistribute it.)*

- **Automated Headless Browser Verification** *(requires your own local RPG Maker MZ project containing official engine files, plus Node.js & Playwright Chromium)*:
  ```bash
  bash step2-mz-import/tests/run_test.sh <mz-project-dir> <test-output-dir> --id=<character-id>
  ```

### Known Limitations (`v0.1.x`)
- **Battle Scene (`Scene_Battle`)**: Currently tested on `Scene_Map`; battle scene portrait display has not been end-to-end verified yet.
- **Cubism 3/4 Backend**: Marked **Experimental** until community-verified with a licensed Cubism 4 model.
- **Step 1 Mode 2 / Mode 3 Unified Backend**: Mode 2 shader CG and Mode 3 `.webm` loop video backends for `L2DMZ_Bridge` are planned for an upcoming release.

### Scenario C: Step 1 + Step 2 End-to-End
1. Follow `step1-portrait-rig/SKILL.md` to generate same-size layer files using standard semantic names (`02b_back_hair`, `03_body`, `04_face`, `05_eye_sclera`, `06_eye_irises`, `07_eyelashes_brows`, `08_mouth`, `09_front_bangs`; expression variants use `<part>@<expression>`).
2. Feed that folder straight into `step2-mz-import/tools/l2dmz_from_layers.py --src ... --import-to <mz-project> --install-plugin` to perform soft-edge chroma keying, Tight-BBox cropping, `l2dmz.manifest.json` generation, and MZ import in one command.

---

## 3. Licensing & Commercial Safety

| Item | Input B (Portrait25D Layered Mesh) | Input A (Cubism 3/4 Model) |
| --- | --- | --- |
| **This Kit's Code** | MIT License (zero royalties, no revenue cap) | MIT License (includes MIT `pixi-live2d-display 0.3.1`) |
| **Proprietary Runtime Dependencies** | **None** (pure JS `Portrait25DCore.js` + MZ native PixiJS) | Requires user-supplied Live2D Cubism Core (subject to Live2D terms) |
| **MZ "Encrypt Images" Deployment** | ✅ Compatible (loads `img/l2dmz/<id>/` via `ImageManager`) | Separate `live2d/<id>/` directory (bypasses encryption) |

- **Non-Affiliation Notice**: *Live2D* is a registered trademark of Live2D Inc.; *RPG Maker MZ* is a product of KADOKAWA / Gotcha Gotcha Games. This repository contains **zero** `rmmz_*.js`, **zero** `live2dcubismcore.min.js`, and **zero** third-party copyrighted character art.

---

## 4. AI-Assisted Notice / AI 輔助開發聲明 / AI支援に関するお知らせ

- **English**: This project was developed by the author with AI assistance (Antigravity / Gemini, Claude, and GPT reviews) and verified via real RPG Maker MZ encrypted-image builds and automated headless Chromium tests (14/14 passed). All original code is clean-room MIT licensed. See [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md).
- **繁體中文**：本開源專案由作者結合 AI 工具（Antigravity / Gemini、Claude、GPT 跨平台審查）輔助開發，並經真實 RPG Maker MZ 加密部署實測與無頭 Chromium 自動化測試（14/14 通過）驗證。所有自研程式碼與文件皆採 Clean-Room 獨立開發，不含任何 AGPL-3.0 或非商用來源。詳見 [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md)。
- **日本語**：本プロジェクトは作者が AI 開発ツール（Antigravity / Gemini、Claude、GPT）の支援を受けて開発し、RPG Maker MZ 実機ビルドおよびヘッドレス Chromium 自動テスト（14/14 合格）で検証済みです。詳細は [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md) をご覧ください。

---

## 5. Documentation & Version History

- **Changelog**: [`CHANGELOG.md`](CHANGELOG.md)
- **Detailed R&D Iteration & Verification Log (Sanitized, Traditional Chinese)**: [`docs/DEV_ITERATION_HISTORY.md`](docs/DEV_ITERATION_HISTORY.md)
- **Step 2 Design Document**: [`docs/DESIGN_STEP2_MZ_IMPORT.md`](docs/DESIGN_STEP2_MZ_IMPORT.md)
- **Full AI-Assisted Notice (EN / ZH-TW / JA)**: [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md)
