// ============================================================
// main.js — Three.js 螺旋发光粒子圣诞树
// 28000 GPU 粒子 + 4 套平滑过渡主题 + 氛围模式 + 螺旋彩带 + 礼物盒 + 雪花
// ============================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { gesture, photos, appState, bus, nextPhotoId } from "./store.js";

console.log("✅ main.js loaded");

export let scene, camera, renderer, controls;

let booted = false;
let clock;
let treeRoot;
let treePoints, treeUniforms;
let ringGroup, ringMats = [];
let heartGroup, heartPointsMat, heartLight, heartGlow, heartAura;
let ribbonMesh, ribbonUniforms;
let snowPoints, snowUniforms;
let atmoGroundDisc, atmoGroundHalo;
let giftsGroup;
let giftBoxes = [];
let photoObjects = [];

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
   零、主题配色系统（GPU Uniform 平滑过渡 ~0.5s）
   ============================================================ */
const THEMES = {
  classic: {
    bottom: new THREE.Color(0x104c2c),
    mid: new THREE.Color(0x28965a),
    top: new THREE.Color(0xc2f6d2),
    accent: new THREE.Color(0xffd25a),
    accentMix: 0.92,
    rings: [new THREE.Color(0xffd479), new THREE.Color(0xffe8aa), new THREE.Color(0xf2b046), new THREE.Color(0xffd479)],
    heart: new THREE.Color(0xff7888),
    heartGlow: new THREE.Color(0xffd27d),
    ribbon: new THREE.Color(0xffd56b),
    bg: new THREE.Color(0x030b07),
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
    bg: new THREE.Color(0x0b050c),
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
  return THEMES[appState.theme] || THEMES.blue;
}

const curPalette = {
  bottom: THEMES.blue.bottom.clone(),
  mid: THEMES.blue.mid.clone(),
  top: THEMES.blue.top.clone(),
  accent: THEMES.blue.accent.clone(),
  accentMix: THEMES.blue.accentMix,
  rings: THEMES.blue.rings.map(c => c.clone()),
  heart: THEMES.blue.heart.clone(),
  heartGlow: THEMES.blue.heartGlow.clone(),
  ribbon: THEMES.blue.ribbon.clone(),
  bg: THEMES.blue.bg.clone(),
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

/** 带相框 + 标题的照片贴图；图片异步加载完成后刷新 */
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
   二、树的形态：螺旋丝带 + 层叠环
   ============================================================ */
const TREE_H = 9.6;
const TREE_BOTTOM = -4.8;
const TREE_R = 4.5;

function coneRadius(t) { return TREE_R * Math.pow(1 - t, 0.86); }
function treePoint(t, angle, jitter = 0) {
  const r = coneRadius(t) + jitter;
  return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H, z: Math.sin(angle) * r };
}
function scatterPoint() {
  const u = Math.random(), v = Math.random();
  const theta = u * Math.PI * 2, phi = Math.acos(2 * v - 1);
  const r = rand(5.5, 12);
  return {
    x: Math.sin(phi) * Math.cos(theta) * r,
    y: Math.cos(phi) * r * 0.7 + rand(-1, 1),
    z: Math.sin(phi) * Math.sin(theta) * r,
  };
}

/** 生成螺旋 + 层叠混合的树形坐标 */
function spiralTreePoint(i) {
  const rnd = Math.random();
  const t = Math.pow(Math.random(), 0.72); // 底部更密
  const baseR = coneRadius(t);
  let angle, r;
  if (rnd < 0.68) {
    // 螺旋丝带：6 条主螺旋
    const strands = 6, turns = 7.5;
    const strand = i % strands;
    angle = t * turns * Math.PI * 2 + strand * (Math.PI * 2 / strands) + rand(-0.14, 0.14);
    r = baseR * (0.9 + 0.22 * Math.random());
  } else if (rnd < 0.9) {
    // 层叠圆环：13 个离散高度
    const layers = 13;
    const layer = Math.floor(t * layers) / (layers - 1);
    const lt = clamp(layer);
    angle = Math.random() * Math.PI * 2;
    r = coneRadius(lt) * (0.94 + 0.1 * Math.random());
    return { x: Math.cos(angle) * r, y: TREE_BOTTOM + lt * TREE_H + rand(-0.08, 0.08), z: Math.sin(angle) * r, t: lt };
  } else {
    angle = Math.random() * Math.PI * 2;
    r = baseR * Math.sqrt(Math.random());
  }
  return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H + rand(-0.06, 0.06), z: Math.sin(angle) * r, t };
}

