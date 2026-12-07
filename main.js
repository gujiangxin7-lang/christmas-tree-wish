// ============================================================
// main.js — Three.js 交互圣诞树（虚拟粒子 ⇄ 真实松枝 / 极光多灯源 / 45°风雪 / 自由DIY / 手势鼠标联动）
// ============================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  gesture,
  audioState,
  photos,
  appState,
  LIGHTING_PRESETS,
  bus,
  nextPhotoId,
  nextGiftId,
  nextRibbonId,
} from "./store.js";

console.log("✅ main.js loaded");

export let scene, camera, renderer, controls;

let booted = false;
let clock;
let treeStage;     // 控制整棵树的自定义位置 X/Y 与整体缩放
let treeRoot;      // 控制旋转与手势缩放
let treePoints, treeUniforms;
let realTreeGroup; // 真实松树 3D 松针枝叶组
let realFoliageMat;
let ornamentsGroup;
let ornamentItems = [];
let trunkGroup;    // 树干与树根
let ringGroup, ringMats = [];
let starGroup, starLight, starGlow, starAura, starMat;
let heartGroup, heartPointsMat, heartLight, heartGlow, heartAura;
let ribbonMesh, ribbonUniforms;
let customRibbonsGroup;
let customRibbonMeshes = new Map();
let snowPoints, snowUniforms;
let auroraGroup, auroraUniforms;
let atmoGroundDisc, atmoGroundHalo;
let giftsGroup;
let giftMeshes = new Map();
let photoObjects = [];
let treeHitCone, groundHitPlane;

// 可自定义舞台灯光组
let ambientLight, hemiLight, keyLight, rimLight, orbitLightA, orbitLightB;

let hoveredObj = { type: null, id: null };

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _spherical = new THREE.Spherical();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const _c3 = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);

/* ============================================================
   零、主题配色系统（GPU Uniform 平滑渐变）
   ============================================================ */
const THEMES = {
  classic: {
    bottom: new THREE.Color(0x0f4d2c),
    mid: new THREE.Color(0x238f54),
    top: new THREE.Color(0xc4f7d4),
    accent: new THREE.Color(0xffd25a),
    accentMix: 0.92,
    rings: [new THREE.Color(0xffd479), new THREE.Color(0xffe8aa), new THREE.Color(0xf2b046), new THREE.Color(0xffd479)],
    heart: new THREE.Color(0xff7888),
    heartGlow: new THREE.Color(0xffd27d),
    ribbon: new THREE.Color(0xffd56b),
  },
  pink: {
    bottom: new THREE.Color(0xff74b6),
    mid: new THREE.Color(0xffc6e3),
    top: new THREE.Color(0xfff7fb),
    accent: new THREE.Color(0xffe296),
    accentMix: 0.36,
    rings: [new THREE.Color(0xffe08a), new THREE.Color(0xffc970), new THREE.Color(0xfff0b8), new THREE.Color(0xffd27a)],
    heart: new THREE.Color(0xffb4d8),
    heartGlow: new THREE.Color(0xffdba8),
    ribbon: new THREE.Color(0xff9cd2),
  },
  blue: {
    bottom: new THREE.Color(0x3d8fd6),
    mid: new THREE.Color(0x94daff),
    top: new THREE.Color(0xf7fbff),
    accent: new THREE.Color(0xffd6e8),
    accentMix: 0.24,
    rings: [new THREE.Color(0xbfe6ff), new THREE.Color(0xffd9e8), new THREE.Color(0x9ed4ff), new THREE.Color(0xffc9de)],
    heart: new THREE.Color(0xff9fc4),
    heartGlow: new THREE.Color(0xffc8de),
    ribbon: new THREE.Color(0xffd982),
  },
};

function getCustomThemePalette() {
  const pri = new THREE.Color(appState.customPrimary || "#4fd8b8");
  const glow = new THREE.Color(appState.customGlow || "#ffd479");
  const hsl = { h: 0, s: 0, l: 0 };
  pri.getHSL(hsl);
  const bottom = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.15), Math.max(0.16, hsl.l * 0.56));
  const mid = pri.clone();
  const top = pri.clone().lerp(new THREE.Color(0xffffff), 0.74);
  const ringSoft = glow.clone().lerp(new THREE.Color(0xffffff), 0.32);
  const heart = glow.clone().lerp(new THREE.Color(0xffa4c8), 0.35);
  return {
    bottom, mid, top,
    accent: glow.clone(),
    accentMix: 0.65,
    rings: [glow.clone(), ringSoft.clone(), glow.clone(), ringSoft.clone()],
    heart,
    heartGlow: glow.clone(),
    ribbon: glow.clone(),
  };
}

function getTargetPalette() {
  if (appState.theme === "custom") return getCustomThemePalette();
  return THEMES[appState.theme] || THEMES.classic;
}

const curPalette = {
  bottom: THEMES.classic.bottom.clone(),
  mid: THEMES.classic.mid.clone(),
  top: THEMES.classic.top.clone(),
  accent: THEMES.classic.accent.clone(),
  accentMix: THEMES.classic.accentMix,
  rings: THEMES.classic.rings.map(c => c.clone()),
  heart: THEMES.classic.heart.clone(),
  heartGlow: THEMES.classic.heartGlow.clone(),
  ribbon: THEMES.classic.ribbon.clone(),
  bg: new THREE.Color(LIGHTING_PRESETS.aurora.bgColor),
};

/* ============================================================
   一、程序化贴图（星芒光斑 / 拍立得相框 / 真实松针枝叶）
   ============================================================ */
