import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 0.5 → "0,50" (dấu phẩy thập phân kiểu Việt Nam). */
export function fmt(v: number, digits = 2) {
  return v.toFixed(digits).replace('.', ',');
}

/** 1640 → "1.640" */
export function fmtInt(v: number) {
  return Math.round(v).toLocaleString('vi-VN');
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
