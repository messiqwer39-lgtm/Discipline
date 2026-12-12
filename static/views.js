/* ================= ویوهای برنامهٔ دیسیپلین ================= */
"use strict";

/* ============================================================
   API ماک — فقط وقتی pywebview در دسترس نباشد (پیش‌نمایش در مرورگر)
   ============================================================ */
window.__makeMockApi = function () {
  const subjects = ["زیست‌شناسی", "شیمی", "فیزیک", "ریاضی"];
  const T = todayStr();
  const PH = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#1a2140"/><text x="160" y="105" font-size="16" fill="#9aa3c7" text-anchor="middle" font-family="Tahoma">تصویر سؤال (نمونه)</text></svg>');
  const db = {
    plans: [
      { id: 1, date: T, subject: "زیست‌شناسی", topic: "ژنتیک — فصل ۵", duration: 45, pos: 1, status: "pending" },
      { id: 2, date: T, subject: "شیمی", topic: "استوکیومتری — محاسبات مولی", duration: 60, pos: 2, status: "done" },
      { id: 3, date: T, subject: "ریاضی", topic: "لگاریتم — تمرین‌های تاپیک", duration: 50, pos: 3, status: "pending" },
    ],
    sessions: [{
      id: 1, plan_id: 2, date: T, started_at: T + " 08:00:00", ended_at: T + " 09:05:00",
      minutes: 65, tests_count: 30, goal_done: "yes", summary: "استوکیومتری مرور و ۳۰ تست زده شد",
      subject: "شیمی", topic: "استوکیومتری — محاسبات مولی", duration: 60,
    }],
    sleep: null,
    routine: { date: T, title: "روتین شبانه", items: ["مرور فلش‌کارت‌های امروز", "ورزش سبک", "برنامه‌ریزی فردا"], done: ["T", "F", "F"], reminded: 0 },
    exams: [{ id: 1, date: T, kind: "single", subject: "فیزیک", topic: "سینماتیک", total: 50, correct: 38, wrong: 8, percent: 70.67, score: 35.33, source: "manual", title: "" }],
    built: [{ id: 2, date: T, kind: "single", subject: "زیست‌شناسی", topic: "", total: 0, correct: 0, wrong: 0, percent: 0, score: 0, source: "built", title: "آزمون ۱ زیست — ژنتیک", question_count: 2 }],
    questions: [
      { id: 1, exam_id: 2, subject: "زیست‌شناسی", topic: "ژنتیک", image: PH, correct_option: 2 },
      { id: 2, exam_id: 2, subject: "زیست‌شناسی", topic: "ژنتیک", image: PH, correct_option: 3 },
    ],
    attempts: [],
    notes: [{ id: 1, created_at: T, title: "کلاس استریم زیست — ژنتیک جلسه ۲", subject: "زیست‌شناسی", links: ["https://www.aparat.com/v/example1", "https://www.youtube.com/watch?v=xyz"], description: "مدرس: استاد نمونه — خیلی مهم برای کروسینگ" }],
    net: { seconds: 2100, rx: 210000000, tx: 21000000, by_hour: { "15": 1200, "16": 900 } },
    apps: [{ app: "chrome.exe", seconds: 1800 }, { app: "wt.exe", seconds: 900 }, { app: "notepad.exe", seconds: 600 }],
    events: [{ id: 1, date: T, time: "09:05", type: "part_done", message: "پارت «استوکیومتری» انجام شد" }],
    timer: null,
    settings: {
      net_limit_minutes: "60", alert_cooldown_minutes: "30", block_schedule: "[]",
      block_method: "adapters", routine_remind_minutes: "10", routine_remind_time: "22:00",
      sleep_goal_hours: "7", sleep_remind_time: "23:30", daily_target_minutes: "360", autostart: "0",
    },
    blocked: false,
  };
  const ok = v => Promise.resolve(v);
  const nextId = t => (db[t].reduce((m, x) => Math.max(m, x.id || 0), 0) + 1);

  function state() {
    const sessions = db.sessions;
    const minutes = sessions.reduce((a, s) => a + s.minutes, 0);
    const bySubj = {};
    sessions.forEach(s => { bySubj[s.subject] = Math.round(((bySubj[s.subject] || 0) + s.minutes) * 10) / 10; });
    const tests = sessions.reduce((a, s) => a + s.tests_count, 0);
    const partsDone = db.plans.filter(p => p.status === "done").length;
    const remaining = db.plans.filter(p => ["pending", "running"].includes(p.status));
    let timer = null;
    if (db.timer) {
      timer = {
        plan_id: db.timer.plan_id, started_at: db.timer.starts_at, ends_at: db.timer.ends_at,
        remaining: Math.max(0, Math.round(db.timer.ends_at - Date.now() / 1000)),
        elapsed: Math.round((Date.now() / 1000 - db.timer.starts_at) / 6) / 10,
        total: db.timer.total, fired: false,
        plan: db.plans.find(p => p.id === db.timer.plan_id) || {},
      };
    }
    return {
      date: T, fa_date: jalaliString(T),
      minutes: Math.round(minutes), by_subject: bySubj, tests, goal_stat: { yes: 1, partial: 0, no: 0 },
      parts_total: db.plans.length, parts_done: partsDone,
      remaining_count: remaining.length, remaining_subjects: [...new Set(remaining.map(p => p.subject))],
      parts: db.plans, sessions,
      sleep: db.sleep, routine: db.routine, exams: db.exams, attempts: db.attempts,
      net: {
        seconds: db.net.seconds, minutes: Math.round(db.net.seconds / 60),
        rx: db.net.rx, tx: db.net.tx,
        mb: Math.round((db.net.rx + db.net.tx) / 1048576),
        limit: Number(db.settings.net_limit_minutes), by_hour: db.net.by_hour,
      },
      apps: db.apps,
      net_status: { blocked: db.blocked, by: null, connected: true, adapters: [{ name: "Wi-Fi", up: !db.blocked }] },
      timer, settings: db.settings, subjects,
      routine_done: db.routine ? db.routine.done.filter(x => x === "T").length : 0,
      routine_total: db.routine ? db.routine.items.length : 0,
    };
  }

  function mkReport(kind) {
    const days = [];
    const n = kind === "daily" ? 1 : kind === "weekly" ? 7 : 12;
    for (let i = 0; i < n; i++) {
      const ds = todayStr(-i);
      const mins = [180, 240, 320, 0, 420, 260, 300][i % 7];
      days.push({
        date: ds, fa_date: jalaliString(ds), weekday: WDAYS_FA[new Date(ds + "T00:00:00").getDay()],
        minutes: mins, tests: Math.round(mins / 2.2), parts_total: 4, parts_done: mins > 0 ? 3 : 0,
        exam_avg: mins > 0 ? 40 + (i * 7) % 50 : null,
        net_minutes: 40 + (i * 13) % 60, sleep_hours: mins > 0 ? 6.5 + (i % 3) * 0.5 : null,
      });
    }
    const totals = {
      minutes: days.reduce((a, d) => a + d.minutes, 0), tests: days.reduce((a, d) => a + d.tests, 0),
      parts_total: days.reduce((a, d) => a + d.parts_total, 0), parts_done: days.reduce((a, d) => a + d.parts_done, 0),
      net_minutes: days.reduce((a, d) => a + d.net_minutes, 0), net_mb: 820,
      per_subject: { "زیست‌شناسی": 420, "شیمی": 310, "فیزیک": 280, "ریاضی": 190 },
      exam_avg: 58.4, attempt_avg: 63.2, exam_count: 5, attempt_count: 3,
      sleep_avg: 7.1, routines_done: 9, routines_total: 12, active_days: days.filter(d => d.minutes > 0).length, days_count: days.length,
    };
    const rep = { start: days[days.length - 1].date, end: T, fa_start: jalaliString(days[days.length - 1].date), fa_end: jalaliString(T), days, totals };
    if (kind === "daily") {
      const s = state();
      return Object.assign({}, s, { events: db.events });
    }
    return rep;
  }

  return {
    get_state: () => ok(state()),
    add_plan: (date, subject, topic, duration) => ok({
      ok: true, id: db.plans.push({ id: nextId("plans"), date, subject, topic, duration, pos: db.plans.length + 1, status: "pending" }),
    }),
    get_plans: date => ok(db.plans.filter(p => p.date === date)),
    delete_plan: id => { db.plans = db.plans.filter(p => p.id !== id); return ok(true); },
    skip_plan: id => { const p = db.plans.find(p => p.id === id); if (p) p.status = "skipped"; return ok(true); },
    start_part: id => {
      const p = db.plans.find(p => p.id === id);
      if (p) {
        p.status = "running";
        db.timer = { plan_id: id, starts_at: Date.now() / 1000, ends_at: Date.now() / 1000 + p.duration * 60, total: p.duration * 60 };
      }
      return ok({ ok: true });
    },
    finish_part: (tests, goal, summary) => {
      if (db.timer) {
        const p = db.plans.find(p => p.id === db.timer.plan_id);
        if (p) p.status = "done";
        db.sessions.push({
          id: nextId("sessions"), plan_id: db.timer.plan_id, date: T,
          started_at: new Date(db.timer.starts_at * 1000).toISOString().slice(0, 19).replace("T", " "),
          ended_at: new Date().toISOString().slice(0, 19).replace("T", " "),
          minutes: Math.round((Date.now() / 1000 - db.timer.starts_at) / 6) / 10,
          tests_count: tests, goal_done: goal, summary, subject: p ? p.subject : "", topic: p ? p.topic : "", duration: p ? p.duration : 0,
        });
        db.timer = null;
      }
      return ok({ ok: true, minutes: 42 });
    },
    cancel_part: () => { db.timer = null; return ok(true); },
    save_sleep: (bed, wake) => {
      let d = hmToMin(wake) - hmToMin(bed); if (d <= 0) d += 1440;
      db.sleep = { date: T, bedtime: bed, wakeup: wake, hours: Math.round(d / 6) / 10 };
      return ok({ ok: true, hours: db.sleep.hours });
    },
    save_routine: (items, title, date) => { db.routine = { date, title, items, done: items.map(() => "F"), reminded: 0 }; return ok({ ok: true }); },
    get_routine: date => ok(db.routine && db.routine.date === date ? db.routine : null),
    toggle_routine_item: i => { if (db.routine) db.routine.done[i] = db.routine.done[i] === "T" ? "F" : "T"; return ok({ done: db.routine.done }); },
    add_exam: (kind, subject, topic, total, correct, wrong) => {
      const r = examScore(total, correct, wrong);
      db.exams.unshift({ id: nextId("exams"), date: T, kind, subject, topic, total, correct, wrong, percent: r.percent, score: r.score, source: "manual", title: "" });
      return ok({ ok: true, score: r.score, percent: r.percent });
    },
    get_exams: () => ok(db.exams),
    delete_exam: id => { db.exams = db.exams.filter(e => e.id !== id); return ok(true); },
    create_built_exam: (title, kind, subject) => {
      const id = nextId("built");
      db.built.unshift({ id, date: T, kind, subject, topic: "", total: 0, correct: 0, wrong: 0, percent: 0, score: 0, source: "built", title, question_count: 0 });
      return ok({ ok: true, exam_id: id });
    },
    add_question: (exam_id, subject, topic, image) => {
      db.questions.push({ id: nextId("questions"), exam_id, subject, topic, image: image || PH, correct_option: 1 });
      const b = db.built.find(b => b.id === exam_id); if (b) b.question_count++;
      return ok({ ok: true });
    },
    delete_question: id => {
      const q = db.questions.find(q => q.id === id);
      if (q) { const b = db.built.find(b => b.id === q.exam_id); if (b) b.question_count--; }
      db.questions = db.questions.filter(q => q.id !== id);
      return ok(true);
    },
    get_built_exams: () => ok(db.built),
    get_built_exam: (id, withAnswers) => {
      const b = db.built.find(b => b.id === id);
      if (!b) return ok({ ok: false });
      const qs = db.questions.filter(q => q.exam_id === id).map(q => withAnswers ? q : Object.assign({}, q, { correct_option: null }));
      return ok({ ok: true, exam: Object.assign({}, b, { questions: qs }) });
    },
    delete_built_exam: id => { db.built = db.built.filter(b => b.id !== id); db.questions = db.questions.filter(q => q.exam_id !== id); return ok(true); },
    submit_attempt: (exam_id, answers) => {
      const qs = db.questions.filter(q => q.exam_id === exam_id);
      const amap = {}; answers.forEach(a => amap[a.question_id] = a.chosen);
      let correct = 0, wrong = 0, blank = 0;
      const details = qs.map(q => {
        const chosen = amap[q.id] == null ? null : amap[q.id];
        if (chosen == null) blank++;
        else if (Number(chosen) === q.correct_option) correct++;
        else wrong++;
        return { question_id: q.id, subject: q.subject, topic: q.topic, chosen, correct: chosen != null && Number(chosen) === q.correct_option };
      });
      const r = examScore(qs.length, correct, wrong);
      const b = db.built.find(b => b.id === exam_id);
      db.attempts.unshift({ id: nextId("attempts"), exam_id, date: T, total: qs.length, correct, wrong, blank, percent: r.percent, score: r.score, exam_title: b ? b.title : "آزمون", kind: b ? b.kind : "single", subject: b ? b.subject : "" });
      return ok({ ok: true, total: qs.length, correct, wrong, blank, percent: r.percent, score: r.score, details });
    },
    get_attempts: () => ok(db.attempts),
    add_note: (title, subject, links, description) => { db.notes.unshift({ id: nextId("notes"), created_at: T, title, subject, links, description }); return ok({ ok: true }); },
    get_notes: () => ok(db.notes),
    delete_note: id => { db.notes = db.notes.filter(n => n.id !== id); return ok(true); },
    open_external: u => { console.log("open:", u); return ok({ ok: true }); },
    net_toggle: block => { db.blocked = block; return ok({ ok: true, status: { blocked, connected: !block } }); },
    net_status: () => ok({ blocked: db.blocked, connected: !db.blocked, adapters: [] }),
    save_settings: p => { Object.assign(db.settings, p); return ok({ ok: true }); },
    get_report: kind => ok(mkReport(kind)),
    export_report: () => ok({ ok: true, path: "C:\\Users\\You\\Documents\\گزارش (نمونه).docx" }),
    get_progress: subject => ok({
      subject, topics: {
        "ژنتیک": [{ date: todayStr(-9), percent: 40, label: "۱۰ روز پیش" }, { date: todayStr(-4), percent: 58, label: "۵ روز پیش" }, { date: todayStr(-1), percent: 72, label: "دیروز" }],
        "اکوسیستم": [{ date: todayStr(-7), percent: 52, label: "۷ روز پیش" }, { date: todayStr(-2), percent: 61, label: "۲ روز پیش" }],
        "سلو": [{ date: todayStr(-3), percent: 66, label: "۳ روز پیش" }],
      },
      summary: { "ژنتیک": { count: 3, best: 72, last: 72, first: 40 }, "اکوسیستم": { count: 2, best: 61, last: 61, first: 52 }, "سلو": { count: 1, best: 66, last: 66, first: 66 } },
    }),
    get_subjects: () => ok(subjects),
    add_subject: name => { if (!subjects.includes(name)) subjects.push(name); return ok({ ok: true, subjects }); },
  };
};

