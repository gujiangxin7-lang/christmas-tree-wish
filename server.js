const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Readable } = require("stream");

const PORT = 5173;
const ROOT = __dirname;
const SESSIONS_FILE = path.join(ROOT, ".music-sessions.json");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".flac": "audio/flac",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".tgz": "application/gzip",
};
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"]);

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

/* ============================================================
   音乐账号会话存储（仅保存在本机内存与本地文件，不上传任何第三方）
   ============================================================ */
let musicSessions = {
  netease: null, // { cookie, profile: { nickname, avatar, uid } }
  qq: null,      // { cookie, profile: { nickname, avatar, uid } }
  kugou: null,   // { cookie, userid, token, mid, dfid, profile: { nickname, avatar, uid } }
  qishui: null,
};
const pendingNeQr = new Map();
const pendingQqQr = new Map();
const pendingKgQr = new Map();

try {
  if (fs.existsSync(SESSIONS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, "utf8"));
    if (raw && typeof raw === "object") {
      for (const k of ["netease", "qq", "kugou", "qishui"]) {
        if (raw[k] && typeof raw[k] === "object") musicSessions[k] = raw[k];
      }
    }
  }
} catch (e) {}

function saveSessionsFile() {
  try {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(musicSessions, null, 2), "utf8");
  } catch (e) {}
}

