import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Clock,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Compass,
  FolderLock,
} from 'lucide-react';
import { getMyApplications } from '../api/endpoints';
import { useRealtime } from '../context/RealtimeContext';
import type { StudentApplication } from '../types';
import {
  OFFICIAL_SIX_STAGES,
  resolveSixStageStatus,
  formatShortDate,
} from '../utils/sixStage';
import {
  MobileCard,
  StatusPill,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
} from '../components/MobilePrimitives';

export const TrackerScreen: React.FC = () => {
  const navigate = useNavigate();
  const { subscribe, isConnected } = useRealtime();
  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await getMyApplications();
      setApplications(Array.isArray(res.data) ? res.data : []);
    } catch {
      setError('Unable to sync your verification timeline.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const unsub = subscribe('applications', () => load());
    return unsub;
  }, [subscribe, load]);

  const currentApp = applications[selectedIndex] || null;
  const resolved = currentApp ? resolveSixStageStatus(currentApp) : null;

  return (
    <div className="px-4 py-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-heading font-extrabold text-xl text-foreground">
            Application Tracker
          </h1>
          <p className="text-xs text-muted">
            Official 6-stage Quezon City verification workflow
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          aria-label="Refresh tracker"
          className="h-10 w-10 rounded-2xl bg-surface border border-border inline-flex items-center justify-center text-muted cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* Selector chips if multiple applications */}
      {applications.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {applications.map((app, i) => (
            <button
              key={app.id}
              type="button"
              onClick={() => setSelectedIndex(i)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                i === selectedIndex
                  ? 'bg-primary text-white'
                  : 'bg-surface border border-border text-muted'
              }`}
            >
              {app.application_code || `App #${i + 1}`}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <MobileLoading label="Syncing 6-stage status..." />
      ) : error ? (
        <MobileError message={error} onRetry={load} />
      ) : !currentApp || !resolved ? (
        <MobileEmpty
          icon={<Compass className="h-6 w-6" />}
          title="No application to track"
          description="Submit an application under Programs to follow all 6 QCYDO verification stages here."
          action={
            <MobileButton size="sm" onClick={() => navigate('/opportunities')}>
              Explore Programs
            </MobileButton>
          }
        />
      ) : (
        <>
          {/* Summary Header Card */}
          <MobileCard className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-muted">
                  {currentApp.application_code || currentApp.reference_id || `APP-${currentApp.id}`}
                </p>
                <h2 className="font-heading font-bold text-base text-foreground leading-snug mt-0.5">
                  {currentApp.program_name ||
                    currentApp.scholarshipTitle ||
                    currentApp.title ||
                    'Quezon City Scholarship'}
                </h2>
              </div>
              <StatusPill label={resolved.label} tone={resolved.tone} />
            </div>

            <div className="flex items-center justify-between text-[11px] text-muted pt-1 border-t border-border/60">
              <span>
                Submitted {formatShortDate(currentApp.submission_date || currentApp.created_at)}
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isConnected ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                {isConnected ? 'Live' : 'Synced'}
              </span>
            </div>

            {resolved.needsAction && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> Action Required
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  {resolved.nextAction}
                </p>
                <MobileButton
                  size="sm"
                  variant="primary"
                  onClick={() => navigate('/applications')}
                  className="w-full"
                >
                  Open Amendment Upload
                </MobileButton>
              </div>
            )}
          </MobileCard>

          {/* Vertical 6-Stage Timeline */}
          <MobileCard className="p-4">
            <div className="space-y-0">
              {OFFICIAL_SIX_STAGES.map((item, idx) => {
                const isLast = idx === OFFICIAL_SIX_STAGES.length - 1;
                const isCurrent = item.stage === resolved.currentStage;
                const isCompleted =
                  !resolved.isRejected &&
                  (item.stage < resolved.currentStage ||
                    (item.stage === resolved.completedStages && resolved.completedStages === 6));
                const isFailedHere = resolved.isRejected && isCurrent;
                const isActionHere = resolved.needsAction && isCurrent;

                return (
                  <div key={item.key} className="flex gap-3.5">
                    {/* Node & Connecting Line */}
                    <div className="flex flex-col items-center shrink-0">
                      <div
                        className={`h-8 w-8 rounded-full flex items-center justify-center border-2 transition-colors ${
                          isFailedHere
                            ? 'bg-rose-500 border-rose-500 text-white'
                            : isActionHere
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : isCompleted
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : isCurrent
                            ? 'bg-primary border-primary text-white ring-4 ring-blue-500/20'
                            : 'bg-background border-border text-muted'
                        }`}
                      >
                        {isFailedHere ? (
                          <XCircle className="h-4 w-4" />
                        ) : isActionHere ? (
                          <AlertTriangle className="h-4 w-4" />
                        ) : isCompleted ? (
                          <Check className="h-4 w-4 stroke-[2.5]" />
                        ) : isCurrent ? (
                          <Clock className="h-4 w-4" />
                        ) : (
                          <span className="text-xs font-bold">{item.stage}</span>
                        )}
                      </div>
                      {!isLast && (
                        <div
                          className={`w-0.5 flex-1 min-h-[28px] my-1 ${
                            isCompleted ? 'bg-emerald-400' : 'bg-border'
                          }`}
                        />
                      )}
                    </div>

                    {/* Stage Content */}
                    <div className={`pb-5 min-w-0 flex-1 ${isLast ? 'pb-1' : ''}`}>
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-sm font-bold leading-snug ${
                            isCurrent || isCompleted ? 'text-foreground' : 'text-muted'
                          }`}
                        >
                          {item.title}
                        </p>
                        {isCurrent && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-primary shrink-0">
                            {isFailedHere ? 'Closed' : isActionHere ? 'Returned' : 'Current'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted mt-1 leading-relaxed">{item.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </MobileCard>

          <MobileButton
            variant="outline"
            size="md"
            onClick={() => navigate('/vault')}
            className="w-full"
          >
            <FolderLock className="h-4 w-4" /> Open Document Vault
          </MobileButton>
        </>
      )}
    </div>
  );
};