/* ============================================================
   ابزار مشترک ویوها
   ============================================================ */
const VIEWS = {};

function fillSubjects() {
  const subs = (APP.state && APP.state.subjects) || ["زیست‌شناسی", "شیمی", "فیزیک", "ریاضی"];
  $$("select[id$='-subject'], #exam-filter-subject, #bexam-filter-subject, #q-subject").forEach(sel => {
    const cur = sel.value;
    const isFilter = sel.id.includes("filter");
    sel.innerHTML = (isFilter ? '<option value="">همهٔ درس‌ها</option>' : "") +
      subs.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
    if (subs.includes(cur)) sel.value = cur;
  });
}

/* ============================================================
   برنامه‌ریزی
   ============================================================ */
VIEWS.plan = async () => {
  fillSubjects();
  if (!$("#plan-list-date").value) $("#plan-list-date").value = todayStr();
  await renderPlanList();
};

async function renderPlanList() {
  const date = $("#plan-list-date").value || todayStr();
  const plans = await api("get_plans", date);
  const wrap = $("#plan-list");
  if (!plans || !plans.length) {
    wrap.innerHTML = '<p class="muted small">برای این روز پارتی ثبت نشده است.</p>';
    return;
  }
  wrap.innerHTML = plans.map(p => `
    <div class="plan-item ${p.status}">
      <div class="pos-badge">${faNum(p.pos)}</div>
      <div class="plan-main">
        <div class="plan-subject">${esc(p.subject)}</div>
        <div class="plan-topic">${esc(p.topic || "بدون توضیح")}</div>
        <div class="plan-meta"><span class="chip acc">⏱ ${faNum(p.duration)} دقیقه</span>
          <span class="status-badge ${p.status}">${({ done: "انجام شد", running: "در حال اجرا", pending: "در انتظار", skipped: "رد شد" })[p.status]}</span>
        </div>
      </div>
      <div class="row gap wrap">
        ${p.status === "pending" ? `<button class="btn primary sm" onclick="startPart(${p.id})">▶ شروع</button>` : ""}
        ${p.status === "pending" ? `<button class="btn ghost sm" onclick="skipPlan(${p.id})">رد</button>` : ""}
        ${p.status !== "running" ? `<button class="btn ghost sm" onclick="removePlan(${p.id})">🗑</button>` : ""}
      </div>
    </div>`).join("");
}
window.skipPlan = async id => { await api("skip_plan", id); renderPlanList(); };
window.removePlan = async id => {
  if (!confirm("این پارت حذف شود؟")) return;
  await api("delete_plan", id); renderPlanList();
};