function jsonReply(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Private-Network": "true",
  });
  res.end(JSON.stringify(obj));
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > maxBytes) { reject(new Error("Body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

function extractCookies(headers) {
  const raw = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : (headers.get("set-cookie") ? [headers.get("set-cookie")] : []);
  const map = new Map();
  for (const item of raw) {
    const part = String(item).split(";")[0];
    const eq = part.indexOf("=");
    if (eq > 0) {
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      if (v) map.set(k, v);
    }
  }
  return map;
}

function mergeCookieString(existing, newMap) {
  const map = new Map();
  if (existing) {
    for (const seg of existing.split(";")) {
      const eq = seg.indexOf("=");
      if (eq > 0) map.set(seg.slice(0, eq).trim(), seg.slice(eq + 1).trim());
    }
  }
  if (newMap) {
    for (const [k, v] of newMap.entries()) map.set(k, v);
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function getCookieVal(cookieStr, key) {
  if (!cookieStr) return "";
  const m = cookieStr.match(new RegExp(`(?:^|;\\s*)${key}=([^;]+)`));
  return m ? m[1] : "";
}

function calcQQGtk(cookie) {
  const s = getCookieVal(cookie, "qqmusic_key") || getCookieVal(cookie, "p_skey") || getCookieVal(cookie, "skey") || "";
  let hash = 5381;
  for (let i = 0; i < s.length; i++) hash += (hash << 5) + s.charCodeAt(i);
  return 2147483647 & hash;
}

/* ============================================================
   网易云音乐 API（POST + NMTID 会话保持 + os=pc）
   ============================================================ */
async function neRequest(url, cookie = "", bodyObj = null) {
  const headers = {
    "User-Agent": UA,
    "Referer": "https://music.163.com/",
    ...(cookie ? { Cookie: cookie } : {}),
  };
  const opts = { method: bodyObj ? "POST" : "GET", headers };
  if (bodyObj) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    opts.body = new URLSearchParams(Object.entries(bodyObj).map(([k, v]) => [k, String(v)])).toString();
  }
  const r = await fetch(url, opts);
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
  return { status: r.status, data, cookies: extractCookies(r.headers) };
}

async function neFetchProfile(cookie) {
  if (!cookie) return null;
  for (const endpoint of ["https://music.163.com/api/w/nuser/account/get", "https://music.163.com/api/nuser/account/get"]) {
    try {
      const r = await neRequest(endpoint, cookie, {});
      const p = r.data?.profile;
      const acc = r.data?.account;
      if (p && (p.nickname || p.userId)) {
        return { uid: String(p.userId || acc?.id || ""), nickname: p.nickname || "网易云用户", avatar: p.avatarUrl || "" };
      }
      if (acc?.id) {
        return { uid: String(acc.id), nickname: `网易云用户 ${acc.id}`, avatar: "" };
      }
    } catch (e) {}
  }
  return null;
}

/* ============================================================
   QQ 音乐 API（微信扫码 LoginServer.Login + g_tk）
   ============================================================ */
async function qqMusicu(modules, cookie = "") {
  const uin = getCookieVal(cookie, "uin").replace(/^o0*/i, "") || getCookieVal(cookie, "wxuin") || "0";
  const g_tk = calcQQGtk(cookie);
  const payload = modules.req ? {
    comm: { uin: Number(uin) || 0, g_tk, platform: "yqq", ct: 24, cv: 0, ...(modules.comm || {}) },
    req: modules.req,
  } : {
    comm: { uin: Number(uin) || 0, g_tk, platform: "yqq", ct: 24, cv: 0 },
    ...modules,
  };
  const r = await fetch("https://u.y.qq.com/cgi-bin/musicu.fcg", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": UA,
      "Referer": "https://y.qq.com/",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  return { data, cookies: extractCookies(r.headers) };
}

async function qqFetchProfile(cookie) {
  const uin = getCookieVal(cookie, "uin").replace(/^o0*/i, "") || getCookieVal(cookie, "wxuin") || "";
  if (!uin) return null;
  const g_tk = calcQQGtk(cookie);
  try {
    const r = await fetch(`https://c.y.qq.com/rsc/fcgi-bin/fcg_get_user_created_diss.fcg?hostuin=${encodeURIComponent(uin)}&sin=0&size=1&format=json&g_tk=${g_tk}&loginUin=${encodeURIComponent(uin)}`, {
      headers: { "User-Agent": UA, "Referer": "https://y.qq.com/", Cookie: cookie },
    });
    const d = await r.json();
    const nick = d?.data?.hostname || `QQ音乐用户`;
    return { uid: uin, nickname: nick, avatar: "" };
  } catch (e) {
    return { uid: uin, nickname: `QQ音乐用户 ${uin}`, avatar: "" };
  }
}

/* ============================================================
   酷狗音乐签名 & API（kgSign + r_register_dev + QR + 歌单）
   ============================================================ */
function kgSign(params, bodyStr = "") {
  const key = "NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt";
  const keys = Object.keys(params).sort();
  const s = key + keys.map(k => `${k}=${params[k]}`).join("") + bodyStr + key;
  return crypto.createHash("md5").update(s).digest("hex").toUpperCase();
}

function kgSignRegisterDev(params, appid = "1014") {
  const vals = Object.entries(params)
    .filter(([k]) => k !== "signature")
    .map(([, v]) => String(v))
    .sort()
    .join("");
  return crypto.createHash("md5").update(String(appid) + vals + String(appid)).digest("hex");
}

async function kgRegisterDfid(mid) {
  try {
    const bodyB64 = Buffer.from(JSON.stringify({ mid, uuid: mid, appid: "1014", userid: "0" })).toString("base64");
    const p = {
      appid: 1014,
      platid: 4,
      clientver: 0,
      clienttime: Math.floor(Date.now() / 1000),
      mid,
      uuid: mid,
      userid: 0,
      dfid: "-",
      "p.token": "",
    };
    p.signature = kgSignRegisterDev(p, "1014");
    const qs = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();
    const r = await fetch("https://userservice.kugou.com/risk/v1/r_register_dev?" + qs, {
      method: "POST",
      headers: { "Content-Type": "text/plain", "User-Agent": UA },
      body: bodyB64,
    }).then(x => x.json());
    return r?.data?.dfid || "-";
  } catch (e) {
    return "-";
  }
}

/* ============================================================
   音乐路由分发
   ============================================================ */
async function handleMusicApi(req, res, urlPath, query) {
  try {
    if (urlPath === "/api/music/ping") {
      return jsonReply(res, 200, { ok: true, mode: "local-proxy" });
    }

    if (urlPath === "/api/music/sessions" && req.method === "GET") {
      const summary = {};
      for (const p of ["netease", "qq", "kugou", "qishui"]) {
        const s = musicSessions[p];
        const ok = !!(s && (s.cookie || (s.userid && s.token)));
        summary[p] = ok
          ? { loggedIn: true, profile: s.profile || { nickname: "已登录账号", uid: "", avatar: "" } }
          : { loggedIn: false, profile: null };
      }
      return jsonReply(res, 200, { ok: true, sessions: summary });
    }

    if (urlPath === "/api/music/session" && req.method === "POST") {
      const body = await readJsonBody(req);
      const platform = String(body.platform || "").toLowerCase();
      if (!["netease", "qq", "kugou", "qishui"].includes(platform)) {
        return jsonReply(res, 400, { ok: false, error: "不支持的音乐平台" });
      }
      const cookie = String(body.cookie || "").trim();
      if (!cookie) return jsonReply(res, 400, { ok: false, error: "请粘贴有效的登录 Cookie / 会话凭证" });

      let profile = {
        nickname: String(body.nickname || "").trim() || `${platform.toUpperCase()} 用户`,
        uid: String(body.uid || "").trim(),
        avatar: "",
      };
      if (platform === "netease") {
        const p = await neFetchProfile(cookie).catch(() => null);
        if (p) profile = p;
      } else if (platform === "qq") {
        const p = await qqFetchProfile(cookie).catch(() => null);
        if (p) profile = p;
      } else if (platform === "kugou") {
        const uid = getCookieVal(cookie, "KugooID") || getCookieVal(cookie, "userid") || "";
        const token = getCookieVal(cookie, "t") || "";
        const dfid = getCookieVal(cookie, "kg_dfid") || "-";
        const mid = getCookieVal(cookie, "kg_mid") || crypto.createHash("md5").update(cookie).digest("hex");
        if (uid) profile.uid = uid;
        profile.nickname = body.nickname || (uid ? `酷狗用户 ${uid}` : "酷狗已绑定账号");
        musicSessions.kugou = { cookie, userid: uid, token, dfid, mid, profile, updatedAt: Date.now() };
        saveSessionsFile();
        return jsonReply(res, 200, { ok: true, platform, profile });
      }

      musicSessions[platform] = { cookie, profile, updatedAt: Date.now() };
      saveSessionsFile();
      return jsonReply(res, 200, { ok: true, platform, profile });
    }

    if (urlPath === "/api/music/session" && req.method === "DELETE") {
      const platform = String(query.get("platform") || "").toLowerCase();
      if (platform && musicSessions[platform] !== undefined) {
        musicSessions[platform] = null;
        saveSessionsFile();
      }
      return jsonReply(res, 200, { ok: true });
    }

    /* ---------------- 1. 网易云音乐 ---------------- */
    if (urlPath === "/api/music/netease/qr") {
      const r = await neRequest("https://music.163.com/api/login/qrcode/unikey", "os=pc; appver=2.10.6", { type: 1 });
      const unikey = r.data?.unikey;
      if (!unikey) return jsonReply(res, 500, { ok: false, error: r.data?.message || "获取网易云二维码失败" });
      const initCookie = mergeCookieString("os=pc; appver=2.10.6", r.cookies);
      pendingNeQr.set(unikey, { cookie: initCookie, createdAt: Date.now() });
      if (pendingNeQr.size > 30) pendingNeQr.delete(pendingNeQr.keys().next().value);
      return jsonReply(res, 200, {
        ok: true,
        unikey,
        url: `http://music.163.com/login?codekey=${encodeURIComponent(unikey)}`,
      });
    }

    if (urlPath === "/api/music/netease/qr-check") {
      const key = query.get("key") || "";
      if (!key) return jsonReply(res, 400, { ok: false, error: "缺少 key" });
      const st = pendingNeQr.get(key) || { cookie: "os=pc; appver=2.10.6" };
      const r = await neRequest("https://music.163.com/api/login/qrcode/client/login", st.cookie, { key, type: 1 });
      const code = Number(r.data?.code ?? -1);
      st.cookie = mergeCookieString(st.cookie, r.cookies);
      if (code === 803) {
        const cookie = st.cookie;
        const profile = (await neFetchProfile(cookie)) || { uid: "", nickname: "网易云音乐用户", avatar: "" };
        musicSessions.netease = { cookie, profile, updatedAt: Date.now() };
        saveSessionsFile();
        pendingNeQr.delete(key);
        return jsonReply(res, 200, { ok: true, code: 803, message: "登录成功", profile });
      }
      return jsonReply(res, 200, { ok: true, code, message: r.data?.message || "" });
    }

    if (urlPath === "/api/music/netease/playlists") {
      const s = musicSessions.netease;
      if (!s?.cookie) return jsonReply(res, 401, { ok: false, error: "请先登录网易云音乐" });
      let uid = s.profile?.uid;
      if (!uid) {
        const p = await neFetchProfile(s.cookie);
        if (p) { s.profile = p; uid = p.uid; saveSessionsFile(); }
      }
      if (!uid) return jsonReply(res, 401, { ok: false, error: "未能获取网易云账号 UID，请重新扫码登录" });
      const r = await neRequest("https://music.163.com/api/user/playlist", s.cookie, { uid, limit: 50, offset: 0 });
      const list = (r.data?.playlist || []).map(pl => ({
        id: String(pl.id),
        name: pl.name,
        count: pl.trackCount || 0,
        cover: pl.coverImgUrl || "",
      }));
      return jsonReply(res, 200, { ok: true, playlists: list });
    }

    if (urlPath === "/api/music/netease/playlist") {
      const id = query.get("id") || "";
      const s = musicSessions.netease;
      let r = await neRequest("https://music.163.com/api/v6/playlist/detail", s?.cookie || "os=pc", { id, n: 200, s: 8 });
      if (!r.data?.playlist?.tracks?.length) {
        r = await neRequest(`https://music.163.com/api/playlist/detail?id=${encodeURIComponent(id)}`, s?.cookie || "os=pc");
      }
      const rawTracks = r.data?.playlist?.tracks || r.data?.result?.tracks || [];
      const tracks = rawTracks.slice(0, 100).map(t => ({
        id: String(t.id),
        platform: "netease",
        name: t.name,
        artist: (t.ar || t.artists || []).map(a => a.name).join(" / "),
        album: t.al?.name || t.album?.name || "",
        cover: t.al?.picUrl || "",
        duration: Math.round((t.dt || t.duration || 0) / 1000),
      }));
      return jsonReply(res, 200, { ok: true, tracks });
    }

    if (urlPath === "/api/music/netease/search") {
      const q = query.get("q") || "";
      const s = musicSessions.netease;
      const r = await neRequest(`https://music.163.com/api/search/get/web?s=${encodeURIComponent(q)}&type=1&limit=20&offset=0`, s?.cookie || "");
      const tracks = (r.data?.result?.songs || []).map(t => ({
        id: String(t.id),
        platform: "netease",
        name: t.name,
        artist: (t.artists || t.ar || []).map(a => a.name).join(" / "),
        album: t.album?.name || t.al?.name || "",
        cover: t.album?.picUrl || t.album?.artist?.img1v1Url || "",
        duration: Math.round((t.duration || t.dt || 0) / 1000),
      }));
      return jsonReply(res, 200, { ok: true, tracks });
    }

    if (urlPath === "/api/music/netease/url") {
      const id = query.get("id") || "";
      const s = musicSessions.netease;
      const r = await neRequest(`https://music.163.com/api/song/enhance/player/url/v1?ids=${encodeURIComponent("[" + id + "]")}&level=standard&encodeType=mp3`, s?.cookie || "os=pc");
      const item = r.data?.data?.[0];
      let playUrl = item?.url || "";
      if (!playUrl) {
        const outer = await fetch(`https://music.163.com/song/media/outer/url?id=${encodeURIComponent(id)}.mp3`, {
          redirect: "manual",
          headers: { "User-Agent": UA },
        });
        const loc = outer.headers.get("location") || "";
        if (loc && !loc.includes("/404")) playUrl = loc;
      }
      if (!playUrl) return jsonReply(res, 404, { ok: false, error: "该曲目受版权限制或需黑胶会员" });
      return jsonReply(res, 200, { ok: true, url: playUrl, trial: !!item?.freeTrialInfo });
    }

    /* ---------------- 2. QQ 音乐（微信官方扫码 + 个人歌单） ---------------- */
    if (urlPath === "/api/music/qq/qr") {
      const wxPage = await fetch("https://open.weixin.qq.com/connect/qrconnect?appid=wx48db31d50e334801&redirect_uri=https%3A%2F%2Fy.qq.com%2Fportal%2Fwx_redirect.html%3Flogin_type%3D2%26surl%3Dhttps%253A%252F%252Fy.qq.com%252F&response_type=code&scope=snsapi_login&state=STATE", {
        headers: { "User-Agent": UA },
      }).then(r => r.text());
      const uuid = wxPage.match(/\/connect\/qrcode\/([a-zA-Z0-9_-]+)/)?.[1];
      if (!uuid) return jsonReply(res, 500, { ok: false, error: "获取 QQ 音乐微信扫码二维码失败" });
      const qrRes = await fetch(`https://open.weixin.qq.com/connect/qrcode/${uuid}`, { headers: { "User-Agent": UA } });
      const buf = Buffer.from(await qrRes.arrayBuffer());
      const tokenId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      pendingQqQr.set(tokenId, { uuid, createdAt: Date.now() });
      if (pendingQqQr.size > 30) pendingQqQr.delete(pendingQqQr.keys().next().value);
      return jsonReply(res, 200, {
        ok: true,
        tokenId,
        qrDataUrl: "data:image/jpeg;base64," + buf.toString("base64"),
      });
    }

    if (urlPath === "/api/music/qq/qr-check") {
      const tokenId = query.get("tokenId") || "";
      const st = pendingQqQr.get(tokenId);
      if (!st) return jsonReply(res, 404, { ok: false, error: "二维码会话已过期" });

      let txt = "";
      try {
        const r = await fetch(`https://lp.open.weixin.qq.com/connect/l/qrconnect?uuid=${encodeURIComponent(st.uuid)}&_=${Date.now()}`, {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(2600),
        });
        txt = await r.text();
      } catch (e) {
        return jsonReply(res, 200, { ok: true, code: 408, message: "等待微信扫码…" });
      }

      const errCode = Number(txt.match(/wx_errcode\s*=\s*(\d+)/)?.[1] || 408);
      const wxCode = txt.match(/wx_code\s*=\s*'([^']*)'/)?.[1] || "";

      if (errCode === 405 && wxCode) {
        const loginRes = await qqMusicu({
          comm: { tmeAppID: "qqmusic", tmeLoginType: "1" },
          req: {
            module: "music.login.LoginServer",
            method: "Login",
            param: { strAppid: "wx48db31d50e334801", code: wxCode },
          },
        });
        const cookie = mergeCookieString("", loginRes.cookies);
        const loginData = loginRes.data?.req?.data || {};
        const uin = String(loginData.musicid || getCookieVal(cookie, "wxuin") || getCookieVal(cookie, "uin") || "");
        const fullCookie = cookie + (uin && !getCookieVal(cookie, "uin") ? `; uin=${uin}` : "");
        const profile = (await qqFetchProfile(fullCookie)) || {
          uid: uin,
          nickname: loginData.str_nick || "QQ音乐用户",
          avatar: loginData.str_head || "",
        };
        if (loginData.str_nick) profile.nickname = loginData.str_nick;
        musicSessions.qq = { cookie: fullCookie, profile, updatedAt: Date.now() };
        saveSessionsFile();
        pendingQqQr.delete(tokenId);
        return jsonReply(res, 200, { ok: true, code: 0, message: "登录成功", profile });
      }

      return jsonReply(res, 200, { ok: true, code: errCode, message: errCode === 404 ? "已扫码，请在微信点击确认登录…" : "等待微信扫码" });
    }

    if (urlPath === "/api/music/qq/playlists") {
      const s = musicSessions.qq;
      if (!s?.cookie) return jsonReply(res, 401, { ok: false, error: "请先扫码登录 QQ 音乐" });
      const uin = s.profile?.uid || getCookieVal(s.cookie, "uin").replace(/^o0*/i, "") || getCookieVal(s.cookie, "wxuin");
      if (!uin) return jsonReply(res, 401, { ok: false, error: "未能读取 QQ 账号 ID，请重新登录" });
      const g_tk = calcQQGtk(s.cookie);
      const r = await fetch(`https://c.y.qq.com/rsc/fcgi-bin/fcg_get_user_created_diss.fcg?hostuin=${encodeURIComponent(uin)}&sin=0&size=40&format=json&g_tk=${g_tk}&loginUin=${encodeURIComponent(uin)}`, {
        headers: { "User-Agent": UA, "Referer": "https://y.qq.com/", Cookie: s.cookie },
      });
      const d = await r.json();
      const playlists = (d?.data?.disslist || [])
        .filter(p => p.tid && String(p.tid) !== "0")
        .map(p => ({
          id: String(p.tid),
          name: p.diss_name || (p.dirid === 201 ? "我喜欢" : "歌单"),
          count: p.song_cnt || 0,
          cover: p.diss_cover || "",
        }));
      return jsonReply(res, 200, { ok: true, playlists });
    }

    if (urlPath === "/api/music/qq/playlist") {
      const id = query.get("id") || "";
      const s = musicSessions.qq;
      const r = await fetch(`https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&new_format=1&disstid=${encodeURIComponent(id)}&format=json`, {
        headers: { "User-Agent": UA, "Referer": "https://y.qq.com/", ...(s?.cookie ? { Cookie: s.cookie } : {}) },
      });
      const d = await r.json();
      const songs = (d?.cdlist?.[0]?.songlist || []).slice(0, 80).map(t => ({
        id: String(t.mid || t.songmid),
        platform: "qq",
        name: t.name || t.songname || "",
        artist: (t.singer || []).map(a => a.name).join(" / "),
        album: t.album?.name || t.albumname || "",
        cover: t.album?.mid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${t.album.mid}.jpg` : "",
        duration: Number(t.interval || 0),
      }));
      return jsonReply(res, 200, { ok: true, tracks: songs });
    }

    if (urlPath === "/api/music/qq/search") {
      const q = query.get("q") || "";
      const s = musicSessions.qq;
      let tracks = [];
      // 优先使用 QQ 音乐网页端稳定搜索接口（支持中文及英文关键词）
      try {
        const sr = await fetch(`https://c.y.qq.com/soso/fcgi-bin/client_search_cp?w=${encodeURIComponent(q)}&n=20&format=json&p=1&ct=24&qqmusic_ver=1298`, {
          headers: { "User-Agent": UA, Referer: "https://y.qq.com/", ...(s?.cookie ? { Cookie: s.cookie } : {}) },
        }).then(x => x.json());
        const slist = sr?.data?.song?.list || [];
        tracks = slist.map(t => ({
          id: String(t.songmid || t.songid),
          platform: "qq",
          name: t.songname || "",
          artist: (t.singer || []).map(a => a.name).join(" / "),
          album: t.albumname || "",
          cover: t.albummid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${t.albummid}.jpg` : "",
          duration: Number(t.interval || 0),
        }));
      } catch {}
      if (!tracks.length) {
        const { data: d } = await qqMusicu({
          comm: { ct: "19", cv: "1859", uin: s?.profile?.uid || "0" },
          req: {
            module: "music.search.SearchCgiService",
            method: "DoSearchForQQMusicDesktop",
            param: { query: q, num_per_page: 20, page_num: 1, search_type: 0 },
          },
        }, s?.cookie || "");
        const list = d?.req?.data?.body?.song?.list || [];
        tracks = list.map(t => ({
          id: String(t.mid || t.id),
          platform: "qq",
          name: t.name || t.title || "",
          artist: (t.singer || []).map(a => a.name).join(" / "),
          album: t.album?.name || "",
          cover: t.album?.mid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${t.album.mid}.jpg` : "",
          duration: Number(t.interval || 0),
        }));
      }
      return jsonReply(res, 200, { ok: true, tracks });
    }

    if (urlPath === "/api/music/qq/url") {
      const mid = query.get("mid") || "";
      const s = musicSessions.qq;
      const uin = s?.profile?.uid || "0";
      const { data: d } = await qqMusicu({
        req_0: {
          module: "vkey.GetVkeyServer",
          method: "CgiGetVkey",
          param: {
            guid: "8349123456",
            songmid: [mid],
            songtype: [0],
            uin: String(uin),
            loginflag: 1,
            platform: "20",
          },
        },
      }, s?.cookie || "");
      const info = d?.req_0?.data?.midurlinfo?.[0];
      const sip = d?.req_0?.data?.sip?.[0] || "https://ws.stream.qqmusic.qq.com/";
      const purl = info?.purl || "";
      if (!purl) return jsonReply(res, 404, { ok: false, error: "该曲目需绿钻会员或暂无试听链接" });
      return jsonReply(res, 200, { ok: true, url: sip + purl });
    }

    /* ---------------- 3. 酷狗音乐（官方扫码 + 个人歌单 + 播放） ---------------- */
    if (urlPath === "/api/music/kugou/qr") {
      const mid = crypto.createHash("md5").update(String(Date.now()) + Math.random()).digest("hex");
      const dfid = await kgRegisterDfid(mid);
      const p = {
        appid: 1014,
        srcappid: 2919,
        clientver: 1000,
        clienttime: Date.now(),
        mid,
        uuid: mid,
        dfid,
        plat: 4,
        type: 1,
        qrcode_txt: "https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=1014&",
      };
      p.signature = kgSign(p);
      const qs = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();
      const r = await fetch("https://login-user.kugou.com/v2/qrcode?" + qs, {
        headers: { "User-Agent": UA, Referer: "https://www.kugou.com/" },
      }).then(x => x.json());
      if (r.status !== 1 || !r.data?.qrcode) {
        return jsonReply(res, 500, { ok: false, error: "获取酷狗二维码失败" });
      }
      const tokenId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      pendingKgQr.set(tokenId, { qrcode: r.data.qrcode, mid, dfid, createdAt: Date.now() });
      if (pendingKgQr.size > 30) pendingKgQr.delete(pendingKgQr.keys().next().value);
      return jsonReply(res, 200, {
        ok: true,
        tokenId,
        qrDataUrl: r.data.qrcode_img || "",
        qrUrl: `https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=1014&qrcode=${encodeURIComponent(r.data.qrcode)}`,
      });
    }

    if (urlPath === "/api/music/kugou/qr-check") {
      const tokenId = query.get("tokenId") || "";
      const st = pendingKgQr.get(tokenId);
      if (!st) return jsonReply(res, 404, { ok: false, error: "二维码会话已过期" });
      const p = {
        appid: 1014,
        srcappid: 2919,
        clientver: 1000,
        clienttime: Date.now(),
        mid: st.mid,
        uuid: st.mid,
        dfid: st.dfid,
        plat: 4,
        qrcode: st.qrcode,
      };
      p.signature = kgSign(p);
      const qs = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();
      const r = await fetch("https://login-user.kugou.com/v2/get_userinfo_qrcode?" + qs, {
        headers: { "User-Agent": UA, Referer: "https://www.kugou.com/" },
      }).then(x => x.json());

      const status = Number(r?.data?.status ?? 1);
      if (status === 4 && r.data?.userid && r.data?.token) {
        const userid = String(r.data.userid);
        const token = String(r.data.token);
        const nickname = r.data.nickname || `酷狗用户 ${userid}`;
        const avatar = r.data.pic || "";
        const cookie = `kg_mid=${st.mid}; kg_dfid=${st.dfid}; KugooID=${userid}; t=${token}`;
        const profile = { uid: userid, nickname, avatar };
        musicSessions.kugou = { cookie, userid, token, mid: st.mid, dfid: st.dfid, profile, updatedAt: Date.now() };
        saveSessionsFile();
        pendingKgQr.delete(tokenId);
        return jsonReply(res, 200, { ok: true, status: 4, message: "登录成功", profile });
      }
      return jsonReply(res, 200, {
        ok: true,
        status,
        message: status === 2 ? "已扫码，请在酷狗 App 上点击确认登录…" : status === 0 ? "二维码已过期" : "等待酷狗 App 扫码",
      });
    }

    if (urlPath === "/api/music/kugou/playlists") {
      const s = musicSessions.kugou;
      if (!s?.userid || !s?.token) return jsonReply(res, 401, { ok: false, error: "请先扫码登录酷狗音乐" });
      const body = JSON.stringify({ userid: Number(s.userid), token: s.token, total_ver: 0, type: 1 });
      const p = {
        appid: 1014,
        srcappid: 2919,
        clientver: 20000,
        clienttime: Date.now(),
        mid: s.mid,
        uuid: s.mid,
        dfid: s.dfid || "-",
        userid: s.userid,
        token: s.token,
      };
      p.signature = kgSign(p, body);
      const qs = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();
      const r = await fetch("https://gateway.kugou.com/v7/get_all_list?" + qs, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-router": "cloudlist.service.kugou.com", "User-Agent": UA },
        body,
      }).then(x => x.json());
      const info = r?.data?.info || [];
      const playlists = info.map(pl => ({
        id: String(pl.listid || pl.global_collection_id || ""),
        globalId: String(pl.global_collection_id || ""),
        name: pl.name || "酷狗歌单",
        count: pl.count || 0,
        cover: pl.pic ? String(pl.pic).replace("{size}", "240") : "",
      })).filter(pl => pl.id);
      return jsonReply(res, 200, { ok: true, playlists });
    }

    if (urlPath === "/api/music/kugou/playlist") {
      const id = query.get("id") || "";
      const s = musicSessions.kugou;
      if (!s?.userid || !s?.token) return jsonReply(res, 401, { ok: false, error: "请先扫码登录酷狗音乐" });
      const body = JSON.stringify({ listid: Number(id) || id, page: 1, pagesize: 80, userid: Number(s.userid), token: s.token });
      const p = {
        appid: 1014,
        srcappid: 2919,
        clientver: 20000,
        clienttime: Date.now(),
        mid: s.mid,
        uuid: s.mid,
        dfid: s.dfid || "-",
        userid: s.userid,
        token: s.token,
      };
      p.signature = kgSign(p, body);
      const qs = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();
      const r = await fetch("https://gateway.kugou.com/v4/get_songs?" + qs, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-router": "cloudlist.service.kugou.com", "User-Agent": UA },
        body,
      }).then(x => x.json());
      const list = r?.data?.info || r?.data?.songs || [];
      const tracks = list.map(t => {
        const rawName = String(t.name || t.filename || "");
        const parts = rawName.split(" - ");
        return {
          id: String(t.hash || t.FileHash || ""),
          albumId: String(t.album_id || ""),
          platform: "kugou",
          name: parts.length > 1 ? parts.slice(1).join(" - ") : rawName,
          artist: parts.length > 1 ? parts[0] : (t.singername || ""),
          album: t.album_name || "",
          cover: "",
          duration: Math.round((t.timelen || t.duration || 0) / (t.timelen > 1000 ? 1000 : 1)),
        };
      }).filter(t => t.id);
      return jsonReply(res, 200, { ok: true, tracks });
    }

    if (urlPath === "/api/music/kugou/search") {
      const q = query.get("q") || "";
      const r = await fetch(`https://songsearch.kugou.com/song_search_v2?keyword=${encodeURIComponent(q)}&page=1&pagesize=20`, {
        headers: { "User-Agent": UA, "Referer": "https://www.kugou.com/" },
      });
      const d = await r.json();
      const tracks = (d?.data?.lists || []).map(t => ({
        id: String(t.FileHash || ""),
        albumId: String(t.AlbumID || ""),
        platform: "kugou",
        name: String(t.SongName || "").replace(/<\/?em>/g, ""),
        artist: String(t.SingerName || "").replace(/<\/?em>/g, ""),
        album: String(t.AlbumName || "").replace(/<\/?em>/g, ""),
        cover: "",
        duration: Number(t.Duration || 0),
      }));
      return jsonReply(res, 200, { ok: true, tracks });
    }

    if (urlPath === "/api/music/kugou/url") {
      const hash = query.get("hash") || "";
      const s = musicSessions.kugou;
      // 优先使用酷狗移动端播放接口（可直接返回高质量 mp3 直链）
      const mRes = await fetch(`https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=${encodeURIComponent(hash)}`, {
        headers: { "User-Agent": UA, ...(s?.cookie ? { Cookie: s.cookie } : {}) },
      }).then(x => x.json()).catch(() => null);
      let playUrl = mRes?.url || mRes?.backup_url?.[0] || "";
      if (!playUrl && s?.userid && s?.token) {
        const albumId = query.get("albumId") || "";
        const gRes = await fetch(`https://wwwapi.kugou.com/yy/index.php?r=play/getdata&hash=${encodeURIComponent(hash)}&album_id=${encodeURIComponent(albumId)}&dfid=${encodeURIComponent(s.dfid || "-")}&mid=${encodeURIComponent(s.mid || "")}&platid=4`, {
          headers: { "User-Agent": UA, Referer: "https://www.kugou.com/", Cookie: s.cookie },
        }).then(x => x.json()).catch(() => null);
        playUrl = gRes?.data?.play_url || gRes?.data?.play_backup_url || "";
      }
      if (!playUrl) return jsonReply(res, 404, { ok: false, error: mRes?.error || "该酷狗歌曲暂未提供网页试听流（VIP/付费曲目）" });
      return jsonReply(res, 200, { ok: true, url: playUrl });
    }

    /* ---------------- 4. 汽水音乐分享单曲/歌单解析 ---------------- */
    if (urlPath === "/api/music/qishui/resolve") {
      const rawInput = query.get("url") || "";
      const urlMatch = rawInput.match(/https?:\/\/[^\s"'<>]+/i);
      const targetUrl = urlMatch ? urlMatch[0] : rawInput;
      if (!/^https?:\/\//i.test(targetUrl)) return jsonReply(res, 400, { ok: false, error: "请粘贴有效的汽水音乐分享链接" });
      const s = musicSessions.qishui;
      const r = await fetch(targetUrl, {
        headers: { "User-Agent": UA, ...(s?.cookie ? { Cookie: s.cookie } : {}) },
      });
      const html = await r.text();
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      const audioMatches = [...html.matchAll(/https?:\/\/[^"'\\\s]+\.(?:mp3|m4a|aac|mp4)[^"'\\\s]*/gi)];
      const cleanAudio = audioMatches.map(m => m[0].replace(/\\u002F/g, "/")).find(u => !u.includes(".js"));
      return jsonReply(res, 200, {
        ok: true,
        title: titleMatch ? titleMatch[1].replace(/\s*-\s*汽水音乐.*$/, "") : "汽水音乐分享曲目",
        url: cleanAudio || "",
        pageUrl: r.url || targetUrl,
      });
    }

    /* ---------------- 5. 安全音频流代理 ---------------- */
    if (urlPath === "/api/music/proxy-audio") {
      const targetUrl = query.get("url") || "";
      let parsed;
      try { parsed = new URL(targetUrl); } catch (e) { return jsonReply(res, 400, { ok: false, error: "无效音频地址" }); }
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return jsonReply(res, 403, { ok: false, error: "不支持的协议" });
      }
      const allowedHosts = /(126\.net|163\.com|qq\.com|gtimg\.cn|kugou\.com|douyin\.com|douyinvod\.com|byteimg\.com|snssdk\.com|ibytedtos\.com|qishui)/i;
      if (!allowedHosts.test(parsed.hostname)) {
        return jsonReply(res, 403, { ok: false, error: "域名不在受信任音频源列表内" });
      }
      const headers = { "User-Agent": UA };
      if (parsed.hostname.includes("163") || parsed.hostname.includes("126")) headers.Referer = "https://music.163.com/";
      else if (parsed.hostname.includes("qq")) headers.Referer = "https://y.qq.com/";
      else if (parsed.hostname.includes("kugou")) headers.Referer = "https://www.kugou.com/";
      if (req.headers.range) headers.Range = req.headers.range;

      const upstream = await fetch(targetUrl, { headers });
      const respHeaders = {
        "Content-Type": upstream.headers.get("content-type") || "audio/mpeg",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Private-Network": "true",
        "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
        "Cache-Control": "no-store",
      };
      const cl = upstream.headers.get("content-length");
      const cr = upstream.headers.get("content-range");
      if (cl) respHeaders["Content-Length"] = cl;
      if (cr) respHeaders["Content-Range"] = cr;

      res.writeHead(upstream.status, respHeaders);
      if (upstream.body) {
        Readable.fromWeb(upstream.body).pipe(res);
      } else {
        res.end();
      }
      return;
    }

    return jsonReply(res, 404, { ok: false, error: "未知音乐接口" });
  } catch (err) {
    console.error("[music-api]", urlPath, err);
    return jsonReply(res, 500, { ok: false, error: err?.message || "音乐服务请求失败" });
  }
}

function scanRootPhotos() {
  const out = [];
  let names = [];
  try { names = fs.readdirSync(ROOT); } catch (e) { console.error("扫描目录失败", e); return out; }
  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!IMAGE_EXT.has(ext)) continue;
    const abs = path.join(ROOT, name);
    try {
      const st = fs.statSync(abs);
      if (!st.isFile()) continue;
      const base = name.replace(/\.[^.]+$/, "");
      const title = /^[0-9a-f]{16,}$/i.test(base) ? "" : base;
      out.push({ name: title, url: "/" + encodeURIComponent(name), mtime: st.mtimeMs });
    } catch (e) {}
  }
  out.sort((a, b) => a.mtime - b.mtime);
  return out;
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Private-Network": "true",
    });
    res.end();
    return;
  }
  const rawUrl = req.url || "/";
  const qIdx = rawUrl.indexOf("?");
  const rawPath = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
  const query = new URLSearchParams(qIdx >= 0 ? rawUrl.slice(qIdx + 1) : "");

  let urlPath;
  try { urlPath = decodeURIComponent(rawPath); }
  catch (e) { urlPath = rawPath; }
  if (urlPath === "/") urlPath = "/index.html";

  if (urlPath.startsWith("/api/music/")) {
    handleMusicApi(req, res, urlPath, query);
    return;
  }

  if (urlPath === "/api/photos") {
    const body = JSON.stringify({ photos: scanRootPhotos() });
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(body);
    return;
  }

  const fp = path.resolve(ROOT, "." + urlPath);
  if ((fp !== ROOT && !fp.startsWith(ROOT + path.sep)) || path.basename(fp).startsWith(".music-")) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("403 Forbidden");
    return;
  }
  const ext = path.extname(fp).toLowerCase();
  const ctype = MIME[ext] || "application/octet-stream";
  fs.readFile(fp, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 Not Found");
      return;
    }
    res.writeHead(200, { "Content-Type": ctype });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`✅ Server running at http://127.0.0.1:${PORT}`);
  const n = scanRootPhotos().length;
  console.log(`🖼️  根目录检测到 ${n} 张图片，将自动挂到树上`);
});
