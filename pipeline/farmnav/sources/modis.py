"""MODIS Terra: NDVI 250 m 16 ngày (MOD13Q1) và nhiệt độ bề mặt 1 km 8 ngày (MOD11A2).

File MODIS là HDF4-EOS nên phải tải về (lưu ở pipeline/cache/) rồi đọc bằng pyhdf.
Vị trí pixel tính theo lưới sin (sinusoidal) của MODIS.
"""

from __future__ import annotations

import logging
import math
import re
from datetime import date, timedelta
from pathlib import Path

from farmnav import earthdata, store
from farmnav.config import CACHE_DIR, Scenario

log = logging.getLogger(__name__)

R = 6371007.181
TILE = 1111950.5197665
X0, Y0 = -20015109.354, 10007554.677


def sinusoidal_pixel(lat: float, lon: float, n_pixels: int) -> tuple[int, int, int, int]:
    """Trả (h, v, row, col) của pixel chứa (lat, lon) trên lưới MODIS có n_pixels pixel/cạnh ô."""
    x = R * math.radians(lon) * math.cos(math.radians(lat))
    y = R * math.radians(lat)
    h = int((x - X0) // TILE)
    v = int((Y0 - y) // TILE)
    size = TILE / n_pixels
    col = int((x - (X0 + h * TILE)) // size)
    row = int(((Y0 - v * TILE) - y) // size)
    return h, v, row, col


def _composite_date(gid: str) -> date:
    m = re.search(r"\.A(\d{4})(\d{3})\.", gid)
    if not m:
        raise ValueError(gid)
    return date(int(m[1]), 1, 1) + timedelta(days=int(m[2]) - 1)


def _read(path: Path, sds: str, row: int, col: int) -> int:
    from pyhdf.SD import SD, SDC

    f = SD(str(path), SDC.READ)
    try:
        # Đọc theo vùng 1×1: pyhdf trả sai khi lấy một phần tử đơn lẻ của dữ liệu uint16 (LST)
        return int(f.select(sds)[row : row + 1, col : col + 1][0, 0])
    finally:
        f.end()


def _fetch_product(sc: Scenario, key: str, n_pixels: int, reader) -> int:
    cfg = sc.sources[key]
    lat, lon = sc.farm["lat"], sc.farm["lon"]
    h, v, row, col = sinusoidal_pixel(lat, lon, n_pixels)
    tile = f"h{h:02d}v{v:02d}"
    # Lấy thêm 16 ngày trước mùa vụ để có ảnh tổng hợp phủ tuần đầu.
    granules = earthdata.search(cfg["short_name"], sc.start - timedelta(days=16), sc.end, sc.bbox(), version=cfg.get("version"))
    granules = [g for g in granules if f".{tile}." in earthdata.granule_id(g)]
    todo = [g for g in granules if not store.granule_done(sc.id, cfg["short_name"], earthdata.granule_id(g))]
    if not todo:
        return 0
    dest = CACHE_DIR / cfg["short_name"]
    dest.mkdir(parents=True, exist_ok=True)
    docs = []
    failed: list[str] = []
    last_exc: BaseException | None = None
    for g in todo:
        gid = earthdata.granule_id(g)
        # Chỉ lấy file dữ liệu .hdf (granule còn kèm ảnh xem trước .jpg và metadata .cmr.xml)
        url = next((u for u in earthdata.links(g) if u.endswith(".hdf")), None)
        if url is None:
            log.warning("%s: %s không có file .hdf", key, gid)
            continue
        path = dest / url.rsplit("/", 1)[-1]
        try:
            if not _is_hdf4(path):
                earthdata.retry(earthdata.download, [url], str(dest), what=f"{key} tải {path.name}")
            if not _is_hdf4(path):
                raise RuntimeError(f"file tải về không phải HDF4: {path.name}")
            d = _composite_date(gid)
            batch = reader(sc, path, d, row, col, gid)
        except Exception as exc:
            if isinstance(exc, earthdata.AuthError) or "403" in str(exc) or "401" in str(exc):
                raise  # chưa đăng nhập / thiếu quyền: báo ngay
            failed.append(gid)
            last_exc = exc
            log.warning("%s: bỏ qua %s (%s)", key, gid, earthdata.describe(exc))
            continue
        store.upsert_observations(batch)
        docs.extend(batch)
        store.mark_granule(sc.id, cfg["short_name"], gid, date=d.isoformat(), tile=tile, pixel=[row, col])
    log.info("%s: %d bản ghi mới (ô %s, pixel %d,%d)", cfg["short_name"], len(docs), tile, row, col)
    if failed:
        raise earthdata.PartialFailure(cfg["short_name"], failed, last_exc)  # type: ignore[arg-type]
    return len(docs)


def _is_hdf4(path: Path) -> bool:
    """File HDF4 bắt đầu bằng 4 byte 0e 03 13 01."""
    try:
        with open(path, "rb") as fh:
            return fh.read(4) == b"\x0e\x03\x13\x01"
    except OSError:
        return False


def _read_ndvi(sc: Scenario, path: Path, d: date, row: int, col: int, gid: str) -> list[dict]:
    raw = _read(path, "250m 16 days NDVI", row, col)
    rel = _read(path, "250m 16 days pixel reliability", row, col)
    value = None if raw == -3000 or rel not in (0, 1) else raw * 0.0001
    return [store.obs(sc.id, "MODIS", "ndvi", d, value, granule=gid, qc={"reliability": rel})]


def _read_lst(sc: Scenario, path: Path, d: date, row: int, col: int, gid: str) -> list[dict]:
    raw = _read(path, "LST_Day_1km", row, col)
    qc = _read(path, "QC_Day", row, col)
    good = (qc & 0b11) in (0, 1)  # 00 = tốt, 01 = có kiểm tra
    value = None if raw == 0 or not good else raw * 0.02 - 273.15
    return [store.obs(sc.id, "MODIS", "lst_day", d, value, unit="degC", granule=gid, qc={"qc": qc})]


def fetch_ndvi(sc: Scenario) -> int:
    return _fetch_product(sc, "modis_ndvi", 4800, _read_ndvi)


def fetch_lst(sc: Scenario) -> int:
    return _fetch_product(sc, "modis_lst", 1200, _read_lst)


def fetch(sc: Scenario) -> int:
    n, errors = 0, []
    for f in (fetch_ndvi, fetch_lst):  # NDVI lỗi vẫn chạy LST và ngược lại
        try:
            n += f(sc)
        except Exception as exc:
            errors.append(exc)
    if errors:
        raise errors[0]
    return n
