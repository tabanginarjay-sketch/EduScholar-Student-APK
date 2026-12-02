import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { getInitials } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import { GovServeRibbonAccent, NotificationBellButton } from './MotionPrimitives';

export interface PrestigeTabHeroHeaderProps {
  titlePrefix: string;
  titleHighlight?: string;
  subtitle: string;
  rightSlot?: React.ReactNode;
  testId?: string;
  compactBottom?: boolean;
}

/**
 * Shared Seamless Curved Living Royal Navy Aurora Header
 * Matching the flagship Home Page aesthetic across all primary tabs
 * (Home, Applications, Document Vault, Scholar ID, More Hub).
 */
export const PrestigeTabHeroHeader: React.FC<PrestigeTabHeroHeaderProps> = ({
  titlePrefix,
  titleHighlight,
  subtitle,
  rightSlot,
  testId,
  compactBottom = false,
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unreadCount } = useRealtime();
  const prefersReduced = useReducedMotion();

  return (
    <header
      data-testid={testId}
      className={`relative overflow-hidden hero-navy-mesh text-white pt-[calc(var(--app-safe-top)+10px)] px-4 ${
        compactBottom ? 'pb-11' : 'pb-14'
      } rounded-b-[32px] shadow-[0_18px_40px_-14px_rgba(8,20,52,0.55)] border-b border-blue-400/25`}
    >
      {/* Living GPU-Composited Sapphire, Cerulean & QC Gold Aurora Orbs */}
      <div
        aria-hidden="true"
        className="hero-orb-sky pointer-events-none absolute -top-14 -right-10 h-52 w-52 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.42)_0%,rgba(37,99,235,0.16)_50%,transparent_74%)] blur-[2px]"
      />
      <div
        aria-hidden="true"
        className="hero-orb-gold pointer-events-none absolute -bottom-12 -left-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.32)_0%,rgba(245,158,11,0.1)_48%,transparent_72%)] blur-[2px]"
      />
      <div
        aria-hidden="true"
        className="hero-orb-cerulean pointer-events-none absolute top-4 left-1/3 h-36 w-56 rounded-full bg-[radial-gradient(ellipse,rgba(96,165,250,0.26)_0%,rgba(29,78,216,0.08)_55%,transparent_76%)] blur-[4px]"
      />
      <div
        aria-hidden="true"
        className="hero-prism-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-2/5 bg-gradient-to-r from-transparent via-sky-200/15 to-transparent"
      />

      <div className="relative z-10 space-y-3">
        {/* Row 1: Official Crest + Brand + Notification Bell & Gold-Ringed Avatar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
            <div className="h-8.5 w-8.5 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-[0_6px_16px_-4px_rgba(0,0,0,0.45)] ring-2 ring-amber-300/55">
              <img
                src="/logo-system.webp"
                alt="GovServe"
                className="h-full w-full object-contain rounded-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block font-heading font-extrabold text-[14.5px] leading-none tracking-tight text-white truncate">
                EduScholar
              </span>
              <p className="text-[10px] text-sky-200/90 font-bold mt-0.5 truncate">
                GovServe • Quezon City QCYDO
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBellButton
              variant="hero"
              unreadCount={unreadCount}
              onClick={() => navigate('/notifications')}
              className="h-8.5 w-8.5"
            />

            <motion.button
              whileTap={prefersReduced ? undefined : { scale: 0.92 }}
              type="button"
              data-compact-touch="true"
              aria-label="Student Profile"
              onClick={() => {
                tapHaptic();
                navigate('/profile');
              }}
              className="h-8.5 w-8.5 rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] ring-2 ring-amber-300/70 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-sm"
            >
              {user?.avatar ? (
                <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
              ) : (
                getInitials(user?.name)
              )}
            </motion.button>
          </div>
        </div>

        {/* Row 2: Page Identity with Metallic Gold Highlight + Contextual Badge/Action */}
        <div className="flex items-end justify-between gap-2 pt-0.5">
          <div className="min-w-0">
            <h1 className="font-heading font-extrabold text-[19px] leading-tight tracking-tight text-white truncate">
              {titlePrefix}
              {titleHighlight ? (
                <>
                  {' '}
                  <span className="gold-text-shimmer">{titleHighlight}</span>
                </>
              ) : null}
            </h1>
            <p className="text-[11px] text-blue-100/80 font-medium truncate mt-0.5">{subtitle}</p>
          </div>

          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
      </div>

      {/* Signature Living GovServe 3-Layer Flowing Wave Ribbon */}
      <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-11 opacity-95" />
    </header>
  );
};
