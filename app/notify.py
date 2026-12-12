# -*- coding: utf-8 -*-
"""اعلان‌های ویندوز — Toast بومی با لایهٔ جایگزین (MessageBox روکار)"""
import base64
import sys
import threading

TOAST_AUMID = r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"


def _esc(s):
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _run_ps(b64):
    try:
        import subprocess
        subprocess.run(["powershell", "-NoProfile", "-EncodedCommand", b64],
                       capture_output=True, timeout=25)
    except Exception:
        pass


def toast(title, message):
    """نمایش Toast ویندوز؛ در صورت نبود پشتیبانی، پیام باکس روکار نمایش داده می‌شود"""
    if sys.platform != "win32":
        print("[toast]", title, "-", message)
        return True
    script = r'''
$ErrorActionPreference = 'SilentlyContinue'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text>__TITLE__</text><text>__MSG__</text></binding></visual><audio src="ms-winsoundevent:Notification.Default"/></toast>')
$t = New-Object Windows.UI.Notifications.ToastNotification $xml
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('__AUMID__').Show($t)
'''.replace("__TITLE__", _esc(title)).replace("__MSG__", _esc(message)).replace("__AUMID__", TOAST_AUMID)
    try:
        b64 = base64.b64encode(script.encode("utf-16-le")).decode("ascii")
        threading.Thread(target=lambda: _run_ps(b64), daemon=True).start()
        return True
    except Exception:
        return messagebox(title, message)


def messagebox(title, message):
    """پیام باکس همیشه روکار ویندوز (بدون توقف نخ اصلی)"""
    if sys.platform != "win32":
        print("[msg]", title, "-", message)
        return False
    try:
        import ctypes

        def show():
            try:
                ctypes.windll.user32.MessageBoxW(
                    0, message, title,
                    0x40 | 0x10000 | 0x40000)  # INFORMATION | SETFOREGROUND | TOPMOST
            except Exception:
                pass
        threading.Thread(target=show, daemon=True).start()
        return True
    except Exception:
        return False


def show_error(title, message):
    """خطای بحرانی هنگام اجرا — مسدودکننده تا کاربر ببیند"""
    if sys.platform != "win32":
        print("[error]", title, message)
        return
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(0, message, title, 0x10)
    except Exception:
        pass
