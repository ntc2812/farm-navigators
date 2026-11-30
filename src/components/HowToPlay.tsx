import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, ChartLine, Droplet, Flag, Satellite, Sprout, X } from 'lucide-react';
import {
  Root as Dialog,
  Close as DialogClose,
  Content as DialogContent,
  Description as DialogDescription,
  Overlay as DialogOverlay,
  Portal as DialogPortal,
  Title as DialogTitle,
} from '@animate-ui/react/primitives/radix-ui/dialog';
import { Button, ButtonLink } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Step {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  tint: string;
  title: string;
  points: React.ReactNode[];
}

const STEPS: Step[] = [
  {
    icon: Sprout,
    tint: 'bg-primary-soft text-primary',
    title: 'Chọn vai và mùa vụ',
    points: [
      <><strong>Nông hộ nhỏ</strong> (2 ha, vốn ít) hoặc <strong>trang trại lớn</strong> (200 ha, cơ giới hoá).</>,
      'Mỗi kịch bản là một mùa vụ có thật. Thời tiết, độ ẩm đất và độ xanh của ruộng lấy từ dữ liệu NASA của đúng năm đó.',
      'Một mùa vụ gồm 16 lượt, mỗi lượt là 1 tuần.',
    ],
  },
  {
    icon: Satellite,
    tint: 'bg-water-soft text-water',
    title: 'Đọc dữ liệu vệ tinh',
    points: [
      <>Bảng <strong>Dữ liệu vệ tinh</strong> có 4 lớp: NDVI (độ xanh), độ ẩm vùng rễ (SMAP), mưa 7 ngày (IMERG) và nhiệt độ bề mặt (MODIS).</>,
      'Bấm vào một thửa trên bản đồ 3D để xem giá trị của thửa đó. Kéo để xoay bản đồ.',
      <>Ở <strong>MODIS 250 m</strong>, cả trang trại chỉ là 1 pixel. <strong>HLS 30 m</strong> thấy từng thửa, nhưng nông hộ nhỏ tốn 1 điểm dữ liệu mỗi tuần xem.</>,
      'Thẻ màu vàng nhắc giới hạn của dữ liệu: độ phân giải, độ sâu đo, độ trễ.',
    ],
  },
  {
    icon: Droplet,
    tint: 'bg-water-soft text-water',
    title: 'Ra quyết định',
    points: [
      <><strong>Tưới nước:</strong> so với dòng “Ước tính nhu cầu” (ET₀ × K<sub>c</sub>). Thiếu thì lúa bị stress, dư thì nước thấm sâu và cuốn đạm theo.</>,
      <><strong>Bón đạm:</strong> bón theo nhu cầu của giai đoạn. Bón dư kèm tưới dư thì đạm bị rửa trôi ra kênh.</>,
      <><strong>Đàn bò:</strong> khi chỉ số nhiệt ẩm THI từ 79 trở lên, đưa bò về chuồng có bóng mát.</>,
      <>Khi <strong>trạm đo mặn báo nước kênh mặn</strong>, tưới vào các thửa sát kênh sẽ làm lúa bị hại.</>,
    ],
  },
  {
    icon: Flag,
    tint: 'bg-warn-bg text-harvest',
    title: 'Kết thúc tuần',
    points: [
      'Game tính tác động lên nước, đạm và đàn bò, rồi báo kết quả từng mục.',
      <>Điểm bền vững: mục <strong>tốt +1</strong>, <strong>tạm được −1</strong>, <strong>xấu −3</strong>. Lãng phí và ô nhiễm bị phạt nặng hơn mức thưởng.</>,
      'Vốn và quỹ nước bị trừ dần theo lượng nước, phân, rơm bạn dùng. Quỹ nước không đủ để tuần nào cũng tưới đủ, nên phải chọn tuần ưu tiên.',
    ],
  },
  {
    icon: ChartLine,
    tint: 'bg-primary-soft text-primary',
    title: 'Cuối mùa: đối chiếu thực tế',
    points: [
      'Báo cáo cuối mùa cho biết năng suất, nước đã dùng, lượng đạm rửa trôi và lợi nhuận.',
      'Biểu đồ so đường NDVI ruộng của bạn với NDVI vệ tinh HLS thật của vùng trong mùa vụ đó.',
      'Phần “Lần sau hãy thử” chỉ ra tuần bạn chơi chưa tốt nhất.',
    ],
  },
];

