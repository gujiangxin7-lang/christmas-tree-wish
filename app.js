// ============================================================
// app.js — MediaPipe 手势识别 + 模式切换 + 全维度 DIY 控制 + 全部 UI 交互
// ============================================================
import {
  bootScene,
  addPhoto,
  updatePhotoPlacement,
  removePhoto,
  clearPhotos,
  highlightPhoto,
  setAtmosphereMode,
  setTreeStyle,
  setTrunkVisible,
  setTopperStyle,
  applyTreeStageTransform,
  setRibbonVisible,
  rebuildRibbon,
  addGift,
  updateGiftPosition,
  removeGift,
  clearGifts,
  syncGiftsFromState,
  setGiftsVisible,
} from "./main.js";
import { HandLandmarker, FilesetResolver } from "./vendor/mediapipe/vision_bundle.mjs";
import { gesture, photos, appState, DEFAULT_BLESSINGS, bus, nextGiftId } from "./store.js";
import {
  recognize,
  applyTakeover,
  updateTrainer,
  initTrainer,
  showTrainer,
  resetRecognition,
  setPreviewMode,
  togglePreviewMode,
  config as learnConfig,
} from "./gesture-learn.js";

console.log("✅ app.js loaded");

/* --------------------- DOM --------------------- */
const $ = (id) => document.getElementById(id);
const root = $("experience");
const els = {
  sceneCanvas: $("scene-canvas"),
  cameraPanel: $("camera-panel"),
  cameraClose: $("camera-close"),
  cameraToggle: $("camera-toggle"),
  cameraToggleLabel: $("camera-toggle-label"),
  webcam: $("webcam"),
  overlay: $("hand-overlay"),
  handCount: $("hand-count"),
  tracking: $("camera-tracking"),
  videoPlaceholder: $("video-placeholder"),
  gesturePill: $("gesture-pill"),
  gestureTitle: $("gesture-title"),
  gestureSub: $("gesture-sub"),
  gestureMeter: $("gesture-meter"),
  gestureDock: $("gesture-dock"),
  moveHint: $("move-hint"),
  trail: $("trail-canvas"),
  fullscreen: $("fullscreen-btn"),
  atmosphereBtn: $("atmosphere-btn"),
  atmosphereBtnLabel: $("atmosphere-btn-label"),
  placeBanner: $("place-banner"),
  placeBannerText: $("place-banner-text"),
  placeCancelBtn: $("place-cancel-btn"),
  // DIY 面板
  diyPanel: $("diy-panel"),
  diyCollapseBtn: $("diy-collapse-btn"),
  diyTabs: $("diy-tabs"),
  diyTreeStyles: $("diy-tree-styles"),
  diyTrunkToggle: $("diy-trunk-toggle"),
  diyTopperStyles: $("diy-topper-styles"),
  diyTreeReset: $("diy-tree-reset"),
  diyTreeX: $("diy-tree-x"), valTreeX: $("val-tree-x"),
  diyTreeY: $("diy-tree-y"), valTreeY: $("val-tree-y"),
  diyTreeScale: $("diy-tree-scale"), valTreeScale: $("val-tree-scale"),
  diyWind: $("diy-wind"), valWind: $("val-wind"),
  diyThemes: $("diy-themes"),
  diyCustomColors: $("diy-custom-colors"),
  diyColorPrimary: $("diy-color-primary"),
  diyColorGlow: $("diy-color-glow"),
  diyCustomSwatch: $("diy-custom-swatch"),
  // 彩带 DIY
  diyRibbonToggle: $("diy-ribbon-toggle"),
  diyRibbonReset: $("diy-ribbon-reset"),
  diyRibStart: $("diy-rib-start"), valRibStart: $("val-rib-start"),
  diyRibEnd: $("diy-rib-end"), valRibEnd: $("val-rib-end"),
  diyRibTurns: $("diy-rib-turns"), valRibTurns: $("val-rib-turns"),
  diyRibOffset: $("diy-rib-offset"), valRibOffset: $("val-rib-offset"),
  diyRibWidth: $("diy-rib-width"), valRibWidth: $("val-rib-width"),
  // 照片 DIY
  diyUploadBtn: $("diy-upload-btn"),
  diyClearPhotos: $("diy-clear-photos"),
  diyPhotoInput: $("diy-photo-input"),
  diyPhotoEmpty: $("diy-photo-empty"),
  diyPhotoControls: $("diy-photo-controls"),
  diyPhotoSelect: $("diy-photo-select"),
  diyPhotoDel: $("diy-photo-del"),
  diyPhotoPlaceBtn: $("diy-photo-place-btn"),
  diyPhotoT: $("diy-photo-t"), valPhotoT: $("val-photo-t"),
  diyPhotoAngle: $("diy-photo-angle"), valPhotoAngle: $("val-photo-angle"),
  diyPhotoRad: $("diy-photo-rad"), valPhotoRad: $("val-photo-rad"),
  diyPhotoScale: $("diy-photo-scale"), valPhotoScale: $("val-photo-scale"),
  // 礼物盒 DIY
  diyGiftsToggle: $("diy-gifts-toggle"),
  diyEditBlessings: $("diy-edit-blessings"),
  diyGiftCount: $("diy-gift-count"),
  diyGiftColor: $("diy-gift-color"),
  diyGiftAdd: $("diy-gift-add"),
  diyGiftPlaceBtn: $("diy-gift-place-btn"),
  diyGiftClear: $("diy-gift-clear"),
  diyGiftEmpty: $("diy-gift-empty"),
  diyGiftControls: $("diy-gift-controls"),
  diyGiftSelect: $("diy-gift-select"),
  diyGiftDel: $("diy-gift-del"),
  diyGiftX: $("diy-gift-x"), valGiftX: $("val-gift-x"),
  diyGiftZ: $("diy-gift-z"), valGiftZ: $("val-gift-z"),
  diyGiftSize: $("diy-gift-size"), valGiftSize: $("val-gift-size"),
  diyGiftRot: $("diy-gift-rot"), valGiftRot: $("val-gift-rot"),
  globalDropOverlay: $("global-drop-overlay"),
  // 回忆相册
  memoryBtn: $("memory-btn"),
  memoryPanel: $("memory-panel"),
  memoryScrim: $("panel-scrim"),
  memoryClose: $("memory-close"),
  memoryList: $("memory-list"),
  memoryCount: $("memory-count"),
  memoryClearAll: $("memory-clear-all"),
  dropzone: $("dropzone"),
  fileInput: $("memory-file"),
  textInput: $("memory-text"),
  textAdd: $("memory-add-text"),
  // 祝福弹窗 & 编辑
  blessingModal: $("blessing-modal"),
  blessingScrim: $("blessing-modal-scrim"),
  blessingClose: $("blessing-close"),
  blessingText: $("blessing-text"),
  blessingNext: $("blessing-next"),
  blessingCustomize: $("blessing-customize"),
  blessingEditor: $("blessing-editor"),
  blessingEditorScrim: $("blessing-editor-scrim"),
  blessingEditorClose: $("blessing-editor-close"),
  blessingEditorInput: $("blessing-editor-input"),
  blessingEditorCount: $("blessing-editor-count"),
  blessingEditorReset: $("blessing-editor-reset"),
  blessingEditorSave: $("blessing-editor-save"),
  // 大图查看器
  viewer: $("photo-viewer"),
  viewerCard: $("viewer-card"),
  viewerImage: $("focus-image"),
  viewerTitle: $("viewer-title"),
  viewerDesc: $("viewer-desc"),
  viewerClose: $("viewer-close"),
  // Toast & 题字
  toast: $("toast"),
  toastText: $("toast-text"),
  toastStar: $("toast-star"),
  dedicationName: $("dedication-name"),
  dedicationFoot: $("dedication-foot"),
  dedicationEdit: $("dedication-edit"),
  dedicationEditor: $("dedication-editor"),
  dedicationEditorScrim: $("dedication-editor-scrim"),
  dedicationEditorClose: $("dedication-editor-close"),
  dedicationEditorSave: $("dedication-editor-save"),
  dedicationInput: $("dedication-input"),
  dedicationCount: $("dedication-count"),
  dedicationPreviewName: $("dedication-preview-name"),
  wishQuote: $("wish-quote"),
  wishQuoteText: $("wish-quote-text"),
  wishQuoteEn: $("wish-quote-en"),
  cinemaBtn: $("cinema-btn"),
  cinemaExit: $("cinema-exit"),
};

