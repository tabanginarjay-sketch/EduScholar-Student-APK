import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  History,
  FileText,
  RefreshCw,
  Clock,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import {
  getApplicationHistory,
  type ApplicationHistoryResponse,
} from '../api/endpoints';
import type { StudentApplication } from '../types';
import { resolveSixStageStatus, formatCurrency, formatShortDate } from '../utils/sixStage';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { hapticSelection } from '../utils/serverConfig';
import {
  SubScreenHeader,
  MobileCard,
  StatusPill,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
  BottomSheet,
} from '../components/MobilePrimitives';
import { PullToRefresh, StaggerList, StaggerItem } from '../components/MotionPrimitives';

type HistoryTab = 'all' | 'applications' | 'renewals' | 'timeline';

function humanizeAction(action: string): string {
  return String(action || 'Status Updated')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const ScholarshipHistoryScreen: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<ApplicationHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<HistoryTab>('all');
  const [selected, setSelected] = useState<StudentApplication | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getApplicationHistory();
      setData(res.data);
    } catch (err: any) {
      setError(
        toFriendlyErrorMessage(err, "We're temporarily unable to load your scholarship history.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const records = useMemo(() => {
    if (!data) return [];
    if (tab === 'applications') return data.applications || [];
    if (tab === 'renewals') return data.renewals || [];
    return data.allRecords || [];
  }, [data, tab]);

  return (
    <PullToRefresh onRefresh={load}>
      <div className="flex flex-col flex-1">
        <SubScreenHeader
          title="Scholarship History"
          subtitle="Past applications, renewals & status trail"
          variant="navy"
          onBack={() => navigate(-1)}
          rightSlot={
            <button
              type="button"
              aria-label="Refresh history"
              data-compact-touch="true"
              onClick={() => void load()}
              className="h-10 w-10 rounded-xl bg-white/10 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          }
        />

        <div className="px-4 py-4 space-y-4">
          {loading ? (
            <MobileLoading label="Loading your scholarship records..." cards={3} />
          ) : error ? (
            <MobileError message={error} onRetry={load} />
          ) : (
            <>
              {/* Verified Registry Banner (if active continuing scholar) */}
              {data?.registryRecord && (
                <MobileCard className="p-4 space-y-2.5 border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> Official Scholar Standing
                      </span>
                      <StatusPill label={data.registryRecord.status || 'Active'} tone="success" />
                    </div>
                    <h2 className="font-heading font-extrabold text-sm text-foreground leading-snug">
                      {data.registryRecord.program_name}
                    </h2>
                    <p className="text-[11px] text-muted">
                      {data.registryRecord.current_term || 'Current Term'} • ID{' '}
                      <span className="font-mono font-bold text-foreground">
                        {data.registryRecord.student_id}
                      </span>
                    </p>
                  </div>
                  <MobileButton
                    size="sm"
                    className="w-full"
                    onClick={() => navigate('/renewal')}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Apply for Next-Term Renewal
                  </MobileButton>
                </MobileCard>
              )}

              {/* Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {([
                  { id: 'all', label: `All (${data?.totalRecords || 0})` },
                  { id: 'applications', label: `New (${data?.applications?.length || 0})` },
                  { id: 'renewals', label: `Renewals (${data?.renewals?.length || 0})` },
                  { id: 'timeline', label: `Status Log (${data?.timeline?.length || 0})` },
                ] as const).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    data-compact-touch="true"
                    onClick={() => {
                      hapticSelection();
                      setTab(chip.id);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      tab === chip.id
                        ? 'glass-pill-blue text-white'
                        : 'glass-tile text-muted hover:text-foreground'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Chronological Audit Status Log Tab */}
              {tab === 'timeline' ? (
                !data?.timeline?.length ? (
                  <MobileEmpty
                    icon={<Clock className="h-7 w-7" />}
                    title="No Status Changes Recorded Yet"
                    description="Every official submission, document review, endorsement, and approval will appear here with timestamps."
                  />
                ) : (
                  <StaggerList className="space-y-2.5">
                    {data.timeline.map((ev) => (
                      <StaggerItem key={ev.id}>
                        <MobileCard className="p-3.5 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-extrabold text-foreground leading-snug">
                              {humanizeAction(ev.action)}
                            </p>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-surface-2 text-muted shrink-0">
                              {ev.actor_role || 'system'}
                            </span>
                          </div>
                          {(ev.previous_state || ev.new_state) && (
                            <p className="text-[11px] font-bold text-primary inline-flex items-center gap-1 flex-wrap">
                              <span>{ev.previous_state || 'Initial'}</span>
                              <ArrowRight className="h-3 w-3" />
                              <span>{ev.new_state || 'Updated'}</span>
                            </p>
                          )}
                          {ev.rationale && (
                            <p className="text-[11px] text-muted leading-relaxed">{ev.rationale}</p>
                          )}
                          <p className="text-[10px] text-muted inline-flex items-center gap-1 pt-0.5">
                            <Clock className="h-3 w-3" /> {formatShortDate(ev.timestamp)}
                          </p>
                        </MobileCard>
                      </StaggerItem>
                    ))}
                  </StaggerList>
                )
              ) : records.length === 0 ? (
                <MobileEmpty
                  icon={<History className="h-7 w-7" />}
                  title={tab === 'renewals' ? 'No Renewals Submitted Yet' : 'No Historical Records'}
                  description="Your submitted scholarship applications and continuing renewals are preserved here permanently."
                  action={
                    <MobileButton
                      size="sm"
                      onClick={() => navigate(tab === 'renewals' ? '/renewal' : '/opportunities')}
                    >
                      {tab === 'renewals' ? 'Start Renewal' : 'Explore Programs'}
                    </MobileButton>
                  }
                />
              ) : (
                <StaggerList className="space-y-2.5">
                  {records.map((rec) => {
                    const resolved = resolveSixStageStatus(rec);
                    const isRenewal = String(rec.type || '').toLowerCase() === 'renewal';
                    return (
                      <StaggerItem key={rec.id}>
                        <MobileCard
                          onClick={() => setSelected(rec)}
                          className="p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold uppercase tracking-wide shrink-0 ${
                                    isRenewal
                                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                      : 'bg-blue-500/12 text-[#1D4ED8] dark:text-sky-200'
                                  }`}
                                >
                                  {isRenewal ? 'Renewal' : rec.type || 'Scholarship'}
                                </span>
                                <span className="text-[10.5px] font-mono text-muted truncate max-w-[140px]">
                                  {rec.application_code || rec.reference_id || `#${rec.id}`}
                                </span>
                              </div>
                              <h3 className="font-heading font-extrabold text-sm text-foreground leading-snug mt-1 break-words">
                                {rec.title || rec.program_name}
                              </h3>
                            </div>
                            <StatusPill label={rec.status || resolved.label} tone={resolved.tone} />
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-muted pt-1.5 border-t border-border/60">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              Submitted {formatShortDate(rec.submission_date || rec.created_at)}
                            </span>
                            {rec.amount ? (
                              <span className="font-heading font-extrabold text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {formatCurrency(rec.amount)}
                              </span>
                            ) : null}
                          </div>
                        </MobileCard>
                      </StaggerItem>
                    );
                  })}
                </StaggerList>
              )}
            </>
          )}
        </div>

        {/* Historical Record Detail Sheet */}
        <BottomSheet
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={selected?.title || selected?.program_name || 'Scholarship Record'}
          subtitle={
            selected
              ? `${selected.application_code || selected.reference_id || `#${selected.id}`} • ${selected.type || 'Scholarship'}`
              : undefined
          }
        >
          {selected && (
            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-background border border-border">
                <div>
                  <p className="text-muted">Current Status</p>
                  <p className="font-extrabold text-foreground mt-0.5">{selected.status}</p>
                </div>
                <div>
                  <p className="text-muted">Submitted On</p>
                  <p className="font-bold text-foreground mt-0.5">
                    {formatShortDate(selected.submission_date || selected.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Last Updated</p>
                  <p className="font-bold text-foreground mt-0.5">
                    {formatShortDate(selected.updated_at || selected.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Grant Amount</p>
                  <p className="font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                    {selected.amount ? formatCurrency(selected.amount) : 'Per QCYDO Award'}
                  </p>
                </div>
              </div>

              {(selected.remarks || selected.notes) && (
                <div className="p-3 rounded-2xl bg-surface-2 space-y-1">
                  <p className="font-extrabold text-foreground inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Official Remarks
                  </p>
                  <p className="text-muted leading-relaxed">
                    {selected.remarks || selected.notes}
                  </p>
                </div>
              )}

              <MobileButton
                size="md"
                className="w-full"
                onClick={() => {
                  setSelected(null);
                  navigate('/tracker');
                }}
              >
                <FileText className="h-4 w-4" /> Open 6-Stage Verification Tracker
              </MobileButton>
            </div>
          )}
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
