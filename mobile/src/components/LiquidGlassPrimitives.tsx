import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  X,
  ArrowUpRight,
  MessageSquare,
  Compass,
  FolderLock,
  GraduationCap,
  Cpu,
  ChevronRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { tapHaptic } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { EASE_SMOOTH, SPRING_GENTLE, DURATION } from './MotionPrimitives';

/**
 * Translucent GovServe Blue Liquid Glass Card with subtle specular top edge,
 * blue ambient reflection, and interactive refraction sweep.
 */
export const LiquidGlassCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  variant?: 'surface' | 'hero' | 'urgent';
  onClick?: () => void;
  role?: string;
  ariaLabel?: string;
}> = ({
  children,
  className = '',
  variant = 'surface',
  onClick,
  role,
  ariaLabel,
}) => {
  const prefersReduced = useReducedMotion();
  const baseClass =
    variant === 'hero'
      ? 'glass-hero-card'
      : variant === 'urgent'
      ? 'bg-gradient-to-br from-amber-50/90 via-white/82 to-blue-50/70 dark:from-amber-950/40 dark:via-[#0E1E3C]/82 dark:to-[#0A1730]/86 border border-amber-300/80 dark:border-amber-700/60 shadow-[0_14px_32px_-12px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(255,255,255,0.65)]'
      : 'glass-surface';

  if (onClick) {
    return (
      <motion.div
        whileTap={prefersReduced ? undefined : { scale: 0.985 }}
        transition={SPRING_GENTLE}
        role={role || 'button'}
        aria-label={ariaLabel}
        tabIndex={0}
        onClick={() => {
          tapHaptic();
          playSound('buttonPress', { fromUserGesture: true });
          onClick();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            tapHaptic();
            playSound('buttonPress', { fromUserGesture: true });
            onClick();
          }
        }}
        className={`rounded-[24px] glass-sheen cursor-pointer transition-[border-color,box-shadow] duration-200 hover:border-blue-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${baseClass} ${className}`}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div
      aria-label={ariaLabel}
      className={`rounded-[24px] ${baseClass} ${className}`}
    >
      {children}
    </div>
  );
};

/**
 * Compact Frosted Liquid Glass Status / Context Pill
 */
