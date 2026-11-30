"""ET₀ theo FAO-56 Penman–Monteith (Allen và cs., 1998), bước ngày."""

from __future__ import annotations

import math


def sat_vp(t: float) -> float:
    """Áp suất hơi bão hoà e°(T) (kPa), FAO-56 pt. 11."""
    return 0.6108 * math.exp(17.27 * t / (t + 237.3))


def extraterrestrial_radiation(lat_deg: float, doy: int) -> float:
    """Ra (MJ m⁻² ngày⁻¹), FAO-56 pt. 21."""
    phi = math.radians(lat_deg)
    dr = 1 + 0.033 * math.cos(2 * math.pi * doy / 365)
    delta = 0.409 * math.sin(2 * math.pi * doy / 365 - 1.39)
    ws = math.acos(max(-1.0, min(1.0, -math.tan(phi) * math.tan(delta))))
    return 24 * 60 / math.pi * 0.0820 * dr * (ws * math.sin(phi) * math.sin(delta) + math.cos(phi) * math.cos(delta) * math.sin(ws))


def et0_fao56(*, tmax: float, tmin: float, ea: float, u2: float, rs: float, lat_deg: float, doy: int, z: float) -> float:
    """ET₀ (mm/ngày).

    tmax, tmin: °C · ea: áp suất hơi thực (kPa) · u2: gió ở 2 m (m/s)
    rs: bức xạ sóng ngắn (MJ m⁻² ngày⁻¹) · z: độ cao (m)
    """
    tmean = (tmax + tmin) / 2
    p = 101.3 * ((293 - 0.0065 * z) / 293) ** 5.26
    gamma = 0.000665 * p
    es = (sat_vp(tmax) + sat_vp(tmin)) / 2
    delta = 4098 * sat_vp(tmean) / (tmean + 237.3) ** 2
    ra = extraterrestrial_radiation(lat_deg, doy)
    rso = (0.75 + 2e-5 * z) * ra
    rns = 0.77 * rs
    sigma = 4.903e-9
    rel = min(rs / rso, 1.0) if rso > 0 else 0.0
    rnl = sigma * ((tmax + 273.16) ** 4 + (tmin + 273.16) ** 4) / 2 * (0.34 - 0.14 * math.sqrt(max(ea, 0.0))) * (1.35 * rel - 0.35)
    rn = rns - rnl
    num = 0.408 * delta * rn + gamma * 900 / (tmean + 273) * u2 * (es - ea)
    den = delta + gamma * (1 + 0.34 * u2)
    return max(0.0, num / den)
