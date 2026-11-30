from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import yaml

PIPELINE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = PIPELINE_DIR.parent
CONFIG_DIR = PIPELINE_DIR / "config"
CACHE_DIR = PIPELINE_DIR / "cache"
PACKS_DIR = REPO_DIR / "src" / "data" / "packs"


@dataclass(frozen=True)
class Plot:
    index: int
    row: int
    col: int
    lat: float
    lon: float


@dataclass
class Scenario:
    raw: dict[str, Any]

    @property
    def id(self) -> str:
        return self.raw["id"]

    @property
    def game_id(self) -> str:
        return self.raw["game_id"]

    @property
    def farm(self) -> dict[str, Any]:
        return self.raw["farm"]

    @property
    def season(self) -> dict[str, Any]:
        return self.raw["season"]

    @property
    def sources(self) -> dict[str, Any]:
        return self.raw["sources"]

    @property
    def start(self) -> date:
        s = self.season["start"]
        return s if isinstance(s, date) else date.fromisoformat(str(s))

    @property
    def n_weeks(self) -> int:
        return int(self.season["weeks"])

    @property
    def end(self) -> date:
        """Ngày cuối cùng (bao gồm) của mùa vụ."""
        return self.start + timedelta(days=7 * self.n_weeks - 1)

    def week_of(self, d: date) -> int | None:
        """Tuần (1-based) chứa ngày d, hoặc None nếu ngoài mùa vụ."""
        k = (d - self.start).days // 7 + 1
        return k if 1 <= k <= self.n_weeks else None

    def week_range(self, week: int) -> tuple[date, date]:
        a = self.start + timedelta(days=7 * (week - 1))
        return a, a + timedelta(days=6)

    def plots(self) -> list[Plot]:
        """Tâm các thửa trên lưới đều, mỗi thửa cách nhau plot_size_m (hàng 0 ở phía bắc)."""
        f = self.farm
        size = float(f["plot_size_m"])
        dlat = size / 111_320.0
        dlon = size / (111_320.0 * math.cos(math.radians(f["lat"])))
        rows, cols = int(f["rows"]), int(f["cols"])
        out = []
        for r in range(rows):
            for c in range(cols):
                out.append(
                    Plot(
                        index=r * cols + c,
                        row=r,
                        col=c,
                        lat=f["lat"] + ((rows - 1) / 2 - r) * dlat,
                        lon=f["lon"] + (c - (cols - 1) / 2) * dlon,
                    )
                )
        return out

    def bbox(self, pad_m: float = 60.0) -> tuple[float, float, float, float]:
        """(west, south, east, north) bao trùm mọi thửa, nới thêm pad_m."""
        ps = self.plots()
        dlat = pad_m / 111_320.0
        dlon = pad_m / (111_320.0 * math.cos(math.radians(self.farm["lat"])))
        return (
            min(p.lon for p in ps) - dlon,
            min(p.lat for p in ps) - dlat,
            max(p.lon for p in ps) + dlon,
            max(p.lat for p in ps) + dlat,
        )


def load(name: str) -> Scenario:
    path = Path(name)
    if not path.exists():
        path = CONFIG_DIR / f"{name}.yaml"
    with open(path, encoding="utf-8") as fh:
        return Scenario(yaml.safe_load(fh))
