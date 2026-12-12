/* ================= هستهٔ برنامهٔ دیسیپلین ================= */
"use strict";

/* ---------- ابزارها ---------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function todayStr(offsetDays) {
  const d = new Date(Date.now() + (offsetDays || 0) * 86400000);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function fmtMin(m) {
  m = Math.round(Number(m) || 0);
  if (m >= 60) return faNum(Math.floor(m / 60)) + " ساعت و " + faNum(m % 60) + " دقیقه";
  return faNum(m) + " دقیقه";
}
function hmToMin(hm) {
  if (!hm) return 0;
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + (m || 0);
}
function pctClass(p) { return p >= 60 ? "percent-good" : p >= 35 ? "percent-mid" : "percent-bad"; }
function examScore(total, correct, wrong) {
  total = Math.max(Number(total) || 0, 0);
  const score = (Number(correct) || 0) - (Number(wrong) || 0) / 3;
  const percent = total > 0 ? (score / total) * 100 : 0;
  return { score: Math.round(score * 100) / 100, percent: Math.round(percent * 100) / 100 };
}

/* ---------- پل ارتباط با پایتون ---------- */
let __pyReadyResolve = null;
const __pyReady = new Promise(res => { __pyReadyResolve = res; });

// حالت فعلی پل — برای نمایش در بنر تشخیصی
window.__bridgeMode = "waiting"; // waiting | bridge | raw | mock | none

/* مسیر خام WebView2: مستقل از window.pywebview.api کار می‌کند.
   اگر تزریق pywebview نیمه‌کاره بماند (شیء api خالی)، از این مسیر استفاده می‌کنیم:
   پیام [نام‌تابع، پارامترها، id] مستقیم به پایتون می‌رود و پاسخ را خودمان poll می‌کنیم. */
function rawBridgeAvailable() {
  return !!(window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === "function");
}

function ensureRawScaffold() {
  // پاسخ پایتون در window.pywebview._returnValues[func][id] نوشته می‌شود؛
  // پس ساختارش را از قبل می‌سازیم تا نوشتنِ پاسخ هرگز شکست نخورد
  if (!window.pywebview) window.pywebview = { platform: "edgechromium", _returnValues: {} };
  if (!window.pywebview._returnValues) window.pywebview._returnValues = {};
}

function rawCall(name, args) {
  ensureRawScaffold();
  return new Promise((resolve, reject) => {
    const id = String(Math.random()).substring(2);
    if (!window.pywebview._returnValues[name]) window.pywebview._returnValues[name] = {};
    window.chrome.webview.postMessage([name, JSON.stringify(args || []), id]);
    const t0 = Date.now();
    const check = setInterval(() => {
      const rv = (window.pywebview._returnValues[name] || {})[id];
      if (rv) {
        clearInterval(check);
        delete window.pywebview._returnValues[name][id];
        if (rv.isError) {
          let msg = "raw-error";
          try { const p = JSON.parse(rv.value); msg = p.message || msg; } catch (e2) { /* noop */ }
          reject(new Error(msg));
        } else {
          try { resolve(JSON.parse(rv.value)); } catch (e2) { reject(e2); }
        }
      } else if (Date.now() - t0 > 15000) {
        clearInterval(check);
        reject(new Error("raw-timeout"));
      }
    }, 30);
  });
}

async function rawSafe(name, args) {
  try {
    window.__bridgeMode = "raw";
    return await rawCall(name, args);
  } catch (e) {
    console.error("RAW API error:", name, e);
    if (name !== "js_error") toast("خطا در اجرای عملیات: " + name, "danger");
    return { ok: false, error: "raw:" + name + ":" + ((e && e.message) || e) };
  }
}

async function api(name) {
  // هر فراخوانی سقف زمانی دارد تا اگر پاسخ پل هرگز نرسید، برنامه معلق نشود
  return Promise.race([
    apiCall(name, Array.prototype.slice.call(arguments, 1)),
    new Promise(res => setTimeout(() => res({ ok: false, error: "timeout:" + name }), 20000)),
  ]);
}

