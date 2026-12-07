// ============================================================
// app.js — 隐身摄像头手势 + 手势完全替代鼠标 + 5-Tab 高自由度 DIY + 音乐联动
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
  setOrnamentsVisible,
  setTopperStyle,
  applyTreeStageTransform,
  applyLightingSettings,
  setRibbonVisible,
  rebuildRibbon,
  addCustomRibbon,
  updateCustomRibbon,
  removeCustomRibbon,
  clearCustomRibbons,
  syncCustomRibbonsFromState,
  addGift,
  addGiftDecorCluster,
  updateGiftPosition,
  removeGift,
  clearGifts,
  syncGiftsFromState,
  setGiftsVisible,
  raycastAtScreen,
  clickAtScreen,
  setHoveredObject,
  rotateCameraByHand,
  zoomCameraByHand,
} from "./main.js";
import { HandLandmarker, FilesetResolver } from "./vendor/mediapipe/vision_bundle.mjs";
import {
  gesture,
  photos,
  appState,
  LIGHTING_PRESETS,
  DEFAULT_BLESSINGS,
  bus,
  nextGiftId,
  nextRibbonId,
} from "./store.js";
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
import { initMusic } from "./music.js";
import {
  createShareUrl,
  getShareHashToken,
  decodeShareToken,
  applySharedPayload,
  buildSharePayload,
  extractSafeHttpUrl,
} from "./share.js";
import { generateQrSvg } from "./qr.js";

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
  handCursor: $("hand-cursor"),
  handCursorBadge: $("hand-cursor-badge"),
  handCursorTip: $("hand-cursor-tip"),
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
  treeRealityBtn: $("tree-reality-btn"),
  treeRealityLabel: $("tree-reality-label"),
  gestureGuideBtn: $("gesture-guide-btn"),
  gestureGuideModal: $("gesture-guide-modal"),
  gestureGuideScrim: $("gesture-guide-scrim"),
  gestureGuideClose: $("gesture-guide-close"),
  placeBanner: $("place-banner"),
  placeBannerText: $("place-banner-text"),
  placeCancelBtn: $("place-cancel-btn"),
  // DIY 面板
  diyPanel: $("diy-panel"),
  diyCollapseBtn: $("diy-collapse-btn"),
  diyTabs: $("diy-tabs"),
  diyTreeStyles: $("diy-tree-styles"),
  diyTrunkToggle: $("diy-trunk-toggle"),
  diyOrnamentsToggle: $("diy-ornaments-toggle"),
  diyTopperStyles: $("diy-topper-styles"),
  diyAuroraSeg: $("diy-aurora-seg"),
  diyAuroraPresets: $("diy-aurora-presets"),
  diyTreeReset: $("diy-tree-reset"),
  diyTreeX: $("diy-tree-x"), valTreeX: $("val-tree-x"),
  diyTreeY: $("diy-tree-y"), valTreeY: $("val-tree-y"),
  diyTreeScale: $("diy-tree-scale"), valTreeScale: $("val-tree-scale"),
  diyTreeHeight: $("diy-tree-height"), valTreeHeight: $("val-tree-height"),
  diyTreeWidth: $("diy-tree-width"), valTreeWidth: $("val-tree-width"),
  diyWind: $("diy-wind"), valWind: $("val-wind"),
  diySnowSpeed: $("diy-snow-speed"), valSnowSpeed: $("val-snow-speed"),
  diySnowSize: $("diy-snow-size"), valSnowSize: $("val-snow-size"),
  diySnowDensity: $("diy-snow-density"), valSnowDensity: $("val-snow-density"),
  diyWindDir: $("diy-wind-dir"),
  diySnowSwatches: $("diy-snow-swatches"),
  diySnowColor: $("diy-snow-color"),
  diyThemes: $("diy-themes"),
  diyCustomColors: $("diy-custom-colors"),
  diyColorPrimary: $("diy-color-primary"),
  diyColorGlow: $("diy-color-glow"),
  diyCustomSwatch: $("diy-custom-swatch"),
  // 灯光 DIY
  diyLightPresets: $("diy-light-presets"),
  diyAuroraToggle: $("diy-aurora-toggle"),
  diyOrbitLightsToggle: $("diy-orbit-lights-toggle"),
  diyLightBg: $("diy-light-bg"),
  diyLightKey: $("diy-light-key"),
  diyLightRim: $("diy-light-rim"),
  diyAuroraC1: $("diy-aurora-c1"),
  diyAuroraC2: $("diy-aurora-c2"),
  diySnowTint: $("diy-snow-tint"),
  diyLightKeyInt: $("diy-light-key-int"), valKeyInt: $("val-key-int"),
  diyLightRimInt: $("diy-light-rim-int"), valRimInt: $("val-rim-int"),
  diyAuroraInt: $("diy-aurora-int"), valAuroraInt: $("val-aurora-int"),
  // 彩带 DIY
  diyRibbonToggle: $("diy-ribbon-toggle"),
  diyRibbonReset: $("diy-ribbon-reset"),
  diyRibStart: $("diy-rib-start"), valRibStart: $("val-rib-start"),
  diyRibEnd: $("diy-rib-end"), valRibEnd: $("val-rib-end"),
  diyRibAng: $("diy-rib-ang"), valRibAng: $("val-rib-ang"),
  diyRibTurns: $("diy-rib-turns"), valRibTurns: $("val-rib-turns"),
  diyRibOffset: $("diy-rib-offset"), valRibOffset: $("val-rib-offset"),
  diyRibWidth: $("diy-rib-width"), valRibWidth: $("val-rib-width"),
  diyRibOpacity: $("diy-rib-opacity"), valRibOpacity: $("val-rib-opacity"),
  diyRibThemeColor: $("diy-rib-theme-color"),
  diyRibSwatches: $("diy-rib-swatches"),
  diyRibColor: $("diy-rib-color"),
  diyRibDirBtn: $("diy-rib-dir-btn"),
  diyCustomRibCount: $("diy-custom-rib-count"),
  diyNewBowColor: $("diy-new-bow-color"),
  diyBowAdd: $("diy-bow-add"),
  diyBandAdd: $("diy-band-add"),
  diyRibbonPlaceBtn: $("diy-ribbon-place-btn"),
  diyBowClear: $("diy-bow-clear"),
  diyCustomRibControls: $("diy-custom-rib-controls"),
  diyCustomRibSelect: $("diy-custom-rib-select"),
  diyCustomRibDel: $("diy-custom-rib-del"),
  diyCribT: $("diy-crib-t"), valCribT: $("val-crib-t"),
  diyCribAng: $("diy-crib-ang"), valCribAng: $("val-crib-ang"),
  diyCribSize: $("diy-crib-size"), valCribSize: $("val-crib-size"),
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
  diyGiftAddTree: $("diy-gift-add-tree"),
  diyGiftAdd: $("diy-gift-add"),
  diyGiftPlaceBtn: $("diy-gift-place-btn"),
  diyGiftCluster: $("diy-gift-cluster"),
  diyGiftClear: $("diy-gift-clear"),
  diyGiftEmpty: $("diy-gift-empty"),
  diyGiftControls: $("diy-gift-controls"),
  diyGiftSelect: $("diy-gift-select"),
  diyGiftDel: $("diy-gift-del"),
  diyGiftMountSeg: $("diy-gift-mount-seg"),
  diyGiftTreeSliders: $("diy-gift-tree-sliders"),
  diyGiftGroundSliders: $("diy-gift-ground-sliders"),
  diyGiftT: $("diy-gift-t"), valGiftT: $("val-gift-t"),
  diyGiftAngle: $("diy-gift-angle"), valGiftAngle: $("val-gift-angle"),
  diyGiftRad: $("diy-gift-rad"), valGiftRad: $("val-gift-rad"),
  diyGiftX: $("diy-gift-x"), valGiftX: $("val-gift-x"),
  diyGiftZ: $("diy-gift-z"), valGiftZ: $("val-gift-z"),
  diyGiftSize: $("diy-gift-size"), valGiftSize: $("val-gift-size"),
  diyGiftRot: $("diy-gift-rot"), valGiftRot: $("val-gift-rot"),
  diyGiftSender: $("diy-gift-sender"),
  diyGiftName: $("diy-gift-name"),
  diyGiftMsg: $("diy-gift-msg"),
  diyGiftTracking: $("diy-gift-tracking"),
  diyGiftUrl: $("diy-gift-url"),
  diyGiftShareBtn: $("diy-gift-share-btn"),
  sharedBanner: $("shared-banner"),
  sharedCreateMine: $("shared-create-mine"),
  shareBtn: $("share-btn"),
  shareModal: $("share-modal"),
  shareModalScrim: $("share-modal-scrim"),
  shareModalClose: $("share-modal-close"),
  sharePasscode: $("share-passcode"),
  shareIncludePhotos: $("share-include-photos"),
  shareGenerateBtn: $("share-generate-btn"),
  shareResultBox: $("share-result-box"),
  shareUrlOutput: $("share-url-output"),
  shareCopyBtn: $("share-copy-btn"),
  shareExportBtn: $("share-export-btn"),
  shareMetaInfo: $("share-meta-info"),
  shareQrWrap: $("share-qr-wrap"),
  shareImportBtn: $("share-import-btn"),
  shareImportFile: $("share-import-file"),
  unlockModal: $("unlock-modal"),
  unlockPasscodeInput: $("unlock-passcode-input"),
  unlockConfirmBtn: $("unlock-confirm-btn"),
  unlockSkipBtn: $("unlock-skip-btn"),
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
  blessingEyebrow: $("blessing-eyebrow"),
  blessingGiftName: $("blessing-gift-name"),
  blessingText: $("blessing-text"),
  blessingTrackingBox: $("blessing-tracking-box"),
  blessingTrackingText: $("blessing-tracking-text"),
  blessingCopyTrack: $("blessing-copy-track"),
  blessingQueryTrack: $("blessing-query-track"),
  blessingProductLink: $("blessing-product-link"),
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
  dedicationFontList: $("dedication-font-list"),
  dedicationQuickPresets: $("dedication-quick-presets"),
  atmoTitle: $("atmo-title"),
  atmoTitleScript: $("atmo-title-script"),
  atmoTuneBtn: $("atmo-tune-btn"),
  atmoTunePop: $("atmo-tune-pop"),
  atmoTuneClose: $("atmo-tune-close"),
  atmoSnowSpeed: $("atmo-snow-speed"), valAtmoSpeed: $("val-atmo-speed"),
  atmoSnowSize: $("atmo-snow-size"), valAtmoSize: $("val-atmo-size"),
  atmoSnowDensity: $("atmo-snow-density"), valAtmoDensity: $("val-atmo-density"),
  atmoWind: $("atmo-wind"), valAtmoWind: $("val-atmo-wind"),
  atmoTreeHeight: $("atmo-tree-height"), valAtmoHeight: $("val-atmo-height"),
  atmoTreeWidth: $("atmo-tree-width"), valAtmoWidth: $("val-atmo-width"),
  atmoRibWidth: $("atmo-rib-width"), valAtmoRibw: $("val-atmo-ribw"),
  atmoRibOpacity: $("atmo-rib-opacity"), valAtmoRibo: $("val-atmo-ribo"),
  atmoWindDir: $("atmo-wind-dir"),
  atmoSnowSwatches: $("atmo-snow-swatches"),
  atmoSnowColor: $("atmo-snow-color"),
  atmoAuroraSeg: $("atmo-aurora-seg"),
  atmoAuroraPresets: $("atmo-aurora-presets"),
  atmoAuroraInt: $("atmo-aurora-int"), valAtmoAurora: $("val-atmo-aurora"),
  atmoRibSwatches: $("atmo-rib-swatches"),
  atmoRibColor: $("atmo-rib-color"),
  atmoEditTextBtn: $("atmo-edit-text-btn"),
  wishQuote: $("wish-quote"),
  wishQuoteText: $("wish-quote-text"),
  wishQuoteEn: $("wish-quote-en"),
  cinemaBtn: $("cinema-btn"),
  cinemaExit: $("cinema-exit"),
};

