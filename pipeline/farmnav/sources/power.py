"""NASA POWER — khí tượng ngày tại tâm trang trại. Không cần đăng nhập."""

from __future__ import annotations

import logging
from datetime import date

import requests

from farmnav import store
from farmnav.config import Scenario
from farmnav.et0 import et0_fao56, sat_vp

log = logging.getLogger(__name__)
URL = "https://power.larc.nasa.gov/api/temporal/daily/point"
FILL = -999.0


def fetch(sc: Scenario) -> int:
    cfg = sc.sources["power"]
    params = {
        "parameters": ",".join(cfg["parameters"]),
        "community": cfg.get("community", "AG"),
        "latitude": sc.farm["lat"],
        "longitude": sc.farm["lon"],
        "start": sc.start.strftime("%Y%m%d"),
        "end": sc.end.strftime("%Y%m%d"),
        "format": "JSON",
    }
    log.info("POWER: tải %s → %s", params["start"], params["end"])
    r = requests.get(URL, params=params, timeout=120)
    r.raise_for_status()
    body = r.json()
    z = float(body["geometry"]["coordinates"][2])
    series: dict[str, dict[str, float]] = body["properties"]["parameter"]
    units = {k: v.get("units") for k, v in body.get("parameters", {}).items()}

    docs = []
    days = sorted(next(iter(series.values())).keys())
    for key in days:
        d = date(int(key[:4]), int(key[4:6]), int(key[6:]))
        row = {p: series[p].get(key) for p in series}
        clean = {p: (None if v is None or v <= FILL else v) for p, v in row.items()}
        for p, v in clean.items():
            docs.append(store.obs(sc.id, "POWER", p, d, v, unit=units.get(p)))
        et0 = _et0(clean, sc.farm["lat"], d, z, rs_in_mj="MJ" in (units.get("ALLSKY_SFC_SW_DWN") or ""))
        docs.append(store.obs(sc.id, "POWER", "ET0", d, et0, unit="mm/day", qc="FAO-56 PM"))

    n = store.upsert_observations(docs)
    store.mark_granule(sc.id, "POWER", f"power-daily-{params['start']}-{params['end']}", elevation_m=z, url=r.url)
    log.info("POWER: %d bản ghi (%d ngày)", n, len(days))
    return n


def _et0(v: dict[str, float | None], lat: float, d: date, z: float, rs_in_mj: bool) -> float | None:
    need = ("T2M_MAX", "T2M_MIN", "WS2M", "ALLSKY_SFC_SW_DWN")
    if any(v.get(k) is None for k in need):
        return None
    if v.get("T2MDEW") is not None:
        ea = sat_vp(v["T2MDEW"])  # FAO-56 pt. 14
    elif v.get("RH2M") is not None:
        ea = v["RH2M"] / 100 * (sat_vp(v["T2M_MAX"]) + sat_vp(v["T2M_MIN"])) / 2  # pt. 19
    else:
        return None
    rs = v["ALLSKY_SFC_SW_DWN"]
    # POWER mặc định trả kW-hr/m²/ngày → đổi sang MJ/m²/ngày (1 kWh = 3,6 MJ)
    rs_mj = rs if rs_in_mj else rs * 3.6
    return et0_fao56(tmax=v["T2M_MAX"], tmin=v["T2M_MIN"], ea=ea, u2=v["WS2M"], rs=rs_mj, lat_deg=lat, doy=d.timetuple().tm_yday, z=z)
