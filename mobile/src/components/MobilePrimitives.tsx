import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowLeft, AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { StatusTone } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';

export const StatusPill: React.FC<{
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}> = ({ label, tone = 'info', dot = false, className = '' }) => {
  const styles: Record<StatusTone, string> = {
    info: 'bg-blue-50/90 text-blue-700 border-blue-200/70 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800/60',
    success:
      'bg-emerald-50/90 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60',
    warning:
      'bg-amber-50/95 text-amber-800 border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60',
    danger:
      'bg-rose-50/95 text-rose-700 border-rose-200/80 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/60',
    neutral:
      'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-slate-800/90 dark:text-slate-300 dark:border-slate-700',
  };

  const dotColors: Record<StatusTone, string> = {
    info: 'bg-blue-500',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    neutral: 'bg-slate-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap tracking-tight ${styles[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotColors[tone]}`} />}
      {label}
    </span>
  );
};

export const MobileButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'navy' | 'secondary' | 'outline' | 'danger' | 'ghost';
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
    primary:
      'bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white shadow-[0_6px_18px_-4px_rgba(29,78,216,0.48)] active:scale-[0.97]',
    navy:
      'bg-gradient-to-r from-[#0B1B38] to-[#17356E] text-white shadow-[0_6px_18px_-4px_rgba(11,27,56,0.45)] active:scale-[0.97]',
    secondary:
      'bg-blue-50 text-primary border border-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900/60 active:scale-[0.97]',
    outline:
      'bg-surface text-foreground border border-border active:bg-surface-2 active:scale-[0.97]',
    danger:
      'bg-gradient-to-r from-rose-600 to-rose-500 text-white shadow-[0_6px_16px_-4px_rgba(225,29,72,0.4)] active:scale-[0.97]',
    ghost:
      'bg-transparent text-muted hover:text-foreground active:bg-surface-2',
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
      className={`inline-flex items-center justify-center gap-2 font-bold transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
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
    role={onClick ? 'button' : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={
      onClick
        ? (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              tapHaptic();
              onClick();
            }
          }
        : undefined
    }
    onClick={
      onClick
        ? () => {
            tapHaptic();
            onClick();
          }
        : undefined
    }
    className={`rounded-2xl bg-surface border border-border/80 card-elevated ${
      onClick
        ? 'card-interactive hover:border-primary/30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
        : ''
    } ${className}`}
  >
    {children}
  </div>
);

export const SectionHeading: React.FC<{
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, subtitle, actionLabel, onAction }) => (
  <div className="flex items-end justify-between gap-2 px-0.5">
    <div className="min-w-0">
      <h2 className="font-heading font-extrabold text-[15px] text-foreground tracking-tight leading-snug">
        {title}
      </h2>
      {subtitle && <p className="text-[11px] text-muted mt-0.5">{subtitle}</p>}
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={() => {
          tapHaptic();
          onAction();
        }}
        className="text-xs font-bold text-primary active:opacity-70 cursor-pointer py-1 shrink-0"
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
  variant?: 'surface' | 'navy';
}> = ({ title, subtitle, onBack, rightSlot, variant = 'surface' }) => {
  const isNavy = variant === 'navy';
  return (
    <header
      className={`sticky top-0 z-30 safe-top ${
        isNavy
          ? 'hero-navy-mesh text-white shadow-sm'
          : 'bg-surface/92 backdrop-blur-lg border-b border-border/80 text-foreground'
      }`}
    >
      <div className="h-14 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              tapHaptic();
              onBack();
            }}
            aria-label="Go back"
            className={`h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
              isNavy
                ? 'bg-white/10 text-white active:bg-white/20'
                : 'text-foreground active:bg-surface-2'
            }`}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-heading font-extrabold text-[16px] truncate leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p
                className={`text-[11px] truncate ${
                  isNavy ? 'text-blue-200/85' : 'text-muted'
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    </header>
  );
};

/**
 * GPU-friendly collapsing large-title header for mobile tab screens.
 * Smoothly transitions from large editorial title into a compact sticky bar on scroll.
 */
