import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  UploadCloud,
  ChevronRight,
  AlertTriangle,
  Calendar,
  Compass,
  GraduationCap,
  RefreshCw,
  History,
  Check,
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
import { tapHaptic } from '../utils/serverConfig';
import {
  MobileCard,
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
  GovServeRibbonAccent,
} from '../components/MotionPrimitives';

type AppFilter = 'all' | 'active' | 'completed' | 'rejected';

const STEP_LABELS = ['Applied', 'Docs', 'School', 'Review', 'Award', 'Payout'] as const;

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
  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AppFilter>('all');
  const [selected, setSelected] = useState<StudentApplication | null>(null);

  // 5-day document amendment upload state
  const [amendFile, setAmendFile] = useState<File | null>(null);
  const [amendCategory, setAmendCategory] = useState('Amended Requirement');
  const [resubmitting, setResubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getMyApplications();
      setApplications(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      setError(
        toFriendlyErrorMessage(err, "We're temporarily unable to retrieve your applications.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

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
      toast.success('Amended document submitted to QCYDO for review.');
      setAmendFile(null);
      setSelected(null);
      void load();
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not submit your document right now.'));
    } finally {
      setResubmitting(false);
    }
  };

  return (
    <PullToRefresh onRefresh={load}>
      <div className="flex-1 flex flex-col justify-between">
        <div className="px-4 pt-4 pb-3 space-y-3.5">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="font-heading font-extrabold text-xl text-foreground tracking-tight">
                Applications
              </h1>
              <p className="text-xs text-muted mt-0.5">
                Track your official QCYDO scholarship progress
              </p>
            </div>
            <button
              type="button"
              data-compact-touch="true"
              onClick={() => {
                tapHaptic();
                navigate('/opportunities');
              }}
              className="h-9 px-3.5 rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs active:scale-95 transition-transform cursor-pointer shrink-0"
            >
              <GraduationCap className="h-3.5 w-3.5" /> Apply
            </button>
          </div>

          {/* Reference-Inspired Pill Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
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
                    tapHaptic();
                    setFilter(tab.id);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-[11.5px] font-bold whitespace-nowrap border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-xs'
                      : 'bg-surface border-border text-muted hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Clean Compact Tool Shortcuts */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Tracker', icon: Compass, to: '/tracker', tone: 'text-[#1D4ED8] bg-blue-50 dark:bg-blue-950/60 dark:text-blue-300' },
              { label: 'Renewal', icon: RefreshCw, to: '/renewal', tone: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300' },
              { label: 'History', icon: History, to: '/history', tone: 'text-violet-700 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-300' },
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
                  className="p-2.5 rounded-2xl bg-surface border border-border/80 card-elevated flex items-center justify-center gap-1.5 text-[11px] font-bold text-foreground active:scale-[0.97] transition-transform cursor-pointer"
                >
                  <span className={`h-6 w-6 rounded-lg inline-flex items-center justify-center shrink-0 ${item.tone}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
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
            <StaggerList className="space-y-3">
              {filteredApps.map((app) => {
                const st = resolveSixStageStatus(app);
                const cls = classifyApplication(app);
                const appCode = app.application_code || app.reference_id || `APP-${app.id}`;
                const appliedDate = formatShortDate(
                  app.submission_date || app.submissionDate || app.created_at
                );

                return (
                  <StaggerItem key={app.id}>
                    <MobileCard
                      onClick={() => setSelected(app)}
                      className="p-4 space-y-3.5 rounded-[22px]"
                    >
                      {/* Top Status Pill + Chevron */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <StatusPill label={st.label} tone={st.tone} dot />
                            {app.amount ? (
                              <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {formatCurrency(app.amount)}
                              </span>
                            ) : null}
                          </div>

                          <h3 className="font-heading font-extrabold text-[15.5px] text-foreground leading-snug">
                            {app.program_name ||
                              app.scholarshipTitle ||
                              app.title ||
                              'Scholarship Application'}
                          </h3>

                          <p className="text-[11.5px] font-mono text-muted">
                            Application No. {appCode}
                          </p>
                          <p className="text-[11.5px] text-muted inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                            <span>
                              {cls === 'completed'
                                ? `Completed: ${appliedDate}`
                                : cls === 'rejected'
                                ? `Reviewed: ${appliedDate}`
                                : `Applied: ${appliedDate}`}
                            </span>
                          </p>
                        </div>

                        <span className="h-8 w-8 rounded-full bg-surface-2 text-muted inline-flex items-center justify-center shrink-0 mt-1">
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </div>

                      {/* Connected 6-Stage Dot Stepper (matching reference top-right) */}
                      {cls !== 'rejected' && (
                        <div className="pt-2 border-t border-border/70">
                          <div className="relative grid grid-cols-6 gap-1">
                            {/* Subtle horizontal connecting track behind dots */}
                            <div
                              aria-hidden="true"
                              className="absolute top-[10px] left-[8%] right-[8%] h-[2px] bg-surface-2 rounded-full"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute top-[10px] left-[8%] h-[2px] bg-emerald-500 rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.max(
                                  0,
                                  Math.min(84, ((st.completedStages - 1) / 5) * 84)
                                )}%`,
                              }}
                            />

                            {OFFICIAL_SIX_STAGES.map((stage) => {
                              const done = stage.stage <= st.completedStages;
                              const current = stage.stage === st.currentStage;
                              const isWarn = st.needsAction && current;

                              return (
                                <div
                                  key={stage.key}
                                  className="relative z-10 flex flex-col items-center gap-1 text-center"
                                >
                                  <span
                                    className={`h-5 w-5 rounded-full inline-flex items-center justify-center text-[9.5px] font-extrabold ${
                                      isWarn
                                        ? 'bg-amber-500 text-white ring-4 ring-amber-500/20'
                                        : done
                                        ? 'bg-emerald-500 text-white'
                                        : current
                                        ? 'bg-primary text-white ring-4 ring-primary/20'
                                        : 'bg-surface border-2 border-border text-muted'
                                    }`}
                                  >
                                    {done ? (
                                      <Check className="h-3 w-3 stroke-[3]" />
                                    ) : (
                                      stage.stage
                                    )}
                                  </span>
                                  <span
                                    className={`text-[9.5px] leading-none whitespace-nowrap ${
                                      isWarn
                                        ? 'font-extrabold text-amber-700 dark:text-amber-300'
                                        : current
                                        ? 'font-extrabold text-primary'
                                        : done
                                        ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                        : 'font-medium text-muted'
                                    }`}
                                  >
                                    {STEP_LABELS[stage.stage - 1]}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </MobileCard>
                  </StaggerItem>
                );
              })}
            </StaggerList>
          )}
        </div>

        {/* Subtle Signature GovServe Bottom Ribbon Wave */}
        <div className="pt-4 overflow-hidden">
          <GovServeRibbonAccent className="h-8 opacity-45 dark:opacity-35" flip />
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
                    <span className="font-heading font-extrabold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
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
