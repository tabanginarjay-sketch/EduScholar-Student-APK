import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { getMyApplications } from '../../api/applications';
import { Link } from 'react-router-dom';
import { clearActiveStudentApplication } from '../../utils/scholarshipPrograms';
import { useWebSocket } from '../../context/WebSocketContext';
import {
  ApplicationStatusBadge,
  OFFICIAL_SIX_MILESTONES,
  resolveSixStageStatus,
  type ResolvedStageInfo,
} from './ui/ApplicationStatusBadge';
import { EmptyState, ErrorState, LoadingState } from './ui/StateFeedback';

export interface StudentApplicationItem {
  id: string;
  refNumber: string;
  dateFiled: string;
  category: string;
  yearLevel: string;
  semester: string;
  stageInfo: ResolvedStageInfo;
}

export const ApplicationProgressTracker: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const { user } = useAuth();
  const { subscribeToTable } = useWebSocket();
  const [appData, setAppData] = useState<StudentApplicationItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showStageGuide, setShowStageGuide] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('Just now');

  const fetchApplicationData = useCallback(
    async (showLoading = false) => {
      if (showLoading) setIsLoading(true);
      setHasError(false);
      try {
        const res = await getMyApplications();
        const apps = Array.isArray(res?.data) ? res.data : [];

        if (apps.length > 0) {
          const latest = apps[0];
          const stageInfo = resolveSixStageStatus(latest);

          setAppData({
            id: String(latest.id ?? ''),
            refNumber:
              latest.reference_id ||
              latest.application_code ||
              (latest.id ? `APP-QC-${latest.id}` : 'Pending Reference'),
            dateFiled:
              latest.submission_date ||
              latest.submissionDate ||
              (latest.created_at ? latest.created_at.split('T')[0] : ''),
            category:
              latest.program_name || latest.title || 'Quezon City Scholarship Program',
            yearLevel: user?.basicProfile?.yearLevel || 'Enrolled Student',
            semester: user?.financialAidYear || 'AY 2026–2027',
            stageInfo,
          });
          setLastSyncTime(
            new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
          );
          return;
        }

        clearActiveStudentApplication(user?.email);
        setAppData(null);
      } catch (err) {
        console.warn('[ApplicationProgressTracker] Real-time fetch error:', err);
        setHasError(true);
        setAppData(null);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    fetchApplicationData(true);
  }, [fetchApplicationData]);

  useEffect(() => {
    const unsubscribe = subscribeToTable('applications', () => {
      fetchApplicationData(false);
    });
    return () => unsubscribe();
  }, [subscribeToTable, fetchApplicationData]);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('eduscholar_app_sync');
      channel.onmessage = (e) => {
        if (e.data?.type === 'APPLICATION_UPDATED') {
          fetchApplicationData(false);
        }
      };
      return () => channel.close();
    }
  }, [fetchApplicationData]);

  useEffect(() => {
    const onFocus = () => fetchApplicationData(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchApplicationData(false);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchApplicationData]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await fetchApplicationData(false);
  };

  if (isLoading) {
    return <LoadingState label="Loading application progress..." rows={2} />;
  }

  if (hasError) {
    return (
      <ErrorState
        title="Unable to sync application status"
        message="We could not reach the EduScholar server to fetch your live scholarship application."
        onRetry={() => fetchApplicationData(true)}
      />
    );
  }

  if (!appData) {
    return (
      <EmptyState
        icon={<FileText className="h-6 w-6 text-blue-600 dark:text-blue-400" />}
        title="No Active Scholarship Application"
        description="You have not filed a scholarship application for this cycle yet. Review available Quezon City programs and eligibility requirements to apply."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link to="/scholarships">
              <Button variant="primary" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Explore Scholarship Programs
              </Button>
            </Link>
            <Link to="/documents">
              <Button variant="outline" size="md">
                Prepare Document Vault
              </Button>
            </Link>
          </div>
        }
      />
    );
  }

  const { stageInfo } = appData;
  const currentStage = stageInfo.stage;
  const isComplete = stageInfo.progressPercent === 100;
  const isRejected = stageInfo.statusType === 'rejected';
  const isActionRequired = stageInfo.statusType === 'action_required';

  return (
    <section id="application-milestones" className="scroll-mt-20">
      <Card className="overflow-hidden border-slate-200/90 dark:border-slate-800">
        {/* Clean Status Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/70 px-2.5 py-0.5 rounded-full">
                  {appData.refNumber}
                </span>
                <ApplicationStatusBadge status={stageInfo.rawStatus} size="sm" />
              </div>
              <h2 className="font-heading text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug pt-0.5">
                {appData.category}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {appData.dateFiled ? `Filed ${appData.dateFiled} · ` : ''}
                {appData.semester} · Synced {lastSyncTime}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleManualRefresh}
                aria-label="Refresh status"
                leftIcon={
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                }
              >
                Refresh
              </Button>
              <Link to="/applications">
                <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                  Details
                </Button>
              </Link>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Stage {currentStage} of 6 —{' '}
                <strong className="font-bold text-slate-900 dark:text-white">
                  {OFFICIAL_SIX_MILESTONES[currentStage - 1]?.name}
                </strong>
              </span>
              <span
                className={`font-bold ${
                  isRejected
                    ? 'text-rose-600 dark:text-rose-400'
                    : isActionRequired
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {stageInfo.progressPercent}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isRejected
                    ? 'bg-rose-500'
                    : isActionRequired
                      ? 'bg-amber-500'
                      : isComplete
                        ? 'bg-emerald-500'
                        : 'bg-blue-600'
                }`}
                style={{ width: `${stageInfo.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* 6-Stage Timeline Grid (2x3 mobile, 3x2 tablet, 6-col desktop) */}
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {OFFICIAL_SIX_MILESTONES.map((m) => {
              const isPassed = isComplete || currentStage > m.step;
              const isCurrent = !isComplete && currentStage === m.step;
              const stepRejected = isCurrent && isRejected;
              const stepNeedsAction = isCurrent && isActionRequired;

              return (
                <div
                  key={m.step}
                  className={`rounded-xl border p-3 transition-colors ${
                    stepRejected
                      ? 'border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30'
                      : stepNeedsAction
                        ? 'border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/30'
                        : isCurrent
                          ? 'border-blue-400 dark:border-blue-600 bg-blue-50/70 dark:bg-blue-950/35 ring-1 ring-blue-500/20'
                          : isPassed
                            ? 'border-emerald-200/90 dark:border-emerald-800/60 bg-emerald-50/45 dark:bg-emerald-950/20'
                            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] font-bold text-slate-400 dark:text-slate-500">
                      0{m.step}
                    </span>
                    {stepRejected ? (
                      <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    ) : stepNeedsAction ? (
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : isPassed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : isCurrent ? (
                      <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" />
                    )}
                  </div>
                  <p className="mt-2 font-heading text-xs font-bold text-slate-900 dark:text-white leading-tight">
                    {m.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    {m.shortDesc}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Next Required Action + Secretariat Remarks */}
          <div
            className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
              isActionRequired
                ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25'
                : isRejected
                  ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/25'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                {isActionRequired ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                ) : isRejected ? (
                  <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Next Step & Secretariat Notes
                </p>
                <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white leading-relaxed">
                  {stageInfo.nextAction}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {stageInfo.remark}
                </p>
              </div>
            </div>

            {isActionRequired && (
              <Link to="/applications" className="shrink-0">
                <Button variant="primary" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                  Resubmit Document
                </Button>
              </Link>
            )}
          </div>

          {/* Progressive Disclosure: Stage Explanations */}
          {!compact && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowStageGuide((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
              >
                {showStageGuide ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
                <span>{showStageGuide ? 'Hide' : 'What happens in each of the 6 stages?'}</span>
              </button>

              {showStageGuide && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {OFFICIAL_SIX_MILESTONES.map((m) => (
                    <div
                      key={m.step}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {m.step}. {m.name}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {m.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
};
