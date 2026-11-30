"""HLS v2.0 (Landsat 8/9 + Sentinel-2) — NDVI 30 m cho từng thửa.

Mỗi thửa ≈ 1 pixel. Với mỗi cảnh chỉ tải 3 file COG cần dùng (băng đỏ, cận hồng ngoại,
Fmask; tổng khoảng vài chục MB) về pipeline/cache/HLS, đọc các pixel của trang trại rồi xoá.
(Đọc từng phần qua HTTP bằng rasterio + fsspec hay bị quá thời gian chờ nên không dùng.)
"""

from __future__ import annotations

import logging
import re
import shutil
from datetime import datetime
from pathlib import Path

import numpy as np
import rasterio
from rasterio.warp import transform as warp_transform
from rasterio.windows import Window

from farmnav import earthdata, store
from farmnav.config import CACHE_DIR, Scenario

log = logging.getLogger(__name__)

NIR_BAND = {"HLSL30": "B05", "HLSS30": "B8A"}
RED_BAND = "B04"
FILL = -9999
# Fmask: bit 1 mây, bit 2 sát mây, bit 3 bóng mây
CLOUD_BITS = 0b1110


def _scene_date(gid: str):
    m = re.search(r"\.(\d{7})T\d{6}\.", gid)  # .2020001T031109.
    if not m:
        raise ValueError(gid)
    return datetime.strptime(m[1], "%Y%j").date()


def _read_block(path: Path, lat: float, lon: float, rows: int, cols: int) -> np.ndarray:
    """Đọc khối rows×cols pixel quanh tâm trang trại, theo lưới của chính ảnh.

    Thửa (r, c) = pixel (r0 + r, c0 + c), hàng 0 ở phía bắc, cột 0 ở phía tây — cùng thứ tự với
    Scenario.plots(). Nhờ vậy mỗi thửa luôn là đúng một pixel 30 m, không có hai thửa trùng pixel.
    (Ảnh Landsat và Sentinel-2 trong HLS cùng lưới MGRS nên thửa khớp nhau giữa các cảnh.)
    """
    with rasterio.open(path) as ds:
        (x,), (y,) = warp_transform("EPSG:4326", ds.crs, [lon], [lat])
        rc, cc = ds.index(x, y)
        r0, c0 = rc - (rows - 1) // 2, cc - (cols - 1) // 2
        arr = ds.read(1, window=Window(c0, r0, cols, rows), boundless=True, fill_value=FILL)
        return arr.reshape(-1)


def fetch(sc: Scenario) -> int:
    cfg = sc.sources["hls"]
    plots = sc.plots()
    lat, lon = sc.farm["lat"], sc.farm["lon"]
    rows, cols = int(sc.farm["rows"]), int(sc.farm["cols"])
    docs: list[dict] = []
    failed: list[str] = []
    last_exc: BaseException | None = None
    for short in cfg["short_names"]:
        granules = earthdata.search(short, sc.start, sc.end, sc.bbox(), version=cfg.get("version"), cloud_cover=(0, cfg.get("max_cloud_pct", 100)))
        for g in granules:
            gid = earthdata.granule_id(g)
            if store.granule_done(sc.id, "HLS", gid):
                continue
            urls = earthdata.links(g)
            pick = lambda band: next((u for u in urls if u.endswith(f".{band}.tif")), None)  # noqa: E731
            red_u, nir_u, fm_u = pick(RED_BAND), pick(NIR_BAND[short]), pick("Fmask")
            if not (red_u and nir_u and fm_u):
                log.warning("HLS: thiếu băng trong %s", gid)
                continue
            tmp = CACHE_DIR / "HLS" / gid
            tmp.mkdir(parents=True, exist_ok=True)
            try:
                earthdata.retry(earthdata.download, [red_u, nir_u, fm_u], str(tmp), what=f"HLS tải {gid}")
                local = {u: tmp / u.rsplit("/", 1)[-1] for u in (red_u, nir_u, fm_u)}
                red = _read_block(local[red_u], lat, lon, rows, cols).astype(float)
                nir = _read_block(local[nir_u], lat, lon, rows, cols).astype(float)
                fmask = _read_block(local[fm_u], lat, lon, rows, cols).astype(int)
            except Exception as exc:  # lỗi mạng, file hỏng…
                if isinstance(exc, earthdata.AuthError) or "403" in str(exc) or "401" in str(exc):
                    raise  # chưa đăng nhập / thiếu quyền: báo ngay
                failed.append(gid)
                last_exc = exc
                log.warning("HLS: bỏ qua %s (%s)", gid, earthdata.describe(exc))
                continue
            finally:
                shutil.rmtree(tmp, ignore_errors=True)  # đọc xong thì xoá, không giữ cả cảnh
            d = _scene_date(gid)
            n_clear = 0
            batch: list[dict] = []
            for p, r, n, fm in zip(plots, red, nir, fmask):
                clear = r != FILL and n != FILL and fm != 255 and (fm & CLOUD_BITS) == 0
                ndvi = None
                if clear and (n + r) > 0:
                    ndvi = float((n - r) / (n + r))  # hệ số 0.0001 triệt tiêu khi chia
                    n_clear += 1
                batch.append(store.obs(sc.id, "HLS", f"ndvi_{short[-3:]}", d, ndvi, plot=p.index, granule=gid, qc={"fmask": int(fm), "sensor": short}))
            store.upsert_observations(batch)
            docs.extend(batch)
            store.mark_granule(sc.id, "HLS", gid, date=d.isoformat(), sensor=short, clear_plots=n_clear)
            log.info("HLS %s %s: %d/%d thửa không mây", short, d, n_clear, len(plots))
    if failed:
        raise earthdata.PartialFailure("HLS", failed, last_exc)  # type: ignore[arg-type]
    return len(docs)