/* ============================================================
   三、发光粒子系统（GPU 插值 + GPU 主题混色）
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

    // 高度三段平滑渐变（GPU 实时跟随主题过渡）
    float t = clamp(aT, 0.0, 1.0);
    vec3 baseCol = t < 0.5
      ? mix(uColorBottom, uColorMid, smoothstep(0.0, 0.5, t))
      : mix(uColorMid, uColorTop, smoothstep(0.5, 1.0, t));

    // 微小色彩抖动增加星光层次
    baseCol *= (0.93 + 0.14 * aJitter);

    // 点缀粒子（经典圣诞的金球 / 氛围暖金光斑）
    float ornamentMask = aAccent * uAccentMix;
    vec3 col = mix(baseCol, uColorAccent, ornamentMask);

    // 氛围模式叠加暖金色光晕
    col = mix(col, mix(col, vec3(1.0, 0.85, 0.52), 0.34), uAtmoMix);

    vColor = clamp(col, 0.0, 1.3);
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 2.0);
    vAlpha = twinkle * uFade * (1.0 + uAtmoMix * 0.12);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float ornamentBoost = 1.0 + ornamentMask * 0.45;
    gl_PointSize = aSize * ornamentBoost * uDpr * (72.0 / max(-mv.z, 0.1)) * (1.0 - 0.25 * uSpread);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.17, 0.0, d);
    float halo = pow(smoothstep(0.5, 0.0, d), 1.35);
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
    const tp = spiralTreePoint(i);
    const sc = scatterPoint();
    tree[i * 3] = tp.x; tree[i * 3 + 1] = tp.y; tree[i * 3 + 2] = tp.z;
    scatter[i * 3] = sc.x; scatter[i * 3 + 1] = sc.y; scatter[i * 3 + 2] = sc.z;
    const tVal = tp.t ?? clamp((tp.y - TREE_BOTTOM) / TREE_H);
    tArr[i] = tVal;
    const isOrnament = Math.random() < 0.095;
    accentArr[i] = isOrnament ? 1.0 : 0.0;
    jitterArr[i] = Math.random();
    sizes[i] = isOrnament ? rand(2.3, 3.6) : (Math.random() < 0.06 ? rand(2.0, 3.0) : rand(0.75, 1.72));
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

/** 底部同心光环 + 氛围模式金色光盘 */
function buildGroundRings() {
  ringGroup = new THREE.Group();
  ringMats = [];
  const radii = [2.6, 3.4, 4.3, 5.4];
  const glowTex = radialTexture("rgba(255,255,255,0.95)", "rgba(255,235,195,0.38)", "rgba(255,210,130,0)");
  radii.forEach((radius, ri) => {
    const count = 900 + ri * 250;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.01, 0.01);
      const r = radius + rand(-0.12, 0.12);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = TREE_BOTTOM - 0.15 + rand(-0.05, 0.05);
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: curPalette.rings[ri % curPalette.rings.length].clone(),
      size: 0.17,
      map: glowTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    ringMats.push(mat);
    const ring = new THREE.Points(geo, mat);
    ring.userData.speed = (ri % 2 === 0 ? 1 : -1) * (0.03 + ri * 0.012);
    ringGroup.add(ring);
  });

  // 氛围模式金色地面光盘（扁平叠加圆盘）
  const discTex = radialTexture("rgba(255,236,178,0.85)", "rgba(255,204,108,0.32)", "rgba(255,170,60,0)");
  atmoGroundDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(13.5, 13.5),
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
  atmoGroundDisc.position.y = TREE_BOTTOM - 0.18;
  ringGroup.add(atmoGroundDisc);

  // 内层高亮金色光圈
  const haloTex = radialTexture("rgba(255,248,216,0.9)", "rgba(255,212,118,0.35)", "rgba(255,180,80,0)");
  atmoGroundHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 9.6),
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
  atmoGroundHalo.position.y = TREE_BOTTOM - 0.14;
  ringGroup.add(atmoGroundHalo);

  treeRoot.add(ringGroup);
}

