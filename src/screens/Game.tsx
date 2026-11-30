import * as React from 'react';
import { CircleHelp, Coins, Droplet, Leaf, Satellite, TriangleAlert } from 'lucide-react';
import { Root as Tabs, List as TabsList, Trigger as TabsTrigger } from '@animate-ui/react/primitives/radix-ui/tabs';
import { Root as Progress, Indicator as ProgressIndicator } from '@animate-ui/react/primitives/radix-ui/progress';
import { Root as Dialog, Close as DialogClose, Content as DialogContent, Description as DialogDescription, Overlay as DialogOverlay, Portal as DialogPortal, Title as DialogTitle } from '@animate-ui/react/primitives/radix-ui/dialog';
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number';
import { useGame, packOf, roleOf, type GameState } from '@/game/store';
import { COWS, rootZoneMoisture, thi, type HerdSpot } from '@/engine/simulate';
import type { ScenarioPack } from '@/data/types';
import { SCENARIOS, waterQuota } from '@/data/scenarios';
import { rampColor, rampCss, type LayerId } from '@/lib/ramps';
import { cn, fmt, fmtInt } from '@/lib/utils';
import { Button, ButtonLink } from '@/components/ui/button';
import { HintCard, Logo, Panel, Pill, toneClass, useReducedMotion } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { Slider } from '@/components/ui/slider';
import { useToast } from '@/components/ui/toast';
import { HowToPlayDialog } from '@/components/HowToPlay';

const FarmScene = React.lazy(() => import('@/three/Farm'));
const SPRING = { type: 'spring', stiffness: 380, damping: 30 } as const;

const LAYERS: { id: LayerId; label: string }[] = [
  { id: 'ndvi', label: 'NDVI' },
  { id: 'sm', label: 'Độ ẩm đất' },
  { id: 'rain', label: 'Mưa 7 ngày' },
  { id: 'lst', label: 'Nhiệt bề mặt' },
];

/** Tuần vừa quan sát được (dữ liệu của 7 ngày đã qua — không lộ tương lai). */
function observedWeek(pack: ScenarioPack, week: number) {
  return pack.weeks[Math.max(0, Math.min(pack.weeks.length, week - 1) - 1)];
}

function plotValues(s: GameState, pack: ScenarioPack): number[] {
  const farm = s.farm!;
  const obs = observedWeek(pack, farm.week);
  switch (s.layer) {
    case 'ndvi': {
      const v = farm.plots.map((p) => p.ndvi);
      if (s.res === '30') return v;
      const avg = v.reduce((a, b) => a + b, 0) / v.length;
      return v.map(() => avg);
    }
    case 'sm':
      return farm.plots.map((p, i) => rootZoneMoisture(pack, i, p.depletion));
    case 'rain':
      return farm.plots.map(() => (farm.week === 1 ? 0 : obs.rain));
    case 'lst':
      return farm.plots.map(() => obs.lst);
  }
}

/** So NDVI các thửa sát kênh với phần còn lại để gợi ý đúng với dữ liệu đang hiển thị. */
function canalGapHint(s: GameState, pack: ScenarioPack) {
  const plots = s.farm!.plots;
  const canal = plots.filter((_, i) => pack.canalCols.includes(i % pack.cols));
  const inner = plots.filter((_, i) => !pack.canalCols.includes(i % pack.cols));
  const avg = (xs: typeof plots) => xs.reduce((a, p) => a + p.ndvi, 0) / xs.length;
  const gap = avg(inner) - avg(canal);
  if (gap > 0.03)
    return `Các thửa cột 5–6, sát kênh, kém xanh hơn trong đồng khoảng ${fmt(gap)} NDVI. Có thể do nước mặn: xem cảnh báo của trạm đo mặn trước khi tưới.`;
  return 'Ở 30 m, các thửa đang xanh đều nhau. Theo dõi các thửa cột 5–6 (sát kênh): chúng sẽ yếu đi đầu tiên nếu bị tưới nước mặn.';
}