export function HowToPlayDialog({
  open,
  onOpenChange,
  context,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** home: nút cuối dẫn sang chọn mùa vụ · game: nút cuối đóng hướng dẫn */
  context: 'home' | 'game';
}) {
  const [i, setI] = React.useState(0);
  const [dir, setDir] = React.useState(1);
  const reduced = useReducedMotion();
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const go = (next: number) => {
    setDir(next > i ? 1 : -1);
    setI(Math.max(0, Math.min(STEPS.length - 1, next)));
  };
  React.useEffect(() => {
    if (open) setI(0);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 z-40 bg-[rgb(20_83_45/0.35)]" />
        <DialogContent
          from="bottom"
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') go(i + 1);
            if (e.key === 'ArrowLeft') go(i - 1);
          }}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[min(600px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[28px] border-[3px] border-line-soft bg-white shadow-[0_24px_64px_rgb(20_83_45/0.25)]"
        >
          <div className="flex items-center justify-between gap-3 px-6 pt-5 sm:px-7">
            <DialogTitle className="m-0 font-display text-2xl font-extrabold sm:text-[28px]">Cách chơi</DialogTitle>
            <DialogClose asChild>
              <Button variant="icon" size="icon" aria-label="Đóng hướng dẫn" className="shrink-0">
                <X aria-hidden className="size-5" />
              </Button>
            </DialogClose>
          </div>
          <DialogDescription className="sr-only">Hướng dẫn chơi Farm Navigators gồm {STEPS.length} bước.</DialogDescription>

          <div className="relative min-h-0 flex-1 overflow-y-auto px-6 py-4 sm:px-7" aria-live="polite">
            <AnimatePresence mode="wait" initial={false} custom={dir}>
              <motion.section
                key={i}
                aria-labelledby={`howto-${i}`}
                initial={reduced ? false : { opacity: 0, x: 24 * dir }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: -24 * dir, transition: { duration: 0.12 } }}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="flex flex-col gap-4"
              >
                <div className="flex items-center gap-3">
                  <span className={cn('flex size-12 flex-none items-center justify-center rounded-2xl', step.tint)}>
                    <step.icon aria-hidden className="size-6" />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[13px] font-extrabold tracking-wide text-ink-muted">BƯỚC {i + 1}/{STEPS.length}</span>
                    <h3 id={`howto-${i}`} className="m-0 text-[21px] leading-tight font-bold">{step.title}</h3>
                  </div>
                </div>
                <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {step.points.map((p, k) => (
                    <li key={k} className="flex gap-2.5 text-[15px] leading-relaxed sm:text-base">
                      <span aria-hidden className="mt-2.5 size-1.5 flex-none rounded-full bg-[#22C55E]" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </motion.section>
            </AnimatePresence>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-ground px-6 py-4 sm:px-7">
            <div className="flex items-center" role="group" aria-label="Chọn bước">
              {STEPS.map((s, k) => (
                <button
                  key={s.title}
                  type="button"
                  aria-label={`Bước ${k + 1}: ${s.title}`}
                  aria-current={k === i ? 'step' : undefined}
                  onClick={() => go(k)}
                  className="flex size-11 cursor-pointer items-center justify-center rounded-full"
                >
                  <span className={cn('block h-2.5 rounded-full transition-all duration-300', k === i ? 'w-6 bg-primary' : 'w-2.5 bg-line')} />
                </button>
              ))}
            </div>
            <div className="ml-auto flex gap-2">
              {i > 0 && (
                <Button variant="secondary" size="md" onClick={() => go(i - 1)} aria-label="Bước trước" className="px-4">
                  <ArrowLeft aria-hidden className="size-5" />
                </Button>
              )}
              {!last ? (
                <Button size="md" onClick={() => go(i + 1)}>
                  Tiếp <ArrowRight aria-hidden className="size-5" />
                </Button>
              ) : context === 'home' ? (
                <ButtonLink href="#/scenario" size="md" onClick={() => onOpenChange(false)}>
                  Bắt đầu mùa vụ <ArrowRight aria-hidden className="size-5" />
                </ButtonLink>
              ) : (
                <DialogClose asChild>
                  <Button size="md">Vào chơi</Button>
                </DialogClose>
              )}
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}