/* --------------------- DIY 本地持久化 (v3) --------------------- */
const DIY_STORAGE_KEY = "xmas_diy_settings_v3";

function loadDiySettings() {
  if (getShareHashToken()) return; // 分享链接模式不读取本机私人缓存，实现完全隔离
  try {
    const raw = localStorage.getItem(DIY_STORAGE_KEY) || localStorage.getItem("xmas_diy_settings_v2");
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (["tiered", "real", "spiral"].includes(saved.treeStyle)) appState.treeStyle = saved.treeStyle;
    if (typeof saved.showTrunk === "boolean") appState.showTrunk = saved.showTrunk;
    if (typeof saved.showOrnaments === "boolean") appState.showOrnaments = saved.showOrnaments;
    if (["star", "heart"].includes(saved.topperStyle)) appState.topperStyle = saved.topperStyle;
    if (typeof saved.treePosX === "number") appState.treePosX = saved.treePosX;
    if (typeof saved.treePosY === "number") appState.treePosY = saved.treePosY;
    if (typeof saved.treeScale === "number") appState.treeScale = saved.treeScale;
    if (typeof saved.treeWidthScale === "number") appState.treeWidthScale = saved.treeWidthScale;
    if (typeof saved.treeHeightScale === "number") appState.treeHeightScale = saved.treeHeightScale;
    if (typeof saved.windStrength === "number") appState.windStrength = saved.windStrength;
    if (typeof saved.snowSpeed === "number") appState.snowSpeed = saved.snowSpeed;
    if (typeof saved.snowSize === "number") appState.snowSize = saved.snowSize;
    if (typeof saved.snowDensity === "number") appState.snowDensity = saved.snowDensity;
    if (typeof saved.windDir === "string") appState.windDir = saved.windDir;
    if (typeof saved.dedicationFont === "string") appState.dedicationFont = saved.dedicationFont;
    if (saved.lighting && typeof saved.lighting === "object") {
      Object.assign(appState.lighting, saved.lighting);
      // 兼容旧缓存：更新旧默认柔和极光为高表现力北极绿紫垂直光柱极光，同时保持纯白雪
      if (saved.lighting.preset === "aurora" && !saved.lighting.snowColor) {
        Object.assign(appState.lighting, LIGHTING_PRESETS.aurora);
      } else if (saved.lighting.preset === "aurora" && saved.lighting.auroraColor1 === "#38bdf8" && saved.lighting.auroraIntensity === 0.36) {
        appState.lighting.auroraColor1 = LIGHTING_PRESETS.aurora.auroraColor1;
        appState.lighting.auroraColor2 = LIGHTING_PRESETS.aurora.auroraColor2;
        appState.lighting.auroraIntensity = LIGHTING_PRESETS.aurora.auroraIntensity;
      }
    }
    if (typeof saved.ribbon === "boolean") appState.ribbon = saved.ribbon;
    if (saved.ribbonCfg && typeof saved.ribbonCfg === "object") Object.assign(appState.ribbonCfg, saved.ribbonCfg);
    if (Array.isArray(saved.customRibbons)) {
      appState.customRibbons = saved.customRibbons.map(r => ({ ...r, id: nextRibbonId() }));
      appState.selectedRibbonId = appState.customRibbons[0]?.id ?? null;
    }
    if (typeof saved.giftsVisible === "boolean") appState.giftsVisible = saved.giftsVisible;
    if (Array.isArray(saved.gifts)) {
      appState.gifts = saved.gifts.map(g => ({
        id: nextGiftId(),
        mount: g.mount === "tree" ? "tree" : "ground",
        x: Number(g.x) || 0,
        z: Number(g.z) || 3,
        t: Number(g.t) || 0.4,
        angle: Number(g.angle) || 0,
        radiusOffset: Number(g.radiusOffset ?? 0.12),
        size: Number(g.size) || 1,
        rotY: Number(g.rotY) || 0,
        color: g.color || "red",
        sender: String(g.sender || ""),
        giftName: String(g.giftName || ""),
        message: String(g.message || ""),
        trackingNo: String(g.trackingNo || ""),
        productUrl: String(g.productUrl || ""),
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
  if (appState.isSharedView) return; // 查看他人分享时绝不覆盖访问者本地存储
  try {
    localStorage.setItem(DIY_STORAGE_KEY, JSON.stringify({
      treeStyle: appState.treeStyle,
      showTrunk: appState.showTrunk,
      showOrnaments: appState.showOrnaments,
      topperStyle: appState.topperStyle,
      treePosX: appState.treePosX,
      treePosY: appState.treePosY,
      treeScale: appState.treeScale,
      treeWidthScale: appState.treeWidthScale,
      treeHeightScale: appState.treeHeightScale,
      windStrength: appState.windStrength,
      snowSpeed: appState.snowSpeed,
      snowSize: appState.snowSize,
      snowDensity: appState.snowDensity,
      windDir: appState.windDir,
      dedicationFont: appState.dedicationFont,
      lighting: appState.lighting,
      ribbon: appState.ribbon,
      ribbonCfg: appState.ribbonCfg,
      customRibbons: appState.customRibbons.map(({ kind, t, angle, radiusOffset, size, color, tilt }) => ({ kind, t, angle, radiusOffset, size, color, tilt })),
      giftsVisible: appState.giftsVisible,
      gifts: appState.gifts.map(({ mount, x, z, t, angle, radiusOffset, size, rotY, color, sender, giftName, message, trackingNo, productUrl }) => ({
        mount, x, z, t, angle, radiusOffset, size, rotY, color, sender, giftName, message, trackingNo, productUrl,
      })),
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
const twoFingerStates = [false, false];
const okStates = [false, false];
const fistStates = [false, false];
const openStates = [false, false];
const HYST_HOLD_MS = 140;
const pinchSince = [0, 0];
const pointSince = [0, 0];
const twoFingerSince = [0, 0];
const okSince = [0, 0];
let okDwellFrames = 0;

let viewerState = { open: false, id: null };
let viewerZoom = 1.0;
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
let atmoHandWakeFrames = 0;

// 虚拟手势鼠标运行时状态
let smoothCursorX = 0.5;
let smoothCursorY = 0.5;
let prevPinchDown = false;
let pinchStartTime = 0;
let pinchStartX = 0;
let pinchStartY = 0;
let pinchDragMode = null; // null | "slider" | "scroll" | "scene"
let pinchDragEl = null;
let prevTwoFingerY = null;
let prevTwoHandSpan = null;
let lastHoveredDomEl = null;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const now = () => performance.now();

function clearGestureRuntimeState() {
  pinchStates[0] = pinchStates[1] = false;
  pointStates[0] = pointStates[1] = false;
  twoFingerStates[0] = twoFingerStates[1] = false;
  okStates[0] = okStates[1] = false;
  fistStates[0] = fistStates[1] = false;
  openStates[0] = openStates[1] = false;
  pinchSince[0] = pinchSince[1] = 0;
  pointSince[0] = pointSince[1] = 0;
  twoFingerSince[0] = twoFingerSince[1] = 0;
  okSince[0] = okSince[1] = 0;
  okDwellFrames = 0;
  okPrev = false;
  okCooldownUntil = 0;
  lastPalmAngle = null;
  lastPalmAngleTime = 0;
  prevPalmX = null;
  prevPalmY = null;
  prevPinchDown = false;
  pinchDragMode = null;
  pinchDragEl = null;
  prevTwoFingerY = null;
  prevTwoHandSpan = null;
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
  gesture.twoFinger = false;
  gesture.cursorActive = false;
  gesture.pinchDragging = false;
  gesture.ok = false;
  gesture.palmPath = [];
  gesture.pathActive = false;
  gesture.mode = "idle";
  clearHoverDom();
  setHoveredObject(null, null);
  els.handCursor.classList.remove("is-active", "is-pinch", "is-zoom");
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
  if (e.key === "r" || e.key === "R") resetGestureState();
  if (e.key === "p" || e.key === "P") {
    const on = togglePreviewMode();
    showToast(on ? "净屏观赏 · 点右上「退出观赏」或按 P 返回" : "已退出净屏观赏", 2000);
  }
});

bus.on("ui:reset-gesture", clearGestureRuntimeState);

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
const DEDICATION_KEY = "xmas-dedication-v2";
const ART_FONT_KEYS = ["script", "brush", "serif", "calligraphy", "cute", "neon"];
let dedicationText = "";

function parseHexRgb(hex) {
  const m = String(hex || "").trim().replace("#", "");
  const full = m.length === 3 ? m.split("").map(c => c + c).join("") : m;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [255, 213, 107];
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}
function mixHex(hexA, hexB, t) {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${b})`;
}
function syncTypographyThemeColors() {
  const themeRibbonMap = {
    classic: "#ffd56b",
    pink: "#ff9cd2",
    blue: "#93d5ff",
    custom: appState.customGlow || appState.customPrimary || "#ffd56b",
  };
  const ribHex = appState.ribbonCfg.useThemeColor !== false
    ? (themeRibbonMap[appState.theme] || "#ffd56b")
    : (appState.ribbonCfg.color || "#ff9cd2");
  const L = appState.lighting || {};
  const snowHex = L.snowTint === "gold"
    ? "#ffe08a"
    : L.snowTint === "pink"
      ? "#ff9cd2"
      : L.snowTint === "custom"
        ? (L.snowColor || "#ff9cd2")
        : L.snowTint === "aurora"
          ? (L.auroraColor1 || "#34d399")
          : L.snowTint === "white"
            ? ribHex
            : (L.rimColor || ribHex);
  // 自定义彩带色时直接与彩带保持纯正一致；随主题色时融合主题彩带与风雪光色
  const isCustomRib = appState.ribbonCfg.useThemeColor === false;
  const accentRgb = isCustomRib ? mixHex(ribHex, ribHex, 0) : mixHex(ribHex, snowHex, 0.28);
  const nums = accentRgb.match(/\d+/g)?.map(Number) || [255, 213, 107];
  const accentHex = "#" + nums.map(n => n.toString(16).padStart(2, "0")).join("");
  root.style.setProperty("--sync-text-start", mixHex("#ffffff", accentHex, 0.14));
  root.style.setProperty("--sync-text-mid", mixHex("#ffffff", accentHex, 0.55));
  root.style.setProperty("--sync-text-end", accentHex);
  root.style.setProperty("--sync-text-glow", `rgba(${nums[0]}, ${nums[1]}, ${nums[2]}, 0.62)`);
}

function applyDedicationFont(fontKey) {
  const key = ART_FONT_KEYS.includes(fontKey) ? fontKey : "script";
  appState.dedicationFont = key;
  const targets = [els.dedicationName, els.dedicationPreviewName, els.atmoTitleScript].filter(Boolean);
  for (const el of targets) {
    for (const k of ART_FONT_KEYS) el.classList.remove(`art-font-${k}`);
    el.classList.add(`art-font-${key}`);
  }
  els.dedicationFontList?.querySelectorAll(".diy-seg-btn").forEach(b => {
    b.classList.toggle("is-active", b.dataset.font === key);
  });
}

function fitName(el, text) {
  if (!el) return;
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

function fitAtmoText(el, text) {
  if (!el) return;
  const chars = [...(text || "")];
  const width = chars.reduce((s, c) => s + (/[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(c) ? 1.15 : 0.62), 0) || 1;
  const isNarrow = window.innerWidth <= 720;
  const maxFont = isNarrow ? 34 : 58;
  const minFont = isNarrow ? 18 : 22;
  const maxSpan = isNarrow ? 10 : 14;
  let size = maxFont;
  if (width > maxSpan) size = (maxFont * maxSpan) / width;
  size = Math.max(minFont, Math.min(maxFont, Math.round(size)));
  el.style.setProperty("--atmo-size", size + "px");
}

function applyDedication(text) {
  dedicationText = (text ?? "").trim();
  els.dedicationName.textContent = dedicationText;
  els.dedicationPreviewName.textContent = dedicationText;
  if (els.atmoTitleScript) els.atmoTitleScript.textContent = dedicationText;
  if (els.atmoTitle) els.atmoTitle.hidden = !dedicationText;
  fitName(els.dedicationName, dedicationText);
  fitName(els.dedicationPreviewName, dedicationText);
  fitAtmoText(els.atmoTitleScript, dedicationText);
}

function saveDedication() {
  const value = els.dedicationInput.value.trim();
  applyDedication(value);
  saveDiySettings();
  try { localStorage.setItem(DEDICATION_KEY, dedicationText); } catch (e) {}
  closeDedicationEditor();
  showToast(value ? "这份心意，已刻上这棵树 ✦" : "已清空自定义文字", 2400);
}

function openDedicationEditor() {
  els.dedicationInput.value = dedicationText;
  updateDedicationCount();
  applyDedicationFont(appState.dedicationFont);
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
els.dedicationQuickPresets?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-text]");
  if (!btn) return;
  els.dedicationInput.value = btn.dataset.text || "";
  updateDedicationCount();
  fitName(els.dedicationPreviewName, els.dedicationInput.value);
  els.dedicationPreviewName.textContent = els.dedicationInput.value;
});
els.dedicationFontList?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-font]");
  if (!btn) return;
  applyDedicationFont(btn.dataset.font);
  saveDiySettings();
});
els.dedicationInput.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); saveDedication(); }
});
window.addEventListener("resize", () => {
  fitName(els.dedicationName, dedicationText);
  fitAtmoText(els.atmoTitleScript, dedicationText);
  if (els.dedicationEditor.classList.contains("is-open")) fitName(els.dedicationPreviewName, els.dedicationInput.value);
});
(() => {
  let saved = "";
  try { saved = localStorage.getItem(DEDICATION_KEY) ?? ""; } catch (e) {}
  applyDedication(saved);
  applyDedicationFont(appState.dedicationFont);
  syncTypographyThemeColors();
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
   三、手势分类器（含食指光标、捏合点击/拖拽、双指比耶缩放、张开/握拳/旋掌/OK）
   ============================================================ */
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
  const idx = exts[0], mid = exts[1], ring = exts[2], pinky = exts[3];
  const othersMax = Math.max(mid, ring, pinky);
  const othersAvg = (mid + ring + pinky) / 3;
  const indexBend = angleAt(lm[5], lm[6], lm[8]);
  const tipD = [8, 12, 16, 20].map((i) => dist2(lm[i], wrist));
  const indexReach = tipD[0] / ((tipD[1] + tipD[2] + tipD[3]) / 3 + 1e-6);
  const pinchRatio = dist2(lm[4], lm[8]) / scale;
  const tHand = performance.now();

  const wasFist = fistStates[handIdx];
  const fist = wasFist ? openness < 0.36 : openness < 0.27;
  fistStates[handIdx] = fist;

  const wasOpen = openStates[handIdx];
  const open = wasOpen ? (openness > 0.48 && idx > 0.45 && mid > 0.45 && ring > 0.42) : (openness > 0.58 && ring > 0.45 && pinky > 0.40);
  openStates[handIdx] = open;

  // 捏合：拇指指尖(4)靠近食指指尖(8)，且中指/无名指/小指未完全握紧成拳
  const wasPinch = pinchStates[handIdx];
  const pinchStrict = pinchRatio < 0.36;
  let pinch = wasPinch ? pinchRatio < 0.52 : pinchStrict;
  if (pinchStrict) pinchSince[handIdx] = tHand;
  else if (wasPinch && tHand - pinchSince[handIdx] > HYST_HOLD_MS) pinch = false;
  if (othersAvg < 0.22 && openness < 0.24) pinch = false;
  pinchStates[handIdx] = pinch;

  // OK：拇指+食指捏合同时中指、无名指、小指全部伸直
  const ringClosed = pinchRatio < 0.56;
  const threeFingersUp = mid > 0.55 && ring > 0.55 && pinky > 0.52;
  const wasOk = okStates[handIdx];
  const okStrict = ringClosed && threeFingersUp;
  const okLoose = pinchRatio < 0.68 && mid > 0.46 && ring > 0.46 && pinky > 0.44;
  let ok = wasOk ? okLoose : okStrict;
  if (okStrict) okSince[handIdx] = tHand;
  else if (wasOk && tHand - okSince[handIdx] > HYST_HOLD_MS) ok = false;

  // ✌️ 双指比耶缩放：食指+中指伸直，无名指+小指弯曲
  const wasTwo = twoFingerStates[handIdx];
  const twoOk = idx > 0.58 && mid > 0.58 && ring < 0.38 && pinky < 0.38 && !pinch && !ok;
  const twoKeep = idx > 0.48 && mid > 0.48 && ring < 0.45 && pinky < 0.45 && !pinch && !ok;
  let twoFinger = wasTwo ? twoKeep : twoOk;
  if (twoOk) twoFingerSince[handIdx] = tHand;
  else if (wasTwo && tHand - twoFingerSince[handIdx] > HYST_HOLD_MS) twoFinger = false;
  twoFingerStates[handIdx] = twoFinger;

  // 👆 单指食指光标：食指伸直，其余三指明显弯曲
  const wasPoint = pointStates[handIdx];
  const pointOk = !twoFinger && indexBend > 142 && indexReach > 1.22 && idx > othersMax + 0.08;
  const pointKeep = !twoFinger && indexBend > 128 && indexReach > 1.12 && idx > othersMax + 0.03;
  let point = wasPoint ? pointKeep : pointOk;
  if (pointOk) pointSince[handIdx] = tHand;
  else if (wasPoint && tHand - pointSince[handIdx] > HYST_HOLD_MS) point = false;
  pointStates[handIdx] = point;

  if (ok) { point = false; pinch = false; twoFinger = false; }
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
    openness, fist, open, pinch, point, twoFinger, ok, palmAngle: angleH + diff * 0.5, exts, pinchRatio,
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
    gesture.twoFinger = false;
    gesture.cursorActive = false;
    gesture.pinchDragging = false;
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
    prevTwoFingerY = null;
    prevTwoHandSpan = null;
    pointStates[0] = pointStates[1] = false;
    pinchStates[0] = pinchStates[1] = false;
    twoFingerStates[0] = twoFingerStates[1] = false;
    okStates[0] = okStates[1] = false;
    fistStates[0] = fistStates[1] = false;
    openStates[0] = openStates[1] = false;
    gesture.pathActive = false;
    gesture.mode = "idle";
    return list;
  }

  const hs = list.map((lm, i) => classifyHand(lm, i));
  for (let i = hs.length; i < 2; i++) {
    pinchStates[i] = pointStates[i] = twoFingerStates[i] = okStates[i] = fistStates[i] = openStates[i] = false;
  }

  const rawOpenness = hs.reduce((s, h) => s + h.openness, 0) / hs.length;
  smoothOpenness += (rawOpenness - smoothOpenness) * 0.32;
  gesture.openness = smoothOpenness;

  const okNow = hs.some(h => h.ok);
  gesture.twoFinger = hs.some(h => h.twoFinger) && !okNow;
  gesture.pinch = hs.some(h => h.pinch) && !okNow && !gesture.twoFinger;
  gesture.point = hs.some(h => h.point) && !okNow && !gesture.twoFinger;
  gesture.ok = okNow;

  if (okNow) okDwellFrames++;
  else okDwellFrames = 0;
  const okStable = okDwellFrames >= 4;

  const tOk = now();
  const mlDriving = learnConfig.takeover && !learnConfig.previewMode && (gesture.mlConfidence >= 0.42);
  if (okStable && !okPrev && tOk > okCooldownUntil && !mlDriving) {
    gesture.okPulse++;
    okCooldownUntil = tOk + 2600;
  }
  okPrev = okStable;

  let pointerIdx = hs.findIndex(h => h.point || h.pinch || h.twoFinger);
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
  const cursorLeading = gesture.point || gesture.pinch || gesture.twoFinger || gesture.ok;
  if (cursorLeading) { smoothSpin = 0; spinActive = false; }
  if (!spinActive) smoothSpin *= 0.94;
  lastPalmAngle = pa;
  lastPalmAngleTime = tNow;
  gesture.spin = smoothSpin;
  gesture.spinActive = Math.abs(smoothSpin) > 0.1 && !cursorLeading;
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
    rawScale = lerp(0.75, 1.5, smoothstep(0.12, 0.68, span));
    if (prevTwoHandSpan !== null && !gesture.point && !gesture.pinch) {
      const ds = span - prevTwoHandSpan;
      if (Math.abs(ds) > 0.004) zoomCameraByHand(ds * 3.5);
    }
    prevTwoHandSpan = span;
  } else {
    prevTwoHandSpan = null;
    rawScale = 0.86 + 0.28 * gesture.openness;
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
    : gesture.twoFinger ? "zoom"
    : gesture.pinch ? "pinch"
    : gesture.point ? "point"
    : gesture.spinActive ? "spin"
    : isFist || gesture.openness < 0.32 ? "fist"
    : "open";

  return list;
}

/* ============================================================
   三·五、虚拟手势鼠标（完全替代鼠标：移动/悬停/单击/拖拽/滚轮缩放）
   ============================================================ */
function clearHoverDom() {
  if (lastHoveredDomEl) {
    lastHoveredDomEl.classList.remove("hand-hover");
    lastHoveredDomEl = null;
  }
}

function getInteractiveDomAt(cx, cy) {
  const el = document.elementFromPoint(cx, cy);
  if (!el || el === els.sceneCanvas) return null;
  return el.closest("button, a, input, select, textarea, label, .memory-card, .diy-tab, .diy-seg-btn, .diy-theme-btn, .music-mini__info, .music-track");
}

function dispatchDomClick(el, cx, cy) {
  if (!el) return;
  el.focus?.({ preventScroll: true });
  if (el.tagName === "SELECT") {
    // 捏合点击下拉框时循环切换到下一项，方便纯手势切换音乐/风向/照片/礼物
    if (el.options.length > 0) {
      el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      showToast(`已切换：${el.options[el.selectedIndex].text}`, 1400);
    }
    return;
  }
  const evOpts = { bubbles: true, cancelable: true, clientX: cx, clientY: cy };
  el.dispatchEvent(new MouseEvent("pointerdown", evOpts));
  el.dispatchEvent(new MouseEvent("mousedown", evOpts));
  el.dispatchEvent(new MouseEvent("pointerup", evOpts));
  el.dispatchEvent(new MouseEvent("mouseup", evOpts));
  el.click();
}

function applySliderAtX(input, cx) {
  const rect = input.getBoundingClientRect();
  if (rect.width <= 0) return;
  const min = Number(input.min || 0);
  const max = Number(input.max || 1);
  const step = Number(input.step || 0.01);
  const ratio = clamp((cx - rect.left) / rect.width, 0, 1);
  let val = min + ratio * (max - min);
  if (step > 0) val = Math.round(val / step) * step;
  input.value = String(clamp(val, min, max));
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function processHandMouse() {
  if (!appState.cameraOn || !gesture.handPresent) {
    gesture.cursorActive = false;
    prevPinchDown = false;
    pinchDragMode = null;
    prevTwoFingerY = null;
    clearHoverDom();
    setHoveredObject(null, null);
    els.handCursor.classList.remove("is-active", "is-pinch", "is-zoom");
    return;
  }

  // 1) ✌️ 双指比耶缩放（等效鼠标滚轮放大 / 缩小）
  if (gesture.twoFinger) {
    els.handCursor.classList.add("is-active", "is-zoom");
    els.handCursor.classList.remove("is-pinch");
    els.handCursorBadge.textContent = "✌️ 缩放";
    els.handCursorTip.hidden = false;
    els.handCursorTip.textContent = viewerState.open ? "上下移动放大/缩小照片" : "上推放大 · 下拉缩小";

    const curY = gesture.indexY;
    if (prevTwoFingerY !== null) {
      const dy = prevTwoFingerY - curY; // 向上推 dy > 0 -> 放大
      if (Math.abs(dy) > 0.002) {
        if (viewerState.open) {
          viewerZoom = clamp(viewerZoom + dy * 3.0, 0.6, 2.2);
          els.viewerCard.style.transform = `scale(${viewerZoom.toFixed(3)})`;
        } else {
          zoomCameraByHand(dy * 4.5);
        }
      }
    }
    prevTwoFingerY = curY;
    prevPinchDown = false;
    pinchDragMode = null;
    return;
  }
  prevTwoFingerY = null;
  els.handCursor.classList.remove("is-zoom");

  // 2) 光标激活条件：食指指向 OR 捏合中
  const active = gesture.point || gesture.pinch;
  gesture.cursorActive = active;
  if (!active) {
    prevPinchDown = false;
    pinchDragMode = null;
    pinchDragEl = null;
    clearHoverDom();
    setHoveredObject(null, null);
    els.handCursor.classList.remove("is-active", "is-pinch");
    return;
  }

  // 将原始指尖位置略作边缘扩展，让手指轻松够到屏幕四角按钮
  const rawX = clamp((gesture.indexX - 0.1) / 0.8, 0.01, 0.99);
  const rawY = clamp((gesture.indexY - 0.1) / 0.8, 0.01, 0.99);

  // 捏合瞬间（前 140ms 未拖动时）锁定光标，防止拇指合拢时指尖微抖偏离目标
  const tNow = now();
  const pinchNow = gesture.pinch;
  if (pinchNow && !prevPinchDown) {
    pinchStartTime = tNow;
    pinchStartX = smoothCursorX * window.innerWidth;
    pinchStartY = smoothCursorY * window.innerHeight;
    pinchDragMode = null;
    pinchDragEl = null;

    const hitEl = getInteractiveDomAt(pinchStartX, pinchStartY);
    if (hitEl && hitEl.tagName === "INPUT" && hitEl.type === "range") {
      pinchDragMode = "slider";
      pinchDragEl = hitEl;
    } else if (hitEl) {
      const scrollable = hitEl.closest(".diy-panel__body, .music-track-list, .memory-panel__body");
      if (scrollable) {
        pinchDragMode = "scroll";
        pinchDragEl = scrollable;
      }
    } else {
      const rawDom = document.elementFromPoint(pinchStartX, pinchStartY);
      if (!rawDom || rawDom === els.sceneCanvas) {
        pinchDragMode = "scene";
      }
    }
  }

  const lockingOnClick = pinchNow && (tNow - pinchStartTime < 140) && !gesture.pinchDragging;
  if (!lockingOnClick) {
    const smoothRate = pinchNow ? 0.28 : 0.36;
    smoothCursorX = lerp(smoothCursorX, rawX, smoothRate);
    smoothCursorY = lerp(smoothCursorY, rawY, smoothRate);
  }
  gesture.cursorX = smoothCursorX;
  gesture.cursorY = smoothCursorY;

  const cx = smoothCursorX * window.innerWidth;
  const cy = smoothCursorY * window.innerHeight;
  els.handCursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
  els.handCursor.classList.add("is-active");
  els.handCursor.classList.toggle("is-pinch", pinchNow);

  // 3) 悬停检测（DOM 控件 + 3D 树上照片与礼物）
  const domTarget = getInteractiveDomAt(cx, cy);
  if (domTarget) {
    if (lastHoveredDomEl !== domTarget) {
      clearHoverDom();
      lastHoveredDomEl = domTarget;
      domTarget.classList.add("hand-hover");
    }
    setHoveredObject(null, null);
    const labelText = (domTarget.getAttribute("aria-label") || domTarget.getAttribute("title") || domTarget.textContent || "").trim().slice(0, 18);
    els.handCursorBadge.textContent = pinchNow ? "🤏 点击/拖拽" : "👆 光标";
    els.handCursorTip.hidden = !labelText;
    els.handCursorTip.textContent = labelText;
  } else {
    clearHoverDom();
    const rawDom = document.elementFromPoint(cx, cy);
    if (!rawDom || rawDom === els.sceneCanvas) {
      const hit3d = raycastAtScreen(cx, cy);
      if (hit3d) {
        setHoveredObject(hit3d.type, hit3d.id);
        els.handCursorBadge.textContent = pinchNow ? "🤏 点开" : "👆 瞄准";
        els.handCursorTip.hidden = false;
        els.handCursorTip.textContent = hit3d.label;
      } else {
        setHoveredObject(null, null);
        els.handCursorBadge.textContent = pinchNow ? "🤏 拖转视角" : "👆 光标";
        els.handCursorTip.hidden = !appState.placeMode;
        if (appState.placeMode) els.handCursorTip.textContent = "轻捏放置到这里";
      }
    } else {
      setHoveredObject(null, null);
      els.handCursorBadge.textContent = pinchNow ? "🤏 点击" : "👆 光标";
      els.handCursorTip.hidden = true;
    }
  }

  // 4) 捏住不放拖拽（滑块 / 滚动列表 / 3D 场景旋转）
  if (pinchNow) {
    const travel = Math.hypot(cx - pinchStartX, cy - pinchStartY);
    if (travel > 16 || gesture.pinchDragging) {
      gesture.pinchDragging = true;
      const dx = (cx - (els.handCursor._lastDragX ?? cx));
      const dy = (cy - (els.handCursor._lastDragY ?? cy));
      if (pinchDragMode === "slider" && pinchDragEl) {
        applySliderAtX(pinchDragEl, cx);
      } else if (pinchDragMode === "scroll" && pinchDragEl) {
        pinchDragEl.scrollTop -= dy * 1.4;
      } else if (pinchDragMode === "scene") {
        rotateCameraByHand(dx / window.innerWidth, dy / window.innerHeight);
      }
    }
    els.handCursor._lastDragX = cx;
    els.handCursor._lastDragY = cy;
  } else {
    // 5) 捏合松开：若未发生长距离拖拽，则触发精确左键单击！
    if (prevPinchDown && !gesture.pinchDragging) {
      const clickX = pinchStartX;
      const clickY = pinchStartY;
      const clickDom = getInteractiveDomAt(clickX, clickY);
      if (clickDom) {
        dispatchDomClick(clickDom, clickX, clickY);
      } else {
        const rawEl = document.elementFromPoint(clickX, clickY);
        if (viewerState.open && rawEl?.classList.contains("photo-viewer__backdrop")) {
          closeViewer();
        } else if (!rawEl || rawEl === els.sceneCanvas) {
          clickAtScreen(clickX, clickY);
        } else {
          rawEl.click?.();
        }
      }
    }
    gesture.pinchDragging = false;
    pinchDragMode = null;
    pinchDragEl = null;
    els.handCursor._lastDragX = null;
    els.handCursor._lastDragY = null;
  }

  prevPinchDown = pinchNow;
}

/* ============================================================
   四、2D 轨迹光带
   ============================================================ */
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
      const alpha = (1 - age) * 0.42;
      if (alpha <= 0) continue;
      trailCtx.beginPath();
      trailCtx.moveTo(a.x * W, a.y * H);
      trailCtx.lineTo(b.x * W, b.y * H);
      trailCtx.strokeStyle = `rgba(255,220,150,${alpha})`;
      trailCtx.lineWidth = (1 - age) * 4 + 1;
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
    idle: ["等待手势（已隐藏人物镜头）", "伸出食指移动光标 · 捏合点开照片或按钮", 0.15],
    point: ["👆 食指光标", "悬停瞄准照片、礼物或任意界面按钮", 0.85],
    pinch: ["🤏 捏合点击 / 拖拽", "轻捏点击 · 捏住移动可 360° 旋转视角或拉滑块", 0.95],
    zoom: ["✌️ 双指缩放", "上下移动手掌，像鼠标滚轮一样放大缩小", 0.9],
    fist: ["✊ 握拳聚合", "星光收拢，化作一棵圣诞树", 1 - gesture.openness],
    open: ["🖐️ 五指散开", "粒子、照片与礼物在星海里舒展", gesture.openness],
    spin: ["🔄 旋掌转动", "顺 / 逆时针转动手掌，让树旋转", 0.7],
    ok: ["👌 OK · 心愿", "星光四散，一句只给你的话", 1],
  }[gesture.mode] || ["等待手势", "", 0.2];

  els.gestureTitle.textContent = label[0];
  els.gestureSub.textContent = label[1];
  els.gestureMeter.style.transform = `scaleX(${clamp(label[2], 0.08, 1)})`;

  els.gestureDock.querySelectorAll(".gesture-item").forEach(item => {
    item.classList.toggle("is-active", item.dataset.gesture === gesture.mode);
  });

  els.handCount.textContent = gesture.handCount + " / 2";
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
  closeViewer();
  viewerZoom = 1.0;
  els.viewerCard.style.transform = "";
  els.viewerImage.src = rec.src;
  els.viewerTitle.textContent = rec.caption || "圣诞回忆";
  els.viewerDesc.textContent = "有些光，只想与你一起收藏。";
  els.viewer.classList.add("is-open");
  root.classList.add("viewer-open");
  viewerState = { open: true, id: rec.id };
  highlightPhoto(rec.id, true);
}

function closeViewer() {
  if (viewerState.id !== null) highlightPhoto(viewerState.id, false);
  viewerState = { open: false, id: null };
  viewerZoom = 1.0;
  els.viewerCard.style.transform = "";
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
   六、点击放置模式（礼物盒树上/地面、照片树身、自由扎彩带）
   ============================================================ */
function setPlaceMode(mode) {
  appState.placeMode = mode;
  if (!mode) {
    els.placeBanner.hidden = true;
    return;
  }
  els.placeBanner.hidden = false;
  els.placeBannerText.textContent = mode === "gift"
    ? "🎁 请点击圣诞树任意枝头（挂树上）或地面（摆树下）放置礼物"
    : mode === "ribbon"
      ? "🎀 请点击圣诞树任意位置扎一个蝴蝶结 / 彩带"
      : "🖼️ 请点击圣诞树任意位置放置当前选中照片";
}

els.placeCancelBtn.addEventListener("click", () => setPlaceMode(null));

bus.on("place:gift-at", (pos) => {
  addGift({ ...pos, color: els.diyGiftColor.value });
  saveDiySettings();
  setPlaceMode(null);
  showToast(pos.mount === "tree" ? "已将礼物挂到圣诞树上 🎁" : "已将礼物摆放到树下地面 🎁");
});

bus.on("place:photo-at", ({ t, angle }) => {
  const pid = appState.selectedPhotoId || photos[0]?.id;
  if (!pid) { setPlaceMode(null); return; }
  updatePhotoPlacement(pid, { t, angle });
  syncPhotoDiyUI();
  setPlaceMode(null);
  showToast("已将照片移动到所选位置 ✦");
});

bus.on("place:ribbon-at", ({ t, angle }) => {
  addCustomRibbon({ kind: "bow", t, angle, color: els.diyNewBowColor.value });
  saveDiySettings();
  setPlaceMode(null);
  showToast("已在树身所选位置扎上蝴蝶结 🎀");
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
   八、树形 / 灯光 / 彩带 / 礼物盒 DIY 绑定
   ============================================================ */
function syncCustomRibbonDiyUI() {
  const list = appState.customRibbons;
  els.diyCustomRibCount.textContent = String(list.length);
  els.diyCustomRibControls.hidden = list.length === 0;
  if (!list.length) return;

  if (!list.some(r => r.id === appState.selectedRibbonId)) {
    appState.selectedRibbonId = list[list.length - 1].id;
  }
  els.diyCustomRibSelect.innerHTML = "";
  list.forEach((r, idx) => {
    const opt = document.createElement("option");
    opt.value = String(r.id);
    opt.textContent = `${r.kind === "band" ? "丝带环" : "蝴蝶结"} #${idx + 1}`;
    if (r.id === appState.selectedRibbonId) opt.selected = true;
    els.diyCustomRibSelect.appendChild(opt);
  });
  const cur = list.find(r => r.id === appState.selectedRibbonId);
  if (cur) {
    els.diyCribT.value = String(cur.t);
    els.valCribT.textContent = `${Math.round(cur.t * 100)}%`;
    const ang = ((cur.angle || 0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    els.diyCribAng.value = String(ang.toFixed(2));
    els.valCribAng.textContent = `${Math.round(ang * 180 / Math.PI)}°`;
    els.diyCribSize.value = String(cur.size || 1);
    els.valCribSize.textContent = Number(cur.size || 1).toFixed(2);
  }
}
bus.on("ribbons:changed", syncCustomRibbonDiyUI);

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

  const colorNames = { red: "红", green: "绿", gold: "金", blue: "蓝", pink: "粉", purple: "紫" };
  els.diyGiftSelect.innerHTML = "";
  list.forEach((g, idx) => {
    const opt = document.createElement("option");
    opt.value = String(g.id);
    opt.textContent = `${g.mount === "tree" ? "🎄树上" : "🪵地面"} #${idx + 1} (${colorNames[g.color] || g.color})`;
    if (g.id === appState.selectedGiftId) opt.selected = true;
    els.diyGiftSelect.appendChild(opt);
  });

  const cur = list.find(g => g.id === appState.selectedGiftId);
  if (cur) {
    const isTree = cur.mount === "tree";
    els.diyGiftMountSeg.querySelectorAll(".diy-seg-btn").forEach(b => {
      b.classList.toggle("is-active", b.dataset.mount === (isTree ? "tree" : "ground"));
    });
    els.diyGiftTreeSliders.hidden = !isTree;
    els.diyGiftGroundSliders.hidden = isTree;

    els.diyGiftT.value = String(cur.t ?? 0.4);
    els.valGiftT.textContent = `${Math.round((cur.t ?? 0.4) * 100)}%`;
    const ang = ((cur.angle ?? 0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    els.diyGiftAngle.value = String(ang.toFixed(2));
    els.valGiftAngle.textContent = `${Math.round(ang * 180 / Math.PI)}°`;
    els.diyGiftRad.value = String(cur.radiusOffset ?? 0.12);
    els.valGiftRad.textContent = Number(cur.radiusOffset ?? 0.12).toFixed(2);

    els.diyGiftX.value = String(cur.x ?? 0);
    els.valGiftX.textContent = Number(cur.x ?? 0).toFixed(1);
    els.diyGiftZ.value = String(cur.z ?? 3);
    els.valGiftZ.textContent = Number(cur.z ?? 3).toFixed(1);
    els.diyGiftSize.value = String(cur.size ?? 1);
    els.valGiftSize.textContent = Number(cur.size ?? 1).toFixed(2);
    els.diyGiftRot.value = String(cur.rotY ?? 0);
    els.valGiftRot.textContent = `${Math.round((cur.rotY ?? 0) * 180 / Math.PI)}°`;

    if (els.diyGiftSender) els.diyGiftSender.value = cur.sender || "";
    if (els.diyGiftName) els.diyGiftName.value = cur.giftName || "";
    if (els.diyGiftMsg) els.diyGiftMsg.value = cur.message || "";
    if (els.diyGiftTracking) els.diyGiftTracking.value = cur.trackingNo || "";
    if (els.diyGiftUrl) els.diyGiftUrl.value = cur.productUrl || "";
  }
}
bus.on("gifts:changed", syncGiftDiyUI);

function syncDiyUI() {
  // 树与雪
  els.diyTreeStyles.querySelectorAll(".diy-seg-btn").forEach(b => {
    b.classList.toggle("is-active", b.dataset.treeStyle === appState.treeStyle);
  });
  els.treeRealityLabel.textContent = appState.treeStyle === "real" ? "切回荧光树" : "切换真实树";
  els.treeRealityBtn.classList.toggle("is-on", appState.treeStyle === "real");

  els.diyTrunkToggle.checked = !!appState.showTrunk;
  els.diyOrnamentsToggle.checked = !!appState.showOrnaments;
  els.diyTopperStyles.querySelectorAll(".diy-seg-btn").forEach(b => {
    b.classList.toggle("is-active", b.dataset.topper === appState.topperStyle);
  });
  els.diyTreeX.value = String(appState.treePosX); els.valTreeX.textContent = Number(appState.treePosX).toFixed(1);
  els.diyTreeY.value = String(appState.treePosY); els.valTreeY.textContent = Number(appState.treePosY).toFixed(1);
  els.diyTreeScale.value = String(appState.treeScale); els.valTreeScale.textContent = Number(appState.treeScale).toFixed(2);
  if (els.diyTreeHeight) {
    els.diyTreeHeight.value = String(appState.treeHeightScale ?? 1);
    els.valTreeHeight.textContent = Number(appState.treeHeightScale ?? 1).toFixed(2);
  }
  if (els.diyTreeWidth) {
    els.diyTreeWidth.value = String(appState.treeWidthScale ?? 1);
    els.valTreeWidth.textContent = Number(appState.treeWidthScale ?? 1).toFixed(2);
  }
  els.diyWind.value = String(appState.windStrength); els.valWind.textContent = Number(appState.windStrength).toFixed(1);
  if (els.diySnowSpeed) {
    els.diySnowSpeed.value = String(appState.snowSpeed ?? 1);
    els.valSnowSpeed.textContent = Number(appState.snowSpeed ?? 1).toFixed(1);
  }
  if (els.diySnowSize) {
    els.diySnowSize.value = String(appState.snowSize ?? 1);
    els.valSnowSize.textContent = Number(appState.snowSize ?? 1).toFixed(1);
  }
  if (els.diySnowDensity) {
    els.diySnowDensity.value = String(appState.snowDensity ?? 1);
    els.valSnowDensity.textContent = Number(appState.snowDensity ?? 1).toFixed(1);
  }
  els.diyWindDir.value = appState.windDir || "diagonal";

  // 主题
  els.diyThemes.querySelectorAll(".diy-theme-btn").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.theme === appState.theme);
  });
  els.diyCustomColors.hidden = appState.theme !== "custom";
  els.diyColorPrimary.value = appState.customPrimary;
  els.diyColorGlow.value = appState.customGlow;
  els.diyCustomSwatch.style.background = `linear-gradient(135deg, ${appState.customPrimary}, ${appState.customGlow})`;

  // 灯光
  const L = appState.lighting;
  els.diyLightPresets.querySelectorAll(".diy-theme-btn").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.lightPreset === L.preset);
  });
  els.diyAuroraToggle.checked = !!L.auroraEnabled;
  [els.diyAuroraSeg, els.atmoAuroraSeg].forEach(seg => {
    seg?.querySelectorAll(".diy-seg-btn").forEach(b => {
      b.classList.toggle("is-active", (b.dataset.aurora === "on") === !!L.auroraEnabled);
    });
  });
  if (els.atmoAuroraInt) {
    els.atmoAuroraInt.value = String(L.auroraIntensity ?? 0.36);
    els.valAtmoAurora.textContent = Number(L.auroraIntensity ?? 0.36).toFixed(2);
  }
  els.diyOrbitLightsToggle.checked = !!L.orbitLights;
  els.diyLightBg.value = L.bgColor || "#03090e";
  els.diyLightKey.value = L.keyColor || "#e6f6ff";
  els.diyLightRim.value = L.rimColor || "#34d399";
  els.diyAuroraC1.value = L.auroraColor1 || "#18e09e";
  els.diyAuroraC2.value = L.auroraColor2 || "#3b82f6";
  els.diySnowTint.value = L.snowTint || "white";
  const resolvedSnowHex = L.snowTint === "gold"
    ? "#ffd43b"
    : L.snowTint === "pink"
      ? "#ff5ca8"
      : L.snowTint === "custom"
        ? (L.snowColor || "#ff5ca8")
        : L.snowTint === "aurora"
          ? (L.auroraColor1 || "#60a5fa")
          : L.snowTint === "auto"
            ? (L.rimColor || "#93c5fd")
            : "#ffffff";
  if (els.diySnowColor) els.diySnowColor.value = resolvedSnowHex;
  if (els.atmoSnowColor) els.atmoSnowColor.value = resolvedSnowHex;
  [els.diySnowSwatches, els.atmoSnowSwatches].forEach(wrap => {
    wrap?.querySelectorAll(".diy-snow-pill").forEach(btn => {
      btn.classList.toggle("is-active", btn.dataset.color?.toLowerCase() === resolvedSnowHex.toLowerCase());
    });
  });
  els.diyLightKeyInt.value = String(L.keyIntensity ?? 1.15);
  els.valKeyInt.textContent = Number(L.keyIntensity ?? 1.15).toFixed(2);
  els.diyLightRimInt.value = String(L.rimIntensity ?? 1.1);
  els.valRimInt.textContent = Number(L.rimIntensity ?? 1.1).toFixed(2);
  els.diyAuroraInt.value = String(L.auroraIntensity ?? 0.85);
  els.valAuroraInt.textContent = Number(L.auroraIntensity ?? 0.85).toFixed(2);

  // 彩带
  els.diyRibbonToggle.checked = !!appState.ribbon;
  els.diyRibStart.value = String(appState.ribbonCfg.startT);
  els.valRibStart.textContent = `${Math.round(appState.ribbonCfg.startT * 100)}%`;
  els.diyRibEnd.value = String(appState.ribbonCfg.endT);
  els.valRibEnd.textContent = `${Math.round(appState.ribbonCfg.endT * 100)}%`;
  els.diyRibAng.value = String(appState.ribbonCfg.startAngle || 0);
  els.valRibAng.textContent = `${Math.round((appState.ribbonCfg.startAngle || 0) * 180 / Math.PI)}°`;
  els.diyRibTurns.value = String(appState.ribbonCfg.turns);
  els.valRibTurns.textContent = Number(appState.ribbonCfg.turns).toFixed(1);
  els.diyRibOffset.value = String(appState.ribbonCfg.offset);
  els.valRibOffset.textContent = Number(appState.ribbonCfg.offset).toFixed(2);
  els.diyRibWidth.value = String(appState.ribbonCfg.width);
  els.valRibWidth.textContent = Number(appState.ribbonCfg.width).toFixed(2);
  if (els.diyRibOpacity) {
    els.diyRibOpacity.value = String(appState.ribbonCfg.opacity ?? 0.58);
    els.valRibOpacity.textContent = Number(appState.ribbonCfg.opacity ?? 0.58).toFixed(2);
  }
  els.diyRibThemeColor.checked = appState.ribbonCfg.useThemeColor !== false;
  els.diyRibColor.value = appState.ribbonCfg.color || "#ff9cd2";
  els.diyRibDirBtn.textContent = (appState.ribbonCfg.direction ?? 1) >= 0 ? "正向绕" : "反向绕";

  // 同步 45° 沉浸浮窗控件数值
  if (els.atmoSnowSpeed) {
    els.atmoSnowSpeed.value = String(appState.snowSpeed ?? 1); els.valAtmoSpeed.textContent = Number(appState.snowSpeed ?? 1).toFixed(1);
    els.atmoSnowSize.value = String(appState.snowSize ?? 1); els.valAtmoSize.textContent = Number(appState.snowSize ?? 1).toFixed(1);
    els.atmoSnowDensity.value = String(appState.snowDensity ?? 1); els.valAtmoDensity.textContent = Number(appState.snowDensity ?? 1).toFixed(1);
    els.atmoWind.value = String(appState.windStrength ?? 1); els.valAtmoWind.textContent = Number(appState.windStrength ?? 1).toFixed(1);
    els.atmoTreeHeight.value = String(appState.treeHeightScale ?? 1); els.valAtmoHeight.textContent = Number(appState.treeHeightScale ?? 1).toFixed(2);
    els.atmoTreeWidth.value = String(appState.treeWidthScale ?? 1); els.valAtmoWidth.textContent = Number(appState.treeWidthScale ?? 1).toFixed(2);
    els.atmoRibWidth.value = String(appState.ribbonCfg.width ?? 1.35); els.valAtmoRibw.textContent = Number(appState.ribbonCfg.width ?? 1.35).toFixed(2);
    els.atmoRibOpacity.value = String(appState.ribbonCfg.opacity ?? 0.58); els.valAtmoRibo.textContent = Number(appState.ribbonCfg.opacity ?? 0.58).toFixed(2);
    els.atmoWindDir.value = appState.windDir || "diagonal";
    els.atmoRibColor.value = appState.ribbonCfg.color || "#ff9cd2";
  }
  applyDedicationFont(appState.dedicationFont);
  syncTypographyThemeColors();

  syncCustomRibbonDiyUI();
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

// 一键切换虚拟 / 真实圣诞树
els.treeRealityBtn.addEventListener("click", () => {
  const nextStyle = appState.treeStyle === "real" ? "tiered" : "real";
  setTreeStyle(nextStyle);
  syncDiyUI();
  saveDiySettings();
  showToast(nextStyle === "real" ? "已切换为真实松叶圣诞树 🌲" : "已切换为虚拟荧光粒子树 ✨", 2000);
});

// 树形、树干、彩球、树顶、位置、风雪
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
els.diyOrnamentsToggle.addEventListener("change", () => {
  setOrnamentsVisible(els.diyOrnamentsToggle.checked);
  saveDiySettings();
});
els.diyTopperStyles.addEventListener("click", (e) => {
  const btn = e.target.closest(".diy-seg-btn");
  if (!btn) return;
  setTopperStyle(btn.dataset.topper);
  syncDiyUI();
  saveDiySettings();
});
[
  els.diyTreeX, els.diyTreeY, els.diyTreeScale, els.diyTreeHeight, els.diyTreeWidth,
  els.diyWind, els.diySnowSpeed, els.diySnowSize, els.diySnowDensity,
].filter(Boolean).forEach(inp => {
  inp.addEventListener("input", () => {
    appState.treePosX = Number(els.diyTreeX.value);
    appState.treePosY = Number(els.diyTreeY.value);
    appState.treeScale = Number(els.diyTreeScale.value);
    appState.treeHeightScale = Number(els.diyTreeHeight?.value ?? 1);
    appState.treeWidthScale = Number(els.diyTreeWidth?.value ?? 1);
    appState.windStrength = Number(els.diyWind.value);
    appState.snowSpeed = Number(els.diySnowSpeed?.value ?? 1);
    appState.snowSize = Number(els.diySnowSize?.value ?? 1);
    appState.snowDensity = Number(els.diySnowDensity?.value ?? 1);
    applyTreeStageTransform();
    syncDiyUI();
    saveDiySettings();
  });
});
function applyCustomSnowColor(hex, label = "") {
  const clean = String(hex || "#ffffff").trim();
  const isPureWhite = clean.toLowerCase() === "#ffffff";
  appState.lighting.snowTint = isPureWhite ? "white" : "custom";
  appState.lighting.snowColor = clean;
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
  if (label) showToast(`风雪已切换为「${label}」❄️`, 1400);
}
els.diySnowColor?.addEventListener("input", () => applyCustomSnowColor(els.diySnowColor.value));
els.diySnowColor?.addEventListener("change", () => applyCustomSnowColor(els.diySnowColor.value, "自定义色"));
els.diySnowSwatches?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-color]");
  if (btn) applyCustomSnowColor(btn.dataset.color, btn.textContent?.trim());
});

els.diyWindDir.addEventListener("change", () => {
  appState.windDir = els.diyWindDir.value;
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
});
els.diyTreeReset.addEventListener("click", () => {
  appState.treePosX = 0; appState.treePosY = 0; appState.treeScale = 1;
  appState.treeHeightScale = 1; appState.treeWidthScale = 1;
  appState.windStrength = 1; appState.snowSpeed = 1; appState.snowSize = 1; appState.snowDensity = 1;
  appState.windDir = "diagonal";
  applyTreeStageTransform();
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
  showToast("已重置圣诞树高低胖瘦与风雪");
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

function setAuroraEnabledDIY(on) {
  appState.lighting.auroraEnabled = !!on;
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
  showToast(on ? "已开启背景极光 ✨" : "已关闭极光，切换为纯净星空 🌌", 1500);
}
[els.diyAuroraSeg, els.atmoAuroraSeg].forEach(seg => {
  seg?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-aurora]");
    if (btn) setAuroraEnabledDIY(btn.dataset.aurora === "on");
  });
});
[els.diyAuroraPresets, els.atmoAuroraPresets].forEach(wrap => {
  wrap?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-c1]");
    if (!btn) return;
    appState.lighting.auroraEnabled = true;
    appState.lighting.auroraColor1 = btn.dataset.c1;
    appState.lighting.auroraColor2 = btn.dataset.c2;
    if ((appState.lighting.auroraIntensity ?? 0) < 0.7) appState.lighting.auroraIntensity = 0.95;
    applyLightingSettings();
    syncDiyUI();
    saveDiySettings();
    showToast(`已切换极光配色：${btn.title} ✨`, 1500);
  });
});
els.atmoAuroraInt?.addEventListener("input", () => {
  appState.lighting.auroraIntensity = Number(els.atmoAuroraInt.value);
  if (appState.lighting.auroraIntensity > 0 && !appState.lighting.auroraEnabled) {
    appState.lighting.auroraEnabled = true;
  }
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
});
els.diyLightPresets.addEventListener("click", (e) => {
  const btn = e.target.closest(".diy-theme-btn");
  if (!btn) return;
  const key = btn.dataset.lightPreset;
  const preset = LIGHTING_PRESETS[key];
  if (!preset) return;
  Object.assign(appState.lighting, { preset: key, ...preset });
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
  showToast(`已切换灯光氛围：${preset.name} 💡`);
});

