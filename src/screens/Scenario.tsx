import { ArrowRight, Check, ChevronLeft, Sprout, Tractor } from 'lucide-react';
import { Root as RadioGroup, Indicator as RadioGroupIndicator, Item as RadioGroupItem } from '@animate-ui/react/primitives/radix-ui/radio-group';
import { ROLES, SCENARIOS, type RoleId } from '@/data/scenarios';
import { useGame, roleOf } from '@/game/store';
import { Button, ButtonLink } from '@/components/ui/button';
import { HintCard, Pill } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

const LEVEL: Record<string, string> = { 'Dễ': 'bg-good-bg text-good-fg', 'Vừa': 'bg-warn-bg text-warn-fg', 'Khó': 'bg-bad-bg text-bad-fg' };
const SPRING = { type: 'spring', stiffness: 500, damping: 28 } as const;

const card =
  'relative flex w-full cursor-pointer gap-4 rounded-[24px] border-[3px] border-line-soft bg-white p-4.5 text-left shadow-[0_6px_0_var(--color-line-soft)] transition-[border-color,box-shadow,transform] duration-200 ease-[var(--ease-spring)] hover:-translate-y-0.5 data-[state=checked]:border-primary data-[state=checked]:shadow-[0_6px_0_var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0';

function CheckBadge() {
  return (
    <RadioGroupIndicator transition={SPRING} className="absolute top-3.5 right-3.5 flex size-7 items-center justify-center rounded-full bg-primary text-white">
      <Check aria-hidden className="size-4" strokeWidth={3} />
    </RadioGroupIndicator>
  );
}

