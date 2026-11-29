import React, { useState, useEffect, useCallback } from 'react';
import {
  Award,
  XCircle,
  Clock,
  UploadCloud,
  Lock,
  Calendar,
  ArrowLeft,
  Building2,
  FileText,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { getMyApplications, resubmitApplicationDocument } from '../api/applications';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, formatDate } from '../utils/cn';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'sonner';
import { ScholarshipAwardCertificateModal } from '../components/common/ScholarshipAwardCertificateModal';
import { ExamSchedulePermitModal } from '../components/common/ExamSchedulePermitModal';
import { PageHeader } from '../components/student/ui/PageHeader';
import {
  ApplicationStatusBadge,
  OFFICIAL_SIX_MILESTONES,
  resolveSixStageStatus,
} from '../components/student/ui/ApplicationStatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/student/ui/StateFeedback';

// Real-time 5-Day Countdown Timer Component (Phase 4 Sub-Flow)
const CountdownTimer: React.FC<{ submissionDate?: string }> = ({ submissionDate }) => {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    expired: boolean;
  }>({ days: 4, hours: 23, minutes: 59, seconds: 59, expired: false });

  useEffect(() => {
    const calculateTime = () => {
      const baseDate = submissionDate ? new Date(submissionDate) : new Date();
      const deadline = new Date(baseDate.getTime() + 5 * 24 * 60 * 60 * 1000);
      const diff = deadline.getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, expired: true });
        return;
      }
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / 1000 / 60) % 60),
        seconds: Math.floor((diff / 1000) % 60),
        expired: false,
      });
    };
    calculateTime();
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [submissionDate]);

  if (timeLeft.expired) {
    return (
      <Badge variant="destructive" size="sm">
        Window Expired
      </Badge>
    );
  }

  return (
    <Badge
      variant={timeLeft.days === 0 ? 'destructive' : timeLeft.days <= 2 ? 'warning' : 'success'}
      size="sm"
    >
      <Clock className="h-3 w-3" />
      <span>
        {timeLeft.days}d {String(timeLeft.hours).padStart(2, '0')}h{' '}
        {String(timeLeft.minutes).padStart(2, '0')}m left
      </span>
    </Badge>
  );
};

