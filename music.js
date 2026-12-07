// ============================================================
// music.js — 多平台音乐账号登录（网易云/QQ/酷狗/汽水）+ 自定义 BGM 播放 + 圣诞八音盒 + 频谱联动
// ============================================================
import { audioState, bus } from "./store.js";
import { generateQrSvg } from "./qr.js";

const PLATFORM_META = {
  netease: { name: "网易云音乐", badge: "网易云", loginUrl: "https://music.163.com/", supportsQr: true, supportsSearch: true, supportsPlaylist: true, qrLabel: "📱 网易云扫码登录" },
  qq:      { name: "QQ 音乐",    badge: "QQ音乐", loginUrl: "https://y.qq.com/",       supportsQr: true, supportsSearch: true, supportsPlaylist: true, qrLabel: "📱 微信扫码登录" },
  kugou:   { name: "酷狗音乐",   badge: "酷狗",   loginUrl: "https://www.kugou.com/",  supportsQr: true, supportsSearch: true, supportsPlaylist: true, qrLabel: "📱 酷狗扫码登录" },
  qishui:  { name: "汽水音乐",   badge: "汽水",   loginUrl: "https://www.douyin.com/qishui/", supportsQr: false, supportsSearch: false, supportsPlaylist: false, qrLabel: "" },
};

let serverAvailable = false;
let apiBase = "";
const apiUrl = (path) => `${apiBase}${path}`;
let currentPlatform = "netease";
let sessions = {
  netease: { loggedIn: false, profile: null },
  qq:      { loggedIn: false, profile: null },
  kugou:   { loggedIn: false, profile: null },
  qishui:  { loggedIn: false, profile: null },
};

let playlistTracks = []; // 当前展示的歌单/搜索/本地队列
let currentTrackIndex = -1;
let qrPollTimer = null;

// HTML5 Audio + Web Audio Analyser
const audioEl = new Audio();
audioEl.crossOrigin = "anonymous";
audioEl.preload = "auto";
audioEl.volume = 0.72;

let audioCtx = null;
let analyser = null;
let mediaSource = null;
let freqData = null;

// 内置圣诞八音盒合成器
let synthPlaying = false;
let synthTimer = null;
let synthStep = 0;
let synthSongIdx = 0;
let synthElapsedSec = 0;
let isSeekingMusic = false;

const SYNTH_SONGS = [
  {
    name: "Jingle Bells · 八音盒",
    bpm: 132,
    notes: [
      [659.25,1],[659.25,1],[659.25,2],[659.25,1],[659.25,1],[659.25,2],
      [659.25,1],[783.99,1],[523.25,1.5],[587.33,0.5],[659.25,4],
      [698.46,1],[698.46,1],[698.46,1.5],[698.46,0.5],[698.46,1],[659.25,1],[659.25,1],[659.25,0.5],[659.25,0.5],
      [659.25,1],[587.33,1],[587.33,1],[659.25,1],[587.33,2],[783.99,2],
    ],
  },
  {
    name: "We Wish You a Merry Christmas · 八音盒",
    bpm: 126,
    notes: [
      [523.25,1],[698.46,1],[698.46,0.5],[783.99,0.5],[698.46,0.5],[659.25,0.5],[587.33,1],[587.33,1],
      [587.33,1],[783.99,1],[783.99,0.5],[880,0.5],[783.99,0.5],[698.46,0.5],[659.25,1],[523.25,1],
      [523.25,1],[880,1],[880,0.5],[987.77,0.5],[880,0.5],[783.99,0.5],[698.46,1],[587.33,1],
      [523.25,0.5],[523.25,0.5],[587.33,1],[783.99,1],[659.25,1],[698.46,2],
    ],
  },
  {
    name: "Silent Night · 平安夜八音盒",
    bpm: 88,
    notes: [
      [392.00,1.5],[440.00,0.5],[392.00,1],[329.63,3],
      [392.00,1.5],[440.00,0.5],[392.00,1],[329.63,3],
      [587.33,2],[587.33,1],[493.88,3],
      [523.25,2],[523.25,1],[392.00,3],
    ],
  },
];

