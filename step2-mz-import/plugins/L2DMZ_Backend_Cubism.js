//=============================================================================
// L2DMZ_Backend_Cubism.js  v0.1.0
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v0.1.2] L2DMZ Input A: Live2D Cubism 3/4 model backend (.model3.json). User supplies Cubism Core. Place BELOW L2DMZ_Bridge.
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 * @base L2DMZ_Bridge
 * @orderAfter L2DMZ_Bridge
 *
 * @param coreFile
 * @text Cubism Core Filename
 * @desc Cubism Core file placed in js/libs/. Not bundled; download from Live2D's official website and check its license.
 * @default live2dcubismcore.min.js
 *
 * @param displayLib
 * @text pixi-live2d-display Filename
 * @desc Placed in js/libs/. RPG Maker MZ 1.x uses PixiJS 5.3, which requires v0.3.x (v0.4+ requires PixiJS 6).
 * @default pixi-live2d-display-0.3.1.cubism4.min.js
 *
 * @help
 * Manifest backend: "cubism4", with cubism4.model3 pointing to *.model3.json.
 * The importer places models in live2d/<id>/ (outside img/ so "Encrypt Images" won't break PIXI loading).
 *
 * License note: Cubism Core is proprietary software of Live2D Inc. Review Live2D's
 * Cubism SDK Release License terms before commercial distribution.
 */
/*:zh_TW
 * @target MZ
 * @plugindesc [v0.1.2] L2DMZ 入口 A：Live2D Cubism 3/4 模型（.model3.json）。Cubism Core 由使用者自備。排在 L2DMZ_Bridge 下方。
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 * @base L2DMZ_Bridge
 * @orderAfter L2DMZ_Bridge
 *
 * @param coreFile
 * @text Cubism Core 檔名
 * @desc 放在 js/libs/ 的 Cubism Core。本插件不附帶，請自行從 Live2D 官網下載並確認授權。
 * @default live2dcubismcore.min.js
 *
 * @param displayLib
 * @text pixi-live2d-display 檔名
 * @desc 放在 js/libs/。MZ 1.x 的 PixiJS 是 5.3，只能用 0.3.x 版（0.4 起需要 PixiJS 6）。
 * @default pixi-live2d-display-0.3.1.cubism4.min.js
 *
 * @help
 * 素材清單 backend 填 "cubism4"，cubism4.model3 指向 *.model3.json。
 * 匯入器把整個模型放在 live2d/<id>/（不放 img/，避免被「加密圖片」加密後 PIXI 讀不到貼圖）。
 *
 * 表情對應（expressions）的值：model3.json 裡 Expressions 的 Name；default 對應 null＝取消表情。
 * 動作對應（motions）的值：{"group":"TapBody","index":0}，或只寫群組名稱（隨機一個）。
 * 對嘴：說話時把 cubism4.lipSyncParam（預設 ParamMouthOpenY）來回推動。
 * 視線：Gaze 指令 → 模型的 focus（ParamAngleX/Y、ParamEyeBallX/Y）。
 *
 * 授權：Cubism Core 是 Live2D 的專有軟體，使用與發布遊戲前請自行確認 Live2D 的
 * 「Cubism SDK Release License」條件（小規模事業／個人有免授權費的門檻，以官網為準）。
 */
/*:ja
 * @target MZ
 * @plugindesc [v0.1.2] L2DMZ 入口 A：Live2D Cubism 3/4 モデル（.model3.json）。Cubism Core は利用者用意。L2DMZ_Bridge の下に配置。
 * @author Portrait25D-MZ-Kit
 * @url https://github.com/eggeggegg02-dot/portrait25d-mz-kit
 * @base L2DMZ_Bridge
 * @orderAfter L2DMZ_Bridge
 *
 * @param coreFile
 * @text Cubism Core ファイル名
 * @desc js/libs/ に配置する Cubism Core。同梱されていませんので Live2D 公式サイトより入手してください。
 * @default live2dcubismcore.min.js
 *
 * @param displayLib
 * @text pixi-live2d-display ファイル名
 * @desc js/libs/ に配置。MZ 1.x の PixiJS 5.3 では 0.3.x 系が必要です。
 * @default pixi-live2d-display-0.3.1.cubism4.min.js
 *
 * @help
 * マニフェストの backend に "cubism4"、cubism4.model3 に *.model3.json を指定します。
 * 暗号化画像の影響を避けるため、モデルは live2d/<id>/ へ配置されます。
 */

(() => {
  "use strict";
  if (!window.L2DMZ) throw new Error("L2DMZ_Backend_Cubism 要排在 L2DMZ_Bridge 下方");
  const P = PluginManager.parameters("L2DMZ_Backend_Cubism");
  const CORE = "js/libs/" + (P.coreFile || "live2dcubismcore.min.js");
  const LIB = "js/libs/" + (P.displayLib || "pixi-live2d-display-0.3.1.cubism4.min.js");

  const scriptCache = Object.create(null);
  function loadScript(src) {
    if (!scriptCache[src]) {
      scriptCache[src] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = src;
        s.async = false;
        s.onload = resolve;
        s.onerror = () => { delete scriptCache[src]; reject(new Error("讀不到 " + src)); };
        document.body.appendChild(s);
      });
    }
    return scriptCache[src];
  }

  let ready = null;
  function ensureRuntime() {
    if (!ready) {
      ready = loadScript(CORE)
        .catch(() => {
          throw new Error("Cubism Core 沒有安裝：請自行從 Live2D 官網下載 Cubism SDK for Web，確認授權後把 live2dcubismcore.min.js 放進 js/libs/（L2DMZ 不附帶）");
        })
        .then(() => {
          if (!window.Live2DCubismCore) throw new Error(CORE + " 載入了但沒有 Live2DCubismCore，檔案不對");
          return loadScript(LIB);
        })
        .then(() => {
          if (!PIXI.live2d || !PIXI.live2d.Live2DModel) throw new Error(LIB + " 載入失敗（版本需為 0.3.x 的 cubism4 版）");
          return PIXI.live2d;
        });
      ready.catch(() => { ready = null; });
    }
    return ready;
  }

  const Backend = {
    runtimeReady: ensureRuntime,
    load(m, ctx) {
      // 先確認執行時與 model3.json 讀得到；每個槽位在 create 時各自建一個模型實例
      return ensureRuntime().then(() => ctx.loadJson(ctx.folder + m.cubism4.model3)).then((settings) => {
        if (!settings.FileReferences || !settings.FileReferences.Moc) throw new Error(m.id + " 的 model3.json 沒有 Moc");
        return { url: ctx.folder + m.cubism4.model3, settings };
      });
    },
    create(asset, m) {
      return PIXI.live2d.Live2DModel.from(asset.url, { autoUpdate: false, autoInteract: false }).then((model) => new CubismView(model, m));
    },
  };

  class CubismView extends PIXI.Container {
    constructor(model, m) {
      super();
      this._m = m;
      this.model = model;
      this.expression = "default";
      this.talking = false;
      this._mouth = 0;
      this._t = 0;
      // 把模型縮放進清單的 canvas 方框（等比、底部置中）
      const c = m.canvas;
      const mw = model.internalModel.width, mh = model.internalModel.height;
      const k = Math.min(c.width / mw, c.height / mh);
      model.scale.set(k);
      model.x = (c.width - mw * k) / 2;
      model.y = c.height - mh * k;
      this.addChild(model);
      const lipId = (m.cubism4 && m.cubism4.lipSyncParam) || "ParamMouthOpenY";
      model.internalModel.on("beforeModelUpdate", () => {
        model.internalModel.coreModel.setParameterValueById(lipId, this._mouth);
      });
    }
    setExpression(name) {
      const ref = (this._m.expressions || {})[name];
      const em = this.model.internalModel.motionManager.expressionManager;
      if (!em) return;
      if (name === "default" || ref === null || ref === "default") {
        if (em.resetExpression) em.resetExpression();
      } else if (ref !== undefined) this.model.expression(ref);
      else console.warn("[L2DMZ] " + this._m.id + " 沒有表情 " + name);
      this.expression = name;
    }
    playMotion(name) {
      const ref = (this._m.motions || {})[name];
      if (!ref) return false;
      if (typeof ref === "string") this.model.motion(ref);
      else this.model.motion(ref.group, ref.index);
      return true;
    }
    setTalking(b) { this.talking = !!b; }
    setGaze(x, y) { this.model.internalModel.focusController.focus(x, y); }
    update(dt) {
      this._t += dt;
      const target = this.talking ? 0.5 + 0.5 * Math.abs(Math.sin(this._t * 14)) : 0;
      this._mouth += (target - this._mouth) * 0.5;
      this.model.update(dt * 1000);
    }
    dispose() {
      this.model.destroy({ children: true, texture: false, baseTexture: false }); // 同一模型多個槽位共用貼圖快取
      this.destroy({ children: false });
    }
  }

  window.L2DMZ.registerBackend("cubism4", Backend);
})();