/* ============================================================
   روتین
   ============================================================ */
VIEWS.routine = async () => {
  $("#routine-date").value = $("#routine-date").value || todayStr();
  await loadRoutineEditor();
  await renderRoutineChecklist();
};

async function loadRoutineEditor() {
  const date = $("#routine-date").value || todayStr();
  const r = await api("get_routine", date);
  APP.routineDraft = r ? (r.items || []).slice() : [];
  $("#routine-title").value = r ? r.title : "روتین شبانه";
  renderRoutineEditor();
}

function renderRoutineEditor() {
  $("#routine-items-edit").innerHTML = APP.routineDraft.map((it, i) => `
    <div class="ritem"><span class="chip">${faNum(i + 1)}</span>
      <input value="${esc(it)}" data-i="${i}" class="ritem-input">
      <button class="btn ghost sm" onclick="removeRoutineItem(${i})">✕</button>
    </div>`).join("") || '<p class="muted small">هنوز موردی اضافه نشده است.</p>';
  $$("#routine-items-edit .ritem-input").forEach(inp => {
    inp.onchange = () => { APP.routineDraft[Number(inp.dataset.i)] = inp.value; };
  });
}
window.removeRoutineItem = i => { APP.routineDraft.splice(i, 1); renderRoutineEditor(); };

async function renderRoutineChecklist() {
  const r = await api("get_routine", todayStr());
  const wrap = $("#routine-list");
  if (!r || !r.items.length) {
    wrap.innerHTML = '<p class="muted small">برای امروز روتینی ثبت نشده است.</p>';
    return;
  }
  wrap.innerHTML = r.items.map((it, i) => `
    <div class="routine-check ${r.done[i] === "T" ? "done" : ""}" onclick="toggleRoutine(${i}, this)">
      <div class="box">✓</div><div class="txt">${esc(it)}</div>
    </div>`).join("") +
    `<p class="muted small" style="margin-top:8px">${faNum(r.done.filter(x => x === "T").length)} از ${faNum(r.items.length)} انجام شده</p>`;
}
window.toggleRoutine = async (i, el) => {
  await api("toggle_routine_item", i);
  el.classList.toggle("done");
};

/* ============================================================
   آزمون‌ها (ثبت دستی + نتایج)
   ============================================================ */
VIEWS.exams = async () => {
  fillSubjects();
  updateExamPreview();
  await renderExamList();
};

function updateExamPreview() {
  const r = examScore($("#exam-total").value, $("#exam-correct").value, $("#exam-wrong").value);
  $("#exam-preview").innerHTML =
    `نمرهٔ خام: <b>${faNum(r.score)}</b> — درصد با نمرهٔ منفی: <b>${faNum(r.percent)}٪</b>` +
    (r.percent < 0 ? " ⚠️ منفی شد!" : "");
}
window.updateExamPreview = updateExamPreview;

