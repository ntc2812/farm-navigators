import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Thông báo ngắn kiểu "toast", thay cho window.alert: không chặn màn hình,
 * cùng màu và chữ với game, đọc được bằng trình đọc màn hình (aria-live).
 */
export type ToastTone = 'good' | 'warn' | 'bad' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  detail?: string;
}

type Notify = (t: Omit<ToastItem, 'id'> & { duration?: number }) => void;

const Ctx = React.createContext<Notify | null>(null);

const TONE: Record<ToastTone, { box: string; icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }> }> = {
  good: { box: 'border-[#86EFAC] bg-good-bg text-good-fg', icon: CircleCheck },
  warn: { box: 'border-[#FCD34D] bg-warn-bg text-warn-fg', icon: TriangleAlert },
  bad: { box: 'border-[#FCA5A5] bg-bad-bg text-bad-fg', icon: TriangleAlert },
  info: { box: 'border-line bg-white text-ink', icon: Info },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const seq = React.useRef(0);
  const reduced = useReducedMotion();

  const dismiss = React.useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const notify = React.useCallback<Notify>(
    ({ duration = 4000, ...t }) => {
      const id = ++seq.current;
      setItems((xs) => [...xs.slice(-2), { id, ...t }]); // tối đa 3 thông báo cùng lúc
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  return (
    <Ctx.Provider value={notify}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        // Điện thoại: đáy màn hình. Màn lớn: giữa phía trên, dưới thanh đầu — không che nút "Kết thúc tuần".
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:top-20 lg:bottom-auto lg:pb-4"
      >
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const { box, icon: Icon } = TONE[t.tone];
            return (
              <motion.div
                key={t.id}
                layout={!reduced}
                initial={reduced ? false : { opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96, transition: { duration: 0.15 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                role={t.tone === 'bad' ? 'alert' : 'status'}
                className={cn('pointer-events-auto flex w-full max-w-[400px] items-start gap-3 rounded-2xl border-2 py-3 pr-2 pl-4 shadow-[0_12px_32px_rgb(20_83_45/0.18)]', box)}
              >
                <Icon aria-hidden className="mt-0.5 size-5 flex-none" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[15px] leading-snug">
                  <strong className="font-extrabold">{t.title}</strong>
                  {t.detail && <span className="text-[14px]">{t.detail}</span>}
                </div>
                <button
                  type="button"
                  aria-label="Đóng thông báo"
                  onClick={() => dismiss(t.id)}
                  className="-my-1.5 flex size-11 flex-none cursor-pointer items-center justify-center rounded-xl opacity-70 hover:bg-black/5 hover:opacity-100"
                >
                  <X aria-hidden className="size-4.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const v = React.useContext(Ctx);
  if (!v) throw new Error('useToast must be used inside ToastProvider');
  return v;
}
