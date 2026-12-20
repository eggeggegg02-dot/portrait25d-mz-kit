# Portrait25D-MZ-Kit — Native 2.5D Dynamic Portrait Pipeline & RPG Maker MZ Integration

**Language / 語言 / 言語:** **English** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [🎮 Steam Workshop Live Demo](https://steamcommunity.com/sharedfiles/filedetails/?id=3859663744)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.2.0-green.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/releases)
[![Steam Workshop](https://img.shields.io/badge/Steam-Workshop%20Demo-1b2838.svg)](https://steamcommunity.com/sharedfiles/filedetails/?id=3859663744)

![RPG Maker MZ Dual 2.5D Portrait Live Animated Demo (English)](samples/previews/demo_showcase_en.gif)

A **modular, zero-proprietary-SDK, MIT-licensed** 2.5D layered mesh portrait pipeline and native **RPG Maker MZ (PixiJS 5.3.12)** `PIXI.Mesh` plugin kit.  
Includes two drop-in tutorial sample characters derived from RPG Maker MZ's native bust portraits (**Heroine `heroine` — 8 layers** and **Catgirl `catgirl` — 12 layers, featuring independent cat-ear twitch / airplane-ear flatten, wagging lower-right tail, and `> <` shy squeezed-shut eyes**).

---

## 1. Key Features (v0.2.0)

- **Native PixiJS 5.3.12 Display-Tree Integration**: Renders cleanly between `_spriteset` and `_windowLayer` (never covers dialogue boxes, never creates a second WebGL Context).
- **100% Compatible with MZ "Deploy → Encrypt Images" (`.png_`)**: Loads all PNGs through MZ's native `ImageManager.loadBitmap`, verified in deployed Windows builds.
- **Multi-Slot Dialogue Presentation**: Supports `left` / `center` / `right` / custom slots, smooth fade-in/out, easeOutCubic move/scale tweens, **active-speaker highlight & non-speaker dimming**, and **active-speaker-only pointer tracking** (dimmed characters stay calm in idle animation).
- **Automatic `Window_Message` Lip-Sync**: Mouth opens and closes automatically as dialogue text prints—no manual lip-sync command needed per message.
- **Expressive 2.5D Physics**: Breathing, blinking, eye-sclera masked gaze, width-preserving hair sway, **independent cat-ear twitch + `±25°` shy airplane ears**, **S-curve cat-tail wag**, **localized dual-cheek Gaussian blush shader**, and **`> <` shy eye expression swap (`eyes_shy.png`)**.
- **Save/Load & Scene Persistence**: Automatically persists active slots in `$gameSystem` across Map, Menu, Battle, Save, and Load with zero GPU texture leaks.
- **Two Modular Steps**:
  - **Step 1 ([`step1-portrait-rig/`](step1-portrait-rig/))**: Single static illustration → layered 2.5D assets or seamless animated CG loop.
  - **Step 2 ([`step2-mz-import/`](step2-mz-import/))**: Zero-AI offline packer & MZ importer (supports layered PNGs, chroma-green layers, and optionally licensed Cubism 3/4 models).

---

## 2. 3-Minute Quick Start (Catgirl + Heroine Dual-Portrait Demo)

### Step 1: Copy the Ready-to-Use Sample Pack into Your MZ Project
Copy and merge all folders (`data/`, `img/`, `js/`) from [`samples/mz_ready_pack/`](samples/mz_ready_pack/) into your RPG Maker MZ project root:

```text
<Your MZ Project>/
├── data/portraits25d/
│   ├── catgirl.json
│   └── heroine.json
├── img/portraits25d/
│   ├── catgirl/  (12 pre-keyed Tight-BBox PNGs: ears, tail, > < shy eyes, etc.)
│   └── heroine/  (8 pre-keyed Tight-BBox PNGs)
└── js/plugins/
    ├── Portrait25DCore.js
    └── Portrait25D_MZ.js
```

### Step 2: Enable Both Plugins in Order
Open RPG Maker MZ → **Tools → Plugin Manager**, add and enable both plugins in this exact order:
1. `Portrait25DCore` (**must be ABOVE**)
2. `Portrait25D_MZ` (below; configure `autoLipSync` and `nonSpeakerDim` as desired)

### Step 3: Build a Dual-Character Dialogue Event
Create a Map Event and add these Plugin Commands (`Portrait25D_MZ`) and Show Text commands:

1. **Show Heroine (Left)**: `ShowPortrait` → `slot: left`, `charId: heroine`, `x: 215`, `y: 320`, `scale: 0.45`, `fadeDuration: 16`, `waitForLoad: true`
2. **Show Catgirl (Right)**: `ShowPortrait` → `slot: right`, `charId: catgirl`, `x: 600`, `y: 320`, `scale: 0.45`, `fadeDuration: 16`, `waitForLoad: true`
3. **Heroine Speaks (Highlighted + Auto Lip-Sync + Tracks Cursor; Catgirl Dims & Idles)**:
   - `SetSpeaker` → `slot: left`
   - Show Text (`Heroine`): `"I'm an 8-layer 2.5D portrait with automatic lip-sync!"`
4. **Catgirl Speaks & Blushes (`> <` Shy Eyes + Rosy Cheeks + Flattened Airplane Ears)**:
   - `SetSpeaker` → `slot: right`
   - `SetPose` → `slot: right`, `pose: poke`
   - Show Text (`Catgirl`): `"Myaa! Don't poke my cheek out of nowhere! (> < blush + airplane ears)"`
5. **Restore Normal Expression & Clean Up**:
   - `SetPose` → `slot: right`, `pose: default` (immediately restores open amber eyes & upright ears)
   - `HideAllPortraits` → `fadeDuration: 16`

---

## 3. Importing Your Own Layered Character (Zero-AI Offline Tool)

Once you have same-size layered `.png` (transparent) or `#00FF00` chroma-green `.jpg` files, run the offline packer (auto soft-key, Tight-BBox crop, auto-computed pivots from eye/mouth/face bounds, and plugin install):

```bash
python step2-mz-import/tools/Portrait25D_MZ_Importer.py \
  --src ./my_character_layers \
  --mz-project ./MyMZGame \
  --char-id my_hero \
  --max-size 0   # 0=keep 1024px HD (<2 MB); 768 (~0.9 MB); 512 (<0.5 MB ultra-light)
```
*(Run `Portrait25D_MZ_Importer.py` with no arguments to launch the desktop GUI with a built-in size-tier dropdown—no CLI required.)*

### Measured Footprint per Character (Under **2 MB** on Disk!)

Thanks to automatic **Tight-BBox cropping** (removing 78%–88% empty transparent pixels) and tiered lightweight meshes (~2,000–2,500 vertices), each animated 2.5D character stays remarkably compact:

| Output Tier (`--max-size`) | Disk Size (All PNGs + JSON) | GPU VRAM (Uncompressed RGBA) | System RAM (Mesh & State) | Best For |
| --- | --- | --- | --- | --- |
| **`1024px` HD (Default)** | **`1.44 MB`** (Catgirl 12 layers) / **`1.87 MB`** (Heroine 8 layers) | `5.5 – 6.9 MB` | `< 0.2 MB` | 1080p/2K desktop main cast |
| **`768px` Balanced** | ~**`0.8 – 1.0 MB`** | `3.0 – 3.9 MB` | `< 0.2 MB` | Multi-character RPGs |
| **`512px` Ultra-Light** | ~**`0.35 – 0.48 MB`** (< 0.5 MB) | `1.3 – 1.7 MB` | `< 0.2 MB` | Web / Mobile / 30+ cast (still 1.5× sharper than stock `330×350` MZ busts) |

For the multi-backend bridge supporting both layered portraits and licensed Cubism 3/4 models (`L2DMZ_Bridge.js`), see [`step2-mz-import/SKILL.md`](step2-mz-import/SKILL.md).

---

## 4. License & Asset Separation Notice

| Component | License | Notes |
| --- | --- | --- |
| **All Code, Plugins, Python Tools, Skills & Docs** | **MIT License** | Free for personal and commercial games, zero royalties or revenue caps. |
| **`samples/mz_ready_pack/img/portraits25d/` Sample Art** | **RPG Maker MZ RTP Derivative (Not MIT)** | Derived from RPG Maker MZ's bundled native bust portraits **solely for RPG Maker MZ & Steam Workshop educational demonstration**, subject to KADOKAWA / Gotcha Gotcha Games' RPG Maker MZ EULA. Replace with your own original artwork for non-MZ engines or standalone redistribution. |

- **Non-Affiliation**: RPG Maker MZ is a product of KADOKAWA / Gotcha Gotcha Games. "Live2D" is a registered trademark of Live2D Inc. This repository does **not** include `rmmz_*.js` or `live2dcubismcore.min.js`.

---

## 5. AI-Assisted Development Notice

This project was developed by the author with AI assistance (Antigravity / Gemini, Claude, and GPT cross-platform reviews) and verified in live RPG Maker MZ encrypted-image builds and browser tests. All original code and documentation are clean-room MIT licensed. See [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md) for the full trilingual notice.

---

## 6. Documentation & History

- **Changelog**: [`CHANGELOG.md`](CHANGELOG.md)
- **Sanitized Development & Iteration History**: [`docs/DEV_ITERATION_HISTORY.md`](docs/DEV_ITERATION_HISTORY.md)
- **Steam Workshop Trilingual Description (BBCode)**: [`steam_workshop/STEAM_WORKSHOP_TRILINGUAL.bbcode.txt`](steam_workshop/STEAM_WORKSHOP_TRILINGUAL.bbcode.txt)
- **Sample Pack Guide**: [`samples/README.md`](samples/README.md)