function layerInfo(s: GameState, pack: ScenarioPack) {
  const obs = observedWeek(pack, s.farm!.week);
  switch (s.layer) {
    case 'ndvi':
      return {
        title: 'NDVI · độ xanh tán lá', unit: 'không đơn vị', lo: '0,2 · cây yếu', hi: '0,8 · rất xanh',
        rows: s.res === '30'
          ? [['Nguồn', 'HLS (Landsat 8/9 + Sentinel-2)'], ['Độ phân giải', '30 m · thấy từng thửa'], ['Chu kỳ', '2–3 ngày, hay bị mây che'], ['Đo', 'Phản xạ đỏ và cận hồng ngoại']]
          : [['Nguồn', 'MODIS MOD13Q1 (Terra)'], ['Độ phân giải', '250 m · cả ruộng là 1 pixel'], ['Chu kỳ', 'Ảnh tổng hợp 16 ngày'], ['Đo', 'Phản xạ đỏ và cận hồng ngoại']],
        hint: s.res === '30'
          ? canalGapHint(s, pack)
          : 'Ở 250 m, cả trang trại nằm gọn trong 1 pixel. Bạn không biết thửa nào đang yếu.',
      };
    case 'sm':
      return {
        title: 'Độ ẩm vùng rễ 0–100 cm', unit: 'm³/m³', lo: '0,10 · khô', hi: '0,40 · bão hoà',
        rows: [['Nguồn', 'SMAP L4 (SPL4SMGP) + mô hình thửa'], ['Độ phân giải', '9 km, chia nhỏ theo đất từng thửa'], ['Chu kỳ', '3 giờ'], ['Độ sâu', 'Vùng rễ 0–100 cm (có lớp mặt 0–5 cm)']],
        hint: 'Lớp mặt 0–5 cm khô chưa chắc rễ đã thiếu nước. Hãy xem vùng rễ trước khi quyết định tưới.',
      };
    case 'rain':
      return {
        title: 'Tổng mưa 7 ngày qua', unit: 'mm', lo: '0 mm', hi: '50 mm',
        rows: [['Nguồn', 'GPM IMERG (Late Run)'], ['Độ phân giải', '0,1° ≈ 11 km'], ['Chu kỳ', '30 phút, trễ khoảng 14 giờ'], ['Tuần qua', `${fmt(s.farm!.week === 1 ? 0 : obs.rain, 1)} mm`]],
        hint: 'Một ô IMERG rộng khoảng 11 km, nên cả trang trại chỉ có một giá trị mưa.',
      };
    case 'lst':
      return {
        title: 'Nhiệt độ bề mặt đất (LST)', unit: '°C', lo: '28 °C', hi: '38 °C',
        rows: [['Nguồn', 'MODIS MOD11A2'], ['Độ phân giải', '1 km'], ['Chu kỳ', 'Ảnh tổng hợp 8 ngày'], ['Tuần qua', `${fmt(obs.lst, 1)} °C bề mặt`]],
        hint: 'Đây là nhiệt độ mặt đất, không phải nhiệt độ không khí. Muốn tính stress nhiệt cho đàn bò, hãy dùng T2M của NASA POWER.',
      };
  }
}

function plotName(i: number, cols: number) {
  return 'ABCD'[Math.floor(i / cols)] + ((i % cols) + 1);
}

function plotText(layer: LayerId, v: number, coarse: boolean) {
  if (layer === 'ndvi') return `NDVI ${fmt(v)}${coarse ? ' (trung bình pixel)' : ''}`;
  if (layer === 'sm') return `${fmt(v)} m³/m³ ở vùng rễ`;
  if (layer === 'rain') return `${fmt(v, 1)} mm, giống mọi thửa`;
  return `${fmt(v, 1)} °C, giống mọi thửa`;
}

