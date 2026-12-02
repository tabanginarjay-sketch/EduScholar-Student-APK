import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Delete, Loader2, ScanFace } from 'lucide-react';
import { tapHaptic } from '../utils/serverConfig';

/**
 * Exact 3x3 circle-ring icon matching mobile wallet MPIN tiles in GovServe Royal Blue.
 */
const MpinGridIcon: React.FC<{ className?: string }> = ({ className = 'h-9 w-9' }) => (
  <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className={className}>
    {[
      { cx: 7, cy: 7, color: '#1D4ED8' },
      { cx: 18, cy: 7, color: '#60A5FA' },
      { cx: 29, cy: 7, color: '#93C5FD' },
      { cx: 7, cy: 18, color: '#1D4ED8' },
      { cx: 18, cy: 18, color: '#93C5FD' },
      { cx: 29, cy: 18, color: '#1D4ED8' },
      { cx: 7, cy: 29, color: '#1D4ED8' },
      { cx: 18, cy: 29, color: '#1D4ED8' },
      { cx: 29, cy: 29, color: '#60A5FA' },
    ].map((dot, idx) => (
      <circle
        key={idx}
        cx={dot.cx}
        cy={dot.cy}
        r="3.2"
        stroke={dot.color}
        strokeWidth="2.1"
      />
    ))}
  </svg>
);

/**
 * Crisp Royal Blue Fingerprint glyph matching mobile banking biometrics tile.
 */