async function apiCall(name, args) {
  await __pyReady;
  const a = (window.pywebview && window.pywebview.api) || null;
  if (a && typeof a[name] === "function") {
    window.__bridgeMode = "bridge";
    try {
      return await a[name].apply(a, args);
    } catch (e) {
      console.error("API error:", name, e);
      // پل به خطا خورد — اگر کانال خام هست، از همان امتحان می‌کنیم
      if (rawBridgeAvailable()) return rawSafe(name, args);
      toast("خطا در اجرای عملیات: " + name, "danger");
      return { ok: false, error: String(e) };
    }
  }
  // متد روی api نبود — تزریق pywebview نیمه‌کاره مانده (api خالی) یا پل دیر می‌رسد
  if (rawBridgeAvailable()) return rawSafe(name, args);
  console.warn("API not found:", name);
  window.__bridgeMode = "none";
  return { ok: false, error: "api:" + name };
}

/* ---------- حالت سراسری ---------- */
const APP = {
  state: null,
  view: "dashboard",
  currentExam: null,     // آزمون در حال ویرایش در آزمون‌ساز
  noteLinks: [],
  schedDays: [],
  routineDraft: [],
  reportKind: "daily",
  progressSubject: null,
  takeState: null,       // حالت برگزاری آزمون
  targetCelebrated: false,
};

/* ---------- اسپلش ---------- */
function hideSplash() {
  const s = $("#splash");
  if (s) { s.classList.add("gone"); setTimeout(() => s.remove(), 700); }
}

/* ---------- بنر وضعیت ارتباط با هسته ---------- */
function showConnBanner(err) {
  const b = $("#conn-banner");
  if (!b) return;
  const e = $("#conn-err");
  if (e) {
    const plat = (window.pywebview && window.pywebview.platform) || (rawBridgeAvailable() ? "edgechromium" : "unknown");
    const apiOk = !!(window.pywebview && window.pywebview.api && typeof window.pywebview.api.get_state === "function");
    e.textContent = "mode=" + window.__bridgeMode + " · platform=" + plat + " · api=" + (apiOk ? "ready" : "empty") +
      (err ? " · " + String(err).slice(0, 140) : "");
  }
  b.hidden = false;
}
function hideConnBanner() {
  const b = $("#conn-banner");
  if (b) b.hidden = true;
}

/* ---------- توست ---------- */
function toast(msg, type, ms) {
  const box = document.createElement("div");
  box.className = "toast " + (type || "");
  box.textContent = msg;
  $("#toasts").appendChild(box);
  setTimeout(() => {
    box.classList.add("out");
    setTimeout(() => box.remove(), 400);
  }, ms || 4200);
}

/* ---------- کانفتی ---------- */
function confetti(count) {
  const canvas = $("#confetti");
  const ctx = canvas.getContext("2d");
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  const colors = ["#6d5af0", "#a855f7", "#38bdf8", "#34d399", "#fbbf24", "#f87171", "#f472b6"];
  const parts = [];
  for (let i = 0; i < (count || 170); i++) {
    parts.push({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.4,
      w: 6 + Math.random() * 8,
      h: 8 + Math.random() * 10,
      vy: 2 + Math.random() * 4.5,
      vx: -1.5 + Math.random() * 3,
      rot: Math.random() * Math.PI,
      vr: -0.15 + Math.random() * 0.3,
      c: colors[(Math.random() * colors.length) | 0],
      life: 0,
    });
  }
  const t0 = performance.now();
  (function frame(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const p of parts) {
      p.life = (now - t0) / 1000;
      p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.vy += 0.05;
      if (p.y < canvas.height + 30) alive++;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.globalAlpha = Math.max(0, 1 - p.life / 3.2);
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (alive > 0 && now - t0 < 3400) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  })(t0);
}

/* ---------- شمارش انیمیشنی اعداد ---------- */
function countUp(el, target, decimals) {
  if (!el) return;
  const from = Number(el.dataset.cur || 0);
  const t0 = performance.now();
  const dur = 750;
  function frame(now) {
    const k = Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - k, 3);
    const v = from + (target - from) * ease;
    el.textContent = faNum(v.toFixed(decimals == null ? 0 : decimals));
    if (k < 1) requestAnimationFrame(frame);
    else el.dataset.cur = target;
  }
  requestAnimationFrame(frame);
}

