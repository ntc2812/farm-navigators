import { clamp } from './utils';

export type LayerId = 'ndvi' | 'sm' | 'rain' | 'lst';

export interface Ramp {
  lo: number;
  hi: number;
  stops: string[];
}

/** Dải màu dữ liệu: đổi cả sắc độ lẫn độ sáng để người mù màu vẫn phân biệt được. */
export const RAMPS: Record<LayerId, Ramp> = {
  ndvi: { lo: 0.2, hi: 0.8, stops: ['#A16207', '#EAB308', '#84CC16', '#15803D'] },
  sm: { lo: 0.1, hi: 0.4, stops: ['#D6B98C', '#93C5FD', '#0369A1'] },
  rain: { lo: 0, hi: 50, stops: ['#E0F2FE', '#38BDF8', '#0369A1'] },
  lst: { lo: 28, hi: 38, stops: ['#FDE68A', '#F97316', '#B91C1C'] },
};

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rampColor(layer: LayerId, v: number): string {
  const r = RAMPS[layer];
  const t = clamp((v - r.lo) / (r.hi - r.lo), 0, 1);
  const seg = t * (r.stops.length - 1);
  const i = Math.min(Math.floor(seg), r.stops.length - 2);
  const f = seg - i;
  const a = hexToRgb(r.stops[i]);
  const b = hexToRgb(r.stops[i + 1]);
  return (
    '#' +
    [0, 1, 2]
      .map((k) => Math.round(a[k] + (b[k] - a[k]) * f).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function rampCss(layer: LayerId) {
  return `linear-gradient(90deg, ${RAMPS[layer].stops.join(', ')})`;
}