function radialTexture(inner = "rgba(255,255,255,0.95)", mid = "rgba(180,220,255,0.35)", outer = "rgba(120,180,255,0)") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.3, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 程序化真实松针树枝贴图（含主枝干、密集双向松针与枝梢薄雪） */
function pineBranchTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 512);

  // 绘制几条分支枝条骨架
  const stems = [
    { x0: 256, y0: 492, x1: 256, y1: 42, w: 8 },
    { x0: 256, y0: 390, x1: 120, y1: 230, w: 5 },
    { x0: 256, y0: 390, x1: 392, y1: 230, w: 5 },
    { x0: 256, y0: 270, x1: 140, y1: 125, w: 4.5 },
    { x0: 256, y0: 270, x1: 372, y1: 125, w: 4.5 },
    { x0: 256, y0: 155, x1: 185, y1: 68, w: 3.5 },
    { x0: 256, y0: 155, x1: 327, y1: 68, w: 3.5 },
  ];

  // 先画深色木质小枝
  ctx.lineCap = "round";
  for (const s of stems) {
    ctx.strokeStyle = "#4b2d18";
    ctx.lineWidth = s.w;
    ctx.beginPath();
    ctx.moveTo(s.x0, s.y0);
    ctx.lineTo(s.x1, s.y1);
    ctx.stroke();
  }

  // 沿着每条枝条生长浓密松针
  const greens = ["#0c3d22", "#124d2c", "#176338", "#1f7844", "#298b52", "#155733"];
  let seed = 1337;
  const sr = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  for (const s of stems) {
    const dx = s.x1 - s.x0;
    const dy = s.y1 - s.y0;
    const len = Math.hypot(dx, dy);
    const baseAng = Math.atan2(dy, dx);
    const steps = Math.floor(len * 0.65);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const px = s.x0 + dx * u;
      const py = s.y0 + dy * u;
      for (const side of [-1, 1]) {
        const count = 2 + Math.floor(sr() * 2);
        for (let k = 0; k < count; k++) {
          const spread = (0.38 + sr() * 0.72) * side;
          const nAng = baseAng + spread;
          const nLen = (1 - u * 0.35) * (24 + sr() * 34);
          const nx = px + Math.cos(nAng) * nLen;
          const ny = py + Math.sin(nAng) * nLen;

          ctx.strokeStyle = greens[Math.floor(sr() * greens.length)];
          ctx.lineWidth = 1.8 + sr() * 1.4;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // 枝梢随机轻覆微雪/嫩绿高光
          if (sr() < 0.22 && u > 0.32) {
            ctx.strokeStyle = sr() < 0.55 ? "rgba(225, 245, 255, 0.78)" : "rgba(92, 185, 118, 0.72)";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(lerp(px, nx, 0.62), lerp(py, ny, 0.62));
            ctx.lineTo(nx, ny);
            ctx.stroke();
          }
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawCover(ctx, img, x, y, w, h) {
  const ir = img.width / img.height, br = w / h;
  let sw, sh, sx, sy;
  if (ir > br) { sh = img.height; sw = sh * br; sx = (img.width - sw) / 2; sy = 0; }
  else { sw = img.width; sh = sw / br; sx = 0; sy = (img.height - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function frameTexture(image, caption) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 640;
  const ctx = c.getContext("2d");
  const drawFrame = (drawn) => {
    ctx.clearRect(0, 0, 512, 640);
    const g = ctx.createLinearGradient(0, 0, 512, 640);
    g.addColorStop(0, "#f6ead0"); g.addColorStop(0.5, "#d9bd8c"); g.addColorStop(1, "#9a7742");
    ctx.fillStyle = g; roundRect(ctx, 6, 6, 500, 628, 16); ctx.fill();
    ctx.strokeStyle = "rgba(70,44,16,0.5)"; ctx.lineWidth = 3; roundRect(ctx, 14, 14, 484, 612, 12); ctx.stroke();
    ctx.fillStyle = "#0b1610"; roundRect(ctx, 30, 30, 452, 500, 6); ctx.fill();
    if (drawn) {
      ctx.save(); roundRect(ctx, 30, 30, 452, 500, 6); ctx.clip();
      drawCover(ctx, drawn, 30, 30, 452, 500); ctx.restore();
    } else {
      ctx.fillStyle = "rgba(255,225,170,0.12)";
      ctx.font = '64px "Apple Color Emoji","Segoe UI Emoji",serif';
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("🎄", 256, 280);
    }
    ctx.fillStyle = "rgba(20,12,4,0.35)"; roundRect(ctx, 30, 546, 452, 62, 5); ctx.fill();
    ctx.fillStyle = "#fff3d4"; ctx.font = '500 27px "Songti SC","SimSun",serif';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    let text = String(caption || "圣诞回忆");
    if (text.length > 12) text = text.slice(0, 11) + "…";
    ctx.fillText(text, 256, 578);
  };
  drawFrame(null);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (image) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { drawFrame(img); tex.needsUpdate = true; };
    img.onerror = () => {};
    img.src = image;
  }
  return tex;
}

/* ============================================================
   二、圣诞树形态：层级松枝裙摆 + 螺旋光带 + 树干树根
   ============================================================ */
const TREE_H = 9.4;
const TREE_BOTTOM = -4.1;
const GROUND_Y = -5.2;
const TREE_R = 4.6;

function baseConeRadius(t) { return TREE_R * Math.pow(Math.max(0, 1 - t), 0.88); }

function tieredTreeRadius(t, angle) {
  const tiers = 8;
  const scaled = t * tiers;
  const tierIdx = Math.floor(scaled);
  const local = scaled - tierIdx;
  const flare = 0.72 + 0.42 * Math.pow(1 - local, 0.68);
  const branchLobe = 1 + 0.14 * Math.sin(angle * 9 + tierIdx * 1.4) + 0.07 * Math.cos(angle * 5 - tierIdx);
  return baseConeRadius(t) * flare * branchLobe;
}

function coneRadiusAt(t, angle = 0) {
  if (appState.treeStyle === "spiral") return baseConeRadius(t);
  return tieredTreeRadius(t, angle);
}

function treePoint(t, angle, jitter = 0) {
  const r = coneRadiusAt(t, angle) + jitter;
  return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H, z: Math.sin(angle) * r };
}

function scatterPoint() {
  const u = Math.random(), v = Math.random();
  const theta = u * Math.PI * 2, phi = Math.acos(2 * v - 1);
  const r = rand(5.8, 13.5);
  return {
    x: Math.sin(phi) * Math.cos(theta) * r,
    y: Math.cos(phi) * r * 0.72 + rand(-1, 1),
    z: Math.sin(phi) * Math.sin(theta) * r,
  };
}

function generateTreePoint(i, style) {
  const rnd = Math.random();
  const t = Math.pow(Math.random(), 0.76);
  if (style === "spiral") {
    const baseR = baseConeRadius(t);
    let angle, r;
    if (rnd < 0.68) {
      const strands = 6, turns = 7.5;
      angle = t * turns * Math.PI * 2 + (i % strands) * (Math.PI * 2 / strands) + rand(-0.14, 0.14);
      r = baseR * (0.9 + 0.22 * Math.random());
    } else if (rnd < 0.9) {
      const layers = 13;
      const lt = clamp(Math.floor(t * layers) / (layers - 1));
      angle = Math.random() * Math.PI * 2;
      r = baseR * (0.94 + 0.1 * Math.random());
      return { x: Math.cos(angle) * r, y: TREE_BOTTOM + lt * TREE_H + rand(-0.08, 0.08), z: Math.sin(angle) * r, t: lt };
    } else {
      angle = Math.random() * Math.PI * 2;
      r = baseR * Math.sqrt(Math.random());
    }
    return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H + rand(-0.06, 0.06), z: Math.sin(angle) * r, t };
  }

  const tiers = 8;
  const angle = Math.random() * Math.PI * 2;
  let r;
  let y = TREE_BOTTOM + t * TREE_H;
  if (rnd < 0.74) {
    const tierIdx = Math.min(tiers - 1, Math.floor(t * tiers));
    const local = (t * tiers) - tierIdx;
    const outerR = tieredTreeRadius(t, angle);
    r = outerR * (0.82 + 0.24 * Math.random());
    y -= (1 - local) * 0.18 + rand(-0.06, 0.06);
  } else if (rnd < 0.9) {
    const turns = 6.0;
    const spAngle = t * turns * Math.PI * 2 + (i % 4) * (Math.PI / 2) + rand(-0.1, 0.1);
    r = tieredTreeRadius(t, spAngle) * 1.03;
    return { x: Math.cos(spAngle) * r, y: y + rand(-0.04, 0.04), z: Math.sin(spAngle) * r, t };
  } else {
    r = tieredTreeRadius(t, angle) * Math.sqrt(Math.random()) * 0.85;
  }
  return { x: Math.cos(angle) * r, y, z: Math.sin(angle) * r, t };
}

/* ============================================================
   三、发光粒子系统（虚拟荧光粒子树 vs 真实松树切换）
   ============================================================ */
const PARTICLE_COUNT = 28000;

const VERT = `
  attribute vec3 aTree;
  attribute vec3 aScatter;
  attribute float aSize;
  attribute float aPhase;
  attribute float aT;
  attribute float aAccent;
  attribute float aJitter;

  uniform float uSpread;
  uniform float uTime;
  uniform float uDpr;
  uniform float uFade;
  uniform float uTreeOpacity;
  uniform float uBeat;
  uniform float uAccentMix;
  uniform vec3 uColorBottom;
  uniform vec3 uColorMid;
  uniform vec3 uColorTop;
  uniform vec3 uColorAccent;
  uniform vec3 uAtmoTint;
  uniform float uAtmoMix;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = mix(aTree, aScatter, uSpread);
    float w = uSpread * 0.55;
    pos.x += sin(uTime * 0.7 + aPhase) * w;
    pos.y += cos(uTime * 0.55 + aPhase) * w;
    pos.z += sin(uTime * 0.65 + aPhase * 1.4) * w;

    float t = clamp(aT, 0.0, 1.0);
    vec3 baseCol = t < 0.5
      ? mix(uColorBottom, uColorMid, smoothstep(0.0, 0.5, t))
      : mix(uColorMid, uColorTop, smoothstep(0.5, 1.0, t));

    baseCol *= (0.93 + 0.14 * aJitter);

    float ornamentMask = aAccent * uAccentMix;
    vec3 col = mix(baseCol, uColorAccent, ornamentMask);
    col = mix(col, mix(col, uAtmoTint, 0.28), uAtmoMix);

    vColor = clamp(col * (1.0 + uBeat * 0.22), 0.0, 1.4);
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 2.0);
    float realOrScatterVis = mix(uTreeOpacity, 1.0, smoothstep(0.0, 0.35, uSpread));
    vAlpha = twinkle * uFade * realOrScatterVis * (1.0 + uAtmoMix * 0.12 + uBeat * 0.18);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float ornamentBoost = 1.0 + ornamentMask * 0.48;
    float tipTaper = mix(1.0, 0.62, smoothstep(0.72, 1.0, t));
    vAlpha *= mix(1.0, 0.68, smoothstep(0.78, 1.0, t));
    gl_PointSize = aSize * tipTaper * ornamentBoost * uDpr * (68.0 / max(-mv.z, 0.1)) * (1.0 - 0.22 * uSpread) * (1.0 + uBeat * 0.12);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = `
  precision highp float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = 1.0 - smoothstep(0.0, 0.17, d);
    float halo = pow(1.0 - smoothstep(0.0, 0.5, d), 1.35);
    float glow = core * 0.85 + halo * 0.6;
    vec3 lit = mix(vColor, vec3(1.0), core * 0.35);
    gl_FragColor = vec4(lit, glow * clamp(vAlpha, 0.0, 1.0));
  }
`;

function buildTreeParticles() {
  const geo = new THREE.BufferGeometry();
  const tree = new Float32Array(PARTICLE_COUNT * 3);
  const scatter = new Float32Array(PARTICLE_COUNT * 3);
  const sizes = new Float32Array(PARTICLE_COUNT);
  const phases = new Float32Array(PARTICLE_COUNT);
  const tArr = new Float32Array(PARTICLE_COUNT);
  const accentArr = new Float32Array(PARTICLE_COUNT);
  const jitterArr = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const tp = generateTreePoint(i, appState.treeStyle);
    const sc = scatterPoint();
    tree[i * 3] = tp.x; tree[i * 3 + 1] = tp.y; tree[i * 3 + 2] = tp.z;
    scatter[i * 3] = sc.x; scatter[i * 3 + 1] = sc.y; scatter[i * 3 + 2] = sc.z;
    tArr[i] = tp.t ?? clamp((tp.y - TREE_BOTTOM) / TREE_H);
    const isOrnament = Math.random() < 0.095;
    accentArr[i] = isOrnament ? 1.0 : 0.0;
    jitterArr[i] = Math.random();
    sizes[i] = isOrnament ? rand(2.3, 3.6) : (Math.random() < 0.06 ? rand(2.0, 3.0) : rand(0.8, 1.75));
    phases[i] = rand(0, Math.PI * 2);
  }

  geo.setAttribute("position", new THREE.BufferAttribute(tree, 3));
  geo.setAttribute("aTree", new THREE.BufferAttribute(tree, 3));
  geo.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aT", new THREE.BufferAttribute(tArr, 1));
  geo.setAttribute("aAccent", new THREE.BufferAttribute(accentArr, 1));
  geo.setAttribute("aJitter", new THREE.BufferAttribute(jitterArr, 1));

  treeUniforms = {
    uSpread: { value: 0 },
    uTime: { value: 0 },
    uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uFade: { value: 1 },
    uTreeOpacity: { value: appState.treeStyle === "real" ? 0.1 : 1.0 },
    uBeat: { value: 0 },
    uAtmoMix: { value: 0 },
    uAtmoTint: { value: new THREE.Color(appState.lighting.rimColor) },
    uAccentMix: { value: curPalette.accentMix },
    uColorBottom: { value: curPalette.bottom.clone() },
    uColorMid: { value: curPalette.mid.clone() },
    uColorTop: { value: curPalette.top.clone() },
    uColorAccent: { value: curPalette.accent.clone() },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: treeUniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  treePoints = new THREE.Points(geo, mat);
  treePoints.frustumCulled = false;
  treeRoot.add(treePoints);
}

/** 真实松树：多层放射状立体松针枝叶 + 内芯深绿树冠 + 真实材质球灯串 */
function buildRealTreeMeshes() {
  realTreeGroup = new THREE.Group();
  const branchTex = pineBranchTexture();

  realFoliageMat = new THREE.MeshStandardMaterial({
    map: branchTex,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.04,
    emissive: new THREE.Color(0x04170c),
    emissiveIntensity: 0.4,
  });

  // 1) 深色树冠内衬（避免从缝隙看到空心）
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x0b331d,
    emissive: 0x03140b,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const innerCone = new THREE.Mesh(new THREE.ConeGeometry(TREE_R * 0.62, TREE_H * 0.94, 18, 4), innerMat);
  innerCone.position.y = TREE_BOTTOM + TREE_H * 0.48;
  realTreeGroup.add(innerCone);

  // 2) 12 层丰茂交叉松针枝杈群（在 360° 与 45° 斜俯视下都呈饱满真实松叶形态）
  const tiers = 12;
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  // 让枝条基部位于原点 (0,0,0) 并向 +Y 延伸，便于从树干向外斜下垂伸展
  planeGeo.translate(0, 0.5, 0);

  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 0.5);
    const y = TREE_BOTTOM + 0.25 + t * (TREE_H - 0.5);
    const tierR = baseConeRadius(t) * 1.12;
    const sprays = Math.max(7, Math.round(lerp(20, 7, t)));
    const boughLen = Math.max(0.75, tierR * 0.88);
    const boughW = Math.max(0.65, boughLen * 0.92);

    for (let s = 0; s < sprays; s++) {
      const ang = (s / sprays) * Math.PI * 2 + tier * 0.47 + rand(-0.12, 0.12);
      const sprayGroup = new THREE.Group();
      const baseOff = Math.max(0.08, tierR * 0.22);
      sprayGroup.position.set(Math.cos(ang) * baseOff, y + rand(-0.1, 0.1), Math.sin(ang) * baseOff);
      sprayGroup.rotation.order = "YXZ";
      sprayGroup.rotation.y = -ang + Math.PI / 2;
      // 向外水平略微下垂伸展
      sprayGroup.rotation.x = Math.PI * (0.56 + rand(-0.06, 0.07));

      // 主水平松枝片
      const m1 = new THREE.Mesh(planeGeo, realFoliageMat);
      m1.scale.set(boughW, boughLen, 1);
      m1.rotation.z = rand(-0.1, 0.1);

      // 交叉立体松枝片（形成蓬松 3D 体积感）
      const m2 = new THREE.Mesh(planeGeo, realFoliageMat);
      m2.scale.set(boughW * 0.88, boughLen * 0.94, 1);
      m2.rotation.y = Math.PI * 0.42;
      m2.rotation.x = -0.14;

      sprayGroup.add(m1, m2);
      realTreeGroup.add(sprayGroup);
    }
  }

  // 3) 树顶小簇松尖
  for (let k = 0; k < 5; k++) {
    const tip = new THREE.Mesh(planeGeo, realFoliageMat);
    tip.position.set(0, TREE_BOTTOM + TREE_H - 0.7, 0);
    tip.scale.set(0.85, 1.15, 1);
    tip.rotation.y = (k / 5) * Math.PI;
    realTreeGroup.add(tip);
  }

  realTreeGroup.visible = appState.treeStyle === "real";
  treeRoot.add(realTreeGroup);
}

/** 3D 圣诞彩球与暖白灯珠（真实松树下点亮层次感，虚拟模式下也可选点缀） */
function buildOrnaments() {
  ornamentsGroup = new THREE.Group();
  ornamentItems = [];

  const baubleColors = [0xd92638, 0xf2c14e, 0xe8edf5, 0x25a56a, 0xe85d75];
  const baubleMats = baubleColors.map(hex => new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.16,
    roughness: 0.18,
    metalness: 0.78,
  }));
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });

  const baubleGeo = new THREE.SphereGeometry(0.14, 14, 12);
  const bulbGeo = new THREE.SphereGeometry(0.055, 8, 8);

  // 48 个金属圣诞彩球
  for (let i = 0; i < 48; i++) {
    const t = rand(0.08, 0.88);
    const angle = (i * 2.39996) + rand(-0.2, 0.2); // 黄金角均匀分布
    const tp = treePoint(t, angle, 0.05);
    const sc = scatterPoint();
    const mat = baubleMats[i % baubleMats.length];
    const mesh = new THREE.Mesh(baubleGeo, mat);
    mesh.scale.setScalar(rand(0.8, 1.35));
    mesh.position.set(tp.x, tp.y, tp.z);
    ornamentsGroup.add(mesh);
    ornamentItems.push({ mesh, tx: tp.x, ty: tp.y, tz: tp.z, sx: sc.x, sy: sc.y, sz: sc.z, phase: rand(0, 6.28), isBulb: false });
  }

  // 84 颗缠绕暖光小灯珠
  for (let i = 0; i < 84; i++) {
    const t = lerp(0.06, 0.92, i / 83);
    const angle = t * 7.2 * Math.PI * 2;
    const tp = treePoint(t, angle, 0.08);
    const sc = scatterPoint();
    const mesh = new THREE.Mesh(bulbGeo, bulbMat.clone());
    mesh.position.set(tp.x, tp.y, tp.z);
    ornamentsGroup.add(mesh);
    ornamentItems.push({ mesh, tx: tp.x, ty: tp.y, tz: tp.z, sx: sc.x, sy: sc.y, sz: sc.z, phase: rand(0, 6.28), isBulb: true });
  }

  ornamentsGroup.visible = !!appState.showOrnaments && (appState.treeStyle === "real" || appState.showOrnaments);
  treeRoot.add(ornamentsGroup);
}

export function setOrnamentsVisible(on) {
  appState.showOrnaments = !!on;
  if (ornamentsGroup) ornamentsGroup.visible = appState.showOrnaments;
}

/** 切换树形（虚拟荧光粒子 ⇄ 真实松树 ⇄ 流光螺旋） */
export function setTreeStyle(style) {
  appState.treeStyle = style;
  if (!booted) return;
  const aTree = treePoints.geometry.getAttribute("aTree");
  const aT = treePoints.geometry.getAttribute("aT");
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const tp = generateTreePoint(i, style);
    aTree.setXYZ(i, tp.x, tp.y, tp.z);
    aT.setX(i, tp.t ?? clamp((tp.y - TREE_BOTTOM) / TREE_H));
  }
  aTree.needsUpdate = true;
  aT.needsUpdate = true;

  const isReal = style === "real";
  if (realTreeGroup) realTreeGroup.visible = isReal;
  if (treeUniforms) {
    treeUniforms.uTreeOpacity.value = isReal ? 0.12 : 1.0;
    treeUniforms.uAccentMix.value = isReal ? 1.0 : curPalette.accentMix;
  }
  if (ornamentsGroup) {
    ornamentsGroup.visible = isReal ? true : !!appState.showOrnaments;
  }
  rebuildRibbon();
  syncCustomRibbonsFromState();
  syncGiftsFromState();
  photoObjects.forEach(o => updatePhotoTransform(o));
}

/** 树干与树根 */
function buildTrunkAndRoots() {
  trunkGroup = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3820,
    emissive: 0x1e0f05,
    roughness: 0.9,
    metalness: 0.04,
  });

  const trunkH = TREE_BOTTOM - GROUND_Y + 0.35;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, trunkH, 16), barkMat);
  trunk.position.y = GROUND_Y + trunkH / 2;
  trunkGroup.add(trunk);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.3;
    const rootGeo = new THREE.CylinderGeometry(0.05, 0.17, 0.95, 10);
    const rootMesh = new THREE.Mesh(rootGeo, barkMat);
    rootMesh.position.set(Math.cos(ang) * 0.42, GROUND_Y + 0.1, Math.sin(ang) * 0.42);
    rootMesh.rotation.order = "YXZ";
    rootMesh.rotation.y = -ang + Math.PI / 2;
    rootMesh.rotation.x = Math.PI * 0.43;
    trunkGroup.add(rootMesh);
  }

  const pts = [];
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = rand(GROUND_Y, TREE_BOTTOM + 0.18);
    const r = lerp(0.65, 0.34, clamp((y - GROUND_Y) / trunkH)) + rand(-0.05, 0.08);
    pts.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  trunkGroup.add(new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0xdca56a,
    size: 0.11,
    map: radialTexture("rgba(255,235,200,0.9)", "rgba(210,145,80,0.35)", "rgba(150,90,40,0)"),
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })));

  trunkGroup.visible = !!appState.showTrunk;
  treeRoot.add(trunkGroup);
}

export function setTrunkVisible(on) {
  appState.showTrunk = !!on;
  if (trunkGroup) trunkGroup.visible = appState.showTrunk;
}

/** 广域银河螺旋地面光盘（45° 斜俯视同心涟漪 + 螺旋星海） */
function buildGroundRings() {
  ringGroup = new THREE.Group();
  ringMats = [];

  const bands = [
    { count: 1400, rMin: 1.6, rMax: 5.0, speed: 0.045, size: 0.22, arms: 4 },
    { count: 2000, rMin: 4.5, rMax: 9.2, speed: -0.028, size: 0.23, arms: 5 },
    { count: 2600, rMin: 8.6, rMax: 14.5, speed: 0.020, size: 0.24, arms: 6 },
    { count: 2800, rMin: 13.5, rMax: 20.5, speed: -0.014, size: 0.25, arms: 6 },
  ];

  const glowTex = radialTexture("rgba(255,255,255,0.95)", "rgba(255,235,215,0.42)", "rgba(255,210,160,0)");
  bands.forEach((b, ri) => {
    const pos = new Float32Array(b.count * 3);
    for (let i = 0; i < b.count; i++) {
      const u = Math.random();
      // 加入同心波纹聚集，打造视频2那种涟漪星环质感
      const waveOffset = Math.sin(u * Math.PI * 6) * 0.22;
      const r = clamp(lerp(b.rMin, b.rMax, u) + waveOffset, 1.2, 22);
      const arm = (i % b.arms) * (Math.PI * 2 / b.arms);
      const angle = arm + r * 0.44 + rand(-0.36, 0.36);
      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = GROUND_Y + rand(-0.05, 0.05);
      pos[i * 3 + 2] = Math.sin(angle) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: curPalette.rings[ri % curPalette.rings.length].clone(),
      size: b.size,
      map: glowTex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    ringMats.push(mat);
    const pts = new THREE.Points(geo, mat);
    pts.userData.speed = b.speed;
    ringGroup.add(pts);
  });

  const discTex = radialTexture("rgba(255,246,230,0.8)", "rgba(255,210,150,0.28)", "rgba(255,170,100,0)");
  atmoGroundDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.MeshBasicMaterial({
      map: discTex,
      color: 0xffd578,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  atmoGroundDisc.rotation.x = -Math.PI / 2;
  atmoGroundDisc.position.y = GROUND_Y - 0.04;
  ringGroup.add(atmoGroundDisc);

  const haloTex = radialTexture("rgba(255,250,236,0.9)", "rgba(255,220,160,0.35)", "rgba(255,180,120,0)");
  atmoGroundHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 13),
    new THREE.MeshBasicMaterial({
      map: haloTex,
      color: 0xffe49c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  atmoGroundHalo.rotation.x = -Math.PI / 2;
  atmoGroundHalo.position.y = GROUND_Y + 0.01;
  ringGroup.add(atmoGroundHalo);

  treeRoot.add(ringGroup);
}

/** 真实多幕竖向光柱极光天幕（FBM 波浪褶皱 + 垂直光柱射线 + 360° 环绕可见） */
function buildAuroraCurtain() {
  auroraGroup = new THREE.Group();
  auroraUniforms = {
    uTime: { value: 0 },
    uAtmoMix: { value: 0 },
    uColor1: { value: new THREE.Color(appState.lighting.auroraColor1 || "#1cf4a8") },
    uColor2: { value: new THREE.Color(appState.lighting.auroraColor2 || "#7c5cff") },
    uIntensity: { value: Number(appState.lighting.auroraIntensity ?? 0.95) },
    uFade: { value: 1 },
  };

  const auroraGlslCommon = `
    vec3 hash3a(vec3 p) {
      p = vec3(
        dot(p, vec3(127.1, 311.7, 74.7)),
        dot(p, vec3(269.5, 183.3, 246.1)),
        dot(p, vec3(113.5, 271.9, 124.6))
      );
      return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
    }
    float noise3a(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      vec3 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(
          mix(dot(hash3a(i + vec3(0,0,0)), f - vec3(0,0,0)), dot(hash3a(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
          mix(dot(hash3a(i + vec3(0,1,0)), f - vec3(0,1,0)), dot(hash3a(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x),
          u.y
        ),
        mix(
          mix(dot(hash3a(i + vec3(0,0,1)), f - vec3(0,0,1)), dot(hash3a(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
          mix(dot(hash3a(i + vec3(0,1,1)), f - vec3(0,1,1)), dot(hash3a(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x),
          u.y
        ),
        u.z
      );
    }
    float fbmAurora(vec3 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise3a(p);
        p = p * 2.03 + vec3(1.7, 9.2, 3.1);
        a *= 0.5;
      }
      return v;
    }
  `;

  function makeCurtainMat(layerSeed, boost) {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...auroraUniforms,
        uLayer: { value: layerSeed },
        uBoost: { value: boost },
      },
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uLayer;
        void main() {
          vUv = uv;
          float ang = uv.x * 6.2831853;
          vec3 p = position;
          float ripple = sin(ang * 4.0 + uTime * 0.35 + uLayer * 2.1) * 2.6
                       + cos(ang * 7.0 - uTime * 0.25 + uLayer) * 1.4;
          vec2 rad = normalize(vec2(p.x, p.z) + vec2(0.0001));
          p.x += rad.x * ripple * (0.35 + 0.65 * uv.y);
          p.z += rad.y * ripple * (0.35 + 0.65 * uv.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform float uTime;
        uniform float uAtmoMix;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        uniform float uIntensity;
        uniform float uFade;
        uniform float uLayer;
        uniform float uBoost;
        ${auroraGlslCommon}
        void main() {
          float ang = vUv.x * 6.2831853;
          vec2 circle = vec2(cos(ang), sin(ang));
          float t = uTime * 0.18;

          // 低频 FBM 褶皱波浪，勾勒真实极光飘带下缘曲线
          vec3 waveCoord = vec3(circle * 2.25 + uLayer * 3.1, t * 0.72 + uLayer);
          float baseWave = fbmAurora(waveCoord);
          float detailWave = fbmAurora(vec3(circle * 5.0 - t * 0.35, t * 1.1));

          // 锐利发光下缘 + 向上修长羽状光柱衰减
          float ridge = mix(0.42, 0.45, uAtmoMix) + 0.13 * baseWave + 0.05 * detailWave;
          float dy = vUv.y - ridge;
          float lowerSharp = smoothstep(-0.06, 0.02, dy);
          float skirtGlow = exp(-abs(dy) * 14.0) * 0.75;
          float upperTail = exp(-max(dy, 0.0) * 3.8);
          float curtainEnv = (lowerSharp * upperTail + skirtGlow) * smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.76, vUv.y);

          // 高频竖向垂直光柱射线
          vec3 rayCoord1 = vec3(circle * 16.0 + vec2(baseWave * 2.8, -baseWave * 2.0), vUv.y * 0.32 + t * 1.5);
          vec3 rayCoord2 = vec3(circle * 32.0 + vec2(detailWave * 1.9), vUv.y * 0.22 - t * 2.0);
          float rays1 = smoothstep(-0.18, 0.65, noise3a(rayCoord1));
          float rays2 = smoothstep(-0.05, 0.72, noise3a(rayCoord2));
          float rays = rays1 * 0.70 + rays2 * 0.50;

          // S 形亮暗交替飘带幕帘
          float bandMask = smoothstep(-0.2, 0.52, fbmAurora(vec3(circle * 1.8 - t * 0.3, uLayer * 2.5)));
          float pattern = curtainEnv * (0.24 + 1.05 * rays) * (0.35 + 0.78 * bandMask);

          // 色彩分层：下缘高纯度 uColor1 -> 向上过渡到 uColor2
          float heightFactor = clamp(dy * 2.6, 0.0, 1.0);
          vec3 coreWhite = mix(uColor1, vec3(0.96, 1.0, 0.99), 0.32 * exp(-abs(dy) * 20.0));
          vec3 col = mix(coreWhite, uColor2, smoothstep(0.08, 0.78, heightFactor));

          float intensity = clamp(uIntensity, 0.0, 2.2) * uBoost * uFade;
          float alpha = clamp(pattern * intensity, 0.0, 0.96);
          gl_FragColor = vec4(col * (1.35 + 0.75 * rays), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
  }

  // 外层主极光帷幕（加大高度与纵深覆盖，仰视、平视、斜45°俯视皆居中可见）
  const outerCyl = new THREE.CylinderGeometry(46, 60, 52, 144, 28, true);
  const outerMesh = new THREE.Mesh(outerCyl, makeCurtainMat(0.0, 1.32));
  outerMesh.position.set(0, 3.0, 0);

  // 内层流动副极光幕
  const innerCyl = new THREE.CylinderGeometry(34, 46, 42, 144, 24, true);
  const innerMesh = new THREE.Mesh(innerCyl, makeCurtainMat(1.7, 1.08));
  innerMesh.position.set(0, 5.5, 0);
  innerMesh.rotation.z = 0.07;

  auroraGroup.add(outerMesh, innerMesh);
  auroraGroup.visible = !!appState.lighting.auroraEnabled;
  scene.add(auroraGroup);
}

/** 树顶装饰：五角星 & 发光心形 */
function buildToppers() {
  const topY = TREE_BOTTOM + TREE_H + 0.65;

  starGroup = new THREE.Group();
  const shape = new THREE.Shape();
  const spikes = 5, outerR = 0.62, innerR = 0.27;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = -Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
  starGeo.center();
  starMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b8,
    emissive: 0xffcf66,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.5,
  });
  starGroup.add(new THREE.Mesh(starGeo, starMat));
  starGroup.position.set(0, topY, 0);

  starLight = new THREE.PointLight(0xffd782, 3.8, 28, 1.5);
  starGroup.add(starLight);

  starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,250,230,0.95)", "rgba(255,214,120,0.45)", "rgba(255,180,60,0)"),
    color: 0xffe49e, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9,
  }));
  starGlow.scale.set(3.8, 3.8, 1);
  starGroup.add(starGlow);

  starAura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,235,180,0.5)", "rgba(255,200,100,0.18)", "rgba(255,180,60,0)"),
    color: 0xffd57a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55,
  }));
  starAura.scale.set(6.8, 6.8, 1);
  starGroup.add(starAura);

  starGroup.visible = appState.topperStyle === "star";
  treeRoot.add(starGroup);

  heartGroup = new THREE.Group();
  const pts = [];
  for (let i = 0; i < 1400; i++) {
    const t = Math.random() * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(x * 0.028 + rand(-0.02, 0.02), y * 0.028 + rand(-0.02, 0.02), rand(-0.06, 0.06));
  }
  const hGeo = new THREE.BufferGeometry();
  hGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  heartPointsMat = new THREE.PointsMaterial({
    color: curPalette.heart.clone(), size: 0.13,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,210,230,0.45)", "rgba(255,160,200,0)"),
    transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  heartGroup.add(new THREE.Points(hGeo, heartPointsMat));
  heartGroup.position.set(0, topY, 0);

  heartLight = new THREE.PointLight(curPalette.heartGlow.clone(), 3.6, 26, 1.6);
  heartGroup.add(heartLight);

  heartGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,245,250,0.95)", "rgba(255,210,230,0.42)", "rgba(255,180,200,0)"),
    color: curPalette.heartGlow.clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
  }));
  heartGlow.scale.set(3.6, 3.6, 1);
  heartGroup.add(heartGlow);

  heartAura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,235,245,0.5)", "rgba(255,200,220,0.18)", "rgba(255,180,200,0)"),
    color: curPalette.heartGlow.clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
  }));
  heartAura.scale.set(6.4, 6.4, 1);
  heartGroup.add(heartAura);

  heartGroup.visible = appState.topperStyle === "heart";
  treeRoot.add(heartGroup);
}

export function setTopperStyle(style) {
  appState.topperStyle = style;
  if (starGroup) starGroup.visible = style === "star";
  if (heartGroup) heartGroup.visible = style === "heart";
}

/** 星空背景 */
function buildStars() {
  const N = 1800;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const warm = new THREE.Color(0xffd9b8), cool = new THREE.Color(0xbfe0ff), white = new THREE.Color(0xffffff);
  for (let i = 0; i < N; i++) {
    const r = rand(38, 110), th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
    pos[i * 3 + 1] = Math.cos(ph) * r;
    pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    const roll = Math.random();
    const base = roll < 0.14 ? warm : roll < 0.32 ? cool : white;
    const w = rand(0.35, 1);
    col[i * 3] = base.r * w; col[i * 3 + 1] = base.g * w; col[i * 3 + 2] = base.b * w;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({
    size: 0.62, vertexColors: true, transparent: true, opacity: 0.8,
    sizeAttenuation: true, depthWrite: false, blending: THREE.AdditiveBlending,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0.25)", "rgba(255,255,255,0)"),
  })));
}

/** 广域风雪飘摇粒子（支持风向选择 & 灯光色彩联动） */
function buildSnow() {
  const N = 9000;
  const start = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  const speeds = new Float32Array(N);
  const phases = new Float32Array(N);
  const tints = new Float32Array(N);
  const densities = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    start[i * 3] = rand(-34, 34);
    start[i * 3 + 1] = rand(-10, 26);
    start[i * 3 + 2] = rand(-34, 34);
    const r = Math.random();
    sizes[i] = r < 0.08 ? rand(6.0, 9.8) : r < 0.35 ? rand(3.0, 5.2) : rand(1.4, 2.8);
    speeds[i] = rand(0.85, 2.05);
    phases[i] = rand(0, Math.PI * 2);
    tints[i] = Math.random();
    densities[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(start, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aTint", new THREE.BufferAttribute(tints, 1));
  geo.setAttribute("aDensity", new THREE.BufferAttribute(densities, 1));

  snowUniforms = {
    uTime: { value: 0 },
    uSnowTime: { value: 0 },
    uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uAtmoMix: { value: 0 },
    uWind: { value: appState.windStrength },
    uSnowSize: { value: appState.snowSize ?? 1.0 },
    uSnowDensity: { value: appState.snowDensity ?? 1.0 },
    uWindVec: { value: new THREE.Vector2(2.6, 1.0) },
    uSnowAccent: { value: new THREE.Color(appState.lighting.snowColor || "#ffffff") },
    uTintAmount: { value: 0.06 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aTint;
      attribute float aDensity;
      uniform float uTime;
      uniform float uSnowTime;
      uniform float uDpr;
      uniform float uAtmoMix;
      uniform float uWind;
      uniform float uSnowSize;
      uniform float uSnowDensity;
      uniform vec2 uWindVec;
      varying float vAlpha;
      varying float vTint;
      varying float vBokeh;
      void main() {
        vec3 p = position;
        float wind = uWind * (0.85 + 0.65 * uAtmoMix);
        float tx = position.x + uSnowTime * aSpeed * uWindVec.x * wind + sin(uTime * 0.85 + aPhase) * (1.2 + wind * 0.85);
        float tz = position.z + uSnowTime * aSpeed * uWindVec.y * wind + cos(uTime * 0.7 + aPhase * 1.3) * (1.0 + wind * 0.6);
        float ty = position.y - uSnowTime * aSpeed * (1.35 + 0.45 * wind);

        p.x = mod(tx + 34.0, 68.0) - 34.0;
        p.z = mod(tz + 34.0, 68.0) - 34.0;
        p.y = mod(ty + 10.0, 36.0) - 10.0;

        float edgeY = smoothstep(-10.0, -6.5, p.y) * (1.0 - smoothstep(20.0, 26.0, p.y));
        float edgeXZ = (1.0 - smoothstep(27.0, 34.0, abs(p.x))) * (1.0 - smoothstep(27.0, 34.0, abs(p.z)));
        float dThresh = clamp(uSnowDensity * 0.5, 0.05, 1.02);
        float densityMask = smoothstep(dThresh, max(0.01, dThresh - 0.08), aDensity);
        float isBig = step(5.5, aSize);
        vBokeh = isBig;
        vAlpha = densityMask * edgeY * edgeXZ * (0.76 + 0.24 * uAtmoMix) * (isBig > 0.5 ? 0.52 : 0.98) * (0.74 + 0.26 * sin(uTime * 2.1 + aPhase));
        vTint = aTint;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uSnowSize * (1.0 + uAtmoMix * 0.35) * uDpr * (108.0 / max(-mv.z, 0.1));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uAtmoMix;
      uniform vec3 uSnowAccent;
      uniform float uTintAmount;
      varying float vAlpha;
      varying float vTint;
      varying float vBokeh;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float soft = vBokeh > 0.5
          ? pow(1.0 - smoothstep(0.0, 0.5, d), 1.45) * 0.92
          : pow(1.0 - smoothstep(0.0, 0.48, d), 1.25);
        vec3 white = vec3(0.98, 0.99, 1.0);
        float tintMix = uTintAmount > 0.5
          ? mix(0.72, 1.0, vTint) * uTintAmount
          : vTint * uTintAmount;
        vec3 col = mix(white, uSnowAccent, clamp(tintMix, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(soft * vAlpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  snowPoints = new THREE.Points(geo, mat);
  snowPoints.frustumCulled = false;
  scene.add(snowPoints);
}

/* ============================================================
   三·五、主螺旋彩带 & 任意位置自由扎彩带/蝴蝶结
   ============================================================ */
function buildRibbonGeometry() {
  const cfg = appState.ribbonCfg;
  const SEGMENTS = 320;
  const startT = clamp(Math.min(cfg.startT, cfg.endT - 0.08), 0.01, 0.9);
  const endT = clamp(Math.max(cfg.endT, startT + 0.08), 0.1, 0.98);
  const startAngle = Number(cfg.startAngle || 0);
  const dir = Number(cfg.direction || 1) >= 0 ? 1 : -1;
  const turns = clamp(cfg.turns, 1.5, 10);
  const offset = clamp(cfg.offset, -0.3, 1.5);
  const widthMul = clamp(cfg.width, 0.4, 3.2);

  const posTree = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const posScatter = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const normals = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const uvs = new Float32Array((SEGMENTS + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= SEGMENTS; i++) {
    const u = i / SEGMENTS;
    const t = lerp(startT, endT, u);
    const angle = startAngle + dir * u * turns * Math.PI * 2;
    const r = baseConeRadius(t) * (appState.treeStyle === "spiral" ? 1.0 : 1.08) + offset;
    const cx = Math.cos(angle) * r;
    const cy = TREE_BOTTOM + t * TREE_H;
    const cz = Math.sin(angle) * r;

    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    const halfW = lerp(0.20, 0.095, u) * widthMul;

    const sr = r * 2.1 + 2.5;
    const sx = Math.cos(angle * 0.85) * sr;
    const sy = cy * 1.25 + Math.sin(u * Math.PI * 3) * 1.4;
    const sz = Math.sin(angle * 0.85) * sr;

    const i0 = i * 2, i1 = i * 2 + 1;
    posTree[i0 * 3] = cx; posTree[i0 * 3 + 1] = cy - halfW; posTree[i0 * 3 + 2] = cz;
    posTree[i1 * 3] = cx; posTree[i1 * 3 + 1] = cy + halfW; posTree[i1 * 3 + 2] = cz;

    posScatter[i0 * 3] = sx; posScatter[i0 * 3 + 1] = sy - halfW * 1.2; posScatter[i0 * 3 + 2] = sz;
    posScatter[i1 * 3] = sx; posScatter[i1 * 3 + 1] = sy + halfW * 1.2; posScatter[i1 * 3 + 2] = sz;

    normals[i0 * 3] = nx; normals[i0 * 3 + 1] = 0.2; normals[i0 * 3 + 2] = nz;
    normals[i1 * 3] = nx; normals[i1 * 3 + 1] = 0.2; normals[i1 * 3 + 2] = nz;

    uvs[i0 * 2] = u; uvs[i0 * 2 + 1] = 0;
    uvs[i1 * 2] = u; uvs[i1 * 2 + 1] = 1;

    if (i < SEGMENTS) {
      const a = i0, b = i1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posTree, 3));
  geo.setAttribute("aScatter", new THREE.BufferAttribute(posScatter, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildRibbon() {
  ribbonUniforms = {
    uTime: { value: 0 },
    uSpread: { value: 0 },
    uFade: { value: 1 },
    uAtmoMix: { value: 0 },
    uOpacity: { value: appState.ribbonCfg.opacity ?? 0.58 },
    uColor: { value: curPalette.ribbon.clone() },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: ribbonUniforms,
    vertexShader: `
      attribute vec3 aScatter;
      uniform float uTime;
      uniform float uSpread;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 base = mix(position, aScatter, uSpread);
        float wave = sin(uTime * 2.4 - uv.x * 24.0) * 0.085 + cos(uTime * 1.5 - uv.x * 13.0) * 0.04;
        float swayY = cos(uTime * 2.0 - uv.x * 18.0) * 0.035;
        vec3 p = base + normalize(normal) * wave * (0.4 + 0.6 * sin(uv.x * 3.14159));
        p.y += swayY;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform float uSpread;
      uniform float uFade;
      uniform float uAtmoMix;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float yNorm = abs(vUv.y - 0.5) * 2.0;
        float edgeGlow = pow(smoothstep(0.32, 0.92, yNorm), 1.35) * smoothstep(1.0, 0.88, yNorm);
        float sheerVeil = (1.0 - smoothstep(0.0, 1.0, yNorm)) * 0.36 + 0.16;
        float ends = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
        float shimmer = 0.80 + 0.20 * sin(vUv.x * 42.0 - uTime * 3.2);
        float sparkle = smoothstep(0.92, 0.995, sin(vUv.x * 190.0 + yNorm * 19.0 + uTime * 2.4));
        vec3 lit = mix(uColor, vec3(1.0, 0.97, 0.99), edgeGlow * 0.62 + sparkle * 0.75);
        float atmoBoost = 1.0 + uAtmoMix * 0.12;
        float alpha = (sheerVeil * 0.56 + edgeGlow * 0.92 + sparkle * 0.45) * ends * shimmer * uOpacity * atmoBoost * uFade * (1.0 - 0.42 * uSpread);
        gl_FragColor = vec4(lit, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  ribbonMesh = new THREE.Mesh(buildRibbonGeometry(), mat);
  ribbonMesh.frustumCulled = false;
  ribbonMesh.visible = !!appState.ribbon;
  treeRoot.add(ribbonMesh);
}

export function rebuildRibbon() {
  if (!ribbonMesh) return;
  const old = ribbonMesh.geometry;
  ribbonMesh.geometry = buildRibbonGeometry();
  old.dispose();
}

export function setRibbonVisible(on) {
  appState.ribbon = !!on;
  if (ribbonMesh) ribbonMesh.visible = appState.ribbon;
}

/** 自由扎的蝴蝶结 & 环绕小彩带 */
function createCustomRibbonMesh(rec) {
  const g = new THREE.Group();
  const col = new THREE.Color(rec.color || "#ff4d6d");
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col.clone().multiplyScalar(0.38),
    emissiveIntensity: 0.7,
    roughness: 0.28,
    metalness: 0.42,
    side: THREE.DoubleSide,
  });

  if (rec.kind === "band") {
    // 一圈围绕当前高度树的丝带环 + 小结
    const r = Math.max(0.35, coneRadiusAt(rec.t ?? 0.5, rec.angle ?? 0) + (rec.radiusOffset ?? 0.14));
    const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.065 * (rec.size || 1), 10, 48), mat);
    torus.rotation.x = Math.PI / 2;
    g.add(torus);
  } else {
    // 精美 3D 丝带蝴蝶结 + 两条垂落飘带
    const loopGeo = new THREE.TorusGeometry(0.24, 0.062, 10, 22);
    const leftLoop = new THREE.Mesh(loopGeo, mat);
    leftLoop.position.set(-0.22, 0.05, 0);
    leftLoop.scale.set(1.2, 0.76, 0.7);
    leftLoop.rotation.z = 0.35;

    const rightLoop = new THREE.Mesh(loopGeo, mat);
    rightLoop.position.set(0.22, 0.05, 0);
    rightLoop.scale.set(1.2, 0.76, 0.7);
    rightLoop.rotation.z = -0.35;

    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), mat);

    const tailGeo = new THREE.BoxGeometry(0.1, 0.52, 0.025);
    const tailL = new THREE.Mesh(tailGeo, mat);
    tailL.position.set(-0.12, -0.26, 0.02);
    tailL.rotation.z = -0.26;

    const tailR = new THREE.Mesh(tailGeo, mat);
    tailR.position.set(0.12, -0.26, 0.02);
    tailR.rotation.z = 0.26;

    g.add(leftLoop, rightLoop, knot, tailL, tailR);
  }

  const sc = scatterPoint();
  g.userData = {
    ribbonId: rec.id,
    sx: sc.x, sy: sc.y, sz: sc.z,
    phase: rand(0, 6.28),
  };
  applyCustomRibbonTransform(g, rec);
  return g;
}

function applyCustomRibbonTransform(mesh, rec) {
  const t = clamp(rec.t ?? 0.5, 0.06, 0.92);
  const angle = rec.angle ?? 0;
  const rOff = rec.radiusOffset ?? 0.16;
  const s = clamp(rec.size ?? 1, 0.4, 2.2);
  if (rec.kind === "band") {
    mesh.userData.tx = 0;
    mesh.userData.ty = TREE_BOTTOM + t * TREE_H;
    mesh.userData.tz = 0;
    mesh.userData.rotY = 0;
    mesh.userData.tilt = rec.tilt ?? 0;
    mesh.scale.setScalar(1);
  } else {
    const tp = treePoint(t, angle, rOff);
    mesh.userData.tx = tp.x;
    mesh.userData.ty = tp.y;
    mesh.userData.tz = tp.z;
    mesh.userData.rotY = Math.atan2(tp.x, tp.z);
    mesh.userData.tilt = rec.tilt ?? 0;
    mesh.scale.setScalar(s);
  }
}

export function syncCustomRibbonsFromState() {
  if (!booted) return;
  const valid = new Set(appState.customRibbons.map(r => r.id));
  for (const [id, mesh] of customRibbonMeshes.entries()) {
    if (!valid.has(id)) {
      customRibbonsGroup.remove(mesh);
      customRibbonMeshes.delete(id);
    }
  }
  for (const rec of appState.customRibbons) {
    let mesh = customRibbonMeshes.get(rec.id);
    if (!mesh || mesh.userData.kind !== rec.kind || mesh.userData.color !== rec.color) {
      if (mesh) customRibbonsGroup.remove(mesh);
      mesh = createCustomRibbonMesh(rec);
      mesh.userData.kind = rec.kind;
      mesh.userData.color = rec.color;
      customRibbonsGroup.add(mesh);
      customRibbonMeshes.set(rec.id, mesh);
    } else {
      applyCustomRibbonTransform(mesh, rec);
    }
  }
}

export function addCustomRibbon(opts = {}) {
  const palette = ["#ff4d6d", "#ffd56b", "#38bdf8", "#a855f7", "#34d399", "#f9a8d4"];
  const rec = {
    id: nextRibbonId(),
    kind: opts.kind === "band" ? "band" : "bow",
    t: typeof opts.t === "number" ? clamp(opts.t, 0.06, 0.92) : Number(rand(0.18, 0.82).toFixed(2)),
    angle: typeof opts.angle === "number" ? opts.angle : Number(rand(0, Math.PI * 2).toFixed(2)),
    radiusOffset: typeof opts.radiusOffset === "number" ? opts.radiusOffset : 0.16,
    size: typeof opts.size === "number" ? clamp(opts.size, 0.5, 2.0) : 1.0,
    color: opts.color && opts.color !== "random" ? opts.color : palette[Math.floor(Math.random() * palette.length)],
    tilt: typeof opts.tilt === "number" ? opts.tilt : 0,
  };
  appState.customRibbons.push(rec);
  appState.selectedRibbonId = rec.id;
  syncCustomRibbonsFromState();
  bus.emit("ribbons:changed");
  return rec;
}

export function updateCustomRibbon(id, patch) {
  const rec = appState.customRibbons.find(r => r.id === id);
  if (!rec) return;
  Object.assign(rec, patch);
  syncCustomRibbonsFromState();
  bus.emit("ribbons:changed");
}

export function removeCustomRibbon(id) {
  const idx = appState.customRibbons.findIndex(r => r.id === id);
  if (idx >= 0) appState.customRibbons.splice(idx, 1);
  const mesh = customRibbonMeshes.get(id);
  if (mesh) { customRibbonsGroup.remove(mesh); customRibbonMeshes.delete(id); }
  if (appState.selectedRibbonId === id) appState.selectedRibbonId = appState.customRibbons[0]?.id ?? null;
  bus.emit("ribbons:changed");
}

export function clearCustomRibbons() {
  appState.customRibbons.splice(0, appState.customRibbons.length);
  appState.selectedRibbonId = null;
  for (const m of customRibbonMeshes.values()) customRibbonsGroup.remove(m);
  customRibbonMeshes.clear();
  bus.emit("ribbons:changed");
}

/* ============================================================
   三·六、高自由度礼物盒（可放地面 OR 挂/插在树身任意位置）
   ============================================================ */
const GIFT_COLOR_MAP = {
  red: 0xc93045,
  green: 0x1e7d55,
  gold: 0xe2b34c,
  blue: 0x3574cf,
  pink: 0xe86c9a,
  purple: 0x8b5cf6,
};

function createGiftMesh(rec) {
  const boxGroup = new THREE.Group();
  const hex = GIFT_COLOR_MAP[rec.color] ?? GIFT_COLOR_MAP.red;
  const ribbonHex = rec.ribbonColor ? new THREE.Color(rec.ribbonColor).getHex() : 0xffdf8a;
  const s = clamp(rec.size ?? 1, 0.35, 2.0);
  const w = 0.72 * s, h = 0.62 * s, d = 0.72 * s;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: new THREE.Color(hex).multiplyScalar(0.22),
    roughness: 0.36,
    metalness: 0.18,
  });
  const ribbonGoldMat = new THREE.MeshStandardMaterial({
    color: ribbonHex,
    emissive: new THREE.Color(ribbonHex).multiplyScalar(0.32),
    emissiveIntensity: 0.55,
    roughness: 0.24,
    metalness: 0.65,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.y = h / 2;
  body.userData.giftId = rec.id;

  const bandW = Math.min(w, d) * 0.17;
  const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, h * 0.98, bandW), ribbonGoldMat);
  ribbonX.position.y = h / 2;
  ribbonX.userData.giftId = rec.id;

  const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(bandW, h * 0.98, d * 1.04), ribbonGoldMat);
  ribbonZ.position.y = h / 2;
  ribbonZ.userData.giftId = rec.id;

  // 盖子与蝴蝶结装入 lidGroup（以盒盖后沿为轴，拆盒时向后掀开爆出）
  const lidGroup = new THREE.Group();
  const pivotY = h - h * 0.04;
  const pivotZ = -d * 0.52;
  lidGroup.position.set(0, pivotY, pivotZ);

  const lidH = h * 0.22;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, lidH, d * 1.06), bodyMat);
  lid.position.set(0, lidH * 0.35, -pivotZ);
  lid.userData.giftId = rec.id;

  const lidBandX = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, lidH * 1.06, bandW), ribbonGoldMat);
  lidBandX.position.set(0, lidH * 0.35, -pivotZ);
  lidBandX.userData.giftId = rec.id;

  const lidBandZ = new THREE.Mesh(new THREE.BoxGeometry(bandW, lidH * 1.06, d * 1.08), ribbonGoldMat);
  lidBandZ.position.set(0, lidH * 0.35, -pivotZ);
  lidBandZ.userData.giftId = rec.id;

  const bowY = lidH * 0.9;
  const loopGeo = new THREE.TorusGeometry(bandW * 1.15, bandW * 0.28, 10, 20);
  const loopL = new THREE.Mesh(loopGeo, ribbonGoldMat);
  loopL.position.set(-bandW * 0.95, bowY + bandW * 0.55, -pivotZ);
  loopL.rotation.set(0.35, 0.2, 0.55);
  loopL.scale.set(1.15, 0.72, 1);
  loopL.userData.giftId = rec.id;

  const loopR = new THREE.Mesh(loopGeo, ribbonGoldMat);
  loopR.position.set(bandW * 0.95, bowY + bandW * 0.55, -pivotZ);
  loopR.rotation.set(-0.35, -0.2, -0.55);
  loopR.scale.set(1.15, 0.72, 1);
  loopR.userData.giftId = rec.id;

  const knot = new THREE.Mesh(new THREE.SphereGeometry(bandW * 0.55, 12, 12), ribbonGoldMat);
  knot.position.set(0, bowY + bandW * 0.35, -pivotZ);
  knot.userData.giftId = rec.id;

  lidGroup.add(lid, lidBandX, lidBandZ, loopL, loopR, knot);

  // 盒内弹出小贺卡 + 悬浮小礼物芯（点击拆开时随贺卡一同弹起）
  const popCardGroup = new THREE.Group();
  const cardMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffd27d,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });
  const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, h * 0.92, 0.03 * s), cardMat);
  const cardBorder = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.88, h * 0.98, 0.02 * s),
    ribbonGoldMat
  );
  cardBorder.position.z = -0.01 * s;
  const miniJewel = new THREE.Mesh(
    new THREE.OctahedronGeometry(w * 0.22, 0),
    new THREE.MeshStandardMaterial({ color: 0xff6b8b, emissive: 0xff4d6d, emissiveIntensity: 0.8, roughness: 0.15, metalness: 0.75 })
  );
  miniJewel.position.set(0, 0.05 * s, 0.14 * s);
  popCardGroup.add(cardBorder, cardMesh, miniJewel);
  popCardGroup.position.set(0, h * 0.5, 0);
  popCardGroup.scale.setScalar(0.01);
  popCardGroup.visible = false;

  boxGroup.add(body, ribbonX, ribbonZ, lidGroup, popCardGroup);
  const sc = scatterPoint();
  boxGroup.userData = {
    giftId: rec.id,
    _initSize: s,
    _color: rec.color,
    _h: h,
    lidGroup,
    popCardGroup,
    miniJewel,
    hop: 1,
    openTimer: 0,
    sx: sc.x, sy: sc.y, sz: sc.z,
    phase: rand(0, 6.28),
  };
  applyGiftTransform(boxGroup, rec);
  return boxGroup;
}