function Header({ s, pack }: { s: GameState; pack: ScenarioPack }) {
  const farm = s.farm!;
  const role = roleOf(s);
  const meta = SCENARIOS.find((x) => x.id === s.scenarioId)!;
  const week = Math.min(farm.week, pack.weeks.length);
  const waterLeft = waterQuota(role, pack) - farm.waterUsed;
  const [howOpen, setHowOpen] = React.useState(false);
  // Chữ mô tả ô tài nguyên ẩn trên điện thoại và laptop nhỏ (chỉ còn biểu tượng + số), vẫn đọc được bằng trình đọc màn hình.
  const word = 'max-sm:sr-only lg:max-xl:sr-only';
  const chip = 'flex h-10 min-w-0 items-center gap-2 rounded-xl px-3 text-[14px] font-extrabold whitespace-nowrap xl:text-[15px]';
  return (
    <header className="order-1 z-10 m-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[20px] border-2 border-line-soft bg-white px-3 py-2 shadow-panel sm:m-4 lg:absolute lg:inset-x-0 lg:top-0 lg:h-16 lg:flex-nowrap lg:py-0">
      <a href="#/home" aria-label="Về màn hình mở đầu" className="flex size-11 shrink-0 items-center justify-center rounded-xl"><Logo size={36} /></a>
      <div className="flex min-w-0 flex-1 flex-col leading-tight lg:max-w-[230px] lg:flex-none xl:max-w-none">
        <span className="font-display text-lg leading-tight font-bold lg:truncate" title={`${meta.name} ${meta.season}`}>{meta.name} {meta.season.replace('Mùa khô ', '')}</span>
        <span className="text-[13px] font-bold text-ink-muted lg:truncate">{role.name} · {fmtInt(role.areaHa)} ha · 24 thửa</span>
      </div>
      <Button variant="icon" size="icon" aria-label="Cách chơi" aria-haspopup="dialog" onClick={() => setHowOpen(true)} className="shrink-0 lg:order-last">
        <CircleHelp aria-hidden className="size-5" />
      </Button>
      <div className="flex w-full shrink-0 items-center gap-2.5 lg:w-auto">
        <span className="text-[15px] font-extrabold whitespace-nowrap">Tuần {week}/{pack.weeks.length}</span>
        <Progress value={(week / pack.weeks.length) * 100} aria-label="Tiến độ mùa vụ" className="h-2.5 flex-1 overflow-hidden rounded-full bg-primary-soft lg:w-28 lg:flex-none xl:w-36">
          <ProgressIndicator transition={SPRING} className="h-full rounded-full bg-[#22C55E]" />
        </Progress>
      </div>
      <ul aria-label="Tài nguyên" className="m-0 grid w-full list-none grid-cols-2 gap-2 p-0 sm:flex sm:flex-wrap lg:ml-auto lg:w-auto lg:flex-nowrap">
        <li title="Vốn" className={cn(chip, farm.money < 0 ? 'bg-bad-bg text-bad-fg' : 'bg-warn-bg text-warn-fg')}>
          <Coins aria-hidden className="size-4.5 shrink-0" /><span className={word}>Vốn </span>{fmt(farm.money / 1e6, 1)} tr đ
        </li>
        <li title="Quỹ nước còn lại" className={cn(chip, waterLeft < 0 ? 'bg-bad-bg text-bad-fg' : 'bg-water-soft text-water-ink')}>
          <Droplet aria-hidden className="size-4.5 shrink-0" /><span className={word}>Quỹ nước </span>{fmtInt(waterLeft)} m³
        </li>
        <li title="Điểm dữ liệu (xem ảnh HLS 30 m)" className={cn(chip, 'bg-slate-100 text-slate-700')}>
          <Satellite aria-hidden className="size-4.5 shrink-0" />
          {s.dataPoints === null ? <>HLS<span className={word}> không giới hạn</span></> : <>{s.dataPoints}<span className={word}> điểm dữ liệu</span><span aria-hidden className="sm:hidden lg:max-xl:inline xl:hidden"> điểm</span></>}
        </li>
        <li title="Điểm bền vững" className={cn(chip, 'bg-good-bg text-good-fg')}>
          <Leaf aria-hidden className="size-4.5 shrink-0" /><span className={word}>Bền vững </span><SlidingNumber number={farm.score} />
        </li>
      </ul>
      <HowToPlayDialog open={howOpen} onOpenChange={setHowOpen} context="game" />
    </header>
  );
}