async function renderExamList() {
  const subject = $("#exam-filter-subject").value || null;
  const kind = $("#exam-filter-kind").value || null;
  const source = $("#exam-filter-source").value || "";
  const wrap = $("#exam-list");
  let exams = [], attempts = [];
  if (source !== "built") exams = (await api("get_exams", subject, kind)) || [];
  if (source !== "manual") attempts = (await api("get_attempts", subject)) || [];
  if (kind) attempts = attempts.filter(a => a.kind === kind);
  const rows = exams.map(e => ({ ...e, _src: "manual" })).concat(attempts.map(a => ({ ...a, _src: "attempt" })));
  if (!rows.length) {
    wrap.innerHTML = '<p class="muted small">هنوز آزمونی با این فیلترها ثبت نشده است.</p>';
    return;
  }
  wrap.innerHTML = rows.map(e => {
    const title = e._src === "attempt" ? (e.exam_title || "آزمون‌ساز") : (e.kind === "comprehensive" ? "آزمون جامع" : (e.subject || "تک‌درس"));
    const sub = e._src === "attempt"
      ? `${esc(e.subject || "جامع")} · ${faNum(e.date)} · درست ${faNum(e.correct)} / غلط ${faNum(e.wrong)} / نزده ${faNum(e.blank)}`
      : `${esc(e.subject || "جامع")} · ${faNum(e.date)} · مبحث: ${esc(e.topic || "—")} · درست ${faNum(e.correct)} / غلط ${faNum(e.wrong)}`;
    return `<div class="exam-item">
      <div class="percent-badge ${pctClass(e.percent)}">${faNum(e.percent)}٪</div>
      <div class="exam-main">
        <div class="plan-subject">${esc(title)} ${e._src === "attempt" ? '<span class="chip acc">آزمون‌ساز</span>' : ""}</div>
        <div class="plan-topic">${sub} · نمرهٔ ${faNum(e.score)}</div>
      </div>
      ${e._src === "manual" ? `<button class="btn ghost sm" onclick="removeExam(${e.id})">🗑</button>` : ""}
    </div>`;
  }).join("");
}
window.removeExam = async id => {
  if (!confirm("این آزمون حذف شود؟")) return;
  await api("delete_exam", id); renderExamList();
};

/* ============================================================
   آزمون‌ساز
   ============================================================ */
VIEWS.builder = async () => {
  fillSubjects();
  await renderBuiltExams();
  await renderAttempts();
};

async function renderBuiltExams() {
  const subject = $("#bexam-filter-subject").value || null;
  const kind = $("#bexam-filter-kind").value || null;
  const exams = (await api("get_built_exams", subject, kind)) || [];
  const wrap = $("#bexam-list");
  if (!exams.length) {
    wrap.innerHTML = '<p class="muted small">هنوز آزمونی نساخته‌ای. از فرم بالا شروع کن!</p>';
    return;
  }
  wrap.innerHTML = exams.map(e => `
    <div class="exam-item">
      <div class="pos-badge">🧪</div>
      <div class="exam-main">
        <div class="plan-subject">${esc(e.title)} ${e.kind === "comprehensive" ? '<span class="chip warn">جامع</span>' : `<span class="chip acc">${esc(e.subject)}</span>`}</div>
        <div class="plan-topic">${faNum(e.question_count)} سؤال · ساخته‌شده در ${faNum(e.date)}</div>
      </div>
      <div class="row gap wrap">
        <button class="btn primary sm" onclick="takeExam(${e.id})">🎯 برگزاری</button>
        <button class="btn ghost sm" onclick="editQuestions(${e.id})">🖼 سؤال‌ها</button>
        <button class="btn ghost sm" onclick="removeBuilt(${e.id})">🗑</button>
      </div>
    </div>`).join("");
}
window.removeBuilt = async id => {
  if (!confirm("این آزمون و همهٔ سؤال‌هایش حذف شود؟")) return;
  await api("delete_built_exam", id);
  renderBuiltExams(); renderAttempts();
};

async function renderAttempts() {
  const attempts = (await api("get_attempts", null)) || [];
  $("#attempt-list").innerHTML = attempts.map(a => `
    <div class="exam-item">
      <div class="percent-badge ${pctClass(a.percent)}">${faNum(a.percent)}٪</div>
      <div class="exam-main">
        <div class="plan-subject">${esc(a.exam_title || "آزمون")}</div>
        <div class="plan-topic">${faNum(a.date)} · درست ${faNum(a.correct)} / غلط ${faNum(a.wrong)} / نزده ${faNum(a.blank)} · نمرهٔ ${faNum(a.score)}</div>
      </div>
    </div>`).join("") || '<p class="muted small">هنوز آزمونی برگزار نکرده‌ای.</p>';
}

window.editQuestions = async function (examId) {
  const r = await api("get_built_exam", examId, true);
  if (!r || !r.ok) return;
  APP.currentExam = r.exam;
  $("#question-editor").classList.remove("hidden");
  $("#qe-title").textContent = r.exam.title;
  $("#q-preview").classList.add("hidden");
  $("#q-add").disabled = true;
  renderQuestionThumbs(r.exam.questions || []);
  $("#question-editor").scrollIntoView({ behavior: "smooth" });
};

function renderQuestionThumbs(qs) {
  $("#q-list-preview").innerHTML = (qs || []).map(q => `
    <div class="q-thumb">
      <img src="${q.image}" alt="سؤال">
      <button onclick="removeQuestion(${q.id})">✕</button>
    </div>`).join("") || "";
}
window.removeQuestion = async id => {
  await api("delete_question", id);
  if (APP.currentExam) editQuestions(APP.currentExam.id);
};

function setQuestionImage(dataUrl) {
  $("#q-preview").src = dataUrl;
  $("#q-preview").classList.remove("hidden");
  $("#q-add").disabled = false;
}

function fileToDataUrl(file, cb) {
  const rd = new FileReader();
  rd.onload = () => cb(rd.result);
  rd.readAsDataURL(file);
}

/* ============================================================
   برگزاری آزمون
   ============================================================ */
window.takeExam = async function (examId) {
  const r = await api("get_built_exam", examId, false);
  if (!r || !r.ok) return;
  const qs = r.exam.questions || [];
  if (!qs.length) { toast("این آزمون هنوز سؤالی ندارد!", "warn"); return; }
  APP.takeState = { exam: r.exam, questions: qs, answers: {}, idx: 0 };
  renderTakeModal();
  toast("آزمون شروع شد — موفق باشی! 🎯", "ok");
};

