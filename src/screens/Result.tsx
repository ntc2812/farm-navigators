import { motion } from 'motion/react';
import { ChevronLeft, Share2 } from 'lucide-react';
import { CountingNumber } from '@animate-ui/react/primitives/texts/counting-number';
import { useGame, packOf, roleOf } from '@/game/store';
import { summarize } from '@/engine/simulate';
import { SCENARIOS, waterQuota } from '@/data/scenarios';
import { Button, ButtonLink } from '@/components/ui/button';
import { Panel, Pill, useReducedMotion } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';
import { fmt, fmtInt } from '@/lib/utils';

function title(score: number) {
  if (score >= 85) return 'Bậc thầy dữ liệu';
  if (score >= 70) return 'Nhà nông dữ liệu';
  if (score >= 50) return 'Đang học việc';
  return 'Cần thử lại';
}

function ScoreRing({ score }: { score: number }) {
  const reduced = useReducedMotion();
  const C = 2 * Math.PI * 72;
  return (
    <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label={`Điểm bền vững ${score} trên 100`}>
      <circle cx="90" cy="90" r="72" fill="none" stroke="#DCFCE7" strokeWidth="18" />
      <motion.circle
        cx="90" cy="90" r="72" fill="none" stroke="#15803D" strokeWidth="18" strokeLinecap="round"
        strokeDasharray={C} transform="rotate(-90 90 90)"
        initial={{ strokeDashoffset: reduced ? C * (1 - score / 100) : C }}
        animate={{ strokeDashoffset: C * (1 - score / 100) }}
        transition={{ type: 'spring', stiffness: 60, damping: 18 }}
      />
      <foreignObject x="30" y="58" width="120" height="64">
        <div className="text-center font-display text-[52px] leading-[64px] font-extrabold text-ink">
          <CountingNumber number={score} />
        </div>
      </foreignObject>
      <text x="90" y="134" textAnchor="middle" className="fill-ink-muted text-[14px] font-bold">/ 100</text>
    </svg>
  );
}

function NdviChart({ sim, obs, salinity }: { sim: number[]; obs: number[]; salinity: number[] }) {
  const X0 = 64, X1 = 930, Y0 = 260, Y1 = 16, VMAX = 0.9;
  const n = obs.length;
  const px = (i: number) => X0 + ((X1 - X0) * i) / (n - 1);
  const py = (v: number) => Y0 - ((Y0 - Y1) * v) / VMAX;
  const pts = (a: number[]) => a.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
  const s0 = salinity[0], s1 = salinity[salinity.length - 1];
  const gap = sim.length ? (sim.reduce((a, v, i) => a + v - obs[i], 0) / sim.length) : 0;
  return (
    <svg viewBox="0 0 960 300" className="h-full min-h-55 w-full" role="img"
      aria-label={`NDVI ruộng của bạn so với HLS thực tế. Chênh lệch trung bình ${fmt(gap)}.`}>
      {[0, 0.3, 0.6, 0.9].map((v) => (
        <g key={v}>
          <line x1="48" x2="944" y1={py(v)} y2={py(v)} stroke="#E2E8F0" />
          <text x="38" y={py(v) + 4} textAnchor="end" className="fill-ink-muted text-[13px] font-bold">{fmt(v, 1)}</text>
        </g>
      ))}
      {salinity.length > 0 && (
        <>
          <rect x={px(s0 - 1) - 20} y="16" width={px(s1 - 1) - px(s0 - 1) + 40} height="244" fill="#FEF3C7" />
          <text x={px(s0 - 1) - 12} y="34" className="fill-warn-fg text-[13px] font-extrabold">Đợt mặn tuần {s0}–{s1}</text>
        </>
      )}
      <polyline points={pts(obs)} fill="none" stroke="#C2410C" strokeWidth="3" strokeDasharray="8 6" strokeLinejoin="round" />
      {sim.length > 1 && <polyline points={pts(sim)} fill="none" stroke="#15803D" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />}
      {obs.map((_, i) => (
        <text key={i} x={px(i)} y="286" textAnchor="middle" className="fill-ink-muted text-[13px] font-bold">{i + 1}</text>
      ))}
    </svg>
  );
}

