"""Lưu trữ MongoDB.

Collections:
  observations — một giá trị quan sát: (scenario, source, var, date, plot) là khoá duy nhất.
  granules     — các file/granule đã xử lý, để chạy lại thì bỏ qua (resume) và để trích nguồn.
  packs        — gói kịch bản đã gộp, đúng định dạng game đọc.

Kết nối qua biến môi trường MONGODB_URI (mặc định mongodb://localhost:27017) và
MONGODB_DB (mặc định farm_navigators). MONGODB_URI=mongomock:// dùng DB giả trong bộ nhớ
để chạy thử mà không cần cài MongoDB.
"""

from __future__ import annotations

import os
from datetime import date, datetime, timezone
from typing import Any, Iterable

from pymongo import ASCENDING, UpdateOne
from pymongo.database import Database

_db: Database | None = None


def get_db() -> Database:
    global _db
    if _db is not None:
        return _db
    uri = os.environ.get("MONGODB_URI", "mongodb://localhost:27017")
    name = os.environ.get("MONGODB_DB", "farm_navigators")
    if uri.startswith("mongomock://"):
        import mongomock

        client: Any = mongomock.MongoClient()
    else:
        from pymongo import MongoClient

        client = MongoClient(uri, serverSelectionTimeoutMS=5000, tz_aware=True)
        client.admin.command("ping")  # báo lỗi sớm nếu không kết nối được
    _db = client[name]
    _ensure_indexes(_db)
    return _db


def _ensure_indexes(db: Database) -> None:
    db.observations.create_index(
        [("scenario", ASCENDING), ("source", ASCENDING), ("var", ASCENDING), ("date", ASCENDING), ("plot", ASCENDING)],
        unique=True,
        name="obs_key",
    )
    db.granules.create_index([("scenario", ASCENDING), ("source", ASCENDING), ("granule", ASCENDING)], unique=True, name="granule_key")
    db.packs.create_index([("game_id", ASCENDING)], unique=True, name="pack_key")


def _iso(d: date | str) -> str:
    return d.isoformat() if isinstance(d, date) else d


def obs(scenario: str, source: str, var: str, d: date | str, value: float | None, *, plot: int | None = None, qc: Any = None, granule: str | None = None, unit: str | None = None) -> dict[str, Any]:
    return {
        "scenario": scenario,
        "source": source,
        "var": var,
        "date": _iso(d),
        "plot": plot,
        "value": None if value is None else float(value),
        "qc": qc,
        "granule": granule,
        "unit": unit,
    }


def upsert_observations(docs: Iterable[dict[str, Any]]) -> int:
    ops = [
        UpdateOne(
            {k: d[k] for k in ("scenario", "source", "var", "date", "plot")},
            {"$set": {**d, "updated_at": datetime.now(timezone.utc)}},
            upsert=True,
        )
        for d in docs
    ]
    if not ops:
        return 0
    db = get_db()
    if type(db.client).__module__.startswith("mongomock"):
        # mongomock chưa hỗ trợ UpdateOne của pymongo ≥ 4.9 trong bulk_write
        for op in ops:
            db.observations.update_one(op._filter, op._doc, upsert=True)
    else:
        db.observations.bulk_write(ops, ordered=False)
    return len(ops)


def granule_done(scenario: str, source: str, granule: str) -> bool:
    return get_db().granules.find_one({"scenario": scenario, "source": source, "granule": granule}) is not None


def mark_granule(scenario: str, source: str, granule: str, **meta: Any) -> None:
    get_db().granules.update_one(
        {"scenario": scenario, "source": source, "granule": granule},
        {"$set": {**meta, "processed_at": datetime.now(timezone.utc)}},
        upsert=True,
    )


def find_observations(scenario: str, source: str | None = None, var: str | None = None) -> list[dict[str, Any]]:
    q: dict[str, Any] = {"scenario": scenario}
    if source:
        q["source"] = source
    if var:
        q["var"] = var
    return list(get_db().observations.find(q, {"_id": 0}))


def list_granules(scenario: str) -> list[dict[str, Any]]:
    return list(get_db().granules.find({"scenario": scenario}, {"_id": 0}))


def save_pack(game_id: str, pack: dict[str, Any], preview: bool = False) -> None:
    """Gói hoàn chỉnh lưu ở game_id; bản xem trước (còn thiếu dữ liệu) lưu ở "<game_id>.preview"."""
    key = f"{game_id}.preview" if preview else game_id
    get_db().packs.update_one({"game_id": key}, {"$set": {"game_id": key, "preview": preview, "pack": pack, "saved_at": datetime.now(timezone.utc)}}, upsert=True)


def load_pack(game_id: str) -> dict[str, Any] | None:
    """Chỉ trả gói hoàn chỉnh, không bao giờ trả bản xem trước."""
    doc = get_db().packs.find_one({"game_id": game_id, "preview": {"$ne": True}})
    return doc["pack"] if doc else None