function renderTakeModal() {
  const t = APP.takeState;
  const q = t.questions[t.idx];
  const chosen = t.answers[q.id];
  openModal(`
    <h2>🎯 ${esc(t.exam.title)}</h2>
    <div class="sub">سؤال ${faNum(t.idx + 1)} از ${faNum(t.questions.length)}</div>
    <div class="q-img-wrap"><img src="${q.image}"></div>
    <div class="opt-row">
      ${[1, 2, 3, 4].map(n => `<button class="opt-btn ${chosen == n ? "sel" : ""}" onclick="pickOpt(${n})">گزینهٔ ${faNum(n)}</button>`).join("")}
    </div>
    <div class="q-nav">
      <button class="btn ghost sm" onclick="takeNav(-1)" ${t.idx === 0 ? "disabled" : ""}>→ قبلی</button>
      <button class="btn ghost sm" onclick="takeBlank()">بدون پاسخ</button>
      ${t.idx < t.questions.length - 1
      ? '<button class="btn primary sm" onclick="takeNav(1)">بعدی ←</button>'
      : '<button class="btn primary sm" onclick="submitTake()">✅ اتمام و تصحیح</button>'}
    </div>`);
}
window.pickOpt = n => {
  const t = APP.takeState;
  t.answers[t.questions[t.idx].id] = n;
  renderTakeModal();
};
window.takeBlank = () => {
  const t = APP.takeState;
  delete t.answers[t.questions[t.idx].id];
  renderTakeModal();
};
window.takeNav = d => {
  const t = APP.takeState;
  t.idx = Math.max(0, Math.min(t.questions.length - 1, t.idx + d));
  renderTakeModal();
};
window.submitTake = async () => {
  const t = APP.takeState;
  const unanswered = t.questions.length - Object.keys(t.answers).length;
  if (unanswered > 0 && !confirm(faNum(unanswered) + " سؤال بدون پاسخ است. تصحیح شود؟")) return;
  const answers = Object.entries(t.answers).map(([qid, chosen]) => ({ question_id: Number(qid), chosen }));
  const r = await api("submit_attempt", t.exam.id, answers);
  if (!r || !r.ok) return;
  closeModal();
  confetti(r.percent >= 50 ? 220 : 120);
  openModal(`
    <h2>${r.percent >= 50 ? "🎉 آفرین!" : "💪 ادامه بده!"}</h2>
    <div style="display:flex;justify-content:center;margin:14px 0">
      <div class="percent-badge ${pctClass(r.percent)}" style="width:120px;height:80px;font-size:28px">${faNum(r.percent)}٪</div>
    </div>
    <div class="rep-stats">
      <div class="rep-stat"><div class="v">${faNum(r.correct)}</div><div class="k">درست</div></div>
      <div class="rep-stat"><div class="v">${faNum(r.wrong)}</div><div class="k">غلط</div></div>
      <div class="rep-stat"><div class="v">${faNum(r.blank)}</div><div class="k">نزده</div></div>
      <div class="rep-stat"><div class="v">${faNum(r.score)}</div><div class="k">نمرهٔ خام</div></div>
    </div>
    <div class="modal-actions"><button class="btn primary" onclick="closeModal()">عالیه!</button></div>`);
  renderAttempts();
};

/* ============================================================
   پیشرفت
   ============================================================ */
VIEWS.progress = async () => {
  const subs = (APP.state && APP.state.subjects) || [];
  APP.progressSubject = APP.progressSubject || subs[0] || "زیست‌شناسی";
  $("#progress-tabs").innerHTML = subs.map(s =>
    `<button class="tab ${s === APP.progressSubject ? "active" : ""}" onclick="setProgressSubject('${esc(s)}')">${esc(s)}</button>`).join("");
  await renderProgressChart();
  await renderDonut();
};
window.setProgressSubject = async s => {
  APP.progressSubject = s;
  VIEWS.progress();
};

async function renderProgressChart() {
  const r = await api("get_progress", APP.progressSubject);
  if (!r) return;
  const topics = r.topics || {};
  const names = Object.keys(topics).sort((a, b) => (r.summary[b].count - r.summary[a].count)).slice(0, 6);
  const dateSet = [...new Set(names.flatMap(n => topics[n].map(x => x.date)))].sort();
  const series = names.map((n, i) => ({
    name: n, color: CHART_COLORS[i % CHART_COLORS.length],
    points: topics[n].map(x => ({ x: dateSet.indexOf(x.date), y: x.percent })),
  }));
  drawLineChart($("#progress-chart"), { labels: dateSet.map(d => d.slice(5)), series });
  $("#progress-summary").innerHTML = names.length
    ? names.map(n => {
      const s = r.summary[n];
      const delta = s.last - s.first;
      return `<span class="chip ${delta >= 0 ? "ok" : "danger"}" style="margin:4px">${esc(n)}: ${faNum(s.count)} آزمون · بهترین ${faNum(s.best)}٪ · آخرین ${faNum(s.last)}٪ (${delta >= 0 ? "+" : ""}${faNum(delta)})</span>`;
    }).join("")
    : '<p class="muted small">برای این درس هنوز آزمونی ثبت نشده — نتیجه‌های آزمون را در تب «آزمون‌ها» یا با «آزمون‌ساز» اضافه کن.</p>';
}

async function renderDonut() {
  const rep = await api("get_report", "monthly");
  const per = (rep && rep.totals && rep.totals.per_subject) || {};
  drawDonut($("#donut-chart"), { labels: Object.keys(per), values: Object.values(per) });
}

/* ============================================================
   گزارش‌ها
   ============================================================ */
VIEWS.reports = async () => {
  if (!$("#report-date").value) $("#report-date").value = todayStr();
  await renderReport();
};

function statCell(v, k) {
  return `<div class="rep-stat"><div class="v">${v}</div><div class="k">${k}</div></div>`;
}
function tableHTML(headers, rows) {
  if (!rows.length) return '<p class="muted small">موردی ثبت نشده است.</p>';
  return `<div class="report-table-wrap"><table class="rep">
    <tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr>
    ${rows.map(r => `<tr>${r.map(c => `<td>${c == null ? "—" : c}</td>`).join("")}</tr>`).join("")}
  </table></div>`;
}

