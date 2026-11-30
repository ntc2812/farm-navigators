"""HLS v2.0 (Landsat 8/9 + Sentinel-2) — NDVI 30 m cho từng thửa.

Mỗi thửa ≈ 1 pixel. Đọc qua HTTP range request (rasterio + fsspec) chỉ một cửa sổ nhỏ
quanh trang trại cho băng đỏ, cận hồng ngoại và Fmask; không tải cả cảnh.
"""

from __future__ import annotations

import logging
import re
from datetime import datetime

import numpy as np
import rasterio
from rasterio.warp import transform as warp_transform
from rasterio.windows import Window

from farmnav import earthdata, store
from farmnav.config import Scenario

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


def _read_points(url: str, fs, lons: list[float], lats: list[float]) -> np.ndarray:
    with rasterio.open(url, opener=fs.open) as ds:
        xs, ys = warp_transform("EPSG:4326", ds.crs, lons, lats)
        rc = [ds.index(x, y) for x, y in zip(xs, ys)]
        rows = [r for r, _ in rc]
        cols = [c for _, c in rc]
        r0, c0 = max(min(rows), 0), max(min(cols), 0)
        win = Window(c0, r0, max(cols) - c0 + 1, max(rows) - r0 + 1)
        arr = ds.read(1, window=win, boundless=True, fill_value=FILL)
        return np.array([arr[r - r0, c - c0] for r, c in rc])


def fetch(sc: Scenario) -> int:
    cfg = sc.sources["hls"]
    plots = sc.plots()
    lons = [p.lon for p in plots]
    lats = [p.lat for p in plots]
    fs = earthdata.https_fs()
    docs: list[dict] = []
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
            try:
                red = _read_points(red_u, fs, lons, lats).astype(float)
                nir = _read_points(nir_u, fs, lons, lats).astype(float)
                fmask = _read_points(fm_u, fs, lons, lats).astype(int)
            except Exception as exc:  # cảnh không phủ trang trại, lỗi mạng…
                log.warning("HLS: bỏ qua %s (%s)", gid, exc)
                continue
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
    return len(docs)