/* --------------------- DIY 本地持久化 (v2) --------------------- */
const DIY_STORAGE_KEY = "xmas_diy_settings_v2";

function loadDiySettings() {
  try {
    const raw = localStorage.getItem(DIY_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (["tiered", "real", "spiral"].includes(saved.treeStyle)) appState.treeStyle = saved.treeStyle;
    if (typeof saved.showTrunk === "boolean") appState.showTrunk = saved.showTrunk;
    if (["star", "heart"].includes(saved.topperStyle)) appState.topperStyle = saved.topperStyle;
    if (typeof saved.treePosX === "number") appState.treePosX = saved.treePosX;
    if (typeof saved.treePosY === "number") appState.treePosY = saved.treePosY;
    if (typeof saved.treeScale === "number") appState.treeScale = saved.treeScale;
    if (typeof saved.windStrength === "number") appState.windStrength = saved.windStrength;
    if (typeof saved.ribbon === "boolean") appState.ribbon = saved.ribbon;
    if (saved.ribbonCfg && typeof saved.ribbonCfg === "object") {
      Object.assign(appState.ribbonCfg, saved.ribbonCfg);
    }
    if (typeof saved.giftsVisible === "boolean") appState.giftsVisible = saved.giftsVisible;
    if (Array.isArray(saved.gifts)) {
      appState.gifts = saved.gifts.map(g => ({
        id: nextGiftId(),
        x: Number(g.x) || 0,
        z: Number(g.z) || 3,
        size: Number(g.size) || 1,
        rotY: Number(g.rotY) || 0,
        color: g.color || "red",
      }));
      appState.selectedGiftId = appState.gifts[0]?.id ?? null;
    }
    if (["classic", "pink", "blue", "custom"].includes(saved.theme)) appState.theme = saved.theme;
    if (typeof saved.customPrimary === "string") appState.customPrimary = saved.customPrimary;
    if (typeof saved.customGlow === "string") appState.customGlow = saved.customGlow;
    if (Array.isArray(saved.blessings) && saved.blessings.length > 0) {
      appState.blessings = saved.blessings.map(String).filter(Boolean);
    }
  } catch (e) {
    console.warn("读取 DIY 配置失败", e);
  }
}

function saveDiySettings() {
  try {
    localStorage.setItem(DIY_STORAGE_KEY, JSON.stringify({
      treeStyle: appState.treeStyle,
      showTrunk: appState.showTrunk,
      topperStyle: appState.topperStyle,
      treePosX: appState.treePosX,
      treePosY: appState.treePosY,
      treeScale: appState.treeScale,
      windStrength: appState.windStrength,
      ribbon: appState.ribbon,
      ribbonCfg: appState.ribbonCfg,
      giftsVisible: appState.giftsVisible,
      gifts: appState.gifts.map(({ x, z, size, rotY, color }) => ({ x, z, size, rotY, color })),
      theme: appState.theme,
      customPrimary: appState.customPrimary,
      customGlow: appState.customGlow,
      blessings: appState.blessings,
    }));
  } catch (e) {}
}

loadDiySettings();

/* --------------------- 状态 --------------------- */
let handLandmarker = null;
let modelResolve;
const modelReady = new Promise((res) => { modelResolve = res; });
let modelOk = false;
let stream = null;
let loopRunning = false;
let rafId = 0;
let lastVideoTime = -1;
const overlayCtx = els.overlay.getContext("2d");
const trailCtx = els.trail.getContext("2d");

const pinchStates = [false, false];
const pointStates = [false, false];
const okStates = [false, false];
const fistStates = [false, false];
const openStates = [false, false];
const HYST_HOLD_MS = 160;
const pinchSince = [0, 0];
const pointSince = [0, 0];
const okSince = [0, 0];
let okDwellFrames = 0;

let viewerState = { open: false, id: null, anim: null, capAnim: null, closeAnim: null };
let viewerAutoCloseTimer = null;
let wishAnimating = false;
let lastWishIndex = -1;

let smoothOpenness = 0;
let smoothScale = 1;
let lastPalmAngle = null;
let lastPalmAngleTime = 0;
let smoothSpin = 0;
let prevPalmX = null;
let prevPalmY = null;
let okPrev = false;
let okCooldownUntil = 0;
let currentLandmarks = [];
let leadHandIdx = 0;
let trackingVisible = true;
let atmoHandWakeFrames = 0;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const now = () => performance.now();

function clearGestureRuntimeState() {
  pinchStates[0] = pinchStates[1] = false;
  pointStates[0] = pointStates[1] = false;
  okStates[0] = okStates[1] = false;
  fistStates[0] = fistStates[1] = false;
  openStates[0] = openStates[1] = false;
  pinchSince[0] = pinchSince[1] = 0;
  pointSince[0] = pointSince[1] = 0;
  okSince[0] = okSince[1] = 0;
  okDwellFrames = 0;
  okPrev = false;
  okCooldownUntil = 0;
  lastPalmAngle = null;
  lastPalmAngleTime = 0;
  prevPalmX = null;
  prevPalmY = null;
  smoothSpin = 0;
  smoothOpenness = 0;
  smoothScale = 1;
  currentLandmarks = [];
  gesture.handPresent = false;
  gesture.handCount = 0;
  gesture.openness = 0;
  gesture.scale = 1;
  gesture.spin = 0;
  gesture.palmDX = 0;
  gesture.palmDY = 0;
  gesture.pinch = false;
  gesture.point = false;
  gesture.ok = false;
  gesture.palmPath = [];
  gesture.pathActive = false;
  gesture.mode = "idle";
}

function resetGestureState() {
  clearGestureRuntimeState();
  resetRecognition();
  showToast("识别状态已重置 · 请重新摆手势", 1500);
}

/* --------------------- 快捷键 --------------------- */
let debugOn = false;
let debugPanel = null;
function ensureDebugPanel() {
  if (debugPanel) return debugPanel;
  debugPanel = document.createElement("div");
  Object.assign(debugPanel.style, {
    position: "fixed", right: "14px", bottom: "14px", zIndex: "99999",
    background: "rgba(8,14,26,.9)", color: "#dfe9ff", padding: "11px 13px",
    borderRadius: "12px", font: "11.5px/1.65 ui-monospace, Menlo, Consolas, monospace",
    border: "1px solid rgba(160,200,255,.28)", backdropFilter: "blur(10px)",
    pointerEvents: "none", minWidth: "250px", whiteSpace: "pre-wrap",
    boxShadow: "0 10px 40px rgba(0,0,0,.45)",
  });
  document.body.appendChild(debugPanel);
  return debugPanel;
}

window.addEventListener("keydown", (e) => {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === "d" || e.key === "D") {
    debugOn = !debugOn;
    const p = ensureDebugPanel();
    p.style.display = debugOn ? "block" : "none";
  }
  if (e.key === "v" || e.key === "V") trackingVisible = !trackingVisible;
  if (e.key === "r" || e.key === "R") resetGestureState();
  if (e.key === "p" || e.key === "P") {
    const on = togglePreviewMode();
    showToast(on ? "净屏观赏 · 点右上「退出观赏」或按 P 返回" : "已退出净屏观赏", 2000);
  }
});

bus.on("ui:reset-gesture", clearGestureRuntimeState);
function renderDebug(text) {
  if (!debugOn) return;
  ensureDebugPanel().textContent = text;
}

/* ============================================================
   一、Toast
   ============================================================ */
let toastTimer = null;
function showToast(msg, dur = 2400) {
  els.toastText.textContent = msg;
  els.toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("is-visible"), dur);
}
bus.on("ui:toast", ({ msg, dur }) => showToast(msg, dur));

/* ============================================================
   一·五、题字（To: xxx）
   ============================================================ */
const DEDICATION_KEY = "xmas-dedication-v1";
let dedicationText = "亲爱的";

