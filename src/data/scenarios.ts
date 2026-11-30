import type { ScenarioPack } from './types';
import { MEKONG_2020 } from './mekong';

/**
 * Gói kịch bản thật do pipeline Python xuất ra (pipeline/ → src/data/packs/<id>.json).
 * Chưa có file nào thì dùng số liệu minh hoạ trong mekong.ts.
 */
const PACKS = import.meta.glob<ScenarioPack>('./packs/*.json', { eager: true, import: 'default' });
function packFor(id: string, fallback: ScenarioPack | null): ScenarioPack | null {
  return PACKS[`./packs/${id}.json`] ?? fallback;
}

export type RoleId = 'small' | 'big';

export interface Role {
  id: RoleId;
  name: string;
  size: string;
  desc: string;
  areaHa: number;
  startMoney: number;
  /** Quỹ nước cả vụ = tỉ lệ này × tổng nhu cầu tưới của kịch bản (xem waterQuota()). */
  waterShare: number;
  /** Số lượt được xem HLS 30 m; null = không giới hạn. */
  dataPoints: number | null;
  access: { title: string; note: string; swatch: string }[];
}

export const ROLES: Role[] = [
  {
    id: 'small',
    name: 'Nông hộ nhỏ',
    size: '2 ha · vốn ít, làm thủ công',
    desc: 'Ruộng nhỏ hơn một pixel MODIS. Muốn nhìn rõ từng thửa thì phải dùng điểm dữ liệu.',
    areaHa: 2,
    startMoney: 20_000_000,
    waterShare: 0.8, // thiếu 20%: phải chọn tuần nào tưới đủ
    dataPoints: 6,
    access: [
      { title: 'MODIS 250 m', note: 'miễn phí, 16 ngày/lần', swatch: '#86EFAC' },
      { title: 'HLS 30 m', note: 'tốn 1 điểm dữ liệu mỗi tuần xem', swatch: '#15803D' },
      { title: 'SMAP, IMERG, POWER', note: 'luôn có, nhưng thô (9–50 km)', swatch: '#0369A1' },
    ],
  },
  {
    id: 'big',
    name: 'Trang trại lớn',
    size: '200 ha · cơ giới hoá',
    desc: 'Có sẵn ảnh 30 m và máy móc, nhưng chi phí nước, phân và rủi ro môi trường cũng lớn hơn.',
    areaHa: 200,
    startMoney: 2_000_000_000,
    waterShare: 0.9,
    dataPoints: null,
    access: [
      { title: 'HLS 30 m', note: 'có sẵn mỗi tuần', swatch: '#15803D' },
      { title: 'MODIS 250 m', note: 'xem xu hướng cả vùng', swatch: '#86EFAC' },
      { title: 'SMAP, IMERG, POWER', note: 'luôn có, nhưng thô (9–50 km)', swatch: '#0369A1' },
    ],
  },
];

/** Tổng nhu cầu tưới cả vụ (mm) = Σ max(0, K_c·ET₀·7 − mưa) theo dữ liệu kịch bản. */
export function seasonNeedMm(pack: ScenarioPack) {
  return pack.weeks.reduce((a, w) => a + Math.max(0, w.kc * w.et0 * 7 - w.rain), 0);
}

/** Quỹ nước cả vụ (m³), làm tròn tới 100 m³. 1 mm trên 1 ha = 10 m³. */
export function waterQuota(role: Role, pack: ScenarioPack) {
  return Math.round((seasonNeedMm(pack) * 10 * role.areaHa * role.waterShare) / 100) * 100;
}

export interface ScenarioMeta {
  id: string;
  name: string;
  season: string;
  level: 'Dễ' | 'Vừa' | 'Khó';
  challenge: string;
  data: string[];
  tip: string;
  art: { sky: string; hill: string; field: string; row: string };
  /** null = chưa có gói dữ liệu, chưa chơi được. */
  pack: ScenarioPack | null;
}

export const SCENARIOS: ScenarioMeta[] = [
  {
    id: 'mekong',
    name: 'ĐBSCL · Lúa Đông Xuân',
    season: 'Mùa khô 2019–2020',
    level: 'Vừa',
    challenge: 'Hạn kéo dài và nước mặn lấn sâu vào kênh tưới.',
    data: ['SMAP', 'HLS', 'IMERG', 'POWER'],
    tip: 'Vệ tinh không đo được độ mặn. Bạn phải kết hợp số liệu trạm đo mặn với dữ liệu độ ẩm đất.',
    art: { sky: '#E0F2FE', hill: '#86EFAC', field: '#22C55E', row: '#15803D' },
    pack: packFor('mekong', MEKONG_2020),
  },
  {
    id: 'highland',
    name: 'Tây Nguyên · Cà phê',
    season: 'Mùa khô 2015–2016 (El Niño)',
    level: 'Vừa',
    challenge: 'Thiếu nước tưới đúng lúc cây ra hoa.',
    data: ['SMAP', 'MODIS', 'POWER'],
    tip: 'SMAP bắt đầu có dữ liệu từ 4/2015. Đầu mùa này bạn chỉ có nhiệt độ và lượng mưa.',
    art: { sky: '#FEF3C7', hill: '#A3A3A3', field: '#65A30D', row: '#3F6212' },
    pack: packFor('highland', null),
  },
  {
    id: 'iowa',
    name: 'Iowa, Mỹ · Ngô',
    season: 'Hè 2012',
    level: 'Khó',
    challenge: 'Hạn và nắng nóng đúng giai đoạn trổ cờ.',
    data: ['MODIS', 'IMERG', 'POWER'],
    tip: 'Năm 2012 chưa có SMAP (phóng năm 2015). Bạn phải ước độ ẩm đất từ mưa và bốc thoát hơi.',
    art: { sky: '#FFEDD5', hill: '#FCD34D', field: '#CA8A04', row: '#854D0E' },
    pack: packFor('iowa', null),
  },
  {
    id: 'kenya',
    name: 'Kenya · Ngô nông hộ',
    season: 'Mùa mưa dài 2022',
    level: 'Dễ',
    challenge: 'Mưa thất thường, ruộng nhỏ hơn 1 pixel MODIS.',
    data: ['HLS', 'SMAP', 'IMERG'],
    tip: 'Ruộng 0,5 ha chỉ bằng chưa tới 1/10 pixel MODIS 250 m. Hãy so với HLS trước khi kết luận.',
    art: { sky: '#E0F2FE', hill: '#BEF264', field: '#84CC16', row: '#3F6212' },
    pack: packFor('kenya', null),
  },
];
