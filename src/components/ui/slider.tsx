import { Root, Range as SliderRange, Thumb as SliderThumb, Track as SliderTrack } from '@animate-ui/react/primitives/radix-ui/slider';
import { cn } from '@/lib/utils';

export function Slider({
  value,
  onChange,
  min,
  max,
  step,
  label,
  describedBy,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  label: string;
  describedBy?: string;
  className?: string;
}) {
  return (
    <Root
      value={[value]}
      onValueChange={(v) => onChange(v[0])}
      min={min}
      max={max}
      step={step}
      className={cn('relative flex h-11 w-full touch-none items-center select-none', className)}
    >
      <SliderTrack className="relative h-3 grow overflow-hidden rounded-full bg-water-soft">
        <SliderRange className="absolute h-full rounded-full bg-water" />
      </SliderTrack>
      <SliderThumb
        aria-label={label}
        aria-describedby={describedBy}
        className="block size-7 cursor-grab rounded-full border-4 border-white bg-water shadow-[0_2px_0_#0c4a6e,0_4px_10px_rgba(3,105,161,0.35)] active:cursor-grabbing"
      />
    </Root>
  );
}
