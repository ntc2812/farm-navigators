"""Đăng nhập Earthdata và tìm/mở granule qua earthaccess.

Thông tin đăng nhập lấy theo thứ tự: biến môi trường EARTHDATA_TOKEN hoặc
EARTHDATA_USERNAME/EARTHDATA_PASSWORD, rồi file ~/.netrc. Pipeline không bao giờ
ghi thông tin đăng nhập ra file hay log.
"""

from __future__ import annotations

import logging
from datetime import date
from functools import lru_cache
from typing import Any

import earthaccess

log = logging.getLogger(__name__)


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
    raise RuntimeError(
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


def download(granules: list[Any], dest: str) -> list[str]:
    login()
    return earthaccess.download(granules, local_path=dest, show_progress=False)
