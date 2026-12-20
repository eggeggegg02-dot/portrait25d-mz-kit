# Portrait25D-MZ-Kit — RPG Maker MZ ネイティブ 2.5D 動的立ち絵制作＆導入ツールキット

**Language / 語言 / 言語：** [English](README.md) | [繁體中文](README.zh-TW.md) | **日本語** | [🎮 Steam ワークショップ完全版デモ](https://steamcommunity.com/sharedfiles/filedetails/?id=3859663744)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.2.0-green.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/releases)
[![Steam Workshop](https://img.shields.io/badge/Steam-Workshop%20Demo-1b2838.svg)](https://steamcommunity.com/sharedfiles/filedetails/?id=3859663744)

![RPG Maker MZ 2キャラ同時 2.5D 立ち絵実機アニメーション（日本語）](samples/previews/demo_showcase_ja.gif)

**モジュール設計・専有 SDK 不要・ソースコード MIT ライセンス**の 2.5D レイヤーメッシュ立ち絵制作パイプラインおよび **RPG Maker MZ（PixiJS 5.3.12）** ネイティブ `PIXI.Mesh` プラグインキットです。  
RPG Maker MZ 標準バストアップ素材をベースにした 2 体のチュートリアル用サンプル（**赤いスカーフのヒロイン `heroine` 8 パーツ**・**猫耳少女 `catgirl` 12 パーツ：独立ピクピク猫耳＆イカ耳、右下しっぽ揺れ、`> <` 照れ目切り替え対応**）を同梱しており、そのまま MZ プロジェクトにコピーして動作を体験できます。

---

## 1. 主な特徴（v0.2.0）

- **PixiJS 5.3.12 ネイティブ統合**：`_spriteset` と `_windowLayer` の間に直接描画（メッセージウィンドウを覆わず、追加の WebGL Context も生成しません）。
- **MZ「デプロイメント → 画像を暗号化（`.png_`）」完全対応**：標準の `ImageManager.loadBitmap` 経由で読み込むため、暗号化ビルドでも正常に表示されます。
- **マルチスロット会話演出**：`left` / `center` / `right` や任意スロット対応、フェードイン／アウト、イージング移動、**話者ハイライト＆非話者ディム（暗転）**、**話者のみマウス追従（暗転キャラは自然な待機モーション維持）**。
- **`Window_Message` 自動リップシンク**：メッセージの文字送りに合わせて話者の口パクを自動駆動。
- **豊かな 2.5D 物理表現**：呼吸、まばたき、白目マスク付き視線追従、幅保存ヘア揺れ、**左右独立の猫耳ピクピク＆`±25°` イカ耳**、**S 字しっぽ揺れ**、**両頬ガウス赤面シェーダー**、**`> <` 照れ目切り替え（`eyes_shy.png`）**。
- **セーブ／ロード＆シーン遷移永続化**：`$gameSystem` に状態を保存し、マップ・メニュー・戦闘・ロード後も自動復元（GPU テクスチャリークなし）。
- **2 ステップ構成**：
  - **Step 1（[`step1-portrait-rig/`](step1-portrait-rig/)）**：1 枚の静止立ち絵 → 分割レイヤー素材／シームレス動的 CG ガイド。
  - **Step 2（[`step2-mz-import/`](step2-mz-import/)）**：AI 不要のオフライン梱包＆MZ インポートツール（透過 PNG／グリーンバック分割図、および正規ライセンス済み Cubism 3/4 モデルにも対応）。

---

## 2. 3 分クイックスタート（猫耳少女＋ヒロイン 2 人会話デモ）

### 手順 1：サンプルパックを MZ プロジェクトへコピー
本リポジトリの [`samples/mz_ready_pack/`](samples/mz_ready_pack/) 内のすべてのフォルダ（`data/`、`img/`、`js/`）を、お使いの RPG Maker MZ プロジェクト直下へコピーして統合します：

```text
<MZ プロジェクト>/
├── data/portraits25d/
│   ├── catgirl.json
│   └── heroine.json
├── img/portraits25d/
│   ├── catgirl/  (12 枚の透過 Tight-BBox PNG：猫耳・しっぽ・> < 照れ目など)
│   └── heroine/  (8 枚の透過 Tight-BBox PNG)
└── js/plugins/
    ├── Portrait25DCore.js
    └── Portrait25D_MZ.js
```

### 手順 2：プラグイン管理で順番通りに有効化
RPG Maker MZ → **ツール → プラグイン管理** を開き、以下の順番で登録・ON にします（**順番厳守**）：
1. `Portrait25DCore`（必ず**上**に配置）
2. `Portrait25D_MZ`（下に配置：`autoLipSync` や `nonSpeakerDim` を任意調整可能）

### 手順 3：2 キャラ会話イベントを作成
マップイベントに以下のプラグインコマンド（`Portrait25D_MZ`）と文章の表示を並べます：

1. **左にヒロインを表示**：`ShowPortrait` → `slot: left`, `charId: heroine`, `x: 215`, `y: 320`, `scale: 0.45`, `fadeDuration: 16`, `waitForLoad: true`
2. **右に猫耳少女を表示**：`ShowPortrait` → `slot: right`, `charId: catgirl`, `x: 600`, `y: 320`, `scale: 0.45`, `fadeDuration: 16`, `waitForLoad: true`
3. **ヒロインが話す（ハイライト＋自動口パク＋マウス追従／猫耳少女は暗転待機）**：
   - `SetSpeaker` → `slot: left`
   - 文章の表示（ヒロイン）：「8 パーツ構成の 2.5D 立ち絵だよ！文字送りで自動口パクします！」
4. **猫耳少女が話す＆`> <` 照れ目＋赤面＋イカ耳を発動**：
   - `SetSpeaker` → `slot: right`
   - `SetPose` → `slot: right`, `pose: poke`
   - 文章の表示（猫耳少女）：「にゃっ！？急にほっぺをツンツンしないでよ～！（`> <` 照れ＋イカ耳）」
5. **通常表情へ戻す／退場**：
   - `SetPose` → `slot: right`, `pose: default`（即座に通常の琥珀色の瞳と立った猫耳へ復帰）
   - 終了時は `HideAllPortraits` → `fadeDuration: 16`

---

## 3. オリジナル立ち絵のインポート（AI 不要オフラインツール）

同じキャンバスサイズの透過 `.png` または `#00FF00` グリーンバック `.jpg` レイヤーを用意したら、以下のコマンドで自動透過・Tight-BBox 切り抜き・目／口／顔ピボット自動算出・プラグイン導入まで一括完了します：

```bash
python step2-mz-import/tools/Portrait25D_MZ_Importer.py \
  --src ./my_character_layers \
  --mz-project ./MyMZGame \
  --char-id my_hero \
  --max-size 0   # 0=1024px 高精細 (<2 MB) / 768 (~0.9 MB) / 512 (<0.5 MB 超軽量)
```
*（引数なしで `Portrait25D_MZ_Importer.py` を起動するとサイズ上限プルダウン付き GUI ウィンドウが開きます。）*

### 1 キャラあたりの実測ファイル容量＆メモリ消費（**2 MB 未満**！）

自動 **Tight-BBox 切り抜き**（78%〜88% の不要な透過余白を除去）と軽量メッシュ（約 2,000〜2,500 頂点）により、フル可動の 2.5D 立ち絵でも非常に軽量です：

| 出力サイズ（`--max-size`） | ディスク容量（全 PNG ＋ JSON） | GPU VRAM（展開テクスチャ） | システム RAM（頂点・状態） | 推奨用途 |
| --- | --- | --- | --- | --- |
| **`1024px` 高精細（標準）** | **`1.44 MB`**（猫耳少女 12 層）／ **`1.87 MB`**（ヒロイン 8 層） | `5.5 – 6.9 MB` | `< 0.2 MB` | 1080p/2K PC 版メインキャラ |
| **`768px` バランス版** | 約 **`0.8 – 1.0 MB`** | `3.0 – 3.9 MB` | `< 0.2 MB` | 登場人物の多い長編 RPG |
| **`512px` 超軽量版** | 約 **`0.35 – 0.48 MB`**（0.5 MB 未満） | `1.3 – 1.7 MB` | `< 0.2 MB` | Web／スマホ版／30 キャラ以上（標準 `330×350` 素材より 1.5 倍高精細） |

Cubism 3/4 モデル併用ブリッジ（`L2DMZ_Bridge.js`）の詳細は [`step2-mz-import/SKILL.md`](step2-mz-import/SKILL.md) をご覧ください。

---

## 4. ライセンスとサンプル素材の権利区分

| 対象 | ライセンス | 説明 |
| --- | --- | --- |
| **本リポジトリのコード・プラグイン・Python ツール・スキル・文書** | **MIT License** | 個人・商用ゲーム問わず無料で利用可能（収益上限なし）。 |
| **`samples/mz_ready_pack/img/portraits25d/` サンプル画像** | **RPG Maker MZ RTP 派生デモ素材（MIT 対象外）** | RPG Maker MZ 標準バストアップ素材をベースに **RPG Maker MZ プロジェクトおよび Steam ワークショップでの学習・動作確認用途のみ** を目的として同梱しています（KADOKAWA / Gotcha Gotcha Games の RPG Maker MZ 利用規約に従います）。他エンジンでの利用や単体再配布時は必ずご自身のオリジナル画像に差し替えてください。 |

- **非提携声明**：RPG Maker MZ は KADOKAWA / Gotcha Gotcha Games の製品、「Live2D」は株式会社 Live2D の登録商標です。本リポジトリには `rmmz_*.js` および `live2dcubismcore.min.js` は含まれていません。

---

## 5. AI 支援開発に関する声明（AI-Assisted Notice）

本プロジェクトは作者が AI 開発ツール（Antigravity / Gemini、Claude、GPT によるクロスレビュー）の支援を受けて開発し、RPG Maker MZ 実機暗号化ビルドおよびブラウザ動作テストで検証済みです。独自コードと文書はすべてクリーンルーム開発による MIT ライセンスです。全文は [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md) をご覧ください。

---

## 6. ドキュメント・更新履歴

- **更新履歴**：[`CHANGELOG.md`](CHANGELOG.md)
- **詳細開発・検証イテレーション記録（匿名化済み）**：[`docs/DEV_ITERATION_HISTORY.md`](docs/DEV_ITERATION_HISTORY.md)
- **Steam ワークショップ 3 言語紹介文（BBCode）**：[`steam_workshop/STEAM_WORKSHOP_TRILINGUAL.bbcode.txt`](steam_workshop/STEAM_WORKSHOP_TRILINGUAL.bbcode.txt)
- **サンプルパック案内**：[`samples/README.md`](samples/README.md)