export const LiquidGlassPill: React.FC<{
  children: React.ReactNode;
  tone?: 'blue' | 'gold' | 'emerald' | 'neutral';
  className?: string;
}> = ({ children, tone = 'blue', className = '' }) => {
  const tones = {
    blue: 'bg-blue-500/12 dark:bg-blue-400/15 border-blue-400/35 text-[#1D4ED8] dark:text-blue-200',
    gold: 'bg-amber-400/16 dark:bg-amber-400/15 border-amber-400/40 text-amber-800 dark:text-amber-200',
    emerald: 'bg-emerald-500/14 dark:bg-emerald-400/15 border-emerald-400/35 text-emerald-800 dark:text-emerald-200',
    neutral: 'bg-white/60 dark:bg-white/10 border-blue-200/50 dark:border-blue-300/20 text-foreground',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-bold tracking-tight backdrop-blur-md ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

/**
 * Interactive Quick-Service Liquid Glass Shortcut Tile
 */
export const LiquidServiceTile: React.FC<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  badge?: string | number;
  highlight?: boolean;
}> = ({ label, icon: Icon, onClick, badge, highlight = false }) => {
  const prefersReduced = useReducedMotion();

  return (
    <motion.button
      type="button"
      whileTap={prefersReduced ? undefined : { scale: 0.93 }}
      transition={SPRING_GENTLE}
      onClick={() => {
        tapHaptic();
        playSound('buttonPress', { fromUserGesture: true });
        onClick();
      }}
      className="group relative flex flex-col items-center gap-1.5 w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-2xl py-0.5"
    >
      <div className="relative w-full">
        <div
          className={`h-[56px] w-full rounded-[20px] glass-tile glass-sheen flex items-center justify-center transition-all duration-200 group-hover:border-blue-400/70 ${
            highlight
              ? 'ring-1 ring-[#1D4ED8]/35 dark:ring-blue-400/40'
              : ''
          }`}
        >
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
              highlight
                ? 'bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(29,78,216,0.5)]'
                : 'bg-blue-500/12 dark:bg-blue-400/18 text-[#1D4ED8] dark:text-sky-300 border border-blue-300/35 dark:border-blue-400/25'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </div>
        </div>

        {badge !== undefined && badge !== 0 && badge !== '' && (
          <span className="absolute -top-1.5 -right-1 z-10 min-w-[19px] h-[19px] px-1 rounded-full bg-[#1D4ED8] text-white text-[9.5px] font-extrabold flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-[#0A162E] tabular-nums pointer-events-none">
            {badge}
          </span>
        )}
      </div>

      <span className="text-[10.5px] font-bold text-foreground/95 leading-tight text-center tracking-tight line-clamp-1 px-0.5">
        {label}
      </span>
    </motion.button>
  );
};

/**
 * Floating "Ask GovServe" Liquid Glass Entry Point & Smooth Morphing Panel.
 * Honors architecture reality: clearly communicates that automated AI responses
 * require future backend integration (never fabricates a fake chatbot).
 */
export const AskGovServeAssistant: React.FC<{
  navContracted?: boolean;
}> = ({ navContracted = false }) => {
  const [open, setOpen] = useState(false);
  const prefersReduced = useReducedMotion();
  const navigate = useNavigate();

  const quickRoutes = [
    {
      label: 'Message QCYDO Support Desk',
      sub: 'Live staff chat & support tickets',
      icon: MessageSquare,
      to: '/messages',
    },
    {
      label: 'Check 6-Stage Application Status',
      sub: 'View live milestone progress',
      icon: Compass,
      to: '/tracker',
    },
    {
      label: 'Open Document Vault',
      sub: 'Upload or inspect requirements',
      icon: FolderLock,
      to: '/vault',
    },
    {
      label: 'Browse Scholarship Programs',
      sub: 'Official QCSP tracks & grants',
      icon: GraduationCap,
      to: '/opportunities',
    },
  ];

  const handleNavigate = (to: string) => {
    tapHaptic();
    playSound('buttonPress', { fromUserGesture: true });
    setOpen(false);
    navigate(to);
  };

  return (
    <>
      {/* Floating Compact Blue Liquid Glass Trigger above Bottom Nav */}
      <AnimatePresence>
        {!open && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.9, y: 12 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: navContracted ? 12 : 0,
            }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 8 }}
            transition={prefersReduced ? { duration: 0 } : SPRING_GENTLE}
            className="fixed left-0 right-0 z-35 pointer-events-none bottom-[calc(82px+var(--app-safe-bottom))]"
          >
            <div className="w-full max-w-[430px] mx-auto px-4 flex justify-end">
              <motion.button
                type="button"
                layoutId={prefersReduced ? undefined : 'askGovServeGlassShell'}
                animate={
                  prefersReduced
                    ? undefined
                    : { y: [0, -2.5, 0] }
                }
                transition={
                  prefersReduced
                    ? undefined
                    : { y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' } }
                }
                whileTap={prefersReduced ? undefined : { scale: 0.94 }}
                onClick={() => {
                  tapHaptic();
                  playSound('modalOpen', { fromUserGesture: true });
                  setOpen(true);
                }}
                aria-label="Open Ask GovServe Assistant"
                className="pointer-events-auto relative glass-pill-blue glass-sheen h-9 px-3 rounded-full text-white inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
              >
                {!prefersReduced && (
                  <motion.span
                    aria-hidden="true"
                    animate={{ opacity: [0.18, 0.45, 0.18], scale: [0.96, 1.05, 0.96] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="pointer-events-none absolute -inset-0.5 rounded-full bg-sky-400/25 blur-[2px] -z-10"
                  />
                )}
                <span className="h-5.5 w-5.5 rounded-full bg-white/18 border border-white/30 inline-flex items-center justify-center shrink-0">
                  <Sparkles className="h-3 w-3 text-sky-100" />
                </span>
                <span className="font-heading font-extrabold text-[11.5px] tracking-tight whitespace-nowrap">
                  Ask GovServe
                </span>
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smooth Morphed Liquid Glass Panel (Portaled above header & nav dock) */}
      {(() => {
        const portalTarget =
          typeof document !== 'undefined'
            ? document.getElementById('mobile-viewport-root') || document.body
            : null;
        const panelNode = (
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReduced ? 0 : DURATION.modal * 0.7 }}
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[115] flex items-end justify-center bg-[#06122A]/45 backdrop-blur-[4px] px-3 pb-[calc(16px+var(--app-safe-bottom))]"
              >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Ask GovServe Assistant"
              layoutId={prefersReduced ? undefined : 'askGovServeGlassShell'}
              initial={prefersReduced ? false : { y: 24, opacity: 0.85 }}
              animate={{ y: 0, opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { y: 20, opacity: 0 }}
              transition={prefersReduced ? { duration: 0 } : { duration: DURATION.modal, ease: EASE_SMOOTH }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[404px] rounded-[28px] glass-hero-card overflow-hidden"
            >
              {/* Luminous Azure Hairline Accent */}
              <div className="h-[3px] w-full bg-gradient-to-r from-[#1D4ED8] via-[#60A5FA] to-[#1D4ED8]" />

              <div className="p-4 space-y-3.5">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#3B82F6] text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_-6px_rgba(29,78,216,0.55)] ring-1 ring-white/30">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-heading font-extrabold text-[15px] text-foreground leading-none">
                          Ask GovServe
                        </h3>
                        <LiquidGlassPill tone="blue">Planned Preview</LiquidGlassPill>
                      </div>
                      <p className="text-[11px] text-muted mt-1 truncate">
                        EduScholar Intelligent Assistant Integration Point
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label="Close Ask GovServe"
                    onClick={() => setOpen(false)}
                    className="h-8 w-8 rounded-full bg-blue-500/10 dark:bg-white/10 border border-blue-300/30 text-muted hover:text-foreground inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Transparent Backend Status Notice */}
                <div className="p-3.5 rounded-2xl bg-blue-500/8 dark:bg-blue-400/10 border border-blue-400/30 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#1D4ED8] dark:text-sky-300">
                    <Cpu className="h-3.5 w-3.5 shrink-0" />
                    <span>AI Backend Pending Connection</span>
                  </div>
                  <p className="text-[11.5px] text-foreground/85 leading-relaxed">
                    Interactive conversational AI replies require a dedicated backend AI service, which is not yet connected. Use these live GovServe student shortcuts or message the QCYDO Support Desk below.
                  </p>
                </div>

                {/* Direct Live Student Destinations */}
                <div className="space-y-1.5">
                  <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-muted px-1">
                    Available Right Now
                  </p>
                  <div className="space-y-1.5">
                    {quickRoutes.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.to}
                          type="button"
                          onClick={() => handleNavigate(item.to)}
                          className="w-full p-2.5 rounded-2xl glass-tile flex items-center gap-3 text-left cursor-pointer active:scale-[0.985] transition-transform"
                        >
                          <span className="h-9 w-9 rounded-xl bg-blue-500/12 dark:bg-blue-400/18 text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center shrink-0">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[12.5px] font-extrabold text-foreground leading-snug truncate">
                              {item.label}
                            </span>
                            <span className="block text-[11px] text-muted truncate">
                              {item.sub}
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 text-[#1D4ED8] dark:text-sky-300 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-0.5 flex items-center justify-between text-[10.5px] text-muted px-1">
                  <span>GovServe • Quezon City QCYDO</span>
                  <button
                    type="button"
                    onClick={() => handleNavigate('/messages')}
                    className="font-bold text-[#1D4ED8] dark:text-sky-300 inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Live Help Desk</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
        );
        return portalTarget ? createPortal(panelNode, portalTarget) : panelNode;
      })()}
    </>
  );
};
