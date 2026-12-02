// ============================================================
// main.js — Three.js 交互圣诞树
// 层级松枝树形 + 真实松枝/树干树根 + 广域风雪飘摇 + 螺旋银河光盘 + 全维度 DIY 定位
// ============================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { gesture, photos, appState, bus, nextPhotoId, nextGiftId } from "./store.js";

console.log("✅ main.js loaded");

export let scene, camera, renderer, controls;

let booted = false;
let clock;
let treeStage;     // 控制整棵树的自定义位置 X/Y 与整体缩放
let treeRoot;      // 控制旋转与手势缩放
let treePoints, treeUniforms;
let realTreeGroup; // 真实松树 3D 松枝层
let trunkGroup;    // 树干与树根
let ringGroup, ringMats = [];
let starGroup, starLight, starGlow, starAura, starMat;
let heartGroup, heartPointsMat, heartLight, heartGlow, heartAura;
let ribbonMesh, ribbonUniforms;
let snowPoints, snowUniforms;
let atmoGroundDisc, atmoGroundHalo;
let giftsGroup;
let giftMeshes = new Map();
let photoObjects = [];
let treeHitCone, groundHitPlane;

const _v = new THREE.Vector3();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);

/* ============================================================
   零、主题配色系统（GPU Uniform ~0.5s 平滑渐变）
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
    bg: new THREE.Color(0x030a07),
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
    ribbon: new THREE.Color(0xffe18e),
    bg: new THREE.Color(0x09050b),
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
    bg: new THREE.Color(0x030a10),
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
    bottom,
    mid,
    top,
    accent: glow.clone(),
    accentMix: 0.65,
    rings: [glow.clone(), ringSoft.clone(), glow.clone(), ringSoft.clone()],
    heart,
    heartGlow: glow.clone(),
    ribbon: glow.clone(),
    bg: new THREE.Color(0x04080e),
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
  bg: THEMES.classic.bg.clone(),
};

const GOLD_ATMO = new THREE.Color(0xffd77a);
const GOLD_ATMO_WARM = new THREE.Color(0xffb95c);

/* ============================================================
   一、程序化贴图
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
const TREE_BOTTOM = -4.1;     // 底部留出 -4.1 ~ -5.2 给树干与树根
const GROUND_Y = -5.2;
const TREE_R = 4.6;

function baseConeRadius(t) { return TREE_R * Math.pow(Math.max(0, 1 - t), 0.88); }

/** 带 8 层松枝裙摆与枝叶波浪的圣诞树外轮廓半径 */
function tieredTreeRadius(t, angle) {
  const tiers = 8;
  const scaled = t * tiers;
  const tierIdx = Math.floor(scaled);
  const local = scaled - tierIdx; // 0=枝层下沿外扩，1=上沿内收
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
  const r = rand(5.5, 13);
  return {
    x: Math.sin(phi) * Math.cos(theta) * r,
    y: Math.cos(phi) * r * 0.7 + rand(-1, 1),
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
      r = baseConeRadius(lt) * (0.94 + 0.1 * Math.random());
      return { x: Math.cos(angle) * r, y: TREE_BOTTOM + lt * TREE_H + rand(-0.08, 0.08), z: Math.sin(angle) * r, t: lt };
    } else {
      angle = Math.random() * Math.PI * 2;
      r = baseR * Math.sqrt(Math.random());
    }
    return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H + rand(-0.06, 0.06), z: Math.sin(angle) * r, t };
  }

  // 层级松枝树 / 真实松树粒子分布：突出 8 层松枝下垂裙摆 + 外缘垂枝 + 枝叶间隙
  const tiers = 8;
  const angle = Math.random() * Math.PI * 2;
  let r;
  let y = TREE_BOTTOM + t * TREE_H;
  if (rnd < 0.74) {
    // 枝层外缘浓密松针（呈明显圣诞树锯齿层轮廓）
    const tierIdx = Math.min(tiers - 1, Math.floor(t * tiers));
    const local = (t * tiers) - tierIdx;
    const outerR = tieredTreeRadius(t, angle);
    r = outerR * (0.82 + 0.24 * Math.random());
    // 枝梢微微下垂，塑造真实松枝弧度
    y -= (1 - local) * 0.18 + rand(-0.06, 0.06);
  } else if (rnd < 0.9) {
    // 螺旋彩灯点缀粒子
    const turns = 6.0;
    const spAngle = t * turns * Math.PI * 2 + (i % 4) * (Math.PI / 2) + rand(-0.1, 0.1);
    r = tieredTreeRadius(t, spAngle) * 1.03;
    return { x: Math.cos(spAngle) * r, y: y + rand(-0.04, 0.04), z: Math.sin(spAngle) * r, t };
  } else {
    // 内部枝干填充
    r = tieredTreeRadius(t, angle) * Math.sqrt(Math.random()) * 0.85;
  }
  return { x: Math.cos(angle) * r, y, z: Math.sin(angle) * r, t };
}

