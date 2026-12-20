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
        manualLock: false,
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
      if (!this.state.auto || this.state.manualLock) return;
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
      s.manualLock = p !== "default";
      s.auto = !s.manualLock;
      s.hx = 0; s.hy = 0; s.hz = 0;
      s.gx = 0; s.gy = 0;
      s.blink = 0; s.mouth = 0.22; s.poke = 0; s.blush = 0;
      if (p === "turn_l") { s.hx = -10; s.hz = -4; s.gx = -0.8; }
      else if (p === "turn_r") { s.hx = 10; s.hz = 4; s.gx = 0.8; }
      else if (p === "gaze_r") { s.gx = 1.0; s.hx = 3; }
      else if (p === "gaze_dn") { s.gy = 1.0; s.hy = -3; }
      else if (p === "blink") { s.blink = 1.0; }
      else if (p === "talk") { s.mouth = 1.0; s.hx = 2; }
      else if (p === "poke") { s.poke = 14.0; s.blush = 1.0; s.hx = -6; s.hy = -2; s.hz = -4; s.gx = -0.85; s.gy = 0.35; s.mouth = 0.72; }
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

      if (s.auto && !s.manualLock) {
        const kHead = Math.min(1, dt * 5.5);
        const kGaze = Math.min(1, dt * 9.0);
        s.hx += (s.targetHx - s.hx) * kHead;
        s.hy += (s.targetHy - s.hy) * kHead;
        s.gx += (s.targetGx - s.gx) * kGaze;
        s.gy += (s.targetGy - s.gy) * kGaze;
        s.hz = s.hx * 0.30 + Math.sin(s.time * 1.1) * 1.2;

        const bc = s.time % 4.3;
        s.blink = (bc > 3.95 && bc < 4.18) ? Math.sin(((bc - 3.95) / 0.23) * Math.PI) : 0.0;

        if (s.talking) {
          s.mouth = 0.35 + Math.abs(Math.sin(s.time * 13.5)) * 0.65;
        } else {
          s.mouth = 0.22 + Math.max(0, Math.sin(s.time * 2.0) * 0.12);
        }
      }

      if (!s.manualLock) {
        s.poke *= Math.pow(0.03, dt);
        s.blush *= Math.pow(0.25, dt);
      }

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
      const neckLineY = this.pivots.neckLineY !== undefined ? H * this.pivots.neckLineY : headY + H * 0.04;
      const browCutY = this.pivots.browCutY !== undefined ? H * this.pivots.browCutY : eyeCenterY - H * 0.043;
      const eyeHalfH = this.pivots.eyeHalfH !== undefined ? H * this.pivots.eyeHalfH : H * 0.042;
      const blinkDrop = this.pivots.blinkDrop !== undefined ? this.pivots.blinkDrop : 26.0;
      const irisOffsetY = this.pivots.irisOffsetY !== undefined ? this.pivots.irisOffsetY : (H > W * 1.3 ? -6.0 : 0.0);

      const tmpA = this._tmpA;
      const tmpB = this._tmpB;
      const applyBody = (px, py, w, out) => {
        rot2D(px, py, waistX, waistY, bodyRad * w, out);
        out[0] += bodyDx * w;
        out[1] += bodyDy * w;
      };

      const eyesVisible = s.blink < 0.96;
      const useShyEyes = !!(this.layerById["eyes_shy"] && (s.pose === "poke" || (s.poke > 1.5 && s.blush > 0.4)));

      for (let li = 0; li < this.layers.length; li++) {
        const L = this.layers[li];
        const k = L.kind;
        const base = L.basePos;
        const work = L.workPos;
        const len = base.length;

        if (k === "eyes_shy") {
          L.visible = useShyEyes;
        } else if (k === "sclera" || k === "irises") {
          L.visible = !useShyEyes && eyesVisible;
        } else if (k === "lashes") {
          L.visible = !useShyEyes;
        } else {
          L.visible = true;
        }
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
          } else if (k === "cat_tail") {
            const tailPx = L.bbox.x + L.bbox.w * 0.12;
            const tailPy = L.bbox.y + L.bbox.h * 0.88;
            const span = Math.max(1.0, Math.hypot(L.bbox.w, L.bbox.h));
            const d = clamp(Math.hypot(x - tailPx, y - tailPy) / span, 0, 1);
            const env = Math.pow(d, 1.35);
            const wagRad = (Math.sin(s.time * 2.6 - d * 1.4) * 0.18 + Math.sin(s.time * 5.2 - d * 2.2) * 0.045) * env;
            rot2D(x, y, tailPx, tailPy, wagRad, tmpA);
            x = tmpA[0] + bodyDx * 0.35;
            y = tmpA[1] + bodyDy * 0.35;
          } else if (k === "cat_ear_left" || k === "cat_ear_right") {
            const isLeft = k === "cat_ear_left";
            const earPx = L.bbox.x + L.bbox.w * (isLeft ? 0.72 : 0.28);
            const earPy = L.bbox.y + L.bbox.h * 0.82;
            const tc = isLeft ? (s.time % 3.9) : ((s.time + 1.7) % 5.1);
            const twitch = isLeft
              ? ((tc > 2.8 && tc < 3.18) ? Math.sin(((tc - 2.8) / 0.38) * Math.PI * 2.0) * 0.16 : 0.0)
              : ((tc > 3.6 && tc < 4.02) ? Math.sin(((tc - 3.6) / 0.42) * Math.PI * 2.0) * -0.17 : 0.0);
            const idleRad = (isLeft ? 1 : -1) * Math.sin(s.time * 1.9 + (isLeft ? 0 : 0.5)) * 0.035;
            const pokeStrength = clamp(s.poke / 14.0, 0, 1);
            const pokeRad = pokeStrength * (isLeft ? -0.44 : 0.44);
            const earRad = idleRad + twitch + pokeRad - s.hx * 0.005;
            rot2D(x, y, earPx, earPy, earRad, tmpA);
            tmpA[1] += pokeStrength * 14.0 * sy;
            rot2D(tmpA[0], tmpA[1], headX, headY, headRad, tmpB);
            x = tmpB[0] + headDx;
            y = tmpB[1] + headDy;
          } else if (k === "back_hair") {
            const rootY = L.bbox.y + L.bbox.h * 0.14;
            const spanY = Math.max(1.0, L.bbox.h * 0.86);
            const hw = clamp((y - rootY) / spanY, 0, 1);
            const env = Math.pow(hw, 1.55);
            const sway = (Math.sin(s.time * 2.0 - hw * 2.4) * 10.0 + s.hairLagX * 12.0) * sx * env;
            rot2D(x + sway, y, headX, headY, headRad, tmpA);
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
            if (y < neckLineY) {
              const gw = clamp((neckLineY - y) / (H * 0.11), 0, 1);
              applyBody(x, y, 1.0, tmpA);
              rot2D(x, y, headX, headY, headRad, tmpB);
              x = tmpA[0] * (1 - gw) + (tmpB[0] + headDx) * gw;
              y = tmpA[1] * (1 - gw) + (tmpB[1] + headDy) * gw;
            } else {
              const isTall = H > W * 1.3;
              if (isTall) {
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
              }
              const sw = clamp((H * 0.98 - y) / (H * 0.55), 0, 1);
              applyBody(x, y, sw, tmpA);
              x = tmpA[0];
              y = tmpA[1];
              if (isTall && y > H * 0.48 && y < H * 0.72) {
                const rw = Math.sin(((y - H * 0.48) / (H * 0.24)) * Math.PI);
                x += Math.sin(s.time * 2.2 + x * 0.015) * 3.0 * sx * rw;
              }
            }
          } else if (k === "face") {
            const nx = s.hx / 10.0;
            const ny = s.hy / 8.0;
            const fx = (x - headX) / (W * 0.22);
            const fy = (y - eyeCenterY) / (H * 0.14);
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
            x += s.gx * 13.0 * sx;
            y += (s.gy * 8.0 + irisOffsetY) * sy;
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "lashes") {
            if (y > browCutY && y < eyeCenterY + eyeHalfH) {
              y += (2.0 + s.blink * blinkDrop) * sy;
            } else if (y <= browCutY) {
              y += (s.blink * 4.5 - s.hy * 0.5) * sy;
            }
            rot2D(x, y, headX, headY, headRad, tmpA);
            x = tmpA[0] + headDx;
            y = tmpA[1] + headDy;
          } else if (k === "eyes_shy") {
            const sq = 1.0 + Math.sin(s.time * 9.0) * 0.035;
            y = eyeCenterY + (y - eyeCenterY) * sq;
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
            const rootY = L.bbox.y + L.bbox.h * 0.08;
            const spanY = Math.max(1.0, L.bbox.h * 0.92);
            const d = clamp((y - rootY) / spanY, 0, 1);
            const env = Math.pow(d, 1.45);
            const swayX = (Math.sin(s.time * 2.1 - d * 2.1) * 9.5 + Math.sin(s.time * 3.7 - d * 3.4) * 2.0 + s.hairLagX * 14.0) * sx * env;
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
