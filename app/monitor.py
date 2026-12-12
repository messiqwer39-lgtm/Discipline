# -*- coding: utf-8 -*-
"""پایش مصرف اینترنت و برنامه‌ها + هشدار عبور از سقف مصرف"""
import threading
import time

import psutil

from .database import today

try:
    import win32gui
    import win32process
except Exception:
    win32gui = None
    win32process = None

SKIP_APPS = {"discipline.exe", "python.exe", "cmd.exe", "conhost.exe"}


class Monitor(threading.Thread):
    def __init__(self, db, alert_cb=None, interval=5):
        super().__init__(daemon=True)
        self.db = db
        self.alert_cb = alert_cb
        self.interval = interval
        self._stop_evt = threading.Event()
        self._last_io = None
        self._last_alert = 0.0

    def stop(self):
        self._stop_evt.set()

    def _connected(self):
        try:
            for name, st in psutil.net_if_stats().items():
                low = name.lower()
                if "loopback" in low or "bluetooth" in low:
                    continue
                if st.isup:
                    return True
        except Exception:
            pass
        return False

    def _foreground_app(self):
        if win32gui is None:
            return None
        try:
            hwnd = win32gui.GetForegroundWindow()
            if not hwnd:
                return None
            _, pid = win32process.GetWindowThreadProcessId(hwnd)
            p = psutil.Process(pid)
            return p.name().lower()
        except Exception:
            return None

    def run(self):
        while not self._stop_evt.is_set():
            try:
                self.tick()
            except Exception:
                pass
            self._stop_evt.wait(self.interval)

    def tick(self):
        d = today()
        if self._connected():
            self.db.bump_net_usage(d, self.interval)
        try:
            io = psutil.net_io_counters(pernic=True)
            rx = tx = 0
            for name, c in io.items():
                if "loopback" in name.lower() or "bluetooth" in name.lower():
                    continue
                rx += c.bytes_recv
                tx += c.bytes_sent
            if self._last_io is not None:
                drx, dtx = rx - self._last_io[0], tx - self._last_io[1]
                if drx > 0 or dtx > 0:
                    self.db.bump_net_bytes(d, drx, dtx)
            self._last_io = (rx, tx)
        except Exception:
            pass
        app = self._foreground_app()
        if app and app not in SKIP_APPS:
            self.db.bump_app_usage(d, app, self.interval)
        self._check_limit(d)

    def _check_limit(self, d):
        limit = int(float(self.db.get_setting("net_limit_minutes", "60") or 60))
        cooldown = int(float(self.db.get_setting("alert_cooldown_minutes", "30") or 30)) * 60
        usage = self.db.net_usage_of(d)
        if usage["seconds"] >= limit * 60 and time.time() - self._last_alert > cooldown:
            self._last_alert = time.time()
            msg = "مصرف اینترنت امروز از %d دقیقه گذشت (در مجموع %d دقیقه)" % (
                limit, int(usage["seconds"] // 60))
            self.db.add_event("net_alert", msg)
            if self.alert_cb:
                self.alert_cb("دیسیپلین — هشدار مصرف اینترنت", msg)
