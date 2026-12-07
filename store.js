// ============================================================
// store.js — 单一数据源 + 事件总线
// 负责解耦「手势/UI/音乐层」与「3D 场景层(main.js)」
// ============================================================

/** 手势与虚拟鼠标状态：由 app.js 每帧写入，main.js 每帧读取 */
export const gesture = {
  handPresent: false,
  handCount: 0,
  openness: 0,
  spread: 0,
  scale: 1,
  spin: 0,
  spinActive: false,
  palmAngle: null,
  pinch: false,
  point: false,
  twoFinger: false,
  zoomDelta: 0,
  pointX: 0,
  pointY: 0,
  pinchX: 0,
  pinchY: 0,
  cursorX: 0.5,
  cursorY: 0.5,
  cursorActive: false,
  pinchDragging: false,
  pinchDX: 0,
  pinchDY: 0,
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
  hoveredType: null, // "photo" | "gift" | "dom" | null
  hoveredId: null,
  hoveredLabel: "",
  mlLabel: "",
  mlConfidence: 0,
  mlPrediction: null,
};

/** 音乐律动状态：由 music.js 实时写入，main.js 读取联动光效 */
export const audioState = {
  playing: false,
  title: "未播放背景音乐",
  artist: "",
  platform: "",
  beat: 0,      // 0..1 实时节拍能量
  bass: 0,      // 0..1 低频鼓点
};

/** 照片数据：每张 {id, src, caption, t, angle, radiusOffset, scale, ...} */
export const photos = [];
let _photoId = 0;
export function nextPhotoId() { return ++_photoId; }

let _giftId = 0;
export function nextGiftId() { return ++_giftId; }

let _ribbonId = 0;
export function nextRibbonId() { return ++_ribbonId; }

/** 默认 5 条通用祝福 */
export const DEFAULT_BLESSINGS = [
  "愿这个冬天，所有的美好都如约而至 ✦",
  "平安喜乐，万事胜意，圣诞快乐！",
  "愿你的每一天都像圣诞夜的星光一样闪耀",
  "冬日虽寒，愿有人为你留一盏温暖的灯",
  "岁岁常欢愉，年年皆胜意 · Merry Christmas",
];

/** 6 套灯光氛围预设 */
export const LIGHTING_PRESETS = {
  aurora: {
    name: "星夜极光",
    bgColor: "#030710",
    auroraEnabled: true,
    auroraColor1: "#1cf4a8",
    auroraColor2: "#7c5cff",
    auroraIntensity: 0.95,
    keyColor: "#e6f4ff",
    keyIntensity: 1.15,
    rimColor: "#93c5fd",
    rimIntensity: 1.0,
    ambientColor: "#9cc5ff",
    ambientIntensity: 0.72,
    orbitLights: true,
    orbitColorA: "#60a5fa",
    orbitColorB: "#fbbf24",
    snowTint: "white",
    snowColor: "#ffffff",
  },
  roseGalaxy: {
    name: "粉金星河",
    bgColor: "#040308",
    auroraEnabled: false,
    auroraColor1: "#f472b6",
    auroraColor2: "#fbbf24",
    auroraIntensity: 0.45,
    keyColor: "#ffe4f0",
    keyIntensity: 1.1,
    rimColor: "#f9a8d4",
    rimIntensity: 1.0,
    ambientColor: "#e8c8ff",
    ambientIntensity: 0.65,
    orbitLights: true,
    orbitColorA: "#f472b6",
    orbitColorB: "#fcd34d",
    snowTint: "pink",
    snowColor: "#ff9cd2",
  },
  warmGold: {
    name: "暖金烛光",
    bgColor: "#090603",
    auroraEnabled: false,
    auroraColor1: "#fbbf24",
    auroraColor2: "#f97316",
    auroraIntensity: 0.4,
    keyColor: "#ffe2a8",
    keyIntensity: 1.25,
    rimColor: "#ffb85c",
    rimIntensity: 1.0,
    ambientColor: "#ffdca8",
    ambientIntensity: 0.72,
    orbitLights: false,
    orbitColorA: "#ffd479",
    orbitColorB: "#fb923c",
    snowTint: "gold",
    snowColor: "#ffe08a",
  },
  iceBlue: {
    name: "冰蓝极地",
    bgColor: "#020812",
    auroraEnabled: true,
    auroraColor1: "#38bdf8",
    auroraColor2: "#818cf8",
    auroraIntensity: 0.75,
    keyColor: "#dff3ff",
    keyIntensity: 1.2,
    rimColor: "#60a5fa",
    rimIntensity: 1.15,
    ambientColor: "#b8dcff",
    ambientIntensity: 0.76,
    orbitLights: true,
    orbitColorA: "#38bdf8",
    orbitColorB: "#c4b5fd",
    snowTint: "white",
    snowColor: "#ffffff",
  },
  violet: {
    name: "梦幻紫霞",
    bgColor: "#080410",
    auroraEnabled: true,
    auroraColor1: "#c084fc",
    auroraColor2: "#f472b6",
    auroraIntensity: 0.78,
    keyColor: "#f5e6ff",
    keyIntensity: 1.15,
    rimColor: "#e879f9",
    rimIntensity: 1.1,
    ambientColor: "#d8b4fe",
    ambientIntensity: 0.72,
    orbitLights: true,
    orbitColorA: "#c084fc",
    orbitColorB: "#fb7185",
    snowTint: "custom",
    snowColor: "#d8b4fe",
  },
  neonParty: {
    name: "圣诞霓虹",
    bgColor: "#04070b",
    auroraEnabled: true,
    auroraColor1: "#22c55e",
    auroraColor2: "#ef4444",
    auroraIntensity: 0.7,
    keyColor: "#fff4e6",
    keyIntensity: 1.15,
    rimColor: "#fb7185",
    rimIntensity: 1.2,
    ambientColor: "#cbd5e1",
    ambientIntensity: 0.72,
    orbitLights: true,
    orbitColorA: "#ef4444",
    orbitColorB: "#22c55e",
    snowTint: "white",
    snowColor: "#ffffff",
  },
};