/** 树顶发光心形 */
function buildTopHeart() {
  heartGroup = new THREE.Group();
  const pts = [];
  for (let i = 0; i < 1400; i++) {
    const t = Math.random() * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(x * 0.028 + rand(-0.02, 0.02), y * 0.028 + rand(-0.02, 0.02), rand(-0.06, 0.06));
  }
  const pos = new Float32Array(pts);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  heartPointsMat = new THREE.PointsMaterial({
    color: curPalette.heart.clone(),
    size: 0.13,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,210,230,0.45)", "rgba(255,160,200,0)"),
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  heartGroup.add(new THREE.Points(geo, heartPointsMat));
  heartGroup.position.set(0, TREE_BOTTOM + TREE_H + 0.55, 0);

  heartLight = new THREE.PointLight(curPalette.heartGlow.clone(), 3.6, 26, 1.6);
  heartGroup.add(heartLight);

  heartGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,245,250,0.95)", "rgba(255,210,230,0.42)", "rgba(255,180,200,0)"),
    color: curPalette.heartGlow.clone(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.85,
  }));
  heartGlow.scale.set(3.6, 3.6, 1);
  heartGroup.add(heartGlow);

  heartAura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,235,245,0.5)", "rgba(255,200,220,0.18)", "rgba(255,180,200,0)"),
    color: curPalette.heartGlow.clone(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.5,
  }));
  heartAura.scale.set(6.4, 6.4, 1);
  heartGroup.add(heartAura);

  treeRoot.add(heartGroup);
}

