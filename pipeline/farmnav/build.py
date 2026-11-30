"""Gộp quan sát trong MongoDB thành gói kịch bản theo tuần (định dạng ScenarioPack của game)."""

from __future__ import annotations

import json
import logging
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from farmnav import store
from farmnav.config import PACKS_DIR, Scenario

log = logging.getLogger(__name__)

# Bắt buộc phải có số liệu thật cho mọi tuần, nếu không thì không xuất gói cho game.
REQUIRED = ("et0", "rain", "t2m", "rh", "lst", "ndviObserved")


class MissingData(RuntimeError):
    pass


class SanityError(RuntimeError):
    """Số liệu đủ nhưng vô lý (sai đơn vị, đọc nhầm pixel, chọn nhầm vị trí…)."""


# Khoảng hợp lý cho từng biến tuần: (thấp nhất, cao nhất)
RANGES = {"et0": (0.5, 12), "rain": (0, 400), "t2m": (5, 45), "rh": (10, 100), "lst": (-10, 70), "ndviObserved": (-0.2, 1.0)}
# NDVI đỉnh vụ của ruộng lúa khoẻ thường > 0,6; dưới ngưỡng này nhiều khả năng toạ độ không trúng ruộng lúa
MIN_PEAK_NDVI = 0.5


def _sanity(weekly: dict[str, list[float | None]], potential: list[float | None]) -> list[str]:
    problems = []
    for key, (lo, hi) in RANGES.items():
        bad = [(i + 1, round(v, 2)) for i, v in enumerate(weekly.get(key, [])) if v is not None and not lo <= v <= hi]
        if bad:
            problems.append(f"{key} ngoài khoảng [{lo}, {hi}] ở tuần {bad}")
    peak = max((v for v in potential if v is not None), default=None)
    if peak is not None and peak < MIN_PEAK_NDVI:
        problems.append(f"NDVI đỉnh vụ chỉ {peak:.2f} (< {MIN_PEAK_NDVI}): toạ độ trang trại có thể không phải ruộng lúa")
    return problems


def _frame(sc: Scenario) -> pd.DataFrame:
    rows = store.find_observations(sc.id)
    if not rows:
        return pd.DataFrame(columns=["source", "var", "date", "plot", "value"])
    df = pd.DataFrame(rows)
    df["date"] = pd.to_datetime(df["date"]).dt.date
    return df


def _daily(df: pd.DataFrame, source: str, var: str | tuple[str, ...]) -> pd.Series:
    vars_ = (var,) if isinstance(var, str) else var
    sub = df[(df.source == source) & (df["var"].isin(vars_)) & df["value"].notna()]
    if sub.empty:
        return pd.Series(dtype=float)
    return sub.groupby("date")["value"].mean().sort_index()


def _composite_to_daily(series: pd.Series, period_days: int) -> pd.Series:
    """Ảnh tổng hợp N ngày (ngày = ngày bắt đầu) → chuỗi ngày, mỗi ngày nhận giá trị của kỳ chứa nó."""
    out: dict[date, list[float]] = {}
    for start, v in series.items():
        for k in range(period_days):
            out.setdefault(start + timedelta(days=k), []).append(float(v))
    return pd.Series({d: float(np.mean(vs)) for d, vs in out.items()}).sort_index()


def _weekly(sc: Scenario, daily: pd.Series, how: str = "mean", min_days: int = 1) -> tuple[list[float | None], list[int]]:
    vals: list[float | None] = []
    counts: list[int] = []
    for w in range(1, sc.n_weeks + 1):
        a, b = sc.week_range(w)
        s = daily[(daily.index >= a) & (daily.index <= b)] if len(daily) else daily
        counts.append(int(len(s)))
        if len(s) < min_days:
            vals.append(None)
        else:
            vals.append(float(s.sum() if how == "sum" else s.mean()))
    return vals, counts


def _interp(vals: list[float | None]) -> tuple[list[float | None], list[bool]]:
    """Nội suy tuyến tính chỗ trống, hai đầu lấy giá trị gần nhất. Trả kèm cờ 'đã nội suy'."""
    arr = np.array([np.nan if v is None else v for v in vals], dtype=float)
    filled = np.isnan(arr)
    if filled.all():
        return [None] * len(vals), [True] * len(vals)
    idx = np.arange(len(arr))
    arr[filled] = np.interp(idx[filled], idx[~filled], arr[~filled])
    return [float(x) for x in arr], [bool(f) for f in filled]


