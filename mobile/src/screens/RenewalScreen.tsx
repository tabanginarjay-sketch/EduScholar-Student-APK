import React, { useEffect, useState, useCallback, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  ScanLine,
  FileText,
  AlertTriangle,
  GraduationCap,
  Clock,
  ArrowRight,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  getMyScholarRecord,
  getMyApplications,
  submitScholarshipRenewal,
} from '../api/endpoints';
import type { ScholarRegistryRecord, StudentApplication } from '../types';
import { formatCurrency, formatShortDate } from '../utils/sixStage';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { formatByteSize } from '../utils/documentPdf';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { tapHaptic, hapticSuccess, hapticError } from '../utils/serverConfig';
import type { ScannedDocumentResult } from '../components/DocumentScannerModal';

const DocumentScannerModal = lazy(() =>
  import('../components/DocumentScannerModal').then((m) => ({ default: m.DocumentScannerModal }))
);
import {
  SubScreenHeader,
  MobileCard,
  StatusPill,
  MobileButton,
  MobileLoading,
  MobileError,
} from '../components/MobilePrimitives';

interface AttachedRenewalDoc {
  slotKey: 'cor' | 'cog';
  name: string;
  category: string;
  size: string;
  mimeType: string;
  fileData: string;
}

const TERM_OPTIONS = [
  '2nd Semester AY 2026-2027',
  '1st Semester AY 2027-2028',
  'Summer / Midyear AY 2026-2027',
];