/** 星空背景 */
function buildStars() {
  const N = 1600;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const warm = new THREE.Color(0xffd9b8), cool = new THREE.Color(0xbfe0ff), white = new THREE.Color(0xffffff);
  for (let i = 0; i < N; i++) {
    const r = rand(35, 100), th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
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

/** 漫天金白雪花 / 星尘粒子（GPU 驱动飘落） */
function buildSnow() {
  const N = 1400;
  const start = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  const speeds = new Float32Array(N);
  const phases = new Float32Array(N);
  const tints = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    start[i * 3] = rand(-22, 22);
    start[i * 3 + 1] = rand(0, 28);
    start[i * 3 + 2] = rand(-22, 22);
    sizes[i] = Math.random() < 0.18 ? rand(2.6, 4.4) : rand(1.0, 2.4);
    speeds[i] = rand(0.55, 1.45);
    phases[i] = rand(0, Math.PI * 2);
    tints[i] = Math.random(); // 0=纯白, 1=暖金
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
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec3 p = position;
        float h = 28.0;
        p.y = mod(position.y - uTime * aSpeed * (0.85 + uAtmoMix * 0.2), h) - 10.0;
        p.x += sin(uTime * 0.45 + aPhase) * 0.9;
        p.z += cos(uTime * 0.38 + aPhase * 1.3) * 0.9;

        // 上下边缘柔和淡入淡出
        float edge = smoothstep(-10.0, -6.0, p.y) * smoothstep(18.0, 13.0, p.y);
        float densityGate = smoothstep(0.58 - uAtmoMix * 0.6, 0.9 - uAtmoMix * 0.6, aTint * 0.5 + 0.5);
        vAlpha = edge * (0.28 + 0.68 * uAtmoMix) * densityGate * (0.65 + 0.35 * sin(uTime * 1.8 + aPhase));
        vTint = aTint;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (1.0 + uAtmoMix * 0.35) * uDpr * (68.0 / max(-mv.z, 0.1));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision mediump float;
      uniform float uAtmoMix;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float soft = pow(smoothstep(0.5, 0.0, d), 1.6);
        vec3 white = vec3(0.96, 0.98, 1.0);
        vec3 gold = vec3(1.0, 0.85, 0.50);
        vec3 col = mix(white, gold, vTint * (0.35 + 0.55 * uAtmoMix));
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
   三·五、发光螺旋彩带（与粒子螺旋同方向 + 轻微飘动）
   ============================================================ */
function buildRibbon() {
  const SEGMENTS = 320;
  const TURNS = 5.5;
  const posTree = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const posScatter = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const normals = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const uvs = new Float32Array((SEGMENTS + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= SEGMENTS; i++) {
    const u = i / SEGMENTS;
    const t = lerp(0.03, 0.95, u);
    // 与 spiralTreePoint 完全同向的螺旋角度 (+t * turns * 2π)
    const angle = t * TURNS * Math.PI * 2;
    const r = coneRadius(t) + 0.24;
    const cx = Math.cos(angle) * r;
    const cy = TREE_BOTTOM + t * TREE_H;
    const cz = Math.sin(angle) * r;

    // 径向法线
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    // 彩带宽度沿高度微微收窄
    const halfW = lerp(0.15, 0.065, u);

    // 散开位置
    const sr = r * 2.1 + 2.5;
    const sx = Math.cos(angle * 0.85) * sr;
    const sy = cy * 1.25 + Math.sin(u * Math.PI * 3) * 1.4;
    const sz = Math.sin(angle * 0.85) * sr;

    // 上下双顶点（贴合锥面竖向展开）
    const i0 = i * 2;
    const i1 = i * 2 + 1;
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
        // 丝带随微风轻轻飘动
        float wave = sin(uTime * 2.4 - uv.x * 24.0) * 0.085 + cos(uTime * 1.5 - uv.x * 13.0) * 0.04;
        float swayY = cos(uTime * 2.0 - uv.x * 18.0) * 0.035;
        vec3 p = base + normalize(normal) * wave * (0.4 + 0.6 * sin(uv.x * 3.14159));
        p.y += swayY;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      precision mediump float;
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
        float alpha = (core * 0.72 + rim * 0.32) * ends * shimmer * uFade * (1.0 - 0.55 * uSpread);
        gl_FragColor = vec4(lit, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  ribbonMesh = new THREE.Mesh(geo, mat);
  ribbonMesh.frustumCulled = false;
  ribbonMesh.visible = !!appState.ribbon;
  treeRoot.add(ribbonMesh);
}

/* ============================================================
   三·六、树底礼物盒（5-8 个彩色盒身 + 十字丝带 + 蝴蝶结）
   ============================================================ */
function buildGifts() {
  giftsGroup = new THREE.Group();
  giftBoxes = [];

  const palette = [0xc93045, 0x1e7d55, 0xe2b34c, 0x3574cf];
  // 7 个大小不一的礼物盒，确保红绿金蓝四种颜色都有
  const colors = [...palette];
  for (let i = 4; i < 7; i++) colors.push(palette[Math.floor(Math.random() * palette.length)]);
  // 打乱顺序
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [colors[i], colors[j]] = [colors[j], colors[i]];
  }

  const ribbonGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffdf8a,
    emissive: 0x5c3e0c,
    emissiveIntensity: 0.55,
    roughness: 0.26,
    metalness: 0.65,
  });

  const count = 7;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand(-0.22, 0.22);
    const radius = rand(2.35, 4.15);
    const w = rand(0.62, 1.05);
    const h = rand(0.50, 0.92);
    const d = rand(0.62, 1.02);

    const boxGroup = new THREE.Group();
    const boxColor = colors[i];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: boxColor,
      emissive: new THREE.Color(boxColor).multiplyScalar(0.16),
      roughness: 0.42,
      metalness: 0.15,
    });

    // 盒身
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
    body.position.y = h / 2;
    body.userData.giftIndex = i;
    boxGroup.add(body);

    // 盒盖
    const lidH = h * 0.2;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, lidH, d * 1.05), bodyMat);
    lid.position.y = h - lidH * 0.28;
    lid.userData.giftIndex = i;
    boxGroup.add(lid);

    // 十字丝带
    const bandW = Math.min(w, d) * 0.17;
    const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, h + lidH * 0.28, bandW), ribbonGoldMat);
    ribbonX.position.y = (h + lidH * 0.12) / 2;
    ribbonX.userData.giftIndex = i;

    const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(bandW, h + lidH * 0.28, d * 1.07), ribbonGoldMat);
    ribbonZ.position.y = (h + lidH * 0.12) / 2;
    ribbonZ.userData.giftIndex = i;
    boxGroup.add(ribbonX, ribbonZ);

    // 顶部蝴蝶结（双环 + 中心结）
    const bowY = h + lidH * 0.24;
    const loopGeo = new THREE.TorusGeometry(bandW * 1.15, bandW * 0.28, 10, 20);
    const loopL = new THREE.Mesh(loopGeo, ribbonGoldMat);
    loopL.position.set(-bandW * 0.95, bowY + bandW * 0.55, 0);
    loopL.rotation.set(0.35, 0.2, 0.55);
    loopL.scale.set(1.15, 0.72, 1);
    loopL.userData.giftIndex = i;

    const loopR = new THREE.Mesh(loopGeo, ribbonGoldMat);
    loopR.position.set(bandW * 0.95, bowY + bandW * 0.55, 0);
    loopR.rotation.set(-0.35, -0.2, -0.55);
    loopR.scale.set(1.15, 0.72, 1);
    loopR.userData.giftIndex = i;

    const knot = new THREE.Mesh(new THREE.SphereGeometry(bandW * 0.55, 12, 12), ribbonGoldMat);
    knot.position.set(0, bowY + bandW * 0.35, 0);
    knot.userData.giftIndex = i;

    boxGroup.add(loopL, loopR, knot);

    const baseY = TREE_BOTTOM - 0.16;
    boxGroup.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    boxGroup.rotation.y = rand(0, Math.PI * 2);
    boxGroup.userData = { index: i, baseY, hop: 0 };

    giftsGroup.add(boxGroup);
    giftBoxes.push(boxGroup);
  }

  giftsGroup.visible = !!appState.gifts;
  treeRoot.add(giftsGroup);
}

