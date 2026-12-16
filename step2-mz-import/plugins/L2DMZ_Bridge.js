//=============================================================================
// L2DMZ_Bridge.js  v0.1.0
// 通用動態立繪橋接層：一份素材清單（manifest）＋可替換的後端（backend）
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v0.1.2] Universal animated portrait bridge: manifest-driven display across static, Portrait25D, and Cubism backends.
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 *
 * @help
 * Assets are imported by tools/l2dmz_import.py:
 *   data/l2dmz/<id>.json        Manifest JSON (with rewritten asset paths)
 *   img/l2dmz/<id>/...          Images (loaded via ImageManager; compatible with "Encrypt Images")
 *
 * Backends:
 *   static       Built-in. Base image + expression swap + mouth/blink overlays. Zero external libraries.
 *   portrait25d  Requires L2DMZ_Backend_Portrait25D.js (placed BELOW this plugin).
 *   cubism4      Requires L2DMZ_Backend_Cubism.js + user-supplied Live2D Cubism Core.
 *
 * All event commands use semantic names (e.g. expression "smile", motion "nod"),
 * mapped by the manifest so switching backends requires zero event changes.
 *
 * Script API: window.L2DMZ (show / hide / setExpression / playMotion / setSpeaker / ...)
 *
 * @param slots
 * @text Default Slots
 * @type string
 * @desc Comma-separated slot:xRatio:yRatio definitions. y=1 is bottom of screen.
 * @default left:0.22:1,center:0.5:1,right:0.78:1
 *
 * @param dimBrightness
 * @text Non-Speaker Brightness
 * @type number
 * @decimals 2
 * @min 0
 * @max 1
 * @default 0.6
 *
 * @param autoLipSync
 * @text Auto Lip-Sync with Message Window
 * @type boolean
 * @default true
 *
 * @param aboveWindows
 * @text Render Portraits Above Windows
 * @type boolean
 * @default false
 *
 * @command Show
 * @text Show Portrait
 * @arg slot
 * @text Slot
 * @default center
 * @arg id
 * @text Asset ID
 * @arg x
 * @text X (blank = slot default)
 * @arg y
 * @text Y (blank = slot default)
 * @arg scale
 * @text Scale (blank = manifest default)
 * @arg expression
 * @text Expression (semantic name, optional)
 * @arg fade
 * @text Fade-In Frames
 * @type number
 * @default 15
 * @arg wait
 * @text Wait Until Loaded
 * @type boolean
 * @default true
 *
 * @command Hide
 * @text Hide Portrait
 * @arg slot
 * @text Slot (blank = hide all)
 * @arg fade
 * @text Fade-Out Frames
 * @type number
 * @default 15
 *
 * @command Move
 * @text Move Portrait
 * @arg slot
 * @text Slot
 * @default center
 * @arg x
 * @text X
 * @arg y
 * @text Y
 * @arg scale
 * @text Scale
 * @arg duration
 * @text Duration Frames
 * @type number
 * @default 20
 *
 * @command Expression
 * @text Set Expression
 * @arg slot
 * @text Slot
 * @default center
 * @arg name
 * @text Expression Semantic Name
 * @default default
 *
 * @command Motion
 * @text Play Motion
 * @arg slot
 * @text Slot
 * @default center
 * @arg name
 * @text Motion Semantic Name (built-in: hop/shake/nod)
 * @default nod
 *
 * @command Speaker
 * @text Set Active Speaker
 * @arg slot
 * @text Slot (blank = restore all brightness)
 *
 * @command Talk
 * @text Manual Lip-Sync
 * @arg slot
 * @text Slot
 * @default center
 * @arg talking
 * @text Talking
 * @type boolean
 * @default true
 *
 * @command Gaze
 * @text Set Gaze
 * @arg slot
 * @text Slot
 * @default center
 * @arg x
 * @text Horizontal -1 (left) to 1 (right)
 * @default 0
 * @arg y
 * @text Vertical -1 (down) to 1 (up)
 * @default 0
 */
