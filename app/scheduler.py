# -*- coding: utf-8 -*-
"""زمان‌بند — تایمر پارت مطالعه، برنامهٔ قطع اینترنت، یادآوری روتین و خواب"""
import json
import threading
import time
from datetime import datetime

from .database import today


class Scheduler(threading.Thread):
    def __init__(self, db, net, push_cb):
        super().__init__(daemon=True)
        self.db = db
        self.net = net
        self.push = push_cb
        self._stop_evt = threading.Event()
        self.timer = None  # {'plan_id','starts_at','ends_at','fired'}
        self._last_block_check = 0.0

    def stop(self):
        self._stop_evt.set()

    def run(self):
        while not self._stop_evt.is_set():
            try:
                self.tick()
            except Exception:
                pass
            self._stop_evt.wait(1.0)

    # ---------- تایمر مطالعه ----------
    def start_timer(self, plan_id, duration_min):
        now = time.time()
        self.timer = {"plan_id": plan_id, "starts_at": now,
                      "ends_at": now + max(1, int(duration_min)) * 60, "fired": False}

    def cancel_timer(self):
        self.timer = None

    def elapsed_minutes(self):
        if not self.timer:
            return 0.0
        return round((time.time() - self.timer["starts_at"]) / 60.0, 2)

    def timer_info(self):
        if not self.timer:
            return None
        t = self.timer
        plan = self.db.one("SELECT * FROM plans WHERE id=?", (t["plan_id"],)) or {}
        return {"plan_id": t["plan_id"], "started_at": t["starts_at"],
                "ends_at": t["ends_at"],
                "remaining": max(0, int(t["ends_at"] - time.time())),
                "elapsed": self.elapsed_minutes(),
                "total": max(1, int(t["ends_at"] - t["starts_at"])),
                "plan": plan, "fired": t["fired"]}

    # ---------- حلقهٔ اصلی ----------
    def tick(self):
        t = self.timer
        if t and not t["fired"] and time.time() >= t["ends_at"]:
            t["fired"] = True
            plan = self.db.one("SELECT * FROM plans WHERE id=?", (t["plan_id"],)) or {}
            self.push("timer_finished", {"plan": plan, "minutes": self.elapsed_minutes()})
        now = time.time()
        if now - self._last_block_check > 20:
            self._last_block_check = now
            self._apply_net_schedule()
        self._check_routine()
        self._check_sleep_reminder()

    # ---------- قطع اینترنت زمان‌بندی‌شده ----------
    def _in_window(self, now, win):
        days = win.get("days")
        if days and now.weekday() not in days:
            return False
        s, e = str(win.get("start", "")), str(win.get("end", ""))
        cur = now.strftime("%H:%M")
        if s <= e:
            return s <= cur <= e
        return cur >= s or cur <= e  # بازهٔ از شب تا صبح

    def _apply_net_schedule(self):
        sched = self.db.get_json_setting("block_schedule", "[]")
        active = any(self._in_window(datetime.now(), w) for w in sched)
        if active and not self.net.is_blocked():
            self.net.block(by="schedule")
        elif not active and self.net.is_blocked():
            self.net.unblock(by="schedule")

    # ---------- یادآوری روتین شبانه (قبل از پایان آخرین پارت) ----------
    def _check_routine(self):
        d = today()
        row = self.db.one("SELECT * FROM routines WHERE date=? ORDER BY id DESC", (d,))
        if not row or row["reminded"]:
            return
        trigger, reason = False, ""
        t = self.timer
        if t and not t["fired"]:
            plan = self.db.one("SELECT * FROM plans WHERE id=?", (t["plan_id"],))
            open_plans = self.db.query(
                "SELECT * FROM plans WHERE date=? AND status IN ('pending','running')"
                " ORDER BY pos DESC, id DESC", (d,))
            if plan and open_plans and open_plans[0]["id"] == plan["id"]:
                before = int(float(self.db.get_setting("routine_remind_minutes", "10") or 10))
                remaining = (t["ends_at"] - time.time()) / 60.0
                if remaining <= before:
                    trigger, reason = True, "پایان آخرین پارت مطالعهٔ امروز"
        if not trigger:
            rt = self.db.get_setting("routine_remind_time", "22:00")
            if datetime.now().strftime("%H:%M") >= rt:
                trigger, reason = True, "زمان یادآوری روتین"
        if trigger:
            self.db.execute("UPDATE routines SET reminded=1 WHERE id=?", (row["id"],))
            self.push("routine_reminder", {
                "reason": reason,
                "routine": {"id": row["id"], "title": row["title"],
                            "items": json.loads(row["items"] or "[]"),
                            "done": json.loads(row["done"] or "[]")},
            })

    # ---------- یادآوری ثبت خواب ----------
    def _check_sleep_reminder(self):
        d = today()
        ev = self.db.one("SELECT id FROM events WHERE date=? AND type='sleep_remind' LIMIT 1", (d,))
        if ev:
            return
        rt = self.db.get_setting("sleep_remind_time", "23:30")
        if datetime.now().strftime("%H:%M") >= rt:
            self.db.add_event("sleep_remind", "یادآوری ثبت ساعت خواب و بیداری")
            self.push("sleep_reminder", {"message": "ساعت خواب و بیداری امشب را ثبت کن 🌙"})