/* ============================================================
   四、照片（随机位置、朝外、两种模式均可见）
   ============================================================ */
const ENTRANCES = [
  (p) => ({ s: 0.25 + 0.75 * smoothstep(0, 1, p) + Math.sin(p * Math.PI) * 0.28, ry: 0, rz: 0, y: 0, o: smoothstep(0, 0.25, p) }),
  (p) => ({ s: smoothstep(0, 1, p), ry: (1 - p) * Math.PI, rz: 0, y: 0, o: smoothstep(0, 0.4, p) }),
  (p) => ({ s: smoothstep(0, 1, p), ry: 0, rz: (1 - p) * Math.PI * 2, y: (1 - p) * 5, o: smoothstep(0, 0.5, p) }),
  (p) => ({ s: 1, ry: p < 0.5 ? (0.5 - p) * Math.PI * 2 : 0, rz: 0, y: 0, o: smoothstep(0, 0.2, p) }),
  (p) => {
    const c = 1.70158, c3 = c + 1;
    const e = 1 + c3 * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
    return { s: clamp(e, 0, 1.45), ry: 0, rz: 0, y: (1 - p) * -2, o: smoothstep(0, 0.3, p) };
  },
  (p) => ({ s: smoothstep(0, 1, p) * (1 + Math.sin(p * Math.PI * 3) * 0.06), ry: 0, rz: (1 - p) * 0.5, y: (1 - p) * -3.5, o: smoothstep(0, 0.45, p) }),
];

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

  // 随机挂在树锥表面，朝外
  const t = rand(0.15, 0.84);
  const angle = rand(0, Math.PI * 2);
  const tree = treePoint(t, angle, rand(0.24, 0.52));
  const sc = scatterPoint();
  const outwardRotY = Math.atan2(tree.x, tree.z);

  const obj = {
    id: rec.id, group, plane, halo, tex,
    tx: tree.x, ty: tree.y, tz: tree.z,
    sx: sc.x, sy: sc.y, sz: sc.z,
    outwardRotY,
    baseRotY: rand(-0.18, 0.18),
    phase: rand(0, 6.28),
    style: rec.id % ENTRANCES.length,
    enterStart: clock ? clock.getElapsedTime() : 0,
    enterDur: rand(0.85, 1.35),
    highlight: 0, highlightTarget: 0,
  };
  rec._obj = obj;
  photoObjects.push(obj);
  return obj;
}