/** 体验模式与高自由度 DIY 状态 */
export const appState = {
  isSharedView: false,           // true 表示正在查看他人通过专属链接分享的圣诞树
  experienceMode: "interactive", // "interactive" | "atmosphere"
  cameraOn: false,
  hideCameraFeed: true,          // 默认隐藏人物摄像头画面，仅保留后台手势识别

  // 树形、树干树根与位置
  treeStyle: "tiered",           // "tiered" (虚拟荧光树) | "real" (真实树叶圣诞树) | "spiral" (流光螺旋)
  showTrunk: true,
  showOrnaments: true,           // 树身装饰彩球与串灯
  topperStyle: "star",           // "star" (五角星) | "heart" (心形灯)
  treePosX: 0,
  treePosY: 0,
  treeScale: 1,
  treeWidthScale: 1.0,           // 0.55 .. 1.65 (胖瘦)
  treeHeightScale: 1.0,          // 0.55 .. 1.65 (高低)

  // 风雪飘摇强度、速度、大小、密度与方向
  windStrength: 1.0,             // 0 .. 2.0
  snowSpeed: 1.0,                // 0.2 .. 3.0
  snowSize: 1.0,                 // 0.4 .. 2.4
  snowDensity: 1.0,              // 0.2 .. 2.0
  windDir: "diagonal",           // "diagonal" | "left" | "right" | "front" | "calm"

  // 左上角 / 左侧自定义艺术字体预设
  dedicationFont: "script",      // "script" | "brush" | "serif" | "calligraphy" | "cute" | "neon"

  // 背景与舞台灯光自定义
  lighting: {
    preset: "aurora",
    ...LIGHTING_PRESETS.aurora,
  },

  // 主螺旋彩带开关与位置形态
  ribbon: true,
  ribbonCfg: {
    startT: 0.04,
    endT: 0.94,
    startAngle: 0,
    turns: 5.5,
    direction: 1,                // 1 顺向 | -1 反向
    offset: 0.22,
    width: 1.35,
    opacity: 0.58,
    color: "#ff9cd2",
    useThemeColor: true,
  },

  // 自由扎的彩带 / 蝴蝶结（任意树身位置）
  customRibbons: [],             // [{ id, kind: "bow" | "band", t, angle, radiusOffset, size, color, tilt }]
  selectedRibbonId: null,

  // 礼物盒（支持挂在树上 mount="tree" 或摆在树下 mount="ground"）
  gifts: [],                     // [{ id, mount, x, z, t, angle, radiusOffset, size, rotY, color, ribbonColor }]
  giftsVisible: true,
  selectedGiftId: null,
  selectedPhotoId: null,

  // 点击放置模式: null | "gift" | "photo" | "ribbon"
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