function fitName(el, text) {
  const chars = [...(text || "")];
  const n = chars.length;
  const width = chars.reduce((s, c) => s + (/[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(c) ? 1 : 0.58), 0) || 1;
  const isNarrow = window.innerWidth <= 720;
  const maxFont = isNarrow ? 26 : 44;
  const minFont = isNarrow ? 15 : 16;
  const maxLineWidth = isNarrow ? 7 : 9;
  let size = maxFont;
  if (width > maxLineWidth) size = (maxFont * maxLineWidth * 3) / (width * 2.0);
  size = Math.max(minFont, Math.min(maxFont, Math.round(size)));
  el.style.setProperty("--name-size", size + "px");
  el.style.letterSpacing = n > 24 ? "0.01em" : "0.03em";
}

function applyDedication(text) {
  dedicationText = (text ?? "").trim();
  els.dedicationName.textContent = dedicationText;
  els.dedicationPreviewName.textContent = dedicationText;
  fitName(els.dedicationName, dedicationText);
  fitName(els.dedicationPreviewName, dedicationText);
}

function saveDedication() {
  const value = els.dedicationInput.value.trim();
  applyDedication(value);
  try { localStorage.setItem(DEDICATION_KEY, dedicationText); } catch (e) {}
  closeDedicationEditor();
  showToast(value ? "这份心意，已刻上这棵树 ✦" : "已清空题字", 2400);
}

function openDedicationEditor() {
  els.dedicationInput.value = dedicationText;
  updateDedicationCount();
  fitName(els.dedicationPreviewName, dedicationText);
  els.dedicationEditor.classList.add("is-open");
  root.classList.add("panel-open");
  setTimeout(() => { els.dedicationInput.focus(); els.dedicationInput.setSelectionRange(999, 999); }, 260);
}
function closeDedicationEditor() {
  els.dedicationEditor.classList.remove("is-open");
  root.classList.remove("panel-open");
}
function updateDedicationCount() {
  els.dedicationCount.textContent = els.dedicationInput.value.length + " 字";
}

els.dedicationEdit.addEventListener("click", (e) => { e.stopPropagation(); openDedicationEditor(); });
els.dedicationEditorClose.addEventListener("click", closeDedicationEditor);
els.dedicationEditorScrim.addEventListener("click", closeDedicationEditor);
els.dedicationEditorSave.addEventListener("click", saveDedication);
els.dedicationInput.addEventListener("input", () => {
  updateDedicationCount();
  fitName(els.dedicationPreviewName, els.dedicationInput.value);
  els.dedicationPreviewName.textContent = els.dedicationInput.value;
});
els.dedicationInput.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); saveDedication(); }
});
window.addEventListener("resize", () => {
  fitName(els.dedicationName, dedicationText);
  if (els.dedicationEditor.classList.contains("is-open")) fitName(els.dedicationPreviewName, els.dedicationInput.value);
});
(() => {
  let saved = "亲爱的";
  try { saved = localStorage.getItem(DEDICATION_KEY) ?? "亲爱的"; } catch (e) {}
  applyDedication(saved);
})();

/* ============================================================
   二、加载手部模型（按需懒加载）
   ============================================================ */
let modelLoadingPromise = null;
function ensureHandModel() {
  if (handLandmarker) return Promise.resolve(true);
  if (modelLoadingPromise) return modelLoadingPromise;
  modelLoadingPromise = (async () => {
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: "./hand_landmarker.task", delegate },
      numHands: 2,
      runningMode: "VIDEO",
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
    });
    try {
      const vision = await FilesetResolver.forVisionTasks("./vendor/mediapipe/wasm");
      try {
        handLandmarker = await HandLandmarker.createFromOptions(vision, opts("GPU"));
      } catch (e) {
        const visionCpu = await FilesetResolver.forVisionTasks("./vendor/mediapipe/wasm");
        handLandmarker = await HandLandmarker.createFromOptions(visionCpu, opts("CPU"));
      }
      modelOk = true;
    } catch (err) {
      console.warn("手势模型加载失败", err);
      modelOk = false;
    } finally {
      modelResolve?.(modelOk);
    }
    return modelOk;
  })();
  return modelLoadingPromise;
}

/* ============================================================
   三、默认内置手势分类（开箱即用，几何判据 + 迟滞防抖）
   ============================================================ */
const CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],[0,17],
];

function angleAt(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1e-6;
  return Math.acos(clamp((v1x * v2x + v1y * v2y) / m, -1, 1)) * 180 / Math.PI;
}

function classifyHand(lm, handIdx) {
  const wrist = lm[0];
  const scale = Math.max(dist2(wrist, lm[9]), 0.02);
  const fingers = [[5,6,8], [9,10,12], [13,14,16], [17,18,20]];
  let total = 0;
  const exts = [];
  for (const [mcp, pip, tip] of fingers) {
    const deg = angleAt(lm[mcp], lm[pip], lm[tip]);
    const angleExt = clamp((deg - 60) / 82);
    const mcpD = dist2(lm[mcp], wrist);
    const tipD = dist2(lm[tip], wrist);
    const distExt = clamp((tipD / (mcpD + 1e-6) - 1.08) / 0.55);
    const e = clamp(angleExt * 0.7 + distExt * 0.3);
    exts.push(e);
    total += e;
  }
  const openness = total / 4;
  const idx = exts[0];
  const othersMax = Math.max(exts[1], exts[2], exts[3]);
  const othersAvg = (exts[1] + exts[2] + exts[3]) / 3;
  const indexBend = angleAt(lm[5], lm[6], lm[8]);
  const tipD = [8, 12, 16, 20].map((i) => dist2(lm[i], wrist));
  const indexReach = tipD[0] / ((tipD[1] + tipD[2] + tipD[3]) / 3 + 1e-6);
  const pinchRatio = dist2(lm[4], lm[8]) / scale;
  const fingersCurled = othersAvg < 0.34;
  const tHand = performance.now();

  const wasFist = fistStates[handIdx];
  const fist = wasFist ? openness < 0.36 : openness < 0.28;
  fistStates[handIdx] = fist;

  const wasOpen = openStates[handIdx];
  const open = wasOpen ? openness > 0.42 : openness > 0.52;
  openStates[handIdx] = open;

  const wasPinch = pinchStates[handIdx];
  const pinchStrict = pinchRatio < 0.38;
  let pinch = wasPinch ? pinchRatio < 0.55 : pinchStrict;
  if (pinchStrict) pinchSince[handIdx] = tHand;
  else if (wasPinch && tHand - pinchSince[handIdx] > HYST_HOLD_MS) pinch = false;
  if (fingersCurled) pinch = false;
  pinchStates[handIdx] = pinch;

  const ringClosed = pinchRatio < 0.58;
  const threeFingersUp = exts[1] > 0.48 && exts[2] > 0.48 && exts[3] > 0.48;
  const wasOk = okStates[handIdx];
  const okStrict = ringClosed && threeFingersUp;
  const okLoose = pinchRatio < 0.7 && exts[1] > 0.4 && exts[2] > 0.4 && exts[3] > 0.4;
  let ok = wasOk ? okLoose : okStrict;
  if (okStrict) okSince[handIdx] = tHand;
  else if (wasOk && tHand - okSince[handIdx] > HYST_HOLD_MS) ok = false;

  const wasPoint = pointStates[handIdx];
  const pointOk = indexBend > 145 && indexReach > 1.22 && idx > othersMax + 0.06;
  const pointKeep = indexBend > 132 && indexReach > 1.14 && idx > othersMax + 0.02;
  let point = wasPoint ? pointKeep : pointOk;
  if (pointOk) pointSince[handIdx] = tHand;
  else if (wasPoint && tHand - pointSince[handIdx] > HYST_HOLD_MS) point = false;
  pointStates[handIdx] = point;

  if (ok) { point = false; pinch = false; }
  okStates[handIdx] = ok;

  const cx = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
  const cy = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;

  const ax = lm[17].x - lm[5].x, ay = lm[17].y - lm[5].y;
  const bx = lm[9].x - lm[0].x, by = lm[9].y - lm[0].y;
  const angleH = Math.atan2(ay, ax);
  const angleL = Math.atan2(by, bx) - Math.PI / 2;
  let diff = angleL - angleH;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  return {
    openness, fist, open, pinch, point, ok, palmAngle: angleH + diff * 0.5, exts, pinchRatio,
    palm: { x: cx, y: cy },
    pinchPoint: { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 },
    index: { x: lm[8].x, y: lm[8].y },
  };
}