def _plot_ndvi(df: pd.DataFrame, sc: Scenario) -> np.ndarray:
    """Ma trận [thửa, tuần] NDVI HLS (gộp L30 + S30), NaN nếu tuần đó không có cảnh sạch."""
    n_plots = int(sc.farm["rows"]) * int(sc.farm["cols"])
    out = np.full((n_plots, sc.n_weeks), np.nan)
    sub = df[(df.source == "HLS") & df["value"].notna() & df["plot"].notna()]
    for (plot, d), g in sub.groupby(["plot", "date"]):
        w = sc.week_of(d)
        if w is None:
            continue
        cur = out[int(plot), w - 1]
        v = float(g["value"].mean())
        out[int(plot), w - 1] = v if np.isnan(cur) else (cur + v) / 2
    return out


def _stage_list(sc: Scenario) -> list[str]:
    stages: list[str] = []
    for name, n in sc.season["stages"]:
        stages += [name] * int(n)
    if len(stages) != sc.n_weeks:
        raise ValueError(f"Tổng số tuần các giai đoạn ({len(stages)}) khác season.weeks ({sc.n_weeks})")
    return stages


def build(sc: Scenario, allow_missing: bool = False) -> dict[str, Any]:
    df = _frame(sc)
    n_w = sc.n_weeks

    et0, et0_n = _weekly(sc, _daily(df, "POWER", "ET0"), min_days=4)
    t2m, _ = _weekly(sc, _daily(df, "POWER", "T2M"), min_days=4)
    rh, _ = _weekly(sc, _daily(df, "POWER", "RH2M"), min_days=4)
    rain_imerg, rain_n = _weekly(sc, _daily(df, "IMERG", "precipitation"), how="sum", min_days=6)
    rain_power, _ = _weekly(sc, _daily(df, "POWER", "PRECTOTCORR"), how="sum", min_days=6)
    rain = [ri if ri is not None else rp for ri, rp in zip(rain_imerg, rain_power)]
    rain_src = ["IMERG" if ri is not None else ("POWER" if rp is not None else None) for ri, rp in zip(rain_imerg, rain_power)]

    lst_raw, _ = _weekly(sc, _composite_to_daily(_daily(df, "MODIS", "lst_day"), 8))
    lst, lst_filled = _interp(lst_raw)
    modis_raw, _ = _weekly(sc, _composite_to_daily(_daily(df, "MODIS", "ndvi"), 16))
    ndvi_modis, _ = _interp(modis_raw)
    sm_root, _ = _weekly(sc, _daily(df, "SMAP", "sm_rootzone"))
    sm_surf, _ = _weekly(sc, _daily(df, "SMAP", "sm_surface"))

    plots = _plot_ndvi(df, sc)  # [thửa, tuần]
    clear_frac = np.mean(~np.isnan(plots), axis=0) if plots.size else np.zeros(n_w)
    farm_obs = [float(np.nanmean(plots[:, w])) if clear_frac[w] >= 0.5 else None for w in range(n_w)]
    ndvi_obs, ndvi_filled = _interp(farm_obs)

    # Mỗi thửa: nội suy theo thời gian, rồi lấy phân vị 90 giữa các thửa làm "ruộng khoẻ" (tiềm năng).
    plot_interp = np.array([_interp([None if np.isnan(v) else v for v in row])[0] for row in plots], dtype=float) if plots.size else plots
    if plot_interp.size and not np.isnan(plot_interp.astype(float)).all():
        potential = np.nanpercentile(plot_interp, 90, axis=0)
        mid = slice(max(0, n_w // 3), max(1, 3 * n_w // 4))  # giữa vụ, khi khác biệt giữa thửa rõ nhất
        ratio = np.nanmedian(plot_interp[:, mid] / potential[mid], axis=1)
        vigor = [float(np.clip(r, 0.4, 1.0)) for r in ratio]
        potential_l = [float(v) for v in potential]
    else:
        vigor, potential_l = [], [None] * n_w

    weekly = {"et0": et0, "rain": rain, "t2m": t2m, "rh": rh, "lst": lst, "ndviObserved": ndvi_obs}
    missing = {k: [i + 1 for i, v in enumerate(vs) if v is None] for k, vs in weekly.items()}
    missing = {k: v for k, v in missing.items() if v}
    if missing and not allow_missing:
        raise MissingData(f"Thiếu dữ liệu theo tuần: {missing}. Chạy thêm các nguồn còn thiếu, hoặc dùng --allow-missing để xuất bản xem trước.")
    problems = _sanity(weekly, potential_l)
    if problems and not allow_missing:
        raise SanityError("Số liệu không hợp lý, chưa xuất gói cho game:\n  - " + "\n  - ".join(problems))

    season = sc.season
    stages = _stage_list(sc)
    salinity = set(season.get("salinity_weeks", []))
    weeks = []
    for i in range(n_w):
        weeks.append(
            {
                "week": i + 1,
                "stage": stages[i],
                "kc": season["kc"][i],
                "et0": _r(et0[i], 2),
                "rain": _r(rain[i], 1),
                "t2m": _r(t2m[i], 1),
                "rh": _r(rh[i], 0),
                "lst": _r(lst[i], 1),
                "salinity": (i + 1) in salinity,
                "ndviPotential": _r(potential_l[i], 3),
                "ndviObserved": _r(ndvi_obs[i], 3),
                "nDemand": season["n_demand"][i],
                "ndviModis": _r(ndvi_modis[i], 3),
                "smapRootZone": _r(sm_root[i], 3),
                "smapSurface": _r(sm_surf[i], 3),
                "flags": {
                    "rainSource": rain_src[i],
                    "lstInterpolated": lst_filled[i],
                    "ndviInterpolated": ndvi_filled[i],
                    "hlsClearFraction": _r(float(clear_frac[i]), 2),
                    "powerDays": et0_n[i],
                    "imergDays": rain_n[i],
                },
            }
        )

    ag = sc.raw["agronomy"]
    cols, rows = int(sc.farm["cols"]), int(sc.farm["rows"])
    canal = set(sc.farm.get("canal_cols", []))
    soil = [
        {"fc": ag["soil_canal_fc"] if (i % cols) in canal else ag["soil"]["fc"], "wp": ag["soil"]["wp"], "zr": ag["soil"]["zr"]}
        for i in range(cols * rows)
    ]
    smap_init = next((v for v in sm_root if v is not None), None)

    pack = {
        "id": sc.game_id,
        "sample": False,
        "cols": cols,
        "rows": rows,
        "canalCols": sorted(canal),
        "soil": soil,
        "plotVigor": [_r(v, 3) for v in vigor] if vigor else None,
        "smapInitial": _r(smap_init, 3),
        "yieldMax": ag["yield_max"],
        "ky": ag["ky"],
        "pastureNdvi": ag["pasture_ndvi"],
        "weeks": weeks,
        "meta": {**_meta(sc, df, missing), "problems": problems},
    }
    return pack


def _r(v: float | None, nd: int) -> float | None:
    return None if v is None or (isinstance(v, float) and np.isnan(v)) else round(float(v), nd)


def _meta(sc: Scenario, df: pd.DataFrame, missing: dict[str, list[int]]) -> dict[str, Any]:
    granules = store.list_granules(sc.id)
    by_source: dict[str, dict[str, Any]] = {}
    for g in granules:
        s = by_source.setdefault(g["source"], {"source": g["source"], "granules": 0, "first": None, "last": None})
        s["granules"] += 1
        d = g.get("date")
        if d:
            s["first"] = min(filter(None, [s["first"], d]))
            s["last"] = max(filter(None, [s["last"], d]))
    return {
        "scenario": sc.id,
        "location": {"lat": sc.farm["lat"], "lon": sc.farm["lon"]},
        "season": {"start": sc.start.isoformat(), "end": sc.end.isoformat()},
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sources": sorted(by_source.values(), key=lambda s: s["source"]),
        "observations": int(len(df)),
        "missing": missing,
        "notes": [
            "Độ mặn kênh (salinity) nhập tay từ bản tin mặn, không lấy từ vệ tinh.",
            "Kc theo FAO-56; nhu cầu đạm theo tuần là giả định nông học.",
            "smapRootZone/smapSurface là sản phẩm đồng hoá mô hình SMAP L4 ở ô 9 km.",
        ],
    }


def export(sc: Scenario, pack: dict[str, Any], out: Path | None = None) -> Path:
    store.save_pack(sc.game_id, pack, preview=bool(pack["meta"]["missing"] or pack["meta"]["problems"]))
    path = out or PACKS_DIR / f"{sc.game_id}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    log.info("Đã xuất gói %s → %s", sc.game_id, path)
    return path
