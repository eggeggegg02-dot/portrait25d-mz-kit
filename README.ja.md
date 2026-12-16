# Portrait25D-MZ-Kit — 2.5D 動的立ち絵制作＆RPGツクールMZ 統合キット

[English](README.md) · [繁體中文](README.zh-TW.md) · **日本語**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.1.3-green.svg)](https://github.com/eggeggegg02-dot/portrait25d-mz-kit/releases)

インディーゲーム開発者向けの、**モジュール式・商用利用可能（MIT License）**な 2.5D 動的立ち絵制作パイプラインおよび **RPGツクールMZ（PixiJS 5.3.12）** ネイティブ統合ツールキットです。  
用途に合わせて単体でも連携でも使える**2つの独立ステップ**に分離されています：

| 利用シーン | 使用ディレクトリ | 対象となる開発者 |
| --- | --- | --- |
| **ステップ 1 のみ（パーツ分割／素材化）** | [`step1-portrait-rig/`](step1-portrait-rig/) | 1 枚の静止立ち絵から、AI パーツ分割やオフラインスクリプトで 2.5D レイヤー素材やシームレス動画 CG を作成したい方 |
| **ステップ 2 のみ（RPGツクールMZ へ導入）** | [`step2-mz-import/`](step2-mz-import/) | すでに**レイヤー PNG／グリーンバック分割画像**、または**正規ライセンス取得済みの Live2D Cubism 3/4 モデル（`.model3.json`）**をお持ちで、MZ イベントから制御したい方 |
| **ステップ 1 + 2 一貫ワークフロー** | `step1-portrait-rig/` → `step2-mz-import/` | 1 枚の静止画からパーツ分割・パッキング・RPGツクールMZ 自動導入・ヘッドレスブラウザ検証までを一気通貫で行いたい方 |

---

## 一、全体アーキテクチャ（2 ステップ × 2 入口 × 統一出口）

```text
[ステップ 1：静止立ち絵 → レイヤー素材化]（step1-portrait-rig/）
  高解像度アニメ立ち絵 ──▶ 10〜12 層の純パーツ分割（#00FF00 グリーンバック .jpg または透過 .png）
  ドット絵／大動作     ──▶ Mode 3 動的 CG シームレスループ動画（scripts/make_cg_seamless_loop.py）
                                    │
                                    ▼
[ステップ 2：動的立ち絵 → RPGツクールMZ]（step2-mz-import/）
  入口 A：Cubism 3/4 モデル (*.model3.json) ── tools/l2dmz_from_cubism.py ─┐
  入口 B：ステップ 1 素材 / 絵師 PNG / Rig  ── tools/l2dmz_from_layers.py ─┤
                                                                           ▼
                                               共通マニフェスト (l2dmz.manifest.json)
                                                                           │
                                        tools/l2dmz_import.py（自動バックアップ＆プラグイン登録）
                                                                           ▼
                              RPGツクールMZ プロジェクト（L2DMZ_Bridge.js ＋ 各 Backend）
                     複数スロット / フェード＆移動補間 / 話者ハイライト / 自動口パク / セーブ復元 / 暗号化画像対応
```

---

## 二、クイックスタート

### パターン A：ステップ 1 のみ（静止立ち絵を 2.5D レイヤー素材へ分割）
1. [`step1-portrait-rig/SKILL.md`](step1-portrait-rig/SKILL.md) を参照し、画風と動きの幅に応じて **Mode 1**（高解像度インタラクティブ立ち絵）、**Mode 2**（軽量シェーダー CG）、**Mode 3**（シームレスループ動画 CG）を選択します。
2. `#00FF00` グリーンバック分割画像の透過・検証には [`step1-portrait-rig/scripts/chroma_clean_and_verify.py`](step1-portrait-rig/scripts/chroma_clean_and_verify.py)、動画ループ化には [`step1-portrait-rig/scripts/make_cg_seamless_loop.py`](step1-portrait-rig/scripts/make_cg_seamless_loop.py) を使用します。

### パターン B：ステップ 2 のみ（既存素材を RPGツクールMZ へ導入）
詳細は [`step2-mz-import/SKILL.md`](step2-mz-import/SKILL.md) を参照してください：

- **入口 B（レイヤー画像 / Portrait25D — 外部プロプライエタリ SDK 不要）**：
  ```bash
  python3 step2-mz-import/tools/l2dmz_from_layers.py \
    --src <レイヤー画像フォルダ> \
    --id <キャラID> \
    --out <出力フォルダ> \
    --license "<素材ライセンス>" \
    --import-to <MZプロジェクトフォルダ> --install-plugin --demo-event 1:8:5
  ```
- **入口 A（正規ライセンス済み Cubism 3/4 モデル — 実験的）**：
  ```bash
  python3 step2-mz-import/tools/l2dmz_from_cubism.py \
    --model3 <モデルフォルダ>/<名前>.model3.json \
    --id <キャラID> \
    --out <出力フォルダ> \
    --license "<モデルライセンス>" \
    --import-to <MZプロジェクトフォルダ> --install-plugin --demo-event 1:8:5
  ```
  *(※ Cubism 3/4 バックエンドは現在**実験的（Experimental）**扱いです。実モデルと Cubism Core での完全な実機検証は今後の課題です。`live2dcubismcore.min.js` は利用者ご自身で Live2D 公式サイトから入手し、`<MZプロジェクト>/js/libs/` に配置してください。)*

- **自動ヘッドレスブラウザ検証** *(正規の RPGツクールMZ プロジェクト・Node.js・Playwright Chromium がローカルに必要です)*：
  ```bash
  bash step2-mz-import/tests/run_test.sh <MZプロジェクトフォルダ> <テスト出力フォルダ> --id=<キャラID>
  ```

### 既知の制限（`v0.1.x`）
- **戦闘シーン（`Scene_Battle`）**：現在はマップシーン（`Scene_Map`）中心で検証済みであり、戦闘シーンは未検証です。
- **Cubism 3/4 路線**：現在**実験的**位置づけです。正規ライセンスモデルでの動作確認レポートを歓迎します。
- **ステップ 1 Mode 2 / Mode 3 統一バックエンド**：Shader および `.webm` 動画バックエンドは今後のリリースで対応予定です。

### パターン C：ステップ 1 + 2 一貫利用
1. `step1-portrait-rig/SKILL.md` の規約に従い、同サイズのパーツ分割画像を出力します（`02b_back_hair`, `03_body`, `04_face`, `05_eye_sclera`, `06_eye_irises`, `07_eyelashes_brows`, `08_mouth`, `09_front_bangs` 等。表情差分は `<部位>@<表情名>`）。
2. そのフォルダをそのまま `step2-mz-import/tools/l2dmz_from_layers.py --src ... --import-to <MZプロジェクト> --install-plugin` に渡すだけで、ソフトエッジ透過・Tight-BBox トリミング・`l2dmz.manifest.json` 生成・MZ 導入まで一括完了します。

---

## 三、ライセンスと商用利用について

| 項目 | 入口 B（Portrait25D レイヤーメッシュ） | 入口 A（Cubism 3/4 モデル） |
| --- | --- | --- |
| **本キットのコード** | MIT License（ロイヤリティ不要・売上制限なし） | MIT License（MIT 版 `pixi-live2d-display 0.3.1` 同梱） |
| **プロプライエタリ依存** | **なし**（純 JS `Portrait25DCore.js` ＋ MZ 標準 PixiJS） | 利用者が Live2D Cubism Core を別途用意（Live2D 公式規約準拠） |
| **MZ「画像ファイルの暗号化」デプロイ** | ✅ 対応（`ImageManager` 経由で `img/l2dmz/<id>/` を読込） | 独立フォルダ `live2d/<id>/`（暗号化対象外） |

- **非提携表記**：「Live2D」は株式会社Live2Dの登録商標です。「RPGツクールMZ」は株式会社KADOKAWA／株式会社Gotcha Gotcha Gamesの製品です。本リポジトリには `rmmz_*.js`、`live2dcubismcore.min.js`、および第三者の著作物であるキャラクター画像は**一切含まれていません**。

---

## 四、AI支援に関するお知らせ（AI-Assisted Notice）

- **日本語**：本プロジェクトは作者が AI 開発ツール（Antigravity / Gemini、Claude、GPT）の支援を受けて開発し、RPGツクールMZ 実機ビルド（暗号化画像デプロイ含む）およびヘッドレス Chromium 自動テスト（14/14 合格）で検証済みです。独自コードはすべてクリーンルーム開発による MIT ライセンスです。詳細は [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md) をご覧ください。
- **English**: This project was developed by the author with AI assistance (Antigravity / Gemini, Claude, and GPT reviews) and verified via real RPG Maker MZ encrypted-image builds and automated headless Chromium tests (14/14 passed). All original code is clean-room MIT licensed. See [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md).
- **繁體中文**：本開源專案由作者結合 AI 工具（Antigravity / Gemini、Claude、GPT 跨平台審查）輔助開發，並經真實 RPG Maker MZ 加密部署實測與無頭 Chromium 自動化測試（14/14 通過）驗證。所有自研程式碼與文件皆採 Clean-Room 獨立開發，不含任何 AGPL-3.0 或非商用來源。詳見 [`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md)。

---

## 五、ドキュメント・更新履歴

- **更新履歴（Changelog）**：[`CHANGELOG.md`](CHANGELOG.md)
- **詳細開発・検証ログ（匿名化済み・繁體中文）**：[`docs/DEV_ITERATION_HISTORY.md`](docs/DEV_ITERATION_HISTORY.md)
- **ステップ 2 設計ドキュメント**：[`docs/DESIGN_STEP2_MZ_IMPORT.md`](docs/DESIGN_STEP2_MZ_IMPORT.md)
- **AI 支援に関するお知らせ全文（EN / ZH-TW / JA）**：[`docs/AI_ASSISTED_NOTICE.md`](docs/AI_ASSISTED_NOTICE.md)
