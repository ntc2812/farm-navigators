import { Root as ToggleGroup, Item as ToggleGroupItem } from '@animate-ui/react/primitives/radix-ui/toggle-group';
import { cn } from '@/lib/utils';

const SPRING = { type: 'spring', stiffness: 420, damping: 32 } as const;

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  disabled?: boolean;
}

/**
 * Nhóm lựa chọn một giá trị. animate-ui đọc màu nền của item đang bật
 * (data-state=on) rồi vẽ một lớp highlight trượt giữa các item.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  activeClass = 'data-[state=on]:bg-primary data-[state=on]:text-white',
  className,
  columns,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentedOption<T>[];
  label: string;
  activeClass?: string;
  className?: string;
  columns?: number;
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={label}
      transition={SPRING}
      className={cn('grid gap-0 rounded-[14px] bg-ground p-1', className)}
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          className={cn(
            'h-10 cursor-pointer rounded-[10px] px-2 text-[14px] font-extrabold text-ink disabled:cursor-not-allowed disabled:text-slate-400',
            activeClass,
          )}
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
