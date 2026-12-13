"use strict";

const KEY = "aimvc-v1";
const CLUB_URL = "https://aimclinton.github.io/series-watchlist/";
const SHARE_TOAST = "คัดลอกลิงก์คลับแล้ว ส่งให้เพื่อนเข้าเช่าแผ่นได้เลย!";
const RANKS = [
  { min: 0, name: "สมาชิกใหม่" },
  { min: 10, name: "ขาประจำร้านเช่า" },
  { min: 35, name: "คอซีรีส์ตัวจริง" },
  { min: 80, name: "เจ้าของโรงหนัง" },
  { min: 120, name: "เซียนซีรีส์ระดับตำนาน" },
];
const QUIPS = {
  "สมาชิกใหม่": "ยินดีต้อนรับเข้าคลับ แผ่นแรกอยู่บนเคาน์เตอร์แล้ว",
  "ขาประจำร้านเช่า": "เดินเข้ามาทีไร พนักงานหยิบแก้วน้ำรอไว้แล้ว",
  "คอซีรีส์ตัวจริง": "ชั้นวางฝั่งโปรดเริ่มจำรสนิยมเธอได้",
  "เจ้าของโรงหนัง": "กุญแจโรงอยู่ที่เธอ กดปิดไฟได้ทุกคืน",
  "เซียนซีรีส์ระดับตำนาน": "ชื่อเธอติดป้ายทองเหนือมาร์คีแล้ว",
};
const MOOD_LABEL = {
  laugh: "😂 เหนื่อยจากงาน ขอฮาปั่นๆ",
  bite: "🍜 กินข้าวอยู่ ขอตอนสั้น",
  brain: "🧠 อยากใช้สมอง สืบสวนหักมุม",
  marathon: "🛋️ ยิงยาววันหยุด",
  anime: "✨ อนิเมะฮีลใจ/มันส์ๆ",
};
const THEME_META = {
  midnight: { meta: "#070d1f", dim: "#02030a", toast: "ธีม Midnight Blue" },
  velvet: { meta: "#16080c", dim: "#070204", toast: "ธีม Red Velvet" },
  vhs90s: { meta: "#071016", dim: "#03080a", toast: "ธีม 90s VHS" },
};
const BADGES = [
  { id: "newbie", icon: "🎟️", name: "ลูกค้าหน้าใหม่", hint: "ดูจบ 1 เรื่อง", test: (s) => s.watched >= 1 },
  { id: "comedy", icon: "😂", name: "สายฮาตัวแม่", hint: "ดูจบตลกหรือซิตคอม 5 เรื่อง", test: (s) => s.genreCount(["ตลกปั่นๆ", "ซิตคอม"]) >= 5 },
  { id: "detective", icon: "🔍", name: "สายสืบมือทอง", hint: "ดูจบสายสืบหรือทนาย 3 เรื่อง", test: (s) => s.genreCount(["สืบสวน-หักมุม", "ทนาย-ชิงไหวชิงพริบ"]) >= 3 },
  { id: "doctor", icon: "🩺", name: "หมอเวรดึก", hint: "ดูจบสายหมอ 2 เรื่อง", test: (s) => s.genreCount(["สายหมอ"]) >= 2 },
  { id: "anime", icon: "⚡", name: "เซียนอนิเมะ", hint: "ดูจบอนิเมะ 3 เรื่อง", test: (s) => s.genreCount(["อนิเมะ"]) >= 3 },
  { id: "wuxia", icon: "🏮", name: "แม่นางสายบู๊", hint: "ดูจบจีนหรือย้อนยุค 3 เรื่อง", test: (s) => s.genreCount(["จีน", "การเมือง-ย้อนยุค"]) >= 3 },
  { id: "critic", icon: "⭐", name: "นักวิจารณ์ตัวยง", hint: "ให้ดาว 5 เรื่อง", test: (s) => s.rated >= 5 },
  { id: "night", icon: "🍿", name: "นอนดึกแต่ไม่กลัวผี", hint: "ดูจบ 20 เรื่อง", test: (s) => s.watched >= 20 },
  { id: "owner", icon: "👑", name: "เจ้าของโรงหนัง", hint: "ดูจบ 50 เรื่อง", test: (s) => s.watched >= 50 },
];

const stored = loadJSON(KEY, {});
let progress = sanitizeProgress(stored.progress);
let customShows = Array.isArray(stored.customShows) ? stored.customShows.map(sanitizeShow).filter(Boolean) : [];
let prefs = { sound: false, dim: false, view: "shelf", memberName: "AIM", theme: "midnight" };
if (stored.prefs && typeof stored.prefs === "object") {
  prefs.sound = !!stored.prefs.sound;
  prefs.dim = !!stored.prefs.dim;
  prefs.view = stored.prefs.view === "tickets" ? "tickets" : "shelf";
  if (typeof stored.prefs.memberName === "string") prefs.memberName = cleanMemberName(stored.prefs.memberName);
  if (typeof stored.prefs.theme === "string") prefs.theme = sanitizeTheme(stored.prefs.theme);
}
let rentalBag = sanitizeBag(stored.rentalBag);

let catalog = [];
let history = {};
let meta = {};
let catalogIndex = new Map();
let priorities = [];
let eras = [];
let thais = [];
let genres = [];
let lastWatched = null;
let lastSpinId = "";
let landedId = null;
let spinning = false;
let spinToken = 0;
let spinTimer = 0;
let shelfToken = 0;
let toastTimer = 0;
let audioCtx = null;
let lastFocus = null;
let scrollLockY = 0;
let modalPopLock = 0;
let swipeDeck = [];
let swipeAdded = 0;
let swipeDrag = null;
let swipeBusy = false;
let swipeToken = 0;
let badgeSeen = null;
let badgesReady = false;
let staffKey = "";

const filters = {
  q: "",
  watch: "all",
  platforms: new Set(),
  priorities: new Set(),
  eras: new Set(),
  thai: new Set(),
  genres: new Set(),
  sort: "recommended",
  mood: "",
};

const shelf = document.getElementById("shelf");

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? data : fallback;
  } catch (err) {
    return fallback;
  }
}

function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, n));
}

function sanitizeTheme(value) {
  if (value === "velvet" || value === "vhs90s" || value === "midnight") return value;
  return "midnight";
}

function sanitizeBag(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  list.forEach((id) => {
    const key = String(id || "").slice(0, 80);
    if (key && !out.includes(key)) out.push(key);
  });
  return out.slice(0, 60);
}

function sanitizeProgress(obj) {
  const clean = {};
  if (!obj || typeof obj !== "object") return clean;
  Object.keys(obj).forEach((id) => {
    const val = obj[id];
    if (!val || typeof val !== "object") return;
    const state = ["unwatched", "watching", "watched"].includes(val.state) ? val.state : "unwatched";
    let rating = Math.round(Number(val.rating) || 0);
    rating = Math.max(0, Math.min(5, rating));
    const note = String(val.note || "").slice(0, 280);
    const season = val.season == null || val.season === "" ? 0 : clampInt(val.season, 1, 99);
    const episode = val.episode == null || val.episode === "" ? 0 : clampInt(val.episode, 1, 999);
    const watchedAt = Number(val.watchedAt) > 0 ? Math.round(Number(val.watchedAt)) : 0;
    if (state === "unwatched" && !rating && !note.trim() && !season && !episode && !watchedAt) return;
    const row = { state, rating, note };
    if (season) row.season = season;
    if (episode) row.episode = episode;
    if (watchedAt) row.watchedAt = watchedAt;
    clean[String(id)] = row;
  });
  return clean;
}

function cleanMemberName(raw) {
  const name = String(raw || "")
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
  return name || "AIM";
}

function memberName() {
  return cleanMemberName(prefs.memberName);
}

function sanitizeShow(s) {
  if (!s || typeof s !== "object" || !s.id || !s.title) return null;
  const show = {
    id: String(s.id),
    title: String(s.title).slice(0, 140),
    status: String(s.status || ""),
    platform: String(s.platform || "Netflix"),
    genres: Array.isArray(s.genres) ? s.genres.map((g) => String(g)).slice(0, 12) : [],
    thaiSubs: String(s.thaiSubs || ""),
    era: String(s.era || ""),
    episodes: String(s.episodes || "").slice(0, 80),
    notes: String(s.notes || "").slice(0, 400),
    custom: true,
  };
  const posterUrl = safePosterUrl(s.posterUrl);
  if (posterUrl) show.posterUrl = posterUrl;
  return show;
}

function safePosterUrl(url) {
  const s = String(url || "").trim();
  if (!/^https:\/\/[^\s"'<>\\]+$/i.test(s)) return "";
  return s;
}

function coverInner(show) {
  const url = safePosterUrl(show.posterUrl);
  const mono = `<span class="mono" aria-hidden="true">${esc(monogram(show.title))}</span>`;
  const gloss = `<span class="gloss" aria-hidden="true"></span>`;
  if (!url) {
    return `${mono}<span class="vhs-mark" aria-hidden="true">VHS</span>${gloss}`;
  }
  return `${mono}<img class="poster-img" src="${esc(url)}" alt="" loading="lazy" decoding="async" width="400" height="600">${gloss}`;
}

function coverFrameClass(show, base) {
  return `${base} ${safePosterUrl(show.posterUrl) ? "has-photo" : "is-fallback"}`;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function cssAttr(value) {
  if (window.CSS && CSS.escape) return CSS.escape(String(value));
  return String(value).replace(/["\\]/g, "\\$&");
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ progress, customShows, prefs, rentalBag }));
  } catch (err) {
    toast("บันทึกในเครื่องไม่สำเร็จ พื้นที่เก็บอาจเต็ม");
  }
}

function entry(id) {
  const val = progress[id];
  if (!val) return { state: "unwatched", rating: 0, note: "", season: 0, episode: 0, watchedAt: 0 };
  return {
    state: val.state || "unwatched",
    rating: val.rating || 0,
    note: val.note || "",
    season: val.season || 0,
    episode: val.episode || 0,
    watchedAt: val.watchedAt || 0,
  };
}

function commit(id, patch) {
  const next = Object.assign({}, entry(id), patch);
  next.note = String(next.note || "").slice(0, 280);
  next.rating = Math.max(0, Math.min(5, Math.round(Number(next.rating) || 0)));
  if (!["unwatched", "watching", "watched"].includes(next.state)) next.state = "unwatched";
  const season = next.season ? clampInt(next.season, 1, 99) : 0;
  const episode = next.episode ? clampInt(next.episode, 1, 999) : 0;
  const watchedAt = Number(next.watchedAt) > 0 ? Math.round(Number(next.watchedAt)) : 0;
  const empty = next.state === "unwatched" && !next.rating && !next.note.trim() && !season && !episode && !watchedAt;
  if (empty) delete progress[id];
  else {
    const row = { state: next.state, rating: next.rating, note: next.note };
    if (season) row.season = season;
    if (episode) row.episode = episode;
    if (watchedAt) row.watchedAt = watchedAt;
    progress[id] = row;
  }
  persist();
  return entry(id);
}

function allShows() {
  return catalog.concat(customShows);
}

function findShow(id) {
  return allShows().find((s) => s.id === id) || null;
}

function prefer(values, needles) {
  const pool = [];
  values.forEach((v) => {
    if (v && !pool.includes(v)) pool.push(v);
  });
  const used = new Set();
  const out = [];
  needles.forEach((n) => {
    const hit = pool.find((v) => v.includes(n) && !used.has(v));
    if (hit) {
      out.push(hit);
      used.add(hit);
    }
  });
  pool.forEach((v) => {
    if (!used.has(v)) out.push(v);
  });
  return out;
}

function rankFor(watched) {
  let current = RANKS[0];
  RANKS.forEach((r) => {
    if (watched >= r.min) current = r;
  });
  return current;
}

function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
}

function audio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playClick(kind) {
  if (!prefs.sound) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  if (kind === "stamp") {
    const dur = 0.08;
    const n = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const data = n.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = c.createBufferSource();
    src.buffer = n;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1600;
    const g = c.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t);
    const o = c.createOscillator();
    const og = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.1);
    og.gain.setValueAtTime(0.07, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(og); og.connect(c.destination);
    o.start(t); o.stop(t + 0.13);
  } else if (kind === "tick") {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "square";
    o.frequency.value = 720;
    g.gain.setValueAtTime(0.025, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.03);
  } else if (kind === "print") {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.18);
  }
}

