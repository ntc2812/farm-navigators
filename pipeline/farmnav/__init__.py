"""Pipeline dữ liệu NASA cho game Farm Navigators.

Luồng: tải từng nguồn (POWER, IMERG, SMAP, MODIS, HLS) → lưu quan sát thô vào MongoDB
→ gộp theo tuần → xuất "gói kịch bản" JSON cho game (src/data/packs/<game_id>.json).
"""

__version__ = "0.1.0"
