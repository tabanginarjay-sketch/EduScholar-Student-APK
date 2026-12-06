import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Clock,
  AlertTriangle,
  XCircle,
  Compass,
  FolderLock,
  IdCard,
  MessageSquare,
  Wallet,
  RefreshCw,
  UserCheck,
  Layers,
} from 'lucide-react';
import { getMyApplications } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import type { StudentApplication } from '../types';
import {
  OFFICIAL_EIGHT_STAGES,
  resolveEightStageStatus,
  getLinkedWalletForApp,
  formatShortDate,
  formatCurrency,
} from '../utils/sixStage';
import { WalletLinkSheet, PayoutWalletSection } from '../components/WalletLinkSheet';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import {
  SubScreenHeader,
  MobileCard,
  StatusPill,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
} from '../components/MobilePrimitives';
import {
  PullToRefresh,
  StaggerList,
  StaggerItem,
  AnimatedCheckmark,
  EASE_SMOOTH,
} from '../components/MotionPrimitives';

export const TrackerScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const { subscribe, isConnected } = useRealtime();
  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [walletVersion, setWalletVersion] = useState(0);

  const load = useCallback(async (isRefresh = false): Promise<boolean> => {
    if (!isRefresh) setLoading(true);
    setError(null);
    try {
      const res = await getMyApplications();
      setApplications(Array.isArray(res.data) ? res.data : []);
      return true;
    } catch (err: any) {
      setError(
        toFriendlyErrorMessage(err, "We're temporarily unable to load your verification timeline.")
      );
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const unsub = subscribe('applications', () => load(true));
    return unsub;
  }, [subscribe, load]);

  const currentApp = applications[selectedIndex] || null;
  const linkedWallet = currentApp ? getLinkedWalletForApp(currentApp.id) : null;
  const resolved = currentApp ? resolveEightStageStatus(currentApp) : null;
  void walletVersion;
  const pct = resolved ? Math.round((resolved.completedStages / 8) * 100) : 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/home', { replace: true });
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Application Tracker"
        subtitle="Official 8-stage budget-to-payout workflow"
        variant="navy"
        onBack={handleBack}
      />

      <PullToRefresh onRefresh={() => load(true)}>
        <div className="px-4 py-3.5 space-y-4">

          {applications.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {applications.map((app, i) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setSelectedIndex(i)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${i === selectedIndex
                    ? 'glass-pill-blue text-white'
                    : 'glass-tile text-muted hover:text-foreground'
                    }`}
                >
                  {app.application_code || `App #${i + 1}`}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <MobileLoading label="Syncing 8-stage status..." cards={3} />
          ) : error ? (
            <MobileError message={error} onRetry={() => load(true)} />
          ) : !currentApp || !resolved ? (
            <MobileEmpty
              icon={<Compass className="h-7 w-7" />}
              title="No Application to Track Yet"
              description="Apply to an open Quezon City scholarship, bursary, or work-study program to follow all 8 budget-to-payout stages live."
              action={
                <MobileButton size="md" className="w-full" onClick={() => navigate('/opportunities')}>
                  Explore Programs
                </MobileButton>
              }
            />
          ) : (
            <StaggerList className="space-y-4">
              {/* Hero Navy Progress Ring Banner with Soft Campus Backdrop */}
              <StaggerItem>
                <div className="rounded-[26px] hero-navy-mesh text-white p-4 card-floating space-y-3.5 relative overflow-hidden">
                  <img
                    src="/media/program-tertiary.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
                  />
                  <div className="absolute inset-0 bg-gradient-to-br from-[#09162F]/85 via-[#0F254E]/80 to-[#1940A2]/88 pointer-events-none" />

                  <div className="relative z-10 space-y-3.5">
                    <div className="flex items-center gap-3.5">
                      {/* Spring-Animated Circular SVG Progress Ring */}
                      <div className="relative h-16 w-16 shrink-0 flex items-center justify-center">
                        <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                          <circle
                            cx="32"
                            cy="32"
                            r={radius}
                            fill="none"
                            stroke="rgba(255,255,255,0.18)"
                            strokeWidth="5"
                          />
                          <motion.circle
                            cx="32"
                            cy="32"
                            r={radius}
                            fill="none"
                            stroke={
                              resolved.isRejected
                                ? '#FB7185'
                                : resolved.needsAction
                                  ? '#FBBF24'
                                  : '#34D399'
                            }
                            strokeWidth="5"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            initial={{ strokeDashoffset: circumference }}
                            animate={{ strokeDashoffset: dashOffset }}
                            transition={{ duration: 0.9, ease: EASE_SMOOTH }}
                          />
                        </svg>
                        <span className="absolute font-heading font-extrabold text-xs text-white tabular-nums">
                          {pct}%
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono text-blue-200">
                            {currentApp.application_code || `#${currentApp.id}`}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white/12 text-[10px] font-bold text-blue-100">
                            {resolved.programKind}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/18 text-[10px] font-bold text-white">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-amber-300'
                                }`}
                            />
                            {resolved.label}
                          </span>
                        </div>
                        <h2 className="font-heading font-extrabold text-[15px] leading-snug text-white">
                          {currentApp.program_name || currentApp.scholarshipTitle || currentApp.title}
                        </h2>
                        <div className="flex items-center gap-3 text-[11px] text-blue-200/90">
                          <span>
                            Filed {formatShortDate(currentApp.submission_date || currentApp.created_at)}
                          </span>
                          {currentApp.amount ? (
                            <span className="font-bold text-amber-300 tabular-nums">
                              {formatCurrency(currentApp.amount)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-white/14 border border-white/20 text-xs text-blue-50 leading-relaxed space-y-2">
                      <div>
                        <span className="font-extrabold text-amber-300">Next Step: </span>
                        {resolved.nextAction}
                      </div>
                      {resolved.needsWalletLink && (
                        <button
                          type="button"
                          onClick={() => setWalletSheetOpen(true)}
                          className="w-full py-2 px-3 rounded-xl bg-amber-400 text-[#0B1C3D] font-heading font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-amber-300 transition-colors"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          {resolved.isFailedTransfer
                            ? 'Re-link Verified GCash / Maya Wallet'
                            : 'Link & Verify GCash / Maya Wallet'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </StaggerItem>

              {/* 8-Stage Vertical Milestone Timeline */}
              <StaggerItem>
                <MobileCard className="p-4">
                  <div className="space-y-1">
                    {OFFICIAL_EIGHT_STAGES.map((stage, idx) => {
                      const isLast = idx === OFFICIAL_EIGHT_STAGES.length - 1;
                      const isCompleted =
                        stage.stage <= resolved.completedStages &&
                        !(resolved.isRejected && stage.stage === resolved.currentStage);
                      const isCurrent = stage.stage === resolved.currentStage && !isCompleted;
                      const isErrorStage = resolved.isRejected && stage.stage === resolved.currentStage;
                      const isActionStage = resolved.needsAction && stage.stage === resolved.currentStage;

                      return (
                        <motion.div
                          key={stage.key}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.055, duration: 0.3, ease: EASE_SMOOTH }}
                          className="flex gap-3.5"
                        >
                          <div className="flex flex-col items-center shrink-0">
                            <div
                              className={`relative h-9 w-9 rounded-2xl flex items-center justify-center text-xs font-extrabold transition-all ${isErrorStage
                                ? 'bg-rose-500 text-white shadow-sm'
                                : isActionStage
                                  ? 'bg-amber-500 text-white ring-4 ring-amber-500/20'
                                  : isCompleted
                                    ? 'bg-emerald-500 text-white shadow-xs'
                                    : isCurrent
                                      ? 'bg-primary text-white ring-4 ring-primary/20 shadow-sm'
                                      : 'bg-surface-2 text-muted border border-border'
                                }`}
                            >
                              {isCurrent && !isErrorStage && !isActionStage && !prefersReduced && (
                                <motion.span
                                  aria-hidden="true"
                                  animate={{ scale: [1, 1.24, 1], opacity: [0.45, 0, 0.45] }}
                                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                                  className="absolute inset-0 rounded-2xl border-2 border-blue-400 pointer-events-none"
                                />
                              )}
                              {isErrorStage ? (
                                <XCircle className="h-4.5 w-4.5" />
                              ) : isActionStage ? (
                                <AlertTriangle className="h-4.5 w-4.5" />
                              ) : isCompleted ? (
                                <AnimatedCheckmark size={18} className="text-white" strokeWidth={2.8} />
                              ) : isCurrent ? (
                                <Clock className="h-4.5 w-4.5" />
                              ) : (
                                stage.stage
                              )}
                            </div>
                            {!isLast && (
                              <motion.div
                                initial={prefersReduced ? false : { scaleY: 0 }}
                                animate={{ scaleY: 1 }}
                                transition={{
                                  duration: prefersReduced ? 0 : 0.35,
                                  delay: prefersReduced ? 0 : idx * 0.055 + 0.08,
                                  ease: EASE_SMOOTH,
                                }}
                                style={{ transformOrigin: 'top' }}
                                className={`w-[2.5px] flex-1 min-h-[26px] my-1 rounded-full ${isCompleted ? 'bg-emerald-400' : 'bg-border'
                                  }`}
                              />
                            )}
                          </div>

                          <div
                            className={`min-w-0 flex-1 ${isLast ? 'pb-1' : 'pb-4'} ${isCurrent && !isErrorStage && !isActionStage
                              ? 'rounded-2xl px-3 py-2 -mx-1 bg-blue-500/6 dark:bg-blue-400/10 border border-blue-400/25'
                              : ''
                              }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`font-heading font-extrabold text-[13.5px] ${isCurrent || isCompleted || isErrorStage || isActionStage
                                  ? 'text-foreground'
                                  : 'text-muted'
                                  }`}
                              >
                                {stage.title}
                              </p>
                              {isErrorStage && <StatusPill label="Declined" tone="danger" />}
                              {isActionStage && <StatusPill label="Action Needed" tone="warning" />}
                              {isCurrent && !isErrorStage && !isActionStage && (
                                <StatusPill label="In Progress" tone="info" dot />
                              )}
                              {isCompleted && <StatusPill label="Done" tone="success" />}
                            </div>

                            <p className="text-xs text-muted leading-relaxed mt-1">
                              {stage.description}
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted">
                              <span className="inline-flex items-center gap-1 font-semibold text-foreground/80">
                                <UserCheck className="h-3 w-3 text-primary/80 shrink-0" />
                                {stage.actor}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Layers className="h-3 w-3 text-muted shrink-0" />
                                {stage.connectedSystems}
                              </span>
                            </div>

                            {stage.stage === 4 && (
                              <div className="mt-3 pt-3 border-t border-border/70">
                                <PayoutWalletSection
                                  appId={currentApp.id}
                                  studentFullName={user?.name || ''}
                                  isReLink={Boolean(resolved.isFailedTransfer)}
                                  onStatusChange={() => setWalletVersion((v) => v + 1)}
                                />
                              </div>
                            )}

                            {stage.loopBackNote && (
                              <div className="mt-2 inline-flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[10.5px] text-amber-800 dark:text-amber-300 leading-snug">
                                <RefreshCw className="h-3 w-3 shrink-0 mt-0.5" />
                                <span>
                                  <strong className="font-bold">Loop-back:</strong> {stage.loopBackNote}
                                </span>
                              </div>
                            )}

                            {currentApp.remarks && (isCurrent || isErrorStage || isActionStage) && (
                              <div className="mt-2 p-2.5 rounded-xl bg-background border border-border/80 text-[11px] text-foreground">
                                <span className="font-bold text-primary">Evaluator note: </span>
                                {currentApp.remarks}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </MobileCard>
              </StaggerItem>

              <StaggerItem className="grid grid-cols-2 gap-2.5">
                {resolved.currentStage >= 4 && resolved.needsWalletLink ? (
                  <MobileButton variant="primary" onClick={() => setWalletSheetOpen(true)}>
                    <Wallet className="h-4 w-4" /> Link Wallet
                  </MobileButton>
                ) : resolved.currentStage >= 5 ? (
                  <MobileButton variant="primary" onClick={() => navigate('/scholar-id')}>
                    <IdCard className="h-4 w-4" /> Scholar ID Pass
                  </MobileButton>
                ) : (
                  <MobileButton variant="primary" onClick={() => navigate('/vault')}>
                    <FolderLock className="h-4 w-4" /> Document Vault
                  </MobileButton>
                )}
                <MobileButton variant="outline" onClick={() => navigate('/messages')}>
                  <MessageSquare className="h-4 w-4" /> Ask Help Desk
                </MobileButton>
              </StaggerItem>
            </StaggerList>
          )}
        </div>
      </PullToRefresh>

      {currentApp && (
        <WalletLinkSheet
          open={walletSheetOpen}
          appId={currentApp.id}
          studentFullName={user?.name || ''}
          isReLink={Boolean(resolved?.isFailedTransfer)}
          existingWallet={linkedWallet}
          onClose={() => setWalletSheetOpen(false)}
          onVerified={() => {
            setWalletVersion((v) => v + 1);
            setWalletSheetOpen(false);
          }}
        />
      )}
    </div>
  );
};