function updateGesture(results) {
  const list = results.landmarks || [];
  currentLandmarks = list;
  gesture.handCount = list.length;
  gesture.handPresent = list.length > 0;

  if (list.length === 0) {
    smoothOpenness += (0 - smoothOpenness) * 0.2;
    smoothScale += (1 - smoothScale) * 0.15;
    smoothSpin += (0 - smoothSpin) * 0.2;
    gesture.openness = smoothOpenness;
    gesture.pinch = false;
    gesture.point = false;
    gesture.scale = smoothScale;
    gesture.spin = smoothSpin;
    gesture.palmDX = 0;
    gesture.palmDY = 0;
    gesture.ok = false;
    okDwellFrames = 0;
    okPrev = false;
    lastPalmAngle = null;
    prevPalmX = null;
    prevPalmY = null;
    pointStates[0] = pointStates[1] = false;
    pinchStates[0] = pinchStates[1] = false;
    okStates[0] = okStates[1] = false;
    fistStates[0] = fistStates[1] = false;
    openStates[0] = openStates[1] = false;
    gesture.pathActive = false;
    gesture.mode = "idle";
    return list;
  }

  const hs = list.map((lm, i) => classifyHand(lm, i));
  for (let i = hs.length; i < 2; i++) {
    pinchStates[i] = pointStates[i] = okStates[i] = fistStates[i] = openStates[i] = false;
  }

  const rawOpenness = hs.reduce((s, h) => s + h.openness, 0) / hs.length;
  smoothOpenness += (rawOpenness - smoothOpenness) * 0.32;
  gesture.openness = smoothOpenness;

  const okNow = hs.some(h => h.ok);
  gesture.pinch = hs.some(h => h.pinch) && !okNow;
  gesture.point = hs.some(h => h.point) && !okNow;
  gesture.ok = okNow;

  if (okNow) okDwellFrames++;
  else okDwellFrames = 0;
  const okStable = okDwellFrames >= 3;

  const tOk = now();
  const mlDriving = learnConfig.takeover && !learnConfig.previewMode && (gesture.mlConfidence >= 0.42);
  if (okStable && !okPrev && tOk > okCooldownUntil && !mlDriving) {
    gesture.okPulse++;
    okCooldownUntil = tOk + 2600;
  }
  okPrev = okStable;

  let pointerIdx = hs.findIndex(h => h.point);
  if (pointerIdx < 0) pointerIdx = hs.findIndex(h => h.pinch);
  if (pointerIdx < 0) pointerIdx = 0;
  leadHandIdx = pointerIdx;
  const pointer = hs[pointerIdx] || hs[0];
  const pincer = hs.find(h => h.pinch) || pointer;

  const tNow = now();
  const pa = pointer.palmAngle;
  let spinActive = false;
  if (lastPalmAngle !== null && tNow - lastPalmAngleTime < 100) {
    let d = pa - lastPalmAngle;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) > 0.014) {
      const dtSec = Math.max((tNow - lastPalmAngleTime) / 1000, 0.016);
      let rawSpin = clamp((d / dtSec) * 1.7, -3.2, 3.2);
      if (Math.abs(rawSpin) < 0.28) rawSpin = 0;
      smoothSpin += (-rawSpin - smoothSpin) * 0.5;
      spinActive = Math.abs(rawSpin) > 0;
    } else smoothSpin *= 0.82;
  }
  const indexLeading = gesture.point || gesture.pinch || gesture.ok;
  if (indexLeading) { smoothSpin = 0; spinActive = false; }
  if (!spinActive) smoothSpin *= 0.94;
  lastPalmAngle = pa;
  lastPalmAngleTime = tNow;
  gesture.spin = smoothSpin;
  gesture.spinActive = Math.abs(smoothSpin) > 0.1 && !indexLeading;
  if (!gesture.spinActive) gesture.spin = 0;

  const mx = (p) => 1 - p.x;
  gesture.indexX = mx(pointer.index);
  gesture.indexY = pointer.index.y;
  gesture.pointX = mx(pointer.index);
  gesture.pointY = pointer.index.y;
  gesture.pinchX = mx(pincer.pinchPoint);
  gesture.pinchY = pincer.pinchPoint.y;

  const newPalmX = mx(pointer.palm);
  const newPalmY = pointer.palm.y;
  if (prevPalmX !== null && prevPalmY !== null) {
    const rawDX = newPalmX - prevPalmX;
    const rawDY = newPalmY - prevPalmY;
    gesture.palmDX = Math.abs(rawDX) > 0.0022 ? clamp(rawDX, -0.1, 0.1) : 0;
    gesture.palmDY = Math.abs(rawDY) > 0.0022 ? clamp(rawDY, -0.1, 0.1) : 0;
  } else {
    gesture.palmDX = 0;
    gesture.palmDY = 0;
  }
  prevPalmX = newPalmX;
  prevPalmY = newPalmY;
  gesture.palmX = newPalmX;
  gesture.palmY = newPalmY;

  let rawScale;
  if (hs.length >= 2) {
    const span = dist2(hs[0].palm, hs[1].palm);
    rawScale = lerp(0.72, 1.62, smoothstep(0.12, 0.68, span));
  } else {
    rawScale = 0.84 + 0.34 * gesture.openness;
  }
  smoothScale += (rawScale - smoothScale) * 0.18;
  gesture.scale = smoothScale;

  gesture.palmPath.push({ x: gesture.palmX, y: gesture.palmY, t: now() });
  const cutoff = now() - 1400;
  while (gesture.palmPath.length && gesture.palmPath[0].t < cutoff) gesture.palmPath.shift();
  if (gesture.palmPath.length > 48) gesture.palmPath.shift();
  gesture.pathActive = gesture.palmPath.length > 3;

  const isFist = hs.every(h => h.fist);
  gesture.mode = gesture.ok ? "ok"
    : gesture.point ? "point"
    : gesture.pinch ? "pinch"
    : gesture.spinActive ? "spin"
    : isFist || gesture.openness < 0.32 ? "fist"
    : "open";

  return list;
}

/* ============================================================
   四、2D 绘制
   ============================================================ */
function drawOverlay(landmarksList) {
  const w = els.overlay.width, h = els.overlay.height;
  overlayCtx.clearRect(0, 0, w, h);
  const accent = gesture.pinch ? "#ffe6a8" : gesture.point ? "#bfe9d3" : "#f0d9a6";
  landmarksList.forEach((lm) => {
    overlayCtx.strokeStyle = accent;
    overlayCtx.globalAlpha = 0.85;
    overlayCtx.lineWidth = Math.max(2, w / 420);
    overlayCtx.lineCap = "round";
    for (const [a, b] of CONNECTIONS) {
      overlayCtx.beginPath();
      overlayCtx.moveTo(lm[a].x * w, lm[a].y * h);
      overlayCtx.lineTo(lm[b].x * w, lm[b].y * h);
      overlayCtx.stroke();
    }
    for (const p of lm) {
      overlayCtx.beginPath();
      overlayCtx.arc(p.x * w, p.y * h, Math.max(2.4, w / 340), 0, Math.PI * 2);
      overlayCtx.fillStyle = "rgba(255,232,184,0.9)";
      overlayCtx.fill();
    }
    overlayCtx.globalAlpha = 1;
  });
}

function resizeTrail() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  els.trail.width = Math.floor(window.innerWidth * dpr);
  els.trail.height = Math.floor(window.innerHeight * dpr);
  els.trail.style.width = window.innerWidth + "px";
  els.trail.style.height = window.innerHeight + "px";
  trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeTrail);
resizeTrail();

function drawTrail() {
  const W = window.innerWidth, H = window.innerHeight;
  trailCtx.clearRect(0, 0, W, H);
  if (!appState.cameraOn || appState.experienceMode === "atmosphere") return;
  const path = gesture.palmPath;
  if (path.length >= 3) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const age = clamp((now() - b.t) / 1400);
      const alpha = (1 - age) * 0.5;
      if (alpha <= 0) continue;
      trailCtx.beginPath();
      trailCtx.moveTo(a.x * W, a.y * H);
      trailCtx.lineTo(b.x * W, b.y * H);
      trailCtx.strokeStyle = `rgba(255,220,150,${alpha})`;
      trailCtx.lineWidth = (1 - age) * 5 + 1;
      trailCtx.lineCap = "round";
      trailCtx.stroke();
    }
  }
}

/* ============================================================
   五、HUD & OK 文案 & 大图查看器
   ============================================================ */
