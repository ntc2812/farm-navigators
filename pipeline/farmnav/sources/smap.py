"""SMAP L4 (SPL4SMGP) — độ ẩm đất lớp mặt 0–5 cm và vùng rễ 0–100 cm, lưới EASE-Grid 2.0 9 km.

Mỗi ngày lấy một granule 3 giờ (mặc định 04:30 UTC). Chỉ đọc ô 9 km chứa trang trại.
Đây là sản phẩm đồng hoá mô hình (không phải đo trực tiếp) — game có ghi chú điều này.
"""

from __future__ import annotations

import logging
import re
from datetime import date

import h5py
import numpy as np

from farmnav import earthdata, store
from farmnav.config import Scenario

log = logging.getLogger(__name__)
FILL = -9999.0


def fetch(sc: Scenario) -> int:
    cfg = sc.sources["smap"]
    tod = cfg.get("time_of_day", "T043000")
    lat, lon = sc.farm["lat"], sc.farm["lon"]
    granules = [g for g in earthdata.search(cfg["short_name"], sc.start, sc.end, sc.bbox(), version=cfg.get("version")) if tod in earthdata.granule_id(g)]
    granules = _latest_version_per_time(granules)
    fs = earthdata.https_fs()
    docs: list[dict] = []
    failed: list[str] = []
    last_exc: BaseException | None = None
    state = {"cell": None}

    def one(g) -> list[dict]:
        gid = earthdata.granule_id(g)
        m = re.search(r"_(\d{8})T\d{6}_", gid)
        if not m:
            return []
        d = date(int(m[1][:4]), int(m[1][4:6]), int(m[1][6:]))
        url = next(u for u in earthdata.links(g) if u.endswith(".h5"))
        batch = []
        with fs.open(url, "rb") as fh, h5py.File(fh, "r") as f:
            if state["cell"] is None:
                lats = f["cell_lat"][:, 0]
                lons = f["cell_lon"][0, :]
                state["cell"] = (int(np.abs(lats - lat).argmin()), int(np.abs(lons - lon).argmin()))
                log.info("SMAP: ô EASE2 (%d, %d) ≈ %.3f, %.3f", *state["cell"], lats[state["cell"][0]], lons[state["cell"][1]])
            r, c = state["cell"]
            for var in ("sm_rootzone", "sm_surface"):
                v = float(f[f"Geophysical_Data/{var}"][r, c])
                batch.append(store.obs(sc.id, "SMAP", var, d, None if v <= FILL + 1 else v, unit="m3/m3", granule=gid, qc={"cell": [r, c]}))
        store.upsert_observations(batch)
        store.mark_granule(sc.id, "SMAP", gid, date=d.isoformat(), url=url)
        return batch

    todo = [g for g in granules if not store.granule_done(sc.id, "SMAP", earthdata.granule_id(g))]
    log.info("SMAP: còn %d/%d ngày chưa đọc", len(todo), len(granules))
    for k, g in enumerate(todo, 1):
        gid = earthdata.granule_id(g)
        try:
            docs.extend(earthdata.retry(one, g, what=f"SMAP {gid}"))
        except Exception as exc:
            if isinstance(exc, earthdata.AuthError) or "403" in str(exc) or "401" in str(exc):
                raise  # chưa đăng nhập / thiếu quyền: báo ngay
            failed.append(gid)
            last_exc = exc
            log.warning("SMAP: bỏ qua %s (%s)", gid, earthdata.describe(exc))
        if k % 10 == 0:
            log.info("SMAP: %d/%d", k, len(todo))
    log.info("SMAP: %d bản ghi mới", len(docs))
    if failed:
        raise earthdata.PartialFailure("SMAP", failed, last_exc)  # type: ignore[arg-type]
    return len(docs)


def _latest_version_per_time(granules: list) -> list:
    """Nếu CMR trả nhiều phiên bản cho cùng thời điểm, giữ phiên bản lớn nhất."""
    best: dict[str, tuple[str, object]] = {}
    for g in granules:
        gid = earthdata.granule_id(g)
        m = re.search(r"_(\d{8}T\d{6})_(Vv?\w+)_", gid)
        key, ver = (m[1], m[2]) if m else (gid, "")
        if key not in best or ver > best[key][0]:
            best[key] = (ver, g)
    return [g for _, g in best.values()]