async function renderReport() {
  const kind = APP.reportKind;
  const date = $("#report-date").value || todayStr();
  const rep = await api("get_report", kind, date);
  if (!rep) return;
  const body = $("#report-body");
  if (kind === "daily") {
    const net = rep.net || { seconds: 0, rx: 0, tx: 0, by_hour: {} };
    body.innerHTML = `
      <div class="report-section">
        <div class="rep-stats">
          ${statCell(fmtMin(rep.minutes), "مطالعهٔ کل")}
          ${statCell(faNum(rep.tests), "تست زده‌شده")}
          ${statCell(faNum(rep.parts_done) + " از " + faNum(rep.parts_total), "پارت‌ها")}
          ${statCell(rep.exam_avg == null ? "—" : faNum(rep.exam_avg) + "٪", "میانگین آزمون")}
          ${statCell(rep.sleep ? faNum(rep.sleep.hours) + " ساعت" : "—", "خواب دیشب")}
          ${statCell(faNum(Math.round(net.seconds / 60)) + " دقیقه", "اینترنت")}
          ${statCell(faNum(Math.round((net.rx + net.tx) / 1048576)) + " MB", "حجم داده")}
          ${statCell(rep.routine ? faNum(rep.routine_done) + " از " + faNum(rep.routine_total) : "—", "روتین")}
        </div>
        ${rep.remaining_subjects && rep.remaining_subjects.length ? `<p class="muted">درس‌های ماندهٔ امروز: <b>${rep.remaining_subjects.map(esc).join("، ")}</b></p>` : ""}
      </div>
      <div class="report-section"><h4 class="sub-title">⏱ مطالعه به تفکیک درس</h4>
        ${tableHTML(["درس", "مدت"], Object.entries(rep.by_subject || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(k), fmtMin(v)]))}
      </div>
      <div class="report-section"><h4 class="sub-title">📋 پارت‌ها و جلسات</h4>
        ${tableHTML(["درس", "مبحث", "مدت برنامه", "وضعیت", "تست", "خلاصهٔ گزارش"],
        (rep.parts || []).map(p => [esc(p.subject), esc(p.topic || "—"), faNum(p.duration) + " دقیقه",
          ({ done: "انجام شد", running: "در حال اجرا", pending: "در انتظار", skipped: "رد شد" })[p.status],
          (rep.sessions || []).filter(s => s.plan_id === p.id).reduce((a, s) => a + s.tests_count, 0),
          esc((rep.sessions || []).filter(s => s.plan_id === p.id).map(s => s.summary).join(" ") || "—")]))}
      </div>
      <div class="report-section"><h4 class="sub-title">📝 آزمون‌های امروز</h4>
        ${tableHTML(["آزمون", "درس", "مبحث", "کل", "درست", "غلط", "نمره", "درصد"],
        (rep.exams || []).map(e => ["دستی", e.kind === "comprehensive" ? "جامع" : esc(e.subject), esc(e.topic || "—"), faNum(e.total), faNum(e.correct), faNum(e.wrong), faNum(e.score), faNum(e.percent) + "٪"]
          ).concat((rep.attempts || []).map(a => [esc(a.exam_title || "آزمون‌ساز"), esc(a.subject || "جامع"), "—", faNum(a.total), faNum(a.correct), faNum(a.wrong), faNum(a.score), faNum(a.percent) + "٪"])))}
      </div>
      ${rep.routine ? `<div class="report-section"><h4 class="sub-title">🌙 روتین: ${esc(rep.routine.title)}</h4>
        ${tableHTML(["مورد", "وضعیت"], rep.routine.items.map((it, i) => [esc(it), rep.routine.done[i] === "T" ? "✔ انجام شد" : "✖"]))}</div>` : ""}
      <div class="report-section"><h4 class="sub-title">🌐 اینترنت به تفکیک ساعت</h4>
        ${tableHTML(["ساعت", "مدت اتصال"], Object.entries(net.by_hour || {}).sort((a, b) => a[0] - b[0]).map(([h, v]) => [faNum(h) + ":۰۰", fmtMin(v / 60)]))}
      </div>
      <div class="report-section"><h4 class="sub-title">💻 برنامه‌های رایانه</h4>
        ${tableHTML(["برنامه", "مدت"], (rep.apps || []).map(a => [esc(a.app), fmtMin(a.seconds / 60)]))}
      </div>
      <div class="report-section"><h4 class="sub-title">🔔 رویدادها</h4>
        ${tableHTML(["ساعت", "رویداد"], (rep.events || []).slice(0, 15).map(e => [faNum(e.time), esc(e.message)]))}
      </div>`;
  } else {
    const t = rep.totals || {};
    body.innerHTML = `
      <div class="report-section">
        <p class="muted" style="margin-bottom:10px">از <b>${esc(rep.fa_start)}</b> تا <b>${esc(rep.fa_end)}</b></p>
        <div class="rep-stats">
          ${statCell(fmtMin(t.minutes), "مطالعهٔ کل")}
          ${statCell(faNum(t.tests), "تست")}
          ${statCell(faNum(t.parts_done) + " از " + faNum(t.parts_total), "پارت‌ها")}
          ${statCell(faNum(t.active_days) + " از " + faNum(t.days_count), "روزهای فعال")}
          ${statCell(t.exam_avg == null ? "—" : faNum(t.exam_avg) + "٪", "میانگین آزمون")}
          ${statCell(t.sleep_avg == null ? "—" : faNum(t.sleep_avg) + " ساعت", "میانگین خواب")}
          ${statCell(faNum(t.net_minutes) + " دقیقه", "اینترنت")}
          ${statCell(faNum(t.net_mb) + " MB", "حجم داده")}
        </div>
      </div>
      <div class="report-section"><h4 class="sub-title">⏱ مطالعه به تفکیک درس</h4>
        ${tableHTML(["درس", "مدت"], Object.entries(t.per_subject || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(k), fmtMin(v)]))}
      </div>
      <div class="report-section"><h4 class="sub-title">📈 روند روزها</h4>
        ${tableHTML(["روز", "مطالعه", "تست", "پارت‌ها", "میانگین آزمون", "خواب", "اینترنت"],
        (rep.days || []).map(d => [esc(d.fa_date) + " (" + esc(d.weekday) + ")", fmtMin(d.minutes), faNum(d.tests),
          faNum(d.parts_done) + " از " + faNum(d.parts_total),
          d.exam_avg == null ? "—" : faNum(d.exam_avg) + "٪",
          d.sleep_hours == null ? "—" : faNum(d.sleep_hours) + " ساعت", faNum(d.net_minutes) + " دقیقه"]))}
      </div>`;
  }
}

/* ============================================================
   یادداشت‌ها (کلاس‌های استریم)
   ============================================================ */
VIEWS.notes = async () => {
  fillSubjects();
  await renderNotes();
};

async function renderNotes() {
  const notes = (await api("get_notes")) || [];
  $("#note-list").innerHTML = notes.map(n => `
    <div class="note-card">
      <div class="note-title"><span>🎬 ${esc(n.title)}</span>
        <button class="btn ghost sm" onclick="removeNote(${n.id})">🗑</button></div>
      ${n.subject ? `<span class="chip acc">${esc(n.subject)}</span>` : ""}
      ${n.description ? `<p class="muted small">${esc(n.description)}</p>` : ""}
      <div class="note-links">
        ${(n.links || []).map(l => `<button class="note-link" onclick="openLink('${esc(l)}')">▶ ${esc(l)}</button>`).join("") || '<span class="muted small">لینکی ثبت نشده</span>'}
      </div>
    </div>`).join("") || '<p class="muted small">هنوز یادداشتی ثبت نشده است.</p>';
}
window.openLink = url => api("open_external", url);
window.removeNote = async id => {
  if (!confirm("این یادداشت حذف شود؟")) return;
  await api("delete_note", id); renderNotes();
};

/* ============================================================
   تنظیمات
   ============================================================ */
const DAY_PICKS = [
  { py: 5, name: "شنبه" }, { py: 6, name: "یکشنبه" }, { py: 0, name: "دوشنبه" },
  { py: 1, name: "سه‌شنبه" }, { py: 2, name: "چهارشنبه" }, { py: 3, name: "پنج‌شنبه" }, { py: 4, name: "جمعه" },
];

