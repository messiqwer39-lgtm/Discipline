# -*- coding: utf-8 -*-
"""پکیج اصلی برنامهٔ دیسیپلین"""

# نسخه در CI به‌صورت خودکار تولید می‌شود (app/_version.py از run_number گیت‌هاب
# — فایل تولیدشده commit نمی‌شود؛ .gitignore را ببینید).
# اجرا از سورس بدون آن فایل → «dev»
try:
    from ._version import VERSION as __version__  # noqa: F401
except ImportError:  # pragma: no cover
    __version__ = "dev"
