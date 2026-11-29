/**
 * Engine mô phỏng — hàm thuần, tất định: cùng đầu vào luôn ra cùng kết quả.
 * Có thể chạy y nguyên trên server để kiểm tra điểm.
 *
 * Mô hình:
 *  - Nước: "xô nước" vùng rễ theo FAO-56 (TAW, RAW, K_s, ETc = K_s·K_c·ET₀).
 *  - Năng suất: FAO-33, 1 − Ya/Ym = K_y·(1 − ΣETa/ΣETc), nhân thêm hệ số đạm và mặn.
 *  - Đạm: một bể N; thấm sâu cuốn đạm đi (rửa trôi).
 *  - Gia súc: chỉ số nhiệt ẩm THI từ T2M và RH (NASA POWER).
 */
import type { ScenarioPack, WeekData } from '@/data/types';
import { clamp } from '@/lib/utils';

export type HerdSpot = 'A' | 'B' | 'barn';

export interface Decisions {
  /** Lượng tưới tuần này (mm). */
  irrigation: number;
  /** Lượng đạm bón (kg N/ha). */
  nitrogen: 0 | 30 | 60;
  herd: HerdSpot;
}

export interface PlotState {
  /** Lượng nước thiếu ở vùng rễ D_r (mm). */
  depletion: number;
  /** K_s trung bình trượt (trí nhớ stress) để tính NDVI. */
  ksMemory: number;
  /** Hệ số sức khoẻ của thửa, giảm khi bị mặn. */
  vigor: number;
  ndvi: number;
  etaSum: number;
  etcSum: number;
}

export interface FarmState {
  week: number; // tuần sắp diễn ra (1-based)
  plots: PlotState[];
  nPool: number; // kg N/ha còn trong đất
  nFactorSum: number;
  nFactorWeeks: number;
  waterUsed: number; // m³ cả trang trại
  leachedTotal: number; // kg N/ha
  deepPercTotal: number; // mm trung bình
  herdStressWeeks: number;
  money: number;
  score: number; // điểm bền vững 0–100
}

export type Tone = 1 | 0 | -1;

export interface WeekOutcome {
  week: number;
  items: { key: string; title: string; detail: string; tone: Tone }[];
  scoreDelta: number;
  ndviAvg: number;
  waterM3: number;
  leached: number;
  thi: number;
}

export const PRICES = {
  waterPerM3: 1_200, // đ/m³ bơm tưới
  nitrogenPerKg: 28_000, // đ/kg N
  strawPerCowWeek: 25_000, // đ/con/tuần khi nuôi trong chuồng
  ricePerTon: 6_000_000, // đ/tấn lúa
};
export const COWS = 6;
const RAW_FRACTION = 0.2; // p của lúa (FAO-56)

export function taw(soil: { fc: number; wp: number; zr: number }) {
  return 1000 * (soil.fc - soil.wp) * soil.zr;
}

/** Độ ẩm thể tích vùng rễ (m³/m³) từ D_r. */
export function rootZoneMoisture(pack: ScenarioPack, i: number, depletion: number) {
  const s = pack.soil[i];
  return s.fc - depletion / (1000 * s.zr);
}

export function thi(t2m: number, rh: number) {
  return 1.8 * t2m + 32 - (0.55 - 0.0055 * rh) * (1.8 * t2m - 26);
}

/** Nhu cầu nước tuần (mm) = ETc − mưa, cho thửa không stress. */
export function weeklyNeed(w: WeekData) {
  return Math.max(0, Math.round(w.kc * w.et0 * 7 - w.rain));
}

export function initFarm(pack: ScenarioPack, startMoney: number): FarmState {
  return {
    week: 1,
    plots: pack.soil.map((soil, i) => {
      const dep = clamp((soil.fc - pack.smapInitial) * 1000 * soil.zr, 0, taw(soil));
      return { depletion: dep, ksMemory: 1, vigor: pack.plotVigor[i], ndvi: pack.weeks[0].ndviPotential * pack.plotVigor[i], etaSum: 0, etcSum: 0 };
    }),
    nPool: 20,
    nFactorSum: 0,
    nFactorWeeks: 0,
    waterUsed: 0,
    leachedTotal: 0,
    deepPercTotal: 0,
    herdStressWeeks: 0,
    money: startMoney,
    score: 60,
  };
}