function ensureAudioContext() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    analyser.connect(audioCtx.destination);
    try {
      mediaSource = audioCtx.createMediaElementSource(audioEl);
      mediaSource.connect(analyser);
    } catch (e) {}
  }
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playBellNote(freq, durSec) {
  const ctx = ensureAudioContext();
  if (!ctx || !analyser) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);
  osc2.type = "triangle";
  osc2.frequency.setValueAtTime(freq * 2, now);

  const vol = audioEl.volume * 0.16;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.005, vol), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(0.25, durSec * 1.15));

  const g2 = ctx.createGain();
  g2.gain.value = 0.22;
  osc.connect(gain);
  osc2.connect(g2);
  g2.connect(gain);
  gain.connect(analyser);

  osc.start(now);
  osc2.start(now);
  osc.stop(now + durSec * 1.25);
  osc2.stop(now + durSec * 1.25);
  audioState.beat = Math.min(1, audioState.beat + 0.55);
}

function stopSynth() {
  synthPlaying = false;
  clearTimeout(synthTimer);
  synthTimer = null;
}

function getSynthMetrics(song = SYNTH_SONGS[synthSongIdx]) {
  const beatSec = 60 / (song?.bpm || 120);
  let total = 0;
  const starts = [];
  for (const [, beats] of (song?.notes || [])) {
    starts.push(total);
    total += beats * beatSec;
  }
  return { beatSec, total: Math.max(1, total), starts };
}

function scheduleSynthStep() {
  const song = SYNTH_SONGS[synthSongIdx];
  const tick = () => {
    if (!synthPlaying) return;
    const { beatSec, starts } = getSynthMetrics(song);
    const stepIdx = synthStep % song.notes.length;
    synthElapsedSec = starts[stepIdx] || 0;
    const [freq, beats] = song.notes[stepIdx];
    const durMs = beats * beatSec * 1000;
    playBellNote(freq, durMs / 1000);
    synthStep++;
    updateProgressUI();
    synthTimer = setTimeout(tick, durMs);
  };
  tick();
}

function startSynth(idx = synthSongIdx, startAtStep = 0) {
  stopExternalAudio();
  stopSynth();
  synthSongIdx = ((idx % SYNTH_SONGS.length) + SYNTH_SONGS.length) % SYNTH_SONGS.length;
  const song = SYNTH_SONGS[synthSongIdx];
  const { starts } = getSynthMetrics(song);
  synthStep = Math.max(0, startAtStep % song.notes.length);
  synthElapsedSec = starts[synthStep] || 0;
  synthPlaying = true;
  audioState.playing = true;
  audioState.title = song.name;
  audioState.artist = "内置圣诞八音盒";
  audioState.platform = "synth";
  syncPlayerUI();
  updateProgressUI();
  scheduleSynthStep();
}

function stopExternalAudio() {
  audioEl.pause();
}

/* --------------------- 音频频谱采样循环 --------------------- */
function tickAudioBeat() {
  requestAnimationFrame(tickAudioBeat);
  if (audioState.playing && analyser && freqData && !audioEl.paused) {
    analyser.getByteFrequencyData(freqData);
    let bass = 0, mid = 0;
    for (let i = 0; i < 8; i++) bass += freqData[i];
    for (let i = 8; i < 28; i++) mid += freqData[i];
    const bNorm = bass / (8 * 255);
    const mNorm = mid / (20 * 255);
    audioState.bass = bNorm;
    audioState.beat = Math.min(1, bNorm * 0.75 + mNorm * 0.45);
  } else if (synthPlaying) {
    audioState.beat *= 0.92;
  } else {
    audioState.beat *= 0.85;
    audioState.bass *= 0.85;
  }
}
requestAnimationFrame(tickAudioBeat);

/* --------------------- DOM 绑定与初始化 --------------------- */
const $ = (id) => document.getElementById(id);
let ui = {};

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function getCurrentAudioProgress() {
  if (audioState.platform === "synth" || synthPlaying) {
    const { total } = getSynthMetrics(SYNTH_SONGS[synthSongIdx]);
    return { cur: Math.min(synthElapsedSec, total), dur: total };
  }
  const dur = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : 0;
  const cur = Number.isFinite(audioEl.currentTime) ? audioEl.currentTime : 0;
  return { cur: Math.min(cur, dur || cur), dur };
}

function setSeekSliderVisual(el, ratio) {
  if (!el) return;
  const pct = Math.max(0, Math.min(100, ratio * 100));
  el.value = String(Math.round(pct * 10));
  el.style.setProperty("--seek-pct", `${pct.toFixed(1)}%`);
}