function DataPanel({ s, pack, values }: { s: GameState; pack: ScenarioPack; values: number[] }) {
  const { dispatch } = useGame();
  const notify = useToast();
  const info = layerInfo(s, pack);
  const v = values[s.selectedPlot];
  const paid = s.dataPoints === null || s.hlsWeek === s.farm!.week;
  const hlsLabel = paid ? 'HLS 30 m' : s.dataPoints! > 0 ? 'HLS 30 m · 1 điểm' : 'HLS · hết điểm';
  return (
    <Panel aria-labelledby="data-h" className="order-4 z-10 m-4 flex flex-col gap-3.5 p-5 lg:absolute lg:top-20 lg:bottom-34 lg:left-0 lg:w-[344px] lg:overflow-y-auto short:bottom-28">
      <div className="flex items-center gap-2.5">
        <Satellite aria-hidden className="size-5.5 text-primary" />
        <h2 id="data-h" className="m-0 text-[21px] font-bold">Dữ liệu vệ tinh</h2>
      </div>

      <Tabs value={s.layer} onValueChange={(l) => dispatch({ type: 'layer', layer: l as LayerId })}>
        <TabsList aria-label="Lớp dữ liệu" transition={SPRING} className="grid grid-cols-2 rounded-2xl bg-ground p-1">
          {LAYERS.map((l) => (
            <TabsTrigger
              key={l.id}
              value={l.id}
              className="h-11 cursor-pointer rounded-xl text-[15px] font-extrabold text-ink-muted data-[state=active]:bg-white data-[state=active]:text-ink data-[state=active]:shadow-[0_2px_0_var(--color-line)]"
            >
              {l.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[13px] font-extrabold text-ink-muted"><span>{info.title}</span><span>{info.unit}</span></div>
        <div aria-hidden className="h-3.5 rounded-full" style={{ background: rampCss(s.layer) }} />
        <div className="flex justify-between text-[13px] font-bold text-ink-muted"><span>{info.lo}</span><span>{info.hi}</span></div>
      </div>

      {s.layer === 'ndvi' && (
        <Segmented
          label="Độ phân giải ảnh"
          value={s.res}
          onChange={(r) => {
            if (r === '30' && !paid) {
              if (s.dataPoints === 0) {
                notify({ tone: 'warn', title: 'Hết điểm dữ liệu', detail: 'Tuần này bạn chỉ xem được ảnh MODIS 250 m.' });
                return;
              }
              notify({ tone: 'info', title: 'Đã dùng 1 điểm dữ liệu', detail: `Xem HLS 30 m cả tuần ${s.farm!.week}. Còn ${s.dataPoints! - 1} điểm.` });
            }
            dispatch({ type: 'res', res: r });
          }}
          options={[
            { value: '30', label: hlsLabel },
            { value: '250', label: 'MODIS 250 m' },
          ]}
        />
      )}

      <dl className="m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[14px] leading-snug">
        {info.rows.map(([k, val]) => (
          <React.Fragment key={k}>
            <dt className="font-bold text-ink-muted">{k}</dt>
            <dd className="m-0 font-bold">{val}</dd>
          </React.Fragment>
        ))}
      </dl>

      <HintCard>{info.hint}</HintCard>

      <div aria-live="polite" className="mt-auto flex items-center gap-3 rounded-2xl border-2 border-dashed border-line px-3.5 py-3">
        <span className="size-11 flex-none rounded-xl border-2 border-white shadow-[0_0_0_2px_#CA8A04]" style={{ background: rampColor(s.layer, v) }} />
        <span className="flex flex-col text-[14px] leading-snug">
          <strong className="text-[15px]">Thửa {plotName(s.selectedPlot, pack.cols)}</strong>
          <span className="font-bold text-ink-muted">{plotText(s.layer, v, s.layer === 'ndvi' && s.res === '250')}</span>
        </span>
      </div>
    </Panel>
  );
}

const HERDS: { id: HerdSpot; name: string; note: (p: ScenarioPack) => string }[] = [
  { id: 'A', name: 'Bãi A', note: (p) => `NDVI ${fmt(p.pastureNdvi.A)} · nhiều cỏ, không có bóng mát` },
  { id: 'B', name: 'Bãi B', note: (p) => `NDVI ${fmt(p.pastureNdvi.B)} · cỏ đã khô` },
  { id: 'barn', name: 'Về chuồng', note: () => 'Có bóng mát, tốn rơm dự trữ' },
];

function DecisionPanel({ s, pack, onEnd }: { s: GameState; pack: ScenarioPack; onEnd: () => void }) {
  const { dispatch } = useGame();
  const farm = s.farm!;
  const d = s.decisions;
  const week = pack.weeks[Math.min(farm.week, pack.weeks.length) - 1];
  const obs = observedWeek(pack, farm.week);
  const need = Math.round(week.kc * obs.et0 * 7);
  const index = Math.round(thi(obs.t2m, obs.rh));
  const area = roleOf(s).areaHa;
  const risk = d.nitrogen / 60 * 0.55 + Math.min(1, Math.max(0, d.irrigation - need) / 30) * 0.45;
  const riskUi = risk < 0.35 ? ['thấp', 'bg-good-bg text-good-fg'] : risk < 0.65 ? ['vừa', 'bg-warn-bg text-warn-fg'] : ['cao', 'bg-bad-bg text-bad-fg'];
  const finished = farm.week > pack.weeks.length;

  return (
    <Panel aria-labelledby="dec-h" className="order-3 z-10 m-4 flex flex-col gap-3 p-5 lg:absolute lg:top-20 lg:right-0 lg:bottom-34 lg:w-[364px] short:bottom-28">
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:-mr-2 lg:overflow-y-auto lg:pr-2 short:gap-2">
      <h2 id="dec-h" className="m-0 text-[21px] font-bold">{finished ? 'Mùa vụ đã kết thúc' : `Quyết định tuần ${farm.week}`}</h2>

      {week.salinity && !finished && (
        <div role="alert" className="flex gap-2.5 rounded-2xl bg-bad-bg px-3.5 py-3 text-[14px] leading-normal text-bad-fg">
          <TriangleAlert aria-hidden className="mt-px size-5 flex-none" />
          <span><strong>Trạm đo mặn báo:</strong> nước kênh tuần này đã mặn. Tưới vào các thửa cột 5–6 sẽ làm lúa bị hại.</span>
        </div>
      )}

      <section className="flex flex-col gap-2 border-b-2 border-ground pb-3.5 short:pb-2.5">
        <div className="flex items-baseline justify-between">
          <span id="irr-l" className="text-base font-extrabold">Tưới nước</span>
          <span className="font-display text-[22px] font-extrabold text-water">{d.irrigation} mm</span>
        </div>
        <Slider label="Lượng tưới tuần này (mm)" describedBy="irr-help" min={0} max={80} step={5} value={d.irrigation} onChange={(v) => dispatch({ type: 'decide', patch: { irrigation: v } })} />
        <span id="irr-help" className="text-[14px] leading-snug text-ink-muted">
          ≈ {fmtInt(d.irrigation * 10 * area)} m³ cho {fmtInt(area)} ha. Ước tính nhu cầu ≈ {need} mm (ET₀ tuần qua từ NASA POWER × K<sub>c</sub> {fmt(week.kc)}).
        </span>
        {d.irrigation > need + 8 && (
          <span className="rounded-[10px] bg-bad-bg px-2.5 py-2 text-[14px] font-bold text-bad-fg">Tưới dư: nước thấm sâu và cuốn đạm xuống tầng dưới.</span>
        )}
      </section>

      <section className="flex flex-col gap-2 border-b-2 border-ground pb-3.5 short:pb-2.5">
        <div className="flex items-center justify-between">
          <span className="text-base font-extrabold">Bón đạm (kg N/ha)</span>
          <Pill className={riskUi[1]}>Rửa trôi: {riskUi[0]}</Pill>
        </div>
        <Segmented
          label="Lượng đạm bón"
          value={String(d.nitrogen) as '0' | '30' | '60'}
          onChange={(v) => dispatch({ type: 'decide', patch: { nitrogen: Number(v) as 0 | 30 | 60 } })}
          options={[{ value: '0', label: '0' }, { value: '30', label: '30' }, { value: '60', label: '60' }]}
          activeClass="data-[state=on]:bg-harvest data-[state=on]:text-white"
        />
        <span className="text-[13px] text-ink-muted">Cây cần khoảng {week.nDemand} kg N/ha trong tuần này ({week.stage.toLowerCase()}).</span>
      </section>

      <section className="flex flex-col gap-2">
        <span id="herd-l" className="text-base font-extrabold">Đàn bò ({COWS} con)</span>
        <div role="radiogroup" aria-labelledby="herd-l" className="flex flex-col gap-1.5">
          {HERDS.map((h) => {
            const on = d.herd === h.id;
            return (
              <button
                key={h.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => dispatch({ type: 'decide', patch: { herd: h.id } })}
                className={cn('flex min-h-12.5 cursor-pointer items-center gap-3 rounded-[14px] border-2 px-3 py-1.5 short:min-h-11 short:py-1 text-left transition-colors active:scale-[.98]', on ? 'border-[#22C55E] bg-ground' : 'border-slate-200 bg-white')}
              >
                <span aria-hidden className={cn('size-4.5 flex-none rounded-full', on ? 'border-[6px] border-primary' : 'border-2 border-slate-400')} />
                <span className="flex flex-col leading-tight">
                  <span className="text-[15px] font-extrabold">{h.name}</span>
                  <span className="text-[13px] font-semibold text-ink-muted">{h.note(pack)}</span>
                </span>
              </button>
            );
          })}
        </div>
        <span className={cn('rounded-[10px] px-2.5 py-1.5 text-[13px] font-bold', index >= 79 ? 'bg-bad-bg text-bad-fg' : index >= 72 ? 'bg-warn-bg text-warn-fg' : 'bg-good-bg text-good-fg')}>
          THI {index} · {index >= 79 ? 'stress nhiệt nặng' : index >= 72 ? 'stress nhiệt nhẹ' : 'dễ chịu'} ({fmt(obs.t2m, 1)} °C, ẩm {obs.rh}% · NASA POWER)
        </span>
      </section>

      </div>
      {finished ? (
        <ButtonLink href="#/result" size="lg" className="mt-auto w-full">Xem báo cáo cuối mùa</ButtonLink>
      ) : (
        <Button size="lg" className="mt-auto w-full text-[21px]" onClick={onEnd}>Kết thúc tuần {farm.week}</Button>
      )}
    </Panel>
  );
}

function Timeline({ s, pack }: { s: GameState; pack: ScenarioPack }) {
  const current = s.farm!.week;
  const stages: { name: string; span: number }[] = [];
  pack.weeks.forEach((w) => {
    const last = stages[stages.length - 1];
    if (last && last.name === w.stage) last.span++;
    else stages.push({ name: w.stage, span: 1 });
  });
  const curStage = pack.weeks[Math.min(current, pack.weeks.length) - 1].stage;
  return (
    <Panel aria-label="Dòng thời gian mùa vụ" className="order-5 z-10 m-3 flex gap-6 overflow-x-auto px-4 py-3 sm:m-4 sm:px-5 sm:py-3.5 lg:absolute lg:inset-x-0 lg:bottom-0 lg:h-30 lg:overflow-visible short:h-24 short:py-2">
      <div className="hidden w-50 flex-none flex-col justify-center gap-0.5 md:flex short:w-40">
        <span className="text-[13px] font-extrabold text-ink-muted">GIAI ĐOẠN HIỆN TẠI</span>
        <span className="font-display text-2xl font-extrabold">{curStage}</span>
        <span className="text-[13px] font-bold text-ink-muted">Cột: NDVI trung bình từng tuần</span>
      </div>
      <div className="flex min-w-[600px] flex-1 flex-col gap-1.5 lg:min-w-0">
        <ol className="m-0 grid min-h-16 flex-1 list-none grid-cols-16 lg:min-h-0 items-end gap-1.5 p-0">
          {pack.weeks.map((w, i) => {
            const past = s.history[i];
            const isCur = w.week === current;
            return (
              <li key={w.week} className="flex h-full flex-col items-center justify-end gap-0.5" aria-label={`Tuần ${w.week}${past ? `, NDVI ${fmt(past.ndviAvg)}` : ''}`}>
                <span
                  className={cn('block w-full rounded-md transition-[height] duration-500 short:max-h-7', past ? 'bg-[#86EFAC]' : isCur ? 'bg-[#22C55E] shadow-[0_0_0_2px_#fff,0_0_0_4px_#CA8A04]' : 'border-2 border-dashed border-slate-300')}
                  style={{ height: past ? Math.max(6, Math.round(past.ndviAvg * 56)) : isCur ? 20 : 44 }}
                />
                <span className={cn('text-[12px] font-extrabold', isCur ? 'text-harvest' : past ? 'text-ink' : 'text-slate-500')}>{w.week}</span>
              </li>
            );
          })}
        </ol>
        <div className="grid grid-cols-16 gap-1.5 text-[12px] font-extrabold">
          {stages.map((st) => (
            <span key={st.name} className={cn('truncate rounded-lg px-2 py-0.5', st.name === curStage ? 'bg-primary-soft shadow-[inset_0_0_0_2px_#22C55E]' : 'bg-ground')} style={{ gridColumn: `span ${st.span}` }}>
              {st.name}
            </span>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function OutcomeDialog({ s, onClose }: { s: GameState; onClose: () => void }) {
  const o = s.lastOutcome;
  const pack = packOf(s);
  const finished = (s.farm?.week ?? 0) > pack.weeks.length;
  return (
    <Dialog open={!!o} onOpenChange={(open) => !open && onClose()}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 z-40 bg-[rgb(20_83_45/0.35)]" />
        <DialogContent
          from="bottom"
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[min(560px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-[28px] border-[3px] border-line-soft bg-white p-5 shadow-[0_24px_64px_rgb(20_83_45/0.25)] sm:p-7"
        >
          {o && (
            <>
              <div className="flex items-center justify-between">
                <DialogTitle className="m-0 font-display text-[28px] font-extrabold">Kết quả tuần {o.week}</DialogTitle>
                <Pill className={o.scoreDelta >= 0 ? 'bg-good-bg text-good-fg' : 'bg-bad-bg text-bad-fg'}>
                  Bền vững {o.scoreDelta >= 0 ? '+' : ''}{o.scoreDelta}
                </Pill>
              </div>
              <DialogDescription className="sr-only">Tác động của các quyết định tuần {o.week} lên nước, đạm và đàn bò.</DialogDescription>
              {o.items.map((it) => (
                <div key={it.key} className={cn('flex gap-3.5 rounded-[18px] p-3.5', toneClass(it.tone))}>
                  <span className="w-23 flex-none text-[15px] font-extrabold">{it.key}</span>
                  <span className="flex flex-col gap-0.5 text-[15px] leading-normal"><strong>{it.title}</strong><span>{it.detail}</span></span>
                </div>
              ))}
              <DialogClose asChild>
                <Button size="md" className="mt-1 w-full">{finished ? 'Xem báo cáo cuối mùa' : `Sang tuần ${o.week + 1}`}</Button>
              </DialogClose>
            </>
          )}
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

export default function Game({ onFinish }: { onFinish: () => void }) {
  const { state: s, dispatch } = useGame();
  const reduced = useReducedMotion();
  const pack = packOf(s);
  const values = React.useMemo(() => (s.farm ? plotValues(s, pack) : []), [s, pack]);
  const colors = React.useMemo(() => values.map((v) => rampColor(s.layer, v)), [values, s.layer]);
  const ndvi = React.useMemo(() => s.farm?.plots.map((p) => p.ndvi) ?? [], [s.farm]);

  if (!s.farm) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="m-0 text-lg">Bạn chưa chọn mùa vụ.</p>
        <ButtonLink href="#/scenario">Chọn mùa vụ</ButtonLink>
      </div>
    );
  }

  const close = () => {
    dispatch({ type: 'closeOutcome' });
    if (s.farm!.week > pack.weeks.length) onFinish();
  };

  return (
    <div className="relative flex min-h-full flex-col bg-[#DFF3E4] lg:block lg:h-full lg:overflow-hidden">
      <div className="relative order-2 h-[52vh] flex-none lg:absolute lg:inset-0 lg:h-auto" aria-label="Bản đồ 3D nông trại: 24 thửa lúa tô màu theo lớp dữ liệu đang chọn. Kéo để xoay, bấm để chọn thửa." role="img">
        <React.Suspense fallback={<div className="flex h-full items-center justify-center font-bold text-ink-muted">Đang dựng nông trại 3D…</div>}>
          <FarmScene
            colors={colors}
            ndvi={ndvi}
            coarsePixel={s.layer === 'ndvi' && s.res === '250'}
            selected={s.selectedPlot}
            herd={s.decisions.herd}
            onSelect={(i) => dispatch({ type: 'select', plot: i })}
            reducedMotion={reduced}
          />
        </React.Suspense>
      </div>
      <Header s={s} pack={pack} />
      <DataPanel s={s} pack={pack} values={values} />
      <DecisionPanel s={s} pack={pack} onEnd={() => dispatch({ type: 'endWeek' })} />
      <Timeline s={s} pack={pack} />
      <OutcomeDialog s={s} onClose={close} />
    </div>
  );
}