function platformClass(p) {
  if (p === "Netflix") return "pf-netflix";
  if (p === "Disney+") return "pf-disney";
  if (p === "iQIYI") return "pf-iqiyi";
  return "pf-other";
}

function eraShort(era) {
  const e = String(era || "");
  if (e.includes("ใหม่")) return "ใหม่";
  if (e.includes("กลาง")) return "ยุคกลาง";
  if (e.includes("คลาสสิก")) return "คลาสสิก";
  return e || "ทั่วไป";
}

function monogram(title) {
  const t = String(title || "").trim();
  return t ? t.slice(0, 1).toUpperCase() : "A";
}

function shelfCode(show) {
  if (show.custom) return "X-" + String(show.id).slice(-3).toUpperCase();
  const i = catalogIndex.get(show.id);
  return "A-" + String((i ?? 0) + 1).padStart(3, "0");
}

function coverCSS(show) {
  let h = 2166136261;
  const id = String(show.id || show.title || "aim");
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h >>>= 0;
  const hue = 205 + (h % 28);
  const hue2 = 222 + ((h >> 5) % 20);
  let hue3 = 210;
  if (show.platform === "Netflix") hue3 = 356;
  else if (show.platform === "Disney+") hue3 = 224;
  else if (show.platform === "iQIYI") hue3 = 158;
  return `linear-gradient(155deg, hsl(${hue} 72% 28%) 0%, hsl(${hue2} 58% 12%) 55%, hsl(${hue3} 70% 32%) 130%)`;
}

function filterActive() {
  return Boolean(
    filters.mood ||
    filters.q.trim() ||
    filters.watch !== "all" ||
    filters.platforms.size ||
    filters.priorities.size ||
    filters.eras.size ||
    filters.thai.size ||
    filters.genres.size
  );
}

function matches(show) {
  const e = entry(show.id);
  if (filters.mood) {
    if (!moodHit(show)) return false;
  } else {
    if (filters.watch !== "all" && e.state !== filters.watch) return false;
    if (filters.platforms.size && !filters.platforms.has(show.platform)) return false;
    if (filters.priorities.size && !filters.priorities.has(show.status)) return false;
    if (filters.eras.size && !filters.eras.has(show.era)) return false;
    if (filters.thai.size && !filters.thai.has(show.thaiSubs)) return false;
    if (filters.genres.size) {
      const g = show.genres || [];
      let ok = false;
      filters.genres.forEach((x) => {
        if (g.includes(x)) ok = true;
      });
      if (!ok) return false;
    }
  }
  const q = filters.q.trim().toLowerCase();
  if (q) {
    const blob = [show.title, show.notes, show.episodes, (show.genres || []).join(" "), e.note].join("\n").toLowerCase();
    if (!blob.includes(q)) return false;
  }
  return true;
}

function sortShows(list) {
  const needles = ["น่าดูมาก", "อยู่ใน Watchlist", "ลองเปิดใจ", "พักไว้ก่อน"];
  const eraNeedles = ["ของใหม่", "ยุคกลาง", "คลาสสิก"];
  const prio = (s) => {
    const i = needles.findIndex((n) => String(s.status).includes(n));
    return i < 0 ? 9 : i;
  };
  const eraRank = (s) => {
    const i = eraNeedles.findIndex((n) => String(s.era).includes(n));
    return i < 0 ? 9 : i;
  };
  const stateOrder = { unwatched: 0, watching: 1, watched: 2 };
  const indexed = list.map((s, i) => ({ s, i }));
  indexed.sort((a, b) => {
    let c = 0;
    if (filters.sort === "title") c = a.s.title.localeCompare(b.s.title, "th");
    else if (filters.sort === "era") c = eraRank(a.s) - eraRank(b.s) || a.s.title.localeCompare(b.s.title, "th");
    else if (filters.sort === "rating") c = (entry(b.s.id).rating || 0) - (entry(a.s.id).rating || 0) || prio(a.s) - prio(b.s);
    else if (filters.sort === "unwatched") c = (stateOrder[entry(a.s.id).state] ?? 0) - (stateOrder[entry(b.s.id).state] ?? 0) || prio(a.s) - prio(b.s);
    else c = prio(a.s) - prio(b.s);
    return c || a.i - b.i;
  });
  return indexed.map((x) => x.s);
}

function activeFilterCount() {
  if (filters.mood) return 1 + (filters.q.trim() ? 1 : 0);
  let n = 0;
  if (filters.q.trim()) n += 1;
  if (filters.watch !== "all") n += 1;
  n += filters.platforms.size + filters.priorities.size + filters.eras.size + filters.thai.size + filters.genres.size;
  return n;
}

function updateCount(shown) {
  const total = allShows().length;
  const moodName = MOOD_LABEL[filters.mood];
  const base = `แสดง ${shown} จาก ${total} เรื่อง`;
  document.getElementById("match-count").textContent = moodName ? `${moodName}: ${base}` : base;
  const n = activeFilterCount();
  const clear = document.getElementById("clear-filters");
  clear.textContent = n ? `ล้างตัวกรอง (${n})` : "ล้างตัวกรอง";
  clear.classList.toggle("is-hot", n > 0);
  document.getElementById("filter-summary").textContent = n ? `ตัวกรองชั้นวาง (${n})` : "ตัวกรองชั้นวาง";
}

function starsHTML(id, rating) {
  let html = '<div class="stars" role="radiogroup" aria-label="ให้ดาวส่วนตัว">';
  for (let i = 1; i <= 5; i += 1) {
    const on = i <= rating ? " on" : "";
    html += `<button type="button" class="star${on}" data-action="rate" data-id="${esc(id)}" data-star="${i}" aria-label="${i} ดาว" aria-checked="${rating > 0 && i === rating}">★</button>`;
  }
  html += "</div>";
  return html;
}

function statusBtn(id, state, label, current) {
  const on = current === state;
  return `<button type="button" class="status-btn st-${state}" data-action="status" data-id="${esc(id)}" data-state="${state}" aria-pressed="${on}">${label}</button>`;
}

function cardHTML(show, opts) {
  const options = opts || {};
  const e = entry(show.id);
  const classes = ["case", platformClass(show.platform)];
  if (e.state === "watched") classes.push("is-watched");
  if (e.state === "watching") classes.push("is-watching");
  if (options.stamp) classes.push("just-stamped");
  if (show.custom) classes.push("is-custom");
  const genrePills = (show.genres || []).map((g) => `<span class="pill">${esc(g)}</span>`).join("");
  const customTools = show.custom
    ? `<div class="custom-tools"><button type="button" data-action="edit" data-id="${esc(show.id)}">แก้ไข</button><button type="button" data-action="delete" data-id="${esc(show.id)}">ลบ</button></div>`
    : "";
  return `<article class="${classes.join(" ")}" data-id="${esc(show.id)}">
    <div class="spine">
      <span class="spine-slot"><span class="spine-text">${esc(show.platform)}</span></span>
      <span class="spine-slot"><span class="spine-text code">${esc(shelfCode(show))}</span></span>
    </div>
    <div class="shell">
      <div class="${coverFrameClass(show, "poster")}" style="background:${coverCSS(show)}">
        ${coverInner(show)}
        <span class="pf-badge ${platformClass(show.platform)}">${esc(show.platform)}</span>
        <span class="era-tab">${esc(eraShort(show.era))}</span>
        ${e.state === "watching" ? '<span class="onair">ON AIR</span>' : ""}
        <span class="stamp" aria-hidden="true">WATCHED ✓</span>
      </div>
      <div class="insert">
        <h3>${esc(show.title)}</h3>
        <div class="pills">
          <span class="pill priority">${esc(show.status)}</span>
          <span class="pill sub">${esc(show.thaiSubs)}</span>
          <span class="pill era">${esc(show.era)}</span>
          ${genrePills}
          ${show.custom ? '<span class="pill mine">แผ่นที่เพิ่มเอง</span>' : ""}
        </div>
        ${show.episodes ? `<p class="eps">${esc(show.episodes)}</p>` : ""}
        ${show.notes ? `<p class="hook">${esc(show.notes)}</p>` : ""}
        ${quickRow(show, e)}
        <div class="status-row" role="group" aria-label="สถานะการดู">
          ${statusBtn(show.id, "unwatched", "ยังไม่ได้ดู", e.state)}
          ${statusBtn(show.id, "watching", "กำลังดู", e.state)}
          ${statusBtn(show.id, "watched", "ดูจบแล้ว ✓", e.state)}
        </div>
        ${episodeHTML(show, e)}
        <div class="personal"><span class="personal-label">ให้ดาวส่วนตัว</span>${starsHTML(show.id, e.rating)}</div>
        <label class="note-label"><span>โน้ตส่วนตัว</span><textarea data-action="note" data-id="${esc(show.id)}" maxlength="280" rows="2" placeholder="โน้ตส่วนตัวแบบไม่สปอยล์">${esc(e.note || "")}</textarea></label>
        ${customTools}
      </div>
    </div>
  </article>`;
}

function applyView() {
  shelf.classList.toggle("view-tickets", prefs.view === "tickets");
  document.getElementById("view-shelf").setAttribute("aria-pressed", String(prefs.view !== "tickets"));
  document.getElementById("view-list").setAttribute("aria-pressed", String(prefs.view === "tickets"));
}

function renderShelf() {
  shelfToken += 1;
  applyView();
  const list = sortShows(allShows().filter(matches));
  if (!list.length) {
    shelf.innerHTML = '<div class="empty"><p>ไม่เจอแผ่นในชั้นนี้</p><p>ลองคำอื่น หรือล้างตัวกรอง</p><button type="button" class="btn btn-gold" data-action="clear-filters">ล้างตัวกรอง</button></div>';
  } else {
    shelf.innerHTML = list.map((s) => cardHTML(s)).join("");
  }
  shelf.setAttribute("aria-busy", "false");
  updateCount(list.length);
  updateBagUI();
  renderStaffPick();
}

function patchCard(show, opts) {
  const el = shelf.querySelector(`[data-id="${cssAttr(show.id)}"]`);
  if (!el) {
    renderShelf();
    return;
  }
  el.insertAdjacentHTML("afterend", cardHTML(show, opts));
  el.remove();
}

function tally() {
  let watched = 0;
  let watching = 0;
  catalog.forEach((s) => {
    const st = entry(s.id).state;
    if (st === "watched") watched += 1;
    else if (st === "watching") watching += 1;
  });
  customShows.forEach((s) => {
    if (entry(s.id).state === "watching") watching += 1;
  });
  let sum = 0;
  let rated = 0;
  Object.keys(progress).forEach((id) => {
    const r = Number(progress[id].rating) || 0;
    if (r > 0) { sum += r; rated += 1; }
  });
  return { watched, watching, total: catalog.length, sum, rated, avg: rated ? sum / rated : 0 };
}

function updateVip() {
  const counts = tally();
  const watched = counts.watched;
  const watching = counts.watching;
  const total = counts.total;
  const watchedEl = document.getElementById("watched-num");
  watchedEl.textContent = String(watched);
  document.getElementById("total-num").textContent = String(total);
  document.getElementById("watching-num").textContent = String(watching);
  const rank = rankFor(watched);
  document.getElementById("rank-name").textContent = rank.name;
  const next = RANKS.find((r) => r.min > watched);
  document.getElementById("rank-next").textContent = next
    ? `อีก ${next.min - watched} เรื่องสู่ ${next.name}`
    : "ถึงขั้นสูงสุดแล้ว: เซียนซีรีส์ระดับตำนาน";
  document.getElementById("quip").textContent = QUIPS[rank.name] || "";
  document.getElementById("bar-fill").style.width = `${total ? Math.min(100, (watched / total) * 100) : 0}%`;
  const tagCount = document.getElementById("tagline-count");
  if (tagCount) tagCount.textContent = String(total);
  const vipNo = document.getElementById("vip-no");
  if (vipNo) vipNo.textContent = `NO. AIM-${String(total).padStart(4, "0")} • OPEN 24 HRS`;
  const bar = document.getElementById("progress");
  bar.setAttribute("aria-valuemax", String(total));
  bar.setAttribute("aria-valuenow", String(watched));
  document.getElementById("ladder").innerHTML = RANKS.map((r) => {
    const on = watched >= r.min ? " on" : "";
    const current = r.name === rank.name ? " current" : "";
    return `<span class="dot${on}${current}" title="${esc(r.name)}"></span>`;
  }).join("");
  const customLine = document.getElementById("custom-line");
  if (customShows.length) {
    customLine.hidden = false;
    customLine.textContent = `แผ่นที่เพิ่มเอง ${customShows.length} เรื่อง`;
  } else customLine.hidden = true;
  const avg = document.getElementById("avg-line");
  if (!counts.rated) avg.hidden = true;
  else {
    avg.hidden = false;
    avg.textContent = `ดาวเฉลี่ย ${counts.avg.toFixed(1)} จาก ${counts.rated} เรื่องที่ให้ดาว`;
  }
  checkBadges();
  if (lastWatched !== null && watched > lastWatched) {
    if (rankFor(lastWatched).name !== rank.name) toast(`เลื่อนขั้นแล้ว: ${rank.name}`);
    watchedEl.classList.remove("pop");
    void watchedEl.offsetWidth;
    watchedEl.classList.add("pop");
  }
  lastWatched = watched;
}