/* ============================================================
   三、发光粒子系统（GPU 插值 + 实时重塑树形）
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
  uniform float uAtmoMix;
  uniform float uAccentMix;
  uniform vec3 uColorBottom;
  uniform vec3 uColorMid;
  uniform vec3 uColorTop;
  uniform vec3 uColorAccent;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = mix(aTree, aScatter, uSpread);
    float w = uSpread * 0.5;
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
    col = mix(col, mix(col, vec3(1.0, 0.85, 0.52), 0.32), uAtmoMix);

    vColor = clamp(col, 0.0, 1.3);
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 2.0);
    vAlpha = twinkle * uFade * (1.0 + uAtmoMix * 0.14);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float ornamentBoost = 1.0 + ornamentMask * 0.48;
    float tipTaper = mix(1.0, 0.62, smoothstep(0.72, 1.0, t));
    vAlpha *= mix(1.0, 0.68, smoothstep(0.78, 1.0, t));
    gl_PointSize = aSize * tipTaper * ornamentBoost * uDpr * (68.0 / max(-mv.z, 0.1)) * (1.0 - 0.25 * uSpread);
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
    uAtmoMix: { value: 0 },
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

/** 切换树形时毫秒级更新粒子位置 */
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

  if (realTreeGroup) realTreeGroup.visible = style === "real";
  // 粒子在真实松树模式下稍降透明度，与实体松枝自然融合
  treeUniforms.uAccentMix.value = style === "real" ? 1.0 : curPalette.accentMix;
  rebuildRibbon();
  photoObjects.forEach(o => updatePhotoTransform(o));
}

/** 真实松树 3D 分层松枝体（在"真实松树"风格下激活） */
function buildRealTreeMeshes() {
  realTreeGroup = new THREE.Group();
  const layers = 8;
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0x134a2b,
    emissive: 0x062112,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });

  for (let i = 0; i < layers; i++) {
    const tBot = i / layers;
    const tTop = (i + 1.25) / layers;
    const yBot = TREE_BOTTOM + tBot * TREE_H;
    const yTop = TREE_BOTTOM + Math.min(1.01, tTop) * TREE_H;
    const h = Math.max(0.9, yTop - yBot);
    const r = baseConeRadius(tBot) * 1.06;

    const geo = new THREE.ConeGeometry(r, h, 24, 3, false);
    // 给松枝底部边缘加入自然的锯齿波浪起伏
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const vx = pos.getX(k), vy = pos.getY(k), vz = pos.getZ(k);
      const rad = Math.hypot(vx, vz);
      if (rad > 0.05) {
        const ang = Math.atan2(vz, vx);
        const wave = 1 + 0.14 * Math.sin(ang * 9 + i * 1.4) + 0.07 * Math.cos(ang * 5);
        pos.setX(k, vx * wave);
        pos.setZ(k, vz * wave);
        if (vy < -h * 0.25) pos.setY(k, vy - 0.12 * Math.abs(Math.sin(ang * 9)));
      }
    }
    geo.computeVertexNormals();
    const cone = new THREE.Mesh(geo, pineMat);
    cone.position.y = yBot + h * 0.5;
    realTreeGroup.add(cone);
  }
  realTreeGroup.visible = appState.treeStyle === "real";
  treeRoot.add(realTreeGroup);
}