VIEWS.settings = async () => {
  const st = APP.state;
  if (!st) return;
  fillSubjects();
  const s = st.settings || {};
  $("#set-net-limit").value = s.net_limit_minutes || 60;
  $("#set-alert-cooldown").value = s.alert_cooldown_minutes || 30;
  $("#set-routine-mins").value = s.routine_remind_minutes || 10;
  $("#set-routine-time").value = s.routine_remind_time || "22:00";
  $("#set-sleep-time").value = s.sleep_remind_time || "23:30";
  $("#set-sleep-goal").value = s.sleep_goal_hours || 7;
  $("#set-daily-target").value = s.daily_target_minutes || 360;
  $("#set-block-method").value = s.block_method || "adapters";
  $("#set-autostart").checked = String(s.autostart) === "1";
  APP.schedDays = [];
  renderDayPick();
  await renderNetPanel();
  renderScheduleList();
};

function renderDayPick() {
  $("#sched-days").innerHTML = DAY_PICKS.map(d =>
    `<label class="${APP.schedDays.includes(d.py) ? "on" : ""}" onclick="toggleSchedDay(${d.py}, this)">
       <input type="checkbox" ${APP.schedDays.includes(d.py) ? "checked" : ""} style="width:auto"> ${d.name}</label>`).join("");
}
window.toggleSchedDay = (py, el) => {
  const i = APP.schedDays.indexOf(py);
  if (i >= 0) APP.schedDays.splice(i, 1); else APP.schedDays.push(py);
  el.classList.toggle("on");
};

async function renderNetPanel() {
  const st = APP.state;
  const ns = st.net_status || {};
  const netMin = Math.round(st.net.minutes);
  $("#net-panel").innerHTML = `
    <div class="net-status-line">
      ${ns.blocked ? "🔒 اینترنت این لحظه <b style='color:var(--danger)'>قطع است</b>" :
      "🌐 اینترنت این لحظه <b style='color:var(--ok)'>وصل است</b>"}
      <div class="muted small" style="margin-top:6px">آداپتورها: ${(ns.adapters || []).map(a => esc(a.name) + (a.up ? " ✓" : " ✖")).join("، ") || "—"}</div>
    </div>
    <div class="row gap">
      ${ns.blocked
      ? '<button class="btn ok big" onclick="quickToggle(false)">🔓 وصل کردن</button>'
      : '<button class="btn danger big" onclick="quickToggle(true)">🔒 قطع کامل اینترنت</button>'}
    </div>`;
}
window.quickToggle = async block => {
  if (block && !confirm("اینترنت به‌طور کامل قطع شود؟")) return;
  const r = await api("net_toggle", block);
  if (r && r.ok) {
    toast(block ? "🔒 اینترنت قطع شد" : "🔓 اینترنت وصل شد", block ? "warn" : "ok");
    await refreshState(); await renderNetPanel(); updateNetPill(APP.state);
  }
};

async function renderScheduleList() {
  const s = (APP.state.settings || {}).block_schedule;
  let sched = [];
  try { sched = JSON.parse(s || "[]"); } catch (e) { sched = []; }
  $("#schedule-list").innerHTML = sched.map((w, i) => `
    <div class="sched-item">
      <span class="times">${faNum(w.start)} → ${faNum(w.end)}</span>
      <span class="muted small">${(w.days && w.days.length) ? w.days.map(d => (DAY_PICKS.find(x => x.py === d) || {}).name).join("، ") : "همهٔ روزها"}</span>
      <button class="btn ghost sm" style="margin-inline-start:auto" onclick="removeSched(${i})">✕</button>
    </div>`).join("") || '<p class="muted small">بازه‌ای تنظیم نشده است.</p>';
  window.__sched = sched;
}
window.removeSched = async i => {
  window.__sched.splice(i, 1);
  await api("save_settings", { block_schedule: JSON.stringify(window.__sched) });
  await refreshState();
  renderScheduleList();
};