function updateCustomLightField() {
  const L = appState.lighting;
  L.preset = "custom";
  L.auroraEnabled = els.diyAuroraToggle.checked;
  L.orbitLights = els.diyOrbitLightsToggle.checked;
  L.bgColor = els.diyLightBg.value;
  L.keyColor = els.diyLightKey.value;
  L.rimColor = els.diyLightRim.value;
  L.auroraColor1 = els.diyAuroraC1.value;
  L.auroraColor2 = els.diyAuroraC2.value;
  L.snowTint = els.diySnowTint.value;
  if (L.snowTint === "pink") L.snowColor = "#ff9cd2";
  else if (L.snowTint === "gold") L.snowColor = "#ffe08a";
  else if (L.snowTint === "white") L.snowColor = "#ffffff";
  else if (L.snowTint === "custom" && !L.snowColor) L.snowColor = els.diySnowColor?.value || "#ff9cd2";
  L.keyIntensity = Number(els.diyLightKeyInt.value);
  L.rimIntensity = Number(els.diyLightRimInt.value);
  L.auroraIntensity = Number(els.diyAuroraInt.value);
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
}
[
  els.diyAuroraToggle, els.diyOrbitLightsToggle, els.diyLightBg,
  els.diyLightKey, els.diyLightRim, els.diyAuroraC1, els.diyAuroraC2,
  els.diySnowTint, els.diyLightKeyInt, els.diyLightRimInt, els.diyAuroraInt,
].forEach(el => {
  el.addEventListener("input", updateCustomLightField);
  el.addEventListener("change", updateCustomLightField);
});

