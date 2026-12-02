// ============================================================
// store.js — 单一数据源 + 事件总线
// 负责解耦「手势/UI 层(app.js)」与「3D 场景层(main.js)」
// ============================================================

/** 手势状态：由 app.js 每帧写入，main.js 每帧读取 */
export const gesture = {
  handPresent: false,
  handCount: 0,
  openness: 0,
  spread: 0,
  scale: 1,
  spin: 0,
  palmAngle: null,
  pinch: false,
  point: false,
  pointX: 0,
  pointY: 0,
  pinchX: 0,
  pinchY: 0,
  indexX: 0,
  indexY: 0,
  palmX: 0,
  palmY: 0,
  palmDX: 0,
  palmDY: 0,
  palmPath: [],
  pathActive: false,
  ok: false,
  okPulse: 0,
  wishActive: false,
  mode: "idle",
  mlLabel: "",
  mlConfidence: 0,
  mlPrediction: null,
};

/** 照片数据：每张 {id, src, caption, t, angle, radiusOffset, scale, ...} */
export const photos = [];
let _photoId = 0;
export function nextPhotoId() { return ++_photoId; }

let _giftId = 0;
export function nextGiftId() { return ++_giftId; }

/** 默认 5 条通用祝福 */
export const DEFAULT_BLESSINGS = [
  "愿这个冬天，所有的美好都如约而至 ✦",
  "平安喜乐，万事胜意，圣诞快乐！",
  "愿你的每一天都像圣诞夜的星光一样闪耀",
  "冬日虽寒，愿有人为你留一盏温暖的灯",
  "岁岁常欢愉，年年皆胜意 · Merry Christmas",
];

/** 体验模式与高自由度 DIY 状态 */
export const appState = {
  experienceMode: "interactive", // "interactive" | "atmosphere"
  cameraOn: false,

  // 树形、树干树根与位置
  treeStyle: "tiered",           // "tiered" (层级松枝) | "real" (真实松树+粒子) | "spiral" (流光螺旋)
  showTrunk: true,               // 树干与树根
  topperStyle: "star",           // "star" (五角星) | "heart" (心形灯)
  treePosX: 0,                   // -6 .. +6
  treePosY: 0,                   // -4 .. +4
  treeScale: 1,                  // 0.6 .. 1.6

  // 风雪飘摇强度
  windStrength: 1.0,             // 0 .. 2.0

  // 彩带开关与位置形态
  ribbon: true,
  ribbonCfg: {
    startT: 0.04,
    endT: 0.94,
    turns: 5.5,
    offset: 0.25,
    width: 1.0,
  },

  // 礼物盒（默认 0 个，完全由用户自定义添加与摆放位置）
  gifts: [],                     // [{ id, x, z, size, rotY, color }]
  giftsVisible: true,
  selectedGiftId: null,
  selectedPhotoId: null,

  // 点击放置模式: null | "gift" | "photo"
  placeMode: null,

  // 主题配色
  theme: "classic",              // "classic" | "pink" | "blue" | "custom"
  customPrimary: "#4fd8b8",
  customGlow: "#ffd479",
  blessings: [...DEFAULT_BLESSINGS],
};

/** 极简事件总线 */
const _listeners = new Map();
export const bus = {
  on(name, fn) {
    if (!_listeners.has(name)) _listeners.set(name, new Set());
    _listeners.get(name).add(fn);
    return () => bus.off(name, fn);
  },
  off(name, fn) { _listeners.get(name)?.delete(fn); },
  emit(name, payload) {
    const set = _listeners.get(name);
    if (set) for (const fn of set) {
      try { fn(payload); } catch (e) { console.error(`[bus] ${name}`, e); }
    }
  },
};

export const ui = {
  toast: (msg, dur) => bus.emit("ui:toast", { msg, dur }),
};
