# Farm Navigators

Game giáo dục cho thử thách NASA Space Apps 2025 "NASA Farm Navigators". Người chơi điều hành một nông trại qua từng tuần của một mùa vụ có thật, ra quyết định tưới, bón đạm và chăn thả dựa trên dữ liệu SMAP, MODIS/HLS, GPM IMERG và NASA POWER.

## Chạy thử

```bash
npm install
npm run dev        # http://localhost:3000
```

Build bản tĩnh: `npm run build` (kết quả ở `dist/`, deploy được lên Vercel/Netlify, không cần backend).

## Công nghệ

- React 19 + TypeScript + Vite, Tailwind CSS v4 (token màu ở `src/index.css`)
- three.js qua `@react-three/fiber` và `@react-three/drei` (địa cầu ở màn mở đầu, nông trại 3D)
- `@animate-ui/react` (primitive cho Radix): Tabs, ToggleGroup, RadioGroup, Slider, Dialog, Progress, Button, SlidingNumber, CountingNumber, Fades
- Design system chọn theo skill ui-ux-pro-max (Agriculture/Farm Tech + Educational App), font Baloo 2 + Nunito (có tiếng Việt)

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `src/data/` | Định dạng gói kịch bản (`types.ts`) và gói ĐBSCL 2019–2020 (`mekong.ts`) |
| `src/engine/simulate.ts` | Engine mô phỏng thuần, tất định: cân bằng nước FAO-56, năng suất FAO-33, bể đạm, chỉ số THI |
| `src/game/store.tsx` | Trạng thái game (useReducer) và điều hướng theo hash (`#/home`, `#/scenario`, `#/play`, `#/result`) |
| `src/three/` | Cảnh 3D: `Globe.tsx`, `Farm.tsx` |
| `src/screens/` | 4 màn hình: mở đầu, chọn kịch bản, màn chơi, báo cáo cuối mùa |
| `src/components/ui/` | Nút, nhóm lựa chọn, slider bọc animate-ui |

## Việc còn lại

- `src/data/mekong.ts` đang là **số liệu minh hoạ**. Cần pipeline Python (earthaccess, AppEEARS, POWER API) xuất JSON thật cùng định dạng `ScenarioPack`.
- 3 kịch bản còn lại (Tây Nguyên, Iowa, Kenya) mới có mô tả, chưa có gói dữ liệu nên đang khoá.
- Chưa có bản tiếng Anh. Chưa cân bằng kỹ chi phí và điểm số.
