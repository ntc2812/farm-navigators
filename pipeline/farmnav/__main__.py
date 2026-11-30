"""Dòng lệnh: python -m farmnav <fetch|build|run> --scenario mekong_2020 [...]"""

from __future__ import annotations

import argparse
import logging
import sys
import time
from pathlib import Path

from farmnav import build as builder
from farmnav import config

SOURCES = ("power", "imerg", "smap", "modis", "hls")


def _fetchers():
    from farmnav.sources import hls, imerg, modis, power, smap

    return {"power": power.fetch, "imerg": imerg.fetch, "smap": smap.fetch, "modis": modis.fetch, "hls": hls.fetch}


# Kho dữ liệu → tên "ứng dụng" cần bật trong Earthdata (Applications → Authorized Apps).
EARTHDATA_APPS = {
    "gesdisc": "NASA GESDISC DATA ARCHIVE",
    "nsidc": "NSIDC_DATAPOOL_OPS",
    "lpdaac": "LP DAAC Data Pool",
}


def _explain(exc: Exception) -> str:
    msg = str(exc)
    if "403" in msg or "401" in msg:
        for host, app in EARTHDATA_APPS.items():
            if host in msg.lower():
                return (
                    f"{msg}\n    → Tài khoản Earthdata chưa cấp quyền cho kho này. Vào urs.earthdata.nasa.gov → "
                    f"Applications → Authorized Apps → Approve More Applications → bật \"{app}\"."
                )
        return f"{msg}\n    → Token hết hạn hoặc thiếu quyền. Tạo token mới trên urs.earthdata.nasa.gov."
    return msg


def cmd_fetch(sc: config.Scenario, sources: list[str]) -> list[str]:
    """Chạy lần lượt các nguồn, nguồn này lỗi không chặn nguồn khác. Trả danh sách nguồn bị lỗi."""
    fetchers = _fetchers()
    failed = []
    for name in sources:
        try:
            n = fetchers[name](sc)
            logging.info("✓ %s: %d bản ghi mới", name, n)
        except Exception as exc:
            failed.append(name)
            from farmnav.earthdata import describe

            logging.error("✗ %s: %s", name, _explain(exc) if str(exc).strip() else describe(exc))
    return failed


def cmd_auto(sc: config.Scenario, sources: list[str], interval_min: float, max_hours: float) -> bool:
    """Lặp: chạy các nguồn chưa xong → build → nghỉ → chạy lại nguồn lỗi, cho tới khi đủ hết.

    Mỗi vòng, nguồn đã xong chỉ tốn một lượt tìm kiếm (granule đã xử lý được bỏ qua).
    Gói cho game được cập nhật ngay khi build đủ dữ liệu bắt buộc, kể cả khi vẫn còn
    nguồn phụ đang lỗi (ví dụ mưa tạm lấy từ POWER khi IMERG chưa có quyền).
    """
    deadline = time.monotonic() + max_hours * 3600
    pending = list(sources)
    cycle = 0
    while True:
        cycle += 1
        logging.info("── Vòng %d: %s", cycle, ", ".join(pending))
        failed = cmd_fetch(sc, pending)
        built = cmd_build(sc, allow_missing=False, out=None)
        if built and not failed:
            logging.info("✓ Hoàn tất: đủ mọi nguồn, đã xuất gói cho game.")
            return True
        if not failed:
            logging.error("Mọi nguồn đã chạy xong nhưng vẫn thiếu dữ liệu bắt buộc (xem log build ở trên). Dừng.")
            return False
        pending = failed  # nguồn đã chạy được thì không cần lặp lại
        if time.monotonic() + interval_min * 60 > deadline:
            logging.error("Hết %.0f giờ chờ mà vẫn còn lỗi: %s", max_hours, ", ".join(failed) or "thiếu dữ liệu")
            return False
        logging.info("Nghỉ %.0f phút rồi chạy lại: %s", interval_min, ", ".join(pending))
        time.sleep(interval_min * 60)


def cmd_build(sc: config.Scenario, allow_missing: bool, out: Path | None) -> bool:
    try:
        pack = builder.build(sc, allow_missing=allow_missing)
    except (builder.MissingData, builder.SanityError) as exc:
        logging.error("%s", exc)
        return False
    if allow_missing and (pack["meta"]["missing"] or pack["meta"]["problems"]) and out is None:
        out = config.PIPELINE_DIR / "out" / f"{sc.game_id}.preview.json"
        logging.warning("Gói còn thiếu dữ liệu → chỉ ghi bản xem trước, không đưa vào game: %s", out)
    builder.export(sc, pack, out)
    return True


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="farmnav", description="Pipeline dữ liệu NASA cho Farm Navigators")
    p.add_argument("command", choices=["fetch", "build", "run", "auto"], help="auto = chạy lại nguồn lỗi theo chu kỳ cho tới khi đủ")
    p.add_argument("--scenario", default="mekong_2020")
    p.add_argument("--sources", default=",".join(SOURCES), help=f"danh sách, cách nhau bởi dấu phẩy: {','.join(SOURCES)}")
    p.add_argument("--allow-missing", action="store_true", help="vẫn xuất khi thiếu dữ liệu (chỉ ra bản xem trước)")
    p.add_argument("--out", type=Path, help="ghi gói JSON ra đường dẫn khác")
    p.add_argument("--interval", type=float, default=15, help="auto: số phút nghỉ giữa các vòng (mặc định 15)")
    p.add_argument("--max-hours", type=float, default=12, help="auto: dừng sau bấy nhiêu giờ (mặc định 12)")
    p.add_argument("-v", "--verbose", action="store_true")
    a = p.parse_args(argv)

    logging.basicConfig(level=logging.DEBUG if a.verbose else logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    for noisy in ("urllib3", "fsspec", "asyncio", "rasterio", "botocore", "s3fs"):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    sc = config.load(a.scenario)
    sources = [s.strip() for s in a.sources.split(",") if s.strip()]
    bad = [s for s in sources if s not in SOURCES]
    if bad:
        p.error(f"nguồn không hợp lệ: {bad}")

    if a.command == "auto":
        return 0 if cmd_auto(sc, sources, a.interval, a.max_hours) else 1
    ok = True
    if a.command in ("fetch", "run"):
        ok = not cmd_fetch(sc, sources) and ok
    if a.command in ("build", "run"):
        ok = cmd_build(sc, a.allow_missing, a.out) and ok
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
