import * as React from 'react';
import { Lightbulb } from 'lucide-react';
import type { Tone } from '@/engine/simulate';
import { cn } from '@/lib/utils';

export const TONE_CLASS: Record<string, string> = {
  '1': 'bg-good-bg text-good-fg',
  '0': 'bg-warn-bg text-warn-fg',
  '-1': 'bg-bad-bg text-bad-fg',
};
export const toneClass = (t: Tone) => TONE_CLASS[String(t)];

export function Panel({ className, ...props }: React.ComponentProps<'section'>) {
  return (
    <section
      className={cn('rounded-panel border-2 border-line-soft bg-white shadow-panel', className)}
      {...props}
    />
  );
}

export function HintCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex gap-2.5 rounded-2xl bg-warn-bg px-3.5 py-3 text-[14px] leading-normal text-warn-fg', className)}>
      <Lightbulb aria-hidden className="mt-px size-5 flex-none" />
      <span>{children}</span>
    </div>
  );
}

export function Pill({ className, ...props }: React.ComponentProps<'span'>) {
  return <span className={cn('rounded-full px-2.5 py-0.5 text-[13px] font-extrabold', className)} {...props} />;
}

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="18" fill="#15803D" />
      <path d="M13 25c0-7 5-11 13-11 0 8-4 13-11 13" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 27l7-7" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="20" cy="20" rx="19" ry="7" fill="none" stroke="#A16207" strokeWidth="1.6" transform="rotate(-20 20 20)" />
    </svg>
  );
}

export function useReducedMotion() {
  const [reduced, setReduced] = React.useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}
