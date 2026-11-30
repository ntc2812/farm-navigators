"""Dòng lệnh: python -m farmnav <fetch|build|run> --scenario mekong_2020 [...]"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from farmnav import build as builder
from farmnav import config

SOURCES = ("power", "imerg", "smap", "modis", "hls")


def _fetchers():
    from farmnav.sources import hls, imerg, modis, power, smap

    return {"power": power.fetch, "imerg": imerg.fetch, "smap": smap.fetch, "modis": modis.fetch, "hls": hls.fetch}


def cmd_fetch(sc: config.Scenario, sources: list[str]) -> bool:
    fetchers = _fetchers()
    ok = True
    for name in sources:
        try:
            n = fetchers[name](sc)
            logging.info("✓ %s: %d bản ghi", name, n)
        except Exception as exc:
            ok = False
            logging.error("✗ %s: %s", name, exc)
    return ok


def cmd_build(sc: config.Scenario, allow_missing: bool, out: Path | None) -> bool:
    try:
        pack = builder.build(sc, allow_missing=allow_missing)
    except builder.MissingData as exc:
        logging.error("%s", exc)
        return False
    if allow_missing and pack["meta"]["missing"] and out is None:
        out = config.PIPELINE_DIR / "out" / f"{sc.game_id}.preview.json"
        logging.warning("Gói còn thiếu dữ liệu → chỉ ghi bản xem trước, không đưa vào game: %s", out)
    builder.export(sc, pack, out)
    return True


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="farmnav", description="Pipeline dữ liệu NASA cho Farm Navigators")
    p.add_argument("command", choices=["fetch", "build", "run"])
    p.add_argument("--scenario", default="mekong_2020")
    p.add_argument("--sources", default=",".join(SOURCES), help=f"danh sách, cách nhau bởi dấu phẩy: {','.join(SOURCES)}")
    p.add_argument("--allow-missing", action="store_true", help="vẫn xuất khi thiếu dữ liệu (chỉ ra bản xem trước)")
    p.add_argument("--out", type=Path, help="ghi gói JSON ra đường dẫn khác")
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

    ok = True
    if a.command in ("fetch", "run"):
        ok = cmd_fetch(sc, sources) and ok
    if a.command in ("build", "run"):
        ok = cmd_build(sc, a.allow_missing, a.out) and ok
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