export const RenewalScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [registry, setRegistry] = useState<ScholarRegistryRecord | null>(null);
  const [activeRenewal, setActiveRenewal] = useState<StudentApplication | null>(null);
  const [hasApprovedGrant, setHasApprovedGrant] = useState(false);

  // Prefilled form state
  const [targetTerm, setTargetTerm] = useState(TERM_OPTIONS[0]);
  const [currentGwa, setCurrentGwa] = useState('');
  const [unitsEnrolled, setUnitsEnrolled] = useState('18');
  const [phone, setPhone] = useState('');
  const [barangay, setBarangay] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [corDoc, setCorDoc] = useState<AttachedRenewalDoc | null>(null);
  const [cogDoc, setCogDoc] = useState<AttachedRenewalDoc | null>(null);
  const [scannerSlot, setScannerSlot] = useState<'cor' | 'cog' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [regRes, appsRes] = await Promise.allSettled([
        getMyScholarRecord(),
        getMyApplications(),
      ]);

      if (regRes.status === 'rejected' && appsRes.status === 'rejected') {
        setError(
          toFriendlyErrorMessage(
            regRes.reason,
            "We're temporarily unable to check your scholarship renewal status."
          )
        );
        return;
      }

      const reg = regRes.status === 'fulfilled' ? regRes.value.data : null;
      const apps =
        appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data)
          ? appsRes.value.data
          : [];

      setRegistry(reg);

      const pendingRen = apps.find(
        (a) =>
          String(a.type || '').toLowerCase() === 'renewal' &&
          ['submitted', 'under review', 'renewal processing'].includes(
            String(a.status || '').toLowerCase()
          )
      );
      setActiveRenewal(pendingRen || null);

      const approved = apps.some((a) =>
        ['approved', 'paid'].includes(String(a.status || '').toLowerCase())
      );
      setHasApprovedGrant(Boolean(reg?.is_verified_scholar || approved));

      // Prefill verified student info without fabricating values
      const initGwa = reg?.gwa ?? user?.gpa;
      if (initGwa != null) setCurrentGwa(Number(initGwa).toFixed(2));
      if (reg?.units_enrolled) setUnitsEnrolled(String(reg.units_enrolled));
      setPhone(reg?.phone || user?.phone || '');
      setBarangay(reg?.barangay || user?.barangay || '');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleScanComplete = (scan: ScannedDocumentResult) => {
    if (!scannerSlot) return;
    const item: AttachedRenewalDoc = {
      slotKey: scannerSlot,
      name: scan.name,
      category:
        scannerSlot === 'cor'
          ? 'Certificate of Registration (COR)'
          : 'Certificate of Grades (COG) / Transcript',
      size: scan.sizeLabel,
      mimeType: scan.mimeType,
      fileData: scan.dataUrl,
    };
    if (scannerSlot === 'cor') setCorDoc(item);
    else setCogDoc(item);
    setScannerSlot(null);
    toast.success(`${scannerSlot === 'cor' ? 'COR' : 'Certificate of Grades'} attached!`);
  };

  const handleFileAttach = async (slot: 'cor' | 'cog', file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds the 10 MB limit.');
      return;
    }
    try {
      const { dataUrl, approxBytes, mimeType } = await compressImageToDataUrl(file, 1200, 0.8);
      const item: AttachedRenewalDoc = {
        slotKey: slot,
        name: file.name,
        category:
          slot === 'cor'
            ? 'Certificate of Registration (COR)'
            : 'Certificate of Grades (COG) / Transcript',
        size: formatByteSize(approxBytes),
        mimeType,
        fileData: dataUrl,
      };
      if (slot === 'cor') setCorDoc(item);
      else setCogDoc(item);
      toast.success(`${slot === 'cor' ? 'COR' : 'COG'} ready for renewal submission.`);
    } catch {
      toast.error('Could not read that file. Please try another file or use the PDF scanner.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const gwaNum = Number(currentGwa);
    if (!currentGwa || Number.isNaN(gwaNum) || gwaNum < 1 || gwaNum > 5) {
      toast.error('Enter your latest General Weighted Average (1.00 to 5.00).');
      return;
    }
    if (!corDoc || !cogDoc) {
      toast.error('Please attach both your latest COR and Certificate of Grades (COG).');
      return;
    }
    if (!confirmed) {
      toast.error('Please confirm the continuing scholar declaration before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await submitScholarshipRenewal({
        targetTerm,
        currentGwa: gwaNum,
        unitsEnrolled: Number(unitsEnrolled) || 18,
        school: registry?.school || user?.department,
        course: user?.major,
        phone: phone.trim() || undefined,
        barangay: barangay.trim() || undefined,
        confirmed: true,
        documentsSubmitted: [corDoc, cogDoc].map((d) => ({
          name: d.name,
          category: d.category,
          size: d.size,
          mimeType: d.mimeType,
          fileData: d.fileData,
        })),
      });
      hapticSuccess();
      toast.success('Semestral renewal submitted to QCYDO for review!');
      navigate('/history', { replace: true });
    } catch (err: any) {
      hapticError();
      toast.error(toFriendlyErrorMessage(err, 'Could not submit your renewal right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const parsedGwa = Number(currentGwa);
  const gwaValid = !Number.isNaN(parsedGwa) && parsedGwa >= 1 && parsedGwa <= 5;
  const meetsRetention = gwaValid && parsedGwa <= 2.5;

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Scholarship Renewal"
        subtitle="Continuing scholar semestral retention"
        variant="navy"
        onBack={() => navigate(-1)}
      />

      <div className="px-4 py-4 space-y-4">
        {loading ? (
          <MobileLoading label="Loading your verified scholar record..." cards={3} />
        ) : error ? (
          <MobileError message={error} onRetry={load} />
        ) : !hasApprovedGrant ? (
          <MobileCard className="p-6 text-center space-y-3">
            <div className="h-14 w-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center mx-auto">
              <GraduationCap className="h-7 w-7" />
            </div>
            <h2 className="font-heading font-extrabold text-base text-foreground">
              Renewal Is for Active Scholars
            </h2>
            <p className="text-xs text-muted leading-relaxed">
              Semestral renewal becomes available once your initial Quezon City scholarship application is approved and enrolled in the official QCYDO scholar registry.
            </p>
            <MobileButton className="w-full" onClick={() => navigate('/opportunities')}>
              Explore Available Scholarships
            </MobileButton>
          </MobileCard>
        ) : activeRenewal ? (
          <MobileCard className="p-5 space-y-3 border-emerald-200 dark:border-emerald-900/60">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-heading font-extrabold text-sm text-foreground">
                    Renewal Already In Progress
                  </h2>
                  <p className="text-[11px] font-mono text-muted">
                    {activeRenewal.application_code || `#${activeRenewal.id}`}
                  </p>
                </div>
              </div>
              <StatusPill label={activeRenewal.status} tone="info" dot />
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Submitted on {formatShortDate(activeRenewal.submission_date || activeRenewal.created_at)}. Under Citizen&apos;s Charter Service 2, continuing scholar renewals are evaluated within 3 working days.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <MobileButton size="sm" onClick={() => navigate('/history')}>
                View History
              </MobileButton>
              <MobileButton variant="outline" size="sm" onClick={() => navigate('/tracker')}>
                Track Status
              </MobileButton>
            </div>
          </MobileCard>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Prefilled Verified Scholar Profile (Read-Only from Backend Registry) */}
            <MobileCard className="p-4 space-y-3 border-primary/25">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-primary">
                    <ShieldCheck className="h-3.5 w-3.5" /> Verified Scholar Record
                  </span>
                  <h2 className="font-heading font-extrabold text-sm text-foreground mt-0.5 leading-snug">
                    {registry?.program_name || 'Quezon City Scholarship Program'}
                  </h2>
                </div>
                {registry?.grant_amount ? (
                  <span className="font-heading font-extrabold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                    {formatCurrency(registry.grant_amount)}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-background border border-border/70 text-[11px]">
                <div>
                  <p className="text-muted">Scholar Name</p>
                  <p className="font-bold text-foreground truncate mt-0.5">
                    {registry?.full_name || user?.name}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Student ID</p>
                  <p className="font-mono font-bold text-foreground mt-0.5">
                    {registry?.student_id || user?.student_id || 'Verified'}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-muted">Partner Institution</p>
                  <p className="font-bold text-foreground truncate mt-0.5">
                    {registry?.school || user?.department || 'Accredited QC Partner HEI'}
                  </p>
                </div>
              </div>
            </MobileCard>

            {/* Term & Academic Standing Confirmation */}
            <MobileCard className="p-4 space-y-3.5">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-primary" />
                <h3 className="font-heading font-extrabold text-sm text-foreground">
                  Incoming Semester Details
                </h3>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">Target Academic Term</label>
                <select
                  value={targetTerm}
                  onChange={(e) => setTargetTerm(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-background border border-border text-xs text-foreground focus:outline-none focus:border-primary"
                >
                  {TERM_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">Previous Term GWA *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1.00"
                    max="5.00"
                    required
                    value={currentGwa}
                    onChange={(e) => setCurrentGwa(e.target.value)}
                    placeholder="e.g. 1.65"
                    className="w-full h-11 px-3 rounded-xl bg-background border border-border text-xs text-foreground tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">Enrolled Units</label>
                  <input
                    type="number"
                    min="3"
                    max="30"
                    value={unitsEnrolled}
                    onChange={(e) => setUnitsEnrolled(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-background border border-border text-xs text-foreground tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {gwaValid && (
                <div
                  className={`p-2.5 rounded-xl text-[11px] font-bold flex items-center gap-2 ${
                    meetsRetention
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {meetsRetention ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      GWA {parsedGwa.toFixed(2)} meets standard QCYDO retention threshold (≤ 2.50).
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      GWA above 2.50 will be routed to QCYDO Academic Supervisor for review.
                    </>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">Mobile Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09XX XXX XXXX"
                    className="w-full h-11 px-3 rounded-xl bg-background border border-border text-xs text-foreground focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">QC Barangay</label>
                  <input
                    type="text"
                    value={barangay}
                    onChange={(e) => setBarangay(e.target.value)}
                    placeholder="e.g. Batasan Hills"
                    className="w-full h-11 px-3 rounded-xl bg-background border border-border text-xs text-foreground focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            </MobileCard>

            {/* Required Renewal Documents (COR + COG) */}
            <MobileCard className="p-4 space-y-3">
              <div>
                <h3 className="font-heading font-extrabold text-sm text-foreground">
                  Required Renewal Documents
                </h3>
                <p className="text-[11px] text-muted mt-0.5">
                  Scan to PDF or attach clear registrar-issued copies (Citizen&apos;s Charter Service 2)
                </p>
              </div>

              {([
                {
                  slot: 'cor' as const,
                  title: 'Latest Certificate of Registration (COR)',
                  hint: 'Official enrollment proof for the incoming semester',
                  doc: corDoc,
                },
                {
                  slot: 'cog' as const,
                  title: 'Official Certificate of Grades (COG)',
                  hint: 'Previous term grade sheet showing GWA & passed units',
                  doc: cogDoc,
                },
              ]).map((req) => (
                <div
                  key={req.slot}
                  className={`p-3 rounded-2xl border space-y-2 ${
                    req.doc
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                      : 'bg-background border-border'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-foreground">{req.title}</p>
                      <p className="text-[11px] text-muted mt-0.5">
                        {req.doc ? `${req.doc.name} • ${req.doc.size}` : req.hint}
                      </p>
                    </div>
                    <StatusPill
                      label={req.doc ? 'Attached' : 'Required'}
                      tone={req.doc ? 'success' : 'warning'}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-compact-touch="true"
                      onClick={() => {
                        tapHaptic();
                        setScannerSlot(req.slot);
                      }}
                      className="flex-1 h-9 px-3 rounded-xl bg-primary text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ScanLine className="h-3.5 w-3.5" />
                      {req.doc ? 'Rescan PDF' : 'Scan to PDF'}
                    </button>
                    <label className="h-9 px-3 rounded-xl bg-surface border border-border text-[11px] font-bold text-foreground inline-flex items-center justify-center gap-1 cursor-pointer">
                      <UploadCloud className="h-3.5 w-3.5 text-primary" /> File
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleFileAttach(req.slot, e.target.files?.[0] || null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </MobileCard>

            {/* Mandatory Confirmation Checkbox */}
            <MobileCard className="p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded accent-[#1D4ED8] shrink-0"
                />
                <span className="text-[11.5px] text-foreground leading-relaxed">
                  I confirm that my academic grades, enrollment status, and Quezon City residency details are true and authorize QCYDO to verify my renewal documents with my partner school under the Data Privacy Act of 2012 (RA 10173).
                </span>
              </label>
            </MobileCard>

            <MobileButton
              type="submit"
              size="lg"
              loading={submitting}
              disabled={!confirmed || !corDoc || !cogDoc}
              className="w-full"
            >
              <FileText className="h-4 w-4" /> Submit Scholarship Renewal{' '}
              <ArrowRight className="h-4 w-4" />
            </MobileButton>
          </form>
        )}
      </div>

      {scannerSlot && (
        <Suspense fallback={null}>
          <DocumentScannerModal
            open={Boolean(scannerSlot)}
            initialCategory={
              scannerSlot === 'cor'
                ? 'Certificate of Registration (COR)'
                : 'Certificate of Grades (COG) / Transcript'
            }
            initialName={
              scannerSlot === 'cor'
                ? `COR_${targetTerm.replace(/[^A-Za-z0-9]+/g, '_')}`
                : `COG_${targetTerm.replace(/[^A-Za-z0-9]+/g, '_')}`
            }
            modeLabel={scannerSlot === 'cor' ? 'Scan Renewal COR' : 'Scan Renewal Grades (COG)'}
            onClose={() => setScannerSlot(null)}
            onConfirm={handleScanComplete}
          />
        </Suspense>
      )}
    </div>
  );
};
