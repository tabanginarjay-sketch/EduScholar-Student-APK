import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  FileText,
  UploadCloud,
  ChevronRight,
  AlertTriangle,
  Compass,
  GraduationCap,
  RefreshCw,
  History,
  ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { getMyApplications, resubmitApplicationDocument } from '../api/endpoints';
import type { StudentApplication } from '../types';
import {
  OFFICIAL_SIX_STAGES,
  resolveSixStageStatus,
  formatCurrency,
  formatShortDate,
} from '../utils/sixStage';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { tapHaptic, hapticSelection, hapticSuccess, hapticError } from '../utils/serverConfig';
import { buildCacheKey, readScreenCache, writeScreenCache } from '../utils/screenCache';
import { useTheme } from '../context/ThemeContext';
import {
  StatusPill,
  BottomSheet,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
} from '../components/MobilePrimitives';
import {
  PullToRefresh,
  StaggerList,
  StaggerItem,
  AnimatedCurrency,
  GovServeLiquidWave,
  EASE_SMOOTH,
} from '../components/MotionPrimitives';
import { LiquidGlassCard } from '../components/LiquidGlassPrimitives';
import { PrestigeTabHeroHeader } from '../components/PrestigeAuroraHeader';

type AppFilter = 'all' | 'active' | 'completed' | 'rejected';

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function classifyApplication(app: StudentApplication): Exclude<AppFilter, 'all'> {
  const st = resolveSixStageStatus(app);
  if (st.isRejected) return 'rejected';
  if (st.completedStages >= 5) return 'completed';
  return 'active';
}