function applyGiftTransform(mesh, rec) {
  if (rec.mount === "tree") {
    const t = clamp(rec.t ?? 0.4, 0.06, 0.90);
    const angle = rec.angle ?? 0;
    const rOff = rec.radiusOffset ?? 0.12;
    const tp = treePoint(t, angle, rOff);
    mesh.userData.tx = tp.x;
    mesh.userData.ty = tp.y - 0.15;
    mesh.userData.tz = tp.z;
    mesh.userData.baseRotY = rec.rotY ?? Math.atan2(tp.x, tp.z);
  } else {
    mesh.userData.tx = rec.x ?? 0;
    mesh.userData.ty = GROUND_Y;
    mesh.userData.tz = rec.z ?? 3;
    mesh.userData.baseRotY = rec.rotY ?? 0;
  }
  mesh.position.set(mesh.userData.tx, mesh.userData.ty, mesh.userData.tz);
  mesh.rotation.y = mesh.userData.baseRotY;
  const baseS = mesh.userData._initSize || 1;
  mesh.scale.setScalar(clamp(rec.size ?? 1, 0.25, 2.2) / baseS);
}

export function syncGiftsFromState() {
  if (!booted) return;
  const validIds = new Set(appState.gifts.map(g => g.id));
  for (const [id, mesh] of giftMeshes.entries()) {
    if (!validIds.has(id)) {
      giftsGroup.remove(mesh);
      giftMeshes.delete(id);
    }
  }
  for (const rec of appState.gifts) {
    let mesh = giftMeshes.get(rec.id);
    if (!mesh || mesh.userData._color !== rec.color) {
      if (mesh) giftsGroup.remove(mesh);
      mesh = createGiftMesh(rec);
      giftsGroup.add(mesh);
      giftMeshes.set(rec.id, mesh);
    } else {
      applyGiftTransform(mesh, rec);
    }
  }
  giftsGroup.visible = !!appState.giftsVisible;
}

