import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Button as AnimateButton, type ButtonProps as AnimateButtonProps } from '@animate-ui/react/primitives/buttons/button';
import { cn } from '@/lib/utils';

/** Nút kiểu "đất sét": có gờ bóng phía dưới, lún xuống khi nhấn (spring của animate-ui). */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2.5 font-display font-bold select-none cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none transition-[box-shadow,background-color] duration-150',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white shadow-clay hover:bg-[#166534] active:shadow-[0_2px_0_var(--color-primary-strong)]',
        secondary: 'bg-white text-ink border-2 border-line shadow-clay-soft active:shadow-[0_2px_0_var(--color-line)]',
        harvest: 'bg-harvest text-white shadow-clay-harvest active:shadow-[0_2px_0_var(--color-harvest-strong)]',
        icon: 'bg-white text-ink border-2 border-line-soft hover:border-line',
      },
      size: {
        lg: 'h-15 px-8 rounded-clay text-[22px]',
        md: 'h-13 px-6 rounded-2xl text-[19px]',
        icon: 'size-11 rounded-[14px]',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export type ButtonProps = AnimateButtonProps & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, hoverScale = 1.03, tapScale = 0.96, ...props }: ButtonProps) {
  return (
    <AnimateButton
      hoverScale={hoverScale}
      tapScale={tapScale}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

/** Link mang hình dạng nút (dùng cho điều hướng). */
export function ButtonLink({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<'a'> & VariantProps<typeof buttonVariants>) {
  return (
    <AnimateButton asChild hoverScale={1.03} tapScale={0.96}>
      <a className={cn(buttonVariants({ variant, size }), 'no-underline', className)} {...props} />
    </AnimateButton>
  );
}
