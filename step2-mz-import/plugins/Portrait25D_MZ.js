/*:
 * @target MZ
 * @plugindesc [v1.0 Complete] Native PIXI.Mesh 2.5D Multi-Slot Portrait Engine (Auto Lip-Sync, Tweens, Save/Load, Map & Battle)
 * @author Portrait25D Pipeline (Clean-Room Commercial-Safe)
 *
 * @help
 * Requires Portrait25DCore.js loaded ABOVE this plugin.
 *
 * Asset layout (100% compatible with MZ "Deploy -> Encrypt Images"):
 *   - Rig JSON:  data/portraits25d/<charId>.json
 *   - Layer PNG: img/portraits25d/<charId>/<layer>.png (loaded via ImageManager.loadBitmap)
 *
 * Features:
 *   - Multi-slot portraits (e.g. left / center / right / custom slot IDs)
 *   - Smooth fade-in, fade-out, position/scale tweening, and speaker highlight/dimming
 *   - Automatic lip-sync hooked into MZ Window_Message character output
 *   - Full save/load persistence via $gameSystem._portrait25dSlots (Map & Battle)
 *
 * @param autoLipSync
 * @text Auto Lip-Sync on Message
 * @type boolean
 * @default true
 *
 * @param nonSpeakerDim
 * @text Non-Speaker Brightness (0.3 - 1.0)
 * @type string
 * @default 0.62
 *
 * @command ShowPortrait
 * @text Show 2.5D Portrait (Slot)
 * @arg slot
 * @text Slot ID (left/center/right/custom)
 * @type string
 * @default center
 * @arg charId
 * @text Character ID
 * @type string
 * @default catgirl
 * @arg x
 * @text Screen X
 * @type number
 * @default 408
 * @arg y
 * @text Screen Y
 * @type number
 * @default 312
 * @arg scale
 * @text Scale
 * @type string
 * @default 0.48
 * @arg fadeDuration
 * @text Fade-In Frames (0=instant)
 * @type number
 * @default 15
 * @arg waitForLoad
 * @text Wait Until Loaded
 * @type boolean
 * @default true
 *
 * @command MovePortrait
 * @text Move / Scale Portrait (Tween)
 * @arg slot
 * @type string
 * @default center
 * @arg x
 * @type number
 * @default 408
 * @arg y
 * @type number
 * @default 312
 * @arg scale
 * @type string
 * @default 0.48
 * @arg duration
 * @text Tween Frames
 * @type number
 * @default 20
 *
 * @command HidePortrait
 * @text Hide Portrait (Slot)
 * @arg slot
 * @type string
 * @default center
 * @arg fadeDuration
 * @text Fade-Out Frames (0=instant)
 * @type number
 * @default 12
 *
 * @command HideAllPortraits
 * @text Hide All Portraits
 * @arg fadeDuration
 * @type number
 * @default 12
 *
 * @command SetSpeaker
 * @text Set Active Speaker Slot
 * @desc Highlights the active speaker slot (and dims others); empty string clears dimming.
 * @arg slot
 * @type string
 * @default center
 *
 * @command SetPose
 * @text Set Portrait Pose
 * @arg slot
 * @type string
 * @default center
 * @arg pose
 * @text Pose (default/turn_l/turn_r/gaze_r/gaze_dn/blink/talk/poke)
 * @type string
 * @default default
 *
 * @command SetTalking
 * @text Set Manual Talking Lip-Sync
 * @arg slot
 * @type string
 * @default center
 * @arg talking
 * @type boolean
 * @default false
 *
 * @command TriggerPoke
 * @text Trigger Cheek Poke & Blush
 * @arg slot
 * @type string
 * @default center
 *
 * @command StressSpawn
 * @text [QA] Spawn N Portraits for Benchmark
 * @arg count
 * @type number
 * @default 6
 * @arg charId
 * @type string
 * @default catgirl
 */