export function addGift(opts = {}) {
  const keys = Object.keys(GIFT_COLOR_MAP);
  const color = opts.color && opts.color !== "random" ? opts.color : keys[Math.floor(Math.random() * keys.length)];
  const mount = opts.mount === "tree" ? "tree" : "ground";
  const angle = typeof opts.angle === "number" ? opts.angle : rand(0, Math.PI * 2);
  const radius = rand(2.2, 4.6);
  const rec = {
    id: nextGiftId(),
    mount,
    x: typeof opts.x === "number" ? clamp(opts.x, -9, 9) : Number((Math.cos(angle) * radius).toFixed(2)),
    z: typeof opts.z === "number" ? clamp(opts.z, -9, 9) : Number((Math.sin(angle) * radius).toFixed(2)),
    t: typeof opts.t === "number" ? clamp(opts.t, 0.06, 0.90) : Number(rand(0.14, 0.78).toFixed(2)),
    angle: Number(angle.toFixed(2)),
    radiusOffset: typeof opts.radiusOffset === "number" ? opts.radiusOffset : 0.12,
    size: typeof opts.size === "number" ? clamp(opts.size, 0.25, 2.2) : Number((mount === "tree" ? rand(0.42, 0.62) : rand(1.0, 1.38)).toFixed(2)),
    rotY: typeof opts.rotY === "number" ? opts.rotY : Number(rand(0, Math.PI * 2).toFixed(2)),
    color,
    sender: String(opts.sender || ""),
    giftName: String(opts.giftName || ""),
    message: String(opts.message || ""),
    trackingNo: String(opts.trackingNo || ""),
    productUrl: String(opts.productUrl || ""),
  };
  appState.gifts.push(rec);
  appState.selectedGiftId = rec.id;
  syncGiftsFromState();
  bus.emit("gifts:changed");
  return rec;
}

