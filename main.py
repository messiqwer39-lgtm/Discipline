# -*- coding: utf-8 -*-
"""دیسیپلین — نقطه ورود برنامه"""
import logging
import os
import sys
import traceback


def resource_path(rel):
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, rel)


def main():
    from app import __version__
    from app.database import data_dir
    log_path = os.path.join(data_dir(), "app.log")
    logging.basicConfig(filename=log_path, level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(message)s")
    logging.info("Discipline %s starting…", __version__)
    import webview
    from app.api import Api

    api = Api()
    window = webview.create_window(
        "دیسیپلین | Discipline — v" + __version__,
        resource_path(os.path.join("static", "index.html")),
        js_api=api,
        width=1360, height=880,
        min_size=(1024, 700),
        background_color="#070b16",
    )
    api.set_window(window)
    window.events.closed += api.shutdown
    webview.start(debug=False)
    logging.info("Discipline exited")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        tb = traceback.format_exc()
        try:
            logging.error(tb)
        except Exception:
            pass
        try:
            from app import __version__
            ver_tag = " (نسخهٔ " + __version__ + ")"
        except Exception:
            ver_tag = ""  # نسخه‌های قدیمی این تگ را ندارند — تشخیص exe قدیمی از جدید
        try:
            from app.notify import show_error
            show_error("خطا در اجرای دیسیپلین" + ver_tag, tb)
        except Exception:
            pass
        raise