/* ============================================================
   اتصال رویدادها
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  /* برنامه‌ریزی */
  $("#plan-date").value = todayStr();
  $("#plan-list-date").value = todayStr();
  $("#plan-list-date").onchange = renderPlanList;
  $("#plan-add").onclick = async () => {
    const subject = $("#plan-subject").value;
    const topic = $("#plan-topic").value.trim();
    const duration = Number($("#plan-duration").value) || 30;
    const date = $("#plan-date").value || todayStr();
    if (!subject) { toast("درس را انتخاب کن", "warn"); return; }
    await api("add_plan", date, subject, topic, duration);
    $("#plan-topic").value = "";
    toast("پارت به برنامهٔ " + jalaliString(date) + " اضافه شد ✅", "ok");
    if (date === todayStr()) await refreshState();
    renderPlanList();
    confetti(40);
  };
  $("#new-subject-btn").onclick = async () => {
    const name = $("#new-subject-input").value.trim();
    if (!name) return;
    const r = await api("add_subject", name);
    $("#new-subject-input").value = "";
    if (APP.state) APP.state.subjects = (r && r.subjects) || APP.state.subjects;
    fillSubjects();
    toast("درس «" + name + "» اضافه شد 📚", "ok");
  };

  /* روتین */
  $("#routine-date").onchange = loadRoutineEditor;
  $("#routine-add-item").onclick = () => {
    const v = $("#routine-new-item").value.trim();
    if (!v) return;
    APP.routineDraft.push(v);
    $("#routine-new-item").value = "";
    renderRoutineEditor();
  };
  $("#routine-save").onclick = async () => {
    await api("save_routine", APP.routineDraft, $("#routine-title").value.trim() || "روتین شبانه", $("#routine-date").value || todayStr());
    toast("روتین ذخیره شد 🌙", "ok");
    confetti(50);
    await refreshState();
    renderRoutineChecklist();
  };

  /* آزمون‌ها */
  ["#exam-total", "#exam-correct", "#exam-wrong"].forEach(s => {
    $(s).addEventListener("input", updateExamPreview);
  });
  $("#exam-kind").onchange = () => {
    const comprehensive = $("#exam-kind").value === "comprehensive";
    $("#exam-subject").disabled = comprehensive;
    $("#exam-topic").placeholder = comprehensive ? "مباحث هر درس را با ویرگول بنویس" : "با ویرگول جدا کن: ژنتیک، اکوسیستم";
  };
  $("#exam-add").onclick = async () => {
    const kind = $("#exam-kind").value;
    const subject = kind === "comprehensive" ? "" : $("#exam-subject").value;
    const topic = $("#exam-topic").value.trim();
    const total = Number($("#exam-total").value), correct = Number($("#exam-correct").value), wrong = Number($("#exam-wrong").value);
    if (!total || correct + wrong > total) { toast("مقادیر درست/غلط را چک کن — مجموعشان از کل بیشتر است!", "warn"); return; }
    const r = await api("add_exam", kind, subject, topic, total, correct, wrong);
    if (r && r.ok) {
      toast("آزمون ثبت شد: نمرهٔ " + faNum(r.score) + " — درصد " + faNum(r.percent) + "٪ 📝", "ok");
      confetti(r.percent >= 50 ? 160 : 70);
      $("#exam-correct").value = 0; $("#exam-wrong").value = 0;
      updateExamPreview();
      await refreshState();
      renderExamList();
    }
  };
  ["#exam-filter-subject", "#exam-filter-kind", "#exam-filter-source"].forEach(s => {
    $(s).onchange = renderExamList;
  });

  /* آزمون‌ساز */
  $("#bexam-create").onclick = async () => {
    const title = $("#bexam-title").value.trim();
    const kind = $("#bexam-kind").value;
    const subject = kind === "comprehensive" ? "" : $("#bexam-subject").value;
    if (!title) { toast("عنوان آزمون را بنویس", "warn"); return; }
    const r = await api("create_built_exam", title, kind, subject);
    if (r && r.ok) {
      toast("آزمون ساخته شد — حالا سؤال‌هایش را با اسکرین‌شات اضافه کن 🖼", "ok");
      $("#bexam-title").value = "";
      $("#question-editor").classList.remove("hidden");
      APP.currentExam = { id: r.exam_id, title, questions: [] };
      $("#qe-title").textContent = title;
      renderQuestionThumbs([]);
    }
  };
  $("#qe-done").onclick = () => {
    $("#question-editor").classList.add("hidden");
    APP.currentExam = null;
    renderBuiltExams();
    toast("آزمون ذخیره شد — هر وقت خواستی از تب آزمون‌ساز برگزارش کن 🎯", "ok");
  };
  $("#q-file").onchange = e => {
    const f = e.target.files[0];
    if (f) fileToDataUrl(f, setQuestionImage);
  };
  const drop = $("#q-drop");
  drop.onclick = e => { if (e.target.tagName !== "INPUT") $("#q-file").click(); };
  ["dragover", "dragenter"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("drag"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("drag"); }));
  drop.addEventListener("drop", e => {
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && f.type.startsWith("image/")) fileToDataUrl(f, setQuestionImage);
  });
  document.addEventListener("paste", e => {
    if (APP.view !== "builder") return;
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const it of items) {
      if (it.type && it.type.startsWith("image/")) {
        const f = it.getAsFile();
        if (f) { fileToDataUrl(f, setQuestionImage); toast("اسکرین‌شات چسبانده شد 📷", "ok"); }
        e.preventDefault();
        break;
      }
    }
  });
  $("#q-add").onclick = async () => {
    if (!APP.currentExam) return;
    const img = $("#q-preview").src;
    const subject = $("#q-subject").value;
    const topic = $("#q-topic").value.trim();
    const correct = Number($("#q-correct").value);
    if (!img || !img.startsWith("data:image")) { toast("اول تصویر سؤال را اضافه کن", "warn"); return; }
    const r = await api("add_question", APP.currentExam.id, subject, topic, img, correct);
    if (r && r.ok) {
      toast("سؤال " + faNum((APP.currentExam.questions || []).length + 1) + " اضافه شد ✅", "ok");
      APP.currentExam.questions = APP.currentExam.questions || [];
      APP.currentExam.questions.push({ id: Date.now(), image: img, subject, topic, correct_option: correct });
      $("#q-preview").classList.add("hidden");
      $("#q-preview").src = "";
      $("#q-topic").value = "";
      $("#q-add").disabled = true;
      const qs = (await api("get_built_exam", APP.currentExam.id, true));
      if (qs && qs.ok) renderQuestionThumbs(qs.exam.questions);
      else renderQuestionThumbs(APP.currentExam.questions);
    }
  };
  $("#bexam-filter-subject").onchange = renderBuiltExams;
  $("#bexam-filter-kind").onchange = renderBuiltExams;

  /* گزارش‌ها */
  $$("#report-tabs .tab").forEach(t => t.onclick = () => {
    $$("#report-tabs .tab").forEach(x => x.classList.remove("active"));
    t.classList.add("active");
    APP.reportKind = t.dataset.kind;
    renderReport();
  });
  $("#report-date").onchange = renderReport;
  $("#report-export").onclick = async () => {
    const date = $("#report-date").value || todayStr();
    const r = await api("export_report", APP.reportKind, date);
    if (r && r.ok) toast("فایل Word ذخیره شد: " + r.path + " 📄", "ok", 8000);
    else if (r && r.canceled) toast("ذخیره لغو شد", "warn");
    else toast("خطا در ساخت فایل Word" + (r && r.error ? ": " + r.error : ""), "danger");
  };

  /* یادداشت‌ها */
  $("#note-add-link").onclick = () => {
    const v = $("#note-link-input").value.trim();
    if (!v) return;
    APP.noteLinks.push(v);
    $("#note-link-input").value = "";
    $("#note-links").innerHTML = APP.noteLinks.map((l, i) =>
      `<span class="chip acc">${esc(l.slice(0, 40))} <b style="cursor:pointer" onclick="removeNoteLink(${i})">✕</b></span>`).join("");
  };
  window.removeNoteLink = i => {
    APP.noteLinks.splice(i, 1);
    $("#note-links").innerHTML = APP.noteLinks.map((l, i) =>
      `<span class="chip acc">${esc(l.slice(0, 40))} <b style="cursor:pointer" onclick="removeNoteLink(${i})">✕</b></span>`).join("");
  };
  $("#note-add").onclick = async () => {
    const title = $("#note-title").value.trim();
    if (!title) { toast("عنوان یادداشت را بنویس", "warn"); return; }
    const r = await api("add_note", title, $("#note-subject").value, APP.noteLinks.slice(), $("#note-desc").value.trim());
    if (r && r.ok) {
      toast("یادداشت ذخیره شد 🎬", "ok");
      $("#note-title").value = ""; $("#note-desc").value = "";
      APP.noteLinks = [];
      $("#note-links").innerHTML = "";
      renderNotes();
    }
  };

  /* تنظیمات */
  $("#sched-add").onclick = async () => {
    const start = $("#sched-start").value, end = $("#sched-end").value;
    if (!start || !end) { toast("بازهٔ زمانی را کامل کن", "warn"); return; }
    window.__sched = window.__sched || [];
    window.__sched.push({ start, end, days: APP.schedDays.slice() });
    await api("save_settings", { block_schedule: JSON.stringify(window.__sched) });
    await refreshState();
    renderScheduleList();
    toast("بازهٔ قطع اینترنت اضافه شد ⏰", "ok");
  };
  $("#settings-save").onclick = async () => {
    const patch = {
      net_limit_minutes: Number($("#set-net-limit").value) || 60,
      alert_cooldown_minutes: Number($("#set-alert-cooldown").value) || 30,
      routine_remind_minutes: Number($("#set-routine-mins").value) || 10,
      routine_remind_time: $("#set-routine-time").value || "22:00",
      sleep_remind_time: $("#set-sleep-time").value || "23:30",
      sleep_goal_hours: Number($("#set-sleep-goal").value) || 7,
      daily_target_minutes: Number($("#set-daily-target").value) || 360,
      block_method: $("#set-block-method").value,
      autostart: $("#set-autostart").checked ? "1" : "0",
    };
    await api("save_settings", patch);
    await refreshState();
    confetti(60);
    toast("تنظیمات ذخیره شد ⚙️", "ok");
  };
  $("#open-data-folder").onclick = () => api("open_external", "@data");
});