/* ---------- مودال ---------- */
function openModal(html) {
  closeModal();
  const back = document.createElement("div");
  back.className = "modal-back";
  back.innerHTML = '<div class="modal">' + html + "</div>";
  back.id = "modal-root-child";
  back.addEventListener("click", e => { if (e.target === back) closeModal(); });
  $("#modal-root").appendChild(back);
  return back;
}
function closeModal() {
  const m = $("#modal-root-child");
  if (m) m.remove();
}

/* ---------- تقویم جلالی ---------- */
const JMONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const WDAYS_FA = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه"];
function toJalali(dateObj) {
  const gy = dateObj.getFullYear(), gm = dateObj.getMonth() + 1, gd = dateObj.getDate();
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let jm, jd;
  if (days < 186) { jm = 1 + Math.floor(days / 31); jd = 1 + (days % 31); }
  else { jm = 7 + Math.floor((days - 186) / 30); jd = 1 + ((days - 186) % 30); }
  return { jy, jm, jd };
}
function jalaliString(ds) {
  try {
    const d = ds ? new Date(ds + "T00:00:00") : new Date();
    const j = toJalali(d);
    return faNum(j.jd) + " " + JMONTHS[j.jm - 1] + " " + faNum(j.jy);
  } catch (e) { return "—"; }
}

/* ---------- ناوبری ---------- */
const VIEW_TITLES = {
  dashboard: "داشبورد زنده", plan: "برنامه‌ریزی مطالعه", routine: "روتین روزانه",
  exams: "آزمون‌ها", builder: "آزمون‌ساز", progress: "پیشرفت مبحث‌ها",
  reports: "گزارش‌ها", notes: "کلاس‌های استریم", settings: "تنظیمات",
};
function switchView(id) {
  APP.view = id;
  $$(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.view === id));
  $$("section.view").forEach(v => v.classList.remove("active"));
  const el = $("#view-" + id);
  if (el) el.classList.add("active");
  $("#view-title").textContent = VIEW_TITLES[id] || id;
  $("#sidebar").classList.remove("open");
  $("#scrim").classList.remove("show");
  if (typeof VIEWS[id] === "function") VIEWS[id]();
}

/* ================= داشبورد ================= */
function goalPercent(st) {
  const target = Number((st.settings && st.settings.daily_target_minutes) || 360);
  return Math.min(100, Math.round((st.minutes / Math.max(target, 1)) * 100));
}

