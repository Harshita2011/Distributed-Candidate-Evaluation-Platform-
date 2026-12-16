import type {
  ButtonHTMLAttributes,
  ChangeEvent,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';
import { useEffect, useState } from 'react';
import type {
  AsyncState,
  ButtonSize,
  ButtonVariant,
  MetricCardProps,
  NavItem,
  QuestionPaletteItem,
  StatusTone,
} from './types';
import { cn } from './utils';

// ==========================================
// TONES & STYLES
// ==========================================

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] active:opacity-95 shadow-sm border border-transparent',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-heading)] border border-[var(--color-border)] hover:bg-[var(--color-surface-2)] active:opacity-95',
  accent:
    'bg-[var(--color-accent)] text-[var(--color-heading)] font-semibold hover:opacity-90 active:opacity-95 shadow-sm border border-transparent',
  outline:
    'bg-transparent text-[var(--color-primary)] border border-[var(--color-primary)] hover:bg-[var(--color-surface-2)] active:opacity-95',
  ghost:
    'bg-transparent text-[var(--color-body)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-heading)] border border-transparent',
  danger:
    'bg-[var(--color-danger)] text-white hover:opacity-90 active:opacity-95 shadow-sm border border-transparent',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'px-5 py-2.5 text-base rounded-xl gap-2.5',
};

const badgeTones: Record<StatusTone, string> = {
  neutral: 'bg-[var(--color-surface-2)] text-[var(--color-muted)] border-[var(--color-border)]',
  info: 'bg-[#EBF2F7] text-[#2C5D7D] border-[#D1E3EF]',
  success: 'bg-[#EAF2ED] text-[#2E5E42] border-[#CDE1D4]',
  warning: 'bg-[#F9F2E7] text-[#8C5D1F] border-[#EEDCBE]',
  danger: 'bg-[#F9ECEB] text-[#933D35] border-[#EFCFCB]',
};

const alertTones: Record<StatusTone, { container: string; icon: string }> = {
  neutral: {
    container: 'bg-[var(--color-surface-2)] text-[var(--color-body)] border-[var(--color-border)]',
    icon: 'text-[var(--color-muted)]',
  },
  info: {
    container: 'bg-[#EBF2F7] text-[#1E435B] border-[#C7DEED]',
    icon: 'text-[#2C5D7D]',
  },
  success: {
    container: 'bg-[#EAF2ED] text-[#224732] border-[#C1DAC9]',
    icon: 'text-[#2E5E42]',
  },
  warning: {
    container: 'bg-[#F9F2E7] text-[#6E4613] border-[#E6CEAA]',
    icon: 'text-[#8C5D1F]',
  },
  danger: {
    container: 'bg-[#F9ECEB] text-[#782D26] border-[#E8BFBB]',
    icon: 'text-[#933D35]',
  },
};

// ==========================================
// 1. AppShell
// ==========================================
export function AppShell({
  title,
  subtitle,
  actions,
  fullScreen = false,
  children,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  fullScreen?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-body)]">
      <main
        className={cn(
          'min-h-screen px-4 py-8 sm:px-6 lg:px-8',
          fullScreen ? 'w-full' : 'mx-auto max-w-7xl',
        )}
      >
        {title ? (
          <header className="mb-8 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 p-6 shadow-sm backdrop-blur sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-primary)]">
                  Zetheta Platform
                </p>
                <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--color-heading)] sm:text-3xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--color-muted)]">
                    {subtitle}
                  </p>
                ) : null}
              </div>
              {actions ? <div className="flex items-center gap-3">{actions}</div> : null}
            </div>
          </header>
        ) : null}
        {children}
      </main>
    </div>
  );
}

