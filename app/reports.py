# -*- coding: utf-8 -*-
"""تجمیع گزارش‌های روزانه/هفتگی/ماهانه، پیشرفت مبحث‌ها و ساخت خروجی Word"""
import json
from datetime import datetime, timedelta

from .database import score_and_percent


def week_start(d):
    """شنبهٔ ابتدای هفته (هفتهٔ ایرانی از شنبه شروع می‌شود)"""
    wd = d.weekday()  # Monday=0 .. Sunday=6
    return d - timedelta(days=(wd - 5) % 7)


JMONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
           "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]
WDAYS = ["دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه", "یکشنبه"]


def g2j(gy, gm, gd):
    """تبدیل میلادی به جلالی (الگوریتم استاندارد)"""
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + (365 * gy) + ((gy2 + 3) // 4) - ((gy2 + 99) // 100) + ((gy2 + 399) // 400) \
        + gd + g_d_m[gm - 1]
    jy = -1595 + (33 * (days // 12053))
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm = 1 + (days // 31)
        jd = 1 + (days % 31)
    else:
        jm = 7 + ((days - 186) // 30)
        jd = 1 + ((days - 186) % 30)
    return jy, jm, jd


def fa_date(s):
    try:
        d = datetime.strptime(s, "%Y-%m-%d").date()
        jy, jm, jd = g2j(d.year, d.month, d.day)
        return "%d %s %d" % (jd, JMONTHS[jm - 1], jy)
    except Exception:
        return s


def fa_weekday(s):
    try:
        d = datetime.strptime(s, "%Y-%m-%d").date()
        return WDAYS[d.weekday()]
    except Exception:
        return ""


def mb(bytes_v):
    return round((bytes_v or 0) / (1024 * 1024.0), 1)


def fmt_minutes(m):
    m = int(round(m or 0))
    return "%d ساعت و %d دقیقه" % (m // 60, m % 60) if m >= 60 else "%d دقیقه" % m


def day_stats(db, d):
    """آمار کامل یک روز"""
    date_s = d if isinstance(d, str) else d.strftime("%Y-%m-%d")
    parts = db.plans_of(date_s)
    sessions = db.sessions_of(date_s)
    by_subject = {}
    tests = 0
    minutes = 0.0
    goal_stat = {"yes": 0, "partial": 0, "no": 0}
    for s in sessions:
        sub = s.get("subject") or "سایر"
        by_subject[sub] = round(by_subject.get(sub, 0) + (s["minutes"] or 0), 1)
        tests += s["tests_count"] or 0
        minutes += s["minutes"] or 0
        g = s["goal_done"] if s["goal_done"] in goal_stat else "yes"
        goal_stat[g] += 1
    done = sum(1 for p in parts if p["status"] == "done")
    remaining = [p for p in parts if p["status"] in ("pending", "running")]
    remaining_subjects = sorted({p["subject"] for p in remaining})
    sleep = db.sleep_of(date_s)
    routine = db.routine_of(date_s)
    routine_done = sum(1 for x in (routine["done"] if routine else []) if x == "T")
    exams = db.exams_of(date_s)
    attempts = db.attempts_of(date_s)
    net = db.net_usage_of(date_s)
    apps = db.app_usage_of(date_s, 12)
    events = db.events_of(date_s)
    exam_avg = round(sum(e["percent"] for e in exams) / len(exams), 1) if exams else None
    return {
        "date": date_s, "fa_date": fa_date(date_s), "weekday": fa_weekday(date_s),
        "parts": parts, "sessions": sessions, "by_subject": by_subject,
        "minutes": round(minutes, 1), "tests": tests, "goal_stat": goal_stat,
        "parts_total": len(parts), "parts_done": done,
        "remaining_count": len(remaining), "remaining_subjects": remaining_subjects,
        "sleep": sleep, "routine": routine, "routine_done": routine_done,
        "routine_total": len(routine["items"]) if routine else 0,
        "exams": exams, "attempts": attempts, "exam_avg": exam_avg,
        "net": net, "apps": apps, "events": events,
    }


def daily_report(db, date_s):
    return day_stats(db, date_s)


def range_report(db, start_s, end_s):
    """گزارش تجمیعی چند روز (هفتگی/ماهانه)"""
    start = datetime.strptime(start_s, "%Y-%m-%d").date()
    end = datetime.strptime(end_s, "%Y-%m-%d").date()
    days = []
    tot_minutes = 0.0
    tot_tests = 0
    tot_parts = tot_done = 0
    tot_net = 0
    tot_rx = tot_tx = 0
    per_subject = {}
    exams_all = []
    attempts_all = []
    sleeps = []
    routines_done = routines_total = 0
    cur = start
    while cur <= end:
        ds = cur.strftime("%Y-%m-%d")
        st = day_stats(db, ds)
        days.append({
            "date": ds, "fa_date": st["fa_date"], "weekday": st["weekday"],
            "minutes": st["minutes"], "tests": st["tests"],
            "parts_total": st["parts_total"], "parts_done": st["parts_done"],
            "exam_avg": st["exam_avg"],
            "net_minutes": round(st["net"]["seconds"] / 60.0, 1),
            "sleep_hours": st["sleep"]["hours"] if st["sleep"] else None,
        })
        tot_minutes += st["minutes"]
        tot_tests += st["tests"]
        tot_parts += st["parts_total"]
        tot_done += st["parts_done"]
        tot_net += st["net"]["seconds"]
        tot_rx += st["net"]["rx"]
        tot_tx += st["net"]["tx"]
        for k, v in st["by_subject"].items():
            per_subject[k] = round(per_subject.get(k, 0) + v, 1)
        exams_all += st["exams"]
        attempts_all += st["attempts"]
        if st["sleep"]:
            sleeps.append(st["sleep"])
        routines_done += st["routine_done"]
        routines_total += st["routine_total"]
        cur += timedelta(days=1)
    exam_avg = round(sum(e["percent"] for e in exams_all) / len(exams_all), 1) if exams_all else None
    attempt_avg = round(sum(a["percent"] for a in attempts_all) / len(attempts_all), 1) if attempts_all else None
    sleep_avg = round(sum(s["hours"] for s in sleeps) / len(sleeps), 1) if sleeps else None
    active_days = sum(1 for dd in days if dd["minutes"] > 0)
    return {
        "start": start_s, "end": end_s,
        "fa_start": fa_date(start_s), "fa_end": fa_date(end_s),
        "days": days,
        "totals": {
            "minutes": round(tot_minutes, 1), "tests": tot_tests,
            "parts_total": tot_parts, "parts_done": tot_done,
            "net_minutes": round(tot_net / 60.0, 1),
            "net_mb": mb(tot_rx + tot_tx),
            "per_subject": per_subject,
            "exam_avg": exam_avg, "attempt_avg": attempt_avg,
            "exam_count": len(exams_all), "attempt_count": len(attempts_all),
            "sleep_avg": sleep_avg,
            "routines_done": routines_done, "routines_total": routines_total,
            "active_days": active_days, "days_count": len(days),
        },
    }


def weekly_report(db, date_s):
    s = week_start(datetime.strptime(date_s, "%Y-%m-%d").date())
    return range_report(db, s.strftime("%Y-%m-%d"), date_s)


def monthly_report(db, date_s):
    d = datetime.strptime(date_s, "%Y-%m-%d").date()
    first = d.replace(day=1)
    return range_report(db, first.strftime("%Y-%m-%d"), date_s)


def get_report(db, kind, date_s):
    if kind == "daily":
        return daily_report(db, date_s)
    if kind == "weekly":
        return weekly_report(db, date_s)
    return monthly_report(db, date_s)


def topic_progress(db, subject):
    """روند درصد آزمون‌های هر مبحث یک درس (برای نمودار پیشرفت)"""
    topics = {}

    def add(topic, date_s, percent, label):
        topic = (topic or "").strip() or "عمومی"
        topics.setdefault(topic, []).append({"date": date_s, "percent": percent, "label": label})

    for e in db.get_exams(subject=subject, limit=500):
        if e["source"] != "manual":
            continue
        raw = (e["topic"] or "").replace("،", ",").replace("\n", ",")
        names = [t.strip() for t in raw.split(",") if t.strip()]
        for t in (names or ["عمومی"]):
            add(t, e["date"], e["percent"], fa_date(e["date"]))
    for a in db.get_attempts(subject=subject, limit=500):
        try:
            details = json.loads(a["answers"] or "[]")
        except Exception:
            details = []
        per = {}
        for q in details:
            t = (q.get("topic") or "").strip() or "عمومی"
            b = per.setdefault(t, {"c": 0, "w": 0, "b": 0})
            if q.get("chosen") is None:
                b["b"] += 1
            elif q.get("correct"):
                b["c"] += 1
            else:
                b["w"] += 1
        for t, b in per.items():
            total = b["c"] + b["w"] + b["b"]
            if total:
                _, percent = score_and_percent(total, b["c"], b["w"])
                add(t, a["date"], percent,
                    fa_date(a["date"]) + " — " + (a.get("exam_title") or "آزمون"))
    for v in topics.values():
        v.sort(key=lambda x: x["date"])
    summary = {t: {"count": len(v), "best": max(x["percent"] for x in v),
                   "last": v[-1]["percent"], "first": v[0]["percent"]}
               for t, v in topics.items()}
    return {"subject": subject, "topics": topics, "summary": summary}


# ================= خروجی Word =================
from docx import Document  # noqa: E402
from docx.shared import Pt, Cm, RGBColor  # noqa: E402
from docx.enum.text import WD_ALIGN_PARAGRAPH  # noqa: E402
from docx.enum.table import WD_TABLE_ALIGNMENT  # noqa: E402
from docx.oxml.ns import qn  # noqa: E402
from docx.oxml import OxmlElement  # noqa: E402

ACCENT = RGBColor(0x6D, 0x5A, 0xF0)
DARK = RGBColor(0x1F, 0x24, 0x3B)
STATUS_FA = {"done": "انجام شد", "running": "در حال اجرا", "pending": "در انتظار", "skipped": "رد شد"}
GOAL_FA = {"yes": "کامل", "partial": "نیمه", "no": "ناتمام"}


def _rtl_par(p):
    pPr = p._p.get_or_add_pPr()
    bidi = OxmlElement("w:bidi")
    pPr.append(bidi)
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT


def _style_run(run, size=11, bold=False, color=None, font="Tahoma"):
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = color
    rPr = run._r.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.append(rFonts)
    rFonts.set(qn("w:cs"), font)
    szCs = OxmlElement("w:szCs")
    szCs.set(qn("w:val"), str(int(size * 2)))
    rPr.append(szCs)
    if bold:
        rPr.append(OxmlElement("w:bCs"))
    rPr.append(OxmlElement("w:rtl"))


def _p(doc, text="", size=11, bold=False, color=None, space_after=6, align=None):
    par = doc.add_paragraph()
    _rtl_par(par)
    if align is not None:
        par.alignment = align
    par.paragraph_format.space_after = Pt(space_after)
    run = par.add_run(text)
    _style_run(run, size=size, bold=bold, color=color)
    return par


def _heading(doc, text, size=15):
    return _p(doc, text, size=size, bold=True, color=ACCENT, space_after=8)


def _table(doc, headers, rows):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        par = hdr[i].paragraphs[0]
        _rtl_par(par)
        run = par.add_run(h)
        _style_run(run, size=10, bold=True, color=DARK)
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:fill"), "E7E5F8")
        hdr[i]._tc.get_or_add_tcPr().append(shd)
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            par = cells[i].paragraphs[0]
            _rtl_par(par)
            run = par.add_run("" if v is None else str(v))
            _style_run(run, size=10)
    return t


def build_word_report(db, kind, date_s, out_path):
    """ساخت فایل Word گزارش با جزئیات کامل"""
    doc = Document()
    sec = doc.sections[0]
    sec.right_margin = Cm(2)
    sec.left_margin = Cm(2)

    kind_fa = {"daily": "روزانه", "weekly": "هفتگی", "monthly": "ماهانه"}[kind]
    _p(doc, "برنامهٔ دیسیپلین", size=11, bold=True, color=ACCENT,
       align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "گزارش %s مطالعه" % kind_fa, size=20, bold=True, color=DARK,
       align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4)
    if kind == "daily":
        st = daily_report(db, date_s)
        _p(doc, "%s — %s (%s)" % (st["fa_date"], st["weekday"], date_s), size=12,
           align=WD_ALIGN_PARAGRAPH.CENTER, space_after=12)
        _daily_body(doc, st)
    else:
        rep = weekly_report(db, date_s) if kind == "weekly" else monthly_report(db, date_s)
        _p(doc, "از %s تا %s" % (rep["fa_start"], rep["fa_end"]), size=12,
           align=WD_ALIGN_PARAGRAPH.CENTER, space_after=12)
        _range_body(doc, rep)
    doc.save(out_path)
    return out_path


def _daily_body(doc, st):
    net_min = int(st["net"]["seconds"] // 60)
    _heading(doc, "خلاصهٔ روز")
    _table(doc,
           ["مطالعهٔ کل", "تعداد تست", "پارت انجام‌شده", "میانگین درصد آزمون", "خواب دیشب", "اینترنت", "روتین"],
           [[fmt_minutes(st["minutes"]), st["tests"],
             "%d از %d" % (st["parts_done"], st["parts_total"]),
             st["exam_avg"] if st["exam_avg"] is not None else "—",
             ("%s ساعت" % st["sleep"]["hours"]) if st["sleep"] else "ثبت نشده",
             "%d دقیقه (%s مگابایت)" % (net_min, mb(st["net"]["rx"] + st["net"]["tx"])),
             "%d از %d" % (st["routine_done"], st["routine_total"])]])
    if st["remaining_subjects"]:
        _p(doc, "درس‌های ماندهٔ امروز: " + "، ".join(st["remaining_subjects"]), space_after=10)

    _heading(doc, "ساعات مطالعه به تفکیک درس")
    if st["by_subject"]:
        _table(doc, ["درس", "مدت مطالعه"],
               [[k, fmt_minutes(v)] for k, v in sorted(st["by_subject"].items(), key=lambda x: -x[1])])
    else:
        _p(doc, "امروز جلسهٔ مطالعه‌ای ثبت نشده است.")

    _heading(doc, "جزئیات پارت‌های برنامهٔ امروز")
    rows = [[pt["pos"], pt["subject"], pt["topic"] or "—", "%d دقیقه" % pt["duration"],
             STATUS_FA.get(pt["status"], pt["status"])] for pt in st["parts"]]
    if rows:
        _table(doc, ["ترتیب", "درس", "مبحث", "زمان", "وضعیت"], rows)
    else:
        _p(doc, "برای امروز پارتی برنامه‌ریزی نشده بود.")

    _heading(doc, "جلسات مطالعه و گزارش هر پارت")
    rows = []
    for s in st["sessions"]:
        rows.append([s.get("subject") or "—", s.get("topic") or "—",
                     (s.get("started_at") or "")[11:16] + " تا " + (s.get("ended_at") or "")[11:16],
                     fmt_minutes(s["minutes"]), s["tests_count"],
                     GOAL_FA.get(s["goal_done"], s["goal_done"]),
                     (s.get("summary") or "—")])
    if rows:
        _table(doc, ["درس", "مبحث", "بازه", "مدت", "تست", "اجرا", "خلاصهٔ گزارش"], rows)

    _heading(doc, "آزمون‌های امروز")
    rows = []
    for e in st["exams"]:
        rows.append(["آزمون دستی", "جامع" if e["kind"] == "comprehensive" else e["subject"],
                     e["topic"] or "—", e["total"], e["correct"], e["wrong"],
                     e["score"], "%s%%" % e["percent"]])
    for a in st["attempts"]:
        rows.append([a.get("exam_title") or "آزمون‌ساز", a.get("subject") or "جامع", "—",
                     a["total"], a["correct"], a["wrong"], a["score"], "%s%%" % a["percent"]])
    if rows:
        _table(doc, ["آزمون", "درس", "مبحث", "کل", "درست", "غلط", "نمره", "درصد"], rows)
    else:
        _p(doc, "امروز آزمونی برگزار نشده است.")

    if st["routine"]:
        _heading(doc, "روتین: %s" % st["routine"]["title"])
        rows = [[it, "✔ انجام شد" if dv == "T" else "✖ انجام نشد"]
                for it, dv in zip(st["routine"]["items"], st["routine"]["done"])]
        _table(doc, ["مورد روتین", "وضعیت"], rows)

    _heading(doc, "مصرف اینترنت به تفکیک ساعت")
    if st["net"]["by_hour"]:
        rows = [[h + ":00", fmt_minutes(v // 60)]
                for h, v in sorted(st["net"]["by_hour"].items(), key=lambda x: int(x[0]))]
        _table(doc, ["ساعت", "مدت اتصال"], rows)
    else:
        _p(doc, "اتصال اینترنتی امروز ثبت نشده است.")

    _heading(doc, "مصرف برنامه‌های رایانه")
    if st["apps"]:
        _table(doc, ["برنامه", "مدت استفاده"],
               [[a["app"], fmt_minutes(a["seconds"] // 60)] for a in st["apps"]])
    else:
        _p(doc, "استفاده از برنامه‌ها ثبت نشده است.")

    if st["events"]:
        _heading(doc, "رویدادهای امروز")
        _table(doc, ["ساعت", "رویداد"],
               [[e["time"], e["message"]] for e in st["events"][:20]])


def _range_body(doc, rep):
    t = rep["totals"]
    _heading(doc, "خلاصهٔ دوره")
    _table(doc,
           ["مطالعهٔ کل", "تست‌ها", "پارت‌ها", "روزهای فعال", "میانگین درصد آزمون",
            "میانگین خواب", "اینترنت"],
           [[fmt_minutes(t["minutes"]), t["tests"],
             "%d از %d" % (t["parts_done"], t["parts_total"]),
             "%d از %d روز" % (t["active_days"], t["days_count"]),
             t["exam_avg"] if t["exam_avg"] is not None else "—",
             ("%s ساعت" % t["sleep_avg"]) if t["sleep_avg"] else "—",
             "%s دقیقه (%s مگابایت)" % (t["net_minutes"], t["net_mb"])]])
    if t["per_subject"]:
        _heading(doc, "مطالعه به تفکیک درس")
        _table(doc, ["درس", "مدت"],
               [[k, fmt_minutes(v)] for k, v in sorted(t["per_subject"].items(), key=lambda x: -x[1])])
    if t["exam_avg"] is not None or t["attempt_avg"] is not None:
        _heading(doc, "جمع‌بندی آزمون‌ها")
        _table(doc, ["نوع", "تعداد", "میانگین درصد"],
               [["آزمون دستی", t["exam_count"], t["exam_avg"] if t["exam_avg"] is not None else "—"],
                ["آزمون آزمون‌ساز", t["attempt_count"], t["attempt_avg"] if t["attempt_avg"] is not None else "—"]])
    if t["routines_total"]:
        _heading(doc, "روتین‌ها")
        _p(doc, "مجموع موارد انجام‌شدهٔ روتین: %d از %d" % (t["routines_done"], t["routines_total"]))

    _heading(doc, "روند روزها")
    rows = [[d["fa_date"] + " (" + d["weekday"] + ")", fmt_minutes(d["minutes"]), d["tests"],
             "%d از %d" % (d["parts_done"], d["parts_total"]),
             d["exam_avg"] if d["exam_avg"] is not None else "—",
             ("%s" % d["sleep_hours"]) if d["sleep_hours"] else "—",
             "%s دقیقه" % d["net_minutes"]]
            for d in rep["days"]]
    _table(doc, ["روز", "مطالعه", "تست", "پارت‌ها", "میانگین آزمون", "خواب", "اینترنت"], rows)