// 主彩带 DIY
els.diyRibbonToggle.addEventListener("change", () => {
  setRibbonVisible(els.diyRibbonToggle.checked);
  saveDiySettings();
});
[els.diyRibStart, els.diyRibEnd, els.diyRibAng, els.diyRibTurns, els.diyRibOffset, els.diyRibWidth, els.diyRibOpacity].filter(Boolean).forEach(inp => {
  inp.addEventListener("input", () => {
    appState.ribbonCfg.startT = Number(els.diyRibStart.value);
    appState.ribbonCfg.endT = Number(els.diyRibEnd.value);
    appState.ribbonCfg.startAngle = Number(els.diyRibAng.value);
    appState.ribbonCfg.turns = Number(els.diyRibTurns.value);
    appState.ribbonCfg.offset = Number(els.diyRibOffset.value);
    appState.ribbonCfg.width = Number(els.diyRibWidth.value);
    appState.ribbonCfg.opacity = Number(els.diyRibOpacity?.value ?? 0.58);
    rebuildRibbon();
    syncDiyUI();
    saveDiySettings();
  });
});
els.diyRibThemeColor.addEventListener("change", () => {
  appState.ribbonCfg.useThemeColor = els.diyRibThemeColor.checked;
  syncTypographyThemeColors();
  saveDiySettings();
});
els.diyRibColor.addEventListener("input", () => {
  appState.ribbonCfg.useThemeColor = false;
  appState.ribbonCfg.color = els.diyRibColor.value;
  syncDiyUI();
  saveDiySettings();
});
els.diyRibSwatches?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-color]");
  if (!btn) return;
  appState.ribbonCfg.useThemeColor = false;
  appState.ribbonCfg.color = btn.dataset.color;
  syncDiyUI();
  saveDiySettings();
});
els.diyRibDirBtn.addEventListener("click", () => {
  appState.ribbonCfg.direction = (appState.ribbonCfg.direction ?? 1) >= 0 ? -1 : 1;
  rebuildRibbon();
  syncDiyUI();
  saveDiySettings();
});
els.diyRibbonReset.addEventListener("click", () => {
  Object.assign(appState.ribbonCfg, { startT: 0.04, endT: 0.94, startAngle: 0, turns: 5.5, direction: 1, offset: 0.22, width: 1.35, opacity: 0.58, useThemeColor: true });
  rebuildRibbon();
  syncDiyUI();
  saveDiySettings();
});