/** 树干与树根（增强圣诞树接地感与真实轮廓） */
function buildTrunkAndRoots() {
  trunkGroup = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3820,
    emissive: 0x1e0f05,
    roughness: 0.9,
    metalness: 0.04,
  });

  // 主树干（位于底层松枝之下，避免穿过半透明粒子内部）
  const trunkH = TREE_BOTTOM - GROUND_Y + 0.15;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, trunkH, 16), barkMat);
  trunk.position.y = GROUND_Y + trunkH / 2;
  trunkGroup.add(trunk);

  // 5 条柔和贴地的树根
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.3;
    const rootGeo = new THREE.CylinderGeometry(0.05, 0.16, 0.85, 10);
    const rootMesh = new THREE.Mesh(rootGeo, barkMat);
    rootMesh.position.set(Math.cos(ang) * 0.38, GROUND_Y + 0.1, Math.sin(ang) * 0.38);
    rootMesh.rotation.order = "YXZ";
    rootMesh.rotation.y = -ang + Math.PI / 2;
    rootMesh.rotation.x = Math.PI * 0.43;
    trunkGroup.add(rootMesh);
  }

  // 树干周围点缀暖琥珀星尘粒子，融入整体发光质感
  const pts = [];
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = rand(GROUND_Y, TREE_BOTTOM + 0.18);
    const r = lerp(0.62, 0.34, clamp((y - GROUND_Y) / trunkH)) + rand(-0.05, 0.08);
    pts.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  trunkGroup.add(new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0xdca56a,
    size: 0.11,
    map: radialTexture("rgba(255,235,200,0.9)", "rgba(210,145,80,0.35)", "rgba(150,90,40,0)"),
    transparent: true,
    opacity: 0.65,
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

/** 广域金色银河螺旋地面光盘（从 45° 斜俯视时呈现出参考视频般的璀璨漩涡星海） */
function buildGroundRings() {
  ringGroup = new THREE.Group();
  ringMats = [];

  // 1) 4 层紧致内环 + 宽广螺旋星海光盘（总计 ~7000 粒子，外延至 r=16.5）
  const bands = [
    { count: 1200, rMin: 1.8, rMax: 4.8, speed: 0.04, size: 0.21, spiral: 2.0 },
    { count: 1800, rMin: 4.5, rMax: 8.6, speed: -0.025, size: 0.23, spiral: 3.5 },
    { count: 2400, rMin: 8.0, rMax: 13.0, speed: 0.018, size: 0.24, spiral: 4.5 },
    { count: 2400, rMin: 12.0, rMax: 17.5, speed: -0.012, size: 0.25, spiral: 5.5 },
  ];

  const glowTex = radialTexture("rgba(255,255,255,0.95)", "rgba(255,235,195,0.4)", "rgba(255,210,130,0)");
  bands.forEach((b, ri) => {
    const pos = new Float32Array(b.count * 3);
    for (let i = 0; i < b.count; i++) {
      const u = Math.random();
      const r = lerp(b.rMin, b.rMax, u);
      // 螺旋星臂 + 轻微扩散，形成银河波纹质感
      const arm = (i % 5) * (Math.PI * 2 / 5);
      const angle = arm + r * 0.42 + rand(-0.42, 0.42);
      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = GROUND_Y + rand(-0.06, 0.06);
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

  // 氛围模式金色地面大光盘
  const discTex = radialTexture("rgba(255,236,178,0.85)", "rgba(255,204,108,0.32)", "rgba(255,170,60,0)");
  atmoGroundDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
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

  const haloTex = radialTexture("rgba(255,248,216,0.9)", "rgba(255,212,118,0.35)", "rgba(255,180,80,0)");
  atmoGroundHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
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

/** 树顶装饰：五角星 & 发光心形（可自由切换） */
function buildToppers() {
  const topY = TREE_BOTTOM + TREE_H + 0.65;

  // 1. 立体发光五角星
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

  // 2. 发光心形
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
  const N = 1600;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const warm = new THREE.Color(0xffd9b8), cool = new THREE.Color(0xbfe0ff), white = new THREE.Color(0xffffff);
  for (let i = 0; i < N; i++) {
    const r = rand(38, 105), th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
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
    size: 0.62, vertexColors: true, transparent: true, opacity: 0.78,
    sizeAttenuation: true, depthWrite: false, blending: THREE.AdditiveBlending,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0.25)", "rgba(255,255,255,0)"),
  })));
}

/** 广域风雪飘摇粒子（斜风吹雪 + 前景景深大雪花光斑 + 暖金星尘） */
function buildSnow() {
  const N = 4200;
  const start = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  const speeds = new Float32Array(N);
  const phases = new Float32Array(N);
  const tints = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    start[i * 3] = rand(-34, 34);
    start[i * 3 + 1] = rand(-10, 26);
    start[i * 3 + 2] = rand(-34, 34);
    const r = Math.random();
    // 8% 前景柔焦大光斑 + 26% 飘摇雪片 + 66% 漫天细雪星尘
    sizes[i] = r < 0.08 ? rand(6.0, 9.5) : r < 0.34 ? rand(3.0, 5.0) : rand(1.5, 2.8);
    speeds[i] = rand(0.85, 1.95);
    phases[i] = rand(0, Math.PI * 2);
    tints[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(start, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aTint", new THREE.BufferAttribute(tints, 1));

  snowUniforms = {
    uTime: { value: 0 },
    uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uAtmoMix: { value: 0 },
    uWind: { value: appState.windStrength },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aTint;
      uniform float uTime;
      uniform float uDpr;
      uniform float uAtmoMix;
      uniform float uWind;
      varying float vAlpha;
      varying float vTint;
      varying float vBokeh;
      void main() {
        vec3 p = position;
        float wind = uWind * (0.8 + 0.7 * uAtmoMix);
        float tx = position.x + uTime * aSpeed * 2.6 * wind + sin(uTime * 0.85 + aPhase) * (1.3 + wind * 0.9);
        float tz = position.z + uTime * aSpeed * 0.95 * wind + cos(uTime * 0.7 + aPhase * 1.3) * (1.1 + wind * 0.6);
        float ty = position.y - uTime * aSpeed * (1.35 + 0.45 * wind);

        p.x = mod(tx + 34.0, 68.0) - 34.0;
        p.z = mod(tz + 34.0, 68.0) - 34.0;
        p.y = mod(ty + 10.0, 36.0) - 10.0;

        float edgeY = smoothstep(-10.0, -6.5, p.y) * (1.0 - smoothstep(20.0, 26.0, p.y));
        float edgeXZ = (1.0 - smoothstep(27.0, 34.0, abs(p.x))) * (1.0 - smoothstep(27.0, 34.0, abs(p.z)));
        float isBig = step(5.5, aSize);
        vBokeh = isBig;
        vAlpha = edgeY * edgeXZ * (0.68 + 0.32 * uAtmoMix) * (isBig > 0.5 ? 0.38 : 0.95) * (0.72 + 0.28 * sin(uTime * 2.1 + aPhase));
        vTint = aTint;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (1.0 + uAtmoMix * 0.35) * uDpr * (108.0 / max(-mv.z, 0.1));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uAtmoMix;
      varying float vAlpha;
      varying float vTint;
      varying float vBokeh;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float soft = vBokeh > 0.5
          ? pow(1.0 - smoothstep(0.0, 0.5, d), 1.6)
          : ((1.0 - smoothstep(0.0, 0.28, d)) * 0.85 + pow(1.0 - smoothstep(0.0, 0.5, d), 1.3) * 0.72);
        vec3 white = vec3(0.98, 0.99, 1.0);
        vec3 gold = vec3(1.0, 0.88, 0.58);
        vec3 col = mix(white, gold, vTint * (0.32 + 0.54 * uAtmoMix));
        gl_FragColor = vec4(col, soft * clamp(vAlpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  snowPoints = new THREE.Points(geo, mat);
  snowPoints.frustumCulled = false;
  scene.add(snowPoints);
}

/* ============================================================
   三·五、发光螺旋彩带（支持位置/圈数/贴合/宽度实时 DIY 重建）
   ============================================================ */
function buildRibbonGeometry() {
  const cfg = appState.ribbonCfg;
  const SEGMENTS = 320;
  const startT = clamp(Math.min(cfg.startT, cfg.endT - 0.08), 0.01, 0.9);
  const endT = clamp(Math.max(cfg.endT, startT + 0.08), 0.1, 0.98);
  const turns = clamp(cfg.turns, 1.5, 10);
  const offset = clamp(cfg.offset, -0.3, 1.5);
  const widthMul = clamp(cfg.width, 0.4, 2.5);

  const posTree = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const posScatter = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const normals = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const uvs = new Float32Array((SEGMENTS + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= SEGMENTS; i++) {
    const u = i / SEGMENTS;
    const t = lerp(startT, endT, u);
    const angle = t * turns * Math.PI * 2;
    const r = baseConeRadius(t) * (appState.treeStyle === "spiral" ? 1.0 : 1.08) + offset;
    const cx = Math.cos(angle) * r;
    const cy = TREE_BOTTOM + t * TREE_H;
    const cz = Math.sin(angle) * r;

    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    const halfW = lerp(0.16, 0.075, u) * widthMul;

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
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float edge = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float core = pow(clamp(edge, 0.0, 1.0), 1.6);
        float rim = smoothstep(0.0, 0.35, edge);
        float ends = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
        float shimmer = 0.78 + 0.22 * sin(vUv.x * 38.0 - uTime * 3.5);
        vec3 goldCol = mix(uColor, vec3(1.0, 0.92, 0.68), 0.35 + uAtmoMix * 0.25);
        vec3 lit = mix(goldCol, vec3(1.0, 0.98, 0.92), core * 0.55);
        float alpha = (core * 0.76 + rim * 0.34) * ends * shimmer * uFade * (1.0 - 0.55 * uSpread);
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

/* ============================================================
   三·六、自定义礼物盒（默认 0 个，支持自由添加、指定坐标放置、编辑与删除）
   ============================================================ */
const GIFT_COLOR_MAP = {
  red: 0xc93045,
  green: 0x1e7d55,
  gold: 0xe2b34c,
  blue: 0x3574cf,
};

function createGiftMesh(rec) {
  const boxGroup = new THREE.Group();
  const hex = GIFT_COLOR_MAP[rec.color] ?? GIFT_COLOR_MAP.red;
  const s = clamp(rec.size ?? 1, 0.5, 2.0);
  const w = 0.78 * s, h = 0.66 * s, d = 0.78 * s;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: new THREE.Color(hex).multiplyScalar(0.18),
    roughness: 0.4,
    metalness: 0.15,
  });
  const ribbonGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffdf8a,
    emissive: 0x5c3e0c,
    emissiveIntensity: 0.55,
    roughness: 0.26,
    metalness: 0.65,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.y = h / 2;
  body.userData.giftId = rec.id;

  const lidH = h * 0.2;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, lidH, d * 1.05), bodyMat);
  lid.position.y = h - lidH * 0.28;
  lid.userData.giftId = rec.id;

  const bandW = Math.min(w, d) * 0.17;
  const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, h + lidH * 0.28, bandW), ribbonGoldMat);
  ribbonX.position.y = (h + lidH * 0.12) / 2;
  ribbonX.userData.giftId = rec.id;

  const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(bandW, h + lidH * 0.28, d * 1.07), ribbonGoldMat);
  ribbonZ.position.y = (h + lidH * 0.12) / 2;
  ribbonZ.userData.giftId = rec.id;

  const bowY = h + lidH * 0.24;
  const loopGeo = new THREE.TorusGeometry(bandW * 1.15, bandW * 0.28, 10, 20);
  const loopL = new THREE.Mesh(loopGeo, ribbonGoldMat);
  loopL.position.set(-bandW * 0.95, bowY + bandW * 0.55, 0);
  loopL.rotation.set(0.35, 0.2, 0.55);
  loopL.scale.set(1.15, 0.72, 1);
  loopL.userData.giftId = rec.id;

  const loopR = new THREE.Mesh(loopGeo, ribbonGoldMat);
  loopR.position.set(bandW * 0.95, bowY + bandW * 0.55, 0);
  loopR.rotation.set(-0.35, -0.2, -0.55);
  loopR.scale.set(1.15, 0.72, 1);
  loopR.userData.giftId = rec.id;

  const knot = new THREE.Mesh(new THREE.SphereGeometry(bandW * 0.55, 12, 12), ribbonGoldMat);
  knot.position.set(0, bowY + bandW * 0.35, 0);
  knot.userData.giftId = rec.id;

  boxGroup.add(body, lid, ribbonX, ribbonZ, loopL, loopR, knot);
  boxGroup.position.set(rec.x, GROUND_Y, rec.z);
  boxGroup.rotation.y = rec.rotY ?? 0;
  boxGroup.userData = { giftId: rec.id, baseY: GROUND_Y, hop: 1 };
  return boxGroup;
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
    if (!mesh) {
      mesh = createGiftMesh(rec);
      giftsGroup.add(mesh);
      giftMeshes.set(rec.id, mesh);
    } else {
      mesh.position.set(rec.x, GROUND_Y, rec.z);
      mesh.rotation.y = rec.rotY ?? 0;
      mesh.scale.setScalar(clamp(rec.size ?? 1, 0.5, 2.0) / (mesh.userData._initSize || 1));
    }
  }
  giftsGroup.visible = !!appState.giftsVisible;
}

export function addGift(opts = {}) {
  const keys = Object.keys(GIFT_COLOR_MAP);
  const color = opts.color && opts.color !== "random" ? opts.color : keys[Math.floor(Math.random() * keys.length)];
  const angle = rand(0, Math.PI * 2);
  const radius = rand(2.2, 4.6);
  const rec = {
    id: nextGiftId(),
    x: typeof opts.x === "number" ? clamp(opts.x, -9, 9) : Number((Math.cos(angle) * radius).toFixed(2)),
    z: typeof opts.z === "number" ? clamp(opts.z, -9, 9) : Number((Math.sin(angle) * radius).toFixed(2)),
    size: typeof opts.size === "number" ? clamp(opts.size, 0.5, 2.0) : Number(rand(0.8, 1.25).toFixed(2)),
    rotY: typeof opts.rotY === "number" ? opts.rotY : Number(rand(0, Math.PI * 2).toFixed(2)),
    color,
  };
  appState.gifts.push(rec);
  appState.selectedGiftId = rec.id;
  if (booted) {
    const mesh = createGiftMesh(rec);
    mesh.userData._initSize = rec.size;
    giftsGroup.add(mesh);
    giftMeshes.set(rec.id, mesh);
    giftsGroup.visible = !!appState.giftsVisible;
  }
  bus.emit("gifts:changed");
  return rec;
}

export function updateGiftPosition(id, patch) {
  const rec = appState.gifts.find(g => g.id === id);
  if (!rec) return;
  Object.assign(rec, patch);
  const mesh = giftMeshes.get(id);
  if (mesh) {
    mesh.position.x = rec.x;
    mesh.position.z = rec.z;
    mesh.rotation.y = rec.rotY;
    const baseS = mesh.userData._initSize || rec.size || 1;
    mesh.scale.setScalar(clamp(rec.size, 0.5, 2.0) / baseS);
  }
  bus.emit("gifts:changed");
}

export function removeGift(id) {
  const idx = appState.gifts.findIndex(g => g.id === id);
  if (idx >= 0) appState.gifts.splice(idx, 1);
  const mesh = giftMeshes.get(id);
  if (mesh) {
    giftsGroup.remove(mesh);
    giftMeshes.delete(id);
  }
  if (appState.selectedGiftId === id) {
    appState.selectedGiftId = appState.gifts[0]?.id ?? null;
  }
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
   四、照片（支持高度/角度/外距/大小 DIY 与点击树身放置）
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
  const glowTex = radialTexture("rgba(255,240,220,0.9)", "rgba(255,200,150,0.35)", "rgba(255,170,110,0)");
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
   四·五、氛围模式相机切换（斜 45° 俯视 + 银河星海光盘 + 风雪飘摇）
   ============================================================ */
const INTERACTIVE_DEFAULT_POS = new THREE.Vector3(0, 1.2, 20.5);
const INTERACTIVE_DEFAULT_TARGET = new THREE.Vector3(0, 0.2, 0);
// 约 42-45° 斜上方俯视，树在中心偏下，周围展开宽广的漩涡星海与斜飘风雪
const ATMO_POS = new THREE.Vector3(3.4, 15.6, 17.8);
const ATMO_TARGET = new THREE.Vector3(0, 0.4, 0);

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
  treeStage.scale.setScalar(clamp(appState.treeScale, 0.5, 1.8));
}

/* ============================================================
   五、主循环
   ============================================================ */
let spreadCur = 0;
let scaleCur = 1;
let spinCur = 0;
let fadeCur = 1;
let treePitch = 0;
let treePitchCur = 0;

function updatePhotos(time, fade = 1) {
  for (const o of photoObjects) {
    let s = 1, ry = 0, rz = 0, oy = 0, opa = 1;
    if (o.enterStart >= 0) {
      const p = clamp((time - o.enterStart) / o.enterDur);
      const st = ENTRANCES[o.style](p);
      s = st.s; ry = st.ry; rz = st.rz; oy = st.y; opa = st.o;
      if (p >= 1) o.enterStart = -1;
    }
    o.highlight += (o.highlightTarget - o.highlight) * 0.12;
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
    o.halo.material.opacity = ((0.26 + 0.12 * Math.sin(time * 1.8 + o.phase)) * opa + o.highlight * 0.45) * fade;
  }
}

function updateThemeAndAtmosphere(dt, time) {
  const isAtmo = appState.experienceMode === "atmosphere";
  atmoMix += ((isAtmo ? 1 : 0) - atmoMix) * (1 - Math.exp(-dt * 4.5));

  const target = getTargetPalette();
  const cRate = 1 - Math.exp(-dt * 7.5);

  curPalette.bottom.lerp(target.bottom, cRate);
  curPalette.mid.lerp(target.mid, cRate);
  curPalette.top.lerp(target.top, cRate);
  curPalette.accent.lerp(target.accent, cRate);
  curPalette.accentMix = lerp(curPalette.accentMix, target.accentMix, cRate);
  curPalette.heart.lerp(target.heart, cRate);
  curPalette.heartGlow.lerp(target.heartGlow, cRate);
  curPalette.ribbon.lerp(target.ribbon, cRate);
  curPalette.bg.lerp(target.bg, cRate);

  treeUniforms.uColorBottom.value.copy(curPalette.bottom);
  treeUniforms.uColorMid.value.copy(curPalette.mid);
  treeUniforms.uColorTop.value.copy(curPalette.top);
  treeUniforms.uColorAccent.value.copy(curPalette.accent);
  treeUniforms.uAccentMix.value = appState.treeStyle === "real" ? 0.95 : curPalette.accentMix;
  treeUniforms.uAtmoMix.value = atmoMix;

  if (ribbonUniforms) {
    ribbonUniforms.uColor.value.copy(curPalette.ribbon);
    ribbonUniforms.uAtmoMix.value = atmoMix;
    ribbonUniforms.uTime.value = time;
    ribbonUniforms.uSpread.value = spreadCur;
    ribbonUniforms.uFade.value = fadeCur;
  }

  if (snowUniforms) {
    snowUniforms.uTime.value = time;
    snowUniforms.uAtmoMix.value = atmoMix;
    snowUniforms.uWind.value = appState.windStrength;
  }

  ringMats.forEach((mat, i) => {
    const tc = target.rings[i % target.rings.length];
    curPalette.rings[i].lerp(tc, cRate);
    _c1.copy(curPalette.rings[i]).lerp(i % 2 === 0 ? GOLD_ATMO : GOLD_ATMO_WARM, atmoMix * 0.88);
    mat.color.copy(_c1);
  });

  if (atmoGroundDisc) atmoGroundDisc.material.opacity = atmoMix * 0.56 * fadeCur;
  if (atmoGroundHalo) atmoGroundHalo.material.opacity = atmoMix * (0.45 + 0.08 * Math.sin(time * 1.4)) * fadeCur;

  _c2.copy(curPalette.heart).lerp(GOLD_ATMO, atmoMix * 0.45);
  heartPointsMat.color.copy(_c2);

  _c2.copy(curPalette.heartGlow).lerp(GOLD_ATMO, atmoMix * 0.55);
  heartLight.color.copy(_c2);
  heartGlow.material.color.copy(_c2);
  heartAura.material.color.copy(_c2);

  _c2.copy(curPalette.bg).lerp(new THREE.Color(0x090704), atmoMix * 0.5);
  scene.background.copy(_c2);
  scene.fog.color.copy(_c2);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.getElapsedTime();
  const isAtmo = appState.experienceMode === "atmosphere";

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
    targetSpread = smoothstep(0.18, 0.82, gesture.openness);
    if (gesture.mode === "fist" || gesture.openness < 0.30) targetSpread = 0;
    if (gesture.pinch) targetSpread = Math.max(targetSpread, 0.9);
    if (gesture.ok) targetSpread = 1;
  }
  spreadCur += (targetSpread - spreadCur) * (1 - Math.exp(-dt * 4.6));

  let fadeTarget = 1;
  if (!isAtmo && gesture.wishActive) fadeTarget = 0.06;
  fadeCur += (fadeTarget - fadeCur) * (1 - Math.exp(-dt * (gesture.wishActive ? 4.5 : 3.2)));

  const sTarget = (!isAtmo && gesture.handPresent) ? clamp(gesture.scale, 0.55, 1.75) : 1;
  scaleCur += (sTarget - scaleCur) * (1 - Math.exp(-dt * 4));
  treeRoot.scale.setScalar(scaleCur);

  spinCur += ((!isAtmo ? gesture.spin : 0) - spinCur) * (1 - Math.exp(-dt * 6));
  const spinBoost = (!isAtmo && gesture.ok) ? 0.5 : 0;

  if (isAtmo) {
    treeRoot.rotation.y += dt * ((Math.PI * 2) / 20);
    treePitch = 0;
  } else {
    let palmTurnY = 0;
    if (gesture.handPresent && !gesture.ok && !gesture.point) {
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

  ringGroup.children.forEach(r => {
    if (r.isPoints) {
      r.rotation.y += dt * r.userData.speed * (1 + spreadCur);
      r.material.opacity = (0.38 + spreadCur * 0.34 + atmoMix * 0.32) * fadeCur;
    }
  });

  // 礼物盒跳跃动效
  for (const box of giftMeshes.values()) {
    if (box.userData.hop > 0) {
      box.userData.hop = Math.max(0, box.userData.hop - dt * 2.4);
      const p = 1 - box.userData.hop;
      box.position.y = box.userData.baseY + Math.sin(p * Math.PI) * 0.52;
    } else {
      box.position.y = box.userData.baseY;
    }
  }

  // 树顶星 / 心形呼吸
  const pulse = 0.85 + 0.15 * Math.sin(time * 2.1);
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
   五·五、场景点击检测（放置礼物盒 / 放置照片 / 点击礼物盒 / 点击照片）
   ============================================================ */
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
    _ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    _ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    _raycaster.setFromCamera(_ndc, camera);

    let hitInteractive = false;
    if (giftsGroup && giftsGroup.visible && giftMeshes.size > 0) {
      if (_raycaster.intersectObjects(giftsGroup.children, true).length > 0) hitInteractive = true;
    }
    if (!hitInteractive && photoObjects.length > 0) {
      if (_raycaster.intersectObjects(photoObjects.map(o => o.plane), false).length > 0) hitInteractive = true;
    }
    canvas.style.cursor = hitInteractive ? "pointer" : "";
  });

  canvas.addEventListener("pointerup", (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    _ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    _ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    _raycaster.setFromCamera(_ndc, camera);

    // 1) 点击放置礼物盒模式
    if (appState.placeMode === "gift") {
      const hits = _raycaster.intersectObject(groundHitPlane, false);
      if (hits.length > 0) {
        const localPt = treeRoot.worldToLocal(hits[0].point.clone());
        bus.emit("place:gift-at", { x: Number(localPt.x.toFixed(2)), z: Number(localPt.z.toFixed(2)) });
      }
      return;
    }

    // 2) 点击放置照片到树身模式
    if (appState.placeMode === "photo") {
      const hits = _raycaster.intersectObject(treeHitCone, false);
      if (hits.length > 0) {
        const localPt = treeRoot.worldToLocal(hits[0].point.clone());
        const t = clamp((localPt.y - TREE_BOTTOM) / TREE_H, 0.08, 0.92);
        const angle = Math.atan2(localPt.z, localPt.x);
        bus.emit("place:photo-at", { t: Number(t.toFixed(2)), angle: Number(angle.toFixed(2)) });
      }
      return;
    }

    // 3) 正常点击礼物盒
    if (giftsGroup && giftsGroup.visible && giftMeshes.size > 0) {
      const giftHits = _raycaster.intersectObjects(giftsGroup.children, true);
      if (giftHits.length > 0) {
        const gid = giftHits[0].object.userData.giftId;
        const box = giftMeshes.get(gid);
        if (box) box.userData.hop = 1;
        appState.selectedGiftId = gid;
        bus.emit("gift:clicked", { id: gid });
        return;
      }
    }

    // 4) 正常点击树上照片
    if (photoObjects.length > 0) {
      const photoHits = _raycaster.intersectObjects(photoObjects.map(o => o.plane), false);
      if (photoHits.length > 0) {
        const pid = photoHits[0].object.userData.photoId;
        const rec = photos.find(p => p.id === pid);
        if (rec) {
          appState.selectedPhotoId = pid;
          bus.emit("photo:clicked", rec);
        }
      }
    }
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
  scene.fog = new THREE.FogExp2(curPalette.bg.getHex(), 0.005);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);
  camera.position.copy(INTERACTIVE_DEFAULT_POS);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 7.5;
  controls.maxDistance = 40;
  controls.minPolarAngle = 0.04;
  controls.maxPolarAngle = Math.PI - 0.04;
  controls.target.copy(INTERACTIVE_DEFAULT_TARGET);

  const ambient = new THREE.AmbientLight(0xdbe8ff, 0.78);
  const hemi = new THREE.HemisphereLight(0xffe8c4, 0x162430, 0.9);
  const warmFill = new THREE.DirectionalLight(0xffe3b2, 1.0);
  warmFill.position.set(6, 9, 10);
  scene.add(ambient, hemi, warmFill);

  clock = new THREE.Clock();

  treeStage = new THREE.Group();
  applyTreeStageTransform();
  scene.add(treeStage);

  treeRoot = new THREE.Group();
  treeStage.add(treeRoot);

  // 隐形拾取辅助体（供点击放置礼物盒与照片使用）
  treeHitCone = new THREE.Mesh(
    new THREE.ConeGeometry(TREE_R * 1.08, TREE_H, 24, 1, false),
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
  buildSnow();
  buildTreeParticles();
  buildRealTreeMeshes();
  buildTrunkAndRoots();
  buildGroundRings();
  buildRibbon();

  giftsGroup = new THREE.Group();
  treeRoot.add(giftsGroup);
  syncGiftsFromState();

  buildToppers();

  photos.forEach(createPhotoObject);
  setupSceneClick();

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