export function stepWeek(
  pack: ScenarioPack,
  farm: FarmState,
  d: Decisions,
  areaHa: number,
): { farm: FarmState; outcome: WeekOutcome } {
  const w = pack.weeks[farm.week - 1];
  const etcWeek = w.kc * w.et0 * 7;
  let ksSum = 0;
  let dpSum = 0;
  let saltHit = 0;

  const plots = farm.plots.map((p, i) => {
    const soil = pack.soil[i];
    const T = taw(soil);
    const RAW = RAW_FRACTION * T;
    // Mưa và nước tưới vào trước, phần vượt sức chứa vùng rễ thấm sâu.
    let dep = p.depletion - w.rain - d.irrigation;
    let dp = 0;
    if (dep < 0) {
      dp = -dep;
      dep = 0;
    }
    // K_s tính ở giữa tuần: trung bình giữa đầu tuần (sau khi tưới) và cuối tuần nếu cây hút đủ.
    const depMid = Math.min(T, dep + etcWeek / 2);
    let ks = depMid <= RAW ? 1 : clamp((T - depMid) / ((1 - RAW_FRACTION) * T), 0, 1);
    let vigor = p.vigor;
    const nearCanal = pack.canalCols.includes(i % pack.cols);
    if (w.salinity && nearCanal && d.irrigation > 0) {
      ks *= 0.7;
      vigor *= 0.93;
      saltHit++;
    }
    const eta = ks * etcWeek;
    dep = Math.min(dep + eta, T);
    ksSum += ks;
    dpSum += dp;
    const ksMemory = p.ksMemory * 0.6 + ks * 0.4;
    return {
      depletion: dep,
      ksMemory,
      vigor,
      ndvi: 0, // tính sau khi có hệ số đạm
      etaSum: p.etaSum + eta,
      etcSum: p.etcSum + etcWeek,
    };
  });

  const n = plots.length;
  const ksAvg = ksSum / n;
  const dpAvg = dpSum / n;

  // Đạm
  let pool = farm.nPool + d.nitrogen;
  const leached = pool * Math.min(0.5, dpAvg / 60);
  pool -= leached;
  const uptake = Math.min(pool, w.nDemand);
  pool -= uptake;
  const nFactor = w.nDemand > 0 ? uptake / w.nDemand : 1;

  const nFactorSum = farm.nFactorSum + nFactor;
  const nFactorWeeks = farm.nFactorWeeks + 1;
  const nAvg = nFactorSum / nFactorWeeks;
  for (const p of plots) {
    p.ndvi = clamp(w.ndviPotential * p.vigor * (0.55 + 0.45 * p.ksMemory) * (0.8 + 0.2 * nAvg), 0.05, 0.9);
  }
  const ndviAvg = plots.reduce((a, p) => a + p.ndvi, 0) / n;

  // Gia súc
  const index = thi(w.t2m, w.rh);
  const outside = d.herd !== 'barn';
  const herdStressed = outside && index >= 79;
  const forage = d.herd === 'A' ? pack.pastureNdvi.A : d.herd === 'B' ? pack.pastureNdvi.B : 1;

  // Tiền & nước
  const waterM3 = d.irrigation * 10 * areaHa;
  const cost =
    waterM3 * PRICES.waterPerM3 +
    d.nitrogen * areaHa * PRICES.nitrogenPerKg +
    (d.herd === 'barn' ? COWS * PRICES.strawPerCowWeek : 0);

  // Đánh giá tuần
  const need = weeklyNeed(w);
  const items: WeekOutcome['items'] = [];
  if (saltHit > 0) {
    items.push({ key: 'Nước', title: 'Tưới bằng nước mặn', detail: `${saltHit} thửa sát kênh bị mặn khi đang tưới. Nên ngừng lấy nước kênh trong đợt mặn.`, tone: -1 });
  } else if (ksAvg < 0.85) {
    items.push({ key: 'Nước', title: 'Thiếu nước', detail: 'Vùng rễ đã xuống dưới mức dễ hút. Cây bắt đầu đóng khí khổng, NDVI sẽ giảm.', tone: 0 });
  } else if (dpAvg > 8) {
    items.push({ key: 'Nước', title: 'Tưới dư', detail: `Khoảng ${Math.round(dpAvg)} mm thấm xuống dưới vùng rễ (nhu cầu tuần này ≈ ${need} mm).`, tone: -1 });
  } else {
    items.push({ key: 'Nước', title: 'Tưới vừa đủ', detail: `Vùng rễ đủ ẩm, gần như không thấm sâu (nhu cầu ≈ ${need} mm).`, tone: 1 });
  }
  if (leached > 3) items.push({ key: 'Đạm', title: 'Đạm bị rửa trôi', detail: `${Math.round(leached)} kg N/ha theo nước thấm xuống và ra kênh.`, tone: -1 });
  else if (nFactor < 0.7) items.push({ key: 'Đạm', title: 'Thiếu đạm', detail: `Cây cần ${w.nDemand} kg N/ha tuần này nhưng chỉ lấy được ${Math.round(uptake)}.`, tone: 0 });
  else items.push({ key: 'Đạm', title: 'Đủ đạm', detail: 'Cây hấp thụ tốt, gần như không thất thoát.', tone: 1 });
  if (d.herd === 'barn') items.push({ key: 'Đàn bò', title: 'Đàn bò được mát', detail: `THI ${Math.round(index)}: ở trong chuồng có bóng mát, tốn thêm rơm dự trữ.`, tone: 1 });
  else if (herdStressed) items.push({ key: 'Đàn bò', title: 'Bò bị stress nhiệt', detail: `THI ${Math.round(index)} (≥ 79 là nặng). Bò ăn ít, sụt sữa.`, tone: forage < 0.5 ? -1 : 0 });
  else if (forage < 0.5) items.push({ key: 'Đàn bò', title: 'Bãi thiếu cỏ', detail: `NDVI bãi chỉ ${forage.toFixed(2).replace('.', ',')}, bò không đủ ăn.`, tone: 0 });
  else items.push({ key: 'Đàn bò', title: 'Đàn bò khoẻ', detail: `THI ${Math.round(index)}, cỏ đủ ăn.`, tone: 1 });

  // Tốt +1, tạm được −1, xấu −3: lãng phí và ô nhiễm bị phạt nặng hơn thưởng.
  const scoreDelta = items.reduce((a, it) => a + (it.tone === 1 ? 1 : it.tone === 0 ? -1 : -3), 0);

  return {
    farm: {
      week: farm.week + 1,
      plots,
      nPool: pool,
      nFactorSum,
      nFactorWeeks,
      waterUsed: farm.waterUsed + waterM3,
      leachedTotal: farm.leachedTotal + leached,
      deepPercTotal: farm.deepPercTotal + dpAvg,
      herdStressWeeks: farm.herdStressWeeks + (herdStressed ? 1 : 0),
      money: farm.money - cost,
      score: clamp(farm.score + scoreDelta, 0, 100),
    },
    outcome: { week: farm.week, items, scoreDelta, ndviAvg, waterM3, leached, thi: index },
  };
}