function updateProgressUI(overrideRatio = null) {
  const { cur, dur } = getCurrentAudioProgress();
  const ratio = overrideRatio !== null ? Math.max(0, Math.min(1, overrideRatio)) : (dur > 0 ? cur / dur : 0);
  const shownCur = overrideRatio !== null ? ratio * dur : cur;
  const curStr = fmtTime(shownCur);
  const durStr = fmtTime(dur);
  if (ui.miniTime) ui.miniTime.textContent = `${curStr} / ${durStr}`;
  if (ui.timeCur) ui.timeCur.textContent = curStr;
  if (ui.timeDur) ui.timeDur.textContent = durStr;
  if (!isSeekingMusic || overrideRatio !== null) {
    setSeekSliderVisual(ui.miniSeek, ratio);
    setSeekSliderVisual(ui.modalSeek, ratio);
  }
}

function seekToRatio(ratio) {
  const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
  if (audioState.platform === "synth" || synthPlaying) {
    const song = SYNTH_SONGS[synthSongIdx];
    const { total, starts } = getSynthMetrics(song);
    const targetSec = clamped * total;
    let bestStep = 0;
    for (let i = 0; i < starts.length; i++) {
      if (starts[i] <= targetSec) bestStep = i;
    }
    synthElapsedSec = targetSec;
    synthStep = bestStep;
    if (synthPlaying) {
      clearTimeout(synthTimer);
      scheduleSynthStep();
    } else {
      updateProgressUI(clamped);
    }
    return;
  }
  const dur = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : 0;
  if (dur > 0) {
    audioEl.currentTime = clamped * dur;
    updateProgressUI(clamped);
  }
}

function syncPlayerUI() {
  if (!ui.miniTitle) return;
  ui.miniTitle.textContent = audioState.playing
    ? `${audioState.title}${audioState.artist ? " · " + audioState.artist : ""}`
    : (audioState.title || "未播放背景音乐");
  ui.miniPlayBtn.textContent = audioState.playing ? "⏸" : "▶";
  ui.miniPlayBtn.setAttribute("aria-label", audioState.playing ? "暂停音乐" : "播放音乐");
  ui.miniBar?.classList.toggle("is-playing", !!audioState.playing);
  updateProgressUI();
}

