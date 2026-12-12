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

const stored = loadJSON(KEY, {});
let progress = sanitizeProgress(stored.progress);
let customShows = Array.isArray(stored.customShows) ? stored.customShows.map(sanitizeShow).filter(Boolean) : [];
let prefs = { sound: false, dim: false, view: "shelf", memberName: "AIM" };
if (stored.prefs && typeof stored.prefs === "object") {
  prefs.sound = !!stored.prefs.sound;
  prefs.dim = !!stored.prefs.dim;
  prefs.view = stored.prefs.view === "tickets" ? "tickets" : "shelf";
  if (typeof stored.prefs.memberName === "string") prefs.memberName = cleanMemberName(stored.prefs.memberName);
}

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

const filters = {
  q: "",
  watch: "all",
  platforms: new Set(),
  priorities: new Set(),
  eras: new Set(),
  thai: new Set(),
  genres: new Set(),
  sort: "recommended",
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
    if (state === "unwatched" && !rating && !note.trim()) return;
    clean[String(id)] = { state, rating, note };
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
    localStorage.setItem(KEY, JSON.stringify({ progress, customShows, prefs }));
  } catch (err) {
    toast("บันทึกในเครื่องไม่สำเร็จ พื้นที่เก็บอาจเต็ม");
  }
}

function entry(id) {
  return progress[id] || { state: "unwatched", rating: 0, note: "" };
}

function commit(id, patch) {
  const next = Object.assign({}, entry(id), patch);
  next.note = String(next.note || "").slice(0, 280);
  next.rating = Math.max(0, Math.min(5, Math.round(Number(next.rating) || 0)));
  if (!["unwatched", "watching", "watched"].includes(next.state)) next.state = "unwatched";
  if (next.state === "unwatched" && !next.rating && !next.note.trim()) delete progress[id];
  else progress[id] = next;
  persist();
  return next;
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
  let n = 0;
  if (filters.q.trim()) n += 1;
  if (filters.watch !== "all") n += 1;
  n += filters.platforms.size + filters.priorities.size + filters.eras.size + filters.thai.size + filters.genres.size;
  return n;
}

function updateCount(shown) {
  const total = allShows().length;
  document.getElementById("match-count").textContent = `แสดง ${shown} จาก ${total} เรื่อง`;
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
        <div class="status-row" role="group" aria-label="สถานะการดู">
          ${statusBtn(show.id, "unwatched", "ยังไม่ได้ดู", e.state)}
          ${statusBtn(show.id, "watching", "กำลังดู", e.state)}
          ${statusBtn(show.id, "watched", "ดูจบแล้ว ✓", e.state)}
        </div>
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

function updateVip() {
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
  const total = catalog.length;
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
  let sum = 0;
  let n = 0;
  Object.keys(progress).forEach((id) => {
    const r = Number(progress[id].rating) || 0;
    if (r > 0) { sum += r; n += 1; }
  });
  const avg = document.getElementById("avg-line");
  if (!n) avg.hidden = true;
  else {
    avg.hidden = false;
    avg.textContent = `ดาวเฉลี่ย ${(sum / n).toFixed(1)} จาก ${n} เรื่องที่ให้ดาว`;
  }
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

function clearFilters() {
  filters.q = "";
  filters.watch = "all";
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
  renderShelf();
}

function onFilter(btn) {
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
  const prev = entry(id).state;
  commit(id, { state });
  const stamp = prev !== "watched" && state === "watched";
  if (stamp) playClick("stamp");
  updateVip();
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
}

function setNote(id, note) {
  commit(id, { note });
}

function syncSoundButton() {
  const b = document.getElementById("sound-toggle");
  b.setAttribute("aria-pressed", String(!!prefs.sound));
  b.textContent = prefs.sound ? "เสียง: เปิด" : "เสียง: ปิด";
}

function syncDimButton() {
  const b = document.getElementById("dimmer");
  b.setAttribute("aria-pressed", String(!!prefs.dim));
  b.textContent = prefs.dim ? "💡 เปิดไฟร้าน" : "🎬 โหมดปิดไฟโรงหนัง";
  const theme = document.querySelector('meta[name="theme-color"]');
  if (theme) theme.setAttribute("content", prefs.dim ? "#02030a" : "#070d1f");
}

function applyPrefsToUI() {
  document.documentElement.classList.toggle("lights-out", !!prefs.dim);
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
  cancelSpin();
  lastFocus = document.activeElement;
  document.querySelectorAll(".modal-root").forEach((m) => {
    m.classList.remove("open");
    m.hidden = true;
  });
  const root = document.getElementById(id);
  root.hidden = false;
  document.body.classList.add("modal-open");
  const focus = root.querySelector(".icon-close");
  if (focus) focus.focus();
}

function closeModals() {
  cancelSpin();
  document.querySelectorAll(".modal-root").forEach((m) => {
    m.classList.remove("open");
    m.hidden = true;
  });
  document.body.classList.remove("modal-open");
  if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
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
  document.getElementById("f-title").focus();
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
    version: 1,
    exportedAt: new Date().toISOString(),
    progress,
    customShows,
    prefs,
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
    applyPrefsToUI();
    renderMemberName();
  }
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
  input.focus();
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

function onClick(e) {
  const closer = e.target.closest("[data-close]");
  if (closer) {
    closeModals();
    return;
  }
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
  document.getElementById("editor-form").addEventListener("submit", saveCustom);
  document.getElementById("f-platform").addEventListener("change", () => {
    const on = document.getElementById("f-platform").value === "อื่นๆ";
    document.getElementById("f-platform-other-wrap").hidden = !on;
    if (on) document.getElementById("f-platform-other").focus();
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