export const CollapsingTitle: React.FC<{
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  stickyTopClass?: string;
}> = ({ title, subtitle, rightSlot, stickyTopClass = 'top-14' }) => {
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);
  const scrollY = useMotionValue(0);
  const [collapsed, setCollapsed] = useState(false);

  const largeOpacity = useTransform(scrollY, [0, 48], [1, 0]);
  const largeY = useTransform(scrollY, [0, 48], [0, -10]);
  const compactOpacity = useTransform(scrollY, [28, 56], [0, 1]);
  const compactY = useTransform(scrollY, [28, 56], [-6, 0]);

  useEffect(() => {
    let rafId = 0;
    const innerEl = document.querySelector('#mobile-viewport-root > div') as HTMLElement | null;

    const readScroll = () => {
      rafId = 0;
      const y = Math.max(window.scrollY || 0, innerEl?.scrollTop || 0);
      scrollY.set(y);
      setCollapsed((prev) => {
        const next = y >= 48;
        return prev === next ? prev : next;
      });
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(readScroll);
    };

    readScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    innerEl?.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      innerEl?.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [scrollY]);

  return (
    <>
      {/* Compact Sticky Collapsed Bar (zero layout shift & zero horizontal overflow) */}
      <motion.div
        aria-hidden={!collapsed}
        style={
          prefersReduced
            ? { opacity: collapsed ? 1 : 0 }
            : { opacity: compactOpacity, y: compactY }
        }
        className={`sticky ${stickyTopClass} z-20 -mx-4 h-0 overflow-visible ${
          collapsed ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="h-11 px-4 bg-surface/94 dark:bg-[#0F1B31]/94 backdrop-blur-md border-b border-border/80 flex items-center justify-between gap-2 shadow-xs">
          <p className="font-heading font-extrabold text-sm text-foreground truncate">{title}</p>
          {rightSlot && <div className="shrink-0 scale-90 origin-right">{rightSlot}</div>}
        </div>
      </motion.div>

      {/* Large Top-of-Screen Title */}
      <motion.div
        style={
          prefersReduced
            ? { opacity: collapsed ? 0 : 1 }
            : { opacity: largeOpacity, y: largeY }
        }
        className="flex items-center justify-between gap-2 will-change-transform"
      >
        <div className="min-w-0">
          <h1 className="font-heading font-extrabold text-xl text-foreground tracking-tight truncate">
            {title}
          </h1>
          {subtitle && <p className="text-xs text-muted mt-0.5 truncate">{subtitle}</p>}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </motion.div>
    </>
  );
};

export const BottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => (
  <AnimatePresence>
    {open && (
      <motion.div
        data-bottom-sheet-open="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[3px]"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.85 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.35 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 95 || info.velocity.y > 500) {
              onClose();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[430px] max-h-[89dvh] bg-surface rounded-t-[28px] border-t border-border/80 shadow-2xl flex flex-col overflow-hidden safe-bottom"
        >
          <div className="pt-3 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing">
            <div className="h-1.5 w-11 rounded-full bg-slate-300/90 dark:bg-slate-700" />
          </div>
          <div className="px-5 py-3 border-b border-border/70 flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="font-heading font-extrabold text-base text-foreground leading-snug">
                {title}
              </h3>
              {subtitle && <p className="text-xs text-muted mt-0.5 leading-snug">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="h-9 w-9 rounded-full bg-surface-2 text-muted inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-5 overflow-y-auto flex-1">{children}</div>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

export const MobileLoading: React.FC<{ label?: string; cards?: number }> = ({
  label = 'Loading...',
  cards = 3,
}) => (
  <div className="py-4 space-y-3">
    {Array.from({ length: cards }).map((_, i) => (
      <div
        key={i}
        className="rounded-2xl bg-surface border border-border/70 p-4 space-y-3 card-elevated"
      >
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl skeleton-shimmer shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/3 rounded-lg skeleton-shimmer" />
            <div className="h-2.5 w-1/2 rounded-lg skeleton-shimmer" />
          </div>
        </div>
        <div className="h-2.5 w-full rounded-lg skeleton-shimmer" />
      </div>
    ))}
    <p className="text-[11px] font-medium text-muted text-center pt-1">{label}</p>
  </div>
);

export const MobileEmpty: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.97 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: 0.25 }}
    className="py-10 px-6 rounded-3xl bg-surface border border-dashed border-border flex flex-col items-center justify-center text-center gap-2.5"
  >
    <div className="h-14 w-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center">
      {icon}
    </div>
    <p className="font-heading font-extrabold text-[15px] text-foreground mt-1">{title}</p>
    <p className="text-xs text-muted max-w-[260px] leading-relaxed">{description}</p>
    {action && <div className="pt-2 w-full max-w-[240px]">{action}</div>}
  </motion.div>
);

export const MobileError: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => (
  <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 text-center space-y-3">
    <div className="flex items-center justify-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-bold">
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
