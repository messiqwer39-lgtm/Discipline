# -*- coding: utf-8 -*-
"""کنترل اینترنت ویندوز — قطع کامل اتصال با غیرفعال‌سازی آداپتورها + قانون فایروال"""
import os
import json
import subprocess
import threading

from .database import data_dir, now_full

STATE_PATH = os.path.join(data_dir(), "net_state.json")


class NetControl:
    def __init__(self, db):
        self.db = db
        self.lock = threading.RLock()

    # ----- ابزار داخلی -----
    def _run(self, cmd):
        try:
            return subprocess.run(cmd, capture_output=True, text=True, timeout=30, shell=True)
        except Exception:
            return None

    def _state(self):
        try:
            with open(STATE_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}

    def _save_state(self, st):
        try:
            with open(STATE_PATH, "w", encoding="utf-8") as f:
                json.dump(st, f, ensure_ascii=False)
        except Exception:
            pass

    def adapters(self):
        """فهرست آداپتورهای شبکه و وضعیت فعال بودن آن‌ها"""
        out = []
        try:
            import psutil
            for name, st in psutil.net_if_stats().items():
                low = name.lower()
                if "loopback" in low or "bluetooth" in low:
                    continue
                out.append({"name": name, "up": bool(st.isup)})
        except Exception:
            pass
        return out

    def connected(self):
        return any(a["up"] for a in self.adapters())

    def is_blocked(self):
        return bool(self._state().get("blocked"))

    # ----- قطع و وصل -----
    def block(self, by="manual"):
        with self.lock:
            st = self._state()
            if st.get("blocked"):
                st["by"] = by
                self._save_state(st)
                return True
            method = self.db.get_setting("block_method", "adapters")
            disabled = []
            if method == "adapters":
                for a in self.adapters():
                    if a["up"]:
                        r = self._run('netsh interface set interface name="%s" admin=disable' % a["name"])
                        if r is not None and r.returncode == 0:
                            disabled.append(a["name"])
            # قانون فایروال همیشه اضافه می‌شود تا هیچ مسیری برای اینترنت باقی نماند
            self._run('netsh advfirewall firewall delete rule name="Discipline_Block_Out"')
            self._run('netsh advfirewall firewall delete rule name="Discipline_Block_In"')
            r1 = self._run('netsh advfirewall firewall add rule name="Discipline_Block_Out" dir=out action=block')
            r2 = self._run('netsh advfirewall firewall add rule name="Discipline_Block_In" dir=in action=block')
            fw_ok = r1 is not None and r2 is not None and r1.returncode == 0 and r2.returncode == 0
            self._save_state({"blocked": True, "by": by, "method": method, "disabled": disabled,
                              "firewall": fw_ok, "at": now_full()})
            self.db.add_event("net_block", "اینترنت قطع شد (%s)" % ("زمان‌بندی" if by == "schedule" else "دستی"))
            return True

    def unblock(self, by=None):
        with self.lock:
            st = self._state()
            if by and st.get("by") and st.get("by") != by:
                return False  # مثلاً بلوکِ دستی نباید توسط زمان‌بند آزاد شود
            for name in st.get("disabled", []):
                self._run('netsh interface set interface name="%s" admin=enable' % name)
            self._run('netsh advfirewall firewall delete rule name="Discipline_Block_Out"')
            self._run('netsh advfirewall firewall delete rule name="Discipline_Block_In"')
            self._save_state({"blocked": False, "by": None})
            if st.get("blocked"):
                self.db.add_event("net_unblock", "اینترنت وصل شد")
            return True

    def status(self):
        st = self._state()
        return {"blocked": bool(st.get("blocked")), "by": st.get("by"),
                "connected": self.connected(), "adapters": self.adapters()}
