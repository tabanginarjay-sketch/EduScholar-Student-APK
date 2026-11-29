import React from 'react';
import { ArrowLeft, AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import type { StatusTone } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';

export const StatusPill: React.FC<{
  label: string;
  tone?: StatusTone;
  className?: string;
}> = ({ label, tone = 'info', className = '' }) => {
  const styles: Record<StatusTone, string> = {
    info: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
    success:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
    warning:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    danger:
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    neutral:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${styles[tone]} ${className}`}
    >
      {label}
    </span>
  );
};

export const MobileButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
    size?: 'sm' | 'md' | 'lg';
    loading?: boolean;
  }
> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  onClick,
  disabled,
  ...rest
}) => {
  const variants = {
    primary: 'bg-primary text-white active:scale-[0.98] shadow-xs',
    secondary:
      'bg-blue-50 text-primary dark:bg-blue-950/60 dark:text-blue-300 active:scale-[0.98]',
    outline: 'bg-surface text-foreground border border-border active:scale-[0.98]',
    danger: 'bg-rose-600 text-white active:scale-[0.98]',
    ghost: 'bg-transparent text-muted hover:text-foreground active:bg-slate-100 dark:active:bg-slate-800',
  };

  const sizes = {
    sm: 'min-h-[38px] px-3.5 text-xs rounded-xl',
    md: 'min-h-[46px] px-4 text-sm rounded-2xl',
    lg: 'min-h-[52px] px-5 text-sm rounded-2xl',
  };

  return (
    <button
      {...rest}
      disabled={disabled || loading}
      onClick={(e) => {
        tapHaptic();
        onClick?.(e);
      }}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
};

export const MobileCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => (
  <div
    onClick={
      onClick
        ? () => {
            tapHaptic();
            onClick();
          }
        : undefined
    }
    className={`rounded-2xl bg-surface border border-border/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
      onClick ? 'active:scale-[0.99] transition-transform cursor-pointer' : ''
    } ${className}`}
  >
    {children}
  </div>
);

export const SectionHeading: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, actionLabel, onAction }) => (
  <div className="flex items-center justify-between gap-2 px-0.5">
    <h2 className="font-heading font-bold text-sm text-foreground tracking-tight">{title}</h2>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={() => {
          tapHaptic();
          onAction();
        }}
        className="text-xs font-semibold text-primary active:opacity-70 cursor-pointer py-1"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const SubScreenHeader: React.FC<{
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}> = ({ title, subtitle, onBack, rightSlot }) => (
  <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-border/80 safe-top">
    <div className="h-14 px-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => {
            tapHaptic();
            onBack();
          }}
          aria-label="Go back"
          className="h-10 w-10 rounded-xl inline-flex items-center justify-center text-foreground active:bg-slate-100 dark:active:bg-slate-800 shrink-0 cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="font-heading font-bold text-base text-foreground truncate leading-tight">
            {title}
          </h1>
          {subtitle && <p className="text-[11px] text-muted truncate">{subtitle}</p>}
        </div>
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  </header>
);

export const BottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] max-h-[88dvh] bg-surface rounded-t-3xl border-t border-border shadow-2xl flex flex-col overflow-hidden safe-bottom"
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <div className="px-5 py-3 border-b border-border/70 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-heading font-bold text-base text-foreground leading-snug">
              {title}
            </h3>
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800 text-muted inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const MobileLoading: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div className="py-14 flex flex-col items-center justify-center gap-3 text-center">
    <Loader2 className="h-6 w-6 text-primary animate-spin" />
    <p className="text-xs font-medium text-muted">{label}</p>
  </div>
);

export const MobileEmpty: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="py-12 px-6 flex flex-col items-center justify-center text-center gap-2.5">
    <div className="h-12 w-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-muted flex items-center justify-center">
      {icon}
    </div>
    <p className="font-heading font-bold text-sm text-foreground">{title}</p>
    <p className="text-xs text-muted max-w-[260px] leading-relaxed">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const MobileError: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => (
  <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-center space-y-3">
    <div className="flex items-center justify-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-semibold">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <MobileButton variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw className="h-3.5 w-3.5" /> Try Again
      </MobileButton>
    )}
  </div>
);