/*:zh_TW
 * @target MZ
 * @plugindesc [v0.1.2] 動態立繪通用橋接層：用素材清單載入立繪，事件指令不分後端（靜態分層／Portrait25D／Cubism）。
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 *
 * @help
 * 素材由 l2dmz_import.py 匯入：
 *   data/l2dmz/<id>.json        素材清單（匯入器改寫過路徑）
 *   img/l2dmz/<id>/...          圖片（經 ImageManager 讀取，相容「加密圖片」部署）
 *
 * 後端：
 *   static       內建。一張底圖＋表情換圖＋嘴型／眨眼覆蓋圖。不需任何外部程式庫。
 *   portrait25d  需另裝 L2DMZ_Backend_Portrait25D.js（排在本插件下方）。
 *   cubism4      需另裝 L2DMZ_Backend_Cubism.js 與使用者自備的 Cubism Core。
 *
 * 事件指令都用「語意名稱」（表情 smile、動作 nod），由素材清單對應到各後端的實際資料，
 * 換後端不用改事件。
 *
 * 腳本 API：window.L2DMZ（show / hide / setExpression / playMotion / setSpeaker / ...）
 *
 * @param slots
 * @text 預設槽位
 * @type string
 * @desc 槽位名:x比例:y比例，逗號分隔。y=1 是畫面底部。
 * @default left:0.22:1,center:0.5:1,right:0.78:1
 *
 * @param dimBrightness
 * @text 非說話者亮度
 * @type number
 * @decimals 2
 * @min 0
 * @max 1
 * @default 0.6
 *
 * @param autoLipSync
 * @text 對話框自動對嘴
 * @type boolean
 * @default true
 *
 * @param aboveWindows
 * @text 立繪蓋在視窗上方
 * @type boolean
 * @default false
 *
 * @command Show
 * @text 顯示立繪
 * @arg slot
 * @text 槽位
 * @default center
 * @arg id
 * @text 素材 ID
 * @arg x
 * @text X（留空用槽位預設）
 * @arg y
 * @text Y（留空用槽位預設）
 * @arg scale
 * @text 縮放（留空用素材清單）
 * @arg expression
 * @text 表情（語意名稱，可留空）
 * @arg fade
 * @text 淡入影格
 * @type number
 * @default 15
 * @arg wait
 * @text 等載入完成
 * @type boolean
 * @default true
 *
 * @command Hide
 * @text 隱藏立繪
 * @arg slot
 * @text 槽位（留空＝全部）
 * @arg fade
 * @text 淡出影格
 * @type number
 * @default 15
 *
 * @command Move
 * @text 移動立繪
 * @arg slot
 * @default center
 * @arg x
 * @arg y
 * @arg scale
 * @arg duration
 * @type number
 * @default 20
 *
 * @command Expression
 * @text 換表情
 * @arg slot
 * @default center
 * @arg name
 * @text 表情語意名稱
 * @default default
 *
 * @command Motion
 * @text 播動作
 * @arg slot
 * @default center
 * @arg name
 * @text 動作語意名稱（hop/shake/nod 為內建通用動作）
 * @default nod
 *
 * @command Speaker
 * @text 設定說話者
 * @arg slot
 * @text 槽位（留空＝全部恢復亮度）
 *
 * @command Talk
 * @text 手動對嘴
 * @arg slot
 * @default center
 * @arg talking
 * @type boolean
 * @default true
 *
 * @command Gaze
 * @text 視線
 * @arg slot
 * @default center
 * @arg x
 * @text 水平 -1（左）～1（右）
 * @default 0
 * @arg y
 * @text 垂直 -1（下）～1（上）
 * @default 0
 */