// 自由扎蝴蝶结 / 丝带环
els.diyBowAdd.addEventListener("click", () => {
  addCustomRibbon({ kind: "bow", color: els.diyNewBowColor.value });
  saveDiySettings();
  showToast("已扎上一个 3D 蝴蝶结 🎀");
});
els.diyBandAdd.addEventListener("click", () => {
  addCustomRibbon({ kind: "band", color: els.diyNewBowColor.value });
  saveDiySettings();
  showToast("已添加一圈定制丝带环 🎀");
});
els.diyRibbonPlaceBtn.addEventListener("click", () => setPlaceMode("ribbon"));
els.diyBowClear.addEventListener("click", () => {
  clearCustomRibbons();
  saveDiySettings();
  showToast("已清空自由扎的彩带");
});
els.diyCustomRibSelect.addEventListener("change", () => {
  appState.selectedRibbonId = Number(els.diyCustomRibSelect.value);
  syncCustomRibbonDiyUI();
});
els.diyCustomRibDel.addEventListener("click", () => {
  if (appState.selectedRibbonId) {
    removeCustomRibbon(appState.selectedRibbonId);
    saveDiySettings();
  }
});
[els.diyCribT, els.diyCribAng, els.diyCribSize].forEach(inp => {
  inp.addEventListener("input", () => {
    if (!appState.selectedRibbonId) return;
    updateCustomRibbon(appState.selectedRibbonId, {
      t: Number(els.diyCribT.value),
      angle: Number(els.diyCribAng.value),
      size: Number(els.diyCribSize.value),
    });
    saveDiySettings();
  });
});