const BiometricsFingerprintIcon: React.FC<{ className?: string }> = ({ className = 'h-9 w-9' }) => (
  <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className={className}>
    <path
      d="M18 5.5C12.2 5.5 7.5 10.1 7.5 15.8"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M28.5 15.8C28.5 11.4 25.7 7.6 21.8 6.2"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M11 16.2C11 12.4 14.1 9.3 18 9.3C21.9 9.3 25 12.4 25 16.2C25 21.2 23.6 25.4 20.8 29.2"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M7.8 20.5C8.5 23.8 10.1 26.7 12.6 29.2"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M14.5 16.4C14.5 14.4 16.1 12.8 18 12.8C19.9 12.8 21.5 14.4 21.5 16.4C21.5 20.6 20.1 24.5 16.8 29.5"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M18 16.8C18 20.6 16.7 23.7 14.2 26.8"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M27.8 20.2C27.2 23.2 26.1 25.8 24.4 28.4"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Adaptive Quick Unlock card:
 * - Renders nothing when neither Biometrics nor MPIN is enrolled & available.
 * - Renders a sleek full-width native tile when ONLY one method is enrolled.
 * - Renders the signature 2-column split card ("Biometrics Login | MPIN Login") when BOTH are enrolled.
 */
export const QuickUnlockSplitCard: React.FC<{
  showBiometrics?: boolean;
  showMpin?: boolean;
  onBiometricsClick: () => void;
  onMpinClick: () => void;
  biometricsLoading?: boolean;
  disabled?: boolean;
  isIos?: boolean;
  biometricsAriaLabel?: string;
  biometricsLabel?: string;
  biometricsSubLabel?: string;
  biometricsReady?: boolean;
  mpinReady?: boolean;
}> = ({
  showBiometrics = true,
  showMpin = true,
  onBiometricsClick,
  onMpinClick,
  biometricsLoading = false,
  disabled = false,
  isIos = false,
  biometricsAriaLabel,
  biometricsLabel = 'Biometrics Login',
  biometricsSubLabel = 'Verified on this device',
  biometricsReady = true,
  mpinReady = true,
}) => {
  if (!showBiometrics && !showMpin) return null;

  const isSingle = showBiometrics !== showMpin;

  // Sleek full-width native action tile when ONLY one quick-login method is enrolled
  if (isSingle) {
    if (showBiometrics) {
      return (
        <motion.button
          whileTap={{ scale: 0.985 }}
          type="button"
          disabled={disabled || biometricsLoading}
          aria-label={biometricsAriaLabel || biometricsLabel}
          onClick={() => {
            tapHaptic();
            onBiometricsClick();
          }}
          className="w-full rounded-[22px] bg-white dark:bg-[#0D1E42] border border-blue-200/75 dark:border-blue-400/25 shadow-[0_14px_34px_-16px_rgba(11,27,56,0.2)] dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.65)] px-4 py-3.5 flex items-center justify-between gap-3 text-left text-[#1D4ED8] dark:text-sky-300 hover:bg-blue-50/55 dark:hover:bg-white/[0.04] transition-colors cursor-pointer disabled:opacity-60"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative h-11 w-11 rounded-2xl bg-blue-500/10 dark:bg-sky-400/12 border border-blue-200/70 dark:border-sky-400/25 flex items-center justify-center shrink-0">
              {biometricsLoading ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : isIos ? (
                <ScanFace className="h-6 w-6 stroke-[2]" />
              ) : (
                <BiometricsFingerprintIcon className="h-6 w-6" />
              )}
              {biometricsReady && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0D1E42]"
                />
              )}
            </div>
            <div className="min-w-0">
              <span className="block font-heading font-bold text-[14px] leading-tight text-[#1D4ED8] dark:text-sky-200 truncate">
                {biometricsLoading ? 'Verifying...' : biometricsLabel}
              </span>
              <span className="block text-[11px] font-semibold text-muted mt-0.5 truncate">
                {biometricsSubLabel}
              </span>
            </div>
          </div>
          <ChevronRight className="h-4.5 w-4.5 text-muted shrink-0" />
        </motion.button>
      );
    }

    return (
      <motion.button
        whileTap={{ scale: 0.985 }}
        type="button"
        disabled={disabled}
        aria-label="MPIN Login"
        onClick={() => {
          tapHaptic();
          onMpinClick();
        }}
        className="w-full rounded-[22px] bg-white dark:bg-[#0D1E42] border border-blue-200/75 dark:border-blue-400/25 shadow-[0_14px_34px_-16px_rgba(11,27,56,0.2)] dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.65)] px-4 py-3.5 flex items-center justify-between gap-3 text-left text-[#1D4ED8] dark:text-sky-300 hover:bg-blue-50/55 dark:hover:bg-white/[0.04] transition-colors cursor-pointer disabled:opacity-60"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative h-11 w-11 rounded-2xl bg-blue-500/10 dark:bg-sky-400/12 border border-blue-200/70 dark:border-sky-400/25 flex items-center justify-center shrink-0">
            <MpinGridIcon className="h-6 w-6" />
            {mpinReady && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0D1E42]"
              />
            )}
          </div>
          <div className="min-w-0">
            <span className="block font-heading font-bold text-[14px] leading-tight text-[#1D4ED8] dark:text-sky-200 truncate">
              MPIN Login
            </span>
            <span className="block text-[11px] font-semibold text-muted mt-0.5 truncate">
              4-Digit PIN Ready
            </span>
          </div>
        </div>
        <ChevronRight className="h-4.5 w-4.5 text-muted shrink-0" />
      </motion.button>
    );
  }

  // Both enrolled & verified: signature 2-column split card
  return (
    <div className="rounded-[22px] bg-white dark:bg-[#0D1E42] border border-blue-200/70 dark:border-blue-400/25 shadow-[0_14px_34px_-16px_rgba(11,27,56,0.2)] dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.65)] overflow-hidden">
      <div className="grid grid-cols-2 divide-x divide-slate-200/85 dark:divide-blue-400/20">
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          disabled={disabled || biometricsLoading}
          aria-label={biometricsAriaLabel || biometricsLabel}
          onClick={() => {
            tapHaptic();
            onBiometricsClick();
          }}
          className="relative py-4.5 px-3 flex flex-col items-center justify-center gap-2 text-[#1D4ED8] dark:text-sky-300 hover:bg-blue-50/55 dark:hover:bg-white/[0.04] transition-colors cursor-pointer disabled:opacity-60"
        >
          {biometricsReady && (
            <span
              aria-hidden="true"
              className="absolute top-2.5 right-3 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0D1E42]"
            />
          )}
          {biometricsLoading ? (
            <Loader2 className="h-8 w-8 animate-spin" />
          ) : isIos ? (
            <ScanFace className="h-8 w-8 stroke-[2]" />
          ) : (
            <BiometricsFingerprintIcon className="h-8 w-8" />
          )}
          <div className="text-center leading-tight">
            <span className="block font-heading font-bold text-[12.5px] tracking-tight text-[#1D4ED8] dark:text-sky-200">
              {biometricsLoading ? 'Verifying...' : biometricsLabel}
            </span>
            {biometricsSubLabel && (
              <span className="block text-[10px] font-semibold text-muted mt-0.5">
                {biometricsSubLabel}
              </span>
            )}
          </div>
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          disabled={disabled}
          aria-label="MPIN Login"
          onClick={() => {
            tapHaptic();
            onMpinClick();
          }}
          className="relative py-4.5 px-3 flex flex-col items-center justify-center gap-2 text-[#1D4ED8] dark:text-sky-300 hover:bg-blue-50/55 dark:hover:bg-white/[0.04] transition-colors cursor-pointer disabled:opacity-60"
        >
          {mpinReady && (
            <span
              aria-hidden="true"
              className="absolute top-2.5 right-3 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0D1E42]"
            />
          )}
          <MpinGridIcon className="h-8 w-8" />
          <div className="text-center leading-tight">
            <span className="block font-heading font-bold text-[12.5px] tracking-tight text-[#1D4ED8] dark:text-sky-200">
              MPIN Login
            </span>
            <span className="block text-[10px] font-semibold text-muted mt-0.5">
              4-Digit PIN Ready
            </span>
          </div>
        </motion.button>
      </div>
    </div>
  );
};