/*:ja
 * @target MZ
 * @plugindesc [v0.1.2] 動的立ち絵共通ブリッジ層：マニフェスト経由で static / Portrait25D / Cubism を統一制御します。
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 *
 * @help
 * 素材は tools/l2dmz_import.py で導入します：
 *   data/l2dmz/<id>.json        マニフェスト JSON
 *   img/l2dmz/<id>/...          画像（ImageManager 経由で読込・「暗号化画像」対応）
 *
 * バックエンド：
 *   static       標準内蔵。基本画像＋表情差分＋口パク／まばたき。外部ライブラリ不要。
 *   portrait25d  L2DMZ_Backend_Portrait25D.js を本プラグインの下に配置してください。
 *   cubism4      L2DMZ_Backend_Cubism.js と Live2D Cubism Core が必要です。
 *
 * スクリプト API：window.L2DMZ（show / hide / setExpression / playMotion / setSpeaker / ...）
 *
 * @param slots
 * @text デフォルトスロット
 * @type string
 * @desc スロット名:x比率:y比率 をカンマ区切りで指定（y=1 は画面下端）。
 * @default left:0.22:1,center:0.5:1,right:0.78:1
 *
 * @param dimBrightness
 * @text 非話者の明度
 * @type number
 * @decimals 2
 * @min 0
 * @max 1
 * @default 0.6
 *
 * @param autoLipSync
 * @text メッセージ自動口パク
 * @type boolean
 * @default true
 *
 * @param aboveWindows
 * @text ウィンドウより前面に表示
 * @type boolean
 * @default false
 *
 * @command Show
 * @text 立ち絵を表示
 * @arg slot
 * @text スロット
 * @default center
 * @arg id
 * @text 素材 ID
 * @arg x
 * @text X（空欄＝スロット標準）
 * @arg y
 * @text Y（空欄＝スロット標準）
 * @arg scale
 * @text 拡大率（空欄＝マニフェスト標準）
 * @arg expression
 * @text 表情（セマンティック名・省略可）
 * @arg fade
 * @text フェードイン（フレーム）
 * @type number
 * @default 15
 * @arg wait
 * @text 読込完了を待つ
 * @type boolean
 * @default true
 *
 * @command Hide
 * @text 立ち絵を非表示
 * @arg slot
 * @text スロット（空欄＝すべて）
 * @arg fade
 * @text フェードアウト（フレーム）
 * @type number
 * @default 15
 *
 * @command Move
 * @text 立ち絵を移動
 * @arg slot
 * @text スロット
 * @default center
 * @arg x
 * @text X
 * @arg y
 * @text Y
 * @arg scale
 * @text 拡大率
 * @arg duration
 * @text 移動時間（フレーム）
 * @type number
 * @default 20
 *
 * @command Expression
 * @text 表情を変更
 * @arg slot
 * @text スロット
 * @default center
 * @arg name
 * @text 表情名
 * @default default
 *
 * @command Motion
 * @text モーション再生
 * @arg slot
 * @text スロット
 * @default center
 * @arg name
 * @text モーション名（標準: hop/shake/nod）
 * @default nod
 *
 * @command Speaker
 * @text 話者を設定
 * @arg slot
 * @text スロット（空欄＝全員の明度を戻す）
 *
 * @command Talk
 * @text 手動口パク
 * @arg slot
 * @text スロット
 * @default center
 * @arg talking
 * @text 発話中
 * @type boolean
 * @default true
 *
 * @command Gaze
 * @text 視線を設定
 * @arg slot
 * @text スロット
 * @default center
 * @arg x
 * @text 水平 -1（左）〜1（右）
 * @default 0
 * @arg y
 * @text 垂直 -1（下）〜1（上）
 * @default 0
 */