/** 一键在树身与树下装饰一组礼物盒 */
export function addGiftDecorCluster() {
  for (let i = 0; i < 8; i++) {
    addGift({
      mount: "tree",
      t: lerp(0.12, 0.78, i / 7),
      angle: i * 2.1 + rand(-0.25, 0.25),
      size: rand(0.38, 0.56),
      color: "random",
    });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const r = rand(2.2, 3.8);
    addGift({
      mount: "ground",
      x: Number((Math.cos(a) * r).toFixed(2)),
      z: Number((Math.sin(a) * r).toFixed(2)),
      size: rand(1.05, 1.42),
      color: "random",
    });
  }
}

export function updateGiftPosition(id, patch) {
  const rec = appState.gifts.find(g => g.id === id);
  if (!rec) return;
  Object.assign(rec, patch);
  syncGiftsFromState();
  bus.emit("gifts:changed");
}

export function removeGift(id) {
  const idx = appState.gifts.findIndex(g => g.id === id);
  if (idx >= 0) appState.gifts.splice(idx, 1);
  const mesh = giftMeshes.get(id);
  if (mesh) { giftsGroup.remove(mesh); giftMeshes.delete(id); }
  if (appState.selectedGiftId === id) appState.selectedGiftId = appState.gifts[0]?.id ?? null;
  bus.emit("gifts:changed");
}