// 礼物盒 DIY（支持挂树上 OR 放地面）
els.diyGiftsToggle.addEventListener("change", () => {
  setGiftsVisible(els.diyGiftsToggle.checked);
  saveDiySettings();
});
els.diyGiftAddTree.addEventListener("click", () => {
  addGift({ mount: "tree", color: els.diyGiftColor.value });
  saveDiySettings();
  showToast("已将礼物盒挂到树上 🎄🎁");
});
els.diyGiftAdd.addEventListener("click", () => {
  addGift({ mount: "ground", color: els.diyGiftColor.value });
  saveDiySettings();
  showToast("已将礼物盒摆在树下 🎁");
});
els.diyGiftPlaceBtn.addEventListener("click", () => setPlaceMode("gift"));
els.diyGiftCluster.addEventListener("click", () => {
  addGiftDecorCluster();
  saveDiySettings();
  showToast("已一键点缀满树礼物盒 ✨🎁");
});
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
els.diyGiftMountSeg.addEventListener("click", (e) => {
  const btn = e.target.closest(".diy-seg-btn");
  if (!btn || !appState.selectedGiftId) return;
  const nextMount = btn.dataset.mount === "tree" ? "tree" : "ground";
  const cur = appState.gifts.find(g => g.id === appState.selectedGiftId);
  const patch = { mount: nextMount };
  if (cur) {
    if (nextMount === "tree" && (cur.size ?? 1) > 0.85) patch.size = 0.5;
    else if (nextMount === "ground" && (cur.size ?? 1) < 0.75) patch.size = 1.15;
  }
  updateGiftPosition(appState.selectedGiftId, patch);
  saveDiySettings();
});
[els.diyGiftT, els.diyGiftAngle, els.diyGiftRad, els.diyGiftX, els.diyGiftZ, els.diyGiftSize, els.diyGiftRot].forEach(inp => {
  inp.addEventListener("input", () => {
    if (!appState.selectedGiftId) return;
    updateGiftPosition(appState.selectedGiftId, {
      t: Number(els.diyGiftT.value),
      angle: Number(els.diyGiftAngle.value),
      radiusOffset: Number(els.diyGiftRad.value),
      x: Number(els.diyGiftX.value),
      z: Number(els.diyGiftZ.value),
      size: Number(els.diyGiftSize.value),
      rotY: Number(els.diyGiftRot.value),
    });
    saveDiySettings();
  });
});

