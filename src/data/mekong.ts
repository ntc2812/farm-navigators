import type { ScenarioPack, WeekData } from './types';

/**
 * Gói kịch bản ĐBSCL · Lúa Đông Xuân 2019–2020.
 *
 * LƯU Ý: đây là SỐ LIỆU MINH HOẠ có độ lớn hợp lý để chơi thử.
 * Khi pipeline Python chạy xong (earthaccess / AppEEARS / POWER API),
 * file này sẽ được thay bằng JSON thật cùng định dạng `ScenarioPack`.
 */
const STAGES: [string, number][] = [
  ['Gieo sạ', 2],
  ['Đẻ nhánh', 4],
  ['Làm đòng', 3],
  ['Trổ bông', 3],
  ['Chín', 4],
];
const stageOf = (w: number) => {
  let acc = 0;
  for (const [name, n] of STAGES) {
    acc += n;
    if (w <= acc) return name;
  }
  return 'Chín';
};

// FAO-56 lúa: Kc ini 1.05, mid 1.20, end 0.90
const KC = [1.05, 1.05, 1.1, 1.1, 1.1, 1.1, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.0, 1.0, 0.9, 0.9];
const ET0 = [3.6, 3.7, 3.8, 3.9, 4.0, 4.1, 4.3, 4.4, 4.6, 4.7, 4.8, 4.9, 4.9, 5.0, 5.0, 4.9];
const RAIN = [18, 12, 6, 3, 2, 0, 3.2, 0, 0, 0, 1, 0, 0, 4, 0, 0];
const T2M = [26.8, 27, 27.2, 27.5, 27.8, 28.2, 31, 29, 29.5, 30, 30.4, 30.8, 31, 31.2, 31.5, 31.6];
const RH = [80, 79, 78, 77, 76, 76, 75, 73, 72, 71, 70, 70, 69, 69, 68, 68];
const LST = [30.5, 30.8, 31.2, 31.8, 32.3, 33, 34.6, 35, 35.4, 35.8, 36.2, 36.4, 36.8, 37, 37.2, 37.4];
const NDVI_POT = [0.22, 0.3, 0.41, 0.52, 0.6, 0.66, 0.7, 0.73, 0.76, 0.77, 0.76, 0.73, 0.66, 0.56, 0.46, 0.36];
const NDVI_OBS = [0.21, 0.29, 0.4, 0.5, 0.58, 0.63, 0.62, 0.63, 0.66, 0.69, 0.7, 0.67, 0.6, 0.5, 0.41, 0.33];
const N_DEMAND = [2, 3, 6, 7, 8, 8, 9, 9, 8, 6, 4, 3, 2, 1, 0, 0];

const weeks: WeekData[] = KC.map((kc, i) => ({
  week: i + 1,
  stage: stageOf(i + 1),
  kc,
  et0: ET0[i],
  rain: RAIN[i],
  t2m: T2M[i],
  rh: RH[i],
  lst: LST[i],
  salinity: i + 1 >= 9 && i + 1 <= 11,
  ndviPotential: NDVI_POT[i],
  ndviObserved: NDVI_OBS[i],
  nDemand: N_DEMAND[i],
}));

const COLS = 6;
const ROWS = 4;
// Thửa ở cột 5–6 (sát kênh) yếu hơn do nhiễm mặn từ vụ trước.
const VIGOR = [
  0.95, 0.93, 0.9, 0.87, 0.66, 0.57,
  0.97, 0.96, 0.92, 0.85, 0.69, 0.61,
  0.98, 0.97, 0.94, 0.89, 0.78, 0.71,
  1.0, 0.99, 0.96, 0.92, 0.86, 0.8,
];

export const MEKONG_2020: ScenarioPack = {
  id: 'mekong',
  sample: true,
  cols: COLS,
  rows: ROWS,
  canalCols: [4, 5],
  soil: VIGOR.map((_, i) => ({ fc: i % COLS >= 4 ? 0.36 : 0.38, wp: 0.2, zr: 0.4 })),
  plotVigor: VIGOR,
  smapInitial: 0.31,
  yieldMax: 7.0,
  ky: 1.05,
  pastureNdvi: { A: 0.58, B: 0.41 },
  weeks,
};