export function clearGifts() {
  appState.gifts.splice(0, appState.gifts.length);
  appState.selectedGiftId = null;
  for (const mesh of giftMeshes.values()) giftsGroup.remove(mesh);
  giftMeshes.clear();
  bus.emit("gifts:changed");
}

export function setGiftsVisible(on) {
  appState.giftsVisible = !!on;
  if (giftsGroup) giftsGroup.visible = appState.giftsVisible;
}

/* ============================================================
   四、照片（支持高度/角度/外距/大小 DIY 与手势悬停高亮）
   ============================================================ */
const ENTRANCES = [
  (p) => ({ s: 0.25 + 0.75 * smoothstep(0, 1, p) + Math.sin(p * Math.PI) * 0.28, ry: 0, rz: 0, y: 0, o: smoothstep(0, 0.25, p) }),
  (p) => ({ s: smoothstep(0, 1, p), ry: (1 - p) * Math.PI, rz: 0, y: 0, o: smoothstep(0, 0.4, p) }),
  (p) => ({ s: smoothstep(0, 1, p), ry: 0, rz: (1 - p) * Math.PI * 2, y: (1 - p) * 5, o: smoothstep(0, 0.5, p) }),
];

function computePhotoCoords(rec) {
  const t = clamp(rec.t ?? 0.5, 0.08, 0.92);
  const angle = rec.angle ?? 0;
  const rOff = rec.radiusOffset ?? 0.35;
  const tp = treePoint(t, angle, rOff);
  return {
    tx: tp.x, ty: tp.y, tz: tp.z,
    outwardRotY: Math.atan2(tp.x, tp.z),
  };
}

function updatePhotoTransform(obj) {
  const rec = photos.find(p => p.id === obj.id);
  if (!rec) return;
  const c = computePhotoCoords(rec);
  obj.tx = c.tx; obj.ty = c.ty; obj.tz = c.tz;
  obj.outwardRotY = c.outwardRotY;
  obj.userScale = clamp(rec.scale ?? 1, 0.5, 2.0);
}

function createPhotoObject(rec) {
  const glowTex = radialTexture("rgba(255,240,220,0.95)", "rgba(255,200,150,0.4)", "rgba(255,170,110,0)");
  const tex = frameTexture(rec.src, rec.caption);
  const group = new THREE.Group();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 1.05),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false })
  );
  plane.userData.photoId = rec.id;
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 2.1),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  halo.position.z = -0.05;
  group.add(halo, plane);
  treeRoot.add(group);

  const c = computePhotoCoords(rec);
  const sc = scatterPoint();
  const obj = {
    id: rec.id, group, plane, halo, tex,
    tx: c.tx, ty: c.ty, tz: c.tz,
    sx: sc.x, sy: sc.y, sz: sc.z,
    outwardRotY: c.outwardRotY,
    userScale: clamp(rec.scale ?? 1, 0.5, 2.0),
    baseRotY: 0,
    phase: rand(0, 6.28),
    style: rec.id % ENTRANCES.length,
    enterStart: clock ? clock.getElapsedTime() : 0,
    enterDur: 0.95,
    highlight: 0, highlightTarget: 0,
  };
  rec._obj = obj;
  photoObjects.push(obj);
  return obj;
}

export function addPhoto(src, caption, opts = {}) {
  const rec = {
    id: nextPhotoId(),
    src,
    caption: caption || "圣诞回忆",
    t: typeof opts.t === "number" ? clamp(opts.t, 0.08, 0.92) : Number(rand(0.16, 0.82).toFixed(2)),
    angle: typeof opts.angle === "number" ? opts.angle : Number(rand(0, Math.PI * 2).toFixed(2)),
    radiusOffset: typeof opts.radiusOffset === "number" ? opts.radiusOffset : 0.35,
    scale: typeof opts.scale === "number" ? opts.scale : 1.0,
  };
  photos.push(rec);
  appState.selectedPhotoId = rec.id;
  if (booted) createPhotoObject(rec);
  bus.emit("photo:added", rec);
  return rec;
}

export function updatePhotoPlacement(id, patch) {
  const rec = photos.find(p => p.id === id);
  if (!rec) return;
  Object.assign(rec, patch);
  const obj = photoObjects.find(o => o.id === id);
  if (obj) updatePhotoTransform(obj);
  bus.emit("photo:updated", rec);
}

export function removePhoto(id) {
  const i = photos.findIndex(p => p.id === id);
  if (i >= 0) photos.splice(i, 1);
  const oi = photoObjects.findIndex(o => o.id === id);
  if (oi >= 0) {
    const o = photoObjects[oi];
    treeRoot.remove(o.group);
    o.plane.geometry.dispose(); o.plane.material.dispose();
    o.halo.geometry.dispose(); o.halo.material.map?.dispose(); o.halo.material.dispose();
    o.tex.dispose();
    photoObjects.splice(oi, 1);
  }
  if (appState.selectedPhotoId === id) {
    appState.selectedPhotoId = photos[0]?.id ?? null;
  }
  bus.emit("photo:removed", id);
}

export function clearPhotos() {
  const ids = photos.map(p => p.id);
  for (const id of ids) removePhoto(id);
  appState.selectedPhotoId = null;
  bus.emit("photo:cleared");
}

export function highlightPhoto(id, on) {
  const o = photoObjects.find(x => x.id === id);
  if (o) o.highlightTarget = on ? 1 : 0;
}

/* ============================================================
   四·五、斜 45° 风雪氛围模式 & 灯光实时刷新
   ============================================================ */
const INTERACTIVE_DEFAULT_POS = new THREE.Vector3(0, 1.2, 20.5);
const INTERACTIVE_DEFAULT_TARGET = new THREE.Vector3(0, 0.2, 0);
// 精确斜 45° 俯视视角（复刻视频2旋转+斜45°风雪+银河光盘氛围）
const ATMO_POS = new THREE.Vector3(2.8, 17.8, 17.8);
const ATMO_TARGET = new THREE.Vector3(0, -0.4, 0);

let savedCamPos = INTERACTIVE_DEFAULT_POS.clone();
let savedCamTarget = INTERACTIVE_DEFAULT_TARGET.clone();
let camTrans = {
  active: false,
  elapsed: 0,
  duration: 0.85,
  fromPos: new THREE.Vector3(),
  toPos: new THREE.Vector3(),
  fromTarget: new THREE.Vector3(),
  toTarget: new THREE.Vector3(),
};
let atmoMix = 0;

export function setAtmosphereMode(on) {
  const want = !!on;
  const targetMode = want ? "atmosphere" : "interactive";
  if (appState.experienceMode === targetMode) return;
  appState.experienceMode = targetMode;

  if (!booted) return;
  if (want) {
    savedCamPos.copy(camera.position);
    savedCamTarget.copy(controls.target);
    camTrans.fromPos.copy(camera.position);
    camTrans.toPos.copy(ATMO_POS);
    camTrans.fromTarget.copy(controls.target);
    camTrans.toTarget.copy(ATMO_TARGET);
  } else {
    camTrans.fromPos.copy(camera.position);
    camTrans.toPos.copy(savedCamPos);
    camTrans.fromTarget.copy(controls.target);
    camTrans.toTarget.copy(savedCamTarget);
  }
  camTrans.elapsed = 0;
  camTrans.duration = 0.85;
  camTrans.active = true;
}

export function applyTreeStageTransform() {
  if (!treeStage) return;
  treeStage.position.set(appState.treePosX, appState.treePosY, 0);
  const s = clamp(appState.treeScale ?? 1, 0.5, 1.8);
  const w = clamp(appState.treeWidthScale ?? 1, 0.55, 1.65);
  const h = clamp(appState.treeHeightScale ?? 1, 0.55, 1.65);
  treeStage.scale.set(s * w, s * h, s * w);
  // 适度补偿树顶星/心比例，避免树身拉高变宽时顶饰被明显拉扁
  const compX = Math.pow(h / w, 0.35);
  const compY = Math.pow(w / h, 0.35);
  if (starGroup) starGroup.scale.set(compX, compY, compX);
  if (heartGroup) heartGroup.scale.set(compX, compY, compX);
}

export function applyLightingSettings() {
  if (!booted) return;
  const L = appState.lighting;
  if (auroraGroup) auroraGroup.visible = !!L.auroraEnabled;
  if (auroraUniforms) {
    auroraUniforms.uColor1.value.set(L.auroraColor1 || "#18e09e");
    auroraUniforms.uColor2.value.set(L.auroraColor2 || "#3b82f6");
    auroraUniforms.uIntensity.value = Number(L.auroraIntensity ?? 0.8);
  }
  if (ambientLight) {
    ambientLight.color.set(L.ambientColor || "#9cc5ff");
    ambientLight.intensity = Number(L.ambientIntensity ?? 0.72);
  }
  if (hemiLight) {
    hemiLight.color.set(L.keyColor || "#e6f6ff");
    hemiLight.groundColor.set(L.bgColor || "#03090e");
  }
  if (keyLight) {
    keyLight.color.set(L.keyColor || "#e6f6ff");
    keyLight.intensity = Number(L.keyIntensity ?? 1.15);
  }
  if (rimLight) {
    rimLight.color.set(L.rimColor || "#34d399");
    rimLight.intensity = Number(L.rimIntensity ?? 1.0);
  }
  if (orbitLightA && orbitLightB) {
    const showOrbit = !!L.orbitLights;
    orbitLightA.visible = showOrbit;
    orbitLightB.visible = showOrbit;
    orbitLightA.color.set(L.orbitColorA || "#34d399");
    orbitLightB.color.set(L.orbitColorB || "#60a5fa");
  }
  if (snowUniforms) {
    const dirs = {
      diagonal: [2.6, 1.0],
      left: [-2.8, 0.6],
      right: [2.8, 0.6],
      front: [0.3, 2.8],
      calm: [0.25, 0.15],
    };
    const vec = dirs[appState.windDir] || dirs.diagonal;
    snowUniforms.uWindVec.value.set(vec[0], vec[1]);

    if (L.snowTint === "white") {
      snowUniforms.uSnowAccent.value.set("#ffffff");
      snowUniforms.uTintAmount.value = 0.0;
    } else if (L.snowTint === "gold") {
      snowUniforms.uSnowAccent.value.set("#ffd43b");
      snowUniforms.uTintAmount.value = 1.0;
    } else if (L.snowTint === "pink") {
      snowUniforms.uSnowAccent.value.set("#ff5ca8");
      snowUniforms.uTintAmount.value = 1.0;
    } else if (L.snowTint === "custom") {
      snowUniforms.uSnowAccent.value.set(L.snowColor || "#ff5ca8");
      snowUniforms.uTintAmount.value = 1.0;
    } else if (L.snowTint === "aurora") {
      snowUniforms.uSnowAccent.value.set(L.auroraColor1 || "#60a5fa");
      snowUniforms.uTintAmount.value = 0.9;
    } else {
      snowUniforms.uSnowAccent.value.set(L.rimColor || "#93c5fd");
      snowUniforms.uTintAmount.value = 0.65;
    }
  }
}

/* ============================================================
   五、主循环
   ============================================================ */
let spreadCur = 0;
let scaleCur = 1;
let spinCur = 0;
let snowTime = 0;
let fadeCur = 1;
let treePitch = 0;
let treePitchCur = 0;
let beatCur = 0;

function updatePhotos(time, fade = 1) {
  for (const o of photoObjects) {
    let s = 1, ry = 0, rz = 0, oy = 0, opa = 1;
    if (o.enterStart >= 0) {
      const p = clamp((time - o.enterStart) / o.enterDur);
      const st = ENTRANCES[o.style](p);
      s = st.s; ry = st.ry; rz = st.rz; oy = st.y; opa = st.o;
      if (p >= 1) o.enterStart = -1;
    }
    const isHovered = hoveredObj.type === "photo" && hoveredObj.id === o.id;
    const hTarget = Math.max(o.highlightTarget, isHovered ? 0.95 : 0);
    o.highlight += (hTarget - o.highlight) * 0.16;

    const k = clamp(spreadCur, 0, 1);
    const bob = Math.sin(time * 0.9 + o.phase) * 0.08;
    o.group.position.set(
      lerp(o.tx, o.sx, k),
      lerp(o.ty, o.sy, k) + oy + bob,
      lerp(o.tz, o.sz, k)
    );
    o.group.scale.setScalar(s * (o.userScale || 1) * (1 + 0.35 * o.highlight));
    o.group.rotation.set(-0.16, o.outwardRotY + ry, rz);
    o.plane.material.opacity = opa * fade;
    o.halo.material.opacity = ((0.26 + 0.12 * Math.sin(time * 1.8 + o.phase)) * opa + o.highlight * 0.55) * fade;
  }
}