function renderDashboard(st) {
  const h = new Date().getHours();
  $("#hero-greet").textContent =
    h < 5 ? "شب‌بخیر، هنوز بیداری؟ 🌙" : h < 12 ? "صبح‌بخیر! ☀️" : h < 18 ? "عصر بخیر! 💪" : "شب بخیر! 🌆";
  $("#hero-date").textContent = st.fa_date + " — " + jalaliString(st.date);

  const partsLeft = st.remaining_count;
  const stats = [
    { ic: "⏱", val: st.minutes, lbl: "دقیقه مطالعه امروز", cls: "acc" },
    { ic: "✅", val: st.tests, lbl: "تست زدهٔ امروز", cls: "ok" },
    { ic: "📋", val: st.parts_done + " / " + st.parts_total, lbl: "پارت‌های انجام‌شده", cls: "" },
    { ic: "⏳", val: partsLeft, lbl: "پارت مانده", cls: partsLeft ? "warn" : "ok" },
    { ic: "📚", val: (st.remaining_subjects || []).length, lbl: "درس مانده", cls: partsLeft ? "warn" : "ok" },
    { ic: "📝", val: (st.exams || []).length + (st.attempts || []).length, lbl: "آزمون امروز", cls: "" },
  ];
  const grid = $("#stat-grid");
  if (grid.dataset.stamp !== String(st.minutes) + "-" + String(st.tests) + "-" + String(partsLeft) + "-" + st.parts_total) {
    grid.dataset.stamp = String(st.minutes) + "-" + String(st.tests) + "-" + String(partsLeft) + "-" + st.parts_total;
    grid.innerHTML = stats.map((s, i) => `
      <div class="stat-card" style="animation-delay:${i * 60}ms">
        <div class="ic-big">${s.ic}</div>
        <div class="num ${s.cls}">${esc(String(s.val))}</div>
        <div class="lbl">${s.lbl}</div>
      </div>`).join("");
  }

  // تایمر
  const tc = $("#timer-card");
  if (st.timer && !st.timer.fired) {
    const p = st.timer.plan || {};
    const total = st.timer.total || 1;
    const remaining = Math.max(0, st.timer.ends_at * 1000 - Date.now()) / 1000;
    const k = Math.max(0, Math.min(1, remaining / total));
    const C = 402.12;
    tc.classList.add("running");
    tc.innerHTML = `
      <h3 class="card-title">🔴 در حال مطالعه</h3>
      <div class="timer-wrap">
        <div class="ring-box">
          <svg width="150" height="150" viewBox="0 0 150 150">
            <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#a855f7"/>
            </linearGradient></defs>
            <circle class="ring-track" cx="75" cy="75" r="64"/>
            <circle class="ring-prog" id="ring-prog" cx="75" cy="75" r="64"
              stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - k)).toFixed(1)}"/>
          </svg>
          <div class="ring-center">
            <div>
              <div class="ring-time" id="ring-time">${ringTimeText(remaining)}</div>
              <div class="ring-label">زمان باقی‌مانده</div>
            </div>
          </div>
        </div>
        <div class="timer-info">
          <div class="timer-subject">${esc(p.subject || "")}</div>
          <div class="timer-topic">${esc(p.topic || "بدون توضیح")} · ${faNum(p.duration || 0)} دقیقه</div>
          <div class="row gap wrap">
            <button class="btn primary sm" onclick="openSessionModal('${p.id || ""}', null)">✅ پایان و ثبت گزارش</button>
            <button class="btn ghost sm" onclick="cancelPart()">لغو پارت</button>
          </div>
        </div>
      </div>`;
  } else if (st.timer && st.timer.fired) {
    tc.classList.add("running");
    tc.innerHTML = `<h3 class="card-title">⏰ تایم تمام شد!</h3>
      <p class="muted">فرم گزارش این پارت باز است — آن را تکمیل کن.</p>`;
  } else {
    tc.classList.remove("running");
    const next = (st.parts || []).find(p => p.status === "pending");
    tc.innerHTML = `
      <h3 class="card-title">💤 تایمری در جریان نیست</h3>
      ${next ? `<div class="plan-item" style="animation:none">
        <div class="pos-badge">${faNum(next.pos)}</div>
        <div class="plan-main">
          <div class="plan-subject">${esc(next.subject)}</div>
          <div class="plan-topic">${esc(next.topic || "بدون توضیح")} · ${faNum(next.duration)} دقیقه</div>
        </div>
        <button class="btn primary sm" onclick="startPart(${next.id})">▶ شروع</button>
      </div>
      <p class="muted small" style="margin-top:10px">پارت بعدی برنامهٔ امروز آماده است!</p>`
      : `<p class="muted">امروز پارتی در انتظار نیست. از تب «برنامه‌ریزی» یک پارت اضافه کن. 🎯</p>`}`;
  }

  // هدف روزانه
  const gp = goalPercent(st);
  $("#daily-goal").innerHTML = `
    <div class="row between" style="margin-bottom:8px">
      <b>${faNum(gp)}٪ هدف (${fmtMin((st.settings || {}).daily_target_minutes)})</b>
      <span class="muted small">${gp >= 100 ? "کامل شد! 🎉" : "ادامه بده! 🔥"}</span>
    </div>
    <div class="usage-bar"><span style="width:${gp}%"></span></div>
    <div class="apps-list" style="margin-top:12px">
      ${Object.entries(st.by_subject || {}).map(([k, v]) => `
        <div class="app-row"><span style="min-width:80px">${esc(k)}</span>
          <div class="bar"><span style="width:${Math.min(100, (v / Math.max(st.minutes, 1)) * 100)}%"></span></div>
          <span class="muted">${fmtMin(v)}</span></div>`).join("") ||
      '<span class="muted small">هنوز جلسه‌ای ثبت نشده است</span>'}
    </div>`;

  // پارت‌های امروز
  $("#dash-parts").innerHTML = (st.parts || []).map(p => `
    <div class="plan-item ${p.status}">
      <div class="pos-badge">${faNum(p.pos)}</div>
      <div class="plan-main">
        <div class="plan-subject">${esc(p.subject)}</div>
        <div class="plan-topic">${esc(p.topic || "بدون توضیح")}</div>
      </div>
      <span class="status-badge ${p.status}">${({ done: "انجام شد", running: "در حال اجرا", pending: "در انتظار", skipped: "رد شد" })[p.status] || p.status}</span>
    </div>`).join("") || '<p class="muted small">پارتی برای امروز برنامه‌ریزی نشده است.</p>';

  // اینترنت و رایانه
  const netMin = Math.round(st.net.minutes);
  const lim = st.net.limit || 60;
  const over = netMin > lim;
  const blocked = st.net_status && st.net_status.blocked;
  $("#dash-net").innerHTML = `
    <div class="row between wrap">
      <div><b>${faNum(netMin)} دقیقه</b> <span class="muted small">اتصال اینترنت امروز (${faNum(st.net.mb)} MB)</span></div>
      <span class="chip ${blocked ? "danger" : "ok"}">${blocked ? "🔒 اینترنت قطع است" : "🌐 متصل"}</span>
    </div>
    <div class="usage-bar"><span class="${over ? "over" : ""}" style="width:${Math.min(100, (netMin / lim) * 100)}%"></span></div>
    <div class="muted small" style="margin-top:6px">سقف روزانه: ${faNum(lim)} دقیقه ${over ? "— هشدار مصرف عبور کرده! ⚠️" : ""}</div>
    <div class="apps-list" style="margin-top:12px">
      ${(st.apps || []).slice(0, 6).map(a => `
        <div class="app-row"><span style="min-width:110px;direction:ltr">${esc(a.app)}</span>
          <div class="bar"><span style="width:${Math.min(100, (a.seconds / Math.max((st.apps[0] || {}).seconds, 1)) * 100)}%"></span></div>
          <span class="muted">${fmtMin(a.seconds / 60)}</span></div>`).join("") ||
      '<span class="muted small">استفاده از برنامه‌ها ثبت می‌شود…</span>'}
    </div>`;

  // آزمون‌های امروز
  const exRows = (st.exams || []).map(e => examRow(e, "manual"))
    .concat((st.attempts || []).map(a => examRow(a, "attempt")));
  $("#dash-exams").innerHTML = exRows.join("") ||
    '<p class="muted small">امروز آزمونی ثبت نشده است. از تب «آزمون‌ها» نتیجه را ثبت کن.</p>';
}