function updateHUD() {
  const label = {
    idle: ["等待手势", "伸出手掌，左右/上下移动即可转树", 0.15],
    fist: ["握拳 · 聚合", "星光收拢，化作一棵圣诞树", 1 - gesture.openness],
    open: ["张开 · 旋转绽放", "移动手掌可上下左右转树，开合可缩放", gesture.openness],
    pinch: ["捏合 · 悬浮", "星光悬停散开，看着这棵树", 0.9],
    spin: ["旋掌 · 转动", "顺 / 逆时针转动手掌，让树旋转", 0.7],
    point: ["指尖 · 牵引", "食指牵引星光，让光随笔尖流动", 1],
    ok: ["OK · 心愿", "星光四散，一句只给你的话", 1],
  }[gesture.mode] || ["等待手势", "", 0.2];

  els.gestureTitle.textContent = label[0];
  els.gestureSub.textContent = label[1];
  els.gestureMeter.style.transform = `scaleX(${clamp(label[2], 0.08, 1)})`;

  const dockMode = gesture.mode === "pinch" ? "point" : gesture.mode;
  els.gestureDock.querySelectorAll(".gesture-item").forEach(item => {
    item.classList.toggle("is-active", item.dataset.gesture === dockMode);
  });

  els.handCount.textContent = gesture.handCount + " / 2";
  els.cameraPanel.classList.toggle("is-tracking", gesture.handPresent);
  els.videoPlaceholder.style.opacity = gesture.handPresent ? "0" : "1";
}

const WISHES = [
  ["愿你所念，皆有回响", "may it echo back"],
  ["山高水长，后会有期", "until we meet again"],
  ["愿你被这世界温柔以待", "be gentle with you"],
  ["愿你的孤独，都有星光作伴", "stars keep you company"],
  ["慢慢来，好戏都在烟火里", "good things take time"],
  ["人间值得，你也值得", "you are worth it too"],
  ["愿风雪之后，皆是坦途", "smooth roads ahead"],
  ["星河滚烫，你是人间理想", "you are the ideal"],
  ["愿你手中有光，眼里有海", "light in hand, sea in eyes"],
  ["此去经年，愿你平安喜乐", "peace be with you"],
];

function showWishQuote() {
  if (wishAnimating) return;
  let i = Math.floor(Math.random() * WISHES.length);
  if (i === lastWishIndex) i = (i + 1) % WISHES.length;
  lastWishIndex = i;
  const [zh, en] = WISHES[i];
  els.wishQuoteText.textContent = zh;
  els.wishQuoteEn.textContent = en;
  wishAnimating = true;
  gesture.wishActive = true;

  const q = els.wishQuote;
  const text = els.wishQuoteText;
  const enEl = els.wishQuoteEn;
  const orn = q.querySelector(".wish-quote__ornament");
  [q, text, enEl, orn].forEach(el => { el.getAnimations().forEach(a => a.cancel()); });
  q.classList.add("is-visible");
  const ease = "cubic-bezier(0.16,1,0.3,1)";
  q.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: ease, fill: "forwards" });
  orn.animate([{ opacity: 0, transform: "scaleX(0.4)" }, { opacity: 1, transform: "scaleX(1)" }], { duration: 900, delay: 120, easing: ease, fill: "forwards" });
  text.animate([{ opacity: 0, transform: "translateY(22px)", filter: "blur(12px)" }, { opacity: 1, transform: "translateY(0)", filter: "blur(0)" }], { duration: 1100, delay: 180, easing: ease, fill: "forwards" });
  enEl.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 800, delay: 560, easing: ease, fill: "forwards" });

  setTimeout(() => {
    q.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: "ease-in", fill: "forwards" });
    setTimeout(() => {
      q.classList.remove("is-visible");
      wishAnimating = false;
      gesture.wishActive = false;
    }, 900);
  }, 3600);
}

let lastOkPulse = 0;
function watchOkPulse() {
  if (gesture.okPulse !== lastOkPulse) {
    lastOkPulse = gesture.okPulse;
    showWishQuote();
  }
}

function openViewer(rec) {
  if (!rec) return;
  if (viewerState.open && viewerState.id === rec.id) return;
  closeViewer(true);
  els.viewerImage.src = rec.src;
  els.viewerTitle.textContent = rec.caption || "圣诞回忆";
  els.viewerDesc.textContent = "有些光，只想与你一起收藏。";
  els.viewer.classList.add("is-open");
  root.classList.add("viewer-open");
  viewerState = { open: true, id: rec.id, anim: null, capAnim: null, closeAnim: null };
  highlightPhoto(rec.id, true);
  clearTimeout(viewerAutoCloseTimer);
  viewerAutoCloseTimer = setTimeout(() => {
    if (viewerState.open && viewerState.id === rec.id) closeViewer();
  }, 3000);
}

function closeViewer(silent = false) {
  clearTimeout(viewerAutoCloseTimer);
  if (viewerState.id !== null) highlightPhoto(viewerState.id, false);
  viewerState = { open: false, id: null, anim: null, capAnim: null, closeAnim: null };
  els.viewer.classList.remove("is-open");
  root.classList.remove("viewer-open");
}

els.viewerClose.addEventListener("click", () => closeViewer());
els.viewer.querySelector(".photo-viewer__backdrop").addEventListener("click", () => closeViewer());
bus.on("photo:clicked", (rec) => {
  syncPhotoDiyUI();
  openViewer(rec);
});

/* ============================================================
   六、点击放置模式（礼物盒落地面 / 照片落树身）
   ============================================================ */
function setPlaceMode(mode) {
  appState.placeMode = mode;
  if (!mode) {
    els.placeBanner.hidden = true;
    return;
  }
  els.placeBanner.hidden = false;
  els.placeBannerText.textContent = mode === "gift"
    ? "🎁 请点击树底座周围任意地面位置放置礼物盒"
    : "🖼️ 请点击圣诞树任意位置放置当前选中照片";
}

els.placeCancelBtn.addEventListener("click", () => setPlaceMode(null));

bus.on("place:gift-at", ({ x, z }) => {
  const rec = addGift({ x, z, color: els.diyGiftColor.value });
  saveDiySettings();
  setPlaceMode(null);
  showToast(`已将礼物盒放置到 (${x}, ${z}) ✦`);
});

bus.on("place:photo-at", ({ t, angle }) => {
  const pid = appState.selectedPhotoId || photos[0]?.id;
  if (!pid) { setPlaceMode(null); return; }
  updatePhotoPlacement(pid, { t, angle });
  syncPhotoDiyUI();
  setPlaceMode(null);
  showToast(`已将照片移动到所选位置 ✦`);
});

/* ============================================================
   七、照片墙、全局拖图与照片位置 DIY
   ============================================================ */
