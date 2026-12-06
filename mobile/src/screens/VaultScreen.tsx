import React, { useEffect, useState, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  UploadCloud,
  FileText,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  Camera,
  FolderOpen,
  Image as ImageIcon,
  ScanLine,
  MessageSquareWarning,
  Info,
  Sparkles,
  ShieldCheck,
  Award,
  ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { observeOffscreenPause } from '../utils/devicePerf';
import {
  getMyDocuments,
  getMyApplications,
  getMyScholarRecord,
  getScholarships,
  uploadVaultDocument,
  resubmitVaultDocument,
  updateVaultDocumentCategory,
  deleteVaultDocument,
} from '../api/endpoints';
import type { VaultDocument, ScholarshipProgram, DocumentValidationResult } from '../types';
import { formatShortDate, getInitials } from '../utils/sixStage';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { analyzeImageQuality } from '../utils/documentQualityCheck';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import {
  tapHaptic,
  hapticSuccess,
  hapticWarning,
  hapticError,
  hapticSelection,
} from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { buildCacheKey, readScreenCache, writeScreenCache } from '../utils/screenCache';
import type { ScannedDocumentResult } from '../components/DocumentScannerModal';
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
  AnimatedProgressBar,
  AnimatedCheckmark,
  ShakeOnError,
  NotificationBellButton,
  GovServeLiquidWave,
  GovServeRibbonAccent,
  EASE_SMOOTH,
} from '../components/MotionPrimitives';
import { LiquidGlassCard } from '../components/LiquidGlassPrimitives';
import {
  DocumentViewerModal,
  getDocumentImageThumb,
  resolveDocumentPreviewKind,
} from '../components/DocumentViewerModal';

const DocumentScannerModal = lazy(() =>
  import('../components/DocumentScannerModal').then((m) => ({ default: m.DocumentScannerModal }))
);

const CATEGORIES = [
  'Certificate of Registration (COR)',
  'Valid School ID / Resident ID',
  'Certificate of Grades (COG) / Transcript',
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
    id: 'cor',
    label: 'Certificate of Registration (COR)',
    category: 'Certificate of Registration (COR)',
    instruction:
      'Official Registrar-certified Certificate of Registration (COR) showing your enrolled units and current term.',
    keywords: /cor|certificate of registration|registration|enrollment/i,
  },
  {
    id: 'school-id',
    label: 'School ID',
    category: 'Valid School ID / Resident ID',
    instruction:
      'Clear front photo of your valid School ID showing your full name, photo, and student ID number.',
    keywords: /school id|student id|valid id|qcitizen|resident id|qc id/i,
  },
  {
    id: 'tor',
    label: 'Transcript of Records (TOR)',
    category: 'Certificate of Grades (COG) / Transcript',
    instruction:
      'Registrar-certified Transcript of Records (TOR) or Certificate of Grades (COG) showing your academic standing and GWA.',
    keywords: /tor|transcript|grade|cog|form 137|form 138/i,
  },
];