(function () {
  "use strict";

  const PLUGIN_NAME = "Portrait25D_MZ";
  const params = (typeof PluginManager !== "undefined" && PluginManager.parameters)
    ? PluginManager.parameters(PLUGIN_NAME)
    : {};
  const AUTO_LIP_SYNC = params.autoLipSync !== "false";
  const NON_SPEAKER_DIM = Math.max(0.25, Math.min(1.0, Number(params.nonSpeakerDim || 0.62)));

  const VERT_SRC = `
    precision mediump float;
    attribute vec2 aVertexPosition;
    attribute vec2 aTextureCoord;
    uniform mat3 translationMatrix;
    uniform mat3 projectionMatrix;
    varying vec2 vTextureCoord;
    void main() {
      vTextureCoord = aTextureCoord;
      gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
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
        vec2 lc = (vTextureCoord - vec2(0.28, 0.64)) / vec2(0.18, 0.10);
        vec2 rc = (vTextureCoord - vec2(0.72, 0.64)) / vec2(0.18, 0.10);
        float cheekMask = clamp(exp(-dot(lc, lc)) + exp(-dot(rc, rc)), 0.0, 1.0);
        float fullWarm = 0.12 * uBlush;
        float blushAmt = clamp(cheekMask * 0.72 * uBlush + fullWarm, 0.0, 0.85);
        vec3 blushColor = vec3(1.0, 0.42, 0.48);
        c.rgb = mix(c.rgb, c.rgb * vec3(1.02, 0.68, 0.72) + blushColor * 0.24, blushAmt);
      }
      c.rgb *= uBrightness;
      float a = c.a * uAlpha;
      gl_FragColor = vec4(c.rgb * a, a);
    }
  `;

  function loadJsonXhr(url) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("GET", url);
      xhr.overrideMimeType("application/json");
      xhr.onload = () => {
        if (xhr.status < 400) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch (err) {
            reject(err);
          }
        } else {
          reject(new Error("[Portrait25D_MZ] XHR " + xhr.status + " loading " + url));
        }
      };
      xhr.onerror = () => reject(new Error("[Portrait25D_MZ] XHR network error loading " + url));
      xhr.send();
    });
  }

  const Portrait25DAssetCache = {
    _rigCache: Object.create(null),
    stats: {
      activeGeometries: 0,
      sceneCreates: 0,
      sceneDestroys: 0,
    },

    loadRigJson(charId) {
      if (!this._rigCache[charId]) {
        const primaryUrl = "data/portraits25d/" + encodeURIComponent(charId) + ".json";
        this._rigCache[charId] = loadJsonXhr(primaryUrl).catch(() => {
          const fallbackUrl = "img/portraits25d/" + encodeURIComponent(charId) + "/rig.model.json";
          return loadJsonXhr(fallbackUrl);
        });
      }
      return this._rigCache[charId];
    },

    async loadCharacterAssets(charId) {
      const rigData = await this.loadRigJson(charId);
      const folder = "img/portraits25d/" + charId + "/";
      const smooth = rigData.filtering !== "nearest";
      const bitmaps = new Map();

      await Promise.all(
        rigData.layers.map((layer) => {
          return new Promise((resolve, reject) => {
            const baseName = layer.file.replace(/\.png$/i, "");
            const bmp = ImageManager.loadBitmap(folder, baseName);
            bmp.smooth = smooth;
            if (bmp.isReady()) {
              bitmaps.set(layer.id, bmp);
              resolve();
            } else if (bmp.isError()) {
              reject(new Error("[Portrait25D_MZ] Failed to load bitmap: " + folder + baseName));
            } else {
              bmp.addLoadListener(() => {
                bmp.smooth = smooth;
                if (bmp.isError()) {
                  reject(new Error("[Portrait25D_MZ] Bitmap load error: " + folder + baseName));
                } else {
                  bitmaps.set(layer.id, bmp);
                  resolve();
                }
              });
            }
          });
        })
      );

      return { charId, rigData, bitmaps };
    },
  };

  class Portrait25DContainer extends PIXI.Container {
    constructor(slotId, assetBundle) {
      super();
      this.slotId = slotId;
      this._charId = assetBundle.charId;
      this._rig = new window.Portrait25DCore.Portrait25DRig(assetBundle.rigData);
      this._meshList = [];
      this._meshById = Object.create(null);
      this._destroyedFlag = false;

      // Smooth fade, brightness & move tween state
      this._fadeAlpha = 1.0;
      this._fadeTarget = 1.0;
      this._fadeSpeed = 0.0;
      this._removeOnFadeZero = false;
      this._brightness = 1.0;
      this._brightnessTarget = 1.0;
      this._tween = null;

      this.pivot.set(this._rig.width * 0.5, this._rig.height * 0.5);

      const program = PIXI.Program.from(VERT_SRC, FRAG_SRC);

      for (const layer of this._rig.layers) {
        const bmp = assetBundle.bitmaps.get(layer.id);
        const bt = bmp.baseTexture;
        bt.scaleMode = assetBundle.rigData.filtering === "nearest"
          ? PIXI.SCALE_MODES.NEAREST
          : PIXI.SCALE_MODES.LINEAR;
        bt.wrapMode = PIXI.WRAP_MODES.CLAMP;

        const tex = new PIXI.Texture(bt);
        const geom = new PIXI.Geometry()
          .addAttribute("aVertexPosition", layer.workPos, 2)
          .addAttribute("aTextureCoord", layer.uvs, 2)
          .addIndex(layer.indices);

        Portrait25DAssetCache.stats.activeGeometries++;

        const shader = new PIXI.Shader(program, {
          uSampler: tex,
          uBlush: 0.0,
          uAlpha: 1.0,
          uBrightness: 1.0,
        });

        const mesh = new PIXI.Mesh(geom, shader);
        mesh.name = layer.id;
        this.addChild(mesh);

        const rec = { layer, mesh, geom, shader, tex };
        this._meshList.push(rec);
        this._meshById[layer.id] = rec;
      }

      // Generic data-driven maskSource support
      for (const rec of this._meshList) {
        const maskId = rec.layer.maskSource;
        if (maskId && this._meshById[maskId]) {
          const srcRec = this._meshById[maskId];
          const maskMesh = new PIXI.Mesh(srcRec.geom, srcRec.shader);
          maskMesh.renderable = false;
          this.addChild(maskMesh);
          rec.mesh.mask = maskMesh;
          rec.maskMesh = maskMesh;
        }
      }

      Portrait25DAssetCache.stats.sceneCreates++;
      this.updatePortrait(1 / 60);
    }

    get rig() {
      return this._rig;
    }

    startFade(fromAlpha, toAlpha, frames, removeAtZero) {
      this._removeOnFadeZero = !!removeAtZero;
      if (frames <= 0) {
        this._fadeAlpha = toAlpha;
        this._fadeTarget = toAlpha;
        this._fadeSpeed = 0;
      } else {
        this._fadeAlpha = fromAlpha;
        this._fadeTarget = toAlpha;
        this._fadeSpeed = Math.abs(toAlpha - fromAlpha) / (frames / 60);
      }
    }

    startMoveTween(tx, ty, tScale, frames) {
      if (frames <= 0) {
        this.position.set(tx, ty);
        this.scale.set(tScale, tScale);
        this._tween = null;
        return;
      }
      this._tween = {
        sx: this.x, sy: this.y, ss: this.scale.x,
        tx, ty, ts: tScale,
        t: 0, dur: frames / 60,
      };
    }

    setBrightnessTarget(b) {
      this._brightnessTarget = b;
    }

    /** Returns true if container finished fade-out and should be removed. */
    updatePortrait(dtSeconds) {
      if (this._destroyedFlag) return true;

      // Update fade
      if (this._fadeSpeed > 0) {
        if (this._fadeAlpha < this._fadeTarget) {
          this._fadeAlpha = Math.min(this._fadeTarget, this._fadeAlpha + this._fadeSpeed * dtSeconds);
        } else if (this._fadeAlpha > this._fadeTarget) {
          this._fadeAlpha = Math.max(this._fadeTarget, this._fadeAlpha - this._fadeSpeed * dtSeconds);
        }
        if (this._fadeAlpha === this._fadeTarget) this._fadeSpeed = 0;
      }
      if (this._removeOnFadeZero && this._fadeAlpha <= 0.005) {
        return true;
      }

      // Smooth speaker brightness transition
      this._brightness += (this._brightnessTarget - this._brightness) * Math.min(1, dtSeconds * 10.0);

      // Smooth position/scale easeOutCubic tween
      if (this._tween) {
        const tw = this._tween;
        tw.t = Math.min(tw.dur, tw.t + dtSeconds);
        const u = tw.t / tw.dur;
        const e = 1 - Math.pow(1 - u, 3);
        this.position.set(tw.sx + (tw.tx - tw.sx) * e, tw.sy + (tw.ty - tw.sy) * e);
        const sc = tw.ss + (tw.ts - tw.ss) * e;
        this.scale.set(sc, sc);
        if (u >= 1) this._tween = null;
      }

      this._rig.update(dtSeconds);

      for (let i = 0; i < this._meshList.length; i++) {
        const rec = this._meshList[i];
        const L = rec.layer;
        rec.mesh.visible = L.visible;
        if (rec.maskMesh) rec.maskMesh.visible = L.visible;
        if (!L.visible) continue;

        rec.geom.getBuffer("aVertexPosition").update();
        rec.shader.uniforms.uBlush = L.blush;
        rec.shader.uniforms.uAlpha = L.opacity * this._fadeAlpha;
        rec.shader.uniforms.uBrightness = this._brightness;
      }
      return false;
    }

    destroy() {
      if (this._destroyedFlag) return;
      this._destroyedFlag = true;

      for (let i = 0; i < this._meshList.length; i++) {
        const rec = this._meshList[i];
        if (rec.mesh.mask) rec.mesh.mask = null;
        if (rec.maskMesh) {
          rec.maskMesh.destroy({ children: false, texture: false, baseTexture: false });
          rec.maskMesh = null;
        }
        rec.tex.destroy(false);
        rec.mesh.destroy({ children: false, texture: false, baseTexture: false });
        Portrait25DAssetCache.stats.activeGeometries = Math.max(0, Portrait25DAssetCache.stats.activeGeometries - 1);
      }
      this._meshList.length = 0;

      Portrait25DAssetCache.stats.sceneDestroys++;
      super.destroy({ children: false, texture: false, baseTexture: false });
    }
  }

  /**
   * Multi-Slot Portrait Manager backed by $gameSystem._portrait25dSlots + $gameSystem._portrait25dSpeaker.
   * Supports per-slot requestToken race protection and Window_Message auto lip-sync.
   */
  const Portrait25DManager = {
    _slotSeq: Object.create(null), // slotId -> monotonic token
    _loadingCount: 0,
    _layerRoot: null,              // PIXI.Container mounted between _spriteset and _windowLayer
    _containers: Object.create(null), // slotId -> Portrait25DContainer
    _autoTalkTimer: 0,
    _stencilChecked: false,

    isLoading() {
      return this._loadingCount > 0;
    },

    _ensureSystemStore() {
      if (typeof $gameSystem === "undefined" || !$gameSystem) return null;
      if (!$gameSystem._portrait25dSlots || typeof $gameSystem._portrait25dSlots !== "object") {
        $gameSystem._portrait25dSlots = {};
      }
      if ($gameSystem._portrait25dSpeaker === undefined) {
        $gameSystem._portrait25dSpeaker = "";
      }
      return $gameSystem._portrait25dSlots;
    },

    getActiveSpeaker() {
      if (typeof $gameSystem === "undefined" || !$gameSystem) return "";
      return $gameSystem._portrait25dSpeaker || "";
    },

    _ensureLayerRoot(scene) {
      if (this._layerRoot && !this._layerRoot._destroyed && this._layerRoot.parent === scene) {
        return this._layerRoot;
      }
      const root = new PIXI.Container();
      root.name = "Portrait25DLayerRoot";
      if (scene._windowLayer && scene.children.includes(scene._windowLayer)) {
        const idx = scene.getChildIndex(scene._windowLayer);
        scene.addChildAt(root, idx);
      } else {
        scene.addChild(root);
      }
      this._layerRoot = root;
      return root;
    },

    _detachSlot(slotId) {
      const c = this._containers[slotId];
      if (c && !c._destroyedFlag) {
        if (c.parent) c.parent.removeChild(c);
        c.destroy();
      }
      delete this._containers[slotId];
    },

    _detachAll() {
      for (const slotId of Object.keys(this._containers)) {
        this._detachSlot(slotId);
      }
      this._layerRoot = null;
    },

    logRendererDiagnostics() {
      if (this._stencilChecked || typeof Graphics === "undefined" || !Graphics.app || !Graphics.app.renderer) return;
      this._stencilChecked = true;
      const r = Graphics.app.renderer;
      const attrs = r.gl ? r.gl.getContextAttributes() : null;
      console.log(
        "[Portrait25D_MZ v1.0] PIXI", PIXI.VERSION,
        "| WebGL" + (r.context ? r.context.webGLVersion : "?"),
        "| stencil=" + !!(attrs && attrs.stencil),
        "| encryptedImages=" + (typeof Utils !== "undefined" && Utils.hasEncryptedImages ? Utils.hasEncryptedImages() : false)
      );
    },

    show(scene, config, isRestore) {
      const slot = String(config.slot || "center");
      const cfg = {
        slot,
        charId: String(config.charId || "catgirl"),
        x: Number(config.x != null ? config.x : 408),
        y: Number(config.y != null ? config.y : 312),
        scale: Number(config.scale != null ? config.scale : 0.48),
        pose: String(config.pose || "default"),
        talking: !!config.talking,
      };
      const fadeFrames = isRestore ? 0 : Math.max(0, Number(config.fadeDuration != null ? config.fadeDuration : 15));

      const store = this._ensureSystemStore();
      if (store) store[slot] = cfg;

      const token = (this._slotSeq[slot] = (this._slotSeq[slot] || 0) + 1);
      this._loadingCount++;

      Portrait25DAssetCache.loadCharacterAssets(cfg.charId)
        .then((bundle) => {
          this._loadingCount = Math.max(0, this._loadingCount - 1);
          if (token !== this._slotSeq[slot]) return;
          if (!scene || scene._destroyed || (typeof SceneManager !== "undefined" && SceneManager._scene !== scene)) return;
          const liveStore = this._ensureSystemStore();
          if (liveStore && !liveStore[slot]) return;

          const root = this._ensureLayerRoot(scene);
          this._detachSlot(slot);

          const container = new Portrait25DContainer(slot, bundle);
          container.position.set(cfg.x, cfg.y);
          container.scale.set(cfg.scale, cfg.scale);
          container.rig.setPose(cfg.pose);
          container.rig.setTalking(cfg.talking);
          if (fadeFrames > 0) {
            container.startFade(0.0, 1.0, fadeFrames, false);
          }

          root.addChild(container);
          this._containers[slot] = container;
          this._applySpeakerDimming();
        })
        .catch((err) => {
          this._loadingCount = Math.max(0, this._loadingCount - 1);
          console.error("[Portrait25D_MZ] Failed to show slot " + slot + ":", err);
        });
    },

    move(slotId, x, y, scale, duration) {
      const slot = String(slotId || "center");
      const store = this._ensureSystemStore();
      if (store && store[slot]) {
        store[slot].x = x;
        store[slot].y = y;
        store[slot].scale = scale;
      }
      const c = this._containers[slot];
      if (c && !c._destroyedFlag) {
        c.startMoveTween(x, y, scale, duration);
      }
    },

    hide(slotId, fadeDuration) {
      const slot = String(slotId || "center");
      this._slotSeq[slot] = (this._slotSeq[slot] || 0) + 1;
      const store = this._ensureSystemStore();
      if (store) delete store[slot];

      const c = this._containers[slot];
      if (!c || c._destroyedFlag) return;
      const frames = Math.max(0, Number(fadeDuration || 0));
      if (frames <= 0) {
        this._detachSlot(slot);
      } else {
        c.startFade(c._fadeAlpha, 0.0, frames, true);
      }
    },

    hideAll(fadeDuration) {
      const store = this._ensureSystemStore();
      const allSlots = new Set([
        ...Object.keys(this._containers),
        ...(store ? Object.keys(store) : []),
      ]);
      for (const s of allSlots) {
        this.hide(s, fadeDuration);
      }
      if (typeof $gameSystem !== "undefined" && $gameSystem) {
        $gameSystem._portrait25dSpeaker = "";
      }
    },

    setSpeaker(slotId) {
      const s = String(slotId || "");
      if (typeof $gameSystem !== "undefined" && $gameSystem) {
        $gameSystem._portrait25dSpeaker = s;
      }
      this._applySpeakerDimming();
    },

    _applySpeakerDimming() {
      const speaker = this.getActiveSpeaker();
      const slots = Object.keys(this._containers);
      for (const s of slots) {
        const c = this._containers[s];
        if (!c || c._destroyedFlag) continue;
        if (!speaker || s === speaker) {
          c.setBrightnessTarget(1.0);
          // Bring active speaker to top of portrait layer
          if (speaker && s === speaker && c.parent) {
            c.parent.setChildIndex(c, c.parent.children.length - 1);
          }
        } else {
          c.setBrightnessTarget(NON_SPEAKER_DIM);
        }
      }
    },

    setPose(slotId, pose) {
      const slot = String(slotId || "center");
      const p = String(pose || "default");
      const store = this._ensureSystemStore();
      if (store && store[slot]) store[slot].pose = p;
      const c = this._containers[slot];
      if (c && !c._destroyedFlag) c.rig.setPose(p);
    },

    setTalking(slotId, flag) {
      const slot = String(slotId || "center");
      const t = !!flag;
      const store = this._ensureSystemStore();
      if (store && store[slot]) store[slot].talking = t;
      const c = this._containers[slot];
      if (c && !c._destroyedFlag) c.rig.setTalking(t);
    },

    triggerPoke(slotId) {
      const slot = String(slotId || "center");
      const c = this._containers[slot];
      if (c && !c._destroyedFlag) c.rig.triggerPoke();
    },

    /** Triggered by Window_Message when visible characters are printed. */
    pulseAutoLipSync() {
      if (!AUTO_LIP_SYNC) return;
      this._autoTalkTimer = 0.16; // 160ms hold between typed chars
    },

    restoreForScene(scene) {
      this._detachAll();
      this._loadingCount = 0;
      const store = this._ensureSystemStore();
      if (!store) return;
      for (const slot of Object.keys(store)) {
        this.show(scene, store[slot], true);
      }
    },

    stressSpawn(scene, count, charId) {
      this.hideAll(0);
      const n = Math.max(1, Math.min(16, Number(count || 6)));
      const W = (typeof Graphics !== "undefined" && Graphics.width) ? Graphics.width : 816;
      const H = (typeof Graphics !== "undefined" && Graphics.height) ? Graphics.height : 624;
      const cols = Math.min(n, 5);
      const rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = ((col + 0.5) / cols) * W;
        const y = rows === 1 ? H * 0.52 : (row === 0 ? H * 0.36 : H * 0.72);
        const scale = n <= 3 ? 0.44 : (n <= 6 ? 0.34 : 0.26);
        this.show(scene, {
          slot: "bench_" + (i + 1),
          charId: charId || "catgirl",
          x: Math.round(x),
          y: Math.round(y),
          scale,
          fadeDuration: 0,
          pose: "default",
          talking: i % 2 === 0,
        }, false);
      }
    },

    update(dtSeconds) {
      const speaker = this.getActiveSpeaker();
      const slots = Object.keys(this._containers);
      const fallbackSlot = slots.length === 1 ? slots[0] : "";
      const talkTargetSlot = speaker || fallbackSlot;

      if (this._autoTalkTimer > 0) {
        this._autoTalkTimer = Math.max(0, this._autoTalkTimer - dtSeconds);
      }
      const autoTalkingNow = AUTO_LIP_SYNC && this._autoTalkTimer > 0;
      const store = this._ensureSystemStore();

      const hasPointer = typeof TouchInput !== "undefined" && typeof Graphics !== "undefined" && Graphics.width > 0;
      const nx = hasPointer ? (TouchInput.x / Graphics.width) * 2 - 1 : 0;
      const ny = hasPointer ? (TouchInput.y / Graphics.height) * 2 - 1 : 0;

      for (const s of slots) {
        const c = this._containers[s];
        if (!c || c._destroyedFlag) continue;

        const shouldTrackPointer = hasPointer && (
          (speaker && s === speaker) ||
          (!speaker && slots.length === 1)
        );
        if (shouldTrackPointer) {
          c.rig.setLookTarget(nx, ny);
        } else {
          c.rig.setLookTarget(0, 0);
        }

        // Combine manual talking flag with Window_Message auto lip-sync
        const manualTalking = !!(store && store[s] && store[s].talking);
        const shouldTalk = manualTalking || (autoTalkingNow && s === talkTargetSlot);
        c.rig.setTalking(shouldTalk);

        const doneFadeOut = c.updatePortrait(dtSeconds);
        if (doneFadeOut) {
          this._detachSlot(s);
        }
      }
    },
  };

  // ---- Save/Load Persistence ($gameSystem) ----
  const _Game_System_initialize = Game_System.prototype.initialize;
  Game_System.prototype.initialize = function () {
    _Game_System_initialize.call(this);
    this._portrait25dSlots = {};
    this._portrait25dSpeaker = "";
  };

  // ---- Event Wait Mode ("portrait25d") ----
  const _Game_Interpreter_updateWaitMode = Game_Interpreter.prototype.updateWaitMode;
  Game_Interpreter.prototype.updateWaitMode = function () {
    if (this._waitMode === "portrait25d") {
      if (Portrait25DManager.isLoading()) return true;
      this._waitMode = "";
      return false;
    }
    return _Game_Interpreter_updateWaitMode.call(this);
  };

  // ---- M2: Automatic Window_Message Lip-Sync Hook ----
  if (typeof Window_Message !== "undefined" && Window_Message.prototype) {
    const _Window_Message_processCharacter = Window_Message.prototype.processCharacter;
    Window_Message.prototype.processCharacter = function (textState) {
      const ch = textState && textState.text ? textState.text[textState.index] : "";
      _Window_Message_processCharacter.call(this, textState);
      if (ch && ch !== "\n" && ch !== "\f" && ch !== "\x1b" && ch !== " " && ch !== "　") {
        Portrait25DManager.pulseAutoLipSync();
      }
    };
  }

  // ---- Scene_Map & Scene_Battle Native Hooks ----
  function hookScene(SceneClass) {
    if (!SceneClass || !SceneClass.prototype) return;
    const _createDisplayObjects = SceneClass.prototype.createDisplayObjects;
    SceneClass.prototype.createDisplayObjects = function () {
      _createDisplayObjects.call(this);
      Portrait25DManager.logRendererDiagnostics();
      Portrait25DManager.restoreForScene(this);
    };

    const _update = SceneClass.prototype.update;
    SceneClass.prototype.update = function () {
      _update.call(this);
      Portrait25DManager.update(1 / 60);
    };
  }

  hookScene(typeof Scene_Map !== "undefined" ? Scene_Map : null);
  hookScene(typeof Scene_Battle !== "undefined" ? Scene_Battle : null);

  // ---- Plugin Commands ----
  PluginManager.registerCommand(PLUGIN_NAME, "ShowPortrait", function (args) {
    const scene = SceneManager._scene;
    if (!scene) return;
    Portrait25DManager.show(scene, {
      slot: args.slot || "center",
      charId: args.charId || "catgirl",
      x: Number(args.x != null ? args.x : 408),
      y: Number(args.y != null ? args.y : 312),
      scale: Number(args.scale != null ? args.scale : 0.48),
      fadeDuration: Number(args.fadeDuration != null ? args.fadeDuration : 15),
      pose: "default",
      talking: false,
    }, false);
    const shouldWait = args.waitForLoad !== "false" && args.waitForLoad !== false;
    if (shouldWait && Portrait25DManager.isLoading()) {
      this.setWaitMode("portrait25d");
    }
  });

  PluginManager.registerCommand(PLUGIN_NAME, "MovePortrait", function (args) {
    Portrait25DManager.move(
      args.slot || "center",
      Number(args.x != null ? args.x : 408),
      Number(args.y != null ? args.y : 312),
      Number(args.scale != null ? args.scale : 0.48),
      Number(args.duration != null ? args.duration : 20)
    );
  });

  PluginManager.registerCommand(PLUGIN_NAME, "HidePortrait", function (args) {
    Portrait25DManager.hide(args.slot || "center", Number(args.fadeDuration != null ? args.fadeDuration : 12));
  });

  PluginManager.registerCommand(PLUGIN_NAME, "HideAllPortraits", function (args) {
    Portrait25DManager.hideAll(Number(args.fadeDuration != null ? args.fadeDuration : 12));
  });

  PluginManager.registerCommand(PLUGIN_NAME, "SetSpeaker", function (args) {
    Portrait25DManager.setSpeaker(args.slot || "");
  });

  PluginManager.registerCommand(PLUGIN_NAME, "SetPose", function (args) {
    Portrait25DManager.setPose(args.slot || "center", args.pose || "default");
  });

  PluginManager.registerCommand(PLUGIN_NAME, "SetTalking", function (args) {
    Portrait25DManager.setTalking(args.slot || "center", args.talking === "true" || args.talking === true);
  });

  PluginManager.registerCommand(PLUGIN_NAME, "TriggerPoke", function (args) {
    Portrait25DManager.triggerPoke(args.slot || "center");
  });

  PluginManager.registerCommand(PLUGIN_NAME, "StressSpawn", function (args) {
    const scene = SceneManager._scene;
    if (!scene) return;
    Portrait25DManager.stressSpawn(scene, Number(args.count || 6), args.charId || "catgirl");
    if (Portrait25DManager.isLoading()) {
      this.setWaitMode("portrait25d");
    }
  });

  window.Portrait25D_MZ = { Portrait25DAssetCache, Portrait25DContainer, Portrait25DManager };
})();