function syncPhotoDiyUI() {
  const has = photos.length > 0;
  els.diyPhotoEmpty.hidden = has;
  els.diyPhotoControls.hidden = !has;
  if (!has) return;

  if (!photos.some(p => p.id === appState.selectedPhotoId)) {
    appState.selectedPhotoId = photos[photos.length - 1].id;
  }

  els.diyPhotoSelect.innerHTML = "";
  photos.forEach((p, idx) => {
    const opt = document.createElement("option");
    opt.value = String(p.id);
    opt.textContent = `${idx + 1}. ${p.caption || "照片"}`;
    if (p.id === appState.selectedPhotoId) opt.selected = true;
    els.diyPhotoSelect.appendChild(opt);
  });

  const cur = photos.find(p => p.id === appState.selectedPhotoId);
  if (cur) {
    els.diyPhotoT.value = String(cur.t ?? 0.5);
    els.valPhotoT.textContent = `${Math.round((cur.t ?? 0.5) * 100)}%`;
    const ang = ((cur.angle ?? 0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    els.diyPhotoAngle.value = String(ang.toFixed(2));
    els.valPhotoAngle.textContent = `${Math.round(ang * 180 / Math.PI)}°`;
    els.diyPhotoRad.value = String(cur.radiusOffset ?? 0.35);
    els.valPhotoRad.textContent = Number(cur.radiusOffset ?? 0.35).toFixed(2);
    els.diyPhotoScale.value = String(cur.scale ?? 1);
    els.valPhotoScale.textContent = Number(cur.scale ?? 1).toFixed(2);
  }
}

function renderMemory() {
  els.memoryList.innerHTML = "";
  photos.forEach((rec, i) => {
    const card = document.createElement("div");
    card.className = "memory-card";
    card.tabIndex = 0;
    const img = document.createElement("img");
    img.src = rec.src;
    img.alt = rec.caption;
    card.appendChild(img);
    const idx = document.createElement("span");
    idx.className = "memory-card__index";
    idx.textContent = String(i + 1).padStart(2, "0");
    card.appendChild(idx);
    const title = document.createElement("span");
    title.className = "memory-card__title";
    title.textContent = rec.caption;
    card.appendChild(title);
    const del = document.createElement("button");
    del.className = "memory-card__remove";
    del.setAttribute("aria-label", "删除照片");
    del.textContent = "×";
    del.addEventListener("click", (e) => { e.stopPropagation(); removePhoto(rec.id); });
    card.appendChild(del);
    card.addEventListener("click", () => {
      appState.selectedPhotoId = rec.id;
      syncPhotoDiyUI();
      closeMemory();
      openViewer(rec);
    });
    els.memoryList.appendChild(card);
  });
  els.memoryCount.textContent = String(photos.length).padStart(2, "0");
  syncPhotoDiyUI();
}
bus.on("photo:added", renderMemory);
bus.on("photo:removed", renderMemory);
bus.on("photo:cleared", renderMemory);
bus.on("photo:updated", syncPhotoDiyUI);
renderMemory();

function openMemory() {
  els.memoryPanel.classList.add("is-open");
  els.memoryScrim.classList.add("is-open");
  root.classList.add("panel-open");
}
function closeMemory() {
  els.memoryPanel.classList.remove("is-open");
  els.memoryScrim.classList.remove("is-open");
  root.classList.remove("panel-open");
}
els.memoryBtn.addEventListener("click", openMemory);
els.memoryClose.addEventListener("click", closeMemory);
els.memoryScrim.addEventListener("click", closeMemory);

function addFiles(files) {
  const imageFiles = [...(files || [])].filter(f =>
    f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(f.name || "")
  );
  if (!imageFiles.length) { showToast("请选择 JPG 或 PNG 图片文件"); return; }
  let loaded = 0;
  for (const f of imageFiles) {
    const reader = new FileReader();
    reader.onload = (e) => {
      addPhoto(e.target.result, (f.name || "回忆照片").replace(/\.[^.]+$/, ""));
      loaded++;
      if (loaded === imageFiles.length) showToast(`已将 ${loaded} 张照片挂上树 ✦`);
    };
    reader.readAsDataURL(f);
  }
}

els.dropzone.addEventListener("click", () => els.fileInput.click());
els.fileInput.addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
["dragenter", "dragover"].forEach(ev => els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.add("is-dragging"); }));
["dragleave", "drop"].forEach(ev => els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.remove("is-dragging"); }));
els.dropzone.addEventListener("drop", (e) => { e.stopPropagation(); addFiles(e.dataTransfer.files); });

els.textAdd.addEventListener("click", () => {
  const text = els.textInput.value.trim();
  if (!text) return;
  const tokens = text.split(/[\s,，、;；]+/).filter(Boolean);
  const valid = tokens.filter(t => /^https?:\/\//i.test(t) || /^data:image\//i.test(t) || /\.(png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(t));
  if (!valid.length) { showToast("没识别到图片链接"); return; }
  valid.forEach((url, i) => addPhoto(url, `回忆 ${i + 1}`));
  els.textInput.value = "";
});

function handleClearAllPhotos() {
  if (!photos.length) { showToast("树上还没有照片"); return; }
  clearPhotos();
  showToast("已清空树上全部照片");
}
els.diyClearPhotos.addEventListener("click", handleClearAllPhotos);
els.memoryClearAll.addEventListener("click", handleClearAllPhotos);

els.diyUploadBtn.addEventListener("click", () => els.diyPhotoInput.click());
els.diyPhotoInput.addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });

els.diyPhotoSelect.addEventListener("change", () => {
  appState.selectedPhotoId = Number(els.diyPhotoSelect.value);
  syncPhotoDiyUI();
});
els.diyPhotoDel.addEventListener("click", () => {
  if (appState.selectedPhotoId) removePhoto(appState.selectedPhotoId);
});
els.diyPhotoPlaceBtn.addEventListener("click", () => setPlaceMode("photo"));

[els.diyPhotoT, els.diyPhotoAngle, els.diyPhotoRad, els.diyPhotoScale].forEach(inp => {
  inp.addEventListener("input", () => {
    const pid = appState.selectedPhotoId;
    if (!pid) return;
    updatePhotoPlacement(pid, {
      t: Number(els.diyPhotoT.value),
      angle: Number(els.diyPhotoAngle.value),
      radiusOffset: Number(els.diyPhotoRad.value),
      scale: Number(els.diyPhotoScale.value),
    });
  });
});

let globalDragDepth = 0;
window.addEventListener("dragenter", (e) => {
  if (!e.dataTransfer?.types?.includes("Files")) return;
  e.preventDefault(); globalDragDepth++;
  els.globalDropOverlay.classList.add("is-active");
});
window.addEventListener("dragover", (e) => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); });
window.addEventListener("dragleave", (e) => {
  if (!e.dataTransfer?.types?.includes("Files")) return;
  globalDragDepth = Math.max(0, globalDragDepth - 1);
  if (globalDragDepth === 0) els.globalDropOverlay.classList.remove("is-active");
});
window.addEventListener("drop", (e) => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault(); globalDragDepth = 0;
  els.globalDropOverlay.classList.remove("is-active");
  addFiles(e.dataTransfer.files);
});

/* ============================================================
   八、树形 / 风雪 / 彩带 / 礼物盒 DIY 绑定
   ============================================================ */
function syncGiftDiyUI() {
  const list = appState.gifts;
  els.diyGiftCount.textContent = String(list.length);
  els.diyGiftsToggle.checked = !!appState.giftsVisible;
  const has = list.length > 0;
  els.diyGiftEmpty.hidden = has;
  els.diyGiftControls.hidden = !has;
  if (!has) return;

  if (!list.some(g => g.id === appState.selectedGiftId)) {
    appState.selectedGiftId = list[list.length - 1].id;
  }

  const colorNames = { red: "红", green: "绿", gold: "金", blue: "蓝" };
  els.diyGiftSelect.innerHTML = "";
  list.forEach((g, idx) => {
    const opt = document.createElement("option");
    opt.value = String(g.id);
    opt.textContent = `礼物 #${idx + 1} (${colorNames[g.color] || g.color})`;
    if (g.id === appState.selectedGiftId) opt.selected = true;
    els.diyGiftSelect.appendChild(opt);
  });

  const cur = list.find(g => g.id === appState.selectedGiftId);
  if (cur) {
    els.diyGiftX.value = String(cur.x);
    els.valGiftX.textContent = Number(cur.x).toFixed(1);
    els.diyGiftZ.value = String(cur.z);
    els.valGiftZ.textContent = Number(cur.z).toFixed(1);
    els.diyGiftSize.value = String(cur.size);
    els.valGiftSize.textContent = Number(cur.size).toFixed(2);
    els.diyGiftRot.value = String(cur.rotY);
    els.valGiftRot.textContent = `${Math.round(cur.rotY * 180 / Math.PI)}°`;
  }
}

bus.on("gifts:changed", syncGiftDiyUI);