function renderTicks() {
  const bar = document.getElementById("progress");
  bar.querySelectorAll(".tick").forEach((t) => t.remove());
  const max = catalog.length;
  if (!max) return;
  RANKS.forEach((r) => {
    if (r.min <= 0) return;
    const tick = document.createElement("span");
    tick.className = "tick";
    tick.style.left = `${Math.min(100, (r.min / max) * 100)}%`;
    tick.title = r.name;
    bar.appendChild(tick);
  });
}

function chip(kind, value, label, pressed, extra) {
  const cls = ["chip", extra].filter(Boolean).join(" ");
  return `<button type="button" class="${cls}" data-filter="${kind}" data-value="${esc(value)}" aria-pressed="${pressed ? "true" : "false"}">${esc(label)}</button>`;
}

function row(label, html) {
  return `<fieldset class="filter-group"><legend>${label}</legend><div class="chips">${html}</div></fieldset>`;
}

function platformExtra(v) {
  if (v === "Netflix") return "netflix";
  if (v === "Disney+") return "disney";
  if (v === "iQIYI") return "iqiyi";
  return "";
}

function renderFilters() {
  const watch = [["all", "ทั้งหมด"], ["unwatched", "ยังไม่ได้ดู"], ["watching", "กำลังดู"], ["watched", "ดูจบแล้ว"]];
  const platforms = ["Netflix", "Disney+", "iQIYI"];
  document.getElementById("filters").innerHTML = [
    row("สถานะการดู", watch.map(([v, label]) => chip("watch", v, label, v === "all")).join("")),
    row("แพลตฟอร์ม", platforms.map((v) => chip("platform", v, v, false, platformExtra(v))).join("")),
    row("คิวที่คัดไว้", priorities.map((v) => chip("priority", v, v, false)).join("")),
    row("ยุค", eras.map((v) => chip("era", v, v, false)).join("")),
    row("ซับไทย", thais.map((v) => chip("thai", v, v, false)).join("")),
    row("แนว / มู้ด", genres.map((v) => chip("genre", v, v, false)).join("")),
  ].join("");
}

function syncMoodPills() {
  document.querySelectorAll("[data-mood]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.mood === filters.mood));
  });
}

function clearFilters() {
  filters.q = "";
  filters.watch = "all";
  filters.mood = "";
  filters.platforms.clear();
  filters.priorities.clear();
  filters.eras.clear();
  filters.thai.clear();
  filters.genres.clear();
  document.getElementById("search").value = "";
  document.querySelectorAll("[data-filter]").forEach((b) => {
    const on = b.dataset.filter === "watch" && b.dataset.value === "all";
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  syncMoodPills();
  renderShelf();
}

function onFilter(btn) {
  if (filters.mood) {
    filters.mood = "";
    syncMoodPills();
  }
  const kind = btn.dataset.filter;
  const value = btn.dataset.value;
  if (kind === "watch") {
    filters.watch = value;
    document.querySelectorAll('[data-filter="watch"]').forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.value === value));
    });
  } else {
    const key = { platform: "platforms", priority: "priorities", era: "eras", thai: "thai", genre: "genres" }[kind];
    const set = filters[key];
    if (!set) return;
    if (set.has(value)) set.delete(value);
    else set.add(value);
    btn.setAttribute("aria-pressed", String(set.has(value)));
  }
  renderShelf();
}

function setStatus(id, state) {
  const prev = entry(id);
  const patch = { state };
  if (state === "watching") {
    if (!prev.season) patch.season = 1;
    if (!prev.episode) patch.episode = 1;
  }
  if (state === "watched" && prev.state !== "watched") patch.watchedAt = Date.now();
  commit(id, patch);
  const stamp = prev.state !== "watched" && state === "watched";
  if (stamp) playClick("stamp");
  updateVip();
  renderStaffPick();
  const show = findShow(id);
  if (!show) return;
  if (!matches(show)) {
    const card = shelf.querySelector(`[data-id="${cssAttr(id)}"]`);
    if (card && stamp) {
      card.classList.add("is-watched", "just-stamped");
      card.querySelectorAll(".status-btn").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.state === "watched"));
      });
      const token = shelfToken;
      setTimeout(() => {
        if (token === shelfToken) renderShelf();
      }, 680);
    } else renderShelf();
  } else patchCard(show, { stamp });
}

function setRating(id, star) {
  const cur = entry(id);
  const rating = cur.rating === star ? 0 : star;
  commit(id, { rating });
  updateVip();
  if (filters.sort === "rating") {
    renderShelf();
    return;
  }
  const card = shelf.querySelector(`[data-id="${cssAttr(id)}"]`);
  if (!card) return;
  card.querySelectorAll(".star").forEach((btn) => {
    const n = Number(btn.dataset.star);
    btn.classList.toggle("on", n <= rating);
    btn.setAttribute("aria-checked", String(rating > 0 && n === rating));
  });
  const save = card.querySelector('[data-action="save-card"]');
  if (save) save.classList.toggle("is-ready", rating > 0 || entry(id).state !== "unwatched");
}

function setNote(id, note) {
  commit(id, { note });
}

function syncSoundButton() {
  const b = document.getElementById("sound-toggle");
  b.setAttribute("aria-pressed", String(!!prefs.sound));
  b.textContent = prefs.sound ? "เสียง: เปิด" : "เสียง: ปิด";
}

function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  const theme = THEME_META[prefs.theme] || THEME_META.midnight;
  if (meta) meta.setAttribute("content", prefs.dim ? theme.dim : theme.meta);
}

function applyTheme() {
  const name = sanitizeTheme(prefs.theme);
  prefs.theme = name;
  document.documentElement.setAttribute("data-theme", name);
  document.querySelectorAll('[data-action="theme"]').forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.theme === name));
  });
  syncThemeColor();
}

function setTheme(name) {
  const next = sanitizeTheme(name);
  if (prefs.theme === next) return;
  prefs.theme = next;
  persist();
  applyTheme();
  toast((THEME_META[next] && THEME_META[next].toast) || "เปลี่ยนธีมแล้ว");
}

function syncDimButton() {
  const b = document.getElementById("dimmer");
  b.setAttribute("aria-pressed", String(!!prefs.dim));
  b.textContent = prefs.dim ? "💡 เปิดไฟร้าน" : "🎬 โหมดปิดไฟโรงหนัง";
  syncThemeColor();
}

function applyPrefsToUI() {
  document.documentElement.classList.toggle("lights-out", !!prefs.dim);
  applyTheme();
  syncDimButton();
  syncSoundButton();
  applyView();
}

function setView(view) {
  prefs.view = view === "tickets" ? "tickets" : "shelf";
  persist();
  applyView();
}

function toggleDim() {
  prefs.dim = !prefs.dim;
  persist();
  applyPrefsToUI();
}

function toggleSound() {
  prefs.sound = !prefs.sound;
  persist();
  syncSoundButton();
  if (prefs.sound) playClick("tick");
}

function modalOpen() {
  return Boolean(document.querySelector(".modal-root:not([hidden])"));
}

function coarsePointer() {
  return window.matchMedia("(pointer: coarse)").matches;
}

function focusWithoutJump(el) {
  if (!el || typeof el.focus !== "function") return;
  if (!el.isConnected) return;
  if (el.closest && el.closest("[hidden]")) return;
  if (coarsePointer()) return;
  try {
    el.focus({ preventScroll: true });
  } catch (err) {
    /* older browsers ignore focus options */
  }
}

function standaloneApp() {
  const nav = window.navigator;
  if (nav && nav.standalone) return true;
  return window.matchMedia("(display-mode: standalone)").matches;
}

function externalAnchor(node) {
  const a = node && node.closest ? node.closest("a[href]") : null;
  if (!a) return null;
  let url;
  try {
    url = new URL(a.href, window.location.href);
  } catch (err) {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.origin === window.location.origin) return null;
  return a;
}

function openExternalLink(e) {
  const a = externalAnchor(e.target);
  if (!a) return false;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  if (!standaloneApp()) return false;
  const opened = window.open(a.href, "_blank", "noopener,noreferrer");
  if (!opened) return false;
  e.preventDefault();
  try { opened.opener = null; } catch (err) { /* cross-origin opener is already sealed */ }
  return true;
}

function lockPageScroll() {
  if (document.body.classList.contains("modal-open")) return;
  scrollLockY = window.scrollY || document.documentElement.scrollTop || 0;
  document.body.style.top = `-${scrollLockY}px`;
  document.body.classList.add("modal-open");
}

function unlockPageScroll() {
  document.body.classList.remove("modal-open");
  document.body.style.top = "";
  window.scrollTo(0, scrollLockY);
}

function rememberModalHistory(id, alreadyOpen) {
  const nav = window.history;
  try {
    if (!alreadyOpen) nav.pushState({ avcModal: id }, "");
    else if (nav.state && nav.state.avcModal) nav.replaceState({ avcModal: id }, "");
  } catch (err) {
    /* session history can throw in locked webviews; the close button still works */
  }
}

function syncHistoryOnClose() {
  const nav = window.history;
  if (!(nav.state && nav.state.avcModal)) return;
  modalPopLock += 1;
  const marker = nav.state.avcModal;
  try {
    nav.back();
  } catch (err) {
    modalPopLock = Math.max(0, modalPopLock - 1);
    return;
  }
  if (nav.state && nav.state.avcModal === marker) {
    modalPopLock = Math.max(0, modalPopLock - 1);
    try { nav.replaceState(null, ""); } catch (err) { /* leave the entry */ }
  }
}

function onPopState() {
  if (modalPopLock > 0) {
    modalPopLock -= 1;
    return;
  }
  if (modalOpen()) closeModals(true);
}

function resetSwipeGesture() {
  swipeToken += 1;
  swipeBusy = false;
  swipeDrag = null;
}

function cancelSpin() {
  spinToken += 1;
  spinning = false;
  clearTimeout(spinTimer);
  const lever = document.getElementById("lever");
  const again = document.getElementById("ticket-again");
  if (lever) {
    lever.classList.remove("pulled");
    lever.textContent = "ดึงคันโยก";
    lever.disabled = false;
  }
  if (again) again.disabled = false;
}

function openModal(id) {
  const alreadyOpen = modalOpen();
  cancelSpin();
  resetSwipeGesture();
  lastFocus = document.activeElement;
  document.querySelectorAll(".modal-root").forEach((m) => {
    m.classList.remove("open");
    m.hidden = true;
  });
  const root = document.getElementById(id);
  if (!root) {
    if (alreadyOpen) {
      unlockPageScroll();
      if (window.history.state && window.history.state.avcModal) syncHistoryOnClose();
    }
    return;
  }
  root.hidden = false;
  root.classList.add("open");
  const dialog = root.querySelector(".dialog");
  if (dialog) dialog.scrollTop = 0;
  lockPageScroll();
  rememberModalHistory(id, alreadyOpen);
  focusWithoutJump(root.querySelector(".icon-close"));
}

function closeModals(fromPop) {
  const open = modalOpen();
  if (!open) return;
  cancelSpin();
  resetSwipeGesture();
  document.querySelectorAll(".modal-root").forEach((m) => {
    m.classList.remove("open");
    m.hidden = true;
  });
  unlockPageScroll();
  if (!fromPop) syncHistoryOnClose();
  focusWithoutJump(lastFocus);
}

