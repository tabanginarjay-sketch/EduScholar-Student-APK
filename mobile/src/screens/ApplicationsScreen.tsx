import React, { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
import { toast } from 'sonner';
import { getMyApplications, resubmitApplicationDocument } from '../api/endpoints';
import type { StudentApplication } from '../types';
import { resolveSixStageStatus, formatCurrency, formatShortDate } from '../utils/sixStage';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import {
  MobileCard,
  StatusPill,
  BottomSheet,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
} from '../components/MobilePrimitives';

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const ApplicationsScreen: React.FC = () => {
  const navigate = useNavigate();
  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
    load();
  }, [load]);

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
      load();
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not submit your document right now.'));
    } finally {
      setResubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-4 pt-4 pb-2 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="font-heading font-extrabold text-xl text-foreground tracking-tight">
              My Applications
            </h1>
            <p className="text-xs text-muted mt-0.5">
              {applications.length} scholarship record{applications.length === 1 ? '' : 's'} • 6-stage QCYDO status
            </p>
          </div>
        </div>

        {/* Direct Quick Access to Programs, Tracker, Renewal & History */}
        <div className="grid grid-cols-2 gap-2">
          <MobileButton size="sm" onClick={() => navigate('/opportunities')}>
            <GraduationCap className="h-4 w-4" /> Explore Programs
          </MobileButton>
          <MobileButton variant="outline" size="sm" onClick={() => navigate('/tracker')}>
            <Compass className="h-4 w-4" /> 6-Stage Tracker
          </MobileButton>
          <MobileButton variant="outline" size="sm" onClick={() => navigate('/renewal')}>
            <RefreshCw className="h-4 w-4" /> Renew Grant
          </MobileButton>
          <MobileButton variant="outline" size="sm" onClick={() => navigate('/history')}>
            <History className="h-4 w-4" /> History &amp; Logs
          </MobileButton>
        </div>
      </div>

      <div className="px-4 py-2 space-y-3">
        {loading ? (
          <MobileLoading label="Loading your applications..." />
        ) : error ? (
          <MobileError message={error} onRetry={load} />
        ) : applications.length === 0 ? (
          <MobileEmpty
            icon={<FileText className="h-6 w-6" />}
            title="No applications submitted yet"
            description="Browse available Quezon City scholarships to submit your first application."
            action={
              <MobileButton size="sm" onClick={() => navigate('/opportunities')}>
                Browse Programs
              </MobileButton>
            }
          />
        ) : (
          applications.map((app) => {
            const st = resolveSixStageStatus(app);
            return (
              <MobileCard
                key={app.id}
                onClick={() => setSelected(app)}
                className="p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono text-muted">
                      {app.application_code || app.reference_id || `APP-${app.id}`}
                    </p>
                    <h3 className="font-heading font-bold text-sm text-foreground leading-snug mt-0.5">
                      {app.program_name || app.scholarshipTitle || app.title || 'Scholarship Application'}
                    </h3>
                  </div>
                  <StatusPill label={st.label} tone={st.tone} />
                </div>

                <div className="grid grid-cols-6 gap-1">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className={`h-1.5 rounded-full ${
                        st.isRejected && n === st.currentStage
                          ? 'bg-rose-500'
                          : st.needsAction && n === st.currentStage
                          ? 'bg-amber-500'
                          : n <= st.completedStages
                          ? 'bg-emerald-500'
                          : n === st.currentStage
                          ? 'bg-primary'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-muted pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatShortDate(app.submission_date || app.submissionDate || app.created_at)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
                    Details <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </MobileCard>
            );
          })
        )}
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
                <StatusPill label={st.label} tone={st.tone} />
                {selected.amount ? (
                  <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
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
                      className="hidden"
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
  );
};