export const ApplicationsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);
  const cacheKey = useMemo(() => buildCacheKey('applications'), []);
  const cachedApps = useMemo(() => readScreenCache<StudentApplication[]>(cacheKey), [cacheKey]);
  const [applications, setApplications] = useState<StudentApplication[]>(() => cachedApps || []);
  const [loading, setLoading] = useState(!cachedApps);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AppFilter>('all');
  const [selected, setSelected] = useState<StudentApplication | null>(null);

  // 5-day document amendment upload state
  const [amendFile, setAmendFile] = useState<File | null>(null);
  const [amendCategory, setAmendCategory] = useState('Amended Requirement');
  const [resubmitting, setResubmitting] = useState(false);

  const load = useCallback(async (): Promise<boolean> => {
    if (!readScreenCache<StudentApplication[]>(cacheKey)) setLoading(true);
    setError(null);
    try {
      const res = await getMyApplications();
      const next = Array.isArray(res.data) ? res.data : [];
      setApplications(next);
      writeScreenCache(cacheKey, next);
      return true;
    } catch (err: any) {
      if (!readScreenCache<StudentApplication[]>(cacheKey)) {
        setError(
          toFriendlyErrorMessage(err, "We're temporarily unable to retrieve your applications.")
        );
      }
      return false;
    } finally {
      setLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    let active = 0;
    let completed = 0;
    let rejected = 0;
    applications.forEach((a) => {
      const cls = classifyApplication(a);
      if (cls === 'active') active += 1;
      else if (cls === 'completed') completed += 1;
      else rejected += 1;
    });
    return { all: applications.length, active, completed, rejected };
  }, [applications]);

  const filteredApps = useMemo(() => {
    if (filter === 'all') return applications;
    return applications.filter((a) => classifyApplication(a) === filter);
  }, [applications, filter]);

  const handleResubmit = async () => {
    if (!selected || !amendFile) {
      toast.error('Select a PDF or image file first.');
      return;
    }
    if (amendFile.size > 10 * 1024 * 1024) {
      toast.error('File exceeds 10 MB limit.');
      return;
    }
    setResubmitting(true);
    try {
      const fileData = await readAsDataUrl(amendFile);
      await resubmitApplicationDocument(selected.id, {
        documentId: `amend-${Date.now()}`,
        name: amendFile.name,
        size: `${(amendFile.size / (1024 * 1024)).toFixed(1)} MB`,
        fileData,
        category: amendCategory,
      });
      hapticSuccess();
      toast.success('Amended document submitted to QCYDO for review.');
      setAmendFile(null);
      setSelected(null);
      void load();
    } catch (err: any) {
      hapticError();
      toast.error(toFriendlyErrorMessage(err, 'Could not submit your document right now.'));
    } finally {
      setResubmitting(false);
    }
  };

  return (
    <PullToRefresh onRefresh={load}>
      <div className="flex-1 flex flex-col justify-between relative">
        <div>
          {/* PRESTIGE SEAMLESS CURVED GOVSERVE ROYAL NAVY AURORA HEADER */}
          <PrestigeTabHeroHeader
            titlePrefix="My"
            titleHighlight="Applications"
            subtitle="Official QCYDO 6-stage scholarship progress"
            testId="applications-aurora-header"
            rightSlot={
              <button
                type="button"
                data-compact-touch="true"
                onClick={() => {
                  tapHaptic();
                  navigate('/opportunities');
                }}
                className="verified-gold-shimmer h-8 px-3 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[11px] font-extrabold inline-flex items-center gap-1.5 backdrop-blur-md active:scale-95 transition-transform cursor-pointer shadow-[0_6px_16px_-6px_rgba(245,158,11,0.45)]"
              >
                <GraduationCap className="h-3.5 w-3.5 text-amber-300" /> Apply
              </button>
            }
          />

          <div className="relative z-10 px-3.5 -mt-5 pb-3 space-y-3.5">
            {/* Overlapping Prestige Filter & Quick Tools Control Card */}
            <div className="rounded-[24px] overflow-hidden relative bg-gradient-to-br from-white via-[#FAFDFE] to-[#EAF3FF] dark:from-[#0F2248] dark:via-[#0B1834] dark:to-[#081228] border border-blue-200/90 dark:border-blue-400/25 shadow-[0_18px_38px_-14px_rgba(9,24,62,0.3)] dark:shadow-[0_20px_44px_-14px_rgba(0,0,0,0.72)]">
              <div className="h-[3px] w-full prestige-trim-flow" />
              <div className="p-3 space-y-2.5">
                {/* Pill Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {([
                    { id: 'all', label: `All (${counts.all})` },
                    { id: 'active', label: `Active (${counts.active})` },
                    { id: 'completed', label: `Completed (${counts.completed})` },
                    { id: 'rejected', label: `Rejected (${counts.rejected})` },
                  ] as const).map((tab) => {
                    const isSelected = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-compact-touch="true"
                        onClick={() => {
                          hapticSelection();
                          setFilter(tab.id);
                        }}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#0B1B38] via-[#1D4ED8] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(29,78,216,0.55)]'
                            : 'bg-blue-500/8 dark:bg-white/8 text-muted hover:text-foreground'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Compact Tool Shortcuts */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Tracker', icon: Compass, to: '/tracker', tone: 'text-[#1D4ED8] bg-blue-500/12 dark:text-sky-300' },
                    { label: 'Renewal', icon: RefreshCw, to: '/renewal', tone: 'text-emerald-700 bg-emerald-500/12 dark:text-emerald-300' },
                    { label: 'History', icon: History, to: '/history', tone: 'text-amber-700 bg-amber-500/14 dark:text-amber-300' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        data-compact-touch="true"
                        onClick={() => {
                          tapHaptic();
                          navigate(item.to);
                        }}
                        className="py-2 px-2 rounded-xl bg-white/80 dark:bg-[#09152B]/70 border border-blue-200/60 dark:border-blue-400/18 flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-foreground active:scale-[0.97] transition-transform cursor-pointer"
                      >
                        <span className={`h-6 w-6 rounded-lg inline-flex items-center justify-center shrink-0 ${item.tone}`}>
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

          {/* Application Cards */}
          {loading ? (
            <MobileLoading label="Loading your applications..." />
          ) : error ? (
            <MobileError message={error} onRetry={load} />
          ) : filteredApps.length === 0 ? (
            <MobileEmpty
              icon={<FileText className="h-6 w-6" />}
              title={
                filter === 'all'
                  ? 'No applications submitted yet'
                  : `No ${filter} applications`
              }
              description={
                filter === 'all'
                  ? 'Browse available Quezon City scholarships to submit your first application.'
                  : 'Switch tabs above to inspect your other scholarship applications.'
              }
              action={
                filter === 'all' ? (
                  <MobileButton size="sm" onClick={() => navigate('/opportunities')}>
                    Browse Programs
                  </MobileButton>
                ) : (
                  <MobileButton variant="outline" size="sm" onClick={() => setFilter('all')}>
                    Show All ({counts.all})
                  </MobileButton>
                )
              }
            />
          ) : (
            <StaggerList className="space-y-3.5">
              {filteredApps.map((app) => {
                const st = resolveSixStageStatus(app);
                const cls = classifyApplication(app);
                const appCode = app.application_code || app.reference_id || `APP-${app.id}`;
                const appliedDate = formatShortDate(
                  app.submission_date || app.submissionDate || app.created_at
                );
                const grantAmount = Number(app.amount || 0);
                const progressPercent = Math.round((st.completedStages / 6) * 100);
                const currentStageMeta =
                  OFFICIAL_SIX_STAGES[Math.max(0, Math.min(5, st.currentStage - 1))];
                const nextStageMeta =
                  !st.isRejected && st.currentStage < 6
                    ? OFFICIAL_SIX_STAGES[st.currentStage]
                    : null;
                const cardEyebrow = st.isRejected
                  ? 'Application Closed'
                  : st.needsAction
                  ? 'Action Required'
                  : cls === 'completed'
                  ? 'Approved Scholarship'
                  : 'Scholarship Application';
                const dateText =
                  cls === 'completed'
                    ? `Completed ${appliedDate}`
                    : cls === 'rejected'
                    ? `Reviewed ${appliedDate}`
                    : `Applied ${appliedDate}`;

                return (
                  <StaggerItem key={app.id}>
                    <LiquidGlassCard
                      variant="hero"
                      onClick={() => setSelected(app)}
                      ariaLabel={`${app.program_name || app.scholarshipTitle || app.title || 'Scholarship Application'} — ${st.label}`}
                      className="rounded-[28px] overflow-hidden relative"
                    >
                      {/* Flowing Royal-Blue to QC-Gold Top Specular Hairline */}
                      <div className="h-[3.5px] w-full prestige-trim-flow" />

                      {/* Faint Embossed Official Seal Watermark */}
                      <img
                        src="/logo-system.webp"
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute -right-5 -top-3 h-28 w-28 opacity-[0.055] dark:opacity-[0.09] grayscale"
                      />

                      {/* Animated Flowing GovServe Liquid Wave along Bottom Edge */}
                      <GovServeLiquidWave className="absolute inset-x-0 bottom-0 h-14 opacity-75 dark:opacity-85" />

                      <div className="relative z-10 p-5 space-y-4">
                        {/* Header: Refined Eyebrow + Compact Translucent Status Indicator */}
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-sky-300 truncate">
                            {cardEyebrow}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight shrink-0 ${
                              st.isRejected
                                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                : st.needsAction
                                ? 'bg-amber-500/14 text-amber-800 dark:text-amber-300'
                                : 'bg-blue-500/10 text-[#1D4ED8] dark:bg-sky-400/16 dark:text-sky-200'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                st.isRejected
                                  ? 'bg-rose-500'
                                  : st.needsAction
                                  ? 'bg-amber-500'
                                  : 'bg-[#2563EB] dark:bg-sky-400'
                              }`}
                            />
                            <span>{st.label}</span>
                          </span>
                        </div>

                        {/* Scholarship Title + Reference & Applied Date */}
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-heading font-extrabold text-[18.5px] min-[380px]:text-[19.5px] text-foreground leading-[1.22] tracking-tight">
                              {app.program_name ||
                                app.scholarshipTitle ||
                                app.title ||
                                'Scholarship Application'}
                            </h3>
                            <ChevronRight className="h-4.5 w-4.5 text-muted shrink-0 mt-1" />
                          </div>
                          <p className="text-[11.5px] text-muted mt-1.5 flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
                            <span className="font-mono font-medium tracking-wide">{appCode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{dateText}</span>
                          </p>
                        </div>

                        {/* Grant Award & Prominent Progress Split (Borderless Editorial Layout) */}
                        <div className="flex items-end justify-between gap-4 pt-0.5">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                              Grant Award
                            </p>
                            {grantAmount ? (
                              <AnimatedCurrency
                                amount={grantAmount}
                                className="font-heading font-extrabold text-[26px] min-[380px]:text-[28px] leading-none tracking-tight text-foreground dark:text-white mt-1.5 block drop-shadow-[0_4px_14px_rgba(37,99,235,0.2)]"
                              />
                            ) : (
                              <span className="font-heading font-extrabold text-[24px] leading-none text-muted mt-1.5 block">
                                —
                              </span>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                              Progress
                            </p>
                            <span className="font-heading font-extrabold text-[25px] min-[380px]:text-[27px] leading-none tracking-tight text-[#1D4ED8] dark:text-sky-300 tabular-nums mt-1.5 block">
                              {progressPercent}%
                            </span>
                          </div>
                        </div>

                        {/* Modern 6-Segment Liquid Progress Track */}
                        <div className="space-y-2">
                          <div
                            className="grid grid-cols-6 gap-1.5"
                            role="progressbar"
                            aria-valuenow={progressPercent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`Application stage ${st.currentStage} of 6: ${currentStageMeta?.title || st.label}`}
                          >
                            {OFFICIAL_SIX_STAGES.map((stage) => {
                              const isCompleted =
                                stage.stage <= st.completedStages && !st.isRejected;
                              const isCurrent = stage.stage === st.currentStage;
                              const isErr = st.isRejected && isCurrent;
                              const isWarn = st.needsAction && isCurrent;

                              return (
                                <motion.span
                                  key={stage.key}
                                  initial={
                                    prefersReduced
                                      ? false
                                      : { opacity: 0.45, scaleX: 0.65 }
                                  }
                                  animate={{ opacity: 1, scaleX: 1 }}
                                  transition={{
                                    duration: prefersReduced ? 0 : 0.36,
                                    delay: prefersReduced ? 0 : stage.stage * 0.04,
                                    ease: EASE_SMOOTH,
                                  }}
                                  style={
                                    isCompleted && !isCurrent
                                      ? ({
                                          '--stage-wave-delay': `${(stage.stage - 1) * 165}ms`,
                                        } as React.CSSProperties)
                                      : undefined
                                  }
                                  className={`h-[7px] rounded-full origin-left transition-all duration-300 ${
                                    isErr
                                      ? 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.45)]'
                                      : isWarn
                                      ? 'stage-bar-warn'
                                      : isCurrent
                                      ? 'stage-bar-active'
                                      : isCompleted
                                      ? 'stage-bar-completed'
                                      : 'bg-blue-950/10 dark:bg-white/12'
                                  }`}
                                />
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[12px] leading-snug">
                            <span className="font-bold text-foreground truncate">
                              Stage {st.currentStage} of 6 ·{' '}
                              <span className="text-[#1D4ED8] dark:text-sky-300">
                                {currentStageMeta?.title || 'In Progress'}
                              </span>
                            </span>
                            <span className="text-[11px] font-medium text-muted shrink-0 whitespace-nowrap">
                              {st.isRejected
                                ? 'Review notice'
                                : st.needsAction
                                ? 'Action needed'
                                : nextStageMeta
                                ? `Next: ${nextStageMeta.shortTitle}`
                                : 'Completed'}
                            </span>
                          </div>
                        </div>

                        {/* Subtle Single-Line Action Footer */}
                        <div className="pt-2.5 border-t border-blue-200/45 dark:border-blue-400/15 flex items-center justify-between gap-2 text-[11.5px] font-semibold text-foreground/85">
                          <span className="truncate">
                            {st.needsAction
                              ? 'Amendment needed · Tap to upload document'
                              : 'Tap to inspect next step & remarks'}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-sky-300 shrink-0" />
                        </div>
                      </div>
                    </LiquidGlassCard>
                  </StaggerItem>
                );
              })}
            </StaggerList>
          )}
          </div>
        </div>

        {/* Animated Signature GovServe Liquid Bottom Wave */}
        <div className="pt-4 overflow-hidden">
          <GovServeLiquidWave className="relative h-14 w-full opacity-90 dark:opacity-95" />
        </div>

        {/* Application Detail & Amendment Sheet */}
        <BottomSheet
          open={Boolean(selected)}
          onClose={() => {
            setSelected(null);
            setAmendFile(null);
          }}
          title={
            selected?.program_name || selected?.scholarshipTitle || selected?.title || 'Application'
          }
          subtitle={selected?.application_code || selected?.reference_id || undefined}
        >
          {selected && (() => {
            const st = resolveSixStageStatus(selected);
            return (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <StatusPill label={st.label} tone={st.tone} dot />
                  {selected.amount ? (
                    <span className="font-heading font-extrabold text-sm text-[#1D4ED8] dark:text-sky-300 tabular-nums">
                      {formatCurrency(selected.amount)}
                    </span>
                  ) : null}
                </div>

                <div className="p-3.5 rounded-2xl bg-background border border-border space-y-1">
                  <p className="font-bold text-foreground">Next Step</p>
                  <p className="text-muted leading-relaxed">{st.nextAction}</p>
                </div>

                {selected.remarks && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-1">
                    <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" /> Secretariat Remarks
                    </p>
                    <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                      {selected.remarks}
                    </p>
                  </div>
                )}

                {/* 5-day document amendment section when action required */}
                {st.needsAction && (
                  <div className="p-4 rounded-2xl border border-primary/30 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">
                    <p className="font-bold text-foreground">Submit Replacement Document</p>
                    <input
                      type="text"
                      value={amendCategory}
                      onChange={(e) => setAmendCategory(e.target.value)}
                      placeholder="Document category"
                      className="w-full h-10 px-3 rounded-xl border border-border bg-surface text-foreground text-xs"
                    />
                    <label className="block p-4 rounded-xl border-2 border-dashed border-border text-center cursor-pointer bg-surface">
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="sr-only"
                        onChange={(e) => setAmendFile(e.target.files?.[0] || null)}
                      />
                      <UploadCloud className="h-6 w-6 text-primary mx-auto mb-1" />
                      <span className="font-semibold text-foreground block">
                        {amendFile ? amendFile.name : 'Tap to choose PDF or image'}
                      </span>
                    </label>
                    <MobileButton
                      size="md"
                      loading={resubmitting}
                      disabled={!amendFile}
                      onClick={handleResubmit}
                      className="w-full"
                    >
                      Upload Amended Document
                    </MobileButton>
                  </div>
                )}

                <MobileButton
                  variant="secondary"
                  size="md"
                  className="w-full"
                  onClick={() => {
                    setSelected(null);
                    navigate('/tracker');
                  }}
                >
                  <Compass className="h-4 w-4" /> View Full 6-Stage Timeline
                </MobileButton>
              </div>
            );
          })()}
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
