# -*- coding: utf-8 -*-
"""لایهٔ ذخیره‌سازی داده‌های برنامهٔ «دیسیپلین» — SQLite"""
import os
import json
import sqlite3
import threading
from datetime import datetime

APP_NAME = "Discipline"


def data_dir():
    base = os.environ.get("APPDATA") or os.path.expanduser("~")
    d = os.path.join(base, APP_NAME)
    os.makedirs(d, exist_ok=True)
    return d


def today():
    return datetime.now().strftime("%Y-%m-%d")


def now_hm():
    return datetime.now().strftime("%H:%M")


def now_full():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


DEFAULT_SETTINGS = {
    "net_limit_minutes": "60",
    "alert_cooldown_minutes": "30",
    "block_schedule": "[]",
    "block_method": "adapters",
    "routine_remind_minutes": "10",
    "routine_remind_time": "22:00",
    "sleep_goal_hours": "7",
    "sleep_remind_time": "23:30",
    "daily_target_minutes": "360",
    "autostart": "0",
}

DEFAULT_SUBJECTS = ["زیست‌شناسی", "شیمی", "فیزیک", "ریاضی"]

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS subjects (name TEXT PRIMARY KEY, pos INTEGER);
CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    subject TEXT NOT NULL,
    topic TEXT DEFAULT '',
    duration INTEGER NOT NULL,
    pos INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    created_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER,
    date TEXT NOT NULL,
    started_at TEXT,
    ended_at TEXT,
    minutes REAL DEFAULT 0,
    tests_count INTEGER DEFAULT 0,
    goal_done TEXT DEFAULT 'yes',
    summary TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sleep_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT UNIQUE NOT NULL,
    bedtime TEXT, wakeup TEXT, hours REAL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS routines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    title TEXT DEFAULT 'روتین شبانه',
    items TEXT DEFAULT '[]',
    done TEXT DEFAULT '[]',
    reminded INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    created_at TEXT,
    kind TEXT DEFAULT 'single',
    subject TEXT DEFAULT '',
    topic TEXT DEFAULT '',
    total INTEGER DEFAULT 0,
    correct INTEGER DEFAULT 0,
    wrong INTEGER DEFAULT 0,
    percent REAL DEFAULT 0,
    score REAL DEFAULT 0,
    source TEXT DEFAULT 'manual',
    title TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL,
    subject TEXT DEFAULT '',
    topic TEXT DEFAULT '',
    image TEXT NOT NULL,
    correct_option INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    created_at TEXT,
    total INTEGER DEFAULT 0,
    correct INTEGER DEFAULT 0,
    wrong INTEGER DEFAULT 0,
    blank INTEGER DEFAULT 0,
    percent REAL DEFAULT 0,
    score REAL DEFAULT 0,
    answers TEXT DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT,
    title TEXT NOT NULL,
    subject TEXT DEFAULT '',
    links TEXT DEFAULT '[]',
    description TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS net_usage (
    date TEXT PRIMARY KEY,
    seconds INTEGER DEFAULT 0,
    rx INTEGER DEFAULT 0,
    tx INTEGER DEFAULT 0,
    by_hour TEXT DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS app_usage (
    date TEXT, app TEXT, seconds INTEGER DEFAULT 0,
    PRIMARY KEY (date, app)
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    time TEXT,
    type TEXT,
    message TEXT
);
CREATE INDEX IF NOT EXISTS idx_plans_date ON plans(date);
CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date);
CREATE INDEX IF NOT EXISTS idx_exams_date ON exams(date);
CREATE INDEX IF NOT EXISTS idx_attempts_date ON attempts(date);
"""


def score_and_percent(total, correct, wrong):
    """درصد و نمره با احتساب نمرهٔ منفی کنکور: هر ۳ غلط یک درست را خنثی می‌کند"""
    total = max(int(total), 0)
    correct = max(int(correct), 0)
    wrong = max(int(wrong), 0)
    raw_score = correct - wrong / 3.0
    score = round(raw_score, 2)
    percent = round(raw_score / total * 100.0, 2) if total > 0 else 0.0
    return score, percent


def sleep_hours(bedtime, wakeup):
    """محاسبهٔ ساعات خواب؛ اگر بیداری قبل از خواب باشد یعنی خواب از شب قبل است"""
    def mins(s):
        try:
            h, m = (s or "0:0").split(":")
            return int(h) * 60 + int(m)
        except Exception:
            return 0
    b, w = mins(bedtime), mins(wakeup)
    d = w - b
    if d <= 0:
        d += 24 * 60
    return round(d / 60.0, 1)


class Database:
    def __init__(self, path=None):
        self.path = path or os.path.join(data_dir(), "discipline.db")
        self.lock = threading.RLock()
        self.conn = sqlite3.connect(self.path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self._init_schema()

    def _init_schema(self):
        with self.lock:
            self.conn.executescript(SCHEMA)
            for k, v in DEFAULT_SETTINGS.items():
                self.conn.execute("INSERT OR IGNORE INTO settings(k,v) VALUES(?,?)", (k, v))
            for i, name in enumerate(DEFAULT_SUBJECTS):
                self.conn.execute("INSERT OR IGNORE INTO subjects(name,pos) VALUES(?,?)", (name, i))
            # اگر برنامه وسط اجرای یک پارت بسته شده، پارت به حالت اول برگردد
            self.conn.execute("UPDATE plans SET status='pending' WHERE status='running'")
            self.conn.commit()

    # ---------- پایه ----------
    def query(self, sql, params=()):
        with self.lock:
            cur = self.conn.execute(sql, params)
            return [dict(r) for r in cur.fetchall()]

    def one(self, sql, params=()):
        rows = self.query(sql, params)
        return rows[0] if rows else None

    def execute(self, sql, params=()):
        with self.lock:
            cur = self.conn.execute(sql, params)
            self.conn.commit()
            return cur.lastrowid

    # ---------- تنظیمات ----------
    def get_setting(self, key, default=None):
        row = self.one("SELECT v FROM settings WHERE k=?", (key,))
        if row is None:
            return default
        return row["v"] if row["v"] is not None else default

    def set_setting(self, key, value):
        self.execute(
            "INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",
            (key, str(value)),
        )

    def get_json_setting(self, key, default):
        raw = self.get_setting(key, default)
        try:
            return json.loads(raw) if isinstance(raw, str) else raw
        except Exception:
            return json.loads(default)

    def all_settings(self):
        return {r["k"]: r["v"] for r in self.query("SELECT * FROM settings")}

    # ---------- درس‌ها ----------
    def subjects(self):
        return [r["name"] for r in self.query("SELECT name FROM subjects ORDER BY pos, name")]

    def add_subject(self, name):
        name = (name or "").strip()
        if not name:
            return False
        pos = (self.one("SELECT MAX(pos) m FROM subjects") or {"m": 0})["m"] or 0
        self.execute("INSERT OR IGNORE INTO subjects(name,pos) VALUES(?,?)", (name, pos + 1))
        return True

    # ---------- برنامهٔ مطالعه ----------
    def add_plan(self, date, subject, topic, duration, pos=None):
        if pos is None:
            pos = ((self.one("SELECT MAX(pos) m FROM plans WHERE date=?", (date,)) or {"m": 0})["m"] or 0) + 1
        return self.execute(
            "INSERT INTO plans(date,subject,topic,duration,pos,created_at) VALUES(?,?,?,?,?,?)",
            (date, subject, (topic or "").strip(), int(duration), pos, now_full()),
        )

    def plans_of(self, date):
        return self.query("SELECT * FROM plans WHERE date=? ORDER BY pos, id", (date,))

    def delete_plan(self, plan_id):
        self.execute("DELETE FROM plans WHERE id=? AND status IN ('pending','skipped')", (plan_id,))

    def set_plan_status(self, plan_id, status):
        self.execute("UPDATE plans SET status=? WHERE id=?", (status, plan_id))

    def add_session(self, plan_id, date, started_at, ended_at, minutes, tests_count, goal_done, summary):
        return self.execute(
            "INSERT INTO sessions(plan_id,date,started_at,ended_at,minutes,tests_count,goal_done,summary)"
            " VALUES(?,?,?,?,?,?,?,?)",
            (plan_id, date, started_at, ended_at, minutes, tests_count, goal_done, summary),
        )

    def sessions_of(self, date):
        return self.query(
            "SELECT s.*, p.subject, p.topic, p.duration FROM sessions s"
            " LEFT JOIN plans p ON p.id=s.plan_id WHERE s.date=? ORDER BY s.ended_at",
            (date,),
        )

    # ---------- خواب ----------
    def save_sleep(self, date, bedtime, wakeup):
        h = sleep_hours(bedtime, wakeup)
        self.execute(
            "INSERT INTO sleep_logs(date,bedtime,wakeup,hours) VALUES(?,?,?,?)"
            " ON CONFLICT(date) DO UPDATE SET bedtime=excluded.bedtime, wakeup=excluded.wakeup,"
            " hours=excluded.hours",
            (date, bedtime, wakeup, h),
        )
        return h

    def sleep_of(self, date):
        return self.one("SELECT * FROM sleep_logs WHERE date=?", (date,))

    # ---------- روتین ----------
    def save_routine(self, date, title, items):
        old = self.one("SELECT * FROM routines WHERE date=? ORDER BY id DESC", (date,))
        done = ["F"] * len(items or [])
        if old:
            self.execute(
                "UPDATE routines SET title=?, items=?, done=?, reminded=0 WHERE id=?",
                (title, json.dumps(items, ensure_ascii=False),
                 json.dumps(done, ensure_ascii=False), old["id"]),
            )
            return old["id"]
        return self.execute(
            "INSERT INTO routines(date,title,items,done) VALUES(?,?,?,?)",
            (date, title, json.dumps(items, ensure_ascii=False), json.dumps(done, ensure_ascii=False)),
        )

    def routine_of(self, date):
        row = self.one("SELECT * FROM routines WHERE date=? ORDER BY id DESC", (date,))
        if not row:
            return None
        row["items"] = json.loads(row["items"] or "[]")
        row["done"] = json.loads(row["done"] or "[]")
        return row

    def toggle_routine_item(self, date, index):
        row = self.routine_of(date)
        if not row or index < 0 or index >= len(row["done"]):
            return None
        row["done"][index] = "F" if row["done"][index] == "T" else "T"
        self.execute("UPDATE routines SET done=? WHERE id=?",
                     (json.dumps(row["done"], ensure_ascii=False), row["id"]))
        return row["done"]

    # ---------- آزمون‌ها ----------
    def add_exam(self, date, kind, subject, topic, total, correct, wrong):
        score, percent = score_and_percent(total, correct, wrong)
        return self.execute(
            "INSERT INTO exams(date,created_at,kind,subject,topic,total,correct,wrong,percent,score,source)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,'manual')",
            (date, now_full(), kind, subject or "", topic or "",
             total, correct, wrong, percent, score),
        )

    def exams_of(self, date):
        return self.query("SELECT * FROM exams WHERE date=? ORDER BY id", (date,))

    def get_exams(self, subject=None, kind=None, limit=300):
        sql = "SELECT * FROM exams WHERE 1=1"
        params = []
        if subject:
            sql += " AND subject=?"
            params.append(subject)
        if kind:
            sql += " AND kind=?"
            params.append(kind)
        sql += " ORDER BY date DESC, id DESC LIMIT ?"
        params.append(int(limit))
        return self.query(sql, tuple(params))

    def delete_exam(self, exam_id):
        self.execute("DELETE FROM questions WHERE exam_id=?", (exam_id,))
        self.execute("DELETE FROM attempts WHERE exam_id=?", (exam_id,))
        self.execute("DELETE FROM exams WHERE id=?", (exam_id,))

    # ---------- آزمون‌ساز ----------
    def create_built_exam(self, date, title, kind, subject):
        return self.execute(
            "INSERT INTO exams(date,created_at,kind,subject,source,title) VALUES(?,?,?,?,'built',?)",
            (date, now_full(), kind, subject or "", title),
        )

    def add_question(self, exam_id, subject, topic, image, correct_option):
        return self.execute(
            "INSERT INTO questions(exam_id,subject,topic,image,correct_option) VALUES(?,?,?,?,?)",
            (exam_id, subject or "", topic or "", image, int(correct_option)),
        )

    def questions_of(self, exam_id, with_answers=True):
        cols = "*" if with_answers else "id, exam_id, subject, topic, image"
        rows = self.query("SELECT %s FROM questions WHERE exam_id=? ORDER BY id" % cols, (exam_id,))
        if not with_answers:
            for r in rows:
                r["correct_option"] = None
        return rows

    def delete_question(self, qid):
        self.execute("DELETE FROM questions WHERE id=?", (qid,))

    def built_exam_info(self, exam_id):
        row = self.one("SELECT * FROM exams WHERE id=? AND source='built'", (exam_id,))
        if row:
            row["question_count"] = (
                self.one("SELECT COUNT(*) c FROM questions WHERE exam_id=?", (exam_id,)) or {"c": 0}
            )["c"]
        return row

    def get_built_exams(self, subject=None, kind=None):
        sql = ("SELECT e.*, (SELECT COUNT(*) FROM questions q WHERE q.exam_id=e.id)"
               " AS question_count FROM exams e WHERE e.source='built'")
        params = []
        if subject:
            sql += " AND e.subject=?"
            params.append(subject)
        if kind:
            sql += " AND e.kind=?"
            params.append(kind)
        sql += " ORDER BY e.date DESC, e.id DESC"
        return self.query(sql, tuple(params))

    def add_attempt(self, exam_id, date, total, correct, wrong, blank, answers):
        score, percent = score_and_percent(total, correct, wrong)
        return self.execute(
            "INSERT INTO attempts(exam_id,date,created_at,total,correct,wrong,blank,percent,score,answers)"
            " VALUES(?,?,?,?,?,?,?,?,?,?)",
            (exam_id, date, now_full(), total, correct, wrong, blank, percent, score,
             json.dumps(answers, ensure_ascii=False)),
        )

    def attempts_of(self, date):
        return self.query(
            "SELECT a.*, e.title AS exam_title, e.kind, e.subject FROM attempts a"
            " LEFT JOIN exams e ON e.id=a.exam_id WHERE a.date=? ORDER BY a.id",
            (date,),
        )

    def get_attempts(self, subject=None, limit=200):
        sql = ("SELECT a.*, e.title AS exam_title, e.kind, e.subject FROM attempts a"
               " LEFT JOIN exams e ON e.id=a.exam_id WHERE 1=1")
        params = []
        if subject:
            sql += " AND (e.subject=? OR e.kind='comprehensive')"
            params.append(subject)
        sql += " ORDER BY a.date DESC, a.id DESC LIMIT ?"
        params.append(int(limit))
        return self.query(sql, tuple(params))

    # ---------- یادداشت‌ها (کلاس‌های استریم) ----------
    def add_note(self, title, subject, links, description):
        return self.execute(
            "INSERT INTO notes(created_at,title,subject,links,description) VALUES(?,?,?,?,?)",
            (now_full(), title, subject or "", json.dumps(links, ensure_ascii=False), description or ""),
        )

    def get_notes(self):
        rows = self.query("SELECT * FROM notes ORDER BY id DESC")
        for r in rows:
            r["links"] = json.loads(r["links"] or "[]")
        return rows

    def delete_note(self, note_id):
        self.execute("DELETE FROM notes WHERE id=?", (note_id,))

    # ---------- پایش مصرف ----------
    def bump_net_usage(self, date, seconds):
        hour = str(datetime.now().hour)
        row = self.one("SELECT by_hour FROM net_usage WHERE date=?", (date,))
        if row:
            try:
                bh = json.loads(row["by_hour"] or "{}")
            except Exception:
                bh = {}
            bh[hour] = bh.get(hour, 0) + seconds
            self.execute("UPDATE net_usage SET seconds=seconds+?, by_hour=? WHERE date=?",
                         (seconds, json.dumps(bh), date))
        else:
            self.execute("INSERT INTO net_usage(date,seconds,by_hour) VALUES(?,?,?)",
                         (date, seconds, json.dumps({hour: seconds})))

    def bump_net_bytes(self, date, rx, tx):
        self.execute(
            "INSERT INTO net_usage(date,rx,tx) VALUES(?,?,?)"
            " ON CONFLICT(date) DO UPDATE SET rx=rx+excluded.rx, tx=tx+excluded.tx",
            (date, max(rx, 0), max(tx, 0)),
        )

    def net_usage_of(self, date):
        row = self.one("SELECT * FROM net_usage WHERE date=?", (date,))
        if not row:
            return {"date": date, "seconds": 0, "rx": 0, "tx": 0, "by_hour": {}}
        try:
            row["by_hour"] = json.loads(row["by_hour"] or "{}")
        except Exception:
            row["by_hour"] = {}
        return row

    def bump_app_usage(self, date, app, seconds):
        self.execute(
            "INSERT INTO app_usage(date,app,seconds) VALUES(?,?,?)"
            " ON CONFLICT(date,app) DO UPDATE SET seconds=seconds+excluded.seconds",
            (date, app, seconds),
        )

    def app_usage_of(self, date, limit=10):
        return self.query(
            "SELECT * FROM app_usage WHERE date=? AND seconds>0 ORDER BY seconds DESC LIMIT ?",
            (date, limit),
        )

    def add_event(self, etype, message, date=None):
        self.execute(
            "INSERT INTO events(date,time,type,message) VALUES(?,?,?,?)",
            (date or today(), now_hm(), etype, message),
        )

    def events_of(self, date):
        return self.query("SELECT * FROM events WHERE date=? ORDER BY id DESC LIMIT 100", (date,))

    def close(self):
        try:
            self.conn.commit()
            self.conn.close()
        except Exception:
            pass