// 礼物盒内惊喜信息绑定（送礼人 / 礼物名 / 留言 / 快递单号 / 商品链接）
[els.diyGiftSender, els.diyGiftName, els.diyGiftMsg, els.diyGiftTracking, els.diyGiftUrl].forEach(inp => {
  inp?.addEventListener("input", () => {
    const cur = appState.gifts.find(g => g.id === appState.selectedGiftId);
    if (!cur) return;
    cur.sender = els.diyGiftSender.value;
    cur.giftName = els.diyGiftName.value;
    cur.message = els.diyGiftMsg.value;
    cur.trackingNo = els.diyGiftTracking.value.trim();
    const rawUrl = els.diyGiftUrl.value.trim();
    cur.productUrl = extractSafeHttpUrl(rawUrl) || rawUrl;
    saveDiySettings();
  });
});

syncDiyUI();

/* ============================================================
   八·六、礼物盒拆盒惊喜弹窗（支持送礼人/礼物名/快递单号/淘宝拼多多直达） & 分享给 TA
   ============================================================ */
let lastBlessingIndex = -1;
let currentGiftTracking = "";

function showRandomBlessing() {
  const list = appState.blessings.length ? appState.blessings : DEFAULT_BLESSINGS;
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === lastBlessingIndex) i = (i + 1) % list.length;
  lastBlessingIndex = i;
  els.blessingEyebrow.textContent = "A GIFT FOR YOU";
  els.blessingGiftName.hidden = true;
  els.blessingTrackingBox.hidden = true;
  els.blessingProductLink.hidden = true;
  els.blessingNext.hidden = false;
  els.blessingCustomize.hidden = !!appState.isSharedView;
  els.blessingText.textContent = list[i];
  els.blessingModal.classList.add("is-open");
}

function openGiftSurpriseModal(rec) {
  const hasCustom = rec && (rec.sender || rec.giftName || rec.message || rec.trackingNo || rec.productUrl);
  if (!hasCustom) {
    showRandomBlessing();
    return;
  }
  const senderText = rec.sender?.trim();
  els.blessingEyebrow.textContent = senderText ? `${senderText} 送你的圣诞礼物` : "A SPECIAL GIFT FOR YOU";

  if (rec.giftName?.trim()) {
    els.blessingGiftName.textContent = `🎁 ${rec.giftName.trim()}`;
    els.blessingGiftName.hidden = false;
  } else {
    els.blessingGiftName.hidden = true;
  }

  els.blessingText.textContent = rec.message?.trim() || "圣诞快乐，愿这份小礼物带给你好心情 ✦";

  const track = rec.trackingNo?.trim() || "";
  currentGiftTracking = track;
  if (track) {
    els.blessingTrackingText.textContent = `📦 快递单号：${track}`;
    els.blessingQueryTrack.href = `https://www.kuaidi100.com/chaxun?nu=${encodeURIComponent(track)}`;
    els.blessingTrackingBox.hidden = false;
  } else {
    els.blessingTrackingBox.hidden = true;
  }

  const safeUrl = extractSafeHttpUrl(rec.productUrl);
  if (safeUrl) {
    els.blessingProductLink.href = safeUrl;
    els.blessingProductLink.hidden = false;
  } else {
    els.blessingProductLink.hidden = true;
  }

  els.blessingNext.hidden = true;
  els.blessingCustomize.hidden = true;
  els.blessingModal.classList.add("is-open");
}

function closeBlessingModal() { els.blessingModal.classList.remove("is-open"); }

bus.on("gift:clicked", ({ id } = {}) => {
  syncGiftDiyUI();
  const rec = appState.gifts.find(g => g.id === id) || appState.gifts.find(g => g.id === appState.selectedGiftId);
  openGiftSurpriseModal(rec);
});
els.blessingCopyTrack?.addEventListener("click", async () => {
  if (!currentGiftTracking) return;
  try {
    await navigator.clipboard.writeText(currentGiftTracking);
    showToast(`已复制快递单号：${currentGiftTracking} 📋`);
  } catch (e) {
    showToast(`快递单号：${currentGiftTracking}`);
  }
});
els.blessingClose.addEventListener("click", closeBlessingModal);
els.blessingScrim.addEventListener("click", closeBlessingModal);
els.blessingNext.addEventListener("click", showRandomBlessing);
els.blessingCustomize.addEventListener("click", () => { closeBlessingModal(); openBlessingEditor(); });

/* --------------------- 专属分享链接 & .xmas 礼盒导入导出 --------------------- */
function openShareModal() {
  els.shareResultBox.hidden = true;
  els.shareQrWrap.style.display = "none";
  els.shareModal.classList.add("is-open");
  root.classList.add("panel-open");
}
function closeShareModal() {
  els.shareModal.classList.remove("is-open");
  root.classList.remove("panel-open");
}
els.shareBtn?.addEventListener("click", openShareModal);
els.diyGiftShareBtn?.addEventListener("click", openShareModal);
els.shareModalClose?.addEventListener("click", closeShareModal);
els.shareModalScrim?.addEventListener("click", closeShareModal);

