import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useMotionValue, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowLeft, AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { StatusTone } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { SPRING_SHEET, DURATION, EASE_SMOOTH } from '../utils/motion';
import { GovServeRibbonAccent, ShakeOnError } from './MotionPrimitives';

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
      'bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#1D4ED8] text-white border border-blue-300/35 shadow-[0_10px_24px_-6px_rgba(29,78,216,0.52),inset_0_1px_0_rgba(255,255,255,0.35)] active:scale-[0.97]',
    navy:
      'bg-gradient-to-r from-[#0B1B38] via-[#132C59] to-[#1D4ED8] text-white border border-blue-400/30 shadow-[0_10px_24px_-6px_rgba(11,27,56,0.5),inset_0_1px_0_rgba(191,219,254,0.28)] active:scale-[0.97]',
    secondary:
      'glass-tile text-[#1D4ED8] dark:text-sky-200 hover:border-blue-400/60 active:scale-[0.97]',
    outline:
      'glass-tile text-foreground hover:border-blue-400/60 active:scale-[0.97]',
    danger:
      'bg-gradient-to-r from-rose-600 to-rose-500 text-white border border-rose-300/30 shadow-[0_8px_20px_-6px_rgba(225,29,72,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] active:scale-[0.97]',
    ghost:
      'bg-transparent text-muted hover:text-foreground hover:bg-blue-500/8 active:bg-blue-500/12',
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
        playSound('buttonPress', { fromUserGesture: true });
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
              playSound('buttonPress', { fromUserGesture: true });
              onClick();
            }
          }
        : undefined
    }
    onClick={
      onClick
        ? () => {
            tapHaptic();
            playSound('buttonPress', { fromUserGesture: true });
            onClick();
          }
        : undefined
    }
    className={`rounded-[22px] glass-surface ${
      onClick
        ? 'glass-sheen card-interactive hover:border-blue-400/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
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
  showWave?: boolean;
}> = ({ title, subtitle, onBack, rightSlot, showWave = true }) => {
  return (
    <header
      className={`sticky top-0 z-30 shrink-0 relative overflow-hidden hero-navy-mesh text-white pt-[calc(var(--app-safe-top)+6px)] ${
        showWave ? 'pb-6' : 'pb-2.5'
      } px-3.5 rounded-b-[26px] shadow-[0_14px_34px_-12px_rgba(8,20,52,0.54)] border-b border-blue-400/25`}
    >
      {/* Subtle Living Royal Aurora Glow Orbs */}
      <div
        aria-hidden="true"
        className="hero-orb-sky pointer-events-none absolute -top-12 -right-8 h-32 w-32 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.36)_0%,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="hero-orb-gold pointer-events-none absolute -bottom-10 -left-8 h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.24)_0%,transparent_72%)]"
      />
      <div className="relative z-10 min-h-[42px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              tapHaptic();
              onBack();
            }}
            aria-label="Go back"
            className="h-9.5 w-9.5 rounded-xl bg-white/16 border border-white/24 text-white inline-flex items-center justify-center shrink-0 cursor-pointer active:bg-white/26 active:scale-95 transition-all"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-heading font-extrabold text-[15.5px] text-white truncate leading-tight tracking-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[10.5px] text-sky-200/88 font-medium truncate leading-snug">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
      {showWave ? (
        <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-5.5 opacity-95" />
      ) : (
        <div
          aria-hidden="true"
          className="h-[2.5px] absolute inset-x-0 bottom-0 prestige-trim-flow opacity-90"
        />
      )}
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
}> = ({ title, subtitle, rightSlot, stickyTopClass = 'top-[72px]' }) => {
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);
  const scrollY = useMotionValue(0);
  const [collapsed, setCollapsed] = useState(false);
  const collapsedRef = useRef(false);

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
      const clampedY = y > 64 ? 64 : y;
      if (scrollY.get() !== clampedY) {
        scrollY.set(clampedY);
      }
      const next = y >= 48;
      if (next !== collapsedRef.current) {
        collapsedRef.current = next;
        setCollapsed(next);
      }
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
        <div className="h-11 px-4 bg-[#F4F8FF]/96 dark:bg-[#08152E]/96 border-b border-blue-200/60 dark:border-blue-400/22 shadow-[0_6px_16px_-10px_rgba(11,27,56,0.24)] flex items-center justify-between gap-2">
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
}> = ({ open, onClose, title, subtitle, children }) => {
  const prefersReduced = useReducedMotion();
  const wasOpenRef = React.useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      playSound('modalOpen');
    }
    wasOpenRef.current = open;
  }, [open]);

  const portalTarget =
    typeof document !== 'undefined'
      ? document.getElementById('mobile-viewport-root') || document.body
      : null;

  const sheetContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          data-bottom-sheet-open="true"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0 : 0.2 }}
          className="fixed inset-0 z-[120] [container-type:size] flex items-end justify-center bg-slate-950/60 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.div
            initial={prefersReduced ? false : { y: '100%', scale: 0.98, opacity: 0.9 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : {
                    y: '100%',
                    scale: 0.97,
                    opacity: 0.72,
                    transition: { duration: DURATION.modalClose, ease: EASE_SMOOTH },
                  }
            }
            transition={prefersReduced ? { duration: 0 } : SPRING_SHEET}
            drag={prefersReduced ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 95 || info.velocity.y > 500) {
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] max-h-[calc(100%-var(--app-safe-top,0px)-8px)] glass-hero-card rounded-t-[26px] flex flex-col overflow-hidden"
          >
            <div className="h-[3px] w-full bg-gradient-to-r from-[#1D4ED8] via-[#60A5FA] to-[#1D4ED8] shrink-0" />
            <div className="pt-[clamp(6px,1.2cqh,10px)] pb-0.5 flex justify-center shrink-0 cursor-grab active:cursor-grabbing">
              <div className="h-1 w-10 rounded-full bg-blue-300/60 dark:bg-blue-400/30" />
            </div>
            <div className="px-4 sm:px-5 py-[clamp(7px,1.3cqh,11px)] border-b border-blue-200/45 dark:border-blue-400/15 flex items-start justify-between gap-2.5 shrink-0">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-[clamp(14px,2.2cqh,16px)] text-foreground leading-snug">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-[clamp(10.5px,1.6cqh,12px)] text-muted mt-0.5 leading-snug">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="h-8 w-8 rounded-full glass-tile text-muted hover:text-foreground inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-4 sm:px-5 pt-[clamp(10px,1.8cqh,16px)] pb-[calc(clamp(12px,2cqh,20px)+var(--app-safe-bottom,0px))] overflow-y-auto no-scrollbar flex-1">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return portalTarget ? createPortal(sheetContent, portalTarget) : sheetContent;
};

export const MobileLoading: React.FC<{ label?: string; cards?: number }> = ({
  label = 'Loading...',
  cards = 3,
}) => (
  <div className="py-4 space-y-3">
    {Array.from({ length: cards }).map((_, i) => (
      <div
        key={i}
        className="rounded-[22px] glass-surface p-4 space-y-3"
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
    className="py-10 px-6 rounded-[26px] glass-surface border border-dashed border-blue-300/65 dark:border-blue-400/30 flex flex-col items-center justify-center text-center gap-2.5"
  >
    <div className="h-14 w-14 rounded-2xl glass-tile text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center">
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
  <ShakeOnError triggerKey={message}>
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
  </ShakeOnError>
);
