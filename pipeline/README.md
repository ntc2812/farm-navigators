# Pipeline dữ liệu NASA → gói kịch bản cho game

Tải dữ liệu NASA, lưu quan sát thô vào **MongoDB**, gộp theo tuần, rồi xuất
`src/data/packs/<game_id>.json`. Game tự dùng file này thay cho số liệu minh hoạ.

```
POWER ─┐
IMERG ─┤                        ┌─ packs (MongoDB)
SMAP  ─┼─► observations ─► build ┤
MODIS ─┤    (MongoDB)            └─ src/data/packs/mekong.json ─► game
HLS   ─┘
```

| Nguồn | Sản phẩm | Cách đọc | Cần đăng nhập |
|---|---|---|---|
| NASA POWER | Khí tượng ngày → ET₀ FAO-56 | REST API | Không |
| GPM IMERG | `GPM_3IMERGDF` v07, mưa ngày 0,1° | Đọc 1 ô qua HTTP range | Earthdata |
| SMAP L4 | `SPL4SMGP`, ẩm vùng rễ + lớp mặt, 9 km | Đọc 1 ô qua HTTP range, 1 lần/ngày | Earthdata |
| MODIS | `MOD13Q1` NDVI 250 m, `MOD11A2` LST 1 km | Tải file HDF4 về `cache/`, đọc 1 pixel | Earthdata |
| HLS | `HLSL30` + `HLSS30` v2.0, NDVI 30 m từng thửa | Đọc cửa sổ nhỏ qua HTTP range | Earthdata |

AppEEARS không dùng.

## Cài đặt (một lần)

```bash
brew install uv
uv venv --python 3.12 pipeline/.venv
VIRTUAL_ENV=pipeline/.venv uv pip install -r pipeline/requirements.txt
```

**Earthdata Login** (tài khoản miễn phí ở urs.earthdata.nasa.gov). Chọn một trong hai:

- Tạo token trên trang Earthdata (Generate Token), rồi `export EARTHDATA_TOKEN=...` trong terminal.
- Hoặc tạo `~/.netrc` (quyền 600) với dòng
  `machine urs.earthdata.nasa.gov login <tên> password <mật khẩu>`.

Pipeline không ghi thông tin đăng nhập ra đâu cả.

**MongoDB**: đặt `MONGODB_URI` (mặc định `mongodb://localhost:27017`), tên DB `MONGODB_DB`
(mặc định `farm_navigators`). Dùng MongoDB cài trên máy hoặc chuỗi kết nối Atlas đều được.
`MONGODB_URI=mongomock://` dùng DB giả trong bộ nhớ để chạy thử.

## Chạy

Từ thư mục `pipeline/`:

```bash
.venv/bin/python -m farmnav fetch --sources power          # không cần đăng nhập
.venv/bin/python -m farmnav fetch --sources imerg,smap,modis,hls
.venv/bin/python -m farmnav build                         # ghi src/data/packs/mekong.json
.venv/bin/python -m farmnav run                           # fetch tất cả rồi build
```

- **Tự động chạy tới khi đủ:** `.venv/bin/python -m farmnav auto` chạy mọi nguồn, nguồn nào lỗi
  (chưa cấp quyền, mạng chập chờn…) thì cứ 15 phút thử lại, tối đa 12 giờ
  (`--interval`, `--max-hours`). Gói cho game được ghi ngay khi đủ dữ liệu bắt buộc.
  Lỗi 403 sẽ in ra đúng tên ứng dụng cần bật trong Earthdata (Applications → Authorized Apps).
- Chạy lại thì bỏ qua granule đã xử lý (lưu trong collection `granules`).
- `build` từ chối xuất nếu còn tuần thiếu dữ liệu bắt buộc. `--allow-missing` chỉ ghi bản
  xem trước vào `pipeline/out/`, không đưa vào game.
- Test: `MONGODB_URI=mongomock:// .venv/bin/python -m pytest tests -q`

## Collections MongoDB

| Collection | Một document là | Khoá |
|---|---|---|
| `observations` | một giá trị: nguồn, biến, ngày, thửa (nếu có), qc, granule | `scenario, source, var, date, plot` |
| `granules` | một file/granule đã xử lý, để resume và trích nguồn | `scenario, source, granule` |
| `packs` | gói kịch bản đã gộp, đúng định dạng game | `game_id` |

## Cần kiểm tra trước khi dùng thật

- **Toạ độ trang trại** trong `config/mekong_2020.yaml` (Long Mỹ, Hậu Giang) cần xác nhận
  là ruộng lúa trên Worldview/HLS.
- **Tuần nước mặn** nhập tay; cần đối chiếu bản tin mặn của SIWRR mùa khô 2019–2020.
- **ET₀ từ POWER** khá cao ở tháng 2–3/2020 (6–8 mm/ngày) do gió 2 m của POWER (MERRA-2,
  ô ~50 km) đạt 5–6 m/s mùa gió Đông Bắc. Nếu thấy không hợp lý so với trạm khí tượng,
  cân nhắc dùng gió mặc định 2 m/s theo FAO-56.
- Nhu cầu đạm theo tuần, `yield_max`, NDVI bãi chăn là giả định, cần chuyên gia nông học rà lại.