function spinPool() {
  const all = allShows();
  if (filterActive()) return all.filter(matches);
  const unwatched = all.filter((s) => entry(s.id).state === "unwatched");
  return unwatched.length ? unwatched : all;
}

function describePool(pool) {
  if (!pool.length) return "ไม่มีแผ่นให้สุ่มในชุดนี้ ลองล้างตัวกรอง";
  if (filterActive()) return `สุ่มจาก ${pool.length} แผ่นที่ตรงกับตัวกรอง`;
  const unwatched = allShows().filter((s) => entry(s.id).state === "unwatched");
  if (unwatched.length) return `สุ่มจาก ${pool.length} แผ่นที่ยังไม่ได้ดู`;
  return `ดูครบแล้ว สุ่มจากทั้งหมด ${pool.length} แผ่น`;
}

function renderReel(pool, index, isSpinning) {
  const n = pool.length;
  const at = (offset) => pool[(index + offset + n * 8) % n];
  document.getElementById("reel").classList.toggle("spinning", !!isSpinning);
  document.getElementById("reel-prev").textContent = at(-1).title;
  document.getElementById("reel-cur").textContent = at(0).title;
  document.getElementById("reel-next").textContent = at(1).title;
}

function resetTicket() {
  landedId = null;
  const ticket = document.getElementById("ticket");
  ticket.hidden = true;
  ticket.classList.remove("out");
  const btn = document.getElementById("ticket-watch");
  btn.disabled = false;
  btn.textContent = "เริ่มดูเรื่องนี้เลย (ตั้งเป็นกำลังดู)";
}

function openSlot() {
  openModal("modal-slot");
  const pool = spinPool();
  document.getElementById("pool-label").textContent = describePool(pool);
  document.getElementById("reel-status").textContent = "";
  resetTicket();
  const lever = document.getElementById("lever");
  lever.disabled = pool.length === 0;
  if (pool.length) renderReel(pool, 0, false);
  else {
    document.getElementById("reel-cur").textContent = "ไม่มีแผ่น";
    document.getElementById("reel-prev").textContent = "";
    document.getElementById("reel-next").textContent = "";
  }
}

function printTicket(show) {
  landedId = show.id;
  const e = entry(show.id);
  const when = new Date().toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const serial = String(1000 + Math.floor(Math.random() * 9000));
  const moods = (show.genres || []).join(" • ");
  document.getElementById("ticket-body").innerHTML = `
    <div class="ticket-top">
      <div>
        <p class="admit" lang="en">ADMIT ONE</p>
        <p class="admit-th">ตั๋วดูซีรีส์คืนนี้</p>
      </div>
      <p class="serial" lang="en">NO. ${serial}</p>
    </div>
    <p class="ticket-date">${esc(when)}</p>
    <div class="perfs"></div>
    <div class="ticket-feature">
      <div class="${coverFrameClass(show, "ticket-thumb")}" style="background:${coverCSS(show)}">
        ${coverInner(show)}
      </div>
      <div class="ticket-copy">
        <h3 class="ticket-title">${esc(show.title)}</h3>
        <p class="ticket-meta"><span class="pf-badge ${platformClass(show.platform)}">${esc(show.platform)}</span></p>
        <p class="ticket-line">${esc(moods)}</p>
        <p class="ticket-line">${esc(show.thaiSubs || "")}</p>
        <p class="ticket-line">${esc(show.episodes || "")}</p>
      </div>
    </div>
    <p class="ticket-pitch">${esc(show.notes || "")}</p>
    <p class="ticket-rule" lang="en">NO GHOSTS • NO JUMPSCARES</p>`;
  const trailer = document.getElementById("ticket-trailer");
  const appLink = document.getElementById("ticket-app");
  if (trailer) trailer.href = trailerUrl(show);
  if (appLink) appLink.href = platformUrl(show);
  const btn = document.getElementById("ticket-watch");
  btn.disabled = false;
  if (e.state === "watching") {
    btn.textContent = "กำลังดูเรื่องนี้อยู่";
    btn.disabled = true;
  } else if (e.state === "watched") btn.textContent = "ดูอีกรอบ (ตั้งเป็นกำลังดู)";
  else btn.textContent = "เริ่มดูเรื่องนี้เลย (ตั้งเป็นกำลังดู)";
  const ticket = document.getElementById("ticket");
  ticket.hidden = false;
  ticket.classList.remove("out");
  void ticket.offsetWidth;
  ticket.classList.add("out");
}

function spin() {
  if (spinning) return;
  const pool = spinPool();
  document.getElementById("pool-label").textContent = describePool(pool);
  if (!pool.length) return;
  spinning = true;
  const token = ++spinToken;
  resetTicket();
  const lever = document.getElementById("lever");
  const again = document.getElementById("ticket-again");
  lever.disabled = true;
  again.disabled = true;
  lever.classList.add("pulled");
  lever.textContent = "กำลังหมุนม้วน...";
  let winner = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && pool[winner].id === lastSpinId) winner = (winner + 1) % pool.length;
  const frames = 20 + Math.floor(Math.random() * 6);
  let i = 0;
  const finish = () => {
    spinning = false;
    lever.disabled = false;
    again.disabled = false;
    lever.classList.remove("pulled");
    lever.textContent = "ดึงคันโยก";
  };
  const run = () => {
    if (token !== spinToken) {
      spinning = false;
      return;
    }
    if (i >= frames) {
      renderReel(pool, winner, false);
      finish();
      lastSpinId = pool[winner].id;
      printTicket(pool[winner]);
      playClick("print");
      document.getElementById("reel-status").textContent = `สุ่มได้ ${pool[winner].title}`;
      return;
    }
    const index = Math.floor(Math.random() * pool.length);
    renderReel(pool, index, true);
    if (prefs.sound && i % 3 === 0) playClick("tick");
    const delay = 40 + (i / frames) ** 2.1 * 180;
    i += 1;
    spinTimer = setTimeout(run, delay);
  };
  run();
}

function ticketWatch() {
  if (!landedId) return;
  setStatus(landedId, "watching");
  const btn = document.getElementById("ticket-watch");
  btn.textContent = "ตั้งเป็นกำลังดูแล้ว ✓";
  btn.disabled = true;
  toast("ตั้งเป็นกำลังดูแล้ว");
  const card = shelf.querySelector(`[data-id="${cssAttr(landedId)}"]`);
  if (card) {
    card.classList.add("spotlight");
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => card.classList.remove("spotlight"), 2200);
  }
}

function fillSelect(id, values, selected) {
  const sel = document.getElementById(id);
  const list = values.slice();
  if (selected && !list.includes(selected)) list.push(selected);
  sel.innerHTML = list.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  if (selected && list.includes(selected)) sel.value = selected;
}

function renderGenreChecks(selected) {
  const picked = selected || [];
  const extra = picked.filter((g) => !genres.includes(g));
  const all = genres.concat(extra);
  document.getElementById("f-genres").innerHTML = all.map((g) => (
    `<label><input type="checkbox" value="${esc(g)}" ${picked.includes(g) ? "checked" : ""}> ${esc(g)}</label>`
  )).join("");
}

function openEditor(show) {
  openModal("modal-add");
  const heading = document.getElementById("editor-heading");
  const save = document.getElementById("editor-save");
  const del = document.getElementById("editor-delete");
  heading.textContent = show ? "แก้ไขแผ่น" : "เพิ่มแผ่นใหม่เข้าชั้น";
  save.textContent = show ? "บันทึกการแก้ไข" : "ใส่แผ่นขึ้นชั้น";
  del.hidden = !show;
  del.dataset.confirm = "";
  del.textContent = "ลบแผ่นนี้";
  document.getElementById("f-id").value = show ? show.id : "";
  document.getElementById("f-title").value = show ? show.title : "";
  document.getElementById("f-episodes").value = show ? (show.episodes || "") : "";
  document.getElementById("f-notes").value = show ? (show.notes || "") : "";
  const defaultStatus = priorities.find((p) => p.includes("Watchlist")) || priorities[0] || "";
  fillSelect("f-status", priorities, show ? show.status : defaultStatus);
  fillSelect("f-era", eras, show ? show.era : (eras[0] || ""));
  fillSelect("f-thai", thais, show ? show.thaiSubs : (thais[0] || ""));
  renderGenreChecks(show ? show.genres : []);
  const known = ["Netflix", "Disney+", "iQIYI"];
  const platform = document.getElementById("f-platform");
  const other = document.getElementById("f-platform-other");
  const wrap = document.getElementById("f-platform-other-wrap");
  if (show && !known.includes(show.platform)) {
    platform.value = "อื่นๆ";
    other.value = show.platform;
    wrap.hidden = false;
  } else {
    platform.value = show ? show.platform : "Netflix";
    other.value = "";
    wrap.hidden = true;
  }
  focusWithoutJump(document.getElementById("f-title"));
}

