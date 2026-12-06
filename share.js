// ============================================================
// share.js — 私人礼物隔离 & 专属圣诞树分享链接 (#s=...) & .xmas 礼盒导入导出
// 保证：
//   1. 直接打开公共网址的人看不到任何别人的私人礼物/照片（完全隔离，空白自由 DIY）
//   2. 通过「生成给 TA 的专属链接」发给另一半，对方点开就能看到你布置的一切与专属惊喜礼物
// ============================================================
import { appState, photos, nextGiftId, nextRibbonId } from "./store.js";

const PUBLIC_SHARE_BASE = "https://gujiangxin7-lang.github.io/christmas-tree-wish/";

export function extractSafeHttpUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = s.match(/https?:\/\/[^\s"'<>，,；;）)]+/i);
  if (!m) return "";
  try {
    const u = new URL(m[0]);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
  } catch (e) {}
  return "";
}

function bytesToBase64Url(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str) {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function gzipCompress(str) {
  const raw = new TextEncoder().encode(str);
  if (typeof CompressionStream === "undefined") {
    return { mode: "raw", data: bytesToBase64Url(raw) };
  }
  const cs = new CompressionStream("gzip");
  const writer = cs.writable.getWriter();
  writer.write(raw);
  writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return { mode: "gz", data: bytesToBase64Url(new Uint8Array(buf)) };
}

async function gzipDecompress(mode, b64) {
  const bytes = base64UrlToBytes(b64);
  if (mode !== "gz" || typeof DecompressionStream === "undefined") {
    return new TextDecoder().decode(bytes);
  }
  const ds = new DecompressionStream("gzip");
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new TextDecoder().decode(new Uint8Array(buf));
}

function xorCipher(str, passcode) {
  if (!passcode) return str;
  const key = Array.from(new TextEncoder().encode(passcode));
  const bytes = new TextEncoder().encode(str);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ key[i % key.length];
  }
  return "ENC:" + bytesToBase64Url(out);
}

function xorDecipher(text, passcode) {
  if (!text.startsWith("ENC:")) return text;
  if (!passcode) throw new Error("NEED_PASSCODE");
  const key = Array.from(new TextEncoder().encode(passcode));
  const bytes = base64UrlToBytes(text.slice(4));
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ key[i % key.length];
  }
  const decoded = new TextDecoder().decode(out);
  if (!decoded.startsWith("{")) throw new Error("WRONG_PASSCODE");
  return decoded;
}

