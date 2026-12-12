# -*- coding: utf-8 -*-
"""لایهٔ API در معرض دید جاوااسکریپت (pywebview js_api)"""
import os
import sys
import webbrowser
import json
import logging
import time
from datetime import datetime

import webview

from .database import Database, today, score_and_percent, data_dir
from .net_control import NetControl
from .monitor import Monitor
from .scheduler import Scheduler
from .reports import (get_report, topic_progress, build_word_report, fa_date, mb,
                      day_stats)
from . import notify


class Api:
    def __init__(self):
        self.db = Database()
        self.net = NetControl(self.db)
        self.monitor = Monitor(self.db, alert_cb=self._alert)
        self.scheduler = Scheduler(self.db, self.net, self._push)
        self.window = None
        self.monitor.start()
        self.scheduler.start()

    # ---------- ارتباط با فرانت‌اند ----------
    def set_window(self, window):
        self.window = window

    def _push(self, kind, payload=None):
        msg = json.dumps({"kind": kind, "payload": payload or {}}, ensure_ascii=False)
        if self.window:
            try:
                self.window.evaluate_js("window.dispatchFromPy && window.dispatchFromPy(%s)" % msg)
            except Exception:
                pass

    def _alert(self, title, message):
        notify.toast(title, message)
        self._push("net_alert", {"title": title, "message": message})

    def shutdown(self):
        """هنگام بستن برنامه: توقف نخ‌ها و اطمینان از وصل بودن اینترنت"""
        try:
            self.monitor.stop()
            self.scheduler.stop()
            self.net.unblock()
            self.db.close()
        except Exception:
            pass

    # ---------- داشبورد ----------
    def get_state(self):
        t0 = time.monotonic()
        try:
            st = self._build_state()
            logging.info("get_state ok in %.1f ms", (time.monotonic() - t0) * 1000)
            return st
        except Exception:
            # اگر اینجا لاگ نکنیم، خرابی فقط سمت JS دیده می‌شود (promise معلق/رد‌شده)
            logging.exception("get_state FAILED after %.1f ms", (time.monotonic() - t0) * 1000)
            raise

    def _build_state(self):
        d = today()
        st = day_stats(self.db, d)
        usage = self.db.net_usage_of(d)
        limit = int(float(self.db.get_setting("net_limit_minutes", "60") or 60))
        return {
            "date": d,
            "fa_date": fa_date(d),
            "minutes": st["minutes"], "by_subject": st["by_subject"],
            "tests": st["tests"], "goal_stat": st["goal_stat"],
            "parts_total": st["parts_total"], "parts_done": st["parts_done"],
            "remaining_count": st["remaining_count"],
            "remaining_subjects": st["remaining_subjects"],
            "parts": st["parts"], "sessions": st["sessions"],
            "sleep": st["sleep"], "routine": st["routine"],
            "exams": st["exams"], "attempts": st["attempts"],
            "net": {"seconds": usage["seconds"], "minutes": round(usage["seconds"] / 60.0, 1),
                    "mb": mb(usage["rx"] + usage["tx"]), "limit": limit,
                    "by_hour": usage["by_hour"]},
            "apps": st["apps"],
            "net_status": self.net.status(),
            "timer": self.scheduler.timer_info(),
            "settings": self.db.all_settings(),
            "subjects": self.db.subjects(),
        }

    def js_error(self, message):
        """خطاهای جاوااسکریپت فرانت‌اند را در app.log ثبت می‌کند"""
        logging.error("JS error: %s", message)
        return {"ok": True}

    # ---------- برنامهٔ مطالعه ----------
    def add_plan(self, date, subject, topic, duration):
        plan_id = self.db.add_plan(date or today(), subject, topic, int(duration or 30))
        return {"ok": True, "id": plan_id}

    def get_plans(self, date):
        return self.db.plans_of(date or today())

    def delete_plan(self, plan_id):
        self.db.delete_plan(int(plan_id))
        return True

    def skip_plan(self, plan_id):
        self.db.set_plan_status(int(plan_id), "skipped")
        return True

    def start_part(self, plan_id):
        plan = self.db.one("SELECT * FROM plans WHERE id=?", (int(plan_id),))
        if not plan:
            return {"ok": False, "error": "پارت یافت نشد"}
        self.db.set_plan_status(int(plan_id), "running")
        self.scheduler.start_timer(int(plan_id), plan["duration"])
        self.db.add_event("part_start",
                          "شروع پارت: %s — %s" % (plan["subject"], plan["topic"] or ""))
        self._push("part_started", {"plan": plan})
        return {"ok": True}

    def finish_part(self, tests_count, goal_done, summary):
        t = self.scheduler.timer_info()
        if not t:
            return {"ok": False, "error": "تایمری در جریان نیست"}
        plan = t["plan"] or {}
        minutes = t["elapsed"]
        started = datetime.fromtimestamp(t["started_at"]).strftime("%Y-%m-%d %H:%M:%S")
        ended = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.db.add_session(plan.get("id"), plan.get("date") or today(),
                            started, ended, minutes, int(tests_count or 0),
                            goal_done or "yes", summary or "")
        self.db.set_plan_status(plan.get("id"), "done")
        self.scheduler.cancel_timer()
        self.db.add_event(
            "part_done",
            "پارت «%s» انجام شد — %s، %d تست" % (
                plan.get("topic") or plan.get("subject") or "",
                fa_date(plan.get("date") or today()), int(tests_count or 0)))
        return {"ok": True, "minutes": minutes}

    def cancel_part(self):
        t = self.scheduler.timer_info()
        if t and t.get("plan"):
            self.db.set_plan_status(t["plan"]["id"], "pending")
        self.scheduler.cancel_timer()
        return True

    # ---------- خواب ----------
    def save_sleep(self, bedtime, wakeup, date=None):
        h = self.db.save_sleep(date or today(), bedtime, wakeup)
        self.db.add_event("sleep", "ثبت خواب: %s تا %s (%s ساعت)" % (bedtime, wakeup, h))
        return {"ok": True, "hours": h}

    # ---------- روتین ----------
    def save_routine(self, items, title="روتین شبانه", date=None):
        d = date or today()
        self.db.save_routine(d, title or "روتین شبانه", items or [])
        self.db.add_event("routine", "روتین امروز با %d مورد ذخیره شد" % len(items or []))
        return {"ok": True}

    def get_routine(self, date=None):
        return self.db.routine_of(date or today())

    def toggle_routine_item(self, index, date=None):
        done = self.db.toggle_routine_item(date or today(), int(index))
        return {"done": done}

    # ---------- آزمون دستی ----------
    def add_exam(self, kind, subject, topic, total, correct, wrong):
        score, percent = score_and_percent(total, correct, wrong)
        self.db.add_exam(today(), kind, subject, topic, total, correct, wrong)
        self.db.add_event("exam", "آزمون %s (%s) — درصد: %s" % (
            "جامع" if kind == "comprehensive" else subject, topic or "—", percent))
        return {"ok": True, "score": score, "percent": percent}

    def get_exams(self, subject=None, kind=None):
        return self.db.get_exams(subject, kind)

    def delete_exam(self, exam_id):
        self.db.delete_exam(int(exam_id))
        return True

    # ---------- آزمون‌ساز ----------
    def create_built_exam(self, title, kind, subject):
        exam_id = self.db.create_built_exam(today(), (title or "").strip() or "آزمون بدون عنوان",
                                            kind or "single", subject or "")
        return {"ok": True, "exam_id": exam_id}

    def add_question(self, exam_id, subject, topic, image, correct_option):
        if not image or not str(image).startswith("data:image"):
            return {"ok": False, "error": "تصویر سؤال معتبر نیست"}
        self.db.add_question(int(exam_id), subject or "", topic or "", image, int(correct_option))
        return {"ok": True}

    def delete_question(self, qid):
        self.db.delete_question(int(qid))
        return True

    def get_built_exams(self, subject=None, kind=None):
        return self.db.get_built_exams(subject, kind)

    def get_built_exam(self, exam_id, with_answers=False):
        info = self.db.built_exam_info(int(exam_id))
        if not info:
            return {"ok": False}
        info["questions"] = self.db.questions_of(int(exam_id), with_answers=bool(with_answers))
        return {"ok": True, "exam": info}

    def delete_built_exam(self, exam_id):
        self.db.delete_exam(int(exam_id))
        return True

    def submit_attempt(self, exam_id, answers):
        exam_id = int(exam_id)
        info = self.db.built_exam_info(exam_id)
        if not info:
            return {"ok": False, "error": "آزمون یافت نشد"}
        qs = self.db.questions_of(exam_id, with_answers=True)
        ans_map = {}
        for a in answers or []:
            try:
                ans_map[int(a["question_id"])] = a.get("chosen")
            except Exception:
                pass
        correct = wrong = blank = 0
        details = []
        for q in qs:
            chosen = ans_map.get(q["id"])
            if chosen is None:
                blank += 1
                is_ok = False
            elif int(chosen) == int(q["correct_option"]):
                correct += 1
                is_ok = True
            else:
                wrong += 1
                is_ok = False
            details.append({"question_id": q["id"], "subject": q["subject"], "topic": q["topic"],
                            "chosen": chosen, "correct": is_ok})
        total = len(qs)
        attempt_id = self.db.add_attempt(exam_id, today(), total, correct, wrong, blank, details)
        score, percent = score_and_percent(total, correct, wrong)
        self.db.add_event("exam_attempt",
                          "برگزاری آزمون «%s» — درست %d، غلط %d، درصد %s" %
                          (info.get("title") or "", correct, wrong, percent))
        return {"ok": True, "attempt_id": attempt_id, "total": total, "correct": correct,
                "wrong": wrong, "blank": blank, "percent": percent, "score": score,
                "details": details}

    def get_attempts(self, subject=None):
        return self.db.get_attempts(subject)

    # ---------- یادداشت‌ها ----------
    def add_note(self, title, subject, links, description):
        title = (title or "").strip()
        if not title:
            return {"ok": False, "error": "عنوان لازم است"}
        links = [l.strip() for l in (links or []) if l and l.strip()]
        self.db.add_note(title, subject or "", links, description or "")
        return {"ok": True}

    def get_notes(self):
        return self.db.get_notes()

    def delete_note(self, note_id):
        self.db.delete_note(int(note_id))
        return True

    def open_external(self, url_or_path):
        try:
            if url_or_path in ("@data", "@datafolder"):
                url_or_path = data_dir()
            if sys.platform == "win32":
                os.startfile(url_or_path)  # noqa
            else:
                webbrowser.open(url_or_path)
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ---------- کنترل اینترنت ----------
    def net_toggle(self, block):
        if block:
            self.net.block(by="manual")
        else:
            self.net.unblock()
        return {"ok": True, "status": self.net.status()}

    def net_status(self):
        return self.net.status()

    # ---------- تنظیمات ----------
    KNOWN_SETTINGS = {"net_limit_minutes", "alert_cooldown_minutes", "block_schedule",
                      "block_method", "routine_remind_minutes", "routine_remind_time",
                      "sleep_goal_hours", "sleep_remind_time", "daily_target_minutes",
                      "autostart"}

    def save_settings(self, patch):
        for k, v in (patch or {}).items():
            if k in self.KNOWN_SETTINGS:
                self.db.set_setting(k, v)
        if "autostart" in (patch or {}):
            self._set_autostart(str(patch["autostart"]) in ("1", "true", "True"))
        if "block_schedule" in (patch or {}):
            self.db.add_event("settings", "برنامهٔ قطع اینترنت به‌روزرسانی شد")
        return {"ok": True}

    def _set_autostart(self, enable):
        if sys.platform != "win32":
            return
        try:
            import winreg
            key = winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                                 r"Software\Microsoft\Windows\CurrentVersion\Run", 0,
                                 winreg.KEY_SET_VALUE)
            try:
                if enable:
                    exe = sys.executable if getattr(sys, "frozen", False) else sys.argv[0]
                    winreg.SetValueEx(key, "Discipline", 0, winreg.REG_SZ, '"%s"' % exe)
                else:
                    try:
                        winreg.DeleteValue(key, "Discipline")
                    except FileNotFoundError:
                        pass
            finally:
                key.Close()
        except Exception:
            pass

    # ---------- گزارش‌ها ----------
    def get_report(self, kind, date):
        return get_report(self.db, kind, date)

    def export_report(self, kind, date):
        try:
            kind_fa = {"daily": "روزانه", "weekly": "هفتگی", "monthly": "ماهانه"}.get(kind, kind)
            default_name = "گزارش-%s-%s.docx" % (kind_fa, date)
            path = None
            if self.window:
                result = self.window.create_file_dialog(
                    webview.SAVE_DIALOG,
                    save_filename=default_name,
                    file_types=("Word Document (*.docx)",),
                )
                if isinstance(result, (list, tuple)):
                    path = result[0] if result else None
                else:
                    path = result
            if not path:
                return {"ok": False, "canceled": True}
            path = str(path)
            if not path.lower().endswith(".docx"):
                path += ".docx"
            build_word_report(self.db, kind, date, path)
            try:
                if sys.platform == "win32":
                    os.startfile(os.path.dirname(path))  # noqa
            except Exception:
                pass
            return {"ok": True, "path": path}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ---------- پیشرفت مبحث‌ها ----------
    def get_progress(self, subject):
        return topic_progress(self.db, subject)

    # ---------- درس‌ها ----------
    def get_subjects(self):
        return self.db.subjects()

    def add_subject(self, name):
        self.db.add_subject(name)
        return {"ok": True, "subjects": self.db.subjects()}