function renderTrackList() {
  if (!ui.trackList) return;
  ui.trackList.innerHTML = "";
  if (!playlistTracks.length) {
    ui.trackList.innerHTML = `<div class="music-empty">暂无曲目：你可以扫码/绑定账号后加载歌单、搜索歌曲，或直接播放内置圣诞八音盒 / 上传本地音频。</div>`;
    return;
  }
  playlistTracks.forEach((tr, idx) => {
    const row = document.createElement("div");
    row.className = "music-track" + (idx === currentTrackIndex ? " is-active" : "");
    row.innerHTML = `
      <div class="music-track__meta">
        <b>${escapeHtml(tr.name || "未知曲目")}</b>
        <small>${escapeHtml(tr.artist || PLATFORM_META[tr.platform]?.badge || "本地")}${tr.duration ? " · " + fmtTime(tr.duration) : ""}</small>
      </div>
      <button class="diy-btn diy-btn--primary music-track__play" type="button">${idx === currentTrackIndex && audioState.playing ? "播放中" : "播放"}</button>
    `;
    row.querySelector("button").addEventListener("click", () => playTrackAt(idx));
    row.addEventListener("dblclick", () => playTrackAt(idx));
    ui.trackList.appendChild(row);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

async function playTrackAt(idx) {
  const tr = playlistTracks[idx];
  if (!tr) return;
  currentTrackIndex = idx;
  renderTrackList();

  if (tr.platform === "synth") {
    startSynth(tr.synthIdx || 0);
    return;
  }

  let playUrl = tr.url || "";
  if (!playUrl && serverAvailable) {
    try {
      ui.statusText.textContent = `正在获取「${tr.name}」播放地址…`;
      if (tr.platform === "netease") {
        const d = await fetch(apiUrl(`/api/music/netease/url?id=${encodeURIComponent(tr.id)}`)).then(r => r.json());
        if (!d.ok) throw new Error(d.error || "无法获取播放链接");
        playUrl = d.url;
      } else if (tr.platform === "qq") {
        const d = await fetch(apiUrl(`/api/music/qq/url?mid=${encodeURIComponent(tr.id)}`)).then(r => r.json());
        if (!d.ok) throw new Error(d.error || "无法获取播放链接");
        playUrl = d.url;
      } else if (tr.platform === "kugou") {
        const d = await fetch(apiUrl(`/api/music/kugou/url?hash=${encodeURIComponent(tr.id)}&albumId=${encodeURIComponent(tr.albumId || "")}`)).then(r => r.json());
        if (!d.ok) throw new Error(d.error || "无法获取播放链接");
        playUrl = d.url;
      }
    } catch (e) {
      bus.emit("ui:toast", { msg: e.message || "该歌曲需登录会员账号或暂无播放源" });
      ui.statusText.textContent = e.message || "获取播放链接失败";
      return;
    }
  }

  if (!playUrl) {
    bus.emit("ui:toast", { msg: "未获取到音频流，请先绑定账号或改用本地音频" });
    return;
  }

  stopSynth();
  ensureAudioContext();

  // 对远程音乐链接走本地代理（解决 CORS 与 Referer 限制，且启用 Web Audio 频谱）
  const isRemote = /^https?:\/\//i.test(playUrl);
  const srcUrl = (isRemote && serverAvailable && !playUrl.startsWith(location.origin))
    ? apiUrl(`/api/music/proxy-audio?url=${encodeURIComponent(playUrl)}`)
    : playUrl;

  audioEl.src = srcUrl;
  try {
    await audioEl.play();
    audioState.playing = true;
    audioState.title = tr.name;
    audioState.artist = tr.artist || "";
    audioState.platform = tr.platform;
    ui.statusText.textContent = `正在播放：${tr.name}`;
    syncPlayerUI();
    renderTrackList();
  } catch (e) {
    bus.emit("ui:toast", { msg: "音频播放被浏览器拦截或链接失效，请重试" });
  }
}

audioEl.addEventListener("timeupdate", () => updateProgressUI());
audioEl.addEventListener("loadedmetadata", () => updateProgressUI());
audioEl.addEventListener("durationchange", () => updateProgressUI());
audioEl.addEventListener("ended", () => {
  if (playlistTracks.length > 0 && currentTrackIndex >= 0) {
    playTrackAt((currentTrackIndex + 1) % playlistTracks.length);
  } else {
    audioState.playing = false;
    syncPlayerUI();
  }
});

function togglePlayPause() {
  if (synthPlaying) {
    stopSynth();
    audioState.playing = false;
    syncPlayerUI();
    return;
  }
  if (audioEl.src) {
    if (audioEl.paused) {
      ensureAudioContext();
      audioEl.play().then(() => { audioState.playing = true; syncPlayerUI(); }).catch(() => {});
    } else {
      audioEl.pause();
      audioState.playing = false;
      syncPlayerUI();
    }
    return;
  }
  // 还没有任何音频源时，自动开启内置圣诞八音盒！
  startSynth(0);
}

function playNextTrack() {
  if (synthPlaying) {
    startSynth(synthSongIdx + 1);
    return;
  }
  if (playlistTracks.length > 0) {
    playTrackAt((currentTrackIndex + 1) % playlistTracks.length);
  } else {
    startSynth(0);
  }
}

/* --------------------- 平台登录 & 歌单加载 --------------------- */
function stopQrPolling() {
  clearInterval(qrPollTimer);
  qrPollTimer = null;
}

async function refreshSessions() {
  if (!serverAvailable) return;
  try {
    const d = await fetch(apiUrl("/api/music/sessions")).then(r => r.json());
    if (d.ok && d.sessions) sessions = d.sessions;
  } catch (e) {}
  renderPlatformPanel();
}

function renderPlatformPanel() {
  if (!ui.platformTabs) return;
  ui.platformTabs.querySelectorAll(".diy-tab").forEach(btn => {
    const p = btn.dataset.platform;
    const logged = sessions[p]?.loggedIn;
    btn.classList.toggle("is-active", p === currentPlatform);
    btn.textContent = `${PLATFORM_META[p].badge}${logged ? " ✓" : ""}`;
  });

  const meta = PLATFORM_META[currentPlatform];
  const st = sessions[currentPlatform];
  ui.accountBadge.textContent = st?.loggedIn
    ? `已登录：${st.profile?.nickname || meta.name}`
    : `未登录 ${meta.name}`;
  ui.logoutBtn.hidden = !st?.loggedIn;
  ui.qrLoginBtn.hidden = !meta.supportsQr;
  if (meta.qrLabel) ui.qrLoginBtn.textContent = meta.qrLabel;
  ui.loadPlaylistsBtn.hidden = !meta.supportsPlaylist || !st?.loggedIn;
  ui.qishuiRow.hidden = currentPlatform !== "qishui";
  ui.searchRow.hidden = currentPlatform === "qishui";
  if (currentPlatform === "qishui" && ui.statusText) {
    ui.statusText.textContent = "汽水音乐官方暂无网页歌单接口，可粘贴汽水分享链接解析，或使用网易云/QQ/酷狗扫码导入歌单";
  }
}

async function startQrLogin() {
  if (!serverAvailable) {
    bus.emit("ui:toast", { msg: "扫码登录需要通过 node server.js 本地启动服务" });
    return;
  }
  stopQrPolling();
  ui.qrBox.hidden = false;
  ui.qrTip.textContent = "正在生成官方登录二维码…";
  ui.qrImgWrap.innerHTML = "";

  if (currentPlatform === "netease") {
    const d = await fetch(apiUrl("/api/music/netease/qr")).then(r => r.json());
    if (!d.ok) { ui.qrTip.textContent = d.error || "二维码生成失败"; return; }
    ui.qrImgWrap.innerHTML = `<div style="padding:10px;background:#fff;border-radius:10px;display:inline-block;">${generateQrSvg(d.url, 188)}</div>`;
    ui.qrTip.textContent = "请打开手机「网易云音乐 App」扫一扫登录";

    qrPollTimer = setInterval(async () => {
      try {
        const res = await fetch(apiUrl(`/api/music/netease/qr-check?key=${encodeURIComponent(d.unikey)}`)).then(r => r.json());
        if (res.code === 800) {
          ui.qrTip.textContent = "二维码已过期，请重新点击扫码";
          stopQrPolling();
        } else if (res.code === 801) {
          ui.qrTip.textContent = "请打开手机「网易云音乐 App」扫一扫登录";
        } else if (res.code === 802) {
          ui.qrTip.textContent = "已扫描！请在手机网易云 App 上点击「确认登录」…";
        } else if (res.code === 803) {
          stopQrPolling();
          ui.qrBox.hidden = true;
          bus.emit("ui:toast", { msg: `网易云登录成功：${res.profile?.nickname || ""} ✦` });
          await refreshSessions();
          loadMyPlaylists();
        } else if (res.code !== undefined) {
          ui.qrTip.textContent = `状态码 ${res.code}：${res.message || "请重新生成二维码或改用绑定凭证"}`;
        }
      } catch (e) {
        ui.qrTip.textContent = "检测扫码状态中…";
      }
    }, 1600);
  } else if (currentPlatform === "qq") {
    const d = await fetch(apiUrl("/api/music/qq/qr")).then(r => r.json());
    if (!d.ok) { ui.qrTip.textContent = d.error || "QQ 音乐二维码获取失败"; return; }
    ui.qrImgWrap.innerHTML = `<div style="padding:10px;background:#fff;border-radius:10px;display:inline-block;"><img src="${d.qrDataUrl}" alt="QQ音乐微信扫码登录" width="188" height="188" style="display:block;border-radius:4px;"></div>`;
    ui.qrTip.textContent = "请打开手机「微信」扫一扫登录 QQ 音乐";

    let qqPolling = false;
    qrPollTimer = setInterval(async () => {
      if (qqPolling) return;
      qqPolling = true;
      try {
        const res = await fetch(apiUrl(`/api/music/qq/qr-check?tokenId=${encodeURIComponent(d.tokenId)}`)).then(r => r.json());
        if (res.code === 402 || res.code === 403) {
          ui.qrTip.textContent = "二维码已过期或取消，请重新获取";
          stopQrPolling();
        } else if (res.code === 404) {
          ui.qrTip.textContent = "已扫码！请在手机微信上点击「确认登录」…";
        } else if (res.code === 0) {
          stopQrPolling();
          ui.qrBox.hidden = true;
          bus.emit("ui:toast", { msg: `QQ音乐登录成功：${res.profile?.nickname || ""} ✦` });
          await refreshSessions();
          loadMyPlaylists();
        }
      } catch (e) {}
      finally { qqPolling = false; }
    }, 1200);
  } else if (currentPlatform === "kugou") {
    const d = await fetch(apiUrl("/api/music/kugou/qr")).then(r => r.json());
    if (!d.ok) { ui.qrTip.textContent = d.error || "酷狗二维码获取失败"; return; }
    const imgHtml = d.qrDataUrl
      ? `<img src="${d.qrDataUrl}" alt="酷狗扫码登录" width="188" height="188" style="display:block;border-radius:4px;">`
      : generateQrSvg(d.qrUrl, 188);
    ui.qrImgWrap.innerHTML = `<div style="padding:10px;background:#fff;border-radius:10px;display:inline-block;">${imgHtml}</div>`;
    ui.qrTip.textContent = "请打开手机「酷狗音乐 App」扫一扫登录";

    qrPollTimer = setInterval(async () => {
      try {
        const res = await fetch(apiUrl(`/api/music/kugou/qr-check?tokenId=${encodeURIComponent(d.tokenId)}`)).then(r => r.json());
        if (res.status === 0) {
          ui.qrTip.textContent = "二维码已过期，请重新获取";
          stopQrPolling();
        } else if (res.status === 2) {
          ui.qrTip.textContent = "已扫描！请在手机酷狗 App 上点击确认登录…";
        } else if (res.status === 4) {
          stopQrPolling();
          ui.qrBox.hidden = true;
          bus.emit("ui:toast", { msg: `酷狗登录成功：${res.profile?.nickname || ""} ✦` });
          await refreshSessions();
          loadMyPlaylists();
        }
      } catch (e) {}
    }, 1600);
  }
}

async function loadMyPlaylists() {
  if (!serverAvailable) return;
  if (!["netease", "qq", "kugou"].includes(currentPlatform)) return;
  ui.statusText.textContent = "正在读取账号歌单…";
  try {
    const d = await fetch(apiUrl(`/api/music/${currentPlatform}/playlists`)).then(r => r.json());
    if (!d.ok) throw new Error(d.error || "歌单读取失败");
    ui.playlistsWrap.innerHTML = "";
    ui.playlistsWrap.hidden = false;
    const list = d.playlists || [];
    list.slice(0, 18).forEach(pl => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "diy-seg-btn";
      chip.textContent = `${pl.name} (${pl.count})`;
      chip.addEventListener("click", () => loadPlaylistDetail(pl.id, pl.name));
      ui.playlistsWrap.appendChild(chip);
    });
    ui.statusText.textContent = list.length
      ? `已加载 ${list.length} 个歌单，点击歌单即可点播`
      : "当前账号下暂无歌单，可直接搜歌播放";
  } catch (e) {
    ui.statusText.textContent = e.message;
  }
}

async function loadPlaylistDetail(id, name) {
  ui.statusText.textContent = `正在加载歌单「${name}」…`;
  try {
    const d = await fetch(apiUrl(`/api/music/${currentPlatform}/playlist?id=${encodeURIComponent(id)}`)).then(r => r.json());
    if (!d.ok) throw new Error(d.error || "读取歌单曲目失败");
    playlistTracks = d.tracks || [];
    currentTrackIndex = -1;
    renderTrackList();
    ui.statusText.textContent = `歌单「${name}」共 ${playlistTracks.length} 首`;
  } catch (e) {
    ui.statusText.textContent = e.message;
  }
}

async function searchSongs() {
  const q = ui.searchInput.value.trim();
  if (!q) return;
  if (!serverAvailable) {
    bus.emit("ui:toast", { msg: "在线搜歌需要本地运行 node server.js 服务" });
    return;
  }
  ui.statusText.textContent = `正在 ${PLATFORM_META[currentPlatform].name} 搜索「${q}」…`;
  try {
    const d = await fetch(apiUrl(`/api/music/${currentPlatform}/search?q=${encodeURIComponent(q)}`)).then(r => r.json());
    if (!d.ok) throw new Error(d.error || "搜索失败");
    playlistTracks = d.tracks || [];
    currentTrackIndex = -1;
    renderTrackList();
    ui.statusText.textContent = `找到 ${playlistTracks.length} 首相关歌曲`;
  } catch (e) {
    ui.statusText.textContent = e.message;
  }
}

export async function initMusic() {
  ui = {
    openBtn: $("music-btn"),
    modal: $("music-modal"),
    scrim: $("music-modal-scrim"),
    closeBtn: $("music-modal-close"),
    platformTabs: $("music-platform-tabs"),
    accountBadge: $("music-account-badge"),
    qrLoginBtn: $("music-qr-btn"),
    webLoginBtn: $("music-web-login-btn"),
    cookieBtn: $("music-cookie-btn"),
    logoutBtn: $("music-logout-btn"),
    cookieBox: $("music-cookie-box"),
    cookieInput: $("music-cookie-input"),
    cookieSaveBtn: $("music-cookie-save"),
    qrBox: $("music-qr-box"),
    qrImgWrap: $("music-qr-img"),
    qrTip: $("music-qr-tip"),
    qrCloseBtn: $("music-qr-close"),
    loadPlaylistsBtn: $("music-load-playlists"),
    playlistsWrap: $("music-playlists"),
    searchRow: $("music-search-row"),
    searchInput: $("music-search-input"),
    searchBtn: $("music-search-btn"),
    qishuiRow: $("music-qishui-row"),
    qishuiInput: $("music-qishui-input"),
    qishuiResolveBtn: $("music-qishui-btn"),
    urlInput: $("music-url-input"),
    urlPlayBtn: $("music-url-play"),
    fileBtn: $("music-file-btn"),
    fileInput: $("music-file-input"),
    synthBtns: $("music-synth-btns"),
    trackList: $("music-track-list"),
    statusText: $("music-status"),
    volSlider: $("music-volume"),
    miniBar: $("music-mini"),
    miniTitle: $("music-mini-title"),
    miniTime: $("music-mini-time"),
    miniSeek: $("music-mini-seek"),
    miniPlayBtn: $("music-mini-play"),
    miniNextBtn: $("music-mini-next"),
    miniOpenBtn: $("music-mini-open"),
    modalSeek: $("music-modal-seek"),
    timeCur: $("music-time-cur"),
    timeDur: $("music-time-dur"),
  };

  if (!ui.modal) return;

  // 检查本地音乐代理是否就绪（若当前为 GitHub Pages 等静态页，尝试自动桥接本机 127.0.0.1:5173 后端）
  try {
    const r = await fetch("/api/music/ping").then(x => x.ok ? x.json() : null);
    serverAvailable = !!r?.ok;
  } catch (e) {
    serverAvailable = false;
  }
  if (!serverAvailable && location.hostname !== "127.0.0.1" && location.hostname !== "localhost") {
    try {
      const localUrl = "http://127.0.0.1:5173";
      const r2 = await fetch(`${localUrl}/api/music/ping`, { signal: AbortSignal.timeout?.(1200) }).then(x => x.ok ? x.json() : null);
      if (r2?.ok) {
        apiBase = localUrl;
        serverAvailable = true;
      }
    } catch (e) {}
  }
  if (!serverAvailable) {
    ui.statusText.textContent = "当前为纯静态页面模式：支持本地上传音频、直链 BGM 与内置圣诞八音盒；若本机同时开启 start.bat 可自动联动音乐扫码搜歌";
  }

  const openModal = () => {
    ui.modal.classList.add("is-open");
    $("experience")?.classList.add("panel-open");
    refreshSessions();
  };
  const closeModal = () => {
    stopQrPolling();
    ui.modal.classList.remove("is-open");
    $("experience")?.classList.remove("panel-open");
  };

  ui.openBtn?.addEventListener("click", openModal);
  ui.miniOpenBtn?.addEventListener("click", openModal);
  ui.closeBtn?.addEventListener("click", closeModal);
  ui.scrim?.addEventListener("click", closeModal);

  ui.platformTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest(".diy-tab");
    if (!btn) return;
    stopQrPolling();
    ui.qrBox.hidden = true;
    ui.playlistsWrap.hidden = true;
    currentPlatform = btn.dataset.platform;
    renderPlatformPanel();
  });

  ui.qrLoginBtn?.addEventListener("click", startQrLogin);
  ui.qrCloseBtn?.addEventListener("click", () => { stopQrPolling(); ui.qrBox.hidden = true; });

  ui.webLoginBtn?.addEventListener("click", () => {
    const url = PLATFORM_META[currentPlatform].loginUrl;
    window.open(url, "_blank", "width=1020,height=720");
    ui.cookieBox.hidden = false;
    bus.emit("ui:toast", { msg: `已打开 ${PLATFORM_META[currentPlatform].name} 官方网页，登录后可导入账号 Cookie 同步歌单` });
  });

  ui.cookieBtn?.addEventListener("click", () => {
    ui.cookieBox.hidden = !ui.cookieBox.hidden;
  });

  ui.cookieSaveBtn?.addEventListener("click", async () => {
    const cookie = ui.cookieInput.value.trim();
    if (!cookie) return;
    if (!serverAvailable) {
      bus.emit("ui:toast", { msg: "绑定账号 Cookie 需要通过 node server.js 运行本页面" });
      return;
    }
    const d = await fetch(apiUrl("/api/music/session"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: currentPlatform, cookie }),
    }).then(r => r.json());
    if (d.ok) {
      ui.cookieBox.hidden = true;
      ui.cookieInput.value = "";
      bus.emit("ui:toast", { msg: `已绑定 ${PLATFORM_META[currentPlatform].name} 账号：${d.profile?.nickname || ""} ✦` });
      await refreshSessions();
      loadMyPlaylists();
    } else {
      bus.emit("ui:toast", { msg: d.error || "绑定失败" });
    }
  });

  ui.logoutBtn?.addEventListener("click", async () => {
    await fetch(apiUrl(`/api/music/session?platform=${encodeURIComponent(currentPlatform)}`), { method: "DELETE" });
    await refreshSessions();
    ui.playlistsWrap.hidden = true;
    bus.emit("ui:toast", { msg: `已退出 ${PLATFORM_META[currentPlatform].name} 账号` });
  });

  ui.loadPlaylistsBtn?.addEventListener("click", loadMyPlaylists);
  ui.searchBtn?.addEventListener("click", searchSongs);
  ui.searchInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") searchSongs(); });

  ui.qishuiResolveBtn?.addEventListener("click", async () => {
    const url = ui.qishuiInput.value.trim();
    if (!url) return;
    if (!serverAvailable) {
      bus.emit("ui:toast", { msg: "解析汽水音乐分享链接需要本地运行 node server.js" });
      return;
    }
    ui.statusText.textContent = "正在解析汽水音乐分享链接…";
    const d = await fetch(apiUrl(`/api/music/qishui/resolve?url=${encodeURIComponent(url)}`)).then(r => r.json());
    if (d.ok && d.url) {
      playlistTracks.unshift({ id: String(Date.now()), platform: "qishui", name: d.title, artist: "汽水音乐", url: d.url });
      playTrackAt(0);
    } else {
      ui.statusText.textContent = "未能直接提取音频流，可点击「官方网页登录」在新窗口收听或改用直链/本地音频";
    }
  });

  ui.urlPlayBtn?.addEventListener("click", () => {
    const url = ui.urlInput.value.trim();
    if (!/^https?:\/\//i.test(url)) { bus.emit("ui:toast", { msg: "请输入有效音频直链 (http/https)" }); return; }
    playlistTracks.unshift({ id: String(Date.now()), platform: "custom", name: "自定义音频", artist: "外链 BGM", url });
    playTrackAt(0);
  });

  ui.fileBtn?.addEventListener("click", () => ui.fileInput.click());
  ui.fileInput?.addEventListener("change", (e) => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    const added = files.map((f, i) => ({
      id: `local-${Date.now()}-${i}`,
      platform: "local",
      name: f.name.replace(/\.[^.]+$/, ""),
      artist: "本地音乐",
      url: URL.createObjectURL(f),
    }));
    playlistTracks = [...added, ...playlistTracks];
    playTrackAt(0);
    e.target.value = "";
  });

  ui.synthBtns?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-synth]");
    if (!btn) return;
    startSynth(Number(btn.dataset.synth));
  });

  ui.volSlider?.addEventListener("input", () => {
    audioEl.volume = Number(ui.volSlider.value);
  });

  ui.miniPlayBtn?.addEventListener("click", togglePlayPause);
  ui.miniNextBtn?.addEventListener("click", playNextTrack);

  [ui.miniSeek, ui.modalSeek].filter(Boolean).forEach(slider => {
    slider.addEventListener("pointerdown", () => { isSeekingMusic = true; });
    slider.addEventListener("input", () => {
      isSeekingMusic = true;
      updateProgressUI(Number(slider.value) / 1000);
    });
    slider.addEventListener("change", () => {
      isSeekingMusic = false;
      seekToRatio(Number(slider.value) / 1000);
    });
  });
  window.addEventListener("pointerup", () => { isSeekingMusic = false; });

  renderPlatformPanel();
  renderTrackList();
  syncPlayerUI();
}