function syncDiyUI() {
  // 树与雪
  els.diyTreeStyles.querySelectorAll(".diy-seg-btn").forEach(b => {
    b.classList.toggle("is-active", b.dataset.treeStyle === appState.treeStyle);
  });
  els.diyTrunkToggle.checked = !!appState.showTrunk;
  els.diyTopperStyles.querySelectorAll(".diy-seg-btn").forEach(b => {
    b.classList.toggle("is-active", b.dataset.topper === appState.topperStyle);
  });
  els.diyTreeX.value = String(appState.treePosX); els.valTreeX.textContent = Number(appState.treePosX).toFixed(1);
  els.diyTreeY.value = String(appState.treePosY); els.valTreeY.textContent = Number(appState.treePosY).toFixed(1);
  els.diyTreeScale.value = String(appState.treeScale); els.valTreeScale.textContent = Number(appState.treeScale).toFixed(2);
  els.diyWind.value = String(appState.windStrength); els.valWind.textContent = Number(appState.windStrength).toFixed(1);

  // 主题
  els.diyThemes.querySelectorAll(".diy-theme-btn").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.theme === appState.theme);
  });
  els.diyCustomColors.hidden = appState.theme !== "custom";
  els.diyColorPrimary.value = appState.customPrimary;
  els.diyColorGlow.value = appState.customGlow;
  els.diyCustomSwatch.style.background = `linear-gradient(135deg, ${appState.customPrimary}, ${appState.customGlow})`;

  // 彩带
  els.diyRibbonToggle.checked = !!appState.ribbon;
  els.diyRibStart.value = String(appState.ribbonCfg.startT);
  els.valRibStart.textContent = `${Math.round(appState.ribbonCfg.startT * 100)}%`;
  els.diyRibEnd.value = String(appState.ribbonCfg.endT);
  els.valRibEnd.textContent = `${Math.round(appState.ribbonCfg.endT * 100)}%`;
  els.diyRibTurns.value = String(appState.ribbonCfg.turns);
  els.valRibTurns.textContent = Number(appState.ribbonCfg.turns).toFixed(1);
  els.diyRibOffset.value = String(appState.ribbonCfg.offset);
  els.valRibOffset.textContent = Number(appState.ribbonCfg.offset).toFixed(2);
  els.diyRibWidth.value = String(appState.ribbonCfg.width);
  els.valRibWidth.textContent = Number(appState.ribbonCfg.width).toFixed(1);

  syncGiftDiyUI();
  syncPhotoDiyUI();
}

// Tabs 切换
els.diyTabs.addEventListener("click", (e) => {
  const tab = e.target.closest(".diy-tab");
  if (!tab) return;
  const name = tab.dataset.tab;
  els.diyTabs.querySelectorAll(".diy-tab").forEach(t => t.classList.toggle("is-active", t === tab));
  els.diyPanel.querySelectorAll(".diy-pane").forEach(p => p.classList.toggle("is-active", p.dataset.pane === name));
});
els.diyCollapseBtn.addEventListener("click", () => els.diyPanel.classList.toggle("is-collapsed"));

// 树形、树干、树顶、位置、风雪
els.diyTreeStyles.addEventListener("click", (e) => {
  const btn = e.target.closest(".diy-seg-btn");
  if (!btn) return;
  setTreeStyle(btn.dataset.treeStyle);
  syncDiyUI();
  saveDiySettings();
});
els.diyTrunkToggle.addEventListener("change", () => {
  setTrunkVisible(els.diyTrunkToggle.checked);
  saveDiySettings();
});
els.diyTopperStyles.addEventListener("click", (e) => {
  const btn = e.target.closest(".diy-seg-btn");
  if (!btn) return;
  setTopperStyle(btn.dataset.topper);
  syncDiyUI();
  saveDiySettings();
});
[els.diyTreeX, els.diyTreeY, els.diyTreeScale, els.diyWind].forEach(inp => {
  inp.addEventListener("input", () => {
    appState.treePosX = Number(els.diyTreeX.value);
    appState.treePosY = Number(els.diyTreeY.value);
    appState.treeScale = Number(els.diyTreeScale.value);
    appState.windStrength = Number(els.diyWind.value);
    applyTreeStageTransform();
    syncDiyUI();
    saveDiySettings();
  });
});
els.diyTreeReset.addEventListener("click", () => {
  appState.treePosX = 0; appState.treePosY = 0; appState.treeScale = 1; appState.windStrength = 1;
  applyTreeStageTransform();
  syncDiyUI();
  saveDiySettings();
  showToast("已重置圣诞树位置与风雪强度");
});

// 主题
els.diyThemes.addEventListener("click", (e) => {
  const btn = e.target.closest(".diy-theme-btn");
  if (!btn) return;
  appState.theme = btn.dataset.theme;
  syncDiyUI();
  saveDiySettings();
});
els.diyColorPrimary.addEventListener("input", () => {
  appState.customPrimary = els.diyColorPrimary.value;
  appState.theme = "custom";
  syncDiyUI(); saveDiySettings();
});
els.diyColorGlow.addEventListener("input", () => {
  appState.customGlow = els.diyColorGlow.value;
  appState.theme = "custom";
  syncDiyUI(); saveDiySettings();
});

// 彩带 DIY
els.diyRibbonToggle.addEventListener("change", () => {
  setRibbonVisible(els.diyRibbonToggle.checked);
  saveDiySettings();
});
[els.diyRibStart, els.diyRibEnd, els.diyRibTurns, els.diyRibOffset, els.diyRibWidth].forEach(inp => {
  inp.addEventListener("input", () => {
    appState.ribbonCfg.startT = Number(els.diyRibStart.value);
    appState.ribbonCfg.endT = Number(els.diyRibEnd.value);
    appState.ribbonCfg.turns = Number(els.diyRibTurns.value);
    appState.ribbonCfg.offset = Number(els.diyRibOffset.value);
    appState.ribbonCfg.width = Number(els.diyRibWidth.value);
    rebuildRibbon();
    syncDiyUI();
    saveDiySettings();
  });
});
els.diyRibbonReset.addEventListener("click", () => {
  Object.assign(appState.ribbonCfg, { startT: 0.04, endT: 0.94, turns: 5.5, offset: 0.25, width: 1.0 });
  rebuildRibbon();
  syncDiyUI();
  saveDiySettings();
});

// 礼物盒 DIY（默认 0 个）
els.diyGiftsToggle.addEventListener("change", () => {
  setGiftsVisible(els.diyGiftsToggle.checked);
  saveDiySettings();
});
els.diyGiftAdd.addEventListener("click", () => {
  addGift({ color: els.diyGiftColor.value });
  saveDiySettings();
  showToast("已添加一个礼物盒 🎁");
});
els.diyGiftPlaceBtn.addEventListener("click", () => setPlaceMode("gift"));
els.diyGiftClear.addEventListener("click", () => {
  clearGifts();
  saveDiySettings();
  showToast("已清空全部礼物盒");
});
els.diyGiftSelect.addEventListener("change", () => {
  appState.selectedGiftId = Number(els.diyGiftSelect.value);
  syncGiftDiyUI();
});
els.diyGiftDel.addEventListener("click", () => {
  if (appState.selectedGiftId) {
    removeGift(appState.selectedGiftId);
    saveDiySettings();
  }
});
[els.diyGiftX, els.diyGiftZ, els.diyGiftSize, els.diyGiftRot].forEach(inp => {
  inp.addEventListener("input", () => {
    if (!appState.selectedGiftId) return;
    updateGiftPosition(appState.selectedGiftId, {
      x: Number(els.diyGiftX.value),
      z: Number(els.diyGiftZ.value),
      size: Number(els.diyGiftSize.value),
      rotY: Number(els.diyGiftRot.value),
    });
    saveDiySettings();
  });
});

syncDiyUI();

/* ============================================================
   八·六、礼物盒祝福弹窗 & 编辑
   ============================================================ */
let lastBlessingIndex = -1;
function showRandomBlessing() {
  const list = appState.blessings.length ? appState.blessings : DEFAULT_BLESSINGS;
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === lastBlessingIndex) i = (i + 1) % list.length;
  lastBlessingIndex = i;
  els.blessingText.textContent = list[i];
  els.blessingModal.classList.add("is-open");
}
function closeBlessingModal() { els.blessingModal.classList.remove("is-open"); }

bus.on("gift:clicked", () => {
  syncGiftDiyUI();
  showRandomBlessing();
});
els.blessingClose.addEventListener("click", closeBlessingModal);
els.blessingScrim.addEventListener("click", closeBlessingModal);
els.blessingNext.addEventListener("click", showRandomBlessing);
els.blessingCustomize.addEventListener("click", () => { closeBlessingModal(); openBlessingEditor(); });

function openBlessingEditor() {
  els.blessingEditorInput.value = appState.blessings.join("\n");
  updateBlessingEditorCount();
  els.blessingEditor.classList.add("is-open");
  root.classList.add("panel-open");
}
function closeBlessingEditor() {
  els.blessingEditor.classList.remove("is-open");
  root.classList.remove("panel-open");
}
function updateBlessingEditorCount() {
  const lines = els.blessingEditorInput.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  els.blessingEditorCount.textContent = `${lines.length} 条`;
}
els.diyEditBlessings.addEventListener("click", openBlessingEditor);
els.blessingEditorClose.addEventListener("click", closeBlessingEditor);
els.blessingEditorScrim.addEventListener("click", closeBlessingEditor);
els.blessingEditorInput.addEventListener("input", updateBlessingEditorCount);
els.blessingEditorReset.addEventListener("click", () => {
  els.blessingEditorInput.value = DEFAULT_BLESSINGS.join("\n");
  updateBlessingEditorCount();
});
els.blessingEditorSave.addEventListener("click", () => {
  const lines = els.blessingEditorInput.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) { showToast("请至少保留 1 条祝福文案"); return; }
  appState.blessings = lines;
  saveDiySettings();
  closeBlessingEditor();
  showToast(`已保存 ${lines.length} 条礼物祝福 ✦`);
});