function ringTimeText(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

function examRow(e, source) {
  const title = source === "attempt" ? (e.exam_title || "آزمون‌ساز") : (e.kind === "comprehensive" ? "آزمون جامع" : (e.subject || "تک‌درس"));
  return `<div class="exam-item">
    <div class="percent-badge ${pctClass(e.percent)}">${faNum(e.percent)}٪</div>
    <div class="exam-main">
      <div class="plan-subject">${esc(title)}</div>
      <div class="plan-topic">${esc(e.topic || e.subject || "—")} · درست ${faNum(e.correct)} / غلط ${faNum(e.wrong)} · نمرهٔ ${faNum(e.score)}</div>
    </div>
  </div>`;
}

/* ---------- حلقهٔ به‌روزرسانی ---------- */
let __stateFails = 0;
async function refreshState() {
  const st = await api("get_state");
  if (!st || !st.date) {
    if (++__stateFails >= 3) showConnBanner(st && st.error);
    return;
  }
  __stateFails = 0;
  hideConnBanner();
  APP.state = st;
  renderDashboard(st);
  updateNetPill(st);
  if (!APP.targetCelebrated && goalPercent(st) >= 100 && st.minutes > 0) {
    APP.targetCelebrated = true;
    confetti(220);
    toast("🎉 هدف مطالعهٔ امروز کامل شد! عالی بودی!", "ok");
  }
  if (APP.view === "dashboard") { /* rendered above */ }
}
function updateNetPill(st) {
  const pill = $("#net-pill");
  const blocked = st.net_status && st.net_status.blocked;
  pill.textContent = blocked ? "🔒 اینترنت قطع است" : "🌐 اینترنت متصل است";
  pill.className = "net-pill " + (blocked ? "off" : "on");
  const qb = $("#quick-block");
  qb.textContent = blocked ? "🔓 وصل کردن اینترنت" : "🔒 قطع اینترنت";
}

/* تایمر محلی هر ثانیه */
function timerTick() {
  const ringTime = $("#ring-time");
  const ring = $("#ring-prog");
  const t = APP.state && APP.state.timer;
  if (!t || !ringTime) return;
  const remaining = Math.max(0, (t.ends_at * 1000 - Date.now()) / 1000);
  ringTime.textContent = ringTimeText(remaining);
  const k = Math.max(0, Math.min(1, remaining / (t.total || 1)));
  if (ring) ring.setAttribute("stroke-dashoffset", (402.12 * (1 - k)).toFixed(1));
}

/* ================= اکشن‌های تایمر ================= */
async function startPart(id) {
  const r = await api("start_part", id);
  if (r && r.ok) { toast("پارت شروع شد — موفق باشی! 🚀", "ok"); await refreshState(); switchView("dashboard"); }
}
async function cancelPart() {
  if (!confirm("این پارت لغو شود؟")) return;
  await api("cancel_part");
  await refreshState();
}
window.startPart = startPart;
window.cancelPart = cancelPart;

/* ---------- مودال پایان پارت ---------- */
let sessionDraft = { tests: 0, goal: "yes" };
function openSessionModal(planId, minutes) {
  const st = APP.state || {};
  const p = (st.timer && st.timer.plan) || {};
  sessionDraft = { tests: 0, goal: "yes" };
  openModal(`
    <h2>✅ گزارش پارت مطالعه</h2>
    <div class="sub">${esc(p.subject || "")} — ${esc(p.topic || "")}</div>
    <label>در این پارت چند تست زدی؟</label>
    <div class="stepper">
      <button onclick="stepTests(-1)">−</button>
      <div class="val" id="sess-tests">${faNum(0)}</div>
      <button onclick="stepTests(1)">+</button>
      <input type="number" id="sess-tests-input" min="0" value="0" style="width:110px" onchange="setTests(this.value)">
    </div>
    <label>برنامهٔ این پارت اجرا شد؟</label>
    <div class="radio-row" id="goal-row">
      <div class="radio-chip sel" data-v="yes" onclick="pickGoal(this)">کامل اجرا شد ✔</div>
      <div class="radio-chip" data-v="partial" onclick="pickGoal(this)">نیمه‌کاره</div>
      <div class="radio-chip" data-v="no" onclick="pickGoal(this)">اجر نشد ✖</div>
    </div>
    <label>خلاصهٔ گزارش این پارت (چه خواندی؟ نکات مهم؟)</label>
    <textarea id="sess-summary" rows="4" placeholder="مثلاً: فصل ۵ ژنتیک خوانده شد؛ تمرکز روی مسائل کروسینگ…"></textarea>
    <div class="modal-actions">
      <button class="btn primary" onclick="submitSession()">ثبت و پایان پارت 🎉</button>
      <button class="btn ghost" onclick="closeModal();cancelPart()">بدون ثبت</button>
    </div>`);
}
window.openSessionModal = openSessionModal;
window.stepTests = d => {
  sessionDraft.tests = Math.max(0, (sessionDraft.tests || 0) + d);
  $("#sess-tests").textContent = faNum(sessionDraft.tests);
  const inp = $("#sess-tests-input"); if (inp) inp.value = sessionDraft.tests;
};
window.setTests = v => {
  sessionDraft.tests = Math.max(0, Number(v) || 0);
  $("#sess-tests").textContent = faNum(sessionDraft.tests);
};
window.pickGoal = el => {
  $$("#goal-row .radio-chip").forEach(c => c.classList.remove("sel"));
  el.classList.add("sel");
  sessionDraft.goal = el.dataset.v;
};
async function submitSession() {
  const summary = ($("#sess-summary") || {}).value || "";
  const r = await api("finish_part", sessionDraft.tests, sessionDraft.goal, summary);
  if (r && r.ok) {
    closeModal();
    confetti(190);
    toast("🎉 پارت ثبت شد! " + fmtMin(r.minutes) + " مطالعه و " + faNum(sessionDraft.tests) + " تست", "ok");
    await refreshState();
  }
}
window.submitSession = submitSession;
window.closeModal = closeModal;

/* ---------- مودال خواب ---------- */
function openSleepModal() {
  const t = new Date();
  const cur = String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
  openModal(`
    <h2>🌙 پایان مطالعهٔ امروز</h2>
    <div class="sub">ساعت بیداری و ساعت خوابت را وارد کن تا مدت خواب محاسبه شود.</div>
    <div class="form-grid">
      <label>ساعت بیداری (صبح)<input type="time" id="sleep-wake" value="07:00"></label>
      <label>ساعت خواب (امشب)<input type="time" id="sleep-bed" value="${cur}"></label>
    </div>
    <div id="sleep-calc" class="exam-preview">مدت خواب محاسبه می‌شود…</div>
    <div class="modal-actions">
      <button class="btn primary" onclick="submitSleep()">ثبت خواب</button>
      <button class="btn ghost" onclick="closeModal()">بعداً</button>
    </div>`);
  const calc = () => {
    const wake = $("#sleep-wake").value, bed = $("#sleep-bed").value;
    let d = hmToMin(wake) - hmToMin(bed);
    if (d <= 0) d += 1440;
    $("#sleep-calc").textContent = "🛌 مدت خواب: " + faNum(Math.round((d / 60) * 10) / 10) + " ساعت";
  };
  ["#sleep-wake", "#sleep-bed"].forEach(s => $(s).addEventListener("input", calc));
  calc();
}
window.openSleepModal = openSleepModal;
async function submitSleep() {
  const wake = $("#sleep-wake").value, bed = $("#sleep-bed").value;
  const r = await api("save_sleep", bed, wake);
  closeModal();
  if (r && r.ok) {
    const goal = Number((APP.state.settings || {}).sleep_goal_hours || 7);
    if (r.hours < goal) toast("خواب امشب " + faNum(r.hours) + " ساعت بود — کمتر از هدف " + faNum(goal) + " ساعت 😴", "warn");
    else toast("خواب کافی: " + faNum(r.hours) + " ساعت ✨", "ok");
    await refreshState();
  }
}
window.submitSleep = submitSleep;

/* ---------- پیام‌های پایتون ---------- */
window.dispatchFromPy = function (evt) {
  const { kind, payload } = evt || {};
  if (kind === "timer_finished") {
    confetti(140);
    toast("⏰ زمان این پارت تمام شد! فرم گزارش باز شد.", "warn");
    openSessionModal((payload.plan || {}).id, payload.minutes);
  } else if (kind === "routine_reminder") {
    openRoutineReminderModal(payload);
  } else if (kind === "sleep_reminder") {
    toast(payload.message || "ساعت خواب را ثبت کن 🌙", "warn");
    setTimeout(openSleepModal, 800);
  } else if (kind === "net_alert") {
    showBanner(payload.title + " — " + payload.message);
    toast(payload.message, "danger", 8000);
    confetti(0);
  } else if (kind === "part_started") {
    switchView("dashboard");
  }
  refreshState();
};
function showBanner(text) {
  $("#alert-text").textContent = text;
  $("#alert-banner").classList.remove("hidden");
  setTimeout(() => $("#alert-banner").classList.add("hidden"), 20000);
}
$("#alert-close").onclick = () => $("#alert-banner").classList.add("hidden");

/* ---------- مودال یادآوری روتین ---------- */
function openRoutineReminderModal(payload) {
  const r = (payload && payload.routine) || { title: "روتین شبانه", items: [], done: [] };
  openModal(`
    <h2>🌙 یادآوری روتین شبانه</h2>
    <div class="sub">${esc(payload.reason || "")} — «${esc(r.title)}» را انجام دادی؟</div>
    ${r.items.map((it, i) => `
      <div class="routine-check ${r.done[i] === "T" ? "done" : ""}" onclick="this.classList.toggle('done')">
        <div class="box">✓</div><div class="txt">${esc(it)}</div>
      </div>`).join("") || '<p class="muted">امروز موردی در روتین ثبت نشده است.</p>'}
    <div class="modal-actions">
      <button class="btn primary" onclick="closeModal()">چک کردم 👍</button>
      <button class="btn ghost" onclick="switchView('routine');closeModal()">ویرایش روتین</button>
    </div>`);
  confetti(60);
}
window.openRoutineReminderModal = openRoutineReminderModal;

/* ---------- دکمهٔ سریع قطع اینترنت ---------- */
$("#quick-block").onclick = async () => {
  const st = APP.state;
  const blocked = st && st.net_status && st.net_status.blocked;
  if (!blocked && !confirm("اینترنت به‌طور کامل قطع شود؟ (آداپتورها غیرفعال و فایروال مسدود می‌شود)")) return;
  const r = await api("net_toggle", !blocked);
  if (r && r.ok) {
    toast(blocked ? "🔓 اینترنت وصل شد" : "🔒 اینترنت قطع شد — تمرکزت را نگه دار!", blocked ? "ok" : "warn");
    await refreshState();
  }
};
$("#btn-end-day").onclick = openSleepModal;

/* ---------- راه‌اندازی ---------- */
function startClock() {
  const tick = () => {
    const d = new Date();
    $("#clock").textContent = d.toTimeString().slice(0, 8);
  };
  tick();
  setInterval(tick, 1000);
  $("#jdate").textContent = jalaliString(todayStr());
}

function initNav() {
  $$(".nav-btn").forEach(b => b.onclick = () => switchView(b.dataset.view));
  $("#burger").onclick = () => {
    $("#sidebar").classList.toggle("open");
    $("#scrim").classList.toggle("show");
  };
  $("#scrim").onclick = () => {
    $("#sidebar").classList.remove("open");
    $("#scrim").classList.remove("show");
  };
}

/* ---------- گزارش خطاهای JS به لاگ برنامه ---------- */
function reportJsErrors() {
  try {
    if (window.__errs && window.__errs.length) {
      api("js_error", window.__errs.join("\n"));
      window.__errs = [];
    }
  } catch (e) { /* گزارش خطا نباید خودش خطا بسازد */ }
}

/* ---------- شروع ---------- */
async function boot() {
  try {
    initNav();
    startClock();
    // اگر pywebview تا ۳ ثانیه نیامد، حالت پیش‌نمایش (دادهٔ نمونه) فعال شود
    setTimeout(() => {
      if (!(window.pywebview && window.pywebview.api)) {
        window.pywebview = { api: window.__makeMockApi() };
        console.warn("pywebview not detected — running in preview (mock) mode");
      }
      // حتی اگر pywebview آمده باشد هم resolve می‌شود تا رقابت pywebviewready
      // باعث تعلیق دائمی api() نشود
      __pyReadyResolve();
    }, 3000);
    window.addEventListener("pywebviewready", () => __pyReadyResolve());
    // بیمهٔ نهایی: در هر شرایطی حداکثر تا ۸ ثانیه splash جمع می‌شود
    setTimeout(hideSplash, 8000);
    await refreshState();
    reportJsErrors();
  } catch (e) {
    console.error("boot error:", e);
    showConnBanner("boot: " + e);
  } finally {
    hideSplash();
    setInterval(refreshState, 5000);
    setInterval(timerTick, 1000);
  }
}
document.addEventListener("DOMContentLoaded", boot);
