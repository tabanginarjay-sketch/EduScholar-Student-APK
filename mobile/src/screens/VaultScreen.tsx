import React, { useEffect, useState, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import {
  UploadCloud,
  FileText,
  Eye,
  Download,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Camera,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
  ScanLine,
  MessageSquareWarning,
  Info,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getMyDocuments,
  getMyApplications,
  getMyScholarRecord,
  getScholarships,
  uploadVaultDocument,
  resubmitVaultDocument,
  deleteVaultDocument,
} from '../api/endpoints';
import type { VaultDocument, ScholarshipProgram } from '../types';
import { formatShortDate } from '../utils/sixStage';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import {
  tapHaptic,
  hapticSuccess,
  hapticWarning,
  hapticError,
  hapticSelection,
} from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import type { ScannedDocumentResult } from '../components/DocumentScannerModal';
import {
  MobileCard,
  StatusPill,
  BottomSheet,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
  CollapsingTitle,
} from '../components/MobilePrimitives';

const DocumentScannerModal = lazy(() =>
  import('../components/DocumentScannerModal').then((m) => ({ default: m.DocumentScannerModal }))
);
import {
  PullToRefresh,
  StaggerList,
  StaggerItem,
  AnimatedProgressBar,
  AnimatedCheckmark,
  ShakeOnError,
} from '../components/MotionPrimitives';

const CATEGORIES = [
  'Valid School ID / Resident ID',
  'Barangay Certificate of Residency',
  'Certificate of Registration (COR)',
  'Certificate of Grades (COG) / Transcript',
  'Proof of Income / Indigency',
  'Endorsement / Recommendation Letter',
  'Supporting Document',
] as const;

interface ChecklistSpec {
  id: string;
  label: string;
  category: string;
  instruction: string;
  keywords: RegExp;
}

const DEFAULT_CHECKLIST: ChecklistSpec[] = [
  {
    id: 'qcid',
    label: 'QCitizen ID or Valid School ID',
    category: 'Valid School ID / Resident ID',
    instruction: 'Clear front photo showing your full name, photo, and Quezon City / school ID number.',
    keywords: /qcitizen|school id|valid id|resident id|student id|qc id/i,
  },
  {
    id: 'residency',
    label: 'Barangay Certificate of Residency',
    category: 'Barangay Certificate of Residency',
    instruction: 'Recent Quezon City Barangay Clearance or Certificate of Residency with official seal.',
    keywords: /barangay|residency|voter/i,
  },
  {
    id: 'cor-cog',
    label: 'Official Grades (COG) & Enrollment (COR)',
    category: 'Certificate of Grades (COG) / Transcript',
    instruction: 'Registrar-certified Certificate of Registration or Grade Report showing GWA and units.',
    keywords: /grade|cog|cor|registration|transcript|enrollment|tor/i,
  },
  {
    id: 'income',
    label: 'Proof of Income / Indigency',
    category: 'Proof of Income / Indigency',
    instruction: 'Latest BIR ITR, Certificate of Indigency, or 4Ps Pantawid ID from Barangay/DSWD.',
    keywords: /income|indigency|itr|tax|4ps|financial/i,
  },
];

function buildChecklistForProgram(program: ScholarshipProgram | null): ChecklistSpec[] {
  const reqDocs: Array<{ title: string; description?: string }> = Array.isArray(program?.required_documents)
    ? program.required_documents
      .map((item) => {
        if (typeof item === 'string') {
          return { title: item.trim() };
        }
        const title = (item?.label || item?.name || '').trim();
        const description = typeof item?.description === 'string' ? item.description.trim() : undefined;
        return { title, description };
      })
      .filter((x) => x.title.length > 0)
    : [];

  if (reqDocs.length === 0) return DEFAULT_CHECKLIST;

  return reqDocs.map((reqItem, idx) => {
    const t = reqItem.title;
    const matchedDefault = DEFAULT_CHECKLIST.find((d) => d.keywords.test(t));
    if (matchedDefault) {
      return {
        id: `prog-req-${idx}`,
        label: t,
        category: matchedDefault.category,
        instruction: reqItem.description || matchedDefault.instruction,
        keywords: matchedDefault.keywords,
      };
    }
    const tokens = t
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w: string) => w.length >= 4 && !['with', 'from', 'your', 'copy', 'latest', 'official', 'proof'].includes(w));
    const rx = tokens.length > 0 ? new RegExp(tokens.slice(0, 4).join('|'), 'i') : new RegExp(t.slice(0, 12), 'i');
    const inferredCat = /endorsement|recommend|dean|coach/i.test(t)
      ? 'Endorsement / Recommendation Letter'
      : /cor|registration|enroll/i.test(t)
        ? 'Certificate of Registration (COR)'
        : /grade|tor|transcript|cog/i.test(t)
          ? 'Certificate of Grades (COG) / Transcript'
          : 'Supporting Document';

    return {
      id: `prog-req-${idx}`,
      label: t,
      category: inferredCat,
      instruction: reqItem.description || `Upload a clear, complete scan of your ${t} with all 4 corners visible.`,
      keywords: rx,
    };
  });
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type ChecklistState = 'approved' | 'pending' | 'submitted' | 'rejected' | 'missing';