// ==========================================
// 2. NavigationBar
// ==========================================
export function NavigationBar({
  brandName = 'Zetheta',
  tagline = 'Distributed Evaluation',
  items = [],
  userMenu,
}: {
  brandName?: string;
  tagline?: string;
  items?: NavItem[];
  userMenu?: ReactNode;
}) {
  return (
    <nav className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white shadow-sm font-semibold">
            Z
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-[var(--color-heading)]">
              {brandName}
            </span>
            {tagline ? (
              <span className="hidden text-xs text-[var(--color-muted)] sm:inline-block sm:ml-2 pl-2 border-l border-[var(--color-border)]">
                {tagline}
              </span>
            ) : null}
          </div>
        </div>

        {items.length > 0 ? (
          <div className="hidden md:flex items-center gap-1">
            {items.map((item) => (
              <button
                key={item.id}
                onClick={item.onClick}
                className={cn(
                  'px-3.5 py-1.5 text-sm font-medium rounded-lg transition-colors',
                  item.active
                    ? 'bg-[var(--color-surface-2)] text-[var(--color-primary)] font-semibold'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-heading)] hover:bg-[var(--color-surface-2)]/60',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        {userMenu ? <div className="flex items-center gap-3">{userMenu}</div> : null}
      </div>
    </nav>
  );
}

// ==========================================
// 3. Sidebar
// ==========================================
export function Sidebar({
  items,
  activeId,
  onSelect,
  collapsed = false,
  onToggleCollapse,
}: {
  items: NavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  return (
    <aside
      className={cn(
        'transition-all duration-200 border-r border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col justify-between p-4',
        collapsed ? 'w-20' : 'w-64',
      )}
    >
      <div className="space-y-1.5">
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left',
                isActive
                  ? 'bg-[var(--color-surface-2)] text-[var(--color-primary)] font-semibold shadow-xs'
                  : 'text-[var(--color-body)] hover:bg-[var(--color-surface-2)]/70 hover:text-[var(--color-heading)]',
              )}
            >
              {item.icon ? <span className="text-lg shrink-0">{item.icon}</span> : null}
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
              {!collapsed && item.badge !== undefined ? (
                <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-[var(--color-border)] text-[var(--color-heading)]">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {onToggleCollapse ? (
        <button
          onClick={onToggleCollapse}
          className="mt-6 flex items-center justify-center py-2 px-3 text-xs text-[var(--color-muted)] hover:text-[var(--color-heading)] rounded-lg hover:bg-[var(--color-surface-2)]"
        >
          {collapsed ? '→' : '← Collapse'}
        </button>
      ) : null}
    </aside>
  );
}

// ==========================================
// 4. Button
// ==========================================
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all duration-150 select-none cursor-pointer',
        'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <svg
          className="h-4 w-4 animate-spin shrink-0 text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
          />
        </svg>
      ) : null}
      <span>{children}</span>
    </button>
  );
}