function updateThemeAndAtmosphere(dt, time) {
  const isAtmo = appState.experienceMode === "atmosphere";
  atmoMix += ((isAtmo ? 1 : 0) - atmoMix) * (1 - Math.exp(-dt * 4.5));

  const target = getTargetPalette();
  const cRate = 1 - Math.exp(-dt * 7.5);
  const L = appState.lighting;

  curPalette.bottom.lerp(target.bottom, cRate);
  curPalette.mid.lerp(target.mid, cRate);
  curPalette.top.lerp(target.top, cRate);
  curPalette.accent.lerp(target.accent, cRate);
  curPalette.accentMix = lerp(curPalette.accentMix, target.accentMix, cRate);
  curPalette.heart.lerp(target.heart, cRate);
  curPalette.heartGlow.lerp(target.heartGlow, cRate);
  curPalette.ribbon.lerp(target.ribbon, cRate);
  curPalette.bg.lerp(_c3.set(L.bgColor || "#03090e"), cRate);

  treeUniforms.uColorBottom.value.copy(curPalette.bottom);
  treeUniforms.uColorMid.value.copy(curPalette.mid);
  treeUniforms.uColorTop.value.copy(curPalette.top);
  treeUniforms.uColorAccent.value.copy(curPalette.accent);
  treeUniforms.uAccentMix.value = appState.treeStyle === "real" ? 0.95 : curPalette.accentMix;
  treeUniforms.uAtmoMix.value = atmoMix;
  treeUniforms.uAtmoTint.value.lerp(_c3.set(L.rimColor || "#ffd77a"), cRate);
  treeUniforms.uBeat.value = beatCur;

  const targetTreeOpacity = appState.treeStyle === "real" ? 0.11 : 1.0;
  treeUniforms.uTreeOpacity.value = lerp(treeUniforms.uTreeOpacity.value, targetTreeOpacity, cRate);

  if (ribbonUniforms) {
    const ribTarget = appState.ribbonCfg.useThemeColor !== false
      ? curPalette.ribbon
      : _c3.set(appState.ribbonCfg.color || "#ff9cd2");
    ribbonUniforms.uColor.value.lerp(ribTarget, cRate);
    ribbonUniforms.uAtmoMix.value = atmoMix;
    ribbonUniforms.uOpacity.value = clamp(appState.ribbonCfg.opacity ?? 0.58, 0.12, 1.0);
    ribbonUniforms.uTime.value = time;
    ribbonUniforms.uSpread.value = spreadCur;
    ribbonUniforms.uFade.value = fadeCur;
  }

  if (snowUniforms) {
    snowTime += dt * clamp(appState.snowSpeed ?? 1.0, 0.15, 3.5);
    snowUniforms.uTime.value = time;
    snowUniforms.uSnowTime.value = snowTime;
    snowUniforms.uAtmoMix.value = atmoMix;
    snowUniforms.uWind.value = appState.windStrength;
    snowUniforms.uSnowSize.value = clamp(appState.snowSize ?? 1.0, 0.35, 2.6);
    snowUniforms.uSnowDensity.value = clamp(appState.snowDensity ?? 1.0, 0.15, 2.0);
  }

  if (auroraUniforms) {
    auroraUniforms.uTime.value = time;
    auroraUniforms.uAtmoMix.value = atmoMix;
    auroraUniforms.uFade.value = fadeCur;
    auroraUniforms.uIntensity.value = Number(L.auroraIntensity ?? 0.95) * (1 + beatCur * 0.25);
  }
  if (auroraGroup) {
    auroraGroup.position.y = lerp(0, -17.5, atmoMix);
  }

  const rimTint = _c3.set(L.rimColor || "#ffd77a");
  ringMats.forEach((mat, i) => {
    const tc = target.rings[i % target.rings.length];
    curPalette.rings[i].lerp(tc, cRate);
    _c1.copy(curPalette.rings[i]).lerp(rimTint, atmoMix * 0.55);
    mat.color.copy(_c1);
  });

  if (atmoGroundDisc) {
    atmoGroundDisc.material.color.copy(rimTint);
    atmoGroundDisc.material.opacity = atmoMix * 0.48 * fadeCur;
  }
  if (atmoGroundHalo) {
    atmoGroundHalo.material.color.copy(_c1.copy(rimTint).lerp(new THREE.Color(0xffffff), 0.35));
    atmoGroundHalo.material.opacity = atmoMix * (0.42 + 0.08 * Math.sin(time * 1.4)) * fadeCur;
  }

  _c2.copy(curPalette.heart).lerp(rimTint, atmoMix * 0.25);
  heartPointsMat.color.copy(_c2);

  _c2.copy(curPalette.heartGlow).lerp(rimTint, atmoMix * 0.3);
  heartLight.color.copy(_c2);
  heartGlow.material.color.copy(_c2);
  heartAura.material.color.copy(_c2);

  // 动态绕树舞台彩灯
  if (orbitLightA && orbitLightB && L.orbitLights) {
    const ang = time * 0.55;
    orbitLightA.position.set(Math.cos(ang) * 7.5, 2.5 + Math.sin(time * 0.9) * 1.5, Math.sin(ang) * 7.5);
    orbitLightB.position.set(Math.cos(ang + Math.PI) * 7.5, 1.5 + Math.cos(time * 0.8) * 1.5, Math.sin(ang + Math.PI) * 7.5);
    orbitLightA.intensity = 2.4 + beatCur * 2.2;
    orbitLightB.intensity = 2.4 + beatCur * 2.2;
  }

  scene.background.copy(curPalette.bg);
  scene.fog.color.copy(curPalette.bg);
}

const burstEffects = [];
let pendingGiftModalTimer = 0;

function spawnGiftBurst(worldPos, boxColor = 0xc62828) {
  const count = 44;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = [];
  const baseC = new THREE.Color(boxColor);
  const goldC = new THREE.Color(0xffe198);
  const warmC = new THREE.Color(0xff9eb5);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = 0;
    positions[i * 3 + 1] = 0.08;
    positions[i * 3 + 2] = 0;
    const theta = rand(0, Math.PI * 2);
    const phi = rand(0.15, Math.PI * 0.68);
    const speed = rand(1.8, 4.4);
    velocities.push(
      Math.sin(phi) * Math.cos(theta) * speed,
      Math.cos(phi) * speed + 1.65,
      Math.sin(phi) * Math.sin(theta) * speed
    );
    const c = i % 3 === 0 ? goldC : (i % 3 === 1 ? baseC : warmC);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.24,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,232,175,0.68)", "rgba(255,180,100,0)"),
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.position.copy(worldPos);
  scene.add(points);
  burstEffects.push({ points, geo, mat, velocities, age: 0, life: 1.15 });
}

function updateBurstEffects(dt) {
  for (let i = burstEffects.length - 1; i >= 0; i--) {
    const fx = burstEffects[i];
    fx.age += dt;
    if (fx.age >= fx.life) {
      scene.remove(fx.points);
      fx.geo.dispose();
      fx.mat.dispose();
      burstEffects.splice(i, 1);
      continue;
    }
    const pos = fx.geo.getAttribute("position");
    const vels = fx.velocities;
    for (let j = 0; j < pos.count; j++) {
      const idx = j * 3;
      vels[idx] *= (1 - dt * 1.4);
      vels[idx + 1] -= dt * 4.2;
      vels[idx + 2] *= (1 - dt * 1.4);
      pos.array[idx] += vels[idx] * dt;
      pos.array[idx + 1] += vels[idx + 1] * dt;
      pos.array[idx + 2] += vels[idx + 2] * dt;
    }
    pos.needsUpdate = true;
    const p = fx.age / fx.life;
    fx.mat.opacity = clamp(1 - p * p, 0, 1);
    fx.mat.size = 0.24 * (1 + p * 0.45);
  }
}

function triggerGiftOpen(box) {
  if (!box) return;
  box.userData.hop = 1;
  box.userData.openTimer = 1.65;
  box.updateWorldMatrix(true, false);
  _v.set(0, (box.userData._h || 0.56) * 0.5, 0).applyMatrix4(box.matrixWorld);
  const colorHex = (GIFT_COLOR_MAP[box.userData._color] || GIFT_COLOR_MAP.crimson).box;
  spawnGiftBurst(_v, colorHex);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.getElapsedTime();
  const isAtmo = appState.experienceMode === "atmosphere";

  // 平滑节拍能量
  const targetBeat = audioState.playing ? clamp(audioState.beat || 0, 0, 1) : 0;
  beatCur += (targetBeat - beatCur) * (1 - Math.exp(-dt * 12));

  if (camTrans.active) {
    camTrans.elapsed += dt;
    const raw = clamp(camTrans.elapsed / camTrans.duration, 0, 1);
    const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    camera.position.lerpVectors(camTrans.fromPos, camTrans.toPos, e);
    controls.target.lerpVectors(camTrans.fromTarget, camTrans.toTarget, e);
    camera.lookAt(controls.target);
    if (raw >= 1) camTrans.active = false;
  }

  let targetSpread = 0;
  if (!isAtmo && gesture.handPresent) {
    if (gesture.mode === "open") targetSpread = smoothstep(0.32, 0.85, gesture.openness);
    else if (gesture.mode === "fist" || gesture.openness < 0.30) targetSpread = 0;
    else if (gesture.ok) targetSpread = 1;
    // 在点指/捏合鼠标模式下不散开粒子，便于精确点选树上照片与礼物！
  }
  spreadCur += (targetSpread - spreadCur) * (1 - Math.exp(-dt * 4.8));

  let fadeTarget = 1;
  if (!isAtmo && gesture.wishActive) fadeTarget = 0.06;
  fadeCur += (fadeTarget - fadeCur) * (1 - Math.exp(-dt * (gesture.wishActive ? 4.5 : 3.2)));

  // 只有在双手/五指散开模式下才缩放 treeRoot；双指缩放直接控制相机距离（和鼠标滚轮一致）
  const sTarget = (!isAtmo && gesture.handPresent && gesture.mode === "open") ? clamp(gesture.scale, 0.75, 1.45) : 1;
  scaleCur += (sTarget - scaleCur) * (1 - Math.exp(-dt * 4));
  treeRoot.scale.setScalar(scaleCur);

  spinCur += ((!isAtmo ? gesture.spin : 0) - spinCur) * (1 - Math.exp(-dt * 6));
  const spinBoost = (!isAtmo && gesture.ok) ? 0.5 : 0;

  if (isAtmo) {
    treeRoot.rotation.y += dt * ((Math.PI * 2) / 18);
    treePitch = 0;
  } else {
    let palmTurnY = 0;
    if (gesture.handPresent && gesture.mode === "open") {
      palmTurnY = gesture.palmDX * 5.2;
      treePitch = clamp(treePitch + gesture.palmDY * 2.8, -0.78, 0.78);
    }
    if (gesture.handPresent && gesture.mode === "fist") {
      treePitch *= Math.exp(-dt * 3.0);
    }
    treeRoot.rotation.y += dt * (0.06 + spreadCur * 0.12 + spinCur + spinBoost) + palmTurnY;
  }
  treePitchCur += (treePitch - treePitchCur) * (1 - Math.exp(-dt * 10));
  treeRoot.rotation.x = treePitchCur;
  treeRoot.position.y = Math.sin(time * 0.7) * 0.08;

  treeUniforms.uSpread.value = spreadCur;
  treeUniforms.uTime.value = time;
  treeUniforms.uFade.value = fadeCur;

  updateThemeAndAtmosphere(dt, time);

  // 真实松枝与彩球随散开度轻柔联动
  if (realTreeGroup && realTreeGroup.visible) {
    const sReal = 1 + spreadCur * 0.18;
    realTreeGroup.scale.setScalar(sReal);
  }
  if (ornamentsGroup && ornamentsGroup.visible) {
    for (const item of ornamentItems) {
      item.mesh.position.set(
        lerp(item.tx, item.sx, spreadCur),
        lerp(item.ty, item.sy, spreadCur),
        lerp(item.tz, item.sz, spreadCur)
      );
      if (item.isBulb) {
        const tw = 0.55 + 0.45 * Math.sin(time * 3.2 + item.phase) + beatCur * 0.35;
        item.mesh.material.color.setRGB(1.0 * tw, 0.88 * tw, 0.55 * tw);
      }
    }
  }

  ringGroup.children.forEach(r => {
    if (r.isPoints) {
      r.rotation.y += dt * r.userData.speed * (1 + spreadCur);
      r.material.opacity = (0.42 + spreadCur * 0.3 + atmoMix * 0.35 + beatCur * 0.12) * fadeCur;
    }
  });

  // 礼物盒（地面 + 树上随散开与悬停高亮 + 掀盖弹卡爆开）
  for (const box of giftMeshes.values()) {
    const gid = box.userData.giftId;
    const isHovered = hoveredObj.type === "gift" && hoveredObj.id === gid;
    const rec = appState.gifts.find(g => g.id === gid);
    const k = rec?.mount === "tree" ? spreadCur : spreadCur * 0.35;
    let hopOffset = 0;
    if (box.userData.hop > 0) {
      box.userData.hop = Math.max(0, box.userData.hop - dt * 2.4);
      hopOffset = Math.sin((1 - box.userData.hop) * Math.PI) * 0.52;
    }
    box.position.set(
      lerp(box.userData.tx, box.userData.sx, k),
      lerp(box.userData.ty, box.userData.sy, k) + hopOffset,
      lerp(box.userData.tz, box.userData.sz, k)
    );
    const baseS = (rec?.size ?? 1) / (box.userData._initSize || 1);
    const targetS = baseS * (isHovered ? 1.24 : 1.0);
    box.scale.setScalar(lerp(box.scale.x, targetS, 0.2));

    const { lidGroup, popCardGroup, miniJewel, _h = 0.56 } = box.userData;
    if (box.userData.openTimer > 0) {
      box.userData.openTimer = Math.max(0, box.userData.openTimer - dt);
      const elapsed = 1.65 - box.userData.openTimer;
      const openCurve = elapsed < 0.22
        ? (1 - Math.pow(1 - elapsed / 0.22, 3))
        : (box.userData.openTimer < 0.30 ? clamp(box.userData.openTimer / 0.30, 0, 1) : 1);
      if (lidGroup) {
        lidGroup.rotation.x = -1.78 * openCurve;
      }
      if (popCardGroup) {
        popCardGroup.visible = openCurve > 0.02;
        let popScale = openCurve;
        if (elapsed < 0.36) {
          const t = clamp(elapsed / 0.36, 0, 1);
          const u = t - 1;
          popScale = clamp(1 + 2.70158 * u * u * u + 1.70158 * u * u, 0.01, 1.32);
        } else if (box.userData.openTimer < 0.26) {
          popScale = clamp(box.userData.openTimer / 0.26, 0.01, 1);
        }
        popCardGroup.scale.setScalar(popScale);
        popCardGroup.position.y = lerp(_h * 0.2, _h * 1.18, openCurve) + Math.sin(time * 5.5) * 0.035;
        popCardGroup.rotation.z = Math.sin(time * 4.2) * 0.06;
      }
      if (miniJewel) {
        miniJewel.rotation.y += dt * 4.4;
        miniJewel.rotation.z = Math.sin(time * 6.0) * 0.14;
      }
    } else {
      if (lidGroup && Math.abs(lidGroup.rotation.x) > 0.001) lidGroup.rotation.x = 0;
      if (popCardGroup && popCardGroup.visible) {
        popCardGroup.visible = false;
        popCardGroup.scale.setScalar(0.01);
      }
    }
  }
  updateBurstEffects(dt);

  // 自定义扎的蝴蝶结/丝带环随散开动画
  for (const m of customRibbonMeshes.values()) {
    const k = spreadCur;
    m.position.set(
      lerp(m.userData.tx, m.userData.sx, k),
      lerp(m.userData.ty, m.userData.sy, k),
      lerp(m.userData.tz, m.userData.sz, k)
    );
    m.rotation.set(0, m.userData.rotY || 0, m.userData.tilt || 0);
  }

  // 树顶星 / 心形呼吸
  const pulse = 0.85 + 0.15 * Math.sin(time * 2.1) + beatCur * 0.3;
  if (starGroup.visible) {
    starLight.intensity = (2.8 + pulse * 1.2 + atmoMix * 1.2) * fadeCur;
    starGlow.material.opacity = (0.65 + pulse * 0.28 + atmoMix * 0.12) * fadeCur;
    starGlow.scale.setScalar(3.2 + pulse * 0.5 + atmoMix * 0.6);
    starGroup.rotation.y = time * 0.55;
  }
  if (heartGroup.visible) {
    heartLight.intensity = (2.8 + pulse * 1.2 + atmoMix * 1.1) * fadeCur;
    heartGlow.material.opacity = (0.6 + pulse * 0.3 + atmoMix * 0.12) * fadeCur;
    heartGlow.scale.setScalar(3.0 + pulse * 0.5 + atmoMix * 0.5);
    heartGroup.rotation.z = Math.sin(time * 0.5) * 0.06;
  }

  updatePhotos(time, fadeCur);
  if (!camTrans.active) controls.update();
  renderer.render(scene, camera);
}

