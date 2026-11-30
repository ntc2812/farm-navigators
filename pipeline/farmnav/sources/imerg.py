"""GPM IMERG Final, ngày, 0,1° — lượng mưa tại ô chứa trang trại.

Chỉ đọc đúng một ô lưới qua HTTP range request (h5py + fsspec), không tải cả file toàn cầu.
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
FILL = -9999.9


def fetch(sc: Scenario) -> int:
    cfg = sc.sources["imerg"]
    lat, lon = sc.farm["lat"], sc.farm["lon"]
    granules = earthdata.search(cfg["short_name"], sc.start, sc.end, sc.bbox(), version=cfg.get("version"))
    fs = earthdata.https_fs()
    docs: list[dict] = []
    failed: list[str] = []
    last_exc: BaseException | None = None

    def one(g) -> dict | None:
        gid = earthdata.granule_id(g)
        m = re.search(r"3IMERG\.(\d{8})", gid)
        if not m:
            log.warning("IMERG: không đọc được ngày từ %s", gid)
            return None
        d = date(int(m[1][:4]), int(m[1][4:6]), int(m[1][6:]))
        url = next(u for u in earthdata.links(g) if u.endswith((".nc4", ".HDF5", ".h5")))
        with fs.open(url, "rb") as fh, h5py.File(fh, "r") as f:
            ds = f["precipitation"] if "precipitation" in f else f["Grid/precipitation"]
            lons = f["lon"][:] if "lon" in f else f["Grid/lon"][:]
            lats = f["lat"][:] if "lat" in f else f["Grid/lat"][:]
            ilon = int(np.abs(lons - lon).argmin())
            ilat = int(np.abs(lats - lat).argmin())
            # V07 daily: (time, lon, lat)
            v = float(ds[0, ilon, ilat])
        value = None if v <= FILL + 1 else v
        doc = store.obs(sc.id, "IMERG", "precipitation", d, value, unit="mm/day", granule=gid, qc={"cell": [float(lats[ilat]), float(lons[ilon])]})
        store.upsert_observations([doc])
        store.mark_granule(sc.id, "IMERG", gid, date=d.isoformat(), url=url)
        return doc

    for g in granules:
        gid = earthdata.granule_id(g)
        if store.granule_done(sc.id, "IMERG", gid):
            continue
        try:
            doc = earthdata.retry(one, g, what=f"IMERG {gid}")
            if doc:
                docs.append(doc)
        except Exception as exc:
            if isinstance(exc, earthdata.AuthError) or "403" in str(exc) or "401" in str(exc):
                raise  # chưa đăng nhập / thiếu quyền: báo ngay, thử từng ngày cũng vô ích
            failed.append(gid)
            last_exc = exc
            log.warning("IMERG: bỏ qua %s (%s)", gid, earthdata.describe(exc))
    n_new = len(docs)
    log.info("IMERG: %d ngày mới", n_new)
    if failed:
        raise earthdata.PartialFailure("IMERG", failed, last_exc)  # type: ignore[arg-type]
    return len(docs)
