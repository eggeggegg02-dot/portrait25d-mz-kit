/*:
 * @target MZ
 * @plugindesc [v1.0] Pure-JS 2.5D Mesh Portrait Animation Core (Zero Rendering-Engine Dependency)
 * @author Portrait25D Pipeline (Clean-Room Commercial-Safe)
 *
 * @help
 * Shared pure-JavaScript vertex deformation and physics core for 2.5D layered mesh portraits.
 * Place this plugin ABOVE Portrait25D_MZ.js in Plugin Manager.
 * Contains zero PixiJS, Three.js, WebGL, or DOM dependencies.
 */
(function (globalScope) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(e0, e1, v) {
    const t = clamp((v - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function rot2D(px, py, cx, cy, rad, out) {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const dx = px - cx;
    const dy = py - cy;
    out[0] = cx + dx * c - dy * s;
    out[1] = cy + dx * s + dy * c;
  }

  function buildLayerGrid(layerDef) {
    const gxN = Math.max(1, layerDef.gridX | 0);
    const gyN = Math.max(1, layerDef.gridY | 0);
    const { x: bx, y: by, w: bw, h: bh } = layerDef.bbox;

    const vertCount = (gxN + 1) * (gyN + 1);
    const basePos = new Float32Array(vertCount * 2);
    const workPos = new Float32Array(vertCount * 2);
    const uvs = new Float32Array(vertCount * 2);

    let p = 0;
    for (let gy = 0; gy <= gyN; gy++) {
      const ty = gy / gyN;
      const py = by + ty * bh;
      for (let gx = 0; gx <= gxN; gx++) {
        const tx = gx / gxN;
        const px = bx + tx * bw;
        basePos[p] = px;
        basePos[p + 1] = py;
        workPos[p] = px;
        workPos[p + 1] = py;
        uvs[p] = tx;
        uvs[p + 1] = ty;
        p += 2;
      }
    }

    const triCount = gxN * gyN * 2;
    const indices = new Uint16Array(triCount * 3);
    let idx = 0;
    for (let gy = 0; gy < gyN; gy++) {
      for (let gx = 0; gx < gxN; gx++) {
        const i0 = gy * (gxN + 1) + gx;
        const i1 = i0 + 1;
        const i2 = i0 + (gxN + 1);
        const i3 = i2 + 1;
        indices[idx++] = i0;
        indices[idx++] = i1;
        indices[idx++] = i2;
        indices[idx++] = i1;
        indices[idx++] = i3;
        indices[idx++] = i2;
      }
    }

    return {
      id: layerDef.id,
      file: layerDef.file,
      kind: layerDef.kind,
      maskSource: layerDef.maskSource || null,
      bbox: layerDef.bbox,
      vertCount,
      basePos,
      workPos,
      uvs,
      indices,
      visible: true,
      blush: 0,
      opacity: 1,
    };
  }

  class Portrait25DRig {
    constructor(rigData) {
      this.rigData = rigData;
      this.width = rigData.canvas.width;
      this.height = rigData.canvas.height;
      this.pivots = rigData.pivots || {
        waist: [0.50, 0.78],
        head: [0.52, 0.41],
        eyeCenterY: 0.258,
        mouthCenterY: 0.358,
        cheekPoke: [0.61, 0.31],
      };

      this.layers = rigData.layers.map(buildLayerGrid);
      this._mouthHasShapes = rigData.layers.some((l) => l.kind === "mouth" && l.variants && (l.variants.o || l.variants.a));
      this.layerById = Object.create(null);
      this.totalVerts = 0;
      for (let i = 0; i < this.layers.length; i++) {
        this.layerById[this.layers[i].id] = this.layers[i];
        this.totalVerts += this.layers[i].vertCount;
      }

      this._tmpA = new Float32Array(2);
      this._tmpB = new Float32Array(2);

      this.state = {
        auto: true,
        manualLock: false,   // 只鎖頭部角度與視線（姿勢），眨眼和嘴巴照常動
        expr: "default",
        mouthShape: "",      // 目前嘴型圖：""=預設, "a","o","e","closed"
        shapeTimer: 0,
        talking: false,
        pose: "default",
        hx: 0, hy: 0, hz: 0,
        targetHx: 0, targetHy: 0,
        gx: 0, gy: 0,
        targetGx: 0, targetGy: 0,
        blink: 0,
        mouth: 0.22,
        poke: 0,
        blush: 0,
        hatLagX: 0, hatLagVx: 0,
        hairLagX: 0, hairLagVx: 0,
        time: 0,
      };
    }

    setLookTarget(nx, ny) {
      if (this.state.manualLock) return;
      this.state.targetHx = clamp(nx * 10, -10, 10);
      this.state.targetHy = clamp(-ny * 8, -8, 8);
      this.state.targetGx = clamp(nx, -1, 1);
      this.state.targetGy = clamp(ny, -1, 1);
    }

    triggerPoke() {
      this.state.poke = 14.0;
      this.state.blush = 0.90;
    }

    setTalking(flag) {
      this.state.talking = !!flag;
    }

    setPose(poseName) {
      const p = String(poseName || "default");
      const s = this.state;
      s.pose = p;
      // 修正：姿勢只鎖頭與視線，不再凍住眨眼、嘴巴
      s.manualLock = p !== "default";
      s.auto = true;
      s.hx = 0; s.hy = 0; s.hz = 0;
      s.gx = 0; s.gy = 0;
      s.targetHx = 0; s.targetHy = 0; s.targetGx = 0; s.targetGy = 0;
      s.poke = 0; s.blush = 0;
      s.forceBlink = p === "blink";
      if (p === "turn_l") { s.hx = -10; s.hz = -4; s.gx = -0.8; }
      else if (p === "turn_r") { s.hx = 10; s.hz = 4; s.gx = 0.8; }
      else if (p === "gaze_r") { s.gx = 1.0; s.hx = 3; }
      else if (p === "gaze_dn") { s.gy = 1.0; s.hy = -3; }
      else if (p === "gaze_l") { s.gx = -1.0; s.hx = -3; }
      else if (p === "gaze_up") { s.gy = -1.0; s.hy = 4; }
      else if (p === "nod") { s.hy = -6; }
      else if (p === "talk") { s.hx = 2; }
      else if (p === "poke") { s.poke = 14.0; s.blush = 0.9; s.hx = -3; }
    }

    /** 表情：依 rig.expressions[name] 換各圖層的差分圖（眉、眼、嘴…），可帶 blush。 */
    setExpression(name) {
      const s = this.state;
      s.expr = String(name || "default");
      const ex = (this.rigData.expressions || {})[s.expr];
      s.exprBlush = ex && ex.blush ? Number(ex.blush) : 0;
    }

    /** 這一格每個圖層要用哪張差分圖；沒有差分就回傳 ""。 */
    variantFor(layer) {
      const vs = layer.variants;
      if (!vs) return "";
      const s = this.state;
      if (layer.kind === "mouth" && s.mouthShape && vs[s.mouthShape]) return s.mouthShape;
      const ex = (this.rigData.expressions || {})[s.expr];
      const v = ex && ex[layer.id];
      return v && vs[v] ? v : "";
    }

    update(dtSeconds) {
      const dt = Math.min(0.05, Math.max(0.0001, dtSeconds));
      const s = this.state;
      s.time += dt;

      const W = this.width;
      const H = this.height;
      const sx = W / 896.0;
      const sy = H / 1344.0;

      const breath = Math.sin(s.time * 2.0);
      const breathY = breath * 4.0 * sy;

      if (!s.manualLock) {
        const kHead = Math.min(1, dt * 5.5);
        const kGaze = Math.min(1, dt * 9.0);
        s.hx += (s.targetHx - s.hx) * kHead;
        s.hy += (s.targetHy - s.hy) * kHead;
        s.gx += (s.targetGx - s.gx) * kGaze;
        s.gy += (s.targetGy - s.gy) * kGaze;
        s.hz = s.hx * 0.30 + Math.sin(s.time * 1.1) * 1.2;
      } else {
        s.hz = s.hx * 0.30 + Math.sin(s.time * 1.1) * 0.6;
      }

      // 眨眼：間隔帶一點亂數，姿勢鎖住時也照眨
      if (s.blinkNext == null) s.blinkNext = s.time + 2 + Math.random() * 3;
      if (s.forceBlink) s.blink = 1.0;
      else if (s.time >= s.blinkNext) {
        const u = (s.time - s.blinkNext) / 0.2;
        if (u >= 1) { s.blink = 0; s.blinkNext = s.time + 2.2 + Math.random() * 3.6 + (Math.random() < 0.2 ? -1.8 : 0); }
        else s.blink = Math.sin(u * Math.PI);
      } else s.blink = 0;

      // 嘴巴：說話時換嘴型圖（a/o/e），沒有差分就用縮放
      const hasShapes = !!this._mouthHasShapes;
      if (s.talking) {
        s.shapeTimer -= dt;
        if (s.shapeTimer <= 0) {
          s.shapeTimer = 0.07 + Math.random() * 0.08;
          const pool = ["a", "o", "e", "a", "closed"];
          let n = pool[(Math.random() * pool.length) | 0];
          if (n === s.mouthShape) n = n === "a" ? "o" : "a";
          s.mouthShape = hasShapes ? n : "";
          s.mouthTarget = n === "closed" ? 0.25 : n === "a" ? 1.0 : 0.7;
        }
        if (hasShapes) s.mouth = 0.6 + (s.mouthTarget || 0.7) * 0.12;
        else s.mouth = 0.35 + Math.abs(Math.sin(s.time * 13.5)) * 0.65;
      } else {
        s.mouthShape = "";
        s.mouth = hasShapes ? 0.652 : 0.22 + Math.max(0, Math.sin(s.time * 2.0) * 0.12);
      }

      s.poke *= Math.pow(0.03, dt);
      const blushBase = s.exprBlush || 0;
      s.blush = blushBase + (s.blush - blushBase) * Math.pow(0.25, dt);

      const hatTarget = s.hx * 0.65;
      s.hatLagVx += (48.0 * (hatTarget - s.hatLagX) - 6.8 * s.hatLagVx) * dt;
      s.hatLagX += s.hatLagVx * dt;

      const hairTarget = -s.hx * 0.14;
      s.hairLagVx += (26.0 * (hairTarget - s.hairLagX) - 3.6 * s.hairLagVx) * dt;
      s.hairLagX += s.hairLagVx * dt;

      const waistX = W * this.pivots.waist[0];
      const waistY = H * this.pivots.waist[1];
      const bodyRad = (s.hz * 0.35 * Math.PI) / 180;
      const bodyDx = s.hx * 0.65 * sx;
      const bodyDy = breathY * 0.75 - s.hy * 0.35 * sy;

      const headX = W * this.pivots.head[0];
      const headY = H * this.pivots.head[1];
      const headRad = (s.hz * Math.PI) / 180;
      const headDx = s.hx * 1.15 * sx;
      const headDy = breathY - s.hy * 0.95 * sy;

      const eyeCenterY = H * this.pivots.eyeCenterY;
      const mouthCenterY = H * this.pivots.mouthCenterY;
      const pokeCx = W * this.pivots.cheekPoke[0];
      const pokeCy = H * this.pivots.cheekPoke[1];
      const pokeSigma2 = 2 * (64 * sx) * (64 * sx);

      const tmpA = this._tmpA;
      const tmpB = this._tmpB;
      const applyBody = (px, py, w, out) => {
        rot2D(px, py, waistX, waistY, bodyRad * w, out);
        out[0] += bodyDx * w;
        out[1] += bodyDy * w;
      };

      const eyesVisible = s.blink < 0.96;

      for (let li = 0; li < this.layers.length; li++) {
        const L = this.layers[li];
        const k = L.kind;
        const base = L.basePos;
        const work = L.workPos;
        const len = base.length;

        L.visible = (k === "sclera" || k === "irises") ? eyesVisible : true;
        L.blush = (k === "face") ? s.blush : 0.0;
        L.opacity = 1.0;

        if (!L.visible) continue;

        for (let i = 0; i < len; i += 2) {
          let x = base[i];
          let y = base[i + 1];

          if (k === "shark_tail") {
            const tw = clamp((y - H * 0.56) / (H * 0.42), 0, 1);
            x += Math.sin(s.time * 1.8 - tw * 1.5) * 14.0 * sx * tw;
            y += Math.cos(s.time * 1.5) * 3.0 * sy * tw;
          } else if (k === "back_hair") {
            const hw = clamp((y - H * 0.12) / (H * 0.58), 0, 1);
            const env = Math.pow(hw, 1.55);
            const sway = (Math.sin(s.time * 2.0 - hw * 2.4) * 12.0 + s.hairLagX * 14.0) * sx * env;
            rot2D(x + sway, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "beard") {
            // 鬍子：跟著頭轉，下巴以下輕輕擺，說話時隨嘴巴開合微動
            const d = clamp((y - H * this.pivots.mouthCenterY) / (H * 0.22), 0, 1);
            const env = Math.pow(d, 1.3);
            x += (Math.sin(s.time * 1.7 - d * 2.0) * 5.0 + s.hairLagX * 8.0) * sx * env;
            y += (s.mouth - 0.652) * 14.0 * sy * Math.min(1, d * 3);
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "twintail") {
            const d = clamp((y - H * 0.075) / (H * 0.36), 0, 1);
            const env = Math.pow(d, 1.5);
            const sWave = Math.sin(s.time * 2.3 - d * 3.2) * 22.0 + Math.sin(s.time * 4.2 - d * 5.4) * 6.0;
            const dxHair = (sWave + s.hairLagX * 22.0) * sx * env;
            const dyHair = Math.cos(s.time * 2.3 - d * 2.4) * 4.0 * sy * env;
            rot2D(x + dxHair, y + dyHair, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "body") {
            if (y < H * 0.45) {
              const gw = clamp((H * 0.45 - y) / (H * 0.11), 0, 1);
              applyBody(x, y, 1.0, tmpA);
              rot2D(x, y, headX, headY, headRad, tmpB);
              x = tmpA[0] * (1 - gw) + (tmpB[0] + headDx) * gw;
              y = tmpA[1] * (1 - gw) + (tmpB[1] + headDy) * gw;
            } else {
              const isLeftArm = x < W * 0.27 && y > H * 0.48;
              const isRightArm = x > W * 0.77 && y > H * 0.50;
              if (isLeftArm || isRightArm) {
                const wEdge = isLeftArm
                  ? smoothstep(W * 0.27, W * 0.21, x)
                  : smoothstep(W * 0.77, W * 0.83, x);
                const dArm = smoothstep(H * 0.48, H * 0.92, y);
                const phase = isLeftArm ? 0.0 : 0.7;
                x += Math.sin(s.time * 1.7 + phase) * 8.0 * sx * dArm * wEdge;
                y += Math.cos(s.time * 1.7 + phase) * 2.5 * sy * dArm * wEdge;
              }
              const sw = clamp((H * 0.98 - y) / (H * 0.55), 0, 1);
              applyBody(x, y, sw, tmpA);
              x = tmpA[0];
              y = tmpA[1];
              if (y > H * 0.48 && y < H * 0.72) {
                const rw = Math.sin(((y - H * 0.48) / (H * 0.24)) * Math.PI);
                x += Math.sin(s.time * 2.2 + x * 0.015) * 3.0 * sx * rw;
              }
            }
          } else if (k === "face") {
            const nx = s.hx / 10.0;
            const ny = s.hy / 8.0;
            const fx = (x - W * 0.52) / (W * 0.22);
            const fy = (y - H * 0.28) / (H * 0.14);
            x += nx * (1.0 - 0.14 * fy * ny) * 6.0 * sx;
            y += -ny * (1.0 - 0.12 * fx * nx) * 5.0 * sy;
            if (s.poke > 0.05) {
              const d2 = (x - pokeCx) * (x - pokeCx) + (y - pokeCy) * (y - pokeCy);
              const g = Math.exp(-d2 / pokeSigma2);
              x -= s.poke * sx * g;
              y += s.poke * 0.35 * sy * g;
            }
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "sclera") {
            const openScale = Math.max(0.02, 1.0 - s.blink * 0.98);
            y = eyeCenterY + (y - eyeCenterY) * openScale;
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "irises") {
            x += s.gx * 15.0 * sx;
            y += (s.gy * 9.0 - 6.0) * sy;
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "lashes") {
            if (y > H * 0.215 && y < H * 0.30) {
              y += (3.0 + s.blink * 26.0) * sy;
            } else if (y <= H * 0.215) {
              y += (s.blink * 5.0 - s.hy * 0.5) * sy;
            }
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "mouth") {
            const mScale = 0.25 + s.mouth * 1.15;
            y = mouthCenterY + (y - mouthCenterY) * mScale;
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "bangs") {
            const d = clamp((y - H * 0.08) / (H * 0.44), 0, 1);
            const env = Math.pow(d, 1.45);
            const swayX = (Math.sin(s.time * 2.1 - d * 2.1) * 11.5 + Math.sin(s.time * 3.7 - d * 3.4) * 2.2 + s.hairLagX * 16.0) * sx * env;
            const swayY = -Math.abs(swayX) * 0.08;
            rot2D(x + swayX, y + swayY, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "hat") {
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx + (s.hatLagX - s.hx * 0.65) * 0.15 * sx;
            y = tmpA[1] + headDy;
          }

          work[i] = x;
          work[i + 1] = y;
        }
      }
    }
  }

  const exportsObj = { Portrait25DRig, buildLayerGrid };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exportsObj;
  } else {
    globalScope.Portrait25DCore = exportsObj;
  }
})(typeof window !== "undefined" ? window : globalThis);
