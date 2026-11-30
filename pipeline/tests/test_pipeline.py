"""Chạy: MONGODB_URI=mongomock:// pipeline/.venv/bin/python -m pytest pipeline/tests -q"""

import os
from datetime import timedelta

os.environ.setdefault("MONGODB_URI", "mongomock://")

import pytest

from farmnav import build, config, store
from farmnav.et0 import et0_fao56
from farmnav.sources.modis import sinusoidal_pixel


def test_et0_fao56_example_18():
    # FAO-56, ví dụ 18 (Uccle, 6/7): ET₀ ≈ 3,9 mm/ngày
    v = et0_fao56(tmax=21.5, tmin=12.3, ea=1.409, u2=2.078, rs=22.07, lat_deg=50.80, doy=187, z=100)
    assert v == pytest.approx(3.9, abs=0.05)


def test_modis_tile_for_mekong():
    h, v, row, col = sinusoidal_pixel(9.68, 105.57, 4800)
    assert (h, v) == (28, 8)
    assert 0 <= row < 4800 and 0 <= col < 4800


def test_plots_grid():
    sc = config.load("mekong_2020")
    ps = sc.plots()
    assert len(ps) == 24
    assert ps[0].lat > ps[-1].lat  # hàng 0 ở phía bắc
    assert ps[0].lon < ps[5].lon


def test_build_full_pack_from_synthetic_observations():
    sc = config.load("mekong_2020")
    sc.raw["id"] = "test_synthetic"
    docs = []
    for k in range(sc.n_weeks * 7):
        d = sc.start + timedelta(days=k)
        for var, val in (("ET0", 5.0), ("T2M", 27.0), ("RH2M", 75.0)):
            docs.append(store.obs(sc.id, "POWER", var, d, val))
        docs.append(store.obs(sc.id, "IMERG", "precipitation", d, 1.0))
        docs.append(store.obs(sc.id, "SMAP", "sm_rootzone", d, 0.3))
        if k % 8 == 0:
            docs.append(store.obs(sc.id, "MODIS", "lst_day", d, 33.0))
        if k % 5 == 0:
            for p in sc.plots():
                ndvi = 0.3 + 0.03 * (k // 7) - (0.15 if p.col >= 4 else 0)  # đỉnh ≈ 0,75
                docs.append(store.obs(sc.id, "HLS", "ndvi_L30", d, ndvi, plot=p.index))
    store.upsert_observations(docs)

    pack = build.build(sc)
    assert pack["sample"] is False and len(pack["weeks"]) == 16
    w = pack["weeks"][0]
    assert w["rain"] == pytest.approx(7.0) and w["et0"] == pytest.approx(5.0)
    assert pack["smapInitial"] == pytest.approx(0.3)
    # Thửa sát kênh (cột 5–6) phải "yếu" hơn thửa trong đồng
    assert pack["plotVigor"][5] < pack["plotVigor"][0]
    assert all(wk["ndviObserved"] is not None for wk in pack["weeks"])


def test_build_refuses_missing_data():
    sc = config.load("mekong_2020")
    sc.raw["id"] = "test_empty"
    with pytest.raises(build.MissingData):
        build.build(sc)


def test_hls_reads_one_pixel_per_plot(tmp_path):
    """GeoTIFF giả ở UTM 48N, giá trị = chỉ số pixel → 24 thửa phải là 24 pixel liền nhau, đúng thứ tự."""
    import numpy as np
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.warp import transform as warp

    from farmnav.sources.hls import _read_block

    sc = config.load("mekong_2020")
    lat, lon = sc.farm["lat"], sc.farm["lon"]
    (x,), (y,) = warp("EPSG:4326", "EPSG:32648", [lon], [lat])
    # Tâm trang trại rơi đúng mép pixel — trường hợp khó nhất
    x0, y0 = x - 20 * 30, y + 20 * 30
    data = np.arange(40 * 40, dtype="int16").reshape(40, 40)
    path = tmp_path / "band.tif"
    with rasterio.open(path, "w", driver="GTiff", width=40, height=40, count=1, dtype="int16", crs="EPSG:32648", transform=from_origin(x0, y0, 30, 30)) as dst:
        dst.write(data, 1)
    rows, cols = int(sc.farm["rows"]), int(sc.farm["cols"])
    vals = _read_block(path, lat, lon, rows, cols).astype(int)
    assert len(set(vals.tolist())) == rows * cols
    grid = vals.reshape(rows, cols)
    assert (np.diff(grid, axis=1) == 1).all()   # sang đông 1 thửa = sang phải 1 pixel
    assert (np.diff(grid, axis=0) == 40).all()  # xuống nam 1 thửa = xuống 1 hàng pixel


def test_build_rejects_absurd_values():
    """Dữ liệu đủ nhưng vô lý (LST −273 °C, NDVI phẳng 0,3) → không được xuất cho game."""
    sc = config.load("mekong_2020")
    sc.raw["id"] = "test_absurd"
    docs = []
    for k in range(sc.n_weeks * 7):
        d = sc.start + timedelta(days=k)
        for var, val in (("ET0", 5.0), ("T2M", 27.0), ("RH2M", 75.0)):
            docs.append(store.obs(sc.id, "POWER", var, d, val))
        docs.append(store.obs(sc.id, "IMERG", "precipitation", d, 1.0))
        if k % 8 == 0:
            docs.append(store.obs(sc.id, "MODIS", "lst_day", d, -273.1))
        if k % 5 == 0:
            for p in sc.plots():
                docs.append(store.obs(sc.id, "HLS", "ndvi_L30", d, 0.3, plot=p.index))
    store.upsert_observations(docs)
    with pytest.raises(build.SanityError) as err:
        build.build(sc)
    assert "lst" in str(err.value) and "không phải ruộng lúa" in str(err.value)
