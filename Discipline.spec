# -*- mode: python ; coding: utf-8 -*-
# PyInstaller spec — ساخت فایل EXE تکی برنامهٔ دیسیپلین
import os

from PyInstaller.utils.hooks import collect_all

block_cipher = None

datas = [("static", "static")]
binaries = []
hiddenimports = [
    "webview.platforms.edgechromium",
    "webview.platforms.winforms",
    "webview.platforms.cef",
    "clr_loader",
    "pythonnet",
    "clr",
    "psutil",
    "win32gui",
    "win32process",
    "win32api",
    "win32con",
    "pythoncom",
    "pywintypes",
    "docx",
]

for pkg in ("webview", "clr_loader"):
    try:
        d, b, h = collect_all(pkg)
        datas += d
        binaries += b
        hiddenimports += h
    except Exception:
        pass

a = Analysis(
    ["main.py"],
    pathex=["."],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter", "matplotlib", "numpy", "PyQt5", "PySide2"],
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="Discipline",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon="assets/icon.ico" if os.path.exists("assets/icon.ico") else None,
    uac_admin=True,  # برای قطع اینترنت (netsh) برنامه با دسترسی مدیر اجرا می‌شود
)