/**
 * Shared 4-digit numeric PIN pad used for Quick MPIN Login, Session Lock, and MPIN Setup/Reset.
 */
export const MpinPinPad: React.FC<{
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  length?: number;
  enableKeyboard?: boolean;
}> = ({
  value,
  onChange,
  disabled = false,
  loading = false,
  loadingLabel = 'Verifying MPIN...',
  length = 4,
  enableKeyboard = false,
}) => {
  const isLocked = disabled || loading;

  const pushDigit = (d: string) => {
    if (isLocked || value.length >= length) return;
    tapHaptic();
    onChange(`${value}${d}`);
  };

  const popDigit = () => {
    if (isLocked || !value.length) return;
    tapHaptic();
    onChange(value.slice(0, -1));
  };

  useEffect(() => {
    if (!enableKeyboard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLocked) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (value.length < length) {
          onChange(`${value}${e.key}`);
        }
      } else if (e.key === 'Backspace' && value.length > 0) {
        e.preventDefault();
        onChange(value.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableKeyboard, isLocked, length, onChange, value]);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

  return (
    <div className="space-y-4 select-none">
      {/* 4 Masked PIN Dots + Loading Status */}
      <div className="space-y-2">
        <div
          className="flex items-center justify-center gap-4"
          aria-label={`${value.length} of ${length} digits entered`}
        >
          {Array.from({ length }).map((_, idx) => {
            const filled = idx < value.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                  filled
                    ? 'bg-[#1D4ED8] dark:bg-sky-300 scale-110 shadow-[0_0_10px_rgba(29,78,216,0.45)]'
                    : 'border-2 border-blue-300/80 dark:border-blue-400/35 bg-transparent'
                } ${loading ? 'animate-pulse' : ''}`}
              />
            );
          })}
        </div>

        {loading && (
          <p
            role="status"
            className="text-[11.5px] font-bold text-[#1D4ED8] dark:text-sky-300 inline-flex items-center justify-center gap-1.5 w-full"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{loadingLabel}</span>
          </p>
        )}
      </div>

      {/* Tactile 3x4 Mobile Keypad (Adapts cleanly on compact 568px–640px screens) */}
      <div
        role="group"
        aria-label="MPIN numeric keypad"
        className="grid grid-cols-3 gap-2 max-w-[260px] mx-auto"
      >
        {keys.map((k, idx) => {
          if (k === '') {
            return <div key={`empty-${idx}`} aria-hidden="true" />;
          }
          if (k === 'del') {
            return (
              <motion.button
                key="del"
                whileTap={{ scale: 0.92 }}
                type="button"
                disabled={isLocked || value.length === 0}
                aria-label="Delete digit"
                onClick={popDigit}
                className="h-[clamp(44px,6.8cqh,56px)] rounded-2xl glass-tile inline-flex items-center justify-center text-muted hover:text-foreground disabled:opacity-35 cursor-pointer"
              >
                <Delete className="h-5 w-5" />
              </motion.button>
            );
          }
          return (
            <motion.button
              key={k}
              whileTap={{ scale: 0.92 }}
              type="button"
              disabled={isLocked}
              onClick={() => pushDigit(k)}
              className="h-[clamp(44px,6.8cqh,56px)] rounded-2xl glass-tile font-heading font-extrabold text-[clamp(17px,2.6cqh,20px)] text-foreground hover:border-blue-400/50 active:bg-blue-500/12 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              {k}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