function buildChecklistForProgram(_program: ScholarshipProgram | null): ChecklistSpec[] {
  return DEFAULT_CHECKLIST;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const VERIFICATION_STAGES = [
  'Uploading file...',
  'Scanning document...',
  'Running OCR & QR check...',
  'Matching scholarship requirement...',
  'Screening authenticity & quality...',
  'Verification checklist ready.',
] as const;

type ChecklistState = 'approved' | 'pending' | 'submitted' | 'rejected' | 'missing';

interface UploadValidationFeedback {
  expectedCategory: string;
  fileName: string;
  message: string;
  validation?: DocumentValidationResult | null;
}

interface VaultCacheSnapshot {
  docs: VaultDocument[];
  activeAppId?: string;
  activeProgram: ScholarshipProgram | null;
  programLabel: string;
  grantAmount: number | null;
}

export const VaultScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unreadCount } = useRealtime();
  const prefersReduced = useReducedMotion();

  const vaultCacheKey = useMemo(() => buildCacheKey('vault', user?.id), [user?.id]);
  const cachedVault = useMemo(
    () => readScreenCache<VaultCacheSnapshot>(vaultCacheKey),
    [vaultCacheKey]
  );

  const [docs, setDocs] = useState<VaultDocument[]>(() => cachedVault?.docs || []);
  const [activeAppId, setActiveAppId] = useState<string | undefined>(() => cachedVault?.activeAppId);
  const [activeProgram, setActiveProgram] = useState<ScholarshipProgram | null>(
    () => cachedVault?.activeProgram || null
  );
  const [programLabel, setProgramLabel] = useState<string>(
    () => cachedVault?.programLabel || 'Quezon City Scholarship Program'
  );
  const [grantAmount, setGrantAmount] = useState<number | null>(
    () => cachedVault?.grantAmount ?? null
  );
  const [loading, setLoading] = useState(!cachedVault);
  const [error, setError] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'action' | 'approved' | 'pending'>('all');
  const [checklistOpen, setChecklistOpen] = useState(true);

  // Manual file upload sheet (for existing PDFs / device files)
  const [uploadOpen, setUploadOpen] = useState(false);
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [docName, setDocName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [verificationStageIdx, setVerificationStageIdx] = useState<number>(-1);
  const [validationFeedback, setValidationFeedback] = useState<UploadValidationFeedback | null>(
    null
  );
  const [lastAcceptedResult, setLastAcceptedResult] = useState<{
    fileName: string;
    fileType: string;
    requiredDocument: string;
    validation: DocumentValidationResult;
  } | null>(null);
  const [uploadConfirmedName, setUploadConfirmedName] = useState<string | null>(null);
  const pickerRef = useRef<HTMLInputElement | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Built-in Document Scanner modal state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerCategory, setScannerCategory] = useState<string>(CATEGORIES[0]);
  const [scannerName, setScannerName] = useState('');
  const [resubmitTarget, setResubmitTarget] = useState<VaultDocument | null>(null);
  const [scannerUploading, setScannerUploading] = useState(false);

  // Full Document Viewer modal
  const [preview, setPreview] = useState<VaultDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => observeOffscreenPause(headerRef.current), []);

  const load = useCallback(async (): Promise<boolean> => {
    if (!readScreenCache<VaultCacheSnapshot>(vaultCacheKey)) setLoading(true);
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
            verification_status: d.verification_status || null,
            detected_category: d.detected_category || null,
            detection_confidence:
              d.detection_confidence != null ? Number(d.detection_confidence) : null,
            quality_score: d.quality_score != null ? Number(d.quality_score) : null,
            ocr_summary: d.ocr_summary || null,
            validation_flags: d.validation_flags || null,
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

      const targetProgramId = apps[0]?.program_id || reg?.program_id || '';
      const targetProgramName =
        apps[0]?.program_name || apps[0]?.title || reg?.program_name || '';
      if (apps[0]?.id) setActiveAppId(String(apps[0].id));
      setGrantAmount(apps[0]?.amount || reg?.grant_amount || null);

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
            verification_status: d.verification_status || null,
            detected_category: d.detected_category || null,
            detection_confidence:
              d.detection_confidence != null ? Number(d.detection_confidence) : null,
            quality_score: d.quality_score != null ? Number(d.quality_score) : null,
            ocr_summary: d.ocr_summary || null,
            validation_flags: d.validation_flags || null,
            size: d.size || '—',
            file_data: d.fileData || d.file_data,
            mime_type: d.mimeType || d.mime_type,
            remarks: d.remarks,
            reviewer_feedback: d.reviewer_feedback || d.remarks || null,
            source: 'application',
          });
        });
      });

      const combinedDocs = [...vaultList, ...appDocs];
      const nextAppId = apps[0]?.id ? String(apps[0].id) : undefined;
      const nextGrant = apps[0]?.amount || reg?.grant_amount || null;
      const nextLabel =
        matchedProg?.title || targetProgramName || 'Quezon City Scholarship Program';
      setDocs(combinedDocs);
      writeScreenCache<VaultCacheSnapshot>(
        vaultCacheKey,
        {
          docs: combinedDocs,
          activeAppId: nextAppId,
          activeProgram: matchedProg,
          programLabel: nextLabel,
          grantAmount: nextGrant,
        },
        false
      );
      return true;
    } catch (err: any) {
      if (!readScreenCache<VaultCacheSnapshot>(vaultCacheKey)) {
        setError(
          toFriendlyErrorMessage(err, "We're temporarily unable to load your Document Vault.")
        );
      }
      return false;
    } finally {
      setLoading(false);
    }
  }, [vaultCacheKey]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      if (stageTimerRef.current) clearInterval(stageTimerRef.current);
    };
  }, []);

  const stopStageTicker = useCallback(() => {
    if (stageTimerRef.current) {
      clearInterval(stageTimerRef.current);
      stageTimerRef.current = null;
    }
  }, []);

  const startStageTicker = useCallback(() => {
    stopStageTicker();
    setVerificationStageIdx(0);
    setUploadProgress(18);
    let idx = 0;
    stageTimerRef.current = setInterval(() => {
      idx = Math.min(idx + 1, 4);
      setVerificationStageIdx(idx);
      setUploadProgress(18 + idx * 17);
      if (idx >= 4) stopStageTicker();
    }, 340);
  }, [stopStageTicker]);

  useEffect(() => {
    void load();
  }, [load]);

  const programChecklist = useMemo(
    () => buildChecklistForProgram(activeProgram),
    [activeProgram]
  );

  const supersededIds = useMemo(() => {
    const s = new Set<string>();
    docs.forEach((d) => {
      if (d.resubmission_of_id) s.add(String(d.resubmission_of_id));
    });
    return s;
  }, [docs]);

  const checklistWithState = useMemo(() => {
    return programChecklist.map((spec) => {
      const matches = docs.filter((d) => spec.keywords.test(`${d.category} ${d.name}`));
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
  const approvedChecklistCount = checklistWithState.filter((c) => c.state === 'approved').length;
  const allChecklistApproved =
    checklistWithState.length > 0 && approvedChecklistCount >= checklistWithState.length;
  const allChecklistSubmitted =
    checklistWithState.length > 0 && completedChecklistCount >= checklistWithState.length;
  const approvedCount = docs.filter((d) => d.status === 'verified').length;
  const pendingCount = docs.filter((d) => d.status === 'pending').length;
  const activeRejectedDocs = docs.filter(
    (d) => d.status === 'rejected' && !supersededIds.has(d.id)
  );

  const readinessPercent =
    checklistWithState.length > 0
      ? Math.round((completedChecklistCount / checklistWithState.length) * 100)
      : 0;
  const ringRadius = 27;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (readinessPercent / 100) * ringCircumference;
  const ringTipAngle = (readinessPercent / 100) * 2 * Math.PI;
  const ringTipX = Number((32 + ringRadius * Math.cos(ringTipAngle)).toFixed(2));
  const ringTipY = Number((32 + ringRadius * Math.sin(ringTipAngle)).toFixed(2));

  const warnedRejectCountRef = useRef<number>(0);
  useEffect(() => {
    if (
      activeRejectedDocs.length > 0 &&
      activeRejectedDocs.length !== warnedRejectCountRef.current
    ) {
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

  const launchScanner = (
    cat: string,
    suggestedName = '',
    replaceDoc: VaultDocument | null = null
  ) => {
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
    setValidationFeedback(null);
    setUploadOpen(true);
  };

  const handleScannerConfirm = async (scan: ScannedDocumentResult) => {
    setScannerUploading(true);
    setValidationFeedback(null);
    startStageTicker();
    try {
      const clientQuality = scan.mimeType.startsWith('image/')
        ? await analyzeImageQuality(scan.dataUrl)
        : null;

      if (resubmitTarget && resubmitTarget.source === 'vault') {
        const res = await resubmitVaultDocument(resubmitTarget.id, {
          name: scan.name,
          category: scan.category,
          size: scan.sizeLabel,
          fileData: scan.dataUrl,
          mimeType: scan.mimeType,
          clientQuality,
        });
        stopStageTicker();
        setVerificationStageIdx(5);
        setUploadProgress(100);
        hapticSuccess();
        playSound('uploadComplete');
        toast.success(
          res.data?.validation?.userMessage || 'Corrected document scan submitted for review!'
        );
      } else {
        const res = await uploadVaultDocument({
          name: scan.name,
          category: scan.category,
          size: scan.sizeLabel,
          fileData: scan.dataUrl,
          mimeType: scan.mimeType,
          applicationId: activeAppId,
          clientQuality,
        });
        stopStageTicker();
        setVerificationStageIdx(5);
        setUploadProgress(100);
        hapticSuccess();
        playSound('uploadComplete');
        toast.success(
          res.data?.validation?.userMessage ||
            (scan.mimeType === 'application/pdf'
              ? 'Scanned PDF uploaded to your Document Vault!'
              : 'Enhanced document image uploaded!')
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
      stopStageTicker();
      hapticError();
      playSound('error');
      const serverValidation = err?.response?.data?.validation as
        | DocumentValidationResult
        | undefined;
      const msg =
        serverValidation?.userMessage ||
        err?.response?.data?.message ||
        toFriendlyErrorMessage(err, 'Could not upload your scanned document right now.');
      if (serverValidation || err?.response?.status === 422) {
        setValidationFeedback({
          expectedCategory: scan.category,
          fileName: scan.name,
          message: msg,
          validation: serverValidation || null,
        });
        setScannerOpen(false);
      }
      toast.error(msg);
    } finally {
      stopStageTicker();
      setScannerUploading(false);
      setVerificationStageIdx(-1);
      setUploadProgress(0);
    }
  };

  const handleFileChosen = (chosen: File | null) => {
    setFile(chosen);
    setValidationFeedback(null);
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
    setValidationFeedback(null);
    startStageTicker();
    try {
      const clientQuality = file.type.startsWith('image/')
        ? await analyzeImageQuality(file)
        : null;
      const { dataUrl, approxBytes, mimeType } = await compressImageToDataUrl(file, 1200, 0.8);
      const uploadedName = docName.trim() || file.name;
      const res = await uploadVaultDocument({
        name: uploadedName,
        category,
        size: formatSize(approxBytes),
        fileData: dataUrl,
        mimeType,
        applicationId: activeAppId,
        clientQuality,
      });
      stopStageTicker();
      setVerificationStageIdx(5);
      setUploadProgress(100);
      hapticSuccess();
      playSound('uploadComplete');
      toast.success(
        res.data?.validation?.userMessage || 'Document uploaded for verification!'
      );
      if (res.data?.validation) {
        setLastAcceptedResult({
          fileName: uploadedName,
          fileType: mimeType === 'application/pdf' ? 'PDF' : mimeType.replace('image/', '').toUpperCase(),
          requiredDocument: category,
          validation: res.data.validation,
        });
      }
      setUploadConfirmedName(uploadedName);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setUploadConfirmedName(null), 4000);
      setUploadOpen(false);
      setFile(null);
      setFilePreview(null);
      setDocName('');
      await load();
    } catch (err: any) {
      stopStageTicker();
      hapticError();
      playSound('error');
      const serverValidation = err?.response?.data?.validation as
        | DocumentValidationResult
        | undefined;
      const msg =
        serverValidation?.userMessage ||
        err?.response?.data?.message ||
        toFriendlyErrorMessage(err, 'Could not upload your document right now.');
      if (serverValidation || err?.response?.status === 422) {
        setValidationFeedback({
          expectedCategory: category,
          fileName: docName.trim() || file.name,
          message: msg,
          validation: serverValidation || null,
        });
      }
      toast.error(msg);
    } finally {
      stopStageTicker();
      setUploading(false);
      setVerificationStageIdx(-1);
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
      <div className="flex flex-col flex-1 relative">
        {/* PRESTIGE SEAMLESS CURVED GOVSERVE ROYAL NAVY AURORA HEADER (Matching Home Page) */}
        <header
          ref={headerRef}
          data-testid="vault-aurora-header"
          className="relative overflow-hidden hero-navy-mesh text-white pt-[calc(var(--app-safe-top)+10px)] px-4 pb-14 rounded-b-[32px] shadow-[0_12px_26px_-10px_rgba(8,20,52,0.48)] border-b border-blue-400/25"
        >
          {/* Living GPU-Composited Sapphire & QC Gold Aurora Orbs (pause off-screen) */}
          <div
            aria-hidden="true"
            className="hero-orb-sky pointer-events-none absolute -top-14 -right-10 h-52 w-52 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.42)_0%,rgba(37,99,235,0.16)_50%,transparent_74%)]"
          />
          <div
            aria-hidden="true"
            className="hero-orb-gold pointer-events-none absolute -bottom-12 -left-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.32)_0%,rgba(245,158,11,0.1)_48%,transparent_72%)]"
          />

          <div className="relative z-10 space-y-3">
            {/* Row 1: Unified Brand Header + Bell & Profile Avatar */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                <div className="h-8.5 w-8.5 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-[0_6px_16px_-4px_rgba(0,0,0,0.45)] ring-2 ring-amber-300/55">
                  <img
                    src="/logo-system.webp"
                    alt="GovServe"
                    className="h-full w-full object-contain rounded-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block font-heading font-extrabold text-[14.5px] leading-none tracking-tight text-white truncate">
                    EduScholar
                  </span>
                  <p className="text-[10px] text-sky-200/90 font-bold mt-0.5 truncate">
                    GovServe • Quezon City QCYDO
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <NotificationBellButton
                  variant="hero"
                  unreadCount={unreadCount}
                  onClick={() => navigate('/notifications')}
                  className="h-8.5 w-8.5"
                />

                <motion.button
                  whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Student Profile"
                  onClick={() => {
                    tapHaptic();
                    navigate('/profile');
                  }}
                  className="h-8.5 w-8.5 rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] ring-2 ring-amber-300/70 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-sm"
                >
                  {user?.avatar ? (
                    <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                  ) : (
                    getInitials(user?.name)
                  )}
                </motion.button>
              </div>
            </div>

            {/* Row 2: Document Vault Identity + Stored Files Badge */}
            <div className="flex items-end justify-between gap-2 pt-0.5">
              <div className="min-w-0">
                <h1 className="font-heading font-extrabold text-[19px] leading-tight tracking-tight text-white truncate">
                  Document <span className="gold-text-shimmer">Vault</span>
                </h1>
                <p className="text-[11px] text-blue-100/80 font-medium truncate mt-0.5">
                  Encrypted QCYDO File Storage • Tap any file to view
                </p>
              </div>

              <span className="verified-gold-shimmer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/22 border border-amber-300/45 text-[10.5px] font-extrabold text-amber-200 shrink-0 shadow-[0_4px_12px_-4px_rgba(245,158,11,0.38)]">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>{docs.length} {docs.length === 1 ? 'File' : 'Files'}</span>
              </span>
            </div>
          </div>

          {/* Signature Living GovServe 3-Layer Flowing Wave Ribbon */}
          <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-11 opacity-95" />
        </header>

        {/* Main Content overlapping Royal Navy Canopy (Matching Home Page Prestige Hierarchy) */}
        <div className="relative z-10 px-3.5 -mt-5 space-y-4 pb-2">
          {/* 1. PRESTIGE VAULT READINESS PASS CARD */}
          <motion.section
            aria-label="Document Vault Readiness"
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_SMOOTH }}
          >
            <div className="rounded-[26px] overflow-hidden relative bg-gradient-to-br from-white via-[#FAFDFE] to-[#EAF3FF] dark:from-[#0F2248] dark:via-[#0B1834] dark:to-[#081228] border border-blue-200/90 dark:border-blue-400/25 shadow-[0_12px_28px_-10px_rgba(9,24,62,0.24),0_2px_6px_rgba(9,24,62,0.06)] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.68)] [contain:layout_style]">
              {/* Flowing Royal-Blue to QC-Gold Top Specular Hairline */}
              <div className="h-[3.5px] w-full prestige-trim-flow" />

              {/* Faint Embossed Official Seal Watermark */}
              <img
                src="/logo-system.webp"
                alt=""
                aria-hidden="true"
                width={128}
                height={128}
                decoding="async"
                className="pointer-events-none select-none absolute -right-5 -top-4 h-32 w-32 opacity-[0.055] dark:opacity-[0.09] grayscale"
              />

              {/* Subtle Flowing GovServe Wavy Ribbon along Bottom Edge */}
              <GovServeLiquidWave className="absolute inset-x-0 bottom-0 h-11 opacity-60 dark:opacity-75" />

              <div className="relative z-10 p-4 space-y-3.5">
                {/* Header Eyebrow + Live Status Pill */}
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#1D4ED8] dark:text-sky-300">
                    <span className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-amber-400/30" />
                    <span>Requirements Readiness</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold tracking-tight border ${activeRejectedDocs.length > 0
                        ? 'bg-rose-500/12 border-rose-300/60 text-rose-700 dark:text-rose-300 dark:border-rose-500/35'
                        : allChecklistApproved
                          ? 'bg-emerald-500/12 border-emerald-300/70 text-emerald-700 dark:bg-emerald-500/16 dark:text-emerald-300 dark:border-emerald-400/35'
                          : allChecklistSubmitted
                            ? 'bg-blue-600/10 border-blue-300/75 text-[#1D4ED8] dark:bg-sky-500/16 dark:text-sky-300 dark:border-sky-400/35'
                            : 'bg-amber-500/14 border-amber-300/60 text-amber-800 dark:text-amber-300 dark:border-amber-500/35'
                      }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${activeRejectedDocs.length > 0
                          ? 'bg-rose-500'
                          : allChecklistApproved
                            ? 'bg-emerald-500'
                            : allChecklistSubmitted
                              ? 'bg-[#2563EB] dark:bg-sky-400'
                              : 'bg-amber-500'
                        }`}
                    />
                    <span>
                      {activeRejectedDocs.length > 0
                        ? 'Needs Fix'
                        : allChecklistApproved
                          ? 'All Verified'
                          : allChecklistSubmitted
                            ? 'All Submitted'
                            : 'In Progress'}
                    </span>
                  </span>
                </div>

                {/* Program Title + Readiness Summary + Living Circular Progress Ring */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="font-heading font-extrabold text-[16.5px] text-[#0A162E] dark:text-white leading-snug line-clamp-2">
                      {programLabel}
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {approvedCount} Approved
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/14 text-[10.5px] font-extrabold text-amber-800 dark:text-amber-300 tabular-nums">
                        {pendingCount} Pending
                      </span>
                    </div>
                  </div>

                  {/* Sculpted Living Circular SVG Progress Ring (Matching Home) */}
                  <div
                    aria-label={`Document readiness ${readinessPercent} percent`}
                    className="relative h-[74px] w-[74px] shrink-0 flex items-center justify-center"
                  >
                    <span
                      aria-hidden="true"
                      className={`ring-halo-breathe pointer-events-none absolute inset-1 rounded-full ${allChecklistApproved
                          ? 'bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,rgba(52,211,153,0.14)_55%,transparent_76%)]'
                          : allChecklistSubmitted
                            ? 'bg-[radial-gradient(circle,rgba(37,99,235,0.24)_0%,rgba(56,189,248,0.14)_55%,transparent_76%)]'
                            : 'bg-[radial-gradient(circle,rgba(56,189,248,0.22)_0%,rgba(245,158,11,0.12)_55%,transparent_76%)]'
                        }`}
                    />
                    <svg className="relative z-10 h-[74px] w-[74px] -rotate-90 overflow-visible" viewBox="0 0 64 64">
                      <defs>
                        <linearGradient id="vaultPrestigeRing" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor={allChecklistApproved ? '#059669' : '#1D4ED8'} />
                          <stop offset="48%" stopColor={allChecklistApproved ? '#10B981' : '#38BDF8'} />
                          <stop
                            offset="82%"
                            stopColor={
                              allChecklistApproved
                                ? '#34D399'
                                : allChecklistSubmitted
                                  ? '#60A5FA'
                                  : '#F59E0B'
                            }
                          />
                          <stop offset="100%" stopColor={allChecklistApproved ? '#059669' : '#1D4ED8'} />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="32"
                        cy="32"
                        r={ringRadius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="5"
                        className="text-blue-200/70 dark:text-white/12"
                      />
                      <motion.circle
                        cx="32"
                        cy="32"
                        r={ringRadius}
                        fill="none"
                        stroke="url(#vaultPrestigeRing)"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        initial={prefersReduced ? false : { strokeDashoffset: ringCircumference }}
                        animate={{ strokeDashoffset: ringDashOffset }}
                        transition={{ duration: prefersReduced ? 0 : 0.72, ease: EASE_SMOOTH }}
                      />
                      {readinessPercent > 0 && readinessPercent < 100 && (
                        <g>
                          <circle
                            cx={ringTipX}
                            cy={ringTipY}
                            r="5"
                            fill="rgba(245,158,11,0.34)"
                            className="ring-tip-pulse"
                          />
                          <circle
                            cx={ringTipX}
                            cy={ringTipY}
                            r="2.6"
                            fill="#FFFFFF"
                            stroke="#F59E0B"
                            strokeWidth="1.2"
                          />
                        </g>
                      )}
                    </svg>
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center leading-none pointer-events-none">
                      <span
                        className={`font-heading font-extrabold text-[15px] tabular-nums ${allChecklistApproved ? 'ring-percent-emerald' : 'ring-percent-flow'
                          }`}
                      >
                        {readinessPercent}%
                      </span>
                      <span className="text-[7.5px] font-extrabold uppercase tracking-wide text-muted mt-0.5">
                        {completedChecklistCount} of {checklistWithState.length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Living Segmented Requirement Conduit + Status Caption (unified single-layer wave) */}
                <div className="space-y-1.5">
                  <div
                    className={`grid gap-1.5 ${
                      !prefersReduced && completedChecklistCount > 0 ? 'stage-conduit-wave' : ''
                    }`}
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, checklistWithState.length)}, minmax(0, 1fr))`,
                    }}
                  >
                    {checklistWithState.map((item) => (
                      <span
                        key={item.id}
                        className={`h-[6.5px] rounded-full transition-colors ${item.state === 'rejected'
                            ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)]'
                            : item.state === 'approved'
                              ? 'stage-bar-verified'
                              : item.state === 'pending' || item.state === 'submitted'
                                ? 'stage-bar-submitted'
                                : 'bg-blue-950/10 dark:bg-white/12'
                          }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px] leading-tight">
                    <span
                      className={`font-extrabold truncate ${activeRejectedDocs.length > 0
                          ? 'text-rose-600 dark:text-rose-300'
                          : allChecklistApproved
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : allChecklistSubmitted
                              ? 'text-[#1D4ED8] dark:text-sky-300'
                              : 'text-ink-2'
                        }`}
                    >
                      {activeRejectedDocs.length > 0
                        ? 'Action required'
                        : allChecklistApproved
                          ? `All ${checklistWithState.length} Requirements Verified`
                          : `${completedChecklistCount} of ${checklistWithState.length} Submitted`}
                    </span>
                    <span className="font-semibold text-muted shrink-0">
                      {activeRejectedDocs.length > 0
                        ? 'Re-upload rejected file'
                        : allChecklistApproved
                          ? 'QCYDO cleared'
                          : allChecklistSubmitted
                            ? 'Awaiting QCYDO review'
                            : `${Math.max(0, checklistWithState.length - completedChecklistCount)} remaining`}
                    </span>
                  </div>
                </div>

                {/* Primary Actions: Scan to PDF & Upload */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    data-compact-touch="true"
                    onClick={() => launchScanner(CATEGORIES[0], 'EduScholar_Scan')}
                    className="h-10 px-3 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_10px_22px_-8px_rgba(29,78,216,0.6)] active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    <ScanLine className="h-4 w-4" /> Scan to PDF
                  </button>
                  <button
                    type="button"
                    data-compact-touch="true"
                    onClick={() => openFileUploadFor(CATEGORIES[0])}
                    className="h-10 px-3 rounded-xl bg-amber-400/16 dark:bg-amber-400/15 border border-amber-400/45 text-amber-900 dark:text-amber-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    <UploadCloud className="h-4 w-4" /> Upload
                  </button>
                </div>
              </div>
            </div>
          </motion.section>

          {/* Confirmed Upload Feedback Banner */}
          {uploadConfirmedName && (
            <div className="p-3.5 rounded-2xl glass-surface border border-blue-400/45 flex items-center gap-2.5 text-xs font-bold text-[#1D4ED8] dark:text-sky-200">
              <span className="h-7 w-7 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
                <AnimatedCheckmark size={15} className="text-white" strokeWidth={2.8} />
              </span>
              <span className="min-w-0 truncate">
                {uploadConfirmedName} uploaded &amp; ready to view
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

          {/* 2. SMART PROGRAM-BASED DOCUMENT CHECKLIST (Collapsible & Directly Viewable) */}
          <LiquidGlassCard className="p-4 space-y-3">
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                setChecklistOpen((v) => !v);
              }}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#1D4ED8] dark:text-sky-300">
                  <Sparkles className="h-3 w-3" /> Smart Document Checklist
                </div>
                <p className="text-xs font-extrabold text-foreground mt-0.5 truncate">
                  {completedChecklistCount}/{checklistWithState.length} Core Requirements Submitted
                </p>
              </div>
              <span className="h-8 w-8 rounded-xl bg-blue-500/10 text-primary inline-flex items-center justify-center shrink-0">
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${checklistOpen ? 'rotate-180' : ''
                    }`}
                />
              </span>
            </button>

            <AnimatePresence initial={false}>
              {checklistOpen && (
                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_SMOOTH }}
                  className="overflow-hidden"
                >
                  <div className="space-y-2 pt-1">
                    {checklistWithState.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3 rounded-2xl border space-y-2 ${item.state === 'rejected'
                            ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60'
                            : item.state === 'approved'
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900/50'
                              : 'bg-background/85 border-border/80'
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
                              <p className="text-[11px] text-muted leading-snug mt-0.5">
                                {item.instruction}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0">{stateBadge(item.state)}</div>
                        </div>

                        {item.state === 'rejected' && item.doc?.reviewer_feedback && (
                          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-black/25 border border-rose-200/80 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200 leading-relaxed">
                            <strong>Reviewer Note:</strong> {item.doc.reviewer_feedback}
                          </div>
                        )}

                        {item.doc && (item.state === 'approved' || item.state === 'pending' || item.state === 'submitted') && (
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[10.5px] font-semibold text-muted truncate">
                              {item.doc.name}
                            </span>
                            <button
                              type="button"
                              data-compact-touch="true"
                              onClick={() => {
                                tapHaptic();
                                setPreview(item.doc);
                              }}
                              className="h-7 px-2.5 rounded-lg bg-primary/10 text-[#1D4ED8] dark:text-sky-300 text-[10.5px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                            >
                              <Eye className="h-3 w-3" /> View File
                            </button>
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
                </motion.div>
              )}
            </AnimatePresence>
          </LiquidGlassCard>

          {/* 3. UPLOADED FILES SECTION HEADER + FILTER CHIPS */}
          <div className="space-y-2.5">
            <div className="flex items-end justify-between gap-2 px-0.5">
              <div>
                <p className="text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-sky-300">
                  Uploaded Records
                </p>
                <h2 className="font-heading font-extrabold text-[15.5px] text-foreground tracking-tight leading-snug mt-0.5">
                  Your Vault Files
                </h2>
              </div>
              <span className="text-[11px] font-bold text-muted">Tap any file to preview</span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {([
                { id: 'all', label: `All Files (${docs.length})` },
                ...(activeRejectedDocs.length > 0
                  ? [{ id: 'action' as const, label: `Needs Fix (${activeRejectedDocs.length})` }]
                  : []),
                { id: 'approved', label: `Approved (${approvedCount})` },
                { id: 'pending', label: `Pending (${pendingCount})` },
              ] as const).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  data-compact-touch="true"
                  onClick={() => {
                    hapticSelection();
                    setFilterTab(chip.id);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold whitespace-nowrap transition-all cursor-pointer ${filterTab === chip.id
                      ? 'bg-gradient-to-r from-[#0B1B38] via-[#1D4ED8] to-[#2563EB] text-white shadow-[0_8px_18px_-6px_rgba(29,78,216,0.55)]'
                      : 'glass-tile text-muted hover:text-foreground'
                    }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Structured Upload Result Summary Card for Accepted Uploads */}
          {!uploadOpen && lastAcceptedResult && (
            <LiquidGlassCard
              data-testid="vault-accepted-result"
              className="p-3.5 border-emerald-300/80 dark:border-emerald-800/60 bg-emerald-50/85 dark:bg-emerald-950/30 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
                  <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-100">
                    {lastAcceptedResult.validation.statusLabel || 'ACCEPTED FOR STAFF REVIEW'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLastAcceptedResult(null)}
                  className="text-[10px] font-bold text-emerald-800/70 dark:text-emerald-200/70 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10.5px] bg-white/80 dark:bg-black/25 rounded-xl p-2 border border-emerald-200/70 dark:border-emerald-800/50">
                <span className="text-emerald-900/70 dark:text-emerald-200/70 font-semibold">Required Document:</span>
                <span className="text-emerald-950 dark:text-emerald-100 font-bold truncate">
                  {lastAcceptedResult.validation.requiredDocument || lastAcceptedResult.requiredDocument}
                </span>
                <span className="text-emerald-900/70 dark:text-emerald-200/70 font-semibold">Document Recognition:</span>
                <span className="text-emerald-950 dark:text-emerald-100 font-bold truncate">
                  {lastAcceptedResult.validation.detectedDocumentType || lastAcceptedResult.validation.detectedCategory}
                </span>
                <span className="text-emerald-900/70 dark:text-emerald-200/70 font-semibold">Requirement Matching:</span>
                <span className="text-emerald-700 dark:text-emerald-300 font-extrabold uppercase">
                  {lastAcceptedResult.validation.requirementMatch || lastAcceptedResult.validation.documentMatch || 'passed'}
                </span>
                <span className="text-emerald-900/70 dark:text-emerald-200/70 font-semibold">Student Identity:</span>
                <span className="text-emerald-950 dark:text-emerald-100 font-bold">
                  {lastAcceptedResult.validation.identityMatch?.status === 'matched'
                    ? 'Matched'
                    : lastAcceptedResult.validation.identityMatch?.status === 'mismatch'
                    ? 'Mismatch Detected'
                    : 'Needs Staff Check'}
                </span>
                <span className="text-emerald-900/70 dark:text-emerald-200/70 font-semibold">School &amp; Academic:</span>
                <span className="text-emerald-950 dark:text-emerald-100 font-bold">
                  {lastAcceptedResult.validation.academicConsistency?.status === 'consistent'
                    ? 'Consistent'
                    : lastAcceptedResult.validation.academicConsistency?.status === 'discrepancy'
                    ? 'Discrepancy Flagged'
                    : 'Partially Matched'}
                </span>
                <span className="text-emerald-900/70 dark:text-emerald-200/70 font-semibold">Readability:</span>
                <span className="text-emerald-950 dark:text-emerald-100 font-bold">
                  {lastAcceptedResult.validation.readability || 'Good'} ({lastAcceptedResult.fileType})
                </span>
                <span className="text-emerald-900/70 dark:text-emerald-200/70 font-semibold">Fraud Risk:</span>
                <span className="text-emerald-950 dark:text-emerald-100 font-bold">
                  {lastAcceptedResult.validation.fraudRiskLevel || 'Low Risk'}
                </span>
              </div>
              {lastAcceptedResult.validation.identityMatch?.status === 'mismatch' && (
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/40 p-2 rounded-xl border border-amber-200/80 dark:border-amber-800/50">
                  {lastAcceptedResult.validation.identityMatch.feedback}
                </p>
              )}
            </LiquidGlassCard>
          )}

          {/* Actionable Validation Feedback Banner (when a scanned upload is rejected or needs resubmission) */}
          {!uploadOpen && validationFeedback && (
            <LiquidGlassCard className="p-3.5 border-rose-300/80 dark:border-rose-800/60 bg-rose-50/90 dark:bg-rose-950/35 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4.5 w-4.5 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-extrabold text-rose-800 dark:text-rose-200">
                    {validationFeedback.validation?.statusLabel ||
                      (validationFeedback.validation?.verificationStatus === 'needs_resubmission'
                        ? 'NEEDS RESUBMISSION'
                        : 'REJECTED — WRONG DOCUMENT TYPE')}
                  </p>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10.5px] bg-white/75 dark:bg-black/25 rounded-xl p-2 border border-rose-200/70 dark:border-rose-800/50">
                    <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Uploaded File:</span>
                    <span className="text-rose-950 dark:text-rose-100 font-bold truncate">{validationFeedback.fileName}</span>
                    <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Required Document:</span>
                    <span className="text-rose-950 dark:text-rose-100 font-bold truncate">
                      {validationFeedback.validation?.requiredDocument || validationFeedback.expectedCategory}
                    </span>
                    <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Detected Content:</span>
                    <span className="text-rose-950 dark:text-rose-100 font-bold truncate">
                      {validationFeedback.validation?.detectedContent ||
                        validationFeedback.validation?.detectedCategory ||
                        'Unrecognized / Not a Document'}
                    </span>
                    <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Document Match:</span>
                    <span className="text-rose-700 dark:text-rose-300 font-extrabold uppercase">
                      {validationFeedback.validation?.documentMatch || 'failed'}
                    </span>
                    <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Validation Status:</span>
                    <span className="text-rose-700 dark:text-rose-300 font-extrabold">
                      {validationFeedback.validation?.verificationStatus === 'needs_resubmission'
                        ? 'Needs Resubmission'
                        : 'Rejected'}
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-700 dark:text-rose-200/90 leading-relaxed">
                    {validationFeedback.message}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <MobileButton
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    const cat = validationFeedback.expectedCategory;
                    setValidationFeedback(null);
                    launchScanner(cat, cat.replace(/[^A-Za-z0-9]+/g, '_'));
                  }}
                >
                  <Camera className="h-3.5 w-3.5" /> Scan Replacement
                </MobileButton>
                <MobileButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const cat = validationFeedback.expectedCategory;
                    setValidationFeedback(null);
                    openFileUploadFor(cat);
                  }}
                >
                  Choose File
                </MobileButton>
              </div>
            </LiquidGlassCard>
          )}

          {/* 4. UPLOADED DOCUMENTS LIST WITH LIVE THUMBNAILS & VIEW PILL */}
          {loading ? (
            <MobileLoading label="Loading your documents..." cards={3} />
          ) : error ? (
            <MobileError message={error} onRetry={load} />
          ) : filteredDocs.length === 0 ? (
            <MobileEmpty
              icon={<FolderOpen className="h-7 w-7" />}
              title="No Documents in This View"
              description="Tap Scan to PDF or Upload above to submit your scholarship requirements."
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
                const kind = resolveDocumentPreviewKind(doc);
                const thumbSrc = getDocumentImageThumb(doc);
                const isSuperseded = supersededIds.has(doc.id);

                return (
                  <StaggerItem key={`${doc.source}-${doc.id}`}>
                    <LiquidGlassCard
                      onClick={() => {
                        tapHaptic();
                        setPreview(doc);
                      }}
                      className="p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center gap-3">
                        {/* Live Image Thumbnail / Award Seal / Crisp PDF Icon */}
                        {thumbSrc ? (
                          <div className="h-12 w-12 rounded-2xl overflow-hidden shrink-0 border border-blue-200/80 dark:border-blue-400/25 bg-slate-900/5 relative shadow-xs">
                            <img
                              src={thumbSrc}
                              alt={doc.name}
                              width={48}
                              height={48}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full bg-slate-950/75 text-white flex items-center justify-center">
                              <Eye className="h-2.5 w-2.5" />
                            </span>
                          </div>
                        ) : kind === 'award_certificate' ? (
                          <div className="h-12 w-12 rounded-2xl hero-navy-mesh border border-amber-300/60 text-amber-300 flex items-center justify-center shrink-0 shadow-xs">
                            <Award className="h-5.5 w-5.5" />
                          </div>
                        ) : (
                          <div
                            className={`h-12 w-12 rounded-2xl flex flex-col items-center justify-center shrink-0 border ${doc.status === 'rejected'
                                ? 'bg-rose-50 border-rose-200/70 dark:bg-rose-950/60 dark:border-rose-800/50 text-rose-600 dark:text-rose-300'
                                : doc.status === 'pending'
                                  ? 'bg-amber-50 border-amber-200/70 dark:bg-amber-950/55 dark:border-amber-800/50 text-amber-700 dark:text-amber-300'
                                  : kind === 'pdf'
                                    ? 'bg-[#EBF3FF] border-blue-200/70 dark:bg-blue-950/60 dark:border-blue-800/50 text-primary'
                                    : 'bg-emerald-50 border-emerald-200/70 dark:bg-emerald-950/60 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300'
                              }`}
                          >
                            {kind === 'pdf' ? (
                              <>
                                <FileText className="h-4.5 w-4.5" />
                                <span className="text-[8px] font-black uppercase tracking-wider mt-0.5">
                                  PDF
                                </span>
                              </>
                            ) : (
                              <ImageIcon className="h-5 w-5" />
                            )}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-extrabold text-foreground truncate">
                            {doc.name}
                          </p>
                          <p className="text-[11px] text-muted truncate mt-0.5">
                            {doc.category === 'award_certificate'
                              ? 'Official Award Certificate'
                              : doc.category}{' '}
                            • {doc.size}
                          </p>
                          <p className="text-[10px] text-muted mt-0.5">
                            Uploaded {formatShortDate(doc.uploadDate)}
                            {doc.resubmission_of_id ? ' • Resubmitted' : ''}
                          </p>
                          {(doc.detected_category || doc.quality_score != null) && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {doc.detected_category && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-[9.5px] font-bold text-[#1D4ED8] dark:text-sky-300 border border-blue-200/70 dark:border-blue-800/50 truncate max-w-[170px]">
                                  {doc.detected_category}
                                </span>
                              )}
                              {doc.quality_score != null && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-surface-2 text-[9.5px] font-bold text-muted tabular-nums">
                                  Quality {doc.quality_score}/100
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <StatusPill
                            label={
                              isSuperseded
                                ? 'Replaced'
                                : doc.status === 'verified'
                                  ? 'VERIFIED'
                                  : doc.status === 'rejected'
                                    ? 'REJECTED'
                                    : 'NEEDS REVIEW'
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
                          <span
                            data-testid="vault-file-view-pill"
                            className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#1D4ED8] dark:text-sky-300"
                          >
                            <Eye className="h-3 w-3" /> View
                          </span>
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

                      {!doc.reviewer_feedback &&
                        doc.verification_status === 'needs_manual_review' &&
                        Array.isArray(doc.validation_flags?.issues) &&
                        doc.validation_flags!.issues!.length > 0 && (
                          <div className="p-2.5 rounded-xl text-[11px] leading-relaxed bg-amber-50/90 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50">
                            <strong>Screening Note: </strong>
                            {doc.validation_flags!.issues![0].message}
                          </div>
                        )}

                      {doc.source === 'vault' &&
                        doc.status === 'pending' &&
                        doc.verification_status === 'needs_manual_review' && (
                          <div
                            className="flex items-center gap-2 pt-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <label className="text-[10px] font-bold text-muted shrink-0">
                              Category:
                            </label>
                            <select
                              aria-label={`Manual category for ${doc.name}`}
                              value={doc.category}
                              onChange={async (e) => {
                                const nextCat = e.target.value;
                                try {
                                  await updateVaultDocumentCategory(doc.id, nextCat);
                                  toast.success(`Category updated to ${nextCat} (routed for staff review).`);
                                  await load();
                                } catch {
                                  toast.error('Could not update document category right now.');
                                }
                              }}
                              className="flex-1 h-7 px-2 rounded-lg bg-background border border-border text-[10.5px] font-semibold text-foreground"
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                    </LiquidGlassCard>
                  </StaggerItem>
                );
              })}
            </StaggerList>
          )}
        </div>

        {/* Built-In Camera Document Scanner & PDF Exporter (Lazy-loaded chunk) */}
        {scannerOpen && (
          <Suspense fallback={null}>
            <DocumentScannerModal
              open={scannerOpen}
              initialCategory={scannerCategory}
              initialName={scannerName}
              categories={CATEGORIES}
              modeLabel={
                resubmitTarget ? 'Scan Replacement Document' : 'Built-in Document Scanner'
              }
              submitting={scannerUploading}
              onClose={() => {
                setScannerOpen(false);
                setResubmitTarget(null);
              }}
              onConfirm={handleScannerConfirm}
            />
          </Suspense>
        )}

        {/* Direct File Upload Sheet (PDF / Existing Image — Zero-Scroll Compact Fit) */}
        <BottomSheet
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          title="Upload Existing File"
          subtitle="Choose a PDF or photo from your phone (max 10 MB)"
        >
          <form onSubmit={handleUploadSubmit} className="flex flex-col gap-[clamp(8px,1.5cqh,12px)]">
            <input
              ref={pickerRef}
              type="file"
              accept="application/pdf,image/*,.heic,.heif"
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
                className="min-h-[clamp(56px,9cqh,72px)] rounded-2xl border-2 border-dashed border-primary/45 bg-blue-50/60 dark:bg-blue-950/30 flex flex-col items-center justify-center gap-1 text-primary cursor-pointer"
              >
                <ScanLine className="h-4.5 w-4.5" />
                <span className="text-xs font-extrabold">Use PDF Scanner</span>
              </button>

              <button
                type="button"
                onClick={() => pickerRef.current?.click()}
                className="min-h-[clamp(56px,9cqh,72px)] rounded-2xl border-2 border-dashed border-border bg-background flex flex-col items-center justify-center gap-1 text-foreground cursor-pointer"
              >
                <UploadCloud className="h-4.5 w-4.5 text-primary" />
                <span className="text-xs font-extrabold">Choose File</span>
              </button>
            </div>

            {file && (
              <div className="p-2.5 rounded-2xl bg-background border border-border flex items-center gap-2.5">
                {filePreview ? (
                  <img
                    src={filePreview}
                    alt="Preview"
                    className="h-10 w-10 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0">
                    <FileText className="h-4.5 w-4.5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-foreground truncate">{file.name}</p>
                  <p className="text-[11px] text-muted">{formatSize(file.size)}</p>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">Requirement Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-[clamp(38px,5.6cqh,44px)] px-3 rounded-xl bg-background border border-border text-xs text-foreground focus:outline-none focus:border-primary"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">Document Label</label>
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="e.g. COR_AY2026_1stSem.pdf"
                className="w-full h-[clamp(38px,5.6cqh,44px)] px-3.5 rounded-xl bg-background border border-border text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            {validationFeedback && (
              <div
                data-testid="vault-validation-feedback"
                className="p-3 rounded-2xl bg-rose-50/95 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-rose-800 dark:text-rose-200">
                      {validationFeedback.validation?.statusLabel ||
                        (validationFeedback.validation?.verificationStatus === 'needs_resubmission'
                          ? 'NEEDS RESUBMISSION'
                          : 'REJECTED — WRONG DOCUMENT TYPE')}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10.5px] bg-white/80 dark:bg-black/25 rounded-xl p-2 border border-rose-200/70 dark:border-rose-800/50">
                  <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Uploaded File:</span>
                  <span className="text-rose-950 dark:text-rose-100 font-bold truncate">{validationFeedback.fileName}</span>
                  <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Required Document:</span>
                  <span className="text-rose-950 dark:text-rose-100 font-bold truncate">
                    {validationFeedback.validation?.requiredDocument || validationFeedback.expectedCategory}
                  </span>
                  <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Detected Content:</span>
                  <span className="text-rose-950 dark:text-rose-100 font-bold truncate">
                    {validationFeedback.validation?.detectedContent ||
                      validationFeedback.validation?.detectedCategory ||
                      'Unrecognized / Not a Document'}
                  </span>
                  <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Document Match:</span>
                  <span className="text-rose-700 dark:text-rose-300 font-extrabold uppercase">
                    {validationFeedback.validation?.documentMatch || 'failed'}
                  </span>
                  <span className="text-rose-900/70 dark:text-rose-200/70 font-semibold">Validation Status:</span>
                  <span className="text-rose-700 dark:text-rose-300 font-extrabold">
                    {validationFeedback.validation?.verificationStatus === 'needs_resubmission'
                      ? 'Needs Resubmission'
                      : 'Rejected'}
                  </span>
                </div>
                <p className="text-[11px] text-rose-700 dark:text-rose-200/90 leading-relaxed">
                  {validationFeedback.message}
                </p>
                {validationFeedback.validation?.issues?.slice(0, 2).map((issue, idx) =>
                  issue.fixHint ? (
                    <p
                      key={`${issue.code}-${idx}`}
                      className="text-[10.5px] text-rose-700 dark:text-rose-200/90"
                    >
                      • {issue.fixHint}
                    </p>
                  ) : null
                )}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadOpen(false);
                      setValidationFeedback(null);
                      launchScanner(
                        validationFeedback.expectedCategory,
                        validationFeedback.expectedCategory.replace(/[^A-Za-z0-9]+/g, '_')
                      );
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    Scan Replacement
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValidationFeedback(null);
                      pickerRef.current?.click();
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200 text-[11px] font-extrabold cursor-pointer"
                  >
                    Choose Another File
                  </button>
                </div>
              </div>
            )}

            {uploading && uploadProgress > 0 && (
              <div
                data-testid="vault-verification-progress"
                className="relative overflow-hidden p-3 rounded-2xl bg-blue-50/90 dark:bg-blue-950/45 border border-blue-200/80 dark:border-blue-800/50 space-y-2"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-primary">
                  <span className="inline-flex items-center gap-1.5">
                    <ScanLine className="h-3.5 w-3.5 animate-pulse" />
                    {VERIFICATION_STAGES[
                      Math.max(0, Math.min(VERIFICATION_STAGES.length - 1, verificationStageIdx))
                    ] || 'Scanning document...'}
                  </span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <AnimatedProgressBar percent={uploadProgress} colorClass="bg-primary" />
                <div className="grid grid-cols-3 gap-1 pt-0.5 text-[9.5px] font-bold">
                  {[
                    { label: 'File Scan', min: 1 },
                    { label: 'OCR & QR', min: 2 },
                    { label: 'Screening', min: 4 },
                  ].map((step) => (
                    <span
                      key={step.label}
                      className={`px-1.5 py-0.5 rounded-md text-center ${
                        verificationStageIdx >= step.min
                          ? 'bg-primary/15 text-primary'
                          : 'bg-surface-2 text-muted'
                      }`}
                    >
                      {verificationStageIdx >= step.min ? '✓ ' : '• '}
                      {step.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <MobileButton type="submit" size="md" loading={uploading} className="w-full mt-0.5">
              Upload to Document Vault
            </MobileButton>
          </form>
        </BottomSheet>

        {/* Full-Featured In-App Document Viewer (Images with Zoom/Rotate, Live PDFs & Official Certificates) */}
        <DocumentViewerModal
          doc={preview}
          user={user}
          programLabel={programLabel}
          grantAmount={grantAmount}
          deleting={deleting}
          onClose={() => setPreview(null)}
          onResubmit={(target) => {
            setPreview(null);
            launchScanner(
              target.category,
              `${target.name.replace(/\.[^.]+$/, '')}_Corrected`,
              target
            );
          }}
          onDelete={(target) => void handleDelete(target)}
        />
      </div>
    </PullToRefresh>
  );
};