function saveCustom(ev) {
  ev.preventDefault();
  const title = document.getElementById("f-title").value.trim();
  if (!title) {
    toast("ใส่ชื่อเรื่องก่อน");
    return;
  }
  let platform = document.getElementById("f-platform").value;
  if (platform === "อื่นๆ") {
    platform = document.getElementById("f-platform-other").value.trim();
    if (!platform) {
      toast("ใส่ชื่อแพลตฟอร์ม");
      return;
    }
  }
  const picked = [...document.querySelectorAll("#f-genres input:checked")].map((i) => i.value);
  let id = document.getElementById("f-id").value;
  if (!id) id = `custom-${Date.now().toString(36)}`;
  if (catalog.some((s) => s.id === id)) id = `custom-${Date.now().toString(36)}`;
  const existing = customShows.find((s) => s.id === id);
  const show = {
    id,
    title,
    status: document.getElementById("f-status").value,
    platform,
    genres: picked,
    thaiSubs: document.getElementById("f-thai").value,
    era: document.getElementById("f-era").value,
    episodes: document.getElementById("f-episodes").value.trim(),
    notes: document.getElementById("f-notes").value.trim(),
    custom: true,
  };
  if (existing && existing.posterUrl) show.posterUrl = existing.posterUrl;
  const idx = customShows.findIndex((s) => s.id === id);
  if (idx >= 0) customShows[idx] = show;
  else customShows.unshift(show);
  persist();
  closeModals();
  renderShelf();
  updateVip();
  toast(idx >= 0 ? "อัปเดตแผ่นแล้ว" : "เพิ่มแผ่นเข้าชั้นแล้ว");
  const card = shelf.querySelector(`[data-id="${cssAttr(id)}"]`);
  if (card) {
    card.classList.add("spotlight");
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function removeCustom(id) {
  customShows = customShows.filter((s) => s.id !== id);
  delete progress[id];
  rentalBag = rentalBag.filter((x) => x !== id);
  persist();
  renderShelf();
  updateVip();
  toast("เอาแผ่นออกจากชั้นแล้ว");
}

function confirmDelete(btn, id) {
  if (btn.dataset.confirm !== "1") {
    btn.dataset.confirm = "1";
    btn.textContent = "ยืนยันลบ";
    setTimeout(() => {
      if (btn.isConnected && btn.dataset.confirm === "1") {
        btn.dataset.confirm = "";
        btn.textContent = "ลบ";
      }
    }, 2400);
    return;
  }
  removeCustom(id);
}

function editorDelete() {
  const id = document.getElementById("f-id").value;
  if (!id) return;
  const btn = document.getElementById("editor-delete");
  if (btn.dataset.confirm !== "1") {
    btn.dataset.confirm = "1";
    btn.textContent = "ยืนยันลบแผ่นนี้";
    return;
  }
  removeCustom(id);
  closeModals();
}

function exportPayload() {
  return {
    app: "aims-video-club",
    version: 2,
    exportedAt: new Date().toISOString(),
    progress,
    customShows,
    prefs,
    rentalBag,
  };
}

function downloadBackup() {
  const text = JSON.stringify(exportPayload(), null, 2);
  const blob = new Blob([text], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "aims-video-club-backup.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast("ดาวน์โหลดไฟล์สำรองแล้ว");
}

async function copyBackup() {
  const text = JSON.stringify(exportPayload(), null, 2);
  const box = document.getElementById("backup-box");
  box.value = text;
  try {
    await navigator.clipboard.writeText(text);
    toast("คัดลอก JSON แล้ว");
  } catch (err) {
    box.focus();
    box.select();
    toast("คัดลอกอัตโนมัติไม่ได้ เลือกข้อความในช่องแล้วคัดลอกเอง");
  }
}

function applyImport(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    toast("JSON ไม่ถูกต้อง");
    return;
  }
  if (Array.isArray(data.shows) && !data.progress && !data.customShows) {
    toast("ไฟล์นี้เป็นคลังซีรีส์ ไม่ใช่ไฟล์สำรอง");
    return;
  }
  if (!data.progress && !data.customShows) {
    toast("ไม่พบข้อมูลสำรองในไฟล์นี้");
    return;
  }
  if (data.progress) progress = sanitizeProgress(data.progress);
  if (Array.isArray(data.customShows)) {
    const ids = new Set(catalog.map((s) => s.id));
    customShows = data.customShows.map(sanitizeShow).filter((s) => s && !ids.has(s.id));
  }
  if (data.prefs && typeof data.prefs === "object") {
    prefs.sound = !!data.prefs.sound;
    prefs.dim = !!data.prefs.dim;
    prefs.view = data.prefs.view === "tickets" ? "tickets" : "shelf";
    if (typeof data.prefs.memberName === "string") prefs.memberName = cleanMemberName(data.prefs.memberName);
    if (typeof data.prefs.theme === "string") prefs.theme = sanitizeTheme(data.prefs.theme);
    applyPrefsToUI();
    renderMemberName();
  }
  rentalBag = sanitizeBag(data.rentalBag).filter((id) => findShow(id));
  persist();
  renderShelf();
  updateVip();
  toast("นำเข้าข้อมูลแล้ว");
}

function importFromBox() {
  const raw = document.getElementById("backup-box").value.trim();
  if (!raw) {
    toast("วาง JSON ในช่องก่อน");
    return;
  }
  try {
    applyImport(JSON.parse(raw));
  } catch (err) {
    toast("JSON ไม่ถูกต้อง");
  }
}

function wipeData() {
  const btn = document.getElementById("wipe");
  if (btn.dataset.confirm !== "1") {
    btn.dataset.confirm = "1";
    btn.textContent = "ยืนยันล้างข้อมูลในเครื่อง";
    setTimeout(() => {
      if (btn.dataset.confirm === "1") {
        btn.dataset.confirm = "";
        btn.textContent = "ล้างข้อมูลในเครื่องนี้";
      }
    }, 2800);
    return;
  }
  progress = {};
  customShows = [];
  rentalBag = [];
  staffKey = "";
  persist();
  btn.dataset.confirm = "";
  btn.textContent = "ล้างข้อมูลในเครื่องนี้";
  renderShelf();
  updateVip();
  toast("ล้างข้อมูลในเครื่องแล้ว");
}

function listBlock(title, items) {
  const lis = (items || []).map((t) => `<li>${esc(t)}</li>`).join("");
  return `<section class="fame-block"><h3>${esc(title)} <span>${(items || []).length}</span></h3><ul class="fame-list">${lis}</ul></section>`;
}

function renderFame() {
  const h = history || {};
  const rules = (h.notForHer || []).map((t) => `<li>${esc(t)}</li>`).join("");
  document.getElementById("fame-body").innerHTML = [
    `<p class="taste">${esc(h.taste || "")}</p>`,
    `<section class="fame-block rules"><h3>กฎเหล็กของร้าน</h3><ul class="fame-list rule-list">${rules}</ul></section>`,
    listBlock("ดูจบแล้ว • ตำนานในใจ", h.watched || []),
    listBlock("กำลังดูบน Netflix", h.watchingNetflix || []),
    listBlock("กำลังดูบน Disney+", h.watchingDisneyPlus || []),
    listBlock("ซีรีส์จีนในดวงใจ", h.favoriteChinese || []),
  ].join("");
}

function formatDate(iso) {
  const parts = String(iso).split("-");
  if (parts.length !== 3) return String(iso);
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function tickClock() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  document.getElementById("clock").textContent = `${hh}:${mm}`;
}

function startNowShowing() {
  const picks = catalog.filter((s) => String(s.status).includes("น่าดูมาก"));
  const title = document.getElementById("now-title");
  if (!picks.length) {
    title.textContent = `${catalog.length} TITLES`;
    return;
  }
  let i = 0;
  const show = () => {
    title.textContent = picks[i % picks.length].title;
    i += 1;
  };
  show();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  setInterval(() => {
    if (!document.hidden) show();
  }, 4200);
}

function bindVipTilt() {
  const card = document.getElementById("vip-card");
  card.addEventListener("pointermove", (e) => {
    if (window.matchMedia("(pointer: coarse)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `rotateY(${(x * 8).toFixed(2)}deg) rotateX(${(-y * 8).toFixed(2)}deg)`;
  });
  card.addEventListener("pointerleave", () => {
    card.style.transform = "";
  });
}

function renderMemberName() {
  const line = document.getElementById("member-line");
  if (!line) return;
  line.innerHTML = `สมาชิก <strong id="member-name">${esc(memberName())}</strong> <button type="button" class="vip-edit" data-action="edit-member" aria-label="แก้ไขชื่อ">✏️ แก้ไขชื่อ</button>`;
}

function editMember() {
  const line = document.getElementById("member-line");
  if (!line) return;
  line.innerHTML = `สมาชิก <input id="member-input" class="vip-name-input" type="text" maxlength="24" value="${esc(memberName())}" aria-label="ชื่อสมาชิก" enterkeyhint="done" autocomplete="nickname"> <button type="button" class="vip-edit" data-action="save-member">บันทึก</button> <button type="button" class="vip-edit vip-edit-ghost" data-action="cancel-member">ยกเลิก</button>`;
  const input = document.getElementById("member-input");
  if (!input) return;
  try { input.focus({ preventScroll: true }); } catch (err) { input.focus(); }
  input.select();
}

function saveMember() {
  const input = document.getElementById("member-input");
  if (!input) return;
  prefs.memberName = cleanMemberName(input.value);
  persist();
  renderMemberName();
  toast("บันทึกชื่อบนบัตรแล้ว");
}

function copyTextFallback(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.left = "0";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (err) {
    ok = false;
  }
  ta.remove();
  return ok;
}

async function shareClub() {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(CLUB_URL);
      toast(SHARE_TOAST);
      return;
    }
  } catch (err) {
    /* try the older copy path below */
  }
  if (copyTextFallback(CLUB_URL)) toast(SHARE_TOAST);
  else toast("คัดลอกไม่สำเร็จ ลิงก์คลับคือ aimclinton.github.io/series-watchlist");
}

function onPosterError(e) {
  const img = e.target;
  if (!img || !img.classList || !img.classList.contains("poster-img")) return;
  if (img.dataset.broken === "1") return;
  img.dataset.broken = "1";
  img.classList.add("is-broken");
  const frame = img.closest(".poster, .ticket-thumb");
  if (!frame) return;
  frame.classList.remove("has-photo", "is-loaded");
  frame.classList.add("is-fallback");
  if (!frame.querySelector(".vhs-mark")) {
    const mark = document.createElement("span");
    mark.className = "vhs-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "VHS";
    const gloss = frame.querySelector(".gloss");
    frame.insertBefore(mark, gloss || null);
  }
}

function onPosterLoad(e) {
  const img = e.target;
  if (!img || !img.classList || !img.classList.contains("poster-img")) return;
  if (img.dataset.broken === "1") return;
  const frame = img.closest(".poster, .ticket-thumb");
  if (frame) frame.classList.add("is-loaded");
}

function hasGenre(show, names) {
  const genresOfShow = show.genres || [];
  return names.some((name) => genresOfShow.includes(name));
}

function episodeTotal(show) {
  const nums = [];
  const re = /(\d+)\s*ตอน/g;
  const text = String(show.episodes || "");
  let match = re.exec(text);
  while (match) {
    nums.push(Number(match[1]));
    match = re.exec(text);
  }
  if (!nums.length) return 0;
  return Math.max.apply(null, nums);
}

function moodHit(show) {
  if (entry(show.id).state !== "unwatched") return false;
  if (filters.mood === "laugh") return hasGenre(show, ["ตลกปั่นๆ", "ซิตคอม"]);
  if (filters.mood === "brain") return hasGenre(show, ["สืบสวน-หักมุม", "ทนาย-ชิงไหวชิงพริบ"]);
  if (filters.mood === "anime") return hasGenre(show, ["อนิเมะ"]);
  if (filters.mood === "marathon") {
    return String(show.status).includes("น่าดูมาก") || hasGenre(show, ["ดราม่าเข้มข้น", "แอ็กชัน", "การเมือง-ย้อนยุค"]);
  }
  if (filters.mood === "bite") {
    if (hasGenre(show, ["ซิตคอม", "อนิเมะ"])) return true;
    if (!hasGenre(show, ["ตลกปั่นๆ"])) return false;
    const mins = String(show.episodes || "").match(/(\d+)\s*นาที/);
    const shortMins = !!(mins && Number(mins[1]) <= 30);
    const total = episodeTotal(show);
    return shortMins || (total > 0 && total <= 16);
  }
  return false;
}

function applyMood(id) {
  if (!MOOD_LABEL[id]) return;
  if (filters.mood === id) {
    clearFilters();
    return;
  }
  filters.q = "";
  filters.watch = "unwatched";
  filters.platforms.clear();
  filters.priorities.clear();
  filters.eras.clear();
  filters.thai.clear();
  filters.genres.clear();
  filters.mood = id;
  const search = document.getElementById("search");
  if (search) search.value = "";
  document.querySelectorAll("[data-filter]").forEach((b) => {
    const on = b.dataset.filter === "watch" && b.dataset.value === "unwatched";
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  syncMoodPills();
  renderShelf();
  const count = document.getElementById("match-count");
  if (count) count.scrollIntoView({ behavior: "smooth", block: "center" });
}

function cleanSearchTitle(show) {
  const title = String(show.title || "").replace(/\s+/g, " ").trim();
  const wrapped = title.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (!wrapped) return title;
  const outer = wrapped[1].trim();
  const inner = wrapped[2].trim();
  const thai = /[\u0E00-\u0E7F]/;
  if (outer && !thai.test(outer)) return outer;
  if (inner && !thai.test(inner)) return inner;
  return outer || title;
}

function trailerUrl(show) {
  const q = `${cleanSearchTitle(show)} official trailer`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

function platformUrl(show) {
  const title = cleanSearchTitle(show);
  const q = encodeURIComponent(title);
  if (show.platform === "Netflix") return `https://www.netflix.com/search?q=${q}`;
  if (show.platform === "Disney+") return `https://www.hotstar.com/th/explore?search_query=${q}`;
  if (show.platform === "iQIYI") return `https://www.iq.com/search?query=${q}`;
  return `https://www.google.com/search?q=${encodeURIComponent(`${title} ${show.platform || ""}`.trim())}`;
}

function quickRow(show, e) {
  const inBag = rentalBag.includes(show.id);
  const ready = e.state !== "unwatched" || e.rating > 0;
  return `<div class="quick-row">
    <a class="mini-link" href="${esc(trailerUrl(show))}" target="_blank" rel="noopener noreferrer">▶ ตัวอย่าง</a>
    <a class="mini-link" href="${esc(platformUrl(show))}" target="_blank" rel="noopener noreferrer">📺 เปิดในแอป</a>
    <button type="button" class="mini-btn${ready ? " is-ready" : ""}" data-action="save-card" data-id="${esc(show.id)}">📸 การ์ดรีวิว</button>
    <button type="button" class="mini-btn${inBag ? " is-on" : ""}" data-action="bag-toggle" data-id="${esc(show.id)}" aria-pressed="${inBag ? "true" : "false"}">${inBag ? "✓ อยู่ในตะกร้า" : "📼 ใส่ตะกร้า"}</button>
  </div>`;
}

function episodeHTML(show, e) {
  if (e.state !== "watching") return "";
  const season = e.season || 1;
  const episode = e.episode || 1;
  return `<div class="ep-track">
    <p class="ep-now">คั่นไว้ SS ${season} • EP ${episode}</p>
    <label>SS <input type="number" min="1" max="99" inputmode="numeric" data-action="ep-season" data-id="${esc(show.id)}" value="${season}" aria-label="ซีซัน"></label>
    <label>EP <input type="number" min="1" max="999" inputmode="numeric" data-action="ep-episode" data-id="${esc(show.id)}" value="${episode}" aria-label="ตอน"></label>
    <button type="button" class="ep-step" data-action="ep-dec" data-id="${esc(show.id)}" aria-label="ลด 1 ตอน">-1</button>
    <button type="button" class="ep-step ep-inc" data-action="ep-inc" data-id="${esc(show.id)}">+1 ตอน</button>
  </div>`;
}

function readBookmark(id) {
  const saved = entry(id);
  let season = saved.season || 1;
  let episode = saved.episode || 1;
  const card = shelf.querySelector(`[data-id="${cssAttr(id)}"]`);
  if (!card) return { season, episode };
  const seasonInput = card.querySelector('[data-action="ep-season"]');
  const episodeInput = card.querySelector('[data-action="ep-episode"]');
  season = clampField(seasonInput && seasonInput.value, 1, 99, season);
  episode = clampField(episodeInput && episodeInput.value, 1, 999, episode);
  return { season, episode };
}

function clampField(value, min, max, fallback) {
  if (value == null || String(value).trim() === "") return fallback;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function paintBookmark(id, season, episode) {
  const card = shelf.querySelector(`[data-id="${cssAttr(id)}"]`);
  if (!card) return;
  const seasonInput = card.querySelector('[data-action="ep-season"]');
  const episodeInput = card.querySelector('[data-action="ep-episode"]');
  const label = card.querySelector(".ep-now");
  if (seasonInput) seasonInput.value = String(season);
  if (episodeInput) {
    episodeInput.value = String(episode);
    episodeInput.classList.remove("pop");
    void episodeInput.offsetWidth;
    episodeInput.classList.add("pop");
  }
  if (label) label.textContent = `คั่นไว้ SS ${season} • EP ${episode}`;
}

function setBookmark(id) {
  const cur = readBookmark(id);
  commit(id, { season: cur.season, episode: cur.episode });
  paintBookmark(id, cur.season, cur.episode);
}

function bumpEpisode(id, delta) {
  const cur = readBookmark(id);
  const episode = clampField(cur.episode + delta, 1, 999, 1);
  commit(id, { state: "watching", season: cur.season, episode });
  paintBookmark(id, cur.season, episode);
  playClick("tick");
}

function localDateKey(date) {
  const dt = date || new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function hashString(value) {
  let h = 2166136261;
  const text = String(value);
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickStaffShow() {
  if (!catalog.length) return null;
  const day = localDateKey();
  const curated = catalog.filter((s) => String(s.status).includes("น่าดูมาก") && entry(s.id).state === "unwatched");
  const pool = curated.length ? curated : catalog.filter((s) => entry(s.id).state === "unwatched");
  if (!pool.length) return null;
  const ranked = pool.slice().sort((a, b) => {
    const ha = hashString(`${day}|${a.id}`);
    const hb = hashString(`${day}|${b.id}`);
    return ha - hb || (a.id < b.id ? -1 : 1);
  });
  return ranked[0];
}

function renderStaffPick() {
  const root = document.getElementById("staff-pick");
  if (!root) return;
  const show = pickStaffShow();
  const day = localDateKey();
  const key = show ? `${day}|${show.id}|${rentalBag.includes(show.id) ? 1 : 0}|${entry(show.id).state}` : "none";
  if (key === staffKey && root.innerHTML) return;
  staffKey = key;
  if (!show) {
    root.hidden = true;
    root.innerHTML = "";
    return;
  }
  const parts = day.split("-");
  const pretty = `${parts[2]}/${parts[1]}/${parts[0]}`;
  const inBag = rentalBag.includes(show.id);
  const url = safePosterUrl(show.posterUrl);
  const thumb = `<span class="mono" aria-hidden="true">${esc(monogram(show.title))}</span>${url ? `<img class="poster-img" src="${esc(url)}" alt="" width="92" height="138">` : '<span class="vhs-mark" aria-hidden="true">VHS</span>'}`;
  root.hidden = false;
  root.innerHTML = `
    <p class="staff-kicker">🎞️ แผ่นแนะนำประจำวัน • ${pretty}</p>
    <div class="staff-body">
      <div class="${coverFrameClass(show, "staff-thumb")}" style="background:${coverCSS(show)}">${thumb}</div>
      <div class="staff-copy">
        <h3>${esc(show.title)}</h3>
        <p><span class="pf-badge ${platformClass(show.platform)}">${esc(show.platform)}</span></p>
        <p class="staff-pitch">${esc(show.notes || "แผ่นคัดของวันนี้ ไม่มีสปอยล์")}</p>
        <div class="staff-actions">
          <button type="button" class="btn" data-action="bag-toggle" data-id="${esc(show.id)}" aria-pressed="${inBag ? "true" : "false"}">${inBag ? "✓ อยู่ในตะกร้า" : "📼 ใส่ตะกร้า"}</button>
          <button type="button" class="btn btn-gold" data-action="staff-watch" data-id="${esc(show.id)}">▶ เริ่มดูเลย</button>
          <a class="btn" href="${esc(trailerUrl(show))}" target="_blank" rel="noopener noreferrer">ดูตัวอย่าง</a>
        </div>
      </div>
    </div>`;
}

function updateBagUI() {
  const n = rentalBag.length;
  const fab = document.getElementById("bag-fab");
  const desk = document.getElementById("open-bag");
  if (fab) {
    fab.hidden = n < 1;
    fab.textContent = `📼 ตะกร้าคืนนี้ (${n})`;
  }
  if (desk) desk.textContent = n ? `📼 ตะกร้าคืนนี้ (${n})` : "📼 ตะกร้าคืนนี้";
  document.body.classList.toggle("has-bag", n > 0);
}

function refreshBagButtons(id) {
  const inBag = rentalBag.includes(id);
  document.querySelectorAll(`[data-action="bag-toggle"][data-id="${cssAttr(id)}"]`).forEach((b) => {
    b.setAttribute("aria-pressed", inBag ? "true" : "false");
    b.textContent = inBag ? "✓ อยู่ในตะกร้า" : "📼 ใส่ตะกร้า";
    b.classList.toggle("is-on", inBag);
  });
}

function toggleBag(id) {
  if (!findShow(id)) return;
  if (rentalBag.includes(id)) removeFromBag(id);
  else addToBag(id);
}

function addToBag(id, opts) {
  const options = opts || {};
  if (!findShow(id) || rentalBag.includes(id)) return false;
  rentalBag.push(id);
  persist();
  if (options.fromSwipe) swipeAdded += 1;
  updateBagUI();
  refreshBagButtons(id);
  renderStaffPick();
  if (!document.getElementById("modal-bag").hidden) renderBag();
  if (!options.quiet) {
    toast("ใส่ตะกร้าคืนนี้แล้ว");
    playClick("tick");
  }
  return true;
}

function removeFromBag(id) {
  if (!rentalBag.includes(id)) return;
  rentalBag = rentalBag.filter((x) => x !== id);
  persist();
  updateBagUI();
  refreshBagButtons(id);
  renderStaffPick();
  if (!document.getElementById("modal-bag").hidden) renderBag();
  toast("เอาออกจากตะกร้าแล้ว");
}

function clearBag() {
  if (!rentalBag.length) {
    toast("ตะกร้าว่างอยู่");
    return;
  }
  rentalBag = [];
  persist();
  staffKey = "";
  updateBagUI();
  renderShelf();
  renderBag();
  toast("ล้างตะกร้าแล้ว");
}

function renderBag() {
  const body = document.getElementById("bag-body");
  if (!body) return;
  if (!rentalBag.length) {
    body.innerHTML = '<p class="dialog-copy">ตะกร้ายังว่าง หยิบแผ่นจากชั้นวางหรือโหมดปัดเลือกได้เลย</p>';
    return;
  }
  body.innerHTML = rentalBag.map((id, index) => {
    const show = findShow(id);
    if (!show) return "";
    const state = entry(id).state;
    const stateLabel = state === "watching" ? "กำลังดู" : state === "watched" ? "ดูจบแล้ว" : "ยังไม่ได้ดู";
    return `<article class="bag-row">
      <p class="bag-title"><span class="bag-index">${index + 1}</span> ${esc(show.title)}</p>
      <p class="bag-meta">${esc(show.platform)} • ${stateLabel}</p>
      <div class="bag-actions">
        <button type="button" class="btn btn-gold" data-action="bag-watch" data-id="${esc(id)}">เริ่มดู (ตั้งเป็นกำลังดู)</button>
        <button type="button" class="btn" data-action="bag-remove" data-id="${esc(id)}">ลบออก</button>
      </div>
    </article>`;
  }).join("");
}

function openBag() {
  openModal("modal-bag");
  renderBag();
}

function bagWatch(id) {
  setStatus(id, "watching");
  if (!document.getElementById("modal-bag").hidden) renderBag();
}

function spinFromBag() {
  const ids = rentalBag.filter((id) => findShow(id));
  if (!ids.length) {
    toast("ตะกร้าว่างอยู่");
    return;
  }
  const id = ids[Math.floor(Math.random() * ids.length)];
  const show = findShow(id);
  openModal("modal-slot");
  document.getElementById("pool-label").textContent = `สุ่มจากตะกร้าคืนนี้ ${ids.length} แผ่น`;
  document.getElementById("reel-prev").textContent = "";
  document.getElementById("reel-next").textContent = "";
  document.getElementById("reel-cur").textContent = show.title;
  document.getElementById("reel").classList.remove("spinning");
  resetTicket();
  printTicket(show);
  playClick("print");
  document.getElementById("reel-status").textContent = `สุ่มได้ ${show.title}`;
}

function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function swipePool() {
  const all = allShows();
  const base = filterActive() ? all.filter(matches) : all;
  return base.filter((s) => entry(s.id).state === "unwatched");
}

function swipeCardHTML(show, index) {
  const url = safePosterUrl(show.posterUrl);
  const img = url ? `<img class="poster-img" src="${esc(url)}" alt="" draggable="false">` : "";
  const cls = index === 0 ? "swipe-card top" : "swipe-card back";
  return `<article class="${cls}" data-id="${esc(show.id)}" style="background:${coverCSS(show)}">
    ${img}
    <span class="swipe-hint yes">ใส่ตะกร้า</span>
    <span class="swipe-hint no">ข้าม</span>
    <div class="swipe-shade">
      <span class="pf-badge ${platformClass(show.platform)}">${esc(show.platform)}</span>
      <h3>${esc(show.title)}</h3>
      <p>${esc((show.genres || []).slice(0, 3).join(" • "))}</p>
    </div>
  </article>`;
}

function bindSwipeCard(card) {
  const start = (e) => {
    const swipeRoot = document.getElementById("modal-swipe");
    if (!swipeRoot || swipeRoot.hidden) return;
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest("button, a, .icon-close, .sheet-bar, .sheet-foot")) return;
    swipeDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    try { card.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
    card.style.transition = "none";
  };
  const move = (e) => {
    if (!swipeDrag || swipeDrag.id !== e.pointerId) return;
    swipeDrag.dx = e.clientX - swipeDrag.x;
    swipeDrag.dy = e.clientY - swipeDrag.y;
    const rot = Math.max(-16, Math.min(16, swipeDrag.dx / 14));
    card.style.transform = `translate(${swipeDrag.dx}px, ${swipeDrag.dy * 0.35}px) rotate(${rot}deg)`;
    card.classList.toggle("show-yes", swipeDrag.dx > 36);
    card.classList.toggle("show-no", swipeDrag.dx < -36);
  };
  const end = (e) => {
    if (!swipeDrag || swipeDrag.id !== e.pointerId) return;
    const dx = swipeDrag.dx;
    swipeDrag = null;
    try { card.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    if (!card.isConnected) return;
    if (dx > 88) actSwipe("bag");
    else if (dx < -88) actSwipe("skip");
    else {
      card.style.transition = "transform .2s ease";
      card.style.transform = "";
      card.classList.remove("show-yes", "show-no");
    }
  };
  card.addEventListener("pointerdown", start);
  card.addEventListener("pointermove", move);
  card.addEventListener("pointerup", end);
  card.addEventListener("pointercancel", end);
}

function renderSwipe() {
  const stage = document.getElementById("swipe-stage");
  const label = document.getElementById("swipe-count");
  if (!stage || !label) return;
  const left = swipeDeck.length;
  label.textContent = left
    ? `เหลือ ${left} แผ่น • ใส่ตะกร้าแล้ว ${swipeAdded} เรื่อง`
    : `ครบชุดนี้แล้ว • ใส่ตะกร้าแล้ว ${swipeAdded} เรื่อง`;
  if (!left) {
    const msg = filterActive() ? "ไม่มีแผ่นที่ยังไม่ได้ดูในชุดตัวกรองนี้" : "ไม่มีแผ่นที่ยังไม่ได้ดูแล้ว";
    stage.innerHTML = `<div class="swipe-empty"><p>${msg}</p><button type="button" class="btn btn-gold" data-action="open-bag">เปิดตะกร้าคืนนี้</button></div>`;
    return;
  }
  const cards = swipeDeck.slice(0, 2);
  const back = cards[1] ? swipeCardHTML(cards[1], 1) : "";
  stage.innerHTML = `${back}${swipeCardHTML(cards[0], 0)}`;
  const top = stage.querySelector(".swipe-card.top");
  if (top) bindSwipeCard(top);
}

function openSwipe() {
  swipeDeck = shuffle(swipePool());
  swipeAdded = 0;
  swipeBusy = false;
  swipeDrag = null;
  openModal("modal-swipe");
  renderSwipe();
}

function actSwipe(action) {
  if (swipeBusy || !swipeDeck.length) return;
  const show = swipeDeck[0];
  const token = swipeToken;
  const card = document.querySelector("#swipe-stage .swipe-card.top");
  swipeBusy = true;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (card && !reduce) {
    card.style.transition = "transform .26s ease, opacity .26s ease";
    if (action === "skip") card.style.transform = "translateX(-120%) rotate(-16deg)";
    else if (action === "bag") card.style.transform = "translateX(120%) rotate(16deg)";
    else card.style.transform = "translateY(-110%) rotate(-4deg)";
    card.style.opacity = "0";
  }
  window.setTimeout(() => {
    swipeBusy = false;
    if (token !== swipeToken) return;
    swipeDeck.shift();
    if (action === "bag") addToBag(show.id, { quiet: true, fromSwipe: true });
    if (action === "watch") setStatus(show.id, "watching");
    renderSwipe();
    updateBagUI();
  }, card && !reduce ? 240 : 0);
}

function badgeStats() {
  const counts = tally();
  const watchedShows = catalog.filter((s) => entry(s.id).state === "watched");
  return {
    watched: counts.watched,
    rated: counts.rated,
    genreCount(names) {
      return watchedShows.filter((show) => hasGenre(show, names)).length;
    },
  };
}

function unlockedBadges() {
  const stats = badgeStats();
  return BADGES.filter((badge) => badge.test(stats));
}

function checkBadges() {
  const list = unlockedBadges();
  const pill = document.getElementById("badge-pill");
  if (pill) pill.textContent = `🏅 ${list.length} / ${BADGES.length} เหรียญ`;
  if (!badgesReady || !badgeSeen) return;
  const fresh = list.filter((badge) => !badgeSeen.has(badge.id));
  if (fresh.length === 1) {
    toast(`ปลดล็อกเหรียญ ${fresh[0].icon} ${fresh[0].name}`);
    playClick("stamp");
  } else if (fresh.length > 1) {
    toast(`ปลดล็อก ${fresh.length} เหรียญ: ${fresh.map((badge) => `${badge.icon} ${badge.name}`).join(", ")}`);
    playClick("stamp");
  }
  badgeSeen = new Set(list.map((badge) => badge.id));
}

function primeBadges() {
  badgeSeen = new Set(unlockedBadges().map((badge) => badge.id));
  badgesReady = true;
}

function favoriteShows() {
  const rows = allShows().map((show) => ({ show, e: entry(show.id) }));
  const rated = rows.filter((row) => row.e.rating > 0).sort((a, b) => (
    b.e.rating - a.e.rating || (b.e.watchedAt || 0) - (a.e.watchedAt || 0) || a.show.title.localeCompare(b.show.title, "th")
  ));
  const watchedOnly = rows.filter((row) => row.e.state === "watched" && !row.e.rating).sort((a, b) => (
    (b.e.watchedAt || 0) - (a.e.watchedAt || 0) || a.show.title.localeCompare(b.show.title, "th")
  ));
  return rated.concat(watchedOnly).slice(0, 5);
}

function genreBreakdown() {
  const counts = new Map();
  catalog.forEach((show) => {
    if (entry(show.id).state !== "watched") return;
    (show.genres || []).forEach((genre) => counts.set(genre, (counts.get(genre) || 0) + 1));
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "th")).slice(0, 5);
}

function barRow(label, count, max, color) {
  const width = max ? Math.max(6, Math.round((count / max) * 100)) : 0;
  const fill = count ? width : 0;
  const style = color ? ` style="width:${fill}%;background:${color}"` : ` style="width:${fill}%"`;
  return `<div class="w-line"><div class="w-label"><span>${esc(label)}</span><strong>${count}</strong></div><div class="w-bar"><i${style}></i></div></div>`;
}

function renderWrapped() {
  const body = document.getElementById("wrapped-body");
  if (!body) return;
  const counts = tally();
  const rank = rankFor(counts.watched);
  const unlocked = unlockedBadges();
  const unlockedIds = new Set(unlocked.map((badge) => badge.id));
  const genres = genreBreakdown();
  const genreMax = genres.reduce((max, row) => Math.max(max, row[1]), 1);
  const platforms = [
    ["Netflix", 0, "#e50914"],
    ["Disney+", 0, "#1d4bff"],
    ["iQIYI", 0, "#0c9a68"],
  ];
  catalog.forEach((show) => {
    if (entry(show.id).state !== "watched") return;
    const row = platforms.find((item) => item[0] === show.platform);
    if (row) row[1] += 1;
  });
  const platformMax = platforms.reduce((max, row) => Math.max(max, row[1]), 1);
  const favs = favoriteShows();
  const avgText = counts.rated ? counts.avg.toFixed(1) : "-";
  const cheer = QUIPS[rank.name] || "ยินดีต้อนรับเข้าคลับ";
  const favHtml = favs.length ? favs.map((row, index) => {
    const url = safePosterUrl(row.show.posterUrl);
    const thumb = url
      ? `<img src="${esc(url)}" alt="">`
      : `<span class="fav-swatch" style="background:${coverCSS(row.show)}"></span>`;
    const stars = row.e.rating ? `${"★".repeat(row.e.rating)}${"☆".repeat(5 - row.e.rating)}` : "ดูจบแล้ว";
    return `<div class="fav-row">${thumb}<div class="fav-copy"><strong>${index + 1}. ${esc(row.show.title)}</strong><span>${stars}</span></div></div>`;
  }).join("") : '<p class="dialog-copy">ให้ดาวหรือดูจบ แล้วแผ่นโปรดจะขึ้นที่นี่</p>';
  const genreHtml = genres.length
    ? genres.map(([label, count]) => barRow(label, count, genreMax)).join("")
    : '<p class="dialog-copy">ดูจบเรื่องแรก แล้วแถบแนวจะโชว์ที่นี่</p>';
  const badgeCards = (list, locked) => list.map((badge) => (
    `<article class="badge-card${locked ? " is-locked" : ""}"><strong>${badge.icon} ${esc(badge.name)}</strong><span>${esc(badge.hint)}</span></article>`
  )).join("");
  const locked = BADGES.filter((badge) => !unlockedIds.has(badge.id));
  body.innerHTML = `
    <p class="wrapped-name">${esc(memberName())}</p>
    <p class="wrapped-rank">${esc(rank.name)}</p>
    <p class="wrapped-cheer">${esc(cheer)}</p>
    <div class="stat-grid">
      <div class="stat-box"><strong>${counts.watched} / ${counts.total}</strong><span>ดูจบแล้ว</span></div>
      <div class="stat-box"><strong>${counts.watching}</strong><span>กำลังดู</span></div>
      <div class="stat-box"><strong>${avgText}</strong><span>ดาวเฉลี่ย</span></div>
      <div class="stat-box"><strong>${unlocked.length} / ${BADGES.length}</strong><span>เหรียญตราสมาชิก</span></div>
    </div>
    <section class="wrapped-block"><h3>แนวที่ดูจบมากสุด</h3>${genreHtml}</section>
    <section class="wrapped-block"><h3>แพลตฟอร์มที่ดูจบ</h3>${platforms.map((row) => barRow(row[0], row[1], platformMax, row[2])).join("")}</section>
    <section class="wrapped-block"><h3>แผ่นโปรด 5 อันดับ</h3>${favHtml}</section>
    <section class="wrapped-block"><h3>เหรียญที่ปลดแล้ว</h3>${unlocked.length ? `<div class="badge-grid">${badgeCards(unlocked, false)}</div>` : '<p class="dialog-copy">ยังไม่มีเหรียญ ดูจบเรื่องแรกเพื่อรับลูกค้าหน้าใหม่</p>'}</section>
    <section class="wrapped-block"><h3>เหรียญที่ยังล็อก</h3>${locked.length ? `<div class="badge-grid">${badgeCards(locked, true)}</div>` : '<p class="dialog-copy">ครบทุกเหรียญแล้ว เจ้าของโรงหนังตัวจริง</p>'}</section>`;
}

function openWrapped() {
  openModal("modal-wrapped");
  renderWrapped();
}

function themePaint() {
  const cs = getComputedStyle(document.documentElement);
  const pick = (name, fallback) => {
    const value = (cs.getPropertyValue(name) || "").trim();
    return value || fallback;
  };
  return {
    ink: pick("--ink", "#07111f"),
    navy: pick("--navy", "#10182e"),
    gold: pick("--gold", "#f0c14b"),
    gold2: pick("--gold-2", "#ffe7a8"),
    blue: pick("--blue", "#4cc3ff"),
    text: pick("--text", "#eef3ff"),
    cream: pick("--cream", "#f6efe2"),
    muted: pick("--muted", "#c5d4ee"),
  };
}

function hexToRgba(hex, alpha) {
  const h = String(hex || "").replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return `rgba(255,255,255,${alpha})`;
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(ctx, text, max) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  if (!raw) return [];
  const words = raw.split(" ");
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const next = `${line} ${words[i]}`;
    if (ctx.measureText(next).width <= max) line = next;
    else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  const broken = [];
  lines.forEach((ln) => {
    if (ctx.measureText(ln).width <= max) {
      broken.push(ln);
      return;
    }
    let buf = "";
    for (const ch of ln) {
      const next = buf + ch;
      if (ctx.measureText(next).width <= max) buf = next;
      else {
        if (buf) broken.push(buf);
        buf = ch;
      }
    }
    if (buf) broken.push(buf);
  });
  return broken;
}

function drawStar(ctx, cx, cy, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? r : r * 0.42;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const ir = img.naturalWidth / img.naturalHeight;
  const r = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (ir > r) {
    sw = img.naturalHeight * r;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / r;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawStamp(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.3);
  ctx.strokeStyle = "rgba(176, 28, 42, .95)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(176, 28, 42, .95)";
  ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("ADMIT", 0, -2);
  ctx.fillText("ONE", 0, 20);
  ctx.restore();
}

function loadCorsImage(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 4500);
    img.crossOrigin = "anonymous";
    img.onload = () => {
      clearTimeout(timer);
      finish(img.naturalWidth ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("empty"));
      }, "image/png");
    } catch (err) {
      reject(err);
    }
  });
}

function drawCinemaCard(ctx, show, poster) {
  const c = themePaint();
  const w = 1080;
  const h = 1350;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, c.navy);
  bg.addColorStop(1, c.ink);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(540, 220, 40, 540, 360, 640);
  glow.addColorStop(0, hexToRgba(c.blue, 0.34));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(0,0,0,.45)";
  for (let y = 40; y < h - 24; y += 48) {
    roundRect(ctx, 24, y, 26, 16, 4);
    ctx.fill();
    roundRect(ctx, w - 50, y, 26, 16, 4);
    ctx.fill();
  }
  ctx.strokeStyle = c.gold;
  ctx.lineWidth = 6;
  roundRect(ctx, 72, 36, w - 144, h - 72, 28);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = c.gold;
  ctx.font = '400 72px "Bebas Neue", Impact, sans-serif';
  ctx.fillText("AIM'S VIDEO CLUB", w / 2, 118);
  ctx.fillStyle = c.gold2;
  ctx.font = '700 20px "Space Grotesk", sans-serif';
  ctx.fillText("ADMIT ONE   •   NOW SHOWING", w / 2, 156);

  const px = 300;
  const py = 186;
  const pw = 480;
  const ph = 620;
  roundRect(ctx, px - 8, py - 8, pw + 16, ph + 16, 22);
  ctx.fillStyle = c.gold;
  ctx.fill();
  ctx.save();
  roundRect(ctx, px, py, pw, ph, 16);
  ctx.clip();
  if (poster && poster.naturalWidth) drawCoverImage(ctx, poster, px, py, pw, ph);
  else {
    const panel = ctx.createLinearGradient(px, py, px + pw, py + ph);
    panel.addColorStop(0, c.navy);
    panel.addColorStop(1, c.ink);
    ctx.fillStyle = panel;
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.font = '400 240px "Bebas Neue", Impact, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(monogram(show.title), px + pw / 2, py + ph / 2 + 70);
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = '400 54px "Bebas Neue", Impact, sans-serif';
    ctx.fillText("VHS", px + pw / 2, py + ph - 48);
  }
  ctx.restore();

  const plat = String(show.platform || "");
  ctx.font = '700 22px "Space Grotesk", sans-serif';
  const platW = Math.min(240, Math.ceil(ctx.measureText(plat).width) + 36);
  roundRect(ctx, px + 16, py + 16, platW, 40, 20);
  ctx.fillStyle = show.platform === "Netflix" ? "#e50914" : show.platform === "Disney+" ? "#1d4bff" : show.platform === "iQIYI" ? "#0c9a68" : "#243044";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(plat, px + 16 + platW / 2, py + 44);
  drawStamp(ctx, px + pw - 36, py + 78);

  ctx.textAlign = "center";
  ctx.fillStyle = c.text;
  ctx.font = '700 40px "IBM Plex Sans Thai", sans-serif';
  const titleLines = wrapLines(ctx, show.title, 880).slice(0, 2);
  let ty = 868;
  titleLines.forEach((line) => {
    ctx.fillText(line, w / 2, ty);
    ty += 48;
  });
  const genreLine = (show.genres || []).slice(0, 4).join("   •   ");
  if (genreLine) {
    ctx.font = '600 22px "IBM Plex Sans Thai", sans-serif';
    ctx.fillStyle = c.gold2;
    const genreLines = wrapLines(ctx, genreLine, 880).slice(0, 2);
    genreLines.forEach((line) => {
      ctx.fillText(line, w / 2, ty);
      ty += 30;
    });
  }
  const rating = entry(show.id).rating || 0;
  const starY = ty + 16;
  for (let i = 0; i < 5; i += 1) {
    drawStar(ctx, w / 2 - 92 + i * 46, starY, 16, i < rating ? c.gold : "rgba(255,255,255,.28)");
  }
  ty = starY + 46;
  const personal = entry(show.id);
  const noteSource = (personal.note || show.notes || "ไม่มีสปอยล์ เปิดเครื่องแล้วนั่งให้สบาย").replace(/\s+/g, " ").trim();
  ctx.font = '500 24px "IBM Plex Sans Thai", sans-serif';
  ctx.fillStyle = c.cream;
  const noteLines = wrapLines(ctx, noteSource, 860).slice(0, 2);
  noteLines.forEach((line) => {
    ctx.fillText(line, w / 2, ty);
    ty += 34;
  });

  ctx.fillStyle = c.ink;
  for (let x = 110; x < w - 90; x += 28) {
    ctx.beginPath();
    ctx.arc(x, 1216, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = c.gold;
  ctx.font = '700 26px "Space Grotesk", sans-serif';
  ctx.fillText("AIM'S VIDEO CLUB  •  ADMIT ONE", w / 2, 1264);
  const when = new Date().toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
  ctx.fillStyle = c.text;
  ctx.font = '600 22px "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(`สมาชิก ${memberName()}  •  ${when}`, w / 2, 1304);
}

async function renderCardBlob(show, poster) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  drawCinemaCard(ctx, show, poster);
  return canvasToBlob(canvas);
}

async function saveTicketFor(show, btn) {
  if (!show) return;
  if (btn) btn.disabled = true;
  toast("กำลังวาดรูปตั๋ว...");
  try {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (err) { /* fallback font is fine */ }
    }
    const poster = await loadCorsImage(safePosterUrl(show.posterUrl));
    let blob = null;
    try {
      blob = await renderCardBlob(show, poster);
    } catch (err) {
      blob = null;
    }
    if (!blob) blob = await renderCardBlob(show, null);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "aims-video-club-ticket.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    playClick("print");
    toast("บันทึกรูปตั๋วแล้ว");
  } catch (err) {
    toast("บันทึกรูปไม่สำเร็จ ลองอีกครั้ง");
  } finally {
    if (btn) btn.disabled = false;
  }
}

function onClick(e) {
  const closer = e.target.closest("[data-close]");
  if (closer) {
    closeModals();
    return;
  }
  if (openExternalLink(e)) return;
  const btn = e.target.closest("button");
  if (!btn) return;
  if (btn.dataset.filter) {
    onFilter(btn);
    return;
  }
  const action = btn.dataset.action;
  if (!action) return;
  if (action === "clear-filters") clearFilters();
  else if (action === "open-slot") openSlot();
  else if (action === "open-add") openEditor(null);
  else if (action === "open-backup") openModal("modal-backup");
  else if (action === "open-fame") openModal("modal-fame");
  else if (action === "status") setStatus(btn.dataset.id, btn.dataset.state);
  else if (action === "rate") setRating(btn.dataset.id, Number(btn.dataset.star));
  else if (action === "edit") openEditor(findShow(btn.dataset.id));
  else if (action === "delete") confirmDelete(btn, btn.dataset.id);
  else if (action === "spin") spin();
  else if (action === "ticket-watch") ticketWatch();
  else if (action === "export") downloadBackup();
  else if (action === "copy-backup") copyBackup();
  else if (action === "import-text") importFromBox();
  else if (action === "wipe") wipeData();
  else if (action === "view-shelf") setView("shelf");
  else if (action === "view-list") setView("tickets");
  else if (action === "dim") toggleDim();
  else if (action === "sound") toggleSound();
  else if (action === "editor-delete") editorDelete();
  else if (action === "edit-member") editMember();
  else if (action === "save-member") saveMember();
  else if (action === "cancel-member") renderMemberName();
  else if (action === "share-club") shareClub();
  else if (action === "theme") setTheme(btn.dataset.theme);
  else if (action === "mood") applyMood(btn.dataset.mood);
  else if (action === "open-wrapped") openWrapped();
  else if (action === "open-swipe") openSwipe();
  else if (action === "open-bag") openBag();
  else if (action === "save-ticket") saveTicketFor(findShow(landedId), btn);
  else if (action === "save-card") saveTicketFor(findShow(btn.dataset.id), btn);
  else if (action === "bag-toggle") toggleBag(btn.dataset.id);
  else if (action === "bag-remove") removeFromBag(btn.dataset.id);
  else if (action === "bag-watch") bagWatch(btn.dataset.id);
  else if (action === "bag-clear") clearBag();
  else if (action === "bag-spin") spinFromBag();
  else if (action === "swipe-skip") actSwipe("skip");
  else if (action === "swipe-bag") actSwipe("bag");
  else if (action === "swipe-watch") actSwipe("watch");
  else if (action === "staff-watch") setStatus(btn.dataset.id, "watching");
  else if (action === "ep-inc") bumpEpisode(btn.dataset.id, 1);
  else if (action === "ep-dec") bumpEpisode(btn.dataset.id, -1);
}

async function boot() {
  try {
    const res = await fetch("./data/watchlist.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    catalog = Array.isArray(data.shows) ? data.shows : [];
    history = data.aimHistory || {};
    meta = data;
    const ids = new Set(catalog.map((s) => s.id));
    customShows = customShows.filter((s) => !ids.has(s.id));
    customShows.forEach((s) => ids.add(s.id));
    const bagBefore = rentalBag.length;
    rentalBag = rentalBag.filter((id) => ids.has(id));
    if (rentalBag.length !== bagBefore) persist();
    catalogIndex = new Map(catalog.map((s, i) => [s.id, i]));
    priorities = prefer(catalog.map((s) => s.status), ["น่าดูมาก", "อยู่ใน Watchlist", "ลองเปิดใจ", "พักไว้ก่อน"]);
    eras = prefer(catalog.map((s) => s.era), ["ของใหม่", "ยุคกลาง", "คลาสสิก"]);
    thais = prefer(catalog.map((s) => s.thaiSubs), ["พากย์ไทย", "มีซับไทย", "เช็กในแอป"]);
    const found = [];
    catalog.forEach((s) => {
      (s.genres || []).forEach((g) => {
        if (!found.includes(g)) found.push(g);
      });
    });
    genres = prefer(found, ["ตลกปั่นๆ", "ซิตคอม", "สืบสวน-หักมุม", "สายหมอ", "ทนาย-ชิงไหวชิงพริบ", "อนิเมะ", "ดราม่าเข้มข้น", "แอ็กชัน", "การเมือง-ย้อนยุค", "เกาหลี", "ญี่ปุ่น", "จีน", "ฝรั่ง"]);
    renderFilters();
    renderFame();
    renderTicks();
    updateVip();
    renderShelf();
    primeBadges();
    startNowShowing();
    if (data.updatedAt) {
      document.getElementById("foot-meta").textContent = `อัปเดตคลัง ${formatDate(data.updatedAt)} • ${catalog.length} เรื่อง`;
    }
    const desc = document.querySelector('meta[name="description"]');
    if (desc) {
      desc.setAttribute("content", `AIM'S VIDEO CLUB โรงหนังดึกและร้านเช่าซีรีส์ของเอม ${catalog.length} เรื่องไม่มีผี ไม่มีจัมพ์สแกร์ เช็กลิสต์เก็บในเครื่อง`);
    }
    const link = document.getElementById("notion-link");
    if (data.source && data.source.notionPage) {
      link.href = data.source.notionPage;
      link.hidden = false;
    }
  } catch (err) {
    console.error(err);
    shelf.innerHTML = '<p class="empty">เปิดคลังไม่สำเร็จ ลองรีเฟรชอีกครั้ง</p>';
    shelf.setAttribute("aria-busy", "false");
  }
}

function init() {
  if (window.history.state && window.history.state.avcModal) {
    try { window.history.replaceState(null, ""); } catch (err) { /* keep the restored entry */ }
  }
  window.addEventListener("popstate", onPopState);
  applyPrefsToUI();
  renderMemberName();
  document.addEventListener("error", onPosterError, true);
  document.addEventListener("load", onPosterLoad, true);
  tickClock();
  setInterval(tickClock, 10000);
  const details = document.getElementById("filter-details");
  details.open = window.matchMedia("(min-width: 801px)").matches;
  bindVipTilt();
  document.addEventListener("click", onClick);
  document.getElementById("search").addEventListener("input", (e) => {
    filters.q = e.target.value;
    renderShelf();
  });
  document.getElementById("sort").addEventListener("change", (e) => {
    filters.sort = e.target.value;
    renderShelf();
  });
  shelf.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.action === "note") setNote(t.dataset.id, t.value);
  });
  shelf.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.action === "ep-season" || t.dataset.action === "ep-episode") setBookmark(t.dataset.id);
  });
  document.getElementById("editor-form").addEventListener("submit", saveCustom);
  document.getElementById("f-platform").addEventListener("change", () => {
    const on = document.getElementById("f-platform").value === "อื่นๆ";
    document.getElementById("f-platform-other-wrap").hidden = !on;
    if (on) {
      const otherField = document.getElementById("f-platform-other");
      try { otherField.focus({ preventScroll: true }); } catch (err) { otherField.focus(); }
    }
  });
  document.getElementById("import-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        applyImport(JSON.parse(String(reader.result)));
      } catch (err) {
        toast("อ่านไฟล์ไม่สำเร็จ ตรวจว่าเป็น JSON");
      }
    };
    reader.readAsText(file);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && document.activeElement && document.activeElement.id === "member-input") {
      e.preventDefault();
      saveMember();
      return;
    }
    if (e.key === "Escape" && document.getElementById("member-input") && !modalOpen()) {
      renderMemberName();
      return;
    }
    if (e.key === "Escape" && modalOpen()) {
      closeModals();
      return;
    }
    if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (modalOpen()) return;
      e.preventDefault();
      document.getElementById("search").focus();
    }
  });
  boot();
}

init();