(() => {
  "use strict";
  const PLUGIN_NAME = "L2DMZ_Bridge";
  const P = PluginManager.parameters(PLUGIN_NAME);
  const DIM = Number(P.dimBrightness || 0.6);
  const AUTO_LIP = String(P.autoLipSync || "true") === "true";
  const ABOVE_WINDOWS = String(P.aboveWindows || "false") === "true";

  const SLOT_DEFAULTS = {};
  String(P.slots || "left:0.22:1,center:0.5:1,right:0.78:1").split(",").forEach((s) => {
    const [name, rx, ry] = s.trim().split(":");
    if (name) SLOT_DEFAULTS[name] = { rx: Number(rx), ry: Number(ry) };
  });

  const num = (v, d) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? d : Number(v));
  const bool = (v, d) => (v === undefined || v === "" ? d : v === true || v === "true");

  //---------------------------------------------------------------------------
  // 素材清單讀取（XHR，路徑相對遊戲根目錄）
  //---------------------------------------------------------------------------
  function loadJson(url) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("GET", url);
      xhr.overrideMimeType("application/json");
      xhr.onload = () => {
        if (xhr.status < 400) {
          try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(new Error(url + " JSON 解析失敗：" + e.message)); }
        } else reject(new Error("讀不到 " + url + "（HTTP " + xhr.status + "）"));
      };
      xhr.onerror = () => reject(new Error("讀不到 " + url));
      xhr.send();
    });
  }

  function loadBitmapP(folder, file, smooth) {
    return new Promise((resolve, reject) => {
      const bmp = ImageManager.loadBitmap(folder, String(file).replace(/\.png$/i, ""));
      bmp.smooth = smooth !== false;
      const done = () => (bmp.isError() ? reject(new Error("讀不到圖片 " + folder + file)) : resolve(bmp));
      if (bmp.isReady() || bmp.isError()) done(); else bmp.addLoadListener(done);
    });
  }

  //---------------------------------------------------------------------------
  // 後端登錄
  //   backend = { load(manifest, ctx) -> Promise<asset>, create(asset, manifest, ctx) -> view 或 Promise<view> }
  //   view 必須是 PIXI.DisplayObject，可選方法：
  //     setTalking(b) setExpression(name) playMotion(name)->bool setGaze(x,y)
  //     setBrightness(b)->bool(自己處理亮度就回 true) update(dt) dispose()
  //   view 也要維護 view.expression（目前表情語意名）與 view.talking（是否在對嘴），測試與存檔用。
  //   setGaze 的座標：x 右為正，y 上為正，範圍 -1～1。
  //---------------------------------------------------------------------------
  const backends = Object.create(null);
  const manifestCache = Object.create(null);
  const assetCache = Object.create(null);

  function manifestUrl(id) { return "data/l2dmz/" + encodeURIComponent(id) + ".json"; }

  function getManifest(id) {
    if (!manifestCache[id]) {
      manifestCache[id] = loadJson(manifestUrl(id)).then((m) => {
        if (m.format !== "l2dmz") throw new Error(manifestUrl(id) + " 不是 l2dmz 素材清單");
        if (m.id !== id) throw new Error(manifestUrl(id) + " 的 id 是 " + m.id + "，跟檔名不符");
        return m;
      });
      manifestCache[id].catch(() => delete manifestCache[id]);
    }
    return manifestCache[id];
  }

  function ctxFor(m) {
    // 匯入器會寫 _assetRoot（static/portrait25d 在 img/l2dmz/<id>/，cubism4 在 live2d/<id>/）
    const folder = m._assetRoot || "img/l2dmz/" + m.id + "/";
    return { folder, loadBitmap: loadBitmapP, loadJson, smooth: m.filtering !== "nearest" };
  }

  function getAsset(id) {
    if (!assetCache[id]) {
      assetCache[id] = getManifest(id).then((m) => {
        const be = backends[m.backend];
        if (!be) throw new Error("素材 " + id + " 要用後端「" + m.backend + "」，但沒有安裝對應的 L2DMZ_Backend 插件");
        return Promise.resolve(be.load(m, ctxFor(m))).then((asset) => ({ manifest: m, asset }));
      });
      assetCache[id].catch(() => delete assetCache[id]);
    }
    return assetCache[id];
  }

  //---------------------------------------------------------------------------
  // 內建後端：static（底圖＋表情換圖＋嘴型／眨眼覆蓋）
  //---------------------------------------------------------------------------
  const StaticBackend = {
    load(m, ctx) {
      const s = m.static || {};
      const files = new Set([s.base]);
      Object.values(m.expressions || {}).forEach((f) => f && files.add(f));
      if (s.mouth) { files.add(s.mouth.closed); (s.mouth.open || []).forEach((f) => files.add(f)); }
      if (s.blink) (s.blink.frames || []).forEach((f) => files.add(f));
      files.delete(undefined); files.delete(null);
      const map = new Map();
      return Promise.all([...files].map((f) => ctx.loadBitmap(ctx.folder, f, ctx.smooth).then((b) => map.set(f, b)))).then(() => map);
    },
    create(bitmaps, m) {
      return new StaticView(bitmaps, m);
    },
  };

  class StaticView extends PIXI.Container {
    constructor(bitmaps, m) {
      super();
      this._b = bitmaps;
      this._m = m;
      const s = m.static || {};
      this._base = new Sprite(bitmaps.get(s.base));
      this.addChild(this._base);
      this._mouth = null;
      if (s.mouth) {
        this._mouth = new Sprite(bitmaps.get(s.mouth.closed));
        this._mouth.move(s.mouth.x || 0, s.mouth.y || 0);
        this.addChild(this._mouth);
      }
      this._eye = null;
      if (s.blink && s.blink.frames && s.blink.frames.length) {
        this._eye = new Sprite();
        this._eye.move(s.blink.x || 0, s.blink.y || 0);
        this._eye.visible = false;
        this.addChild(this._eye);
      }
      this.talking = false;
      this._t = 0;
      this._blinkWait = this._nextBlink();
      this._blinkFrame = -1;
      this.expression = "default";
    }
    _nextBlink() {
      const r = (this._m.static.blink && this._m.static.blink.interval) || [120, 300];
      return r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1));
    }
    setExpression(name) {
      const f = (this._m.expressions || {})[name];
      const file = f || this._m.static.base;
      if (name !== "default" && !f) console.warn("[L2DMZ] " + this._m.id + " 沒有表情 " + name);
      this._base.bitmap = this._b.get(file);
      this.expression = name;
    }
    setTalking(b) { this.talking = !!b; }
    update() {
      this._t++;
      const s = this._m.static;
      if (this._mouth) {
        const open = s.mouth.open || [];
        if (this.talking && open.length) {
          const step = s.mouth.frameTicks || 5;
          const i = Math.floor(this._t / step) % (open.length + 1);
          this._mouth.bitmap = this._b.get(i === 0 ? s.mouth.closed : open[i - 1]);
        } else this._mouth.bitmap = this._b.get(s.mouth.closed);
      }
      if (this._eye) {
        const fr = s.blink.frames;
        if (this._blinkFrame < 0) {
          if (--this._blinkWait <= 0) this._blinkFrame = 0;
        } else {
          const seq = fr.concat(fr.slice(0, -1).reverse());
          const i = Math.floor(this._blinkFrame / 3);
          if (i >= seq.length) { this._blinkFrame = -1; this._eye.visible = false; this._blinkWait = this._nextBlink(); }
          else { this._eye.bitmap = this._b.get(seq[i]); this._eye.visible = true; this._blinkFrame++; }
        }
      }
    }
    dispose() { this.destroy({ children: true }); }
  }

  backends["static"] = StaticBackend;

  //---------------------------------------------------------------------------
  // 通用動作（任何後端都能用，作用在槽位容器上）
  //---------------------------------------------------------------------------
  const GENERIC_MOTIONS = {
    hop: (t) => ({ dy: -Math.sin(Math.min(t / 16, 1) * Math.PI) * 18, done: t >= 16 }),
    shake: (t) => ({ dx: Math.sin(t * 1.7) * 10 * (1 - t / 24), done: t >= 24 }),
    nod: (t) => ({ dy: Math.sin(Math.min(t / 20, 1) * Math.PI * 2) * 6, done: t >= 20 }),
  };

  //---------------------------------------------------------------------------
  // 槽位容器：位置、縮放、淡入淡出、亮度、通用動作
  //---------------------------------------------------------------------------
  class L2DSlot extends PIXI.Container {
    constructor(name, manifest, view) {
      super();
      this.slotName = name;
      this.manifest = manifest;
      this.view = view;
      const c = manifest.canvas || { width: view.width, height: view.height };
      const a = manifest.anchor || { x: 0.5, y: 1 };
      view.x = -c.width * a.x;
      view.y = -c.height * a.y;
      this.addChild(view);
      this._alphaTarget = 1;
      this._alphaStep = 1;
      this._removeAtZero = false;
      this._bright = 1;
      this._brightTarget = 1;
      this._filter = null;
      this._tween = null;
      this._motion = null;
      this._base = { x: 0, y: 0 };
    }
    place(x, y, scale) { this._base.x = x; this._base.y = y; this.scale.set(scale); this._applyPos(0, 0); }
    _applyPos(dx, dy) { this.x = this._base.x + dx; this.y = this._base.y + dy; }
    fadeTo(target, frames, removeAtZero) {
      this._alphaTarget = target;
      this._alphaStep = frames > 0 ? Math.abs(target - this.alpha) / frames : 1;
      this._removeAtZero = !!removeAtZero;
      if (frames <= 0) this.alpha = target;
    }
    moveTo(x, y, scale, frames) {
      this._tween = { fx: this._base.x, fy: this._base.y, fs: this.scale.x, tx: x, ty: y, ts: scale, t: 0, n: Math.max(1, frames) };
    }
    setBrightness(b) { this._brightTarget = b; }
    playMotion(name) {
      if (this.view.playMotion && this.view.playMotion(name)) return;
      if (GENERIC_MOTIONS[name]) this._motion = { fn: GENERIC_MOTIONS[name], t: 0 };
      else console.warn("[L2DMZ] " + this.manifest.id + " 沒有動作 " + name);
    }
    get finished() { return this._removeAtZero && this.alpha <= 0; }
    updateSlot(dt) {
      if (this.alpha !== this._alphaTarget) {
        const d = this._alphaTarget - this.alpha;
        this.alpha = Math.abs(d) <= this._alphaStep ? this._alphaTarget : this.alpha + Math.sign(d) * this._alphaStep;
      }
      if (this._tween) {
        const w = this._tween; w.t++;
        const k = 1 - Math.pow(1 - Math.min(w.t / w.n, 1), 3);
        this._base.x = w.fx + (w.tx - w.fx) * k;
        this._base.y = w.fy + (w.ty - w.fy) * k;
        this.scale.set(w.fs + (w.ts - w.fs) * k);
        if (w.t >= w.n) this._tween = null;
      }
      let dx = 0, dy = 0;
      if (this._motion) {
        const r = this._motion.fn(this._motion.t++);
        dx = r.dx || 0; dy = r.dy || 0;
        if (r.done) this._motion = null;
      }
      this._applyPos(dx, dy);
      if (this._bright !== this._brightTarget) {
        const d = this._brightTarget - this._bright;
        this._bright = Math.abs(d) < 0.03 ? this._brightTarget : this._bright + d * 0.2;
        if (!(this.view.setBrightness && this.view.setBrightness(this._bright))) {
          if (this._bright >= 0.999) { this.filters = null; this._filter = null; }
          else {
            if (!this._filter) { this._filter = new PIXI.filters.ColorMatrixFilter(); this.filters = [this._filter]; }
            this._filter.brightness(this._bright, false);
          }
        }
      }
      if (this.view.update) this.view.update(dt);
    }
    dispose() {
      if (this.view.dispose) this.view.dispose(); else this.view.destroy({ children: true });
      this.destroy();
    }
  }

  //---------------------------------------------------------------------------
  // 管理器：狀態存在 $gameSystem._l2dmz（存讀檔延續），畫面物件掛在場景圖層
  //---------------------------------------------------------------------------
  const L2DMZ = {
    backends,
    _layer: null,
    _slots: Object.create(null),   // slotName -> L2DSlot（目前場景）
    _seq: Object.create(null),     // slotName -> 序號，防止舊的非同步載入蓋掉新指令
    _pending: 0,
    _error: null,
    _manualTalk: Object.create(null),

    registerBackend(name, impl) { backends[name] = impl; },
    state() {
      if (!$gameSystem._l2dmz) $gameSystem._l2dmz = { slots: {}, speaker: "" };
      return $gameSystem._l2dmz;
    },
    slotPos(slot, x, y) {
      const d = SLOT_DEFAULTS[slot] || SLOT_DEFAULTS.center || { rx: 0.5, ry: 1 };
      return { x: num(x, Math.round(Graphics.width * d.rx)), y: num(y, Math.round(Graphics.height * d.ry)) };
    },
    isLoading() { return this._pending > 0; },
    takeError() { const e = this._error; this._error = null; return e; },

    show(slot, id, opt) {
      opt = opt || {};
      const st = this.state();
      const pos = this.slotPos(slot, opt.x, opt.y);
      const rec = { id, x: pos.x, y: pos.y, scale: opt.scale, expression: opt.expression || "default" };
      st.slots[slot] = rec;
      this._spawn(slot, rec, num(opt.fade, 15));
    },
    _spawn(slot, rec, fade) {
      const seq = (this._seq[slot] = (this._seq[slot] || 0) + 1);
      this._pending++;
      getAsset(rec.id)
        .then(({ manifest, asset }) => {
          if (this._seq[slot] !== seq || !this._layer) return null;
          return Promise.resolve(backends[manifest.backend].create(asset, manifest, ctxFor(manifest))).then((view) => ({ manifest, view }));
        })
        .then((r) => {
          if (!r) return;
          const { manifest, view } = r;
          if (this._seq[slot] !== seq || !this._layer) {
            if (view.dispose) view.dispose(); else view.destroy({ children: true });
            return;
          }
          const s = new L2DSlot(slot, manifest, view);
          s.place(rec.x, rec.y, num(rec.scale, num(manifest.scale, 1)));
          if (rec.expression && view.setExpression) view.setExpression(rec.expression);
          if (rec.gaze && view.setGaze) view.setGaze(rec.gaze[0], rec.gaze[1]);
          s.alpha = fade > 0 ? 0 : 1;
          s.fadeTo(1, fade);
          const old = this._slots[slot];
          if (old) old.dispose();
          this._slots[slot] = s;
          this._layer.addChild(s);
          this._applySpeaker(true);
        })
        .catch((e) => {
          console.error("[L2DMZ]", e);
          this._error = e;
        })
        .then(() => { this._pending--; });
    },
    hide(slot, fade) {
      const st = this.state();
      const names = slot ? [slot] : Object.keys(st.slots);
      for (const n of names) {
        delete st.slots[n];
        this._seq[n] = (this._seq[n] || 0) + 1;
        const s = this._slots[n];
        if (s) s.fadeTo(0, num(fade, 15), true);
      }
      if (!slot || st.speaker === slot) st.speaker = "";
    },
    move(slot, x, y, scale, frames) {
      const rec = this.state().slots[slot];
      if (!rec) return;
      const s = this._slots[slot];
      const nx = num(x, rec.x), ny = num(y, rec.y);
      const ns = num(scale, s ? s.scale.x : num(rec.scale, 1));
      rec.x = nx; rec.y = ny; rec.scale = ns;
      if (s) s.moveTo(nx, ny, ns, num(frames, 20));
    },
    setExpression(slot, name) {
      const rec = this.state().slots[slot];
      if (rec) rec.expression = name;
      const s = this._slots[slot];
      if (s && s.view.setExpression) s.view.setExpression(name);
    },
    playMotion(slot, name) { const s = this._slots[slot]; if (s) s.playMotion(name); },
    setGaze(slot, x, y) {
      const rec = this.state().slots[slot];
      if (rec) rec.gaze = [num(x, 0), num(y, 0)];
      const s = this._slots[slot];
      if (s && s.view.setGaze) s.view.setGaze(num(x, 0), num(y, 0));
    },
    setTalking(slot, flag) { this._manualTalk[slot] = !!flag; },
    setSpeaker(slot) { this.state().speaker = slot || ""; this._applySpeaker(false); },
    _applySpeaker() {
      const sp = this.state().speaker;
      for (const n in this._slots) {
        const s = this._slots[n];
        s.setBrightness(!sp || n === sp ? 1 : DIM);
        if (sp && n === sp && this._layer) this._layer.addChild(s); // 說話者移到最前
      }
    },
    speakerSlot() {
      const st = this.state();
      if (st.speaker && this._slots[st.speaker]) return st.speaker;
      const names = Object.keys(this._slots).filter((n) => !this._slots[n].finished && st.slots[n]);
      return names.length === 1 ? names[0] : "";
    },

    // 場景掛載／卸載
    attach(scene) {
      this._layer = new PIXI.Container();
      this._slots = Object.create(null);
      const st = this.state();
      for (const n in st.slots) this._spawn(n, st.slots[n], 0);
      return this._layer;
    },
    detach() {
      for (const n in this._slots) this._slots[n].dispose();
      this._slots = Object.create(null);
      this._layer = null;
    },
    update() {
      if (!this._layer) return;
      const msgTalking = AUTO_LIP && L2DMZ._messageTalking;
      const auto = msgTalking ? this.speakerSlot() : "";
      for (const n in this._slots) {
        const s = this._slots[n];
        const talk = this._manualTalk[n] || n === auto;
        if (s.view.setTalking) s.view.setTalking(talk);
        s.updateSlot(1 / 60);
        if (s.finished) { s.dispose(); delete this._slots[n]; }
      }
    },
    // 測試用：目前畫面狀態摘要
    debugInfo() {
      const out = {};
      for (const n in this._slots) {
        const s = this._slots[n];
        out[n] = { id: s.manifest.id, backend: s.manifest.backend, x: s.x, y: s.y, scale: s.scale.x, alpha: s.alpha,
          brightness: s._bright, expression: s.view.expression, talking: !!s.view.talking };
      }
      return { pending: this._pending, slots: out, saved: JSON.parse(JSON.stringify(this.state())) };
    },
  };
  window.L2DMZ = L2DMZ;

  //---------------------------------------------------------------------------
  // 場景掛載：Scene_Map／Scene_Battle 的視窗層下方（或上方）
  //---------------------------------------------------------------------------
  const isPortraitScene = (s) => s instanceof Scene_Map || s instanceof Scene_Battle;

  const _createWindowLayer = Scene_Base.prototype.createWindowLayer;
  Scene_Base.prototype.createWindowLayer = function () {
    if (isPortraitScene(this) && !ABOVE_WINDOWS) this.addChild(L2DMZ.attach(this));
    _createWindowLayer.call(this);
    if (isPortraitScene(this) && ABOVE_WINDOWS) this.addChild(L2DMZ.attach(this));
  };

  const _terminate = Scene_Base.prototype.terminate;
  Scene_Base.prototype.terminate = function () {
    if (isPortraitScene(this)) L2DMZ.detach();
    _terminate.call(this);
  };

  const _update = Scene_Base.prototype.update;
  Scene_Base.prototype.update = function () {
    _update.call(this);
    if (isPortraitScene(this)) L2DMZ.update();
  };

  // 對話框正在吐字＝說話中
  const _wmUpdate = Window_Message.prototype.update;
  Window_Message.prototype.update = function () {
    _wmUpdate.call(this);
    L2DMZ._messageTalking = this.isOpen() && !!this._textState && !this.pause && this._waitCount === 0;
  };

  // 等載入
  const _updateWaitMode = Game_Interpreter.prototype.updateWaitMode;
  Game_Interpreter.prototype.updateWaitMode = function () {
    if (this._waitMode === "l2dmz") {
      const err = L2DMZ.takeError();
      if (err) throw err;
      if (L2DMZ.isLoading()) return true;
      this._waitMode = "";
      return false;
    }
    return _updateWaitMode.call(this);
  };

  //---------------------------------------------------------------------------
  // 插件指令
  //---------------------------------------------------------------------------
  PluginManager.registerCommand(PLUGIN_NAME, "Show", function (a) {
    if (!a.id) throw new Error("[L2DMZ] 顯示立繪沒有填素材 ID");
    L2DMZ.show(a.slot || "center", a.id, { x: a.x, y: a.y, scale: a.scale, expression: a.expression, fade: a.fade });
    if (bool(a.wait, true)) this.setWaitMode("l2dmz");
  });
  PluginManager.registerCommand(PLUGIN_NAME, "Hide", (a) => L2DMZ.hide(a.slot || "", a.fade));
  PluginManager.registerCommand(PLUGIN_NAME, "Move", (a) => L2DMZ.move(a.slot || "center", a.x, a.y, a.scale, a.duration));
  PluginManager.registerCommand(PLUGIN_NAME, "Expression", (a) => L2DMZ.setExpression(a.slot || "center", a.name || "default"));
  PluginManager.registerCommand(PLUGIN_NAME, "Motion", (a) => L2DMZ.playMotion(a.slot || "center", a.name || "nod"));
  PluginManager.registerCommand(PLUGIN_NAME, "Speaker", (a) => L2DMZ.setSpeaker(a.slot || ""));
  PluginManager.registerCommand(PLUGIN_NAME, "Talk", (a) => L2DMZ.setTalking(a.slot || "center", bool(a.talking, true)));
  PluginManager.registerCommand(PLUGIN_NAME, "Gaze", (a) => L2DMZ.setGaze(a.slot || "center", a.x, a.y));
})();