export const ApplicationsPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [certificateApp, setCertificateApp] = useState<any | null>(null);
  const [examPermitApp, setExamPermitApp] = useState<any | null>(null);

  // 5-Day Targeted Amendment Resubmission Modal State
  const [resubmitModalApp, setResubmitModalApp] = useState<any | null>(null);
  const [resubmitFile, setResubmitFile] = useState<File | null>(null);
  const [resubmitCategory, setResubmitCategory] = useState('Proof of Income / Indigency');
  const [isSubmittingDoc, setIsSubmittingDoc] = useState(false);

  const isCertificateRoute = location.pathname.includes('/certificate');
  const isStaffOrCoordinator =
    user?.role === 'school_coordinator' ||
    user?.role === 'admin' ||
    user?.role === 'system_admin' ||
    user?.role === 'supervisor';
  const partnerSchoolRoute =
    user?.role === 'school_coordinator' ? '/school/partner-schools' : '/admin/partner-schools';

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await getMyApplications();
      const apiData = Array.isArray(res.data) ? res.data : [];

      const mapped = apiData.map((app: any) => {
        const rawStatus = String(app.status || 'Submitted');
        const refId =
          app.reference_id ||
          app.application_code ||
          (app.id ? `APP-QC-2026-${String(app.id).padStart(4, '0')}` : 'Pending Ref');

        return {
          id: app.id,
          referenceId: refId,
          scholarshipTitle:
            app.title || app.program_name || 'Quezon City Scholarship Program',
          amount: Number(app.amount) || 0,
          rawStatus,
          stageInfo: resolveSixStageStatus(app),
          submissionDate:
            app.submission_date || app.submitted_at || app.created_at || '',
          requirementsCount: app.requirements_count ?? 4,
          completedRequirements: app.completed_requirements ?? 4,
          notes: app.remarks || app.notes || '',
        };
      });

      setApplications(mapped);
    } catch {
      setLoadError(true);
      setApplications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      if (f.size > 10 * 1024 * 1024) {
        toast.error('File size exceeds 10MB limit');
        return;
      }
      setResubmitFile(f);
    }
  };

  const handleExecuteResubmission = async () => {
    if (!resubmitModalApp || !resubmitFile) {
      toast.error('Please choose a file to upload');
      return;
    }
    try {
      setIsSubmittingDoc(true);
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const fileData = reader.result as string;
          await resubmitApplicationDocument(resubmitModalApp.id, {
            documentId: resubmitCategory.toLowerCase().replace(/\s+/g, '_'),
            name: resubmitFile.name,
            size: `${(resubmitFile.size / (1024 * 1024)).toFixed(2)} MB`,
            fileData,
            category: resubmitCategory,
          });
          toast.success('Document Resubmitted Successfully', {
            description: `Your ${resubmitCategory} was uploaded. Application returned to Under Review.`,
          });
          setResubmitModalApp(null);
          setResubmitFile(null);
          load();
        } catch (apiErr: any) {
          toast.error(
            apiErr.response?.data?.message || 'Failed to submit document. Please try again.'
          );
        } finally {
          setIsSubmittingDoc(false);
        }
      };
      reader.readAsDataURL(resubmitFile);
    } catch (err: any) {
      toast.error('File reading failed: ' + err.message);
      setIsSubmittingDoc(false);
    }
  };

  // Award Certificate Route / Modal (Strictly uses authenticated user info — no hardcoded fake names)
  if (certificateApp || isCertificateRoute) {
    const activeCert =
      certificateApp ||
      applications.find((a) => a.stageInfo.statusType === 'approved') ||
      applications[0];

    if (!activeCert) {
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Scholarship Award"
            title="Award Certificate"
            actions={
              <Button variant="outline" size="sm" onClick={() => navigate('/applications')}>
                Back to Applications
              </Button>
            }
          />
          <EmptyState
            icon={<Award className="h-6 w-6 text-emerald-600" />}
            title="No Approved Award Certificate Yet"
            description="Your official QCSP Award Certificate becomes available once your scholarship application reaches Stage 5 (Approval)."
          />
        </div>
      );
    }

    return (
      <ScholarshipAwardCertificateModal
        isOpen={true}
        onClose={() => {
          setCertificateApp(null);
          navigate('/applications');
        }}
        backLabel="Back to Applications"
        applicationId={activeCert.id}
        applicantName={user?.name || 'Student'}
        applicantEmail={user?.email || ''}
        studentId={user?.student_id || user?.studentId || ''}
        programTitle={activeCert.scholarshipTitle}
        awardAmount={activeCert.amount}
        school={user?.department || 'Registered Partner School'}
        course={user?.major || 'Enrolled Program'}
        gpa={user?.gpa || 0}
      />
    );
  }

  return (
    <div className="space-y-6">
      {isStaffOrCoordinator && (
        <div className="flex items-center gap-2 text-xs">
          <Link
            to={partnerSchoolRoute}
            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Partner School Database
          </Link>
          <span className="text-slate-400">/</span>
          <span className="text-slate-600 dark:text-slate-300 font-medium">
            Applications
          </span>
        </div>
      )}

      <PageHeader
        eyebrow="My Applications"
        title="Application Status & Tracker"
        description="Monitor your live 6-stage QCYDO verification progress, view reviewer remarks, and submit requested document amendments."
        actions={
          <>
            {isStaffOrCoordinator && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(partnerSchoolRoute)}
                leftIcon={<Building2 className="h-4 w-4" />}
              >
                Partner Schools
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={load}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Sync
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/documents')}
              leftIcon={<FileText className="h-3.5 w-3.5" />}
            >
              Document Vault
            </Button>
            {!isStaffOrCoordinator && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/scholarships')}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Browse Programs
              </Button>
            )}
          </>
        }
      />

      {loading ? (
        <LoadingState label="Loading your applications..." rows={3} />
      ) : loadError ? (
        <ErrorState
          title="Could not load applications"
          message="We could not reach the EduScholar backend to retrieve your application records."
          onRetry={load}
        />
      ) : applications.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6 text-blue-600 dark:text-blue-400" />}
          title="No Submitted Applications Yet"
          description="You haven't filed a scholarship application for the current academic year. Explore open Quezon City programs to check eligibility and apply."
          action={
            !isStaffOrCoordinator ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/scholarships')}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Browse Scholarship Programs
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {applications.map((app) => {
            const { stageInfo } = app;
            const isApproved = stageInfo.statusType === 'approved';
            const isRejected = stageInfo.statusType === 'rejected';
            const isActionReq = stageInfo.statusType === 'action_required';
            const reqTotal = Math.max(1, app.requirementsCount || 4);
            const reqDone = Math.min(reqTotal, app.completedRequirements ?? 0);
            const reqPct = Math.round((reqDone / reqTotal) * 100);

            return (
              <Card key={app.id} className="overflow-hidden">
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Top Summary */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full border border-blue-200/80 dark:border-blue-800/70">
                          {app.referenceId}
                        </span>
                        <ApplicationStatusBadge status={app.rawStatus} size="sm" />
                      </div>
                      <h2 className="font-heading text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                        {app.scholarshipTitle}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {app.submissionDate
                          ? `Filed on ${formatDate(app.submissionDate)}`
                          : 'Active Submission'}{' '}
                        · Stage {stageInfo.stage} of 6 (
                        {OFFICIAL_SIX_MILESTONES[stageInfo.stage - 1]?.name})
                      </p>
                    </div>

                    {app.amount > 0 && (
                      <div className="sm:text-right shrink-0">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                          Grant Value
                        </span>
                        <span className="font-heading text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(app.amount)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Compact 6-Stage Visual Bar */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Verification Progress
                      </span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {stageInfo.progressPercent}%
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {OFFICIAL_SIX_MILESTONES.map((m) => {
                        const passed =
                          stageInfo.progressPercent === 100 || stageInfo.stage > m.step;
                        const current =
                          stageInfo.progressPercent < 100 && stageInfo.stage === m.step;
                        return (
                          <div key={m.step} className="space-y-1">
                            <div
                              className={`h-2 rounded-full ${
                                current && isRejected
                                  ? 'bg-rose-500'
                                  : current && isActionReq
                                    ? 'bg-amber-500'
                                    : passed
                                      ? 'bg-emerald-500'
                                      : current
                                        ? 'bg-blue-600'
                                        : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                              {m.step}. {m.name}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Status-Specific Contextual Callout */}
                  {isActionReq && (
                    <div className="p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-amber-950 dark:text-amber-200">
                            Document Amendment Required
                          </span>
                          <CountdownTimer submissionDate={app.submissionDate} />
                        </div>
                        <p className="text-xs text-amber-900/90 dark:text-amber-300 leading-relaxed">
                          {app.notes || stageInfo.nextAction}
                        </p>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setResubmitModalApp(app);
                          setResubmitFile(null);
                        }}
                        leftIcon={<UploadCloud className="h-4 w-4" />}
                        className="shrink-0 bg-amber-600 hover:bg-amber-700 border-amber-600"
                      >
                        Upload Document
                      </Button>
                    </div>
                  )}

                  {isApproved && (
                    <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <Award className="h-4 w-4" />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                              Official QCSP Qualification Conferred
                            </span>
                            <Badge variant="secondary" size="sm">
                              <Lock className="h-3 w-3" /> Record Locked
                            </Badge>
                          </div>
                          <p className="text-xs text-emerald-800 dark:text-emerald-300/90 leading-relaxed">
                            {stageInfo.nextAction}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {(String(app.scholarshipTitle).toLowerCase().includes('merit') ||
                          String(app.scholarshipTitle).toLowerCase().includes('academic')) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setExamPermitApp(app)}
                            leftIcon={<Calendar className="h-3.5 w-3.5" />}
                          >
                            Exam Permit
                          </Button>
                        )}
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setCertificateApp(app);
                            navigate('/applications/certificate');
                          }}
                          leftIcon={<Award className="h-3.5 w-3.5" />}
                        >
                          Award Certificate
                        </Button>
                      </div>
                    </div>
                  )}

                  {isRejected && (
                    <div className="p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-rose-950 dark:text-rose-200">
                            Evaluation Decision: {app.rawStatus}
                          </p>
                          <p className="text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                            {app.notes || stageInfo.remark}
                          </p>
                        </div>
                      </div>
                      {!isStaffOrCoordinator && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate('/scholarships')}
                          className="shrink-0"
                        >
                          View Programs
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Metadata Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 font-semibold">
                        <span>Requirements</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {reqDone} / {reqTotal}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full"
                          style={{ width: `${reqPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-0.5">
                      <span className="text-slate-500 dark:text-slate-400 font-semibold block">
                        Next Recommended Step
                      </span>
                      <p className="text-slate-800 dark:text-slate-200 font-medium line-clamp-2">
                        {stageInfo.nextAction}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-0.5">
                      <span className="text-slate-500 dark:text-slate-400 font-semibold block">
                        Secretariat Remarks
                      </span>
                      <p className="text-slate-700 dark:text-slate-300 line-clamp-2">
                        {app.notes || stageInfo.remark}
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Amendment Document Upload Modal */}
      {resubmitModalApp && (
        <Modal
          isOpen={!!resubmitModalApp}
          onClose={() => setResubmitModalApp(null)}
          title="Resubmit Requested Document"
          description={`Ref: ${resubmitModalApp.referenceId} · Retains all prior details; upload replacement only`}
          footer={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setResubmitModalApp(null)}
                disabled={isSubmittingDoc}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmittingDoc}
                onClick={handleExecuteResubmission}
                disabled={isSubmittingDoc || !resubmitFile}
              >
                Submit Replacement
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-900 dark:text-amber-200">
              <p className="font-bold">Evaluator Note</p>
              <p className="mt-1 leading-relaxed">
                {resubmitModalApp.notes ||
                  'Upload a clear, valid copy of the flagged requirement to return your application to Under Review.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-200 block">
                Requirement Category *
              </label>
              <select
                value={resubmitCategory}
                onChange={(e) => setResubmitCategory(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-600"
              >
                <option value="Proof of Income / Indigency">
                  Proof of Income / Indigency (ITR or Barangay Certificate)
                </option>
                <option value="Academic Transcript / Certified Grades">
                  Academic Transcript / Certified Grades (COG / Form 137)
                </option>
                <option value="Valid School ID / QC Resident ID">
                  Valid School ID / QCitizen ID
                </option>
                <option value="Barangay Certificate of Residency">
                  Barangay Certificate of Residency
                </option>
                <option value="Certificate of Enrollment">
                  Certificate of Registration / Enrollment (COR)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-200 block">
                Select File (PDF, PNG, JPG · Max 10 MB) *
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
              />
              {resubmitFile && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                  Selected: {resubmitFile.name} (
                  {(resubmitFile.size / (1024 * 1024)).toFixed(2)} MB)
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Official Examination Schedule Permit Modal */}
      {examPermitApp && (
        <ExamSchedulePermitModal
          isOpen={!!examPermitApp}
          onClose={() => setExamPermitApp(null)}
          applicantName={user?.name || 'Student'}
          studentId={user?.student_id || user?.studentId || ''}
          programTitle={examPermitApp.scholarshipTitle}
          applicationCode={examPermitApp.referenceId}
        />
      )}
    </div>
  );
};