/* ============================================================
   九、模式切换 & 摄像头开关
   ============================================================ */
function updateModeUI() {
  const isAtmo = appState.experienceMode === "atmosphere";
  root.classList.toggle("is-atmosphere", isAtmo);
  els.atmosphereBtnLabel.textContent = isAtmo ? "交互模式" : "氛围模式";
  els.atmosphereBtn.setAttribute("aria-pressed", String(isAtmo));
}

function enterAtmosphereMode() {
  if (appState.experienceMode === "atmosphere") return;
  setPlaceMode(null);
  closeMemory();
  closeDedicationEditor();
  closeBlessingModal();
  closeBlessingEditor();
  if (learnConfig.previewMode) setPreviewMode(false);
  atmoHandWakeFrames = 0;
  setAtmosphereMode(true);
  updateModeUI();
  showToast("已进入斜 45° 风雪氛围模式 · 拖拽画面或点按钮返回", 2400);
}

function exitAtmosphereMode() {
  if (appState.experienceMode !== "atmosphere") return;
  atmoHandWakeFrames = 0;
  setAtmosphereMode(false);
  updateModeUI();
  showToast("已回到交互模式", 1600);
}

els.atmosphereBtn.addEventListener("click", () => {
  if (appState.experienceMode === "atmosphere") exitAtmosphereMode();
  else enterAtmosphereMode();
});

let canvasDragStart = null;
els.sceneCanvas.addEventListener("pointerdown", (e) => { canvasDragStart = { x: e.clientX, y: e.clientY }; });
els.sceneCanvas.addEventListener("pointermove", (e) => {
  if (!canvasDragStart || appState.experienceMode !== "atmosphere") return;
  if (Math.hypot(e.clientX - canvasDragStart.x, e.clientY - canvasDragStart.y) > 8) {
    canvasDragStart = null;
    exitAtmosphereMode();
  }
});
window.addEventListener("pointerup", () => { canvasDragStart = null; });

function syncCameraUI() {
  const on = !!appState.cameraOn;
  root.classList.toggle("is-live", on);
  els.cameraToggle.classList.toggle("is-on", on);
  els.cameraToggle.setAttribute("aria-pressed", String(on));
  els.cameraToggleLabel.textContent = on ? "摄像头：开" : "摄像头：关";
  els.moveHint.textContent = on
    ? "移动手掌左右/上下转树 · 握拳聚合 · 张开缩放 · OK 许愿（仍可同时用鼠标）✦"
    : "鼠标拖拽任意角度旋转 · 滚轮缩放 · 右上角可自由 DIY 树形/风雪/彩带/照片/礼物 ✦";
}

function stopCamera() {
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  loopRunning = false; lastVideoTime = -1;
  els.webcam.srcObject = null;
  els.webcam.classList.remove("is-playing");
  overlayCtx.clearRect(0, 0, els.overlay.width, els.overlay.height);
  trailCtx.clearRect(0, 0, els.trail.width, els.trail.height);
  els.cameraPanel.classList.remove("is-visible", "is-tracking");
  els.cameraPanel.classList.add("is-collapsed");
  appState.cameraOn = false;
  clearGestureRuntimeState();
  syncCameraUI();
  updateHUD();
  showToast("摄像头已关闭 · 已切回鼠标/触控操作", 2000);
}

async function startCamera() {
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("当前浏览器不支持摄像头，请使用鼠标/触控操作", 3000);
    return;
  }
  els.cameraToggleLabel.textContent = "加载中…";
  if (!handLandmarker) {
    const ok = await ensureHandModel();
    if (!ok || !handLandmarker) {
      syncCameraUI();
      showToast("手势模型未能加载，可继续使用鼠标/触控操作", 3200);
      return;
    }
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    els.webcam.srcObject = stream;
    await els.webcam.play();
    els.overlay.width = els.webcam.videoWidth || 640;
    els.overlay.height = els.webcam.videoHeight || 480;
    els.webcam.classList.add("is-playing");
    lastVideoTime = -1;
    appState.cameraOn = true;
    els.cameraPanel.classList.add("is-visible");
    els.cameraPanel.classList.remove("is-collapsed");
    syncCameraUI();
    startLoop();
    showToast("摄像头已开启 · 直接挥手或握拳即可交互 ✦", 3000);
  } catch (e) {
    stream = null;
    appState.cameraOn = false;
    syncCameraUI();
    showToast("未开启摄像头权限，已保持鼠标/触控模式", 3000);
  }
}

els.cameraToggle.addEventListener("click", () => {
  if (appState.cameraOn || stream) stopCamera();
  else startCamera();
});
els.cameraClose.addEventListener("click", () => {
  els.cameraPanel.classList.remove("is-visible");
  showToast("已收起预览小窗，手势追踪仍在运行", 1800);
});

initTrainer();
$("trainer-btn").addEventListener("click", showTrainer);

function enterCinema() { setPreviewMode(true); showToast("净屏观赏 · 点右上「退出观赏」或按 P 返回", 2400); }
function exitCinema() { setPreviewMode(false); showToast("已退出净屏观赏", 1400); }
els.cinemaBtn.addEventListener("click", () => { if (learnConfig.previewMode) exitCinema(); else enterCinema(); });
els.cinemaExit.addEventListener("click", exitCinema);

els.fullscreen.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (e) { showToast("全屏切换失败"); }
});
document.addEventListener("fullscreenchange", () => root.classList.toggle("is-fullscreen", !!document.fullscreenElement));

/* ============================================================
   十、手势检测循环 & 根目录图片自动上树
   ============================================================ */
function startLoop() {
  if (loopRunning) return;
  loopRunning = true;
  function frame(t) {
    if (!loopRunning) return;
    rafId = requestAnimationFrame(frame);
    if (!stream || !handLandmarker || els.webcam.readyState < 2) return;
    if (els.webcam.currentTime === lastVideoTime) return;
    lastVideoTime = els.webcam.currentTime;

    let results;
    try { results = handLandmarker.detectForVideo(els.webcam, t); }
    catch (e) { return; }

    const landmarks = updateGesture(results);
    if (appState.experienceMode === "atmosphere") {
      if (gesture.handPresent) atmoHandWakeFrames++;
      else atmoHandWakeFrames = 0;
      if (atmoHandWakeFrames >= 5) exitAtmosphereMode();
    }

    const learnLm = currentLandmarks[leadHandIdx] || currentLandmarks[0];
    recognize(learnLm || null);
    applyTakeover();

    drawOverlay(landmarks);
    drawTrail();
    updateHUD();
    watchOkPulse();
    updateTrainer(t);
  }
  rafId = requestAnimationFrame(frame);
}

let localPhotosLoaded = false;
async function loadLocalPhotos() {
  if (localPhotosLoaded) return;
  localPhotosLoaded = true;
  try {
    const res = await fetch("./api/photos");
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data.photos) ? data.photos : [];
    if (!list.length) return;
    const existing = new Set(photos.map(p => p.src));
    let added = 0;
    for (const item of list) {
      if (!item.url || existing.has(item.url)) continue;
      addPhoto(item.url, item.name || `回忆 ${String(added + 1).padStart(2, "0")}`);
      existing.add(item.url);
      added++;
    }
  } catch (e) {}
}

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (appState.placeMode) setPlaceMode(null);
  else if (els.blessingEditor.classList.contains("is-open")) closeBlessingEditor();
  else if (els.blessingModal.classList.contains("is-open")) closeBlessingModal();
  else if (els.dedicationEditor.classList.contains("is-open")) closeDedicationEditor();
  else if (viewerState.open) closeViewer();
  else if (els.memoryPanel.classList.contains("is-open")) closeMemory();
  else if (learnConfig.previewMode) exitCinema();
});

bootScene();
loadLocalPhotos();
syncCameraUI();
updateModeUI();
updateHUD();

console.log("✅ 升级版交互圣诞树就绪");