export function addPhoto(src, caption) {
  const rec = { id: nextPhotoId(), src, caption: caption || "圣诞回忆" };
  photos.push(rec);
  if (booted) createPhotoObject(rec);
  bus.emit("photo:added", rec);
  return rec;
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
  bus.emit("photo:removed", id);
}

export function clearPhotos() {
  const ids = photos.map(p => p.id);
  for (const id of ids) removePhoto(id);
  bus.emit("photo:cleared");
}

export function getScreenPhotos() {
  if (!booted) return [];
  treeRoot.updateMatrixWorld(true);
  const W = window.innerWidth, H = window.innerHeight;
  return photoObjects.map(o => {
    _v.copy(o.group.position); treeRoot.localToWorld(_v);
    const ndc = _v.clone().project(camera);
    return {
      id: o.id,
      x: (ndc.x * 0.5 + 0.5) * W, y: (-ndc.y * 0.5 + 0.5) * H,
      nx: ndc.x * 0.5 + 0.5, ny: -ndc.y * 0.5 + 0.5,
      visible: ndc.z < 1,
    };
  }).filter(p => p.visible);
}

export function highlightPhoto(id, on) {
  const o = photoObjects.find(x => x.id === id);
  if (o) o.highlightTarget = on ? 1 : 0;
}

export function pulsePhoto(id) {
  const o = photoObjects.find(x => x.id === id);
  if (o) o.highlightTarget = 1;
}

/* ============================================================
   四·五、氛围模式相机切换 + 装饰显隐控制
   ============================================================ */
const INTERACTIVE_DEFAULT_POS = new THREE.Vector3(0, 1.2, 19);
const INTERACTIVE_DEFAULT_TARGET = new THREE.Vector3(0, 0.4, 0);
// 约 45° 斜上方俯视，树位于画面下方中央，地面光盘呈扁椭圆形
const ATMO_POS = new THREE.Vector3(4.2, 16.5, 15.2);
const ATMO_TARGET = new THREE.Vector3(0, 2.3, 0);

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
    // 记住当前交互模式的平视机位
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

export function setRibbonVisible(on) {
  appState.ribbon = !!on;
  if (ribbonMesh) ribbonMesh.visible = appState.ribbon;
}

export function setGiftsVisible(on) {
  appState.gifts = !!on;
  if (giftsGroup) giftsGroup.visible = appState.gifts;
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
    const bob = Math.sin(time * 0.9 + o.phase) * 0.1;
    o.group.position.set(
      lerp(o.tx, o.sx, k),
      lerp(o.ty, o.sy, k) + oy + bob,
      lerp(o.tz, o.sz, k)
    );
    o.group.scale.setScalar(s * (1 + 0.35 * o.highlight));
    // 朝外挂在树上，略微上仰贴合圆锥斜率
    o.group.rotation.set(-0.16, o.outwardRotY + o.baseRotY + ry, rz);
    o.plane.material.opacity = opa * fade;
    o.halo.material.opacity = ((0.26 + 0.12 * Math.sin(time * 1.8 + o.phase)) * opa + o.highlight * 0.45) * fade;
  }
}