async function compressPhotoForShare(src, maxSide = 300, quality = 0.62) {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function buildSharePayload({ includePhotos = true, fullResPhotos = false, dedicationText = "" } = {}) {
  const packedPhotos = [];
  if (includePhotos) {
    for (const p of photos) {
      const src = fullResPhotos ? p.src : await compressPhotoForShare(p.src);
      if (!src) continue;
      packedPhotos.push({
        src,
        caption: p.caption || "",
        t: p.t,
        angle: p.angle,
        radiusOffset: p.radiusOffset,
        scale: p.scale,
      });
    }
  }

  return {
    v: 1,
    dedication: dedicationText || "",
    dedicationFont: appState.dedicationFont || "script",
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
    lighting: appState.lighting,
    ribbon: appState.ribbon,
    ribbonCfg: appState.ribbonCfg,
    customRibbons: appState.customRibbons.map(({ kind, t, angle, radiusOffset, size, color, tilt }) => ({ kind, t, angle, radiusOffset, size, color, tilt })),
    giftsVisible: appState.giftsVisible,
    gifts: appState.gifts.map(({ mount, x, z, t, angle, radiusOffset, size, rotY, color, sender, giftName, message, trackingNo, productUrl }) => ({
      mount, x, z, t, angle, radiusOffset, size, rotY, color,
      sender: sender || "",
      giftName: giftName || "",
      message: message || "",
      trackingNo: trackingNo || "",
      productUrl: productUrl || "",
    })),
    theme: appState.theme,
    customPrimary: appState.customPrimary,
    customGlow: appState.customGlow,
    blessings: appState.blessings,
    photos: packedPhotos,
  };
}

export async function createShareUrl({ passcode = "", includePhotos = true, usePublicBase = true } = {}, dedicationText = "") {
  const payload = await buildSharePayload({ includePhotos, fullResPhotos: false, dedicationText });
  let jsonStr = JSON.stringify(payload);
  if (passcode) jsonStr = xorCipher(jsonStr, passcode);
  const { mode, data } = await gzipCompress(jsonStr);
  const hash = passcode ? `#s=${mode}:${data}&lock=1` : `#s=${mode}:${data}`;
  const isLocal = /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
  const base = (usePublicBase && isLocal) ? PUBLIC_SHARE_BASE : (location.origin + location.pathname);
  return {
    url: base + hash,
    localUrl: location.origin + location.pathname + hash,
    length: (base + hash).length,
    photoCount: payload.photos.length,
    giftCount: payload.gifts.length,
  };
}

export function getShareHashToken() {
  const h = location.hash || "";
  if (!h.startsWith("#s=")) return null;
  const params = new URLSearchParams(h.slice(1));
  const raw = params.get("s") || "";
  const locked = params.get("lock") === "1";
  const colon = raw.indexOf(":");
  if (colon < 0) return null;
  return { mode: raw.slice(0, colon), data: raw.slice(colon + 1), locked };
}

export async function decodeShareToken(token, passcode = "") {
  const rawText = await gzipDecompress(token.mode, token.data);
  const jsonText = rawText.startsWith("ENC:") ? xorDecipher(rawText, passcode) : rawText;
  const obj = JSON.parse(jsonText);
  if (!obj || typeof obj !== "object") throw new Error("无效的分享数据");
  return obj;
}

export function applySharedPayload(saved, { setTreeStyle, setTrunkVisible, setOrnamentsVisible, setTopperStyle, applyTreeStageTransform, applyLightingSettings, setRibbonVisible, rebuildRibbon, syncCustomRibbonsFromState, syncGiftsFromState, setGiftsVisible, addPhoto, clearPhotos, applyDedication }) {
  appState.isSharedView = true;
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
  if (saved.lighting && typeof saved.lighting === "object") Object.assign(appState.lighting, saved.lighting);
  if (typeof saved.ribbon === "boolean") appState.ribbon = saved.ribbon;
  if (saved.ribbonCfg && typeof saved.ribbonCfg === "object") Object.assign(appState.ribbonCfg, saved.ribbonCfg);

  appState.customRibbons = Array.isArray(saved.customRibbons)
    ? saved.customRibbons.map(r => ({ ...r, id: nextRibbonId() }))
    : [];
  appState.selectedRibbonId = appState.customRibbons[0]?.id ?? null;

  if (typeof saved.giftsVisible === "boolean") appState.giftsVisible = saved.giftsVisible;
  appState.gifts = Array.isArray(saved.gifts)
    ? saved.gifts.map(g => ({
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
    }))
    : [];
  appState.selectedGiftId = appState.gifts[0]?.id ?? null;

  if (["classic", "pink", "blue", "custom"].includes(saved.theme)) appState.theme = saved.theme;
  if (typeof saved.customPrimary === "string") appState.customPrimary = saved.customPrimary;
  if (typeof saved.customGlow === "string") appState.customGlow = saved.customGlow;
  if (Array.isArray(saved.blessings) && saved.blessings.length > 0) {
    appState.blessings = saved.blessings.map(String).filter(Boolean);
  }

  applyDedication?.(saved.dedication || "");
  setTreeStyle(appState.treeStyle);
  setTrunkVisible(appState.showTrunk);
  setOrnamentsVisible(appState.showOrnaments);
  setTopperStyle(appState.topperStyle);
  applyTreeStageTransform();
  applyLightingSettings();
  setRibbonVisible(appState.ribbon);
  rebuildRibbon();
  syncCustomRibbonsFromState();
  syncGiftsFromState();
  setGiftsVisible(appState.giftsVisible);

  if (Array.isArray(saved.photos)) {
    clearPhotos();
    for (const p of saved.photos) {
      if (p?.src) addPhoto(p.src, p.caption || "圣诞回忆", p);
    }
  }
}