export const VaultScreen: React.FC = () => {
  const [docs, setDocs] = useState<VaultDocument[]>([]);
  const [activeAppId, setActiveAppId] = useState<string | undefined>(undefined);
  const [activeProgram, setActiveProgram] = useState<ScholarshipProgram | null>(null);
  const [programLabel, setProgramLabel] = useState<string>('Quezon City Scholarship Program');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'action' | 'approved' | 'pending'>('all');

  // Manual file upload sheet (for existing PDFs / device files)
  const [uploadOpen, setUploadOpen] = useState(false);
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [docName, setDocName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadConfirmedName, setUploadConfirmedName] = useState<string | null>(null);
  const pickerRef = useRef<HTMLInputElement | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Built-in Document Scanner modal state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerCategory, setScannerCategory] = useState<string>(CATEGORIES[0]);
  const [scannerName, setScannerName] = useState('');
  const [resubmitTarget, setResubmitTarget] = useState<VaultDocument | null>(null);
  const [scannerUploading, setScannerUploading] = useState(false);

  // Preview / Action sheet
  const [preview, setPreview] = useState<VaultDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const [docsRes, appsRes, regRes, schRes] = await Promise.allSettled([
        getMyDocuments(),
        getMyApplications(),
        getMyScholarRecord(),
        getScholarships(),
      ]);

      if (docsRes.status === 'rejected' && appsRes.status === 'rejected') {
        setError(
          toFriendlyErrorMessage(
            docsRes.reason,
            "We're temporarily unable to load your Document Vault. Please try again."
          )
        );
        setLoading(false);
        return false;
      }

      const vaultList: VaultDocument[] =
        docsRes.status === 'fulfilled' && Array.isArray(docsRes.value.data)
          ? docsRes.value.data.map((d: any) => ({
            id: String(d.id),
            name: d.name || d.file_name || 'document.pdf',
            category: d.category || 'Supporting Document',
            uploadDate: d.upload_date || d.created_at || new Date().toISOString(),
            status:
              d.status === 'verified'
                ? 'verified'
                : d.status === 'rejected'
                  ? 'rejected'
                  : 'pending',
            size: d.size || '—',
            file_data: d.file_data,
            file_path: d.file_path,
            mime_type: d.mime_type,
            remarks: d.remarks,
            reviewer_feedback: d.reviewer_feedback || d.remarks || null,
            reviewer_name: d.reviewer_name || null,
            reviewed_at: d.reviewed_at || null,
            resubmission_of_id: d.resubmission_of_id || null,
            source: 'vault',
          }))
          : [];

      const apps =
        appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data)
          ? appsRes.value.data
          : [];
      const reg = regRes.status === 'fulfilled' ? regRes.value.data : null;
      const allPrograms =
        schRes.status === 'fulfilled' && Array.isArray(schRes.value.data)
          ? schRes.value.data
          : [];

      // Match actual scholarship program to build dynamic program-specific checklist
      const targetProgramId = apps[0]?.program_id || reg?.program_id || '';
      const targetProgramName =
        apps[0]?.program_name || apps[0]?.title || reg?.program_name || '';
      if (apps[0]?.id) setActiveAppId(String(apps[0].id));

      const matchedProg =
        allPrograms.find(
          (p) =>
            (targetProgramId &&
              (String(p.program_code).toLowerCase() === String(targetProgramId).toLowerCase() ||
                String(p.id) === String(targetProgramId))) ||
            (targetProgramName &&
              p.title.toLowerCase().includes(targetProgramName.toLowerCase().slice(0, 14)))
        ) || null;
      setActiveProgram(matchedProg);
      setProgramLabel(
        matchedProg?.title || targetProgramName || 'Quezon City Scholarship Program'
      );

      const appDocs: VaultDocument[] = [];
      const seenNames = new Set(vaultList.map((v) => v.name.toLowerCase()));
      apps.forEach((app) => {
        if (!Array.isArray(app.documents_submitted)) return;
        app.documents_submitted.forEach((d: any, idx: number) => {
          const name = d.name || d.label || d.fileName || `Requirement ${idx + 1}`;
          if (seenNames.has(name.toLowerCase())) return;
          appDocs.push({
            id: String(d.id || `app-${app.id}-${idx}`),
            name,
            category: d.category || 'Application Requirement',
            uploadDate: d.uploadDate || app.submission_date || app.created_at || '',
            status:
              d.status === 'verified'
                ? 'verified'
                : d.status === 'rejected'
                  ? 'rejected'
                  : 'pending',
            size: d.size || '—',
            file_data: d.fileData || d.file_data,
            mime_type: d.mimeType || d.mime_type,
            remarks: d.remarks,
            reviewer_feedback: d.reviewer_feedback || d.remarks || null,
            source: 'application',
          });
        });
      });

      setDocs([...vaultList, ...appDocs]);
      return true;
    } catch (err: any) {
      setError(toFriendlyErrorMessage(err, "We're temporarily unable to load your Document Vault."));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const programChecklist = useMemo(
    () => buildChecklistForProgram(activeProgram),
    [activeProgram]
  );

  // Track which rejected documents already have a newer replacement submitted
  const supersededIds = useMemo(() => {
    const s = new Set<string>();
    docs.forEach((d) => {
      if (d.resubmission_of_id) s.add(String(d.resubmission_of_id));
    });
    return s;
  }, [docs]);

  const checklistWithState = useMemo(() => {
    return programChecklist.map((spec) => {
      // Find newest non-superseded matching document
      const matches = docs.filter((d) =>
        spec.keywords.test(`${d.category} ${d.name}`)
      );
      const preferred =
        matches.find((m) => m.status === 'verified') ||
        matches.find((m) => m.status === 'pending') ||
        matches.find((m) => m.status === 'rejected' && !supersededIds.has(m.id)) ||
        matches[0] ||
        null;

      let state: ChecklistState = 'missing';
      if (preferred) {
        if (preferred.status === 'verified') state = 'approved';
        else if (preferred.status === 'rejected') state = 'rejected';
        else if (preferred.source === 'application') state = 'submitted';
        else state = 'pending';
      }

      return { ...spec, doc: preferred, state };
    });
  }, [programChecklist, docs, supersededIds]);

  const completedChecklistCount = checklistWithState.filter(
    (c) => c.state === 'approved' || c.state === 'pending' || c.state === 'submitted'
  ).length;
  const activeRejectedDocs = docs.filter(
    (d) => d.status === 'rejected' && !supersededIds.has(d.id)
  );

  const warnedRejectCountRef = useRef<number>(0);
  useEffect(() => {
    if (activeRejectedDocs.length > 0 && activeRejectedDocs.length !== warnedRejectCountRef.current) {
      warnedRejectCountRef.current = activeRejectedDocs.length;
      hapticWarning();
    }
  }, [activeRejectedDocs.length]);

  const filteredDocs = useMemo(() => {
    if (filterTab === 'action') return activeRejectedDocs;
    if (filterTab === 'approved') return docs.filter((d) => d.status === 'verified');
    if (filterTab === 'pending') return docs.filter((d) => d.status === 'pending');
    return docs;
  }, [docs, activeRejectedDocs, filterTab]);

  const launchScanner = (cat: string, suggestedName = '', replaceDoc: VaultDocument | null = null) => {
    tapHaptic();
    setScannerCategory(cat);
    setScannerName(suggestedName);
    setResubmitTarget(replaceDoc);
    setScannerOpen(true);
  };

  const openFileUploadFor = (cat: string) => {
    tapHaptic();
    setCategory(cat);
    setDocName('');
    setFile(null);
    setFilePreview(null);
    setUploadOpen(true);
  };

  const handleScannerConfirm = async (scan: ScannedDocumentResult) => {
    setScannerUploading(true);
    try {
      if (resubmitTarget && resubmitTarget.source === 'vault') {
        await resubmitVaultDocument(resubmitTarget.id, {
          name: scan.name,
          category: scan.category,
          size: scan.sizeLabel,
          fileData: scan.dataUrl,
          mimeType: scan.mimeType,
        });
        hapticSuccess();
        playSound('uploadComplete');
        toast.success('Corrected document scan submitted for review!');
      } else {
        await uploadVaultDocument({
          name: scan.name,
          category: scan.category,
          size: scan.sizeLabel,
          fileData: scan.dataUrl,
          mimeType: scan.mimeType,
          applicationId: activeAppId,
        });
        hapticSuccess();
        playSound('uploadComplete');
        toast.success(
          scan.mimeType === 'application/pdf'
            ? 'Scanned PDF uploaded to your Document Vault!'
            : 'Enhanced document image uploaded!'
        );
      }
      setUploadConfirmedName(scan.name);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setUploadConfirmedName(null), 4000);
      setScannerOpen(false);
      setResubmitTarget(null);
      setPreview(null);
      await load();
    } catch (err: any) {
      hapticError();
      playSound('error');
      toast.error(
        toFriendlyErrorMessage(err, 'Could not upload your scanned document right now.')
      );
    } finally {
      setScannerUploading(false);
    }
  };

  const handleFileChosen = (chosen: File | null) => {
    setFile(chosen);
    if (!chosen) {
      setFilePreview(null);
      return;
    }
    if (!docName.trim()) setDocName(chosen.name);
    if (chosen.type.startsWith('image/')) {
      setFilePreview(URL.createObjectURL(chosen));
    } else {
      setFilePreview(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      playSound('error', { fromUserGesture: true });
      hapticError();
      toast.error('Please choose a PDF or image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      playSound('error', { fromUserGesture: true });
      hapticError();
      toast.error('File exceeds the 10 MB limit.');
      return;
    }
    setUploading(true);
    setUploadProgress(28);
    try {
      const { dataUrl, approxBytes, mimeType } = await compressImageToDataUrl(file, 1200, 0.8);
      setUploadProgress(68);
      const uploadedName = docName.trim() || file.name;
      await uploadVaultDocument({
        name: uploadedName,
        category,
        size: formatSize(approxBytes),
        fileData: dataUrl,
        mimeType,
        applicationId: activeAppId,
      });
      setUploadProgress(100);
      hapticSuccess();
      playSound('uploadComplete');
      toast.success('Document uploaded for verification!');
      setUploadConfirmedName(uploadedName);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setUploadConfirmedName(null), 4000);
      setUploadOpen(false);
      setFile(null);
      setFilePreview(null);
      setDocName('');
      await load();
    } catch (err: any) {
      hapticError();
      playSound('error');
      toast.error(toFriendlyErrorMessage(err, 'Could not upload your document right now.'));
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDelete = async (doc: VaultDocument) => {
    if (doc.source !== 'vault') {
      toast.info('Submitted application files can be replaced rather than deleted.');
      return;
    }
    setDeleting(true);
    try {
      await deleteVaultDocument(doc.id);
      toast.success('Document removed.');
      setPreview(null);
      await load();
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not remove this document right now.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleDownload = (doc: VaultDocument) => {
    const url = doc.file_data || doc.file_path;
    if (!url) {
      toast.info('File download is unavailable for this record.');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    a.click();
  };

  const stateBadge = (state: ChecklistState) => {
    switch (state) {
      case 'approved':
        return <StatusPill label="Approved" tone="success" />;
      case 'submitted':
        return <StatusPill label="Submitted" tone="info" />;
      case 'pending':
        return <StatusPill label="Pending Review" tone="warning" />;
      case 'rejected':
        return <StatusPill label="Rejected" tone="danger" />;
      default:
        return <StatusPill label="Missing" tone="neutral" />;
    }
  };

  return (
    <PullToRefresh onRefresh={load}>
      <div className="px-4 py-4 space-y-4">
        {/* Collapsing Header & Primary Scan/Upload Pill Row */}
        <div className="space-y-3">
          <CollapsingTitle
            title="Documents"
            subtitle="Smart checklist, PDF scanner & reviewer feedback"
            rightSlot={
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="Refresh documents"
                  data-compact-touch="true"
                  onClick={() => void load()}
                  className="h-9 w-9 rounded-full glass-tile inline-flex items-center justify-center text-[#1D4ED8] dark:text-sky-200 cursor-pointer shrink-0 active:scale-95 transition-transform"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  data-compact-touch="true"
                  onClick={() => openFileUploadFor(CATEGORIES[0])}
                  className="h-9 px-3.5 rounded-full glass-pill-blue glass-sheen text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer shrink-0"
                >
                  <UploadCloud className="h-3.5 w-3.5" /> Upload
                </button>
              </div>
            }
          />

          {/* Soft Blue Liquid Glass Reassurance & Built-in PDF Scanner Callout */}
          <div className="p-3.5 rounded-[22px] glass-surface flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(29,78,216,0.45)]">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-foreground leading-snug">
                  Complete your requirements to keep your application active.
                </p>
                <p className="text-[11px] text-muted mt-0.5">
                  Auto-crop &amp; export crisp PDFs with your phone camera
                </p>
              </div>
            </div>
            <button
              type="button"
              data-compact-touch="true"
              onClick={() => launchScanner(CATEGORIES[0], 'EduScholar_Scan')}
              className="h-9 px-3 rounded-xl glass-tile glass-sheen text-[#1D4ED8] dark:text-sky-200 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              <ScanLine className="h-3.5 w-3.5" /> Scan to PDF
            </button>
          </div>
        </div>

        {/* Confirmed Upload Feedback Banner (only rendered after real backend confirmation) */}
        {uploadConfirmedName && (
          <div className="p-3.5 rounded-2xl glass-surface border border-blue-400/45 flex items-center gap-2.5 text-xs font-bold text-[#1D4ED8] dark:text-sky-200">
            <span className="h-7 w-7 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
              <AnimatedCheckmark size={15} className="text-white" strokeWidth={2.8} />
            </span>
            <span className="min-w-0 truncate">
              {uploadConfirmedName} uploaded &amp; queued for verification
            </span>
          </div>
        )}

        {/* Rejected Document Reviewer Feedback Callout */}
        {activeRejectedDocs.length > 0 && (
          <ShakeOnError triggerKey={activeRejectedDocs.length}>
            <MobileCard className="p-4 border-rose-300/90 dark:border-rose-800/70 bg-rose-50/75 dark:bg-rose-950/30 space-y-3">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
                <MessageSquareWarning className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                  {activeRejectedDocs.length === 1
                    ? '1 Document Needs Correction'
                    : `${activeRejectedDocs.length} Documents Need Correction`}
                </p>
                <p className="text-[11.5px] font-bold text-foreground truncate">
                  {activeRejectedDocs[0].name}
                </p>
                <p className="text-[11px] text-rose-800 dark:text-rose-300 leading-relaxed">
                  <strong>Reviewer Feedback:</strong>{' '}
                  {activeRejectedDocs[0].reviewer_feedback ||
                    'This document could not be verified. Please scan a clearer copy with all corners visible.'}
                </p>
              </div>
            </div>
            <MobileButton
              variant="danger"
              size="sm"
              className="w-full"
              onClick={() =>
                launchScanner(
                  activeRejectedDocs[0].category,
                  `${activeRejectedDocs[0].name.replace(/\.[^.]+$/, '')}_Corrected`,
                  activeRejectedDocs[0]
                )
              }
            >
              <Camera className="h-4 w-4" /> Scan &amp; Resubmit Replacement
            </MobileButton>
          </MobileCard>
          </ShakeOnError>
        )}

        {/* Smart Program-Based Document Checklist */}
        <MobileCard className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-primary">
                <Sparkles className="h-3 w-3" /> Smart Document Checklist
              </div>
              <p className="text-xs font-extrabold text-foreground mt-0.5 truncate">
                {programLabel}
              </p>
            </div>
            <span className="text-xs font-extrabold text-primary tabular-nums shrink-0">
              {completedChecklistCount}/{checklistWithState.length}
            </span>
          </div>

          <AnimatedProgressBar
            percent={
              checklistWithState.length > 0
                ? (completedChecklistCount / checklistWithState.length) * 100
                : 0
            }
            colorClass={
              completedChecklistCount >= checklistWithState.length ? 'bg-emerald-500' : 'bg-primary'
            }
          />

          <div className="space-y-2.5">
            {checklistWithState.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-2xl border space-y-2 ${item.state === 'rejected'
                  ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60'
                  : item.state === 'approved'
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900/50'
                    : 'bg-background border-border/80'
                  }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {item.state === 'approved' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : item.state === 'rejected' ? (
                      <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                    ) : item.state === 'pending' || item.state === 'submitted' ? (
                      <Clock className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <Info className="h-4 w-4 text-muted shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-foreground leading-snug">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-muted leading-relaxed mt-0.5">
                        {item.instruction}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">{stateBadge(item.state)}</div>
                </div>

                {/* Exact Reviewer Feedback inside Checklist Item if Rejected */}
                {item.state === 'rejected' && item.doc?.reviewer_feedback && (
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-black/25 border border-rose-200/80 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200 leading-relaxed">
                    <strong>Reviewer Note:</strong> {item.doc.reviewer_feedback}
                  </div>
                )}

                {(item.state === 'missing' || item.state === 'rejected') && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      data-compact-touch="true"
                      onClick={() =>
                        launchScanner(
                          item.category,
                          item.label.replace(/[^A-Za-z0-9]+/g, '_'),
                          item.state === 'rejected' ? item.doc : null
                        )
                      }
                      className="flex-1 h-9 px-3 rounded-xl bg-primary text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {item.state === 'rejected' ? 'Rescan & Resubmit' : 'Scan to PDF'}
                    </button>
                    <button
                      type="button"
                      data-compact-touch="true"
                      onClick={() => openFileUploadFor(item.category)}
                      className="h-9 px-3 rounded-xl glass-tile text-[11px] font-bold text-foreground inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <UploadCloud className="h-3.5 w-3.5 text-primary" /> File
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </MobileCard>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {([
            { id: 'all', label: `All Files (${docs.length})` },
            ...(activeRejectedDocs.length > 0
              ? [{ id: 'action' as const, label: `Needs Fix (${activeRejectedDocs.length})` }]
              : []),
            { id: 'approved', label: 'Approved' },
            { id: 'pending', label: 'Pending' },
          ] as const).map((chip) => (
            <button
              key={chip.id}
              type="button"
              data-compact-touch="true"
              onClick={() => {
                hapticSelection();
                setFilterTab(chip.id);
              }}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${filterTab === chip.id
                ? 'glass-pill-blue text-white'
                : 'glass-tile text-muted hover:text-foreground'
                }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Uploaded Documents List */}
        {loading ? (
          <MobileLoading label="Loading your documents..." cards={3} />
        ) : error ? (
          <MobileError message={error} onRetry={load} />
        ) : filteredDocs.length === 0 ? (
          <MobileEmpty
            icon={<FolderOpen className="h-7 w-7" />}
            title="No Documents in This View"
            description="Tap Scan to PDF above to capture, crop, enhance, and submit your scholarship requirements."
            action={
              <MobileButton
                size="sm"
                onClick={() => launchScanner(CATEGORIES[0], 'EduScholar_Scan')}
              >
                <ScanLine className="h-4 w-4" /> Scan First Document
              </MobileButton>
            }
          />
        ) : (
          <StaggerList className="space-y-2.5">
            {filteredDocs.map((doc) => {
              const isPdf = doc.mime_type?.includes('pdf') || /\.pdf$/i.test(doc.name);
              const isSuperseded = supersededIds.has(doc.id);
              return (
                <StaggerItem key={`${doc.source}-${doc.id}`}>
                  <MobileCard
                    onClick={() => setPreview(doc)}
                    className="p-3.5 space-y-2"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 border ${doc.status === 'rejected'
                          ? 'bg-rose-50 border-rose-200/70 dark:bg-rose-950/60 dark:border-rose-800/50 text-rose-600 dark:text-rose-300'
                          : doc.status === 'pending'
                            ? 'bg-amber-50 border-amber-200/70 dark:bg-amber-950/55 dark:border-amber-800/50 text-amber-700 dark:text-amber-300'
                            : isPdf
                              ? 'bg-[#EBF3FF] border-blue-200/70 dark:bg-blue-950/60 dark:border-blue-800/50 text-primary'
                              : 'bg-emerald-50 border-emerald-200/70 dark:bg-emerald-950/60 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300'
                          }`}
                      >
                        {isPdf ? <FileText className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-foreground truncate">{doc.name}</p>
                        <p className="text-[11px] text-muted truncate mt-0.5">
                          {doc.category} • {doc.size}
                        </p>
                        <p className="text-[10px] text-muted mt-0.5">
                          Uploaded {formatShortDate(doc.uploadDate)}
                          {doc.resubmission_of_id ? ' • Resubmitted Copy' : ''}
                        </p>
                      </div>

                      <div className="shrink-0">
                        <StatusPill
                          label={
                            isSuperseded
                              ? 'Replaced'
                              : doc.status === 'verified'
                                ? 'Approved'
                                : doc.status === 'rejected'
                                  ? 'Rejected'
                                  : 'Pending'
                          }
                          tone={
                            isSuperseded
                              ? 'neutral'
                              : doc.status === 'verified'
                                ? 'success'
                                : doc.status === 'rejected'
                                  ? 'danger'
                                  : 'warning'
                          }
                        />
                      </div>
                    </div>

                    {doc.reviewer_feedback && (
                      <div
                        className={`p-2.5 rounded-xl text-[11px] leading-relaxed ${doc.status === 'rejected'
                          ? 'bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200 border border-rose-200/70 dark:border-rose-900/50'
                          : 'bg-surface-2 text-muted'
                          }`}
                      >
                        <strong>
                          {doc.reviewer_name ? `${doc.reviewer_name}: ` : 'Reviewer Feedback: '}
                        </strong>
                        {doc.reviewer_feedback}
                      </div>
                    )}
                  </MobileCard>
                </StaggerItem>
              );
            })}
          </StaggerList>
        )}

        {/* Built-In Camera Document Scanner & PDF Exporter (Lazy-loaded chunk) */}
        {scannerOpen && (
          <Suspense fallback={null}>
            <DocumentScannerModal
              open={scannerOpen}
              initialCategory={scannerCategory}
              initialName={scannerName}
              categories={CATEGORIES}
              modeLabel={resubmitTarget ? 'Scan Replacement Document' : 'Built-in Document Scanner'}
              submitting={scannerUploading}
              onClose={() => {
                setScannerOpen(false);
                setResubmitTarget(null);
              }}
              onConfirm={handleScannerConfirm}
            />
          </Suspense>
        )}

        {/* Direct File Upload Sheet (PDF / Existing Image) */}
        <BottomSheet
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          title="Upload Existing File"
          subtitle="Choose a PDF or photo from your phone (max 10 MB)"
        >
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <input
              ref={pickerRef}
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setUploadOpen(false);
                  launchScanner(category, docName || category.replace(/[^A-Za-z0-9]+/g, '_'));
                }}
                className="min-h-[82px] rounded-2xl border-2 border-dashed border-primary/45 bg-blue-50/60 dark:bg-blue-950/30 flex flex-col items-center justify-center gap-1.5 text-primary cursor-pointer"
              >
                <ScanLine className="h-5 w-5" />
                <span className="text-xs font-extrabold">Use PDF Scanner</span>
              </button>

              <button
                type="button"
                onClick={() => pickerRef.current?.click()}
                className="min-h-[82px] rounded-2xl border-2 border-dashed border-border bg-background flex flex-col items-center justify-center gap-1.5 text-foreground cursor-pointer"
              >
                <UploadCloud className="h-5 w-5 text-primary" />
                <span className="text-xs font-extrabold">Choose File</span>
              </button>
            </div>

            {file && (
              <div className="p-3 rounded-2xl bg-background border border-border flex items-center gap-3">
                {filePreview ? (
                  <img
                    src={filePreview}
                    alt="Preview"
                    className="h-12 w-12 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-foreground truncate">{file.name}</p>
                  <p className="text-[11px] text-muted">{formatSize(file.size)}</p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">Requirement Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-background border border-border text-xs text-foreground focus:outline-none focus:border-primary"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">Document Label</label>
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="e.g. COR_AY2026_1stSem.pdf"
                className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            {uploading && uploadProgress > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-primary">
                  <span>{uploadProgress < 65 ? 'Optimizing file...' : 'Uploading to Vault...'}</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <AnimatedProgressBar percent={uploadProgress} colorClass="bg-primary" />
              </div>
            )}

            <MobileButton type="submit" size="lg" loading={uploading} className="w-full">
              Upload to Document Vault
            </MobileButton>
          </form>
        </BottomSheet>

        {/* Document Preview & Feedback Sheet */}
        <BottomSheet
          open={Boolean(preview)}
          onClose={() => setPreview(null)}
          title={preview?.name || 'Document'}
          subtitle={preview ? `${preview.category} • ${preview.size}` : undefined}
        >
          {preview && (
            <div className="space-y-4">
              {preview.file_data && preview.mime_type?.startsWith('image/') ? (
                <div className="rounded-2xl overflow-hidden border border-border bg-black/5">
                  <img
                    src={preview.file_data}
                    alt={preview.name}
                    className="w-full max-h-[260px] object-contain"
                  />
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-surface-2 text-center space-y-2">
                  <Eye className="h-7 w-7 text-primary mx-auto" />
                  <p className="text-xs font-bold text-foreground">
                    {preview.mime_type?.includes('pdf') ? 'PDF Document Ready' : 'Document Stored'}
                  </p>
                  <p className="text-[11px] text-muted">
                    Status:{' '}
                    <strong className="capitalize">
                      {preview.status === 'verified' ? 'Approved' : preview.status}
                    </strong>
                  </p>
                </div>
              )}

              {preview.reviewer_feedback && (
                <div
                  className={`p-3.5 rounded-2xl text-xs leading-relaxed space-y-1 ${preview.status === 'rejected'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
                    : 'bg-surface-2 text-foreground'
                    }`}
                >
                  <p className="font-extrabold">
                    Authorized Reviewer Feedback
                    {preview.reviewer_name ? ` (${preview.reviewer_name})` : ''}
                  </p>
                  <p>{preview.reviewer_feedback}</p>
                </div>
              )}

              {preview.status !== 'verified' && preview.source === 'vault' && (
                <MobileButton
                  size="md"
                  className="w-full"
                  onClick={() =>
                    launchScanner(
                      preview.category,
                      `${preview.name.replace(/\.[^.]+$/, '')}_Corrected`,
                      preview
                    )
                  }
                >
                  <ScanLine className="h-4 w-4" /> Scan &amp; Resubmit Replacement
                </MobileButton>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <MobileButton variant="outline" onClick={() => handleDownload(preview)}>
                  <Download className="h-4 w-4" /> Download
                </MobileButton>
                <MobileButton
                  variant="danger"
                  loading={deleting}
                  disabled={preview.source !== 'vault'}
                  onClick={() => void handleDelete(preview)}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </MobileButton>
              </div>
            </div>
          )}
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