// ==========================================
// 5. Input
// ==========================================
export function Input({
  label,
  error,
  helperText,
  className,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  helperText?: string;
}) {
  const inputId = id || props.name;
  return (
    <div className="w-full space-y-1.5">
      {label ? (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold tracking-wide text-[var(--color-heading)]"
        >
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        className={cn(
          'w-full rounded-xl border bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-heading)] placeholder:text-[var(--color-muted)]',
          'transition-all duration-150',
          'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:border-[var(--color-primary)]',
          error
            ? 'border-[var(--color-danger)] focus-visible:ring-[var(--color-danger)]'
            : 'border-[var(--color-border)] hover:border-[var(--color-border-subtle)]',
          'disabled:bg-[var(--color-surface-2)] disabled:cursor-not-allowed disabled:opacity-60',
          className,
        )}
        {...props}
      />
      {error ? (
        <p className="text-xs font-medium text-[var(--color-danger)]">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[var(--color-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}

// ==========================================
// 6. PasswordInput
// ==========================================
export function PasswordInput({
  label,
  error,
  helperText,
  className,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  helperText?: string;
}) {
  const [show, setShow] = useState(false);
  const inputId = id || props.name;

  return (
    <div className="w-full space-y-1.5">
      {label ? (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold tracking-wide text-[var(--color-heading)]"
        >
          {label}
        </label>
      ) : null}
      <div className="relative">
        <input
          id={inputId}
          type={show ? 'text' : 'password'}
          className={cn(
            'w-full rounded-xl border bg-[var(--color-surface)] pl-3.5 pr-10 py-2.5 text-sm text-[var(--color-heading)] placeholder:text-[var(--color-muted)]',
            'transition-all duration-150',
            'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:border-[var(--color-primary)]',
            error
              ? 'border-[var(--color-danger)] focus-visible:ring-[var(--color-danger)]'
              : 'border-[var(--color-border)] hover:border-[var(--color-border-subtle)]',
            'disabled:bg-[var(--color-surface-2)] disabled:cursor-not-allowed disabled:opacity-60',
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow(!show)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)] hover:text-[var(--color-heading)] p-1 rounded-md transition-colors"
        >
          {show ? (
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
              />
            </svg>
          ) : (
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
              />
            </svg>
          )}
        </button>
      </div>
      {error ? (
        <p className="text-xs font-medium text-[var(--color-danger)]">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[var(--color-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}

// ==========================================
// 7. Select
// ==========================================
export function Select({
  label,
  error,
  helperText,
  className,
  id,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  helperText?: string;
}) {
  const selectId = id || props.name;
  return (
    <div className="w-full space-y-1.5">
      {label ? (
        <label
          htmlFor={selectId}
          className="block text-xs font-semibold tracking-wide text-[var(--color-heading)]"
        >
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        className={cn(
          'w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-heading)]',
          'transition-all duration-150',
          'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:border-[var(--color-primary)]',
          'disabled:bg-[var(--color-surface-2)] disabled:cursor-not-allowed disabled:opacity-60',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p className="text-xs font-medium text-[var(--color-danger)]">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[var(--color-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}

// ==========================================
// 8. Card
// ==========================================
export function Card({
  className,
  header,
  footer,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-xs transition-shadow',
        className,
      )}
      {...props}
    >
      {header ? (
        <div className="mb-4 pb-3 border-b border-[var(--color-border-subtle)]">{header}</div>
      ) : null}
      {children}
      {footer ? (
        <div className="mt-4 pt-3 border-t border-[var(--color-border-subtle)]">{footer}</div>
      ) : null}
    </section>
  );
}

// ==========================================
// 9. Badge
// ==========================================
export function Badge({
  tone = 'neutral',
  size = 'md',
  className,
  children,
}: {
  tone?: StatusTone;
  size?: 'sm' | 'md';
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap font-semibold rounded-full border',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

// ==========================================
// 10. Modal
// ==========================================
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'modal-title' : undefined}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        className={cn(
          'relative w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-xl sm:p-7 z-10',
          maxWidth,
        )}
      >
        <div className="flex items-start justify-between">
          <div>
            {title ? (
              <h2
                id="modal-title"
                className="text-lg font-bold tracking-tight text-[var(--color-heading)]"
              >
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-1 text-xs text-[var(--color-muted)]">{description}</p>
            ) : null}
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="text-[var(--color-muted)] hover:text-[var(--color-heading)] p-1 rounded-lg hover:bg-[var(--color-surface-2)] transition-colors"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="mt-4">{children}</div>

        {footer ? (
          <div className="mt-6 flex items-center justify-end gap-3 border-t border-[var(--color-border-subtle)] pt-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ==========================================
// 11. Alert
// ==========================================
export function Alert({
  tone = 'info',
  title,
  onDismiss,
  children,
}: {
  tone?: StatusTone;
  title?: string;
  onDismiss?: () => void;
  children: ReactNode;
}) {
  const current = alertTones[tone];
  return (
    <div
      role="status"
      className={cn(
        'relative rounded-xl border p-4 text-sm flex items-start gap-3 shadow-xs',
        current.container,
      )}
    >
      <div className={cn('shrink-0 mt-0.5', current.icon)}>
        <svg
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>
      <div className="flex-1">
        {title ? <p className="font-semibold text-xs tracking-wide uppercase mb-1">{title}</p> : null}
        <div className="leading-relaxed">{children}</div>
      </div>
      {onDismiss ? (
        <button
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="shrink-0 p-1 rounded-md opacity-70 hover:opacity-100 transition-opacity"
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}

// ==========================================
// 12. Toast
// ==========================================
export function Toast({
  message,
  tone = 'neutral',
  onClose,
}: {
  message: string;
  tone?: StatusTone;
  onClose?: () => void;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg transition-all',
        alertTones[tone].container,
      )}
    >
      <span>{message}</span>
      {onClose ? (
        <button onClick={onClose} className="p-0.5 opacity-70 hover:opacity-100" aria-label="Close">
          ✕
        </button>
      ) : null}
    </div>
  );
}

// ==========================================
// 13. Skeleton
// ==========================================
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-xl bg-[var(--color-surface-2)]', className)}
    />
  );
}

// ==========================================
// 14. EmptyState
// ==========================================
export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/70 px-6 py-12 text-center">
      {icon ? (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-surface-2)] text-[var(--color-primary)]">
          {icon}
        </div>
      ) : (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-surface-2)] text-[var(--color-muted)]">
          <svg
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
            />
          </svg>
        </div>
      )}
      <h3 className="text-base font-semibold text-[var(--color-heading)]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-[var(--color-muted)]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

// ==========================================
// 15. LoadingIndicator
// ==========================================
export function LoadingIndicator({
  text = 'Loading...',
  size = 'md',
}: {
  text?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const spinnerSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-2.5 py-6 text-[var(--color-muted)]"
    >
      <svg
        className={cn('animate-spin text-[var(--color-primary)]', spinnerSize)}
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
        />
      </svg>
      {text ? <span className="text-xs font-medium tracking-wide">{text}</span> : null}
    </div>
  );
}

// ==========================================
// 16. ProgressBar
// ==========================================
export function ProgressBar({
  value,
  max = 100,
  label,
  showPercentage = true,
  className,
}: {
  value: number;
  max?: number;
  label?: string;
  showPercentage?: boolean;
  className?: string;
}) {
  const percentage = Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  return (
    <div className={cn('w-full space-y-1.5', className)}>
      {label || showPercentage ? (
        <div className="flex items-center justify-between text-xs font-medium text-[var(--color-muted)]">
          {label ? <span>{label}</span> : <span />}
          {showPercentage ? <span>{percentage}%</span> : null}
        </div>
      ) : null}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-2)]">
        <div
          className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

// ==========================================
// 17. StatusIndicator
// ==========================================
export function StatusIndicator({
  status,
  label,
}: {
  status: 'online' | 'offline' | 'pending';
  label?: string;
}) {
  const dotColor =
    status === 'online'
      ? 'bg-[var(--color-success)]'
      : status === 'offline'
        ? 'bg-[var(--color-danger)]'
        : 'bg-[var(--color-warning)]';

  const defaultLabel =
    status === 'online' ? 'Live' : status === 'offline' ? 'Offline' : 'Connecting';

  return (
    <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-heading)]">
      <span className="relative flex h-2.5 w-2.5">
        {status === 'online' ? (
          <span
            className={cn(
              'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75',
              dotColor,
            )}
          />
        ) : null}
        <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', dotColor)} />
      </span>
      <span>{label || defaultLabel}</span>
    </div>
  );
}

// ==========================================
// 18. Table
// ==========================================
export function Table({
  headers,
  children,
  className,
}: {
  headers: string[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'w-full overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs',
        className,
      )}
    >
      <table className="w-full text-left text-sm">
        <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-2)] text-xs font-semibold uppercase tracking-wider text-[var(--color-heading)]">
          <tr>
            {headers.map((h, index) => (
              <th key={index} scope="col" className="px-4 py-3.5 first:pl-6 last:pr-6">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border-subtle)] text-[var(--color-body)]">
          {children}
        </tbody>
      </table>
    </div>
  );
}

// ==========================================
// 19. Pagination
// ==========================================
export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
}: {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
}) {
  if (totalPages <= 1 && !totalItems) return null;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between py-3 px-2">
      {totalItems !== undefined && pageSize !== undefined ? (
        <p className="text-xs text-[var(--color-muted)]">
          Showing <span className="font-semibold text-[var(--color-heading)]">{(currentPage - 1) * pageSize + 1}</span> to{' '}
          <span className="font-semibold text-[var(--color-heading)]">
            {Math.min(currentPage * pageSize, totalItems)}
          </span>{' '}
          of <span className="font-semibold text-[var(--color-heading)]">{totalItems}</span> entries
        </p>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-1.5 self-end sm:self-auto">
        <Button
          variant="secondary"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
        >
          Previous
        </Button>
        <span className="px-3 text-xs font-medium text-[var(--color-muted)]">
          Page {currentPage} of {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
        >
          Next
        </Button>
      </div>
    </div>
  );
}

// ==========================================
// 20. ConfirmationDialog
// ==========================================
export function ConfirmationDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="text-sm leading-relaxed text-[var(--color-body)]">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3 border-t border-[var(--color-border-subtle)] pt-4">
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          onClick={onConfirm}
          loading={loading}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

// ==========================================
// 21. UserAvatar
// ==========================================
export function UserAvatar({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const dimension =
    size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-sm';

  return (
    <div
      aria-label={name}
      className={cn(
        'inline-flex items-center justify-center rounded-xl bg-[var(--color-accent)] font-semibold text-[var(--color-heading)] border border-[var(--color-border)] select-none',
        dimension,
      )}
    >
      {initials || 'U'}
    </div>
  );
}

// ==========================================
// 22. QuestionCard
// ==========================================
export function QuestionCard({
  questionNumber,
  questionText,
  options,
  selectedOptionId,
  onSelectOption,
}: {
  questionNumber: number;
  questionText: string;
  options: Array<{ id: string; text: string }>;
  selectedOptionId?: string;
  onSelectOption: (optionId: string) => void;
}) {
  return (
    <Card className="p-6 sm:p-8">
      <div className="mb-4 flex items-center gap-3">
        <Badge tone="info" size="md">
          Question {questionNumber}
        </Badge>
        {selectedOptionId ? (
          <span className="text-xs font-semibold text-[var(--color-success)] flex items-center gap-1">
            ✓ Answered
          </span>
        ) : (
          <span className="text-xs font-medium text-[var(--color-muted)]">Unanswered</span>
        )}
      </div>

      <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--color-heading)] leading-snug">
        {questionText}
      </h2>

      <div className="mt-6 space-y-3">
        {options.map((option) => {
          const isSelected = selectedOptionId === option.id;
          return (
            <label
              key={option.id}
              className={cn(
                'group flex items-start gap-3.5 rounded-xl border p-4 cursor-pointer transition-all duration-150',
                isSelected
                  ? 'border-[var(--color-primary)] bg-[var(--color-surface-2)] shadow-xs'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-accent)] hover:bg-[var(--color-surface-2)]/40',
              )}
            >
              <input
                type="radio"
                name={`question-${questionNumber}`}
                value={option.id}
                checked={isSelected}
                onChange={() => onSelectOption(option.id)}
                className="mt-1 h-4 w-4 border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
              />
              <div className="flex-1">
                <span
                  className={cn(
                    'text-sm leading-relaxed',
                    isSelected
                      ? 'font-semibold text-[var(--color-heading)]'
                      : 'text-[var(--color-body)] group-hover:text-[var(--color-heading)]',
                  )}
                >
                  <strong className="mr-2 text-xs uppercase tracking-wide opacity-75">
                    {option.id}.
                  </strong>
                  {option.text}
                </span>
              </div>
            </label>
          );
        })}
      </div>
    </Card>
  );
}

// ==========================================
// 23. AssessmentNavigator
// ==========================================
export function AssessmentNavigator({
  items,
  currentIndex,
  onNavigate,
}: {
  items: QuestionPaletteItem[];
  currentIndex: number;
  onNavigate: (index: number) => void;
}) {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-heading)]">
          Question Navigator
        </h3>
        <span className="text-xs text-[var(--color-muted)]">
          {items.filter((i) => i.isAnswered).length} of {items.length} answered
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-5">
        {items.map((item, idx) => {
          const isCurrent = idx === currentIndex;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(idx)}
              aria-label={`Jump to question ${item.questionNumber}${item.isAnswered ? ', answered' : ', unanswered'}`}
              className={cn(
                'flex h-10 w-full items-center justify-center rounded-xl text-xs font-bold transition-all',
                isCurrent
                  ? 'border-2 border-[var(--color-primary)] bg-[var(--color-surface-2)] text-[var(--color-heading)] shadow-xs'
                  : item.isAnswered
                    ? 'border border-[#CDE1D4] bg-[#EAF2ED] text-[#2E5E42] hover:opacity-90'
                    : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:bg-[var(--color-surface-2)]',
              )}
            >
              {item.questionNumber}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--color-border-subtle)] pt-3 text-[11px] text-[var(--color-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border border-[#CDE1D4] bg-[#EAF2ED]" />
          Answered
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)]" />
          Unanswered
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border-2 border-[var(--color-primary)]" />
          Current
        </span>
      </div>
    </div>
  );
}

// ==========================================
// 24. MetricCard
// ==========================================
export function MetricCard({
  title,
  value,
  subtitle,
  tone = 'neutral',
  percentage,
  icon,
  className,
}: MetricCardProps) {
  return (
    <Card className={cn('relative overflow-hidden p-5 sm:p-6', className)}>
      <div className="flex items-start justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
          {title}
        </p>
        {percentage !== undefined ? (
          <Badge tone={tone}>{percentage.toFixed(0)}%</Badge>
        ) : icon ? (
          <div className="text-[var(--color-muted)]">{icon}</div>
        ) : null}
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <p className="text-3xl font-extrabold tracking-tight text-[var(--color-heading)] sm:text-4xl">
          {value}
        </p>
        {subtitle ? (
          <span className="text-xs text-[var(--color-muted)] font-medium">{subtitle}</span>
        ) : null}
      </div>

      {percentage !== undefined ? (
        <div className="mt-4 h-1.5 w-full rounded-full bg-[var(--color-surface-2)]">
          <div
            className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
            style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }}
          />
        </div>
      ) : null}
    </Card>
  );
}

// ==========================================
// 25. SectionHeader
// ==========================================
export function SectionHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4',
        className,
      )}
    >
      <div>
        <h2 className="text-lg font-bold tracking-tight text-[var(--color-heading)]">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2 self-start sm:self-auto">{actions}</div> : null}
    </div>
  );
}