function Steps() {
  const steps = [
    { n: 1, label: 'Vai trò', done: true },
    { n: 2, label: 'Kịch bản', current: true },
    { n: 3, label: 'Vào nông trại' },
  ];
  return (
    <ol aria-label="Các bước" className="ml-auto hidden list-none items-center gap-3 p-0 text-[15px] font-bold lg:flex">
      {steps.map((s, i) => (
        <li key={s.n} aria-current={s.current ? 'step' : undefined} className="flex items-center gap-3">
          {i > 0 && <span aria-hidden className={cn('h-0.5 w-10', s.done || s.current ? 'bg-[#22C55E]' : 'bg-line')} />}
          <span className={cn('flex items-center gap-2', s.done || s.current ? 'text-primary' : 'text-ink-muted')}>
            <span className={cn('flex size-7 items-center justify-center rounded-full', s.done || s.current ? 'bg-primary text-white' : 'border-2 border-line')}>
              {s.n}
            </span>
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function Scenario({ onStart }: { onStart: () => void }) {
  const { state, dispatch } = useGame();
  const role = roleOf(state);
  const sel = SCENARIOS.find((s) => s.id === state.scenarioId)!;

  return (
    <div className="flex min-h-full flex-col bg-ground">
      <header className="flex h-22 items-center gap-6 border-b-2 border-line-soft bg-white px-6 md:px-12">
        <ButtonLink href="#/home" variant="icon" size="icon" aria-label="Quay lại màn hình mở đầu">
          <ChevronLeft aria-hidden className="size-5.5" strokeWidth={2.2} />
        </ButtonLink>
        <h1 className="m-0 text-3xl font-extrabold">Chuẩn bị mùa vụ</h1>
        <Steps />
      </header>

      <div className="flex flex-1 flex-col gap-8 px-6 py-8 md:px-12 lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <section aria-labelledby="role-h" className="flex flex-col gap-3">
            <h2 id="role-h" className="m-0 text-[22px] font-bold">Bạn là ai?</h2>
            <RadioGroup
              aria-labelledby="role-h"
              value={state.roleId}
              onValueChange={(v) => dispatch({ type: 'role', id: v as RoleId })}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
            >
              {ROLES.map((r) => (
                <RadioGroupItem key={r.id} value={r.id} className={cn(card, 'items-start')}>
                  <span className={cn('flex size-14 flex-none items-center justify-center rounded-2xl', r.id === 'small' ? 'bg-primary-soft text-primary' : 'bg-warn-bg text-harvest')}>
                    {r.id === 'small' ? <Sprout aria-hidden className="size-7" /> : <Tractor aria-hidden className="size-7" />}
                  </span>
                  <span className="flex min-w-0 flex-col gap-1 pr-8">
                    <span className="font-display text-[21px] font-bold">{r.name}</span>
                    <span className="text-[15px] font-bold text-primary">{r.size}</span>
                    <span className="text-[15px] leading-normal text-ink-muted">{r.desc}</span>
                  </span>
                  <CheckBadge />
                </RadioGroupItem>
              ))}
            </RadioGroup>
          </section>

          <section aria-labelledby="sc-h" className="flex flex-col gap-3">
            <h2 id="sc-h" className="m-0 text-[22px] font-bold">Chọn một mùa vụ có thật</h2>
            <RadioGroup
              aria-labelledby="sc-h"
              value={state.scenarioId}
              onValueChange={(v) => dispatch({ type: 'scenario', id: v })}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
            >
              {SCENARIOS.map((s) => (
                <RadioGroupItem key={s.id} value={s.id} disabled={!s.pack} className={cn(card, 'items-center')}>
                  <svg viewBox="0 0 120 104" aria-hidden className="h-[70px] w-20 flex-none rounded-[14px] min-[400px]:h-[104px] min-[400px]:w-[120px] sm:max-md:h-[70px] sm:max-md:w-20">
                    <rect width="120" height="104" fill={s.art.sky} />
                    <circle cx="94" cy="24" r="11" fill="#FACC15" />
                    <path d="M0 60 Q30 40 60 56 T120 50 V104 H0Z" fill={s.art.hill} />
                    <path d="M0 76 Q40 64 120 72 V104 H0Z" fill={s.art.field} />
                    <path d="M10 104 L34 76 M30 104 L50 77 M50 104 L66 77 M70 104 L82 76 M90 104 L98 75" stroke={s.art.row} strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5 pr-7">
                    <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="font-display text-[19px] leading-tight font-bold">{s.name}</span>
                      <Pill className={s.pack ? LEVEL[s.level] : 'bg-slate-100 text-slate-600'}>{s.pack ? s.level : 'Sắp có'}</Pill>
                    </span>
                    <span className="text-[14px] font-bold text-ink-muted">{s.season}</span>
                    <span className="text-[14px] leading-snug">{s.challenge}</span>
                    <span className="mt-0.5 flex flex-wrap gap-1.5">
                      {s.data.map((d) => (
                        <span key={d} className="rounded-lg border border-line bg-ground px-2 py-0.5 text-[12px] font-bold text-primary">{d}</span>
                      ))}
                    </span>
                  </span>
                  <CheckBadge />
                </RadioGroupItem>
              ))}
            </RadioGroup>
          </section>
        </div>

        <aside aria-label="Tóm tắt lựa chọn" className="flex w-full flex-none flex-col gap-5 rounded-[28px] border-2 border-line-soft bg-white p-7 shadow-panel lg:w-[380px]">
          <div className="flex flex-col gap-1">
            <span className="text-[13px] font-extrabold tracking-wide text-ink-muted">BẠN SẼ CHƠI</span>
            <span className="font-display text-[26px] leading-tight font-extrabold">{sel.name}</span>
            <span className="text-[15px] text-ink-muted">{sel.season} · {role.name}</span>
          </div>
          <div className="flex flex-col gap-2.5">
            <span className="text-[13px] font-extrabold tracking-wide text-ink-muted">DỮ LIỆU TRONG TAY</span>
            {role.access.map((a) => (
              <div key={a.title} className="flex items-start gap-2.5 text-[15px] leading-snug">
                <span aria-hidden className="mt-0.5 size-4.5 flex-none rounded-md" style={{ background: a.swatch }} />
                <span><strong>{a.title}</strong> — {a.note}</span>
              </div>
            ))}
          </div>
          <HintCard>{sel.tip}</HintCard>
          <Button size="lg" className="mt-auto w-full" onClick={onStart}>
            Vào nông trại <ArrowRight aria-hidden className="size-5.5" strokeWidth={2.4} />
          </Button>
        </aside>
      </div>
    </div>
  );
}
