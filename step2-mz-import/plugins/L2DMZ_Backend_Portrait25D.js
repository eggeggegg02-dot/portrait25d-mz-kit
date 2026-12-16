//=============================================================================
// L2DMZ_Backend_Portrait25D.js  v0.1.0
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v0.1.2] L2DMZ Input B: Layered mesh portrait backend (Portrait25D). Place BELOW Portrait25DCore and L2DMZ_Bridge.
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 * @base L2DMZ_Bridge
 * @orderAfter L2DMZ_Bridge
 * @orderAfter Portrait25DCore
 *
 * @help
 * Requires: Portrait25DCore.js (placed ABOVE this plugin) and L2DMZ_Bridge.js.
 * Do not enable legacy Portrait25D_MZ.js at the same time (it would render twice).
 *
 * Manifest backend: "portrait25d", with portrait25d.rig pointing to the Portrait25D rig JSON.
 * Expression values:
 *   "smile"        Swap to expressions.smile variant (falls back to pose if not defined)
 *   "pose:gaze_r"  Trigger a pose (default/turn_l/turn_r/gaze_r/gaze_l/gaze_up/gaze_dn/nod/blink/talk/poke)
 * Motion values: "poke" or "pose:<poseName>"; unlisted names fall back to Bridge built-in motions.
 */
/*:zh_TW
 * @target MZ
 * @plugindesc [v0.1.2] L2DMZ 入口 B：分層網格立繪（Portrait25D 格式，含 NB3 拆層輸出）。排在 Portrait25DCore 與 L2DMZ_Bridge 下方。
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 * @base L2DMZ_Bridge
 * @orderAfter L2DMZ_Bridge
 * @orderAfter Portrait25DCore
 *
 * @help
 * 需要：Portrait25DCore.js（頂點變形核心，排在本插件上方）、L2DMZ_Bridge.js。
 * 不需要也不建議同時啟用 Portrait25D_MZ.js（兩套圖層會各畫一次）。
 *
 * 素材清單 backend 填 "portrait25d"，portrait25d.rig 指向 Portrait25D 綁定 JSON。
 * 表情對應（expressions）的值：
 *   "smile"        綁定 JSON 的 expressions.smile（換差分圖）；沒有這個表情時當成姿勢
 *   "pose:gaze_r"  指定姿勢（default/turn_l/turn_r/gaze_r/gaze_l/gaze_up/gaze_dn/nod/blink/talk/poke）
 * 動作對應（motions）的值："poke"（戳臉）或 "pose:<姿勢>"；沒列到的名稱交給 Bridge 的通用動作。
 */
/*:ja
 * @target MZ
 * @plugindesc [v0.1.2] L2DMZ 入口 B：レイヤーメッシュ立ち絵（Portrait25D 形式）。Portrait25DCore と L2DMZ_Bridge の下に配置。
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 * @base L2DMZ_Bridge
 * @orderAfter L2DMZ_Bridge
 * @orderAfter Portrait25DCore
 *
 * @help
 * 必須：Portrait25DCore.js（本プラグインの上に配置）、L2DMZ_Bridge.js。
 * 旧 Portrait25D_MZ.js との同時有効化は避けてください（二重描画になります）。
 *
 * マニフェストの backend に "portrait25d" を指定し、portrait25d.rig にリグ JSON を指定します。
 */