export default function Result() {
  const { state: s, dispatch } = useGame();
  const notify = useToast();
  if (!s.farm) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="m-0 text-lg">Chưa có mùa vụ nào để báo cáo.</p>
        <ButtonLink href="#/scenario">Chọn mùa vụ</ButtonLink>
      </div>
    );
  }
  const pack = packOf(s);
  const role = roleOf(s);
  const meta = SCENARIOS.find((x) => x.id === s.scenarioId)!;
  const sum = summarize(pack, s.farm, role.startMoney, role.areaHa);
  const sim = s.history.map((h) => h.ndviAvg);
  const obs = pack.weeks.map((w) => w.ndviObserved);
  const salinity = pack.weeks.filter((w) => w.salinity).map((w) => w.week);
  const realYield = pack.yieldMax * 0.8;
  const overWeeks = s.history.filter((h) => h.items.some((i) => i.title === 'Tưới dư')).length;
  const best = [...s.history].sort((a, b) => b.scoreDelta - a.scoreDelta)[0];
  const worst = [...s.history].sort((a, b) => a.scoreDelta - b.scoreDelta)[0];
  const done = s.farm.week > pack.weeks.length;

  const subs = [
    { k: 'Năng suất', v: sum.subScores.yield, c: '#15803D' },
    { k: 'Tiết kiệm nước', v: sum.subScores.water, c: '#0369A1' },
    { k: 'Môi trường (đạm)', v: sum.subScores.environment, c: '#A16207' },
  ];
  const metrics = [
    { k: 'Năng suất', v: `${fmt(sum.yieldTPerHa, 1)} t/ha`, note: `Vụ thật của vùng ≈ ${fmt(realYield, 1)} t/ha`, c: 'text-primary' },
    { k: 'Nước tưới', v: `${fmtInt(s.farm.waterUsed)} m³`, note: `Còn ${fmtInt(Math.max(0, waterQuota(role, pack) - s.farm.waterUsed))} m³ quỹ nước`, c: 'text-water' },
    { k: 'Đạm rửa trôi', v: `${fmt(s.farm.leachedTotal, 0)} kg N/ha`, note: `${overWeeks} tuần tưới dư`, c: 'text-harvest' },
    { k: 'Lợi nhuận', v: `${fmt(sum.profit / 1e6, 1)} tr đ`, note: 'Giá lúa 6 tr đ/tấn (giả định)', c: 'text-ink-muted' },
  ];

  const share = async () => {
    const text = `Farm Navigators · ${meta.name}: điểm bền vững ${s.farm!.score}/100, năng suất ${fmt(sum.yieldTPerHa, 1)} t/ha.`;
    try {
      await navigator.clipboard.writeText(text);
      notify({ tone: 'good', title: 'Đã chép kết quả', detail: 'Dán vào tin nhắn hoặc mạng xã hội để chia sẻ.' });
    } catch {
      notify({ tone: 'bad', title: 'Không chép được', detail: 'Trình duyệt chặn quyền ghi vào bộ nhớ tạm. Hãy chụp màn hình để chia sẻ.' });
    }
  };

  return (
    <div className="flex min-h-full flex-col gap-6 bg-ground px-6 py-8 md:px-12">
      <header className="flex flex-wrap items-center gap-5">
        <ButtonLink href="#/play" variant="icon" size="icon" aria-label="Quay lại nông trại"><ChevronLeft aria-hidden className="size-5.5" /></ButtonLink>
        <div className="flex flex-col">
          <h1 className="m-0 text-[34px] leading-tight font-extrabold">{done ? 'Kết thúc mùa vụ' : `Báo cáo tạm · sau tuần ${s.farm.week - 1}`}</h1>
          <span className="text-[15px] font-bold text-ink-muted">
            {meta.name} · {meta.season} · {role.name}{pack.sample ? ' · dữ liệu kịch bản đang là số liệu minh hoạ' : ''}
          </span>
        </div>
        <div className="flex w-full flex-wrap gap-3 sm:ml-auto sm:w-auto">
          <Button variant="secondary" onClick={share} className="flex-1 sm:flex-none">
            <Share2 aria-hidden className="size-5" /> Chia sẻ kết quả
          </Button>
          <ButtonLink href="#/scenario" onClick={() => dispatch({ type: 'closeOutcome' })} className="flex-1 sm:flex-none">Mùa vụ tiếp theo</ButtonLink>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Panel aria-labelledby="score-h" className="flex flex-col items-center gap-4.5 rounded-[28px] p-7">
          <h2 id="score-h" className="m-0 self-start text-[22px] font-bold">Điểm bền vững</h2>
          <ScoreRing score={s.farm.score} />
          <Pill className="bg-warn-bg px-4 py-1.5 text-[15px] text-warn-fg">Danh hiệu: {title(s.farm.score)}</Pill>
          <ul className="m-0 flex w-full list-none flex-col gap-3.5 p-0">
            {subs.map((sb) => (
              <li key={sb.k} className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[15px] font-extrabold"><span>{sb.k}</span><span>{sb.v}</span></div>
                <span className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <motion.span className="block h-full rounded-full" style={{ background: sb.c }} initial={{ width: 0 }} animate={{ width: `${sb.v}%` }} transition={{ type: 'spring', stiffness: 80, damping: 20 }} />
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="flex min-w-0 flex-col gap-6">
          <ul aria-label="Chỉ số mùa vụ" className="m-0 grid list-none grid-cols-2 gap-4 p-0 xl:grid-cols-4">
            {metrics.map((m) => (
              <li key={m.k} className="flex flex-col gap-1 rounded-[22px] border-2 border-line-soft bg-white p-4.5">
                <span className="text-[14px] font-extrabold text-ink-muted">{m.k}</span>
                <span className="font-display text-[30px] leading-tight font-extrabold">{m.v}</span>
                <span className={`text-[13px] font-bold ${m.c}`}>{m.note}</span>
              </li>
            ))}
          </ul>

          <Panel aria-labelledby="chart-h" className="flex flex-1 flex-col gap-2.5 rounded-[28px] px-6.5 py-5.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="chart-h" className="m-0 text-[22px] font-bold">Đối chiếu thực tế: NDVI mô phỏng và NDVI vệ tinh</h2>
              <div className="flex gap-4.5 text-[14px] font-bold text-slate-700">
                <span className="flex items-center gap-2"><svg width="28" height="10" aria-hidden><line x1="0" y1="5" x2="28" y2="5" stroke="#15803D" strokeWidth="4" strokeLinecap="round" /></svg>Ruộng của bạn</span>
                <span className="flex items-center gap-2"><svg width="28" height="10" aria-hidden><line x1="0" y1="5" x2="28" y2="5" stroke="#C2410C" strokeWidth="3" strokeDasharray="6 4" /></svg>HLS 30 m thực tế của vùng</span>
              </div>
            </div>
            <NdviChart sim={sim} obs={obs} salinity={salinity} />
            <span className="text-[13px] font-bold text-ink-muted">Trục ngang: tuần của mùa vụ · Trục dọc: NDVI trung bình của trang trại</span>
          </Panel>

          <ul aria-label="Bài học" className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3">
            <li className="flex flex-col gap-1.5 rounded-[22px] bg-good-bg p-4.5 text-good-fg">
              <strong className="font-display text-lg font-bold">Tuần làm tốt nhất</strong>
              <span className="text-[15px] leading-normal">{best ? `Tuần ${best.week}: ${best.items.filter((i) => i.tone === 1).map((i) => i.title.toLowerCase()).join(', ') || 'giữ cân bằng'}.` : 'Chưa có tuần nào.'}</span>
            </li>
            <li className="flex flex-col gap-1.5 rounded-[22px] bg-water-soft p-4.5 text-water-ink">
              <strong className="font-display text-lg font-bold">Dữ liệu đã giúp gì</strong>
              <span className="text-[15px] leading-normal">Ảnh HLS 30 m cho thấy các thửa sát kênh yếu đi. Ở 250 m, bạn sẽ không thấy điều này.</span>
            </li>
            <li className="flex flex-col gap-1.5 rounded-[22px] bg-warn-bg p-4.5 text-warn-fg">
              <strong className="font-display text-lg font-bold">Lần sau hãy thử</strong>
              <span className="text-[15px] leading-normal">{worst && worst.scoreDelta < 0 ? `Tuần ${worst.week}: ${worst.items.find((i) => i.tone === -1)?.detail ?? ''}` : 'Ngừng lấy nước kênh khi trạm đo báo mặn. Trước đợt mặn, tưới bù cho vùng rễ đủ ẩm.'}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
