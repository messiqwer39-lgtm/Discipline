/* نمودارهای سبک و انیمیشن‌دار بدون هیچ وابستگی خارجی */
"use strict";

function faNum(n) {
  return String(n).replace(/[0-9]/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]).replace(/\./g, "٫");
}

const CHART_COLORS = ["#6d5af0", "#a855f7", "#38bdf8", "#34d399", "#fbbf24", "#f87171", "#2dd4bf", "#f472b6"];

function _prepCanvas(canvas) {
  const wrap = canvas.parentElement;
  const w = Math.max(200, (wrap ? wrap.clientWidth : canvas.clientWidth) || 600);
  const h = Math.max(120, canvas.parentElement ? canvas.parentElement.clientHeight : 300) || 300;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function _anim(duration, onFrame) {
  const t0 = performance.now();
  function frame(now) {
    const t = Math.min(1, (now - t0) / duration);
    const ease = 1 - Math.pow(1 - t, 3);
    onFrame(ease);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ---------- نمودار خطی (روند پیشرفت مبحث‌ها) ---------- */
function drawLineChart(canvas, cfg) {
  const { ctx, w, h } = _prepCanvas(canvas);
  const padL = 44, padR = 16, padT = 18, padB = 34;
  const labels = cfg.labels || [];
  const series = (cfg.series || []).filter(s => s.points && s.points.length);
  if (!series.length) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#9aa3c7";
    ctx.font = "14px Vazirmatn, Tahoma";
    ctx.textAlign = "center";
    ctx.fillText("هنوز داده‌ای برای این درس ثبت نشده است", w / 2, h / 2);
    return;
  }
  const allVals = series.flatMap(s => s.points.map(p => p.y));
  let maxV = Math.max(...allVals, 100);
  let minV = Math.min(0, Math.min(...allVals));
  maxV = Math.max(maxV, minV + 10);
  const iw = w - padL - padR, ih = h - padT - padB;
  const xAt = i => padL + (labels.length <= 1 ? iw / 2 : (i * iw) / (labels.length - 1));
  const yAt = v => padT + ih - ((v - minV) / (maxV - minV)) * ih;

  function draw(k) {
    ctx.clearRect(0, 0, w, h);
    // شبکهٔ افقی
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.fillStyle = "#9aa3c7";
    ctx.font = "11px Vazirmatn, Tahoma";
    ctx.textAlign = "left";
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const v = minV + ((maxV - minV) * i) / steps;
      const y = yAt(v);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(faNum(Math.round(v)) + "٪", 6, y + 4);
    }
    // برچسب محور افقی
    ctx.textAlign = "center";
    labels.forEach((lb, i) => {
      if (labels.length > 12 && i % Math.ceil(labels.length / 8) !== 0) return;
      ctx.fillText(String(lb), xAt(i), h - 10);
    });
    // سری‌ها
    series.forEach((s, si) => {
      const n = s.points.length;
      const upto = Math.max(2, Math.ceil(n * k));
      ctx.beginPath();
      for (let i = 0; i < upto; i++) {
        const x = xAt(s.points[i].x);
        const y = yAt(s.points[i].y);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = s.color || CHART_COLORS[si % CHART_COLORS.length];
      ctx.lineWidth = 2.6;
      ctx.lineJoin = "round";
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // نقاط
      for (let i = 0; i < upto; i++) {
        const x = xAt(s.points[i].x);
        const y = yAt(s.points[i].y);
        ctx.beginPath();
        ctx.arc(x, y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      }
    });
  }
  _anim(cfg.duration || 950, draw);
}

/* ---------- نمودار میله‌ای ---------- */
function drawBarChart(canvas, cfg) {
  const { ctx, w, h } = _prepCanvas(canvas);
  const labels = cfg.labels || [];
  const values = cfg.values || [];
  const padL = 40, padR = 12, padT = 16, padB = 30;
  const iw = w - padL - padR, ih = h - padT - padB;
  const maxV = Math.max(...values, 1);
  const bw = iw / Math.max(labels.length, 1);

  function draw(k) {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.fillStyle = "#9aa3c7";
    ctx.font = "11px Vazirmatn, Tahoma";
    for (let i = 0; i <= 4; i++) {
      const v = (maxV * i) / 4;
      const y = padT + ih - (v / maxV) * ih;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.textAlign = "left";
      ctx.fillText(faNum(Math.round(v)), 6, y + 4);
    }
    labels.forEach((lb, i) => {
      const v = values[i] || 0;
      const bh = (v / maxV) * ih * k;
      const x = padL + i * bw + bw * 0.18;
      const y = padT + ih - bh;
      const grad = ctx.createLinearGradient(0, y, 0, padT + ih);
      grad.addColorStop(0, cfg.color || "#6d5af0");
      grad.addColorStop(1, cfg.color2 || "#a855f7");
      ctx.fillStyle = grad;
      const r = Math.min(7, bw * 0.3, bh);
      ctx.beginPath();
      ctx.moveTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r);
      ctx.arcTo(x + bw * 0.64, y, x + bw * 0.64, y + r, r);
      ctx.lineTo(x + bw * 0.64, padT + ih);
      ctx.lineTo(x, padT + ih);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#cdd3f2";
      ctx.textAlign = "center";
      ctx.fillText(String(lb), x + bw * 0.32, h - 8);
    });
  }
  _anim(cfg.duration || 850, draw);
}

/* ---------- نمودار دونات ---------- */
function drawDonut(canvas, cfg) {
  const { ctx, w, h } = _prepCanvas(canvas);
  const labels = cfg.labels || [];
  const values = cfg.values || [];
  const total = values.reduce((a, b) => a + b, 0);
  const cx = w / 2, cy = h / 2 - 12, r = Math.min(w, h) / 2 - 46, th = 26;

  function draw(k) {
    ctx.clearRect(0, 0, w, h);
    if (total <= 0) {
      ctx.fillStyle = "#9aa3c7";
      ctx.font = "14px Vazirmatn, Tahoma";
      ctx.textAlign = "center";
      ctx.fillText("هنوز مطالعه‌ای ثبت نشده است", w / 2, h / 2);
      return;
    }
    let a0 = -Math.PI / 2;
    let acc = 0;
    values.forEach((v, i) => {
      const frac = (v / total) * k;
      const a1 = a0 + (frac * Math.PI * 2);
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a1);
      ctx.strokeStyle = CHART_COLORS[i % CHART_COLORS.length];
      ctx.lineWidth = th;
      ctx.lineCap = "butt";
      ctx.stroke();
      acc += frac;
      a0 = a1;
    });
    ctx.fillStyle = "#eef1ff";
    ctx.font = "800 22px Vazirmatn, Tahoma";
    ctx.textAlign = "center";
    ctx.fillText(faNum(Math.round(total)) + " د", cx, cy - 2);
    ctx.font = "12px Vazirmatn, Tahoma";
    ctx.fillStyle = "#9aa3c7";
    ctx.fillText("کل مطالعه", cx, cy + 20);
    // راهنما
    const lx = 14, lh = 20;
    labels.forEach((lb, i) => {
      const y = h - (labels.length - i) * lh - 8;
      ctx.beginPath();
      ctx.arc(lx + 5, y + 5, 5, 0, Math.PI * 2);
      ctx.fillStyle = CHART_COLORS[i % CHART_COLORS.length];
      ctx.fill();
      ctx.textAlign = "right";
      ctx.fillStyle = "#cdd3f2";
      ctx.font = "12px Vazirmatn, Tahoma";
      ctx.fillText(lb + " — " + faNum(values[i]) + " دقیقه", w - 14, y + 9);
    });
  }
  _anim(cfg.duration || 900, draw);
}