(() => {
  "use strict";
  if (!window.L2DMZ) throw new Error("L2DMZ_Backend_Portrait25D 要排在 L2DMZ_Bridge 下方");
  if (!window.Portrait25DCore || !window.Portrait25DCore.Portrait25DRig) {
    throw new Error("L2DMZ_Backend_Portrait25D 需要 Portrait25DCore.js，請在插件管理器把它排在上方並啟用");
  }

  const VERT = `
    precision mediump float;
    attribute vec2 aVertexPosition;
    attribute vec2 aTextureCoord;
    uniform mat3 translationMatrix;
    uniform mat3 projectionMatrix;
    varying vec2 vTextureCoord;
    void main() {
      vTextureCoord = aTextureCoord;
      gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
    }`;
  // PIXI 貼圖是預乘色：亮度只乘 rgb，透明度乘整個顏色（不再乘一次 alpha，避免邊緣發黑）
  const FRAG = `
    precision mediump float;
    varying vec2 vTextureCoord;
    uniform sampler2D uSampler;
    uniform float uBlush;
    uniform float uAlpha;
    uniform float uBrightness;
    void main() {
      vec4 c = texture2D(uSampler, vTextureCoord);
      if (c.a < 0.01) discard;
      if (uBlush > 0.01) {
        vec3 straight = c.rgb / max(c.a, 0.001);
        straight = 1.0 - (1.0 - straight) * (1.0 - vec3(uBlush * 0.14, 0.0, 0.02));
        c.rgb = straight * c.a;
      }
      c.rgb *= uBrightness;
      gl_FragColor = c * uAlpha;
    }`;
  let program = null;

  const Backend = {
    load(m, ctx) {
      const p = m.portrait25d;
      return ctx.loadJson(ctx.folder + p.rig).then((rig) => {
        if (!rig.layers || !rig.canvas) throw new Error(m.id + " 的綁定 JSON 缺 layers 或 canvas");
        const dir = ctx.folder + (p.layersDir ? p.layersDir.replace(/\/?$/, "/") : "");
        const jobs = [];
        for (const L of rig.layers) {
          jobs.push([L.id, L.file]);
          for (const v of Object.keys(L.variants || {})) jobs.push([L.id + ":" + v, L.variants[v]]);
        }
        const bitmaps = new Map();
        const smooth = rig.filtering !== "nearest";
        return Promise.all(jobs.map(([key, file]) => ctx.loadBitmap(dir, file, smooth).then((b) => bitmaps.set(key, b))))
          .then(() => ({ rig, bitmaps }));
      });
    },
    create(asset, m) {
      return new P25DView(asset, m);
    },
  };

  class P25DView extends PIXI.Container {
    constructor(asset, m) {
      super();
      if (!program) program = PIXI.Program.from(VERT, FRAG);
      this._m = m;
      this._rig = new window.Portrait25DCore.Portrait25DRig(asset.rig);
      this._recs = [];
      this._bright = 1;
      this.expression = "default";
      this.talking = false;
      const byId = Object.create(null);
      const nearest = asset.rig.filtering === "nearest";
      const mkTex = (bmp) => {
        const bt = bmp.baseTexture;
        bt.scaleMode = nearest ? PIXI.SCALE_MODES.NEAREST : PIXI.SCALE_MODES.LINEAR;
        bt.wrapMode = PIXI.WRAP_MODES.CLAMP;
        return new PIXI.Texture(bt);
      };
      for (const L of this._rig.layers) {
        const tex = mkTex(asset.bitmaps.get(L.id));
        const geom = new PIXI.Geometry().addAttribute("aVertexPosition", L.workPos, 2).addAttribute("aTextureCoord", L.uvs, 2).addIndex(L.indices);
        const shader = new PIXI.Shader(program, { uSampler: tex, uBlush: 0, uAlpha: 1, uBrightness: 1 });
        const mesh = new PIXI.Mesh(geom, shader);
        this.addChild(mesh);
        const rec = { L, mesh, geom, shader, tex, varTex: null, cur: "", maskMesh: null };
        if (L.variants) {
          rec.varTex = { "": tex };
          for (const v of Object.keys(L.variants)) {
            const b = asset.bitmaps.get(L.id + ":" + v);
            if (b) rec.varTex[v] = mkTex(b);
          }
        }
        this._recs.push(rec);
        byId[L.id] = rec;
      }
      for (const rec of this._recs) {
        const src = rec.L.maskSource && byId[rec.L.maskSource];
        if (src) {
          rec.maskMesh = new PIXI.Mesh(src.geom, src.shader);
          rec.maskMesh.renderable = false;
          this.addChild(rec.maskMesh);
          rec.mesh.mask = rec.maskMesh;
        }
      }
      this.update(1 / 60);
    }
    get rig() { return this._rig; }
    _ref(name, table) {
      const v = (this._m[table] || {})[name];
      return v === undefined ? (table === "expressions" ? name : null) : v;
    }
    setExpression(name) {
      const ref = String(this._ref(name, "expressions") || "default");
      const exprs = this._rig.rigData.expressions || {};
      if (ref.startsWith("pose:")) { this._rig.setExpression("default"); this._rig.setPose(ref.slice(5)); }
      else if (ref === "default") { this._rig.setExpression("default"); this._rig.setPose("default"); }
      else if (exprs[ref]) { this._rig.setPose("default"); this._rig.setExpression(ref); }
      else { this._rig.setExpression("default"); this._rig.setPose(ref); }
      this.expression = name;
    }
    playMotion(name) {
      const ref = this._ref(name, "motions") || (name === "poke" ? "poke" : null);
      if (!ref) return false;
      if (ref === "poke") this._rig.triggerPoke();
      else if (String(ref).startsWith("pose:")) this._rig.setPose(String(ref).slice(5));
      else return false;
      return true;
    }
    setTalking(b) { this.talking = !!b; this._rig.setTalking(this.talking); }
    setGaze(x, y) { this._rig.setLookTarget(x, -y); } // Core 的 y 向下為正
    setBrightness(b) { this._bright = b; return true; }
    update(dt) {
      this._rig.update(dt);
      for (const rec of this._recs) {
        const L = rec.L;
        rec.mesh.visible = L.visible;
        if (rec.maskMesh) rec.maskMesh.visible = L.visible;
        if (!L.visible) continue;
        rec.geom.getBuffer("aVertexPosition").update();
        rec.shader.uniforms.uBlush = L.blush;
        rec.shader.uniforms.uAlpha = L.opacity;
        rec.shader.uniforms.uBrightness = this._bright;
        if (rec.varTex) {
          const v = this._rig.variantFor(L);
          if (v !== rec.cur && rec.varTex[v]) { rec.cur = v; rec.shader.uniforms.uSampler = rec.varTex[v]; }
        }
      }
    }
    dispose() {
      // 只毀 Geometry 與 Texture 包裝，BaseTexture 交給 MZ 的 ImageManager 快取
      for (const rec of this._recs) {
        rec.mesh.mask = null;
        if (rec.maskMesh) rec.maskMesh.destroy({ children: false, texture: false, baseTexture: false });
        if (rec.varTex) for (const v in rec.varTex) if (v) rec.varTex[v].destroy(false);
        rec.tex.destroy(false);
        rec.mesh.destroy({ children: false, texture: false, baseTexture: false });
      }
      this._recs.length = 0;
      this.destroy({ children: false });
    }
  }

  window.L2DMZ.registerBackend("portrait25d", Backend);
})();