function updateThemeAndAtmosphere(dt, time) {
  const isAtmo = appState.experienceMode === "atmosphere";
  atmoMix += ((isAtmo ? 1 : 0) - atmoMix) * (1 - Math.exp(-dt * 4.5));

  const target = getTargetPalette();
  const cRate = 1 - Math.exp(-dt * 7.5); // ~0.5s 平滑渐变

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
  treeUniforms.uAccentMix.value = curPalette.accentMix;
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
  }

  // 地面光环颜色随主题 + 氛围模式金色光盘混合
  ringMats.forEach((mat, i) => {
    const tc = target.rings[i % target.rings.length];
    curPalette.rings[i].lerp(tc, cRate);
    _c1.copy(curPalette.rings[i]).lerp(i % 2 === 0 ? GOLD_ATMO : GOLD_ATMO_WARM, atmoMix * 0.85);
    mat.color.copy(_c1);
  });

  if (atmoGroundDisc) {
    atmoGroundDisc.material.opacity = atmoMix * 0.56 * fadeCur;
  }
  if (atmoGroundHalo) {
    atmoGroundHalo.material.opacity = atmoMix * (0.45 + 0.08 * Math.sin(time * 1.4)) * fadeCur;
  }

  // 心形与氛围背景色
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

  // 相机平滑过渡（< 1s）
  if (camTrans.active) {
    camTrans.elapsed += dt;
    const raw = clamp(camTrans.elapsed / camTrans.duration, 0, 1);
    const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    camera.position.lerpVectors(camTrans.fromPos, camTrans.toPos, e);
    controls.target.lerpVectors(camTrans.fromTarget, camTrans.toTarget, e);
    camera.lookAt(controls.target);
    if (raw >= 1) camTrans.active = false;
  }

  // 手势 → 形态
  let targetSpread = 0;
  if (!isAtmo && gesture.handPresent) {
    targetSpread = smoothstep(0.18, 0.82, gesture.openness);
    if (gesture.mode === "fist" || gesture.openness < 0.30) targetSpread = 0;
    if (gesture.pinch) targetSpread = Math.max(targetSpread, 0.9);
    if (gesture.ok) targetSpread = 1;
  }
  spreadCur += (targetSpread - spreadCur) * (1 - Math.exp(-dt * 4.6));

  // OK 文案展示期间粒子几乎隐去
  let fadeTarget = 1;
  if (!isAtmo && gesture.wishActive) fadeTarget = 0.06;
  fadeCur += (fadeTarget - fadeCur) * (1 - Math.exp(-dt * (gesture.wishActive ? 4.5 : 3.2)));

  const sTarget = (!isAtmo && gesture.handPresent) ? clamp(gesture.scale, 0.55, 1.75) : 1;
  scaleCur += (sTarget - scaleCur) * (1 - Math.exp(-dt * 4));
  treeRoot.scale.setScalar(scaleCur);

  // 旋转：氛围模式约 20 秒一圈；交互模式结合基础自转 + 旋掌 + 张开手掌横竖移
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
  treeRoot.position.y = Math.sin(time * 0.7) * 0.1;

  treeUniforms.uSpread.value = spreadCur;
  treeUniforms.uTime.value = time;
  treeUniforms.uFade.value = fadeCur;

  updateThemeAndAtmosphere(dt, time);

  // 光环旋转
  ringGroup.children.forEach(r => {
    if (r.isPoints) {
      r.rotation.y += dt * r.userData.speed * (1 + spreadCur);
      r.material.opacity = (0.38 + spreadCur * 0.36 + atmoMix * 0.22) * fadeCur;
    }
  });

  // 礼物盒跳跃动效 + 随淡出隐去
  for (const box of giftBoxes) {
    if (box.userData.hop > 0) {
      box.userData.hop = Math.max(0, box.userData.hop - dt * 2.2);
      const p = 1 - box.userData.hop;
      box.position.y = box.userData.baseY + Math.sin(p * Math.PI) * 0.55;
      const sc = 1 + Math.sin(p * Math.PI) * 0.14;
      box.scale.setScalar(sc);
    } else {
      box.position.y = box.userData.baseY;
      box.scale.setScalar(1);
    }
  }

  // 心形呼吸
  const pulse = 0.85 + 0.15 * Math.sin(time * 2.1);
  heartLight.intensity = (2.8 + pulse * 1.2 + atmoMix * 1.1) * fadeCur;
  heartGlow.material.opacity = (0.6 + pulse * 0.3 + atmoMix * 0.12) * fadeCur;
  heartGlow.scale.setScalar(3.0 + pulse * 0.5 + atmoMix * 0.5);
  heartGroup.rotation.z = Math.sin(time * 0.5) * 0.06;

  updatePhotos(time, fadeCur);
  if (!camTrans.active) controls.update();
  renderer.render(scene, camera);
}