export interface SeasonSummary {
  yieldTPerHa: number;
  revenue: number;
  profit: number;
  subScores: { yield: number; water: number; environment: number };
}

export function summarize(pack: ScenarioPack, farm: FarmState, startMoney: number, areaHa: number): SeasonSummary {
  const ratio =
    farm.plots.reduce((a, p) => a + (p.etcSum > 0 ? p.etaSum / p.etcSum : 1), 0) / farm.plots.length;
  const vigorAvg = farm.plots.reduce((a, p, i) => a + p.vigor / pack.plotVigor[i], 0) / farm.plots.length;
  const nAvg = farm.nFactorWeeks ? farm.nFactorSum / farm.nFactorWeeks : 1;
  const y = Math.max(0, pack.yieldMax * (1 - pack.ky * (1 - ratio)) * (0.7 + 0.3 * nAvg) * vigorAvg);
  const revenue = y * areaHa * PRICES.ricePerTon;
  return {
    yieldTPerHa: y,
    revenue,
    profit: farm.money + revenue - startMoney,
    subScores: {
      yield: Math.round(clamp((y / pack.yieldMax) * 100, 0, 100)),
      water: Math.round(clamp(100 - farm.deepPercTotal * 0.8, 0, 100)),
      environment: Math.round(clamp(100 - farm.leachedTotal * 2.5, 0, 100)),
    },
  };
}
