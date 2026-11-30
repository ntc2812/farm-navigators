import * as React from 'react';
import { ArrowRight, ChartLine, Droplet, Eye, Satellite } from 'lucide-react';
import { Fades } from '@animate-ui/react/primitives/effects/fade';
import { Button, ButtonLink } from '@/components/ui/button';
import { HowToPlayDialog } from '@/components/HowToPlay';
import { Logo, useReducedMotion } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';

const GlobeScene = React.lazy(() => import('@/three/Globe'));

const STEPS = [
  { icon: Eye, tint: 'bg-primary-soft text-primary', title: '1. Quan sát', text: 'Đọc bản đồ NDVI, độ ẩm đất, mưa và nhiệt độ.' },
  { icon: Droplet, tint: 'bg-water-soft text-water', title: '2. Quyết định', text: 'Tưới bao nhiêu, bón lúc nào, chăn thả ở đâu.' },
  { icon: ChartLine, tint: 'bg-warn-bg text-harvest', title: '3. Đối chiếu', text: 'So kết quả với ảnh vệ tinh thật cuối mùa.' },
];

export default function Home() {
  const reduced = useReducedMotion();
  const [lang, setLang] = React.useState<'vi' | 'en'>('vi');
  const [howOpen, setHowOpen] = React.useState(false);
  return (
    <div className="relative min-h-full overflow-hidden bg-ground">
      <React.Suspense fallback={null}>
        <GlobeScene reducedMotion={reduced} />
      </React.Suspense>

      <header className="relative z-10 flex h-22 items-center justify-between px-6 md:px-16 short:h-16">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="font-display text-2xl font-extrabold tracking-tight">Farm Navigators</span>
        </div>
        <nav aria-label="Điều hướng chính" className="flex items-center gap-3">
          <Segmented
            label="Ngôn ngữ"
            value={lang}
            onChange={setLang}
            options={[{ value: 'vi', label: 'VI' }, { value: 'en', label: 'EN', disabled: true }]}
            className="w-28 rounded-full border-2 border-line bg-white"
            activeClass="rounded-full data-[state=on]:bg-primary data-[state=on]:text-white"
          />
        </nav>
      </header>

      <main className="relative z-10 mx-6 mt-[38vh] flex max-w-[600px] flex-col gap-7 pb-16 md:mx-16 lg:mt-20 short:mt-6 short:gap-5 short:pb-8">
        <Fades holdDelay={70} transition={{ type: 'spring', stiffness: 160, damping: 22 }}>
          <div className="flex items-center gap-2 self-start rounded-full border-2 border-line bg-white px-4 py-2 text-[15px] font-bold text-primary">
            <Satellite aria-hidden className="size-4.5" />
            Game giáo dục · Dữ liệu mở của NASA
          </div>
          <h1 className="m-0 text-5xl leading-[1.02] font-extrabold tracking-tight md:text-7xl">
            Điều hành nông trại bằng dữ liệu vệ tinh
          </h1>
          <p className="m-0 max-w-[540px] text-lg leading-relaxed text-ink-muted md:text-xl">
            Tưới nước, bón phân và chăm đàn gia súc qua từng tuần của một mùa vụ có thật. Mỗi quyết định dựa trên dữ liệu
            SMAP, MODIS, GPM và NASA POWER.
          </p>
          <div className="flex flex-wrap gap-4">
            <ButtonLink href="#/scenario" size="lg">
              Bắt đầu mùa vụ <ArrowRight aria-hidden className="size-5.5" strokeWidth={2.4} />
            </ButtonLink>
            <Button variant="secondary" size="lg" onClick={() => setHowOpen(true)} aria-haspopup="dialog">
              Cách chơi
            </Button>
          </div>
          <ul className="m-0 mt-6 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-3">
            {STEPS.map(({ icon: Icon, tint, title, text }) => (
              <li key={title} className="flex flex-col gap-2 rounded-[20px] border-2 border-line-soft bg-white p-4.5">
                <span className={`flex size-10 items-center justify-center rounded-xl ${tint}`}>
                  <Icon aria-hidden className="size-5.5" />
                </span>
                <strong className="font-display text-[19px] font-bold">{title}</strong>
                <span className="text-[15px] leading-normal text-ink-muted">{text}</span>
              </li>
            ))}
          </ul>
        </Fades>
      </main>
      <HowToPlayDialog open={howOpen} onOpenChange={setHowOpen} context="home" />
    </div>
  );
}