/* ============================================================
   五·五、场景点击检测（礼物盒拆祝福 & 树上照片预览）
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
    _ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    _ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    _raycaster.setFromCamera(_ndc, camera);

    let hitInteractive = false;
    if (giftsGroup && giftsGroup.visible) {
      const hits = _raycaster.intersectObjects(giftsGroup.children, true);
      if (hits.length > 0) hitInteractive = true;
    }
    if (!hitInteractive && photoObjects.length > 0) {
      const planes = photoObjects.map(o => o.plane);
      if (_raycaster.intersectObjects(planes, false).length > 0) hitInteractive = true;
    }
    canvas.style.cursor = hitInteractive ? "pointer" : "";
  });

  canvas.addEventListener("pointerup", (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return; // 拖拽不触发点击
    _ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    _ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    _raycaster.setFromCamera(_ndc, camera);

    if (giftsGroup && giftsGroup.visible) {
      const giftHits = _raycaster.intersectObjects(giftsGroup.children, true);
      if (giftHits.length > 0) {
        const idx = giftHits[0].object.userData.giftIndex;
        const box = giftBoxes[idx];
        if (box) box.userData.hop = 1;
        bus.emit("gift:clicked", { index: idx });
        return;
      }
    }

    if (photoObjects.length > 0) {
      const planes = photoObjects.map(o => o.plane);
      const photoHits = _raycaster.intersectObjects(planes, false);
      if (photoHits.length > 0) {
        const pid = photoHits[0].object.userData.photoId;
        const rec = photos.find(p => p.id === pid);
        if (rec) bus.emit("photo:clicked", rec);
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
  scene.fog = new THREE.FogExp2(curPalette.bg.getHex(), 0.006);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);
  camera.position.copy(INTERACTIVE_DEFAULT_POS);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 7.5;
  controls.maxDistance = 36;
  controls.minPolarAngle = 0.04;
  controls.maxPolarAngle = Math.PI - 0.04;
  controls.target.copy(INTERACTIVE_DEFAULT_TARGET);

  // 柔和照明，照亮礼物盒与彩带细节
  const ambient = new THREE.AmbientLight(0xdbe8ff, 0.72);
  const hemi = new THREE.HemisphereLight(0xffe8c4, 0x162430, 0.85);
  const warmFill = new THREE.DirectionalLight(0xffe3b2, 0.95);
  warmFill.position.set(6, 9, 10);
  scene.add(ambient, hemi, warmFill);

  clock = new THREE.Clock();

  treeRoot = new THREE.Group();
  scene.add(treeRoot);

  buildStars();
  buildSnow();
  buildTreeParticles();
  buildGroundRings();
  buildRibbon();
  buildGifts();
  buildTopHeart();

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
  console.log("✅ 螺旋发光粒子场景就绪");
}
