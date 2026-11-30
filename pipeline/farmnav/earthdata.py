"""Đăng nhập Earthdata và tìm/mở granule qua earthaccess.

Thông tin đăng nhập lấy theo thứ tự: biến môi trường EARTHDATA_TOKEN hoặc
EARTHDATA_USERNAME/EARTHDATA_PASSWORD, rồi file ~/.netrc. Pipeline không bao giờ
ghi thông tin đăng nhập ra file hay log.
"""

from __future__ import annotations

import logging
import time
from datetime import date
from functools import lru_cache
from typing import Any

import earthaccess

log = logging.getLogger(__name__)


class AuthError(RuntimeError):
    """Chưa đăng nhập hoặc thiếu quyền — thử lại cũng vô ích, phải dừng và báo người dùng."""


@lru_cache(maxsize=1)
def login() -> Any:
    for strategy in ("environment", "netrc"):
        try:
            auth = earthaccess.login(strategy=strategy)
            if auth and auth.authenticated:
                log.info("Earthdata: đã đăng nhập (%s)", strategy)
                return auth
        except Exception as exc:  # earthaccess ném lỗi khi thiếu thông tin
            log.debug("Earthdata %s: %s", strategy, exc)
    raise AuthError(
        "Chưa đăng nhập được Earthdata. Đặt EARTHDATA_TOKEN (hoặc EARTHDATA_USERNAME/EARTHDATA_PASSWORD) "
        "hoặc tạo ~/.netrc cho urs.earthdata.nasa.gov — xem pipeline/README.md."
    )


def search(short_name: str, start: date, end: date, bbox: tuple[float, float, float, float], version: str | None = None, **kw: Any) -> list[Any]:
    q: dict[str, Any] = {
        "short_name": short_name,
        "temporal": (start.isoformat(), f"{end.isoformat()}T23:59:59"),
        "bounding_box": bbox,
        "count": -1,
        **kw,
    }
    if version:
        q["version"] = version
    results = earthaccess.search_data(**q)
    log.info("%s: tìm thấy %d granule", short_name, len(results))
    return results


def granule_id(g: Any) -> str:
    return g["umm"]["GranuleUR"]


def links(g: Any) -> list[str]:
    return g.data_links(access="external")


def https_fs() -> Any:
    login()
    return earthaccess.get_fsspec_https_session()


def download(items: list[Any], dest: str) -> list[str]:
    """Tải granule hoặc danh sách URL về dest. Truyền URL để chỉ tải đúng file cần (bỏ ảnh xem trước, metadata)."""
    login()
    return earthaccess.download(items, local_path=dest, show_progress=False)


def describe(exc: BaseException) -> str:
    """Thông báo lỗi luôn có tên loại lỗi (vài lỗi mạng có thông điệp rỗng)."""
    msg = str(exc).strip()
    return f"{type(exc).__name__}: {msg}" if msg else type(exc).__name__


def retry(fn: Any, *args: Any, attempts: int = 3, delay: float = 5.0, what: str = "") -> Any:
    """Gọi fn, lỗi thì thử lại sau delay, 2·delay… giây. Hết lượt thì ném lỗi cuối cùng."""
    for k in range(1, attempts + 1):
        try:
            return fn(*args)
        except Exception as exc:
            if k == attempts or isinstance(exc, AuthError) or "403" in str(exc) or "401" in str(exc):
                raise
            log.warning("%s: lỗi lần %d/%d (%s), thử lại sau %.0fs", what or getattr(fn, "__name__", "tác vụ"), k, attempts, describe(exc), delay * k)
            time.sleep(delay * k)


class PartialFailure(RuntimeError):
    """Một số granule lỗi; phần còn lại đã lưu. Chạy lại sẽ chỉ làm phần lỗi."""

    def __init__(self, source: str, failed: list[str], last: BaseException):
        super().__init__(f"{len(failed)} granule lỗi (ví dụ {failed[0]}: {describe(last)}). Chạy lại để thử tiếp phần còn thiếu.")
        self.failed = failed