els.shareGenerateBtn?.addEventListener("click", async () => {
  try {
    const res = await createShareUrl({
      passcode: els.sharePasscode.value.trim(),
      includePhotos: els.shareIncludePhotos.checked,
      usePublicBase: true,
    }, dedicationText);
    els.shareUrlOutput.value = res.url;
    els.shareResultBox.hidden = false;
    const isLong = res.length > 14000;
    els.shareMetaInfo.textContent = `包含 ${res.giftCount} 个礼物 / ${res.photoCount} 张照片（链接长度 ${res.length} 字符${isLong ? "，照片较多建议改用导出 .xmas 文件" : ""}）`;
    if (res.length <= 250) {
      els.shareQrWrap.innerHTML = generateQrSvg(res.url, 150);
      els.shareQrWrap.style.display = "flex";
    } else {
      els.shareQrWrap.style.display = "none";
    }
    showToast("已生成专属心意链接 💌");
  } catch (e) {
    showToast("生成分享链接失败：" + (e.message || ""));
  }
});

els.shareCopyBtn?.addEventListener("click", async () => {
  const txt = els.shareUrlOutput.value.trim();
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    showToast("已复制专属链接！直接发给 TA 即可 ✦");
  } catch (e) {
    els.shareUrlOutput.select();
    document.execCommand?.("copy");
    showToast("已选中链接，请按 Ctrl+C 复制");
  }
});

els.shareExportBtn?.addEventListener("click", async () => {
  const payload = await buildSharePayload({
    includePhotos: true,
    fullResPhotos: true,
    dedicationText,
  });
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `christmas-gift-${Date.now()}.xmas`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast("已导出专属 .xmas 礼盒文件 📦");
});

els.shareImportBtn?.addEventListener("click", () => els.shareImportFile.click());
els.shareImportFile?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const obj = JSON.parse(String(ev.target.result || ""));
      applySharedPayload(obj, {
        setTreeStyle, setTrunkVisible, setOrnamentsVisible, setTopperStyle,
        applyTreeStageTransform, applyLightingSettings, setRibbonVisible,
        rebuildRibbon, syncCustomRibbonsFromState, syncGiftsFromState,
        setGiftsVisible, addPhoto, clearPhotos, applyDedication,
      });
      syncDiyUI();
      if (els.sharedBanner) els.sharedBanner.hidden = false;
      closeShareModal();
      showToast("已成功拆开 .xmas 专属礼盒 🎁");
    } catch (err) {
      showToast("文件格式不正确，无法读取礼盒");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

els.sharedCreateMine?.addEventListener("click", () => {
  history.replaceState(null, "", location.pathname + location.search);
  location.reload();
});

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

// 手势清单弹窗
els.gestureGuideBtn.addEventListener("click", () => {
  els.gestureGuideModal.classList.add("is-open");
  root.classList.add("panel-open");
});
const closeGestureGuide = () => {
  els.gestureGuideModal.classList.remove("is-open");
  root.classList.remove("panel-open");
};
els.gestureGuideClose.addEventListener("click", closeGestureGuide);
els.gestureGuideScrim.addEventListener("click", closeGestureGuide);

/* ============================================================
   九、模式切换 & 隐身摄像头开关
   ============================================================ */
function updateModeUI() {
  const isAtmo = appState.experienceMode === "atmosphere";
  root.classList.toggle("is-atmosphere", isAtmo);
  els.atmosphereBtnLabel.textContent = isAtmo ? "交互模式" : "45° 氛围";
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
  showToast("已进入斜 45° 风雪旋转氛围模式 · 拖拽画面或点按钮返回", 2400);
}

function exitAtmosphereMode() {
  if (appState.experienceMode !== "atmosphere") return;
  atmoHandWakeFrames = 0;
  if (els.atmoTunePop) els.atmoTunePop.hidden = true;
  setAtmosphereMode(false);
  updateModeUI();
  showToast("已回到交互模式", 1600);
}

// 45° 沉浸氛围模式随手微调浮窗事件绑定
els.atmoTuneBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!els.atmoTunePop) return;
  els.atmoTunePop.hidden = !els.atmoTunePop.hidden;
  syncDiyUI();
});
els.atmoTuneClose?.addEventListener("click", () => { if (els.atmoTunePop) els.atmoTunePop.hidden = true; });
els.atmoEditTextBtn?.addEventListener("click", () => {
  if (els.atmoTunePop) els.atmoTunePop.hidden = true;
  openDedicationEditor();
});
// 灯光氛围 DIY (衔接)
[els.atmoSnowSpeed, els.atmoSnowSize, els.atmoSnowDensity, els.atmoWind, els.atmoTreeHeight, els.atmoTreeWidth].filter(Boolean).forEach(inp => {
  inp.addEventListener("input", () => {
    appState.snowSpeed = Number(els.atmoSnowSpeed.value);
    appState.snowSize = Number(els.atmoSnowSize.value);
    appState.snowDensity = Number(els.atmoSnowDensity.value);
    appState.windStrength = Number(els.atmoWind.value);
    appState.treeHeightScale = Number(els.atmoTreeHeight.value);
    appState.treeWidthScale = Number(els.atmoTreeWidth.value);
    applyTreeStageTransform();
    syncDiyUI();
    saveDiySettings();
  });
});
[els.atmoRibWidth, els.atmoRibOpacity].filter(Boolean).forEach(inp => {
  inp.addEventListener("input", () => {
    appState.ribbonCfg.width = Number(els.atmoRibWidth.value);
    appState.ribbonCfg.opacity = Number(els.atmoRibOpacity.value);
    rebuildRibbon();
    syncDiyUI();
    saveDiySettings();
  });
});
els.atmoWindDir?.addEventListener("change", () => {
  appState.windDir = els.atmoWindDir.value;
  applyLightingSettings();
  syncDiyUI();
  saveDiySettings();
});
els.atmoSnowColor?.addEventListener("input", () => applyCustomSnowColor(els.atmoSnowColor.value));
els.atmoSnowColor?.addEventListener("change", () => applyCustomSnowColor(els.atmoSnowColor.value, "自定义色"));
els.atmoSnowSwatches?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-color]");
  if (btn) applyCustomSnowColor(btn.dataset.color, btn.textContent?.trim());
});
els.atmoRibColor?.addEventListener("input", () => {
  appState.ribbonCfg.useThemeColor = false;
  appState.ribbonCfg.color = els.atmoRibColor.value;
  syncDiyUI();
  saveDiySettings();
});
els.atmoRibSwatches?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-color]");
  if (!btn) return;
  appState.ribbonCfg.useThemeColor = false;
  appState.ribbonCfg.color = btn.dataset.color;
  syncDiyUI();
  saveDiySettings();
});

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
  els.cameraToggleLabel.textContent = on ? "手势控制：开" : "手势控制：关";
  els.moveHint.textContent = on
    ? "隐身手势控制已开启（不显示人物画面）：食指移光标 · 捏合点开照片/按钮 · 双指缩放 ✦"
    : "鼠标拖拽旋转 · 滚轮缩放 · 开启手势后可隐身用手指完全替代鼠标操作 ✦";
}

function stopCamera() {
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  loopRunning = false; lastVideoTime = -1;
  els.webcam.srcObject = null;
  els.webcam.classList.remove("is-playing");
  overlayCtx.clearRect(0, 0, els.overlay.width, els.overlay.height);
  trailCtx.clearRect(0, 0, els.trail.width, els.trail.height);
  appState.cameraOn = false;
  clearGestureRuntimeState();
  syncCameraUI();
  updateHUD();
  showToast("已关闭摄像头手势控制", 2000);
}

async function startCamera() {
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("当前浏览器不支持摄像头，请使用鼠标/触控操作", 3000);
    return;
  }
  els.cameraToggleLabel.textContent = "加载模型…";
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
    // 人物画面始终隐藏（is-privacy-hidden），保证不露脸的同时后台照常追踪！
    els.cameraPanel.classList.add("is-privacy-hidden");
    syncCameraUI();
    startLoop();
    showToast("隐身手势已开启（镜头画面已隐藏）· 伸出食指即可操控 ✦", 3200);
  } catch (e) {
    stream = null;
    appState.cameraOn = false;
    syncCameraUI();
    showToast("未授予摄像头权限，已保持鼠标模式", 3000);
  }
}

els.cameraToggle.addEventListener("click", () => {
  if (appState.cameraOn || stream) stopCamera();
  else startCamera();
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
   十、手势检测主循环 & 根目录图片自动上树 & 音乐初始化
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

    updateGesture(results);
    if (appState.experienceMode === "atmosphere") {
      if (gesture.handPresent) atmoHandWakeFrames++;
      else atmoHandWakeFrames = 0;
      if (atmoHandWakeFrames >= 5) exitAtmosphereMode();
    }

    const learnLm = currentLandmarks[leadHandIdx] || currentLandmarks[0];
    recognize(learnLm || null);
    applyTakeover();

    processHandMouse();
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
  else if (els.shareModal?.classList.contains("is-open")) closeShareModal();
  else if ($("music-modal")?.classList.contains("is-open")) $("music-modal").classList.remove("is-open");
  else if (els.gestureGuideModal?.classList.contains("is-open")) closeGestureGuide();
  else if (els.blessingEditor.classList.contains("is-open")) closeBlessingEditor();
  else if (els.blessingModal.classList.contains("is-open")) closeBlessingModal();
  else if (els.dedicationEditor.classList.contains("is-open")) closeDedicationEditor();
  else if (viewerState.open) closeViewer();
  else if (els.memoryPanel.classList.contains("is-open")) closeMemory();
  else if (learnConfig.previewMode) exitCinema();
});

async function initShareBoot() {
  const token = getShareHashToken();
  if (!token) {
    loadLocalPhotos();
    return;
  }
  const applyObj = (obj) => {
    applySharedPayload(obj, {
      setTreeStyle, setTrunkVisible, setOrnamentsVisible, setTopperStyle,
      applyTreeStageTransform, applyLightingSettings, setRibbonVisible,
      rebuildRibbon, syncCustomRibbonsFromState, syncGiftsFromState,
      setGiftsVisible, addPhoto, clearPhotos, applyDedication,
    });
    applyDedicationFont(appState.dedicationFont);
    syncDiyUI();
    if (els.sharedBanner) els.sharedBanner.hidden = false;
  };

  if (token.locked) {
    els.unlockModal?.classList.add("is-open");
    const tryUnlock = async () => {
      const code = els.unlockPasscodeInput.value.trim();
      if (!code) { showToast("请输入解锁暗号"); return; }
      try {
        const obj = await decodeShareToken(token, code);
        els.unlockModal.classList.remove("is-open");
        applyObj(obj);
        showToast("暗号正确！已为你点亮 TA 准备的圣诞树 🎁");
      } catch (e) {
        showToast("暗号不对哦，再试一次吧");
      }
    };
    els.unlockConfirmBtn?.addEventListener("click", tryUnlock);
    els.unlockPasscodeInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") tryUnlock(); });
    els.unlockSkipBtn?.addEventListener("click", () => {
      history.replaceState(null, "", location.pathname + location.search);
      location.reload();
    });
    return;
  }

  try {
    const obj = await decodeShareToken(token);
    applyObj(obj);
    showToast("收到一棵专属圣诞树 · 点击树上礼物拆开看看吧 🎁", 3200);
  } catch (e) {
    showToast("分享链接解析失败，已为你切换到空白圣诞树");
    loadLocalPhotos();
  }
}

bootScene();
initShareBoot();
window.addEventListener("hashchange", initShareBoot);
initMusic();
syncCameraUI();
updateModeUI();
updateHUD();

console.log("✅ 升级版交互圣诞树（隐身手势鼠标/真实松树/极光灯光/专属礼物分享/多平台音乐）就绪");
