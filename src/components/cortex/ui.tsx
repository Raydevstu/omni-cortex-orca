'use client';

import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { cva, type VariantProps } from 'class-variance-authority';

export { clsx as cx };

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

const buttonVariants = cva(
  'relative inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 dark:focus-visible:ring-offset-zinc-950',
  {
    variants: {
      variant: {
        primary:
          'bg-emerald-600 text-white shadow-sm hover:bg-emerald-500 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400',
        secondary:
          'border border-zinc-200 bg-white text-zinc-700 shadow-xs hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80',
        ghost:
          'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white',
        danger:
          'bg-rose-600 text-white shadow-sm hover:bg-rose-500 dark:bg-rose-500 dark:text-rose-950 dark:hover:bg-rose-400',
      },
      size: {
        sm: 'h-8 px-2.5 text-xs',
        md: 'h-9 px-3.5 text-xs',
        lg: 'h-10 px-4 text-sm',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={clsx(buttonVariants({ variant, size }), className)} {...props} />;
}

/* ------------------------------------------------------------------ */
/* Icon button — expands its hit area beyond the visual bounds         */
/* ------------------------------------------------------------------ */

const iconButtonVariants = cva(
  'relative inline-grid place-items-center rounded-lg text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white disabled:pointer-events-none disabled:opacity-40 after:absolute after:-inset-1.5 after:content-[""]',
  {
    variants: {
      size: {
        sm: 'h-7 w-7',
        md: 'h-8 w-8',
        lg: 'h-9 w-9',
      },
      active: {
        true: 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-white',
        false: '',
      },
    },
    defaultVariants: { size: 'md', active: false },
  }
);

export interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof iconButtonVariants> {}

export function IconButton({ className, size, active, children, type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={active === true ? true : undefined}
      className={clsx(iconButtonVariants({ size, active: active === true }), className)}
      {...props}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Tooltip (CSS-only, hover + focus reveal)                           */
/* ------------------------------------------------------------------ */

export function Tooltip({
  content,
  children,
  side = 'bottom',
  className,
}: {
  content: string;
  children: React.ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}) {
  const position =
    side === 'bottom'
      ? 'top-full left-1/2 mt-2 -translate-x-1/2'
      : side === 'top'
        ? 'bottom-full left-1/2 mb-2 -translate-x-1/2'
        : side === 'right'
          ? 'left-full top-1/2 ml-2 -translate-y-1/2'
          : 'right-full top-1/2 mr-2 -translate-y-1/2';
  return (
    <span className={clsx('group/tt relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        aria-hidden="true"
        className={clsx(
          'pointer-events-none absolute z-[60] whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-50 opacity-0 shadow-md transition-opacity duration-150 group-hover/tt:opacity-100 group-focus-within/tt:opacity-100 dark:bg-zinc-100 dark:text-zinc-900',
          position
        )}
      >
        {content}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Kbd — keyboard hint                                                */
/* ------------------------------------------------------------------ */

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={clsx(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border border-zinc-200 bg-zinc-50 px-1.5 font-mono text-[10px] font-medium text-zinc-500 shadow-[inset_0_-1px_0_0_rgba(0,0,0,0.06)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:shadow-[inset_0_-1px_0_0_rgba(0,0,0,0.4)]',
        className
      )}
    >
      {children}
    </kbd>
  );
}

/* ------------------------------------------------------------------ */
/* Chip / Badge                                                        */
/* ------------------------------------------------------------------ */

export type ChipTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'outline';

const chipTones: Record<ChipTone, string> = {
  neutral: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300',
  accent: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300',
  success: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300',
  warning: 'bg-amber-500/10 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300',
  danger: 'bg-rose-500/10 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300',
  outline: 'border border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300',
};

export function Chip({
  tone = 'neutral',
  dot = false,
  className,
  children,
}: {
  tone?: ChipTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        chipTones[tone],
        className
      )}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={clsx(
            'h-1.5 w-1.5 rounded-full',
            tone === 'success' || tone === 'accent'
              ? 'bg-emerald-500 dark:bg-emerald-400'
              : tone === 'warning'
                ? 'bg-amber-500 dark:bg-amber-400'
                : tone === 'danger'
                  ? 'bg-rose-500 dark:bg-rose-400'
                  : 'bg-zinc-400'
          )}
        />
      )}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Status dot (live pulse)                                             */
/* ------------------------------------------------------------------ */

export function StatusDot({ tone = 'neutral', pulse = false }: { tone?: ChipTone; pulse?: boolean }) {
  const color =
    tone === 'success' || tone === 'accent'
      ? 'bg-emerald-500 dark:bg-emerald-400'
      : tone === 'warning'
        ? 'bg-amber-500 dark:bg-amber-400'
        : tone === 'danger'
          ? 'bg-rose-500 dark:bg-rose-400'
          : 'bg-zinc-400';
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0" aria-hidden="true">
      {pulse && (
        <span className={clsx('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', color)} />
      )}
      <span className={clsx('relative inline-flex h-2 w-2 rounded-full', color)} />
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Card primitives                                                     */
/* ------------------------------------------------------------------ */

export function Card({
  hover = false,
  className,
  children,
}: {
  hover?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={clsx(
        'rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60',
        hover && 'transition-all duration-200 hover:-translate-y-px hover:border-zinc-300 hover:shadow-md hover:shadow-zinc-950/5 dark:hover:border-zinc-700 dark:hover:shadow-black/20',
        className
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  icon,
  title,
  count,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  count?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        'flex h-12 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 dark:border-zinc-800',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {icon && <span className="shrink-0 text-zinc-400">{icon}</span>}
        <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{title}</h2>
        {count !== undefined && (
          <span className="data-mono shrink-0 text-zinc-400">{count}</span>
        )}
      </div>
      {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
    </div>
  );
}

export function SectionLabel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={clsx('micro-label', className)}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon,
  title,
  hint,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('flex flex-col items-center justify-center gap-3 px-6 py-12 text-center', className)}>
      {icon && (
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
          {icon}
        </span>
      )}
      <div className="space-y-1">
        <div className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{title}</div>
        {hint && (
          <p className="mx-auto max-w-64 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{hint}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Skeleton                                                            */
/* ------------------------------------------------------------------ */

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-800', className)} />;
}

/* ------------------------------------------------------------------ */
/* Meter — thin progress bar                                           */
/* ------------------------------------------------------------------ */

export function Meter({
  value,
  tone = 'accent',
  className,
}: {
  value: number;
  tone?: 'accent' | 'warning' | 'danger' | 'neutral';
  className?: string;
}) {
  const fill =
    tone === 'accent'
      ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
      : tone === 'warning'
        ? 'bg-amber-500'
        : tone === 'danger'
          ? 'bg-rose-500'
          : 'bg-zinc-400';
  return (
    <div
      className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800', className)}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={clsx('h-full rounded-full transition-[width] duration-300', fill)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Segmented control                                                   */
/* ------------------------------------------------------------------ */

export interface SegmentedItem<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  items: Array<SegmentedItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={clsx('inline-flex items-center gap-0.5 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800/70', className)}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={clsx(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70',
              active
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100'
            )}
          >
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form field wrapper                                                  */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  hint,
  htmlFor,
  className,
  children,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={clsx('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">{hint}</p>}
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 transition-[border-color,box-shadow] duration-150 hover:border-zinc-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-emerald-400';

/* ------------------------------------------------------------------ */
/* Divider                                                             */
/* ------------------------------------------------------------------ */

export function Divider({ className }: { className?: string }) {
  return <div className={clsx('h-px w-full bg-zinc-200 dark:bg-zinc-800', className)} aria-hidden="true" />;
}