/* ============================================================
   五·五、3D 拾取、手势鼠标控制（旋转/缩放/点击）与放置检测
   ============================================================ */
export function setHoveredObject(type, id) {
  hoveredObj.type = type || null;
  hoveredObj.id = id ?? null;
}

export function raycastAtScreen(clientX, clientY) {
  if (!booted) return null;
  _ndc.x = (clientX / window.innerWidth) * 2 - 1;
  _ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  _raycaster.setFromCamera(_ndc, camera);

  if (photoObjects.length > 0) {
    const photoHits = _raycaster.intersectObjects(photoObjects.map(o => o.plane), false);
    if (photoHits.length > 0) {
      const pid = photoHits[0].object.userData.photoId;
      const rec = photos.find(p => p.id === pid);
      if (rec) return { type: "photo", id: pid, label: `📷 点开照片：${rec.caption || "圣诞回忆"}`, rec };
    }
  }

  if (giftsGroup && giftsGroup.visible && giftMeshes.size > 0) {
    const giftHits = _raycaster.intersectObjects(giftsGroup.children, true);
    if (giftHits.length > 0) {
      const gid = giftHits[0].object.userData.giftId;
      return { type: "gift", id: gid, label: "🎁 拆开礼物盒" };
    }
  }
  return null;
}

export function clickAtScreen(clientX, clientY) {
  if (!booted) return false;
  _ndc.x = (clientX / window.innerWidth) * 2 - 1;
  _ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  _raycaster.setFromCamera(_ndc, camera);

  // 1) 点击放置礼物盒（优先检测是否点在树身上 -> 挂在树上！否则点地面 -> 放树下！）
  if (appState.placeMode === "gift") {
    const treeHits = _raycaster.intersectObject(treeHitCone, false);
    if (treeHits.length > 0) {
      const localPt = treeRoot.worldToLocal(treeHits[0].point.clone());
      const t = clamp((localPt.y - TREE_BOTTOM) / TREE_H, 0.06, 0.90);
      const angle = Math.atan2(localPt.z, localPt.x);
      bus.emit("place:gift-at", { mount: "tree", t: Number(t.toFixed(2)), angle: Number(angle.toFixed(2)) });
      return true;
    }
    const groundHits = _raycaster.intersectObject(groundHitPlane, false);
    if (groundHits.length > 0) {
      const localPt = treeRoot.worldToLocal(groundHits[0].point.clone());
      bus.emit("place:gift-at", { mount: "ground", x: Number(localPt.x.toFixed(2)), z: Number(localPt.z.toFixed(2)) });
      return true;
    }
    return false;
  }

  // 2) 点击放置照片到树身
  if (appState.placeMode === "photo") {
    const hits = _raycaster.intersectObject(treeHitCone, false);
    if (hits.length > 0) {
      const localPt = treeRoot.worldToLocal(hits[0].point.clone());
      const t = clamp((localPt.y - TREE_BOTTOM) / TREE_H, 0.08, 0.92);
      const angle = Math.atan2(localPt.z, localPt.x);
      bus.emit("place:photo-at", { t: Number(t.toFixed(2)), angle: Number(angle.toFixed(2)) });
      return true;
    }
    return false;
  }

  // 3) 点击树身扎彩带 / 蝴蝶结
  if (appState.placeMode === "ribbon") {
    const hits = _raycaster.intersectObject(treeHitCone, false);
    if (hits.length > 0) {
      const localPt = treeRoot.worldToLocal(hits[0].point.clone());
      const t = clamp((localPt.y - TREE_BOTTOM) / TREE_H, 0.06, 0.92);
      const angle = Math.atan2(localPt.z, localPt.x);
      bus.emit("place:ribbon-at", { t: Number(t.toFixed(2)), angle: Number(angle.toFixed(2)) });
      return true;
    }
    return false;
  }

  // 4) 点击照片或礼物
  const hit = raycastAtScreen(clientX, clientY);
  if (hit?.type === "photo") {
    appState.selectedPhotoId = hit.id;
    bus.emit("photo:clicked", hit.rec);
    return true;
  }
  if (hit?.type === "gift") {
    const box = giftMeshes.get(hit.id);
    if (box) triggerGiftOpen(box);
    appState.selectedGiftId = hit.id;
    clearTimeout(pendingGiftModalTimer);
    pendingGiftModalTimer = setTimeout(() => {
      bus.emit("gift:clicked", { id: hit.id });
    }, 360);
    return true;
  }
  return false;
}

/** 手势替代鼠标左键拖拽旋转视角 */
export function rotateCameraByHand(dxNorm, dyNorm) {
  if (!booted || camTrans.active) return;
  _v.copy(camera.position).sub(controls.target);
  _spherical.setFromVector3(_v);
  _spherical.theta -= dxNorm * Math.PI * 2.1;
  _spherical.phi = clamp(_spherical.phi - dyNorm * Math.PI * 1.4, controls.minPolarAngle, controls.maxPolarAngle);
  _spherical.makeSafe();
  _v.setFromSpherical(_spherical);
  camera.position.copy(controls.target).add(_v);
  camera.lookAt(controls.target);
}

/** 手势替代鼠标滚轮缩放视角 */
export function zoomCameraByHand(delta) {
  if (!booted || camTrans.active) return;
  _v.copy(camera.position).sub(controls.target);
  const dist = _v.length();
  const nextDist = clamp(dist * Math.exp(-delta), controls.minDistance, controls.maxDistance);
  _v.setLength(nextDist);
  camera.position.copy(controls.target).add(_v);
  camera.lookAt(controls.target);
}

function setupSceneClick() {
  const canvas = renderer.domElement;
  let downX = 0, downY = 0;

  canvas.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!booted) return;
    if (appState.placeMode) {
      canvas.style.cursor = "crosshair";
      return;
    }
    const hit = raycastAtScreen(e.clientX, e.clientY);
    if (hit) {
      setHoveredObject(hit.type, hit.id);
      canvas.style.cursor = "pointer";
    } else {
      setHoveredObject(null, null);
      canvas.style.cursor = "";
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    clickAtScreen(e.clientX, e.clientY);
  });
}

/* ============================================================
   六、启动
   ============================================================ */
export function bootScene() {
  if (booted) return;
  booted = true;

  const canvas = document.getElementById("scene-canvas");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  scene = new THREE.Scene();
  scene.background = curPalette.bg.clone();
  scene.fog = new THREE.FogExp2(curPalette.bg.getHex(), 0.0045);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);
  camera.position.copy(INTERACTIVE_DEFAULT_POS);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 6.5;
  controls.maxDistance = 42;
  controls.minPolarAngle = 0.04;
  controls.maxPolarAngle = Math.PI - 0.04;
  controls.target.copy(INTERACTIVE_DEFAULT_TARGET);

  ambientLight = new THREE.AmbientLight(0x9cc5ff, 0.72);
  hemiLight = new THREE.HemisphereLight(0xe6f6ff, 0x08131d, 0.85);
  keyLight = new THREE.DirectionalLight(0xe6f6ff, 1.15);
  keyLight.position.set(6, 10, 10);
  rimLight = new THREE.DirectionalLight(0x34d399, 1.0);
  rimLight.position.set(-8, 6, -9);
  orbitLightA = new THREE.PointLight(0x34d399, 2.4, 24, 1.5);
  orbitLightB = new THREE.PointLight(0x60a5fa, 2.4, 24, 1.5);
  scene.add(ambientLight, hemiLight, keyLight, rimLight, orbitLightA, orbitLightB);

  clock = new THREE.Clock();

  treeStage = new THREE.Group();
  applyTreeStageTransform();
  scene.add(treeStage);

  treeRoot = new THREE.Group();
  treeStage.add(treeRoot);

  // 隐形拾取辅助体（供点击放置礼物盒、照片、彩带使用）
  treeHitCone = new THREE.Mesh(
    new THREE.ConeGeometry(TREE_R * 1.1, TREE_H, 24, 1, false),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  treeHitCone.position.y = TREE_BOTTOM + TREE_H / 2;
  treeRoot.add(treeHitCone);

  groundHitPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
  );
  groundHitPlane.rotation.x = -Math.PI / 2;
  groundHitPlane.position.y = GROUND_Y;
  treeRoot.add(groundHitPlane);

  buildStars();
  buildAuroraCurtain();
  buildSnow();
  buildTreeParticles();
  buildRealTreeMeshes();
  buildOrnaments();
  buildTrunkAndRoots();
  buildGroundRings();
  buildRibbon();

  customRibbonsGroup = new THREE.Group();
  treeRoot.add(customRibbonsGroup);
  syncCustomRibbonsFromState();

  giftsGroup = new THREE.Group();
  treeRoot.add(giftsGroup);
  syncGiftsFromState();

  buildToppers();

  photos.forEach(createPhotoObject);
  setupSceneClick();
  applyLightingSettings();

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (treeUniforms) treeUniforms.uDpr.value = dpr;
    if (snowUniforms) snowUniforms.uDpr.value = dpr;
  });

  animate();
  bus.emit("scene:ready");
  console.log("✅ 升级版圣诞树场景就绪");
}
