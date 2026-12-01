import React from 'react';
import { motion } from 'framer-motion';
import { Delete, ScanFace } from 'lucide-react';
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
 * Clean 2-column split card ("Biometrics Login | MPIN Login") matching modern mobile fintech quick-unlock UX.
 */
export const QuickUnlockSplitCard: React.FC<{
  onBiometricsClick: () => void;
  onMpinClick: () => void;
  biometricsLoading?: boolean;
  disabled?: boolean;
  isIos?: boolean;
  biometricsAriaLabel?: string;
  biometricsReady?: boolean;
  mpinReady?: boolean;
}> = ({
  onBiometricsClick,
  onMpinClick,
  biometricsLoading = false,
  disabled = false,
  isIos = false,
  biometricsAriaLabel,
  biometricsReady = false,
  mpinReady = false,
}) => (
  <div className="rounded-[22px] bg-white dark:bg-[#0D1E42] border border-blue-100 dark:border-blue-400/25 shadow-[0_16px_38px_-14px_rgba(11,27,56,0.22)] dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.65)] overflow-hidden">
    <div className="grid grid-cols-2 divide-x divide-slate-200/85 dark:divide-blue-400/20">
      <motion.button
        whileTap={{ scale: 0.97 }}
        type="button"
        disabled={disabled || biometricsLoading}
        aria-label={biometricsAriaLabel || 'Biometrics Login'}
        onClick={() => {
          tapHaptic();
          onBiometricsClick();
        }}
        className="relative py-5 px-3 flex flex-col items-center justify-center gap-2.5 text-[#1D4ED8] dark:text-sky-300 hover:bg-blue-50/55 dark:hover:bg-white/[0.04] transition-colors cursor-pointer disabled:opacity-60"
      >
        {biometricsReady && (
          <span
            aria-hidden="true"
            className="absolute top-2.5 right-3 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0D1E42]"
          />
        )}
        {isIos ? (
          <ScanFace className="h-9 w-9 stroke-[2]" />
        ) : (
          <BiometricsFingerprintIcon className="h-9 w-9" />
        )}
        <span className="font-heading font-bold text-[13px] tracking-tight text-[#1D4ED8] dark:text-sky-200">
          {biometricsLoading ? 'Verifying...' : 'Biometrics Login'}
        </span>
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
        className="relative py-5 px-3 flex flex-col items-center justify-center gap-2.5 text-[#1D4ED8] dark:text-sky-300 hover:bg-blue-50/55 dark:hover:bg-white/[0.04] transition-colors cursor-pointer disabled:opacity-60"
      >
        {mpinReady && (
          <span
            aria-hidden="true"
            className="absolute top-2.5 right-3 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0D1E42]"
          />
        )}
        <MpinGridIcon className="h-9 w-9" />
        <span className="font-heading font-bold text-[13px] tracking-tight text-[#1D4ED8] dark:text-sky-200">
          MPIN Login
        </span>
      </motion.button>
    </div>
  </div>
);

/**
 * Shared 4-digit numeric PIN pad used for both Quick MPIN Login and MPIN Setup/Reset.
 */
export const MpinPinPad: React.FC<{
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  length?: number;
}> = ({ value, onChange, disabled = false, length = 4 }) => {
  const pushDigit = (d: string) => {
    if (disabled || value.length >= length) return;
    tapHaptic();
    onChange(`${value}${d}`);
  };

  const popDigit = () => {
    if (disabled || !value.length) return;
    tapHaptic();
    onChange(value.slice(0, -1));
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

  return (
    <div className="space-y-5 select-none">
      {/* 4 Masked PIN Dots */}
      <div className="flex items-center justify-center gap-4" aria-label={`${value.length} of ${length} digits entered`}>
        {Array.from({ length }).map((_, idx) => {
          const filled = idx < value.length;
          return (
            <span
              key={idx}
              className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                filled
                  ? 'bg-[#1D4ED8] dark:bg-sky-300 scale-110 shadow-[0_0_10px_rgba(29,78,216,0.45)]'
                  : 'border-2 border-blue-300/80 dark:border-blue-400/35 bg-transparent'
              }`}
            />
          );
        })}
      </div>

      {/* Tactile 3x4 Mobile Keypad */}
      <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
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
                disabled={disabled || value.length === 0}
                aria-label="Delete digit"
                onClick={popDigit}
                className="h-14 rounded-2xl glass-tile inline-flex items-center justify-center text-muted hover:text-foreground disabled:opacity-35 cursor-pointer"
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
              disabled={disabled}
              onClick={() => pushDigit(k)}
              className="h-14 rounded-2xl glass-tile font-heading font-extrabold text-xl text-foreground hover:border-blue-400/50 active:bg-blue-500/12 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              {k}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
