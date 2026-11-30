/**
 * Định dạng "gói kịch bản" — đầu ra của pipeline dữ liệu Python.
 * Mỗi bước thời gian là 1 tuần (7 ngày).
 */
export interface WeekData {
  week: number;
  stage: string;
  /** Hệ số cây trồng K_c (FAO-56). */
  kc: number;
  /** ET₀ trung bình ngày (mm/ngày), tính FAO-56 Penman–Monteith từ NASA POWER. */
  et0: number;
  /** Tổng mưa 7 ngày (mm), GPM IMERG. */
  rain: number;
  /** Nhiệt độ không khí 2 m (°C), NASA POWER T2M. */
  t2m: number;
  /** Độ ẩm tương đối 2 m (%), NASA POWER RH2M. */
  rh: number;
  /** Nhiệt độ bề mặt đất (°C), MODIS MOD11A2. */
  lst: number;
  /** Nước kênh bị mặn (lấy từ trạm đo mặn, không phải vệ tinh). */
  salinity: boolean;
  /** NDVI "tiềm năng" của ruộng khoẻ ở tuần này. */
  ndviPotential: number;
  /** NDVI trung bình trang trại quan sát thật từ HLS 30 m. */
  ndviObserved: number;
  /** Nhu cầu đạm của cây trong tuần (kg N/ha). */
  nDemand: number;
  /** NDVI MODIS 250 m của pixel chứa trang trại (chỉ có trong gói từ pipeline). */
  ndviModis?: number | null;
  /** SMAP L4 độ ẩm vùng rễ / lớp mặt ở ô 9 km (m³/m³). */
  smapRootZone?: number | null;
  smapSurface?: number | null;
  /** Cờ chất lượng của pipeline: nguồn mưa, tuần nào bị nội suy… */
  flags?: Record<string, unknown>;
}

export interface PackMeta {
  scenario: string;
  location: { lat: number; lon: number };
  season: { start: string; end: string };
  generatedAt: string;
  sources: { source: string; granules: number; first: string | null; last: string | null }[];
  observations: number;
  missing: Record<string, number[]>;
  notes: string[];
}

export interface PlotSoil {
  /** Độ ẩm đồng ruộng θ_FC (m³/m³). */
  fc: number;
  /** Điểm héo θ_WP (m³/m³). */
  wp: number;
  /** Độ sâu rễ (m). */
  zr: number;
}

export interface ScenarioPack {
  id: string;
  /** true = số liệu minh hoạ, chưa phải đầu ra thật của pipeline. */
  sample: boolean;
  cols: number;
  rows: number;
  /** Cột (0-based) nằm sát kênh, chịu ảnh hưởng nước mặn. */
  canalCols: number[];
  soil: PlotSoil[];
  /** Hệ số sức khoẻ ban đầu của từng thửa (0–1), từ HLS đầu vụ. */
  plotVigor: number[];
  /** Độ ẩm vùng rễ ban đầu (m³/m³), SMAP L4 lúc gieo. */
  smapInitial: number;
  /** Cây đạt năng suất tối đa (t/ha) khi không bị stress. */
  yieldMax: number;
  /** Hệ số phản ứng năng suất K_y (FAO-33). */
  ky: number;
  /** NDVI của hai bãi chăn đầu vụ. */
  pastureNdvi: { A: number; B: number };
  weeks: WeekData[];
  /** Nguồn gốc dữ liệu (chỉ có trong gói từ pipeline). */
  meta?: PackMeta;
}
