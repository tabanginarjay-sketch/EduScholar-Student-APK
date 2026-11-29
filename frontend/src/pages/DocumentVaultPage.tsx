import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  Trash2,
  Download,
  Eye,
  Search,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  ShieldCheck,
  FileCheck2,
  ArrowRight,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { getMyDocuments, createDocument, deleteDocument } from '../api/documents';
import { getMyApplications } from '../api/applications';
import type { VaultDocument } from '../types';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/student/ui/PageHeader';
import { LoadingState, EmptyState, ErrorState } from '../components/student/ui/StateFeedback';
import { formatDate } from '../utils/cn';
import { useAuth } from '../context/AuthContext';
import { ScholarshipAwardCertificateModal } from '../components/common/ScholarshipAwardCertificateModal';

const DOCUMENT_CATEGORIES = [
  'Proof of Income / Indigency',
  'Academic Transcript',
  'Valid School ID / Resident ID',
  'Barangay Certificate of Residency',
  'Application Requirement',
  'Supporting Document',
] as const;

const CORE_REQUIREMENT_CHECKLIST = [
  {
    category: 'Valid School ID / Resident ID',
    label: 'Valid School ID or QCitizen ID',
    keywords: ['id', 'qcitizen', 'resident', 'identification'],
  },
  {
    category: 'Barangay Certificate of Residency',
    label: 'Barangay Certificate of Residency',
    keywords: ['barangay', 'residency'],
  },
  {
    category: 'Academic Transcript',
    label: 'Certified Grades (COG) / Transcript',
    keywords: ['transcript', 'grade', 'cog', 'academic', 'cor', 'registration'],
  },
  {
    category: 'Proof of Income / Indigency',
    label: 'Proof of Income / Indigency (ITR)',
    keywords: ['income', 'indigency', 'itr', 'tax'],
  },
];

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file contents.'));
    reader.readAsDataURL(file);
  });
}

function mapAppDocStatus(appStatus: string | undefined, docStatus: string | undefined): VaultDocument['status'] {
  const ds = String(docStatus || '').toLowerCase();
  if (ds === 'verified' || ds === 'approved') return 'verified';
  if (ds === 'rejected' || ds === 'needs revision' || ds === 'returned') return 'rejected';

  const as = String(appStatus || '').toLowerCase();
  if (as.includes('approved') || as.includes('disbursed') || as.includes('paid')) return 'verified';
  if (as.includes('rejected') || as.includes('revision') || as.includes('action_required')) return 'rejected';
  return 'pending';
}

export const DocumentVaultPage: React.FC = () => {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [activeApp, setActiveApp] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Upload modal state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newCategory, setNewCategory] = useState<string>(DOCUMENT_CATEGORIES[0]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'pending' | 'rejected'>('all');

  // Preview, Certificate & Delete Confirmation
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);
  const [showAwardCertModal, setShowAwardCertModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadVault = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [docsRes, appsRes] = await Promise.allSettled([
        getMyDocuments(),
        getMyApplications(),
      ]);

      if (docsRes.status === 'rejected' && appsRes.status === 'rejected') {
        setLoadError('Unable to reach the Document Vault service. Please check your connection and try again.');
        setIsLoading(false);
        return;
      }

      const apiData =
        docsRes.status === 'fulfilled' && Array.isArray(docsRes.value?.data)
          ? docsRes.value.data
          : [];

      const apps =
        appsRes.status === 'fulfilled' && Array.isArray(appsRes.value?.data)
          ? appsRes.value.data
          : [];

      if (apps.length > 0) {
        setActiveApp(apps[0]);
      } else {
        setActiveApp(null);
      }

      const appDocs: VaultDocument[] = [];
      apps.forEach((app: any) => {
        const submitted =
          app.documents_submitted ||
          app.documentsSubmitted ||
          app.formData?.documentsSubmitted ||
          app.form_data?.documentsSubmitted ||
          [];

        if (Array.isArray(submitted)) {
          submitted.forEach((d: any, idx: number) => {
            appDocs.push({
              id: d.id ? `app-doc-${d.id}` : `app-doc-${app.id || 'app'}-${idx}`,
              name: d.name || `${d.category || 'Attachment'}.pdf`,
              category: d.category || 'Application Requirement',
              uploadDate:
                d.uploadedAt ||
                app.submission_date ||
                app.created_at?.split('T')[0] ||
                new Date().toISOString().split('T')[0],
              status: mapAppDocStatus(app.status, d.status),
              size: d.size || '—',
              file_data: d.file_data || d.fileData || d.dataUrl,
              file_path: d.file_path || d.filePath,
              mime_type: d.mime_type || d.mimeType,
              remarks: d.remarks || app.remarks || undefined,
              source: 'application',
            });
          });
        }
      });

      const apiMapped: VaultDocument[] = apiData.map((d: any) => ({
        id: String(d.id ?? `doc-${Math.random()}`),
        name: d.name ?? d.file_name ?? 'document.pdf',
        category: d.category ?? 'Supporting Document',
        uploadDate:
          d.upload_date ??
          d.uploaded_at ??
          d.created_at ??
          new Date().toISOString().split('T')[0],
        status: (
          d.status === 'verified'
            ? 'verified'
            : d.status === 'rejected'
            ? 'rejected'
            : 'pending'
        ) as VaultDocument['status'],
        size: d.size ?? '—',
        file_path: d.file_path ?? undefined,
        file_data: d.file_data ?? undefined,
        mime_type: d.mime_type ?? undefined,
        expiryDate: d.expiry_date ?? undefined,
        remarks: d.remarks ?? d.feedback ?? undefined,
        source: 'vault',
      }));

      // Prefer vault records first, then deduplicate app attachments by filename
      const seenNames = new Set<string>();
      const combined = [...apiMapped, ...appDocs].filter((doc) => {
        const key = doc.name.trim().toLowerCase();
        if (seenNames.has(key)) return false;
        seenNames.add(key);
        return true;
      });

      setDocuments(combined);
    } catch {
      setLoadError('An unexpected error occurred while loading your documents.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVault();
  }, [loadVault]);

  const openUploadForCategory = (category?: string) => {
    if (category) {
      setNewCategory(category);
    }
    setNewDocName('');
    setSelectedFile(null);
    setShowUploadModal(true);
  };

  const acceptSelectedFile = (file: File) => {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error('File exceeds the 10 MB upload limit. Please compress the file and try again.');
      return;
    }
    setSelectedFile(file);
    setNewDocName(file.name);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      acceptSelectedFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      acceptSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newDocName.trim();
    if (!trimmedName) {
      toast.error('Please enter a document name or select a file.');
      return;
    }

    setIsUploading(true);
    try {
      let fileData: string | undefined;
      let mimeType = 'application/pdf';
      let sizeStr = '—';

      if (selectedFile) {
        sizeStr = formatFileSize(selectedFile.size);
        mimeType = selectedFile.type || 'application/pdf';
        fileData = await readFileAsDataUrl(selectedFile);
      }

      const finalName = /\.(pdf|png|jpe?g)$/i.test(trimmedName)
        ? trimmedName
        : `${trimmedName}.pdf`;

      const res = await createDocument({
        name: finalName,
        category: newCategory,
        size: sizeStr,
        fileData,
        mimeType,
        applicationId: activeApp?.id ? String(activeApp.id) : undefined,
      });

      const created = res.data as any;
      const newVaultDoc: VaultDocument = {
        id: String(created?.id ?? `doc-${Date.now()}`),
        name: created?.name ?? finalName,
        category: created?.category ?? newCategory,
        uploadDate:
          created?.upload_date ??
          created?.created_at ??
          new Date().toISOString().split('T')[0],
        status: (created?.status === 'verified' ? 'verified' : 'pending') as VaultDocument['status'],
        size: created?.size ?? sizeStr,
        file_data: created?.file_data ?? fileData,
        mime_type: created?.mime_type ?? mimeType,
        source: 'vault',
      };

      setDocuments((prev) => [newVaultDoc, ...prev]);
      setShowUploadModal(false);
      setNewDocName('');
      setSelectedFile(null);
      toast.success('Document uploaded and queued for QCYDO verification.');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to upload document. Please try again.';
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    const target = documents.find((d) => d.id === deleteTargetId);
    setIsDeleting(true);
    try {
      await deleteDocument(deleteTargetId);
      setDocuments((prev) => prev.filter((d) => d.id !== deleteTargetId));
      toast.success(`Removed "${target?.name ?? 'document'}" from your vault.`);
      setDeleteTargetId(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not delete document from server.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownload = (doc: VaultDocument) => {
    const href = doc.file_data || doc.file_path;
    if (!href) {
      toast.info(`"${doc.name}" only has metadata stored — upload a fresh file copy to enable download.`);
      return;
    }
    const link = document.createElement('a');
    link.href = href;
    link.download = doc.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Downloading ${doc.name}`);
  };

  const handlePreviewClick = (doc: VaultDocument) => {
    const lower = doc.name.toLowerCase();
    if (
      doc.category === 'award_certificate' ||
      lower.includes('official_scholar_award_certificate') ||
      lower.includes('scholar_award')
    ) {
      setShowAwardCertModal(true);
      return;
    }
    setPreviewDoc(doc);
  };

  // Requirement checklist evaluation against real vault docs
  const checklistItems = useMemo(() => {
    return CORE_REQUIREMENT_CHECKLIST.map((req) => {
      const match = documents.find((d) => {
        const hay = `${d.category} ${d.name}`.toLowerCase();
        return (
          d.category.toLowerCase() === req.category.toLowerCase() ||
          req.keywords.some((kw) => hay.includes(kw))
        );
      });
      return {
        ...req,
        matchedDoc: match || null,
      };
    });
  }, [documents]);

  const missingRequirements = checklistItems.filter((item) => !item.matchedDoc);
  const rejectedDocs = documents.filter((d) => d.status === 'rejected');
  const verifiedCount = documents.filter((d) => d.status === 'verified').length;
  const pendingCount = documents.filter((d) => d.status === 'pending').length;

  const appNeedsCorrection = useMemo(() => {
    const status = String(activeApp?.status || '').toLowerCase();
    return (
      status.includes('revision') ||
      status.includes('action_required') ||
      status.includes('returned')
    );
  }, [activeApp]);

  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q);
      const matchesCategory =
        selectedCategoryFilter === 'all' ||
        doc.category.toLowerCase() === selectedCategoryFilter.toLowerCase();
      const matchesStatus = statusFilter === 'all' || doc.status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [documents, searchQuery, selectedCategoryFilter, statusFilter]);

  const usedMB = useMemo(() => {
    let totalBytes = 0;
    documents.forEach((doc) => {
      if (doc.size && doc.size !== '—') {
        const match = doc.size.match(/([\d.]+)\s*(B|KB|MB|GB)?/i);
        if (match) {
          const val = parseFloat(match[1]);
          const unit = (match[2] || 'MB').toUpperCase();
          if (unit === 'B') totalBytes += val;
          else if (unit === 'KB') totalBytes += val * 1024;
          else if (unit === 'GB') totalBytes += val * 1024 * 1024 * 1024;
          else totalBytes += val * 1024 * 1024;
        }
      }
    });
    return Number((totalBytes / (1024 * 1024)).toFixed(1));
  }, [documents]);

  const totalMB = 50.0;
  const usedPercent = Math.min(100, Math.round((usedMB / totalMB) * 100));

  if (showAwardCertModal) {
    return (
      <ScholarshipAwardCertificateModal
        isOpen={true}
        onClose={() => setShowAwardCertModal(false)}
        backLabel="Back to Document Vault"
        applicantName={user?.name || activeApp?.applicant_name || 'Scholar Applicant'}
        applicantEmail={user?.email || activeApp?.applicant_email || ''}
        studentId={user?.student_id || user?.studentId || activeApp?.student_id || 'Pending'}
        programTitle={activeApp?.program_name || activeApp?.scholarshipTitle || 'Quezon City Scholarship Program (QCSP)'}
        awardAmount={Number(activeApp?.amount) || 0}
        school={user?.department || 'Partner Institution'}
        course={user?.major || 'Enrolled Degree Program'}
        gpa={user?.gpa || 0}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="Scholar Document Repository"
        title="Document Vault"
        description="Upload, track verification status, and manage required attachments for your Quezon City scholarship applications."
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={() => openUploadForCategory()}
            leftIcon={<UploadCloud className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Upload Document
          </Button>
        }
      />

      {/* Action Required / Correction Alert Banner */}
      {(rejectedDocs.length > 0 || appNeedsCorrection) && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
                {rejectedDocs.length > 0
                  ? `${rejectedDocs.length} document${rejectedDocs.length > 1 ? 's' : ''} need${rejectedDocs.length === 1 ? 's' : ''} replacement`
                  : 'Application document amendment requested'}
              </p>
              <p className="text-xs text-rose-800/90 dark:text-rose-300 leading-relaxed">
                {activeApp?.remarks ||
                  rejectedDocs[0]?.remarks ||
                  'Please upload a clear, valid replacement file so the QCYDO Secretariat can resume verification.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => openUploadForCategory(rejectedDocs[0]?.category)}
              leftIcon={<UploadCloud className="h-4 w-4" />}
            >
              Upload Replacement
            </Button>
            {appNeedsCorrection && (
              <Link to="/applications">
                <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                  Open Application
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Compact Vault Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-primary" />
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Vault Storage
              </span>
            </div>
            <span className="text-xs font-bold text-primary">{usedPercent}%</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden mt-3">
            <div
              className="bg-primary h-full rounded-full transition-all duration-500"
              style={{ width: `${usedPercent}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-2.5">
            <span className="font-semibold text-foreground">{usedMB} MB</span> of {totalMB} MB used
          </p>
        </Card>

        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Verification Progress</p>
            <p className="font-heading font-extrabold text-2xl text-foreground mt-0.5">
              {verifiedCount}
              <span className="text-sm font-semibold text-muted-foreground"> / {documents.length}</span>
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {pendingCount > 0 ? `${pendingCount} pending review` : 'All uploaded files reviewed'}
            </p>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/70 dark:border-emerald-900 shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </Card>

        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Core Requirements</p>
            <p className="font-heading font-extrabold text-2xl text-foreground mt-0.5">
              {CORE_REQUIREMENT_CHECKLIST.length - missingRequirements.length}
              <span className="text-sm font-semibold text-muted-foreground"> / {CORE_REQUIREMENT_CHECKLIST.length}</span>
            </p>
            <p className="text-xs mt-1 text-muted-foreground">
              {missingRequirements.length === 0
                ? 'Core checklist complete'
                : `${missingRequirements.length} missing item${missingRequirements.length > 1 ? 's' : ''}`}
            </p>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center border border-blue-200/70 dark:border-blue-900 shrink-0">
            <FileCheck2 className="h-5 w-5" />
          </div>
        </Card>
      </div>

      {/* Core Document Checklist — Missing Indicator Strip */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Standard Requirement Checklist</CardTitle>
              <CardDescription>
                Quickly see which core QCYDO documents are on file and upload any missing items.
              </CardDescription>
            </div>
            {missingRequirements.length === 0 ? (
              <Badge variant="success" size="md">
                <ShieldCheck className="h-3.5 w-3.5" /> Ready for Verification
              </Badge>
            ) : (
              <Badge variant="warning" size="md">
                <Clock className="h-3.5 w-3.5" /> {missingRequirements.length} Missing
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {checklistItems.map((item) => {
              const doc = item.matchedDoc;
              const isRejected = doc?.status === 'rejected';
              const isVerified = doc?.status === 'verified';
              return (
                <div
                  key={item.category}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                    !doc
                      ? 'border-dashed border-amber-300 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/20'
                      : isRejected
                      ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20'
                      : isVerified
                      ? 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-border bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground leading-snug">
                        {item.label}
                      </span>
                      {!doc ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 shrink-0">
                          Missing
                        </span>
                      ) : isVerified ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : isRejected ? (
                        <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      ) : (
                        <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {doc ? doc.name : 'Not uploaded yet'}
                    </p>
                  </div>
                  {(!doc || isRejected) && (
                    <button
                      type="button"
                      onClick={() => openUploadForCategory(item.category)}
                      className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-primary hover:text-blue-700 dark:hover:text-blue-300 bg-white dark:bg-slate-900 border border-border rounded-lg py-2 px-3 min-h-[36px] cursor-pointer transition-colors"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                      {isRejected ? 'Replace File' : 'Upload Now'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Main Document Repository */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Submitted Files</CardTitle>
              <CardDescription>
                Inspect verification status, preview uploaded attachments, or download copies.
              </CardDescription>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search files..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-10 pl-9 pr-8 text-xs bg-slate-50 dark:bg-slate-800/80 border border-border text-foreground rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="h-10 px-3 text-xs bg-slate-50 dark:bg-slate-800/80 border border-border text-foreground rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value="all">All Statuses</option>
                <option value="verified">Verified</option>
                <option value="pending">Pending Review</option>
                <option value="rejected">Needs Replacement</option>
              </select>
            </div>
          </div>

          {/* Horizontal scrollable category chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {['all', ...DOCUMENT_CATEGORIES].map((cat) => {
              const active = selectedCategoryFilter.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(cat)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors min-h-[36px] cursor-pointer ${
                    active
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat === 'all' ? `All Categories (${documents.length})` : cat}
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState label="Loading your Document Vault..." />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={loadVault} />
          ) : filteredDocs.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title={documents.length === 0 ? 'Your Document Vault is empty' : 'No matching documents'}
              description={
                documents.length === 0
                  ? 'Upload your QCitizen ID, Barangay Residency, Certified Grades, or Proof of Income to speed up scholarship verification.'
                  : 'Try clearing your search or switching category filters.'
              }
              action={
                documents.length === 0 ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openUploadForCategory()}
                    leftIcon={<UploadCloud className="h-4 w-4" />}
                  >
                    Upload First Document
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategoryFilter('all');
                      setStatusFilter('all');
                    }}
                  >
                    Reset Filters
                  </Button>
                )
              }
            />
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="md:hidden divide-y divide-border/70">
                {filteredDocs.map((doc) => (
                  <div key={doc.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 border border-blue-200/70 dark:border-blue-900">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-foreground break-words leading-snug">
                            {doc.name}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {doc.category}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={
                          doc.status === 'verified'
                            ? 'success'
                            : doc.status === 'pending'
                            ? 'warning'
                            : 'destructive'
                        }
                      >
                        {doc.status === 'verified'
                          ? 'Verified'
                          : doc.status === 'pending'
                          ? 'Pending'
                          : 'Rejected'}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Uploaded {formatDate(doc.uploadDate)}</span>
                      <span>{doc.size}</span>
                    </div>

                    {doc.status === 'rejected' && (
                      <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-2.5 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2">
                        <span className="line-clamp-2">
                          {doc.remarks || 'Needs a clearer or updated copy.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openUploadForCategory(doc.category)}
                          className="font-bold underline shrink-0 cursor-pointer"
                        >
                          Replace
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePreviewClick(doc)}
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        className="flex-1"
                      >
                        Preview
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownload(doc)}
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                        className="flex-1"
                      >
                        Download
                      </Button>
                      {doc.source !== 'application' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${doc.name}`}
                          onClick={() => setDeleteTargetId(doc.id)}
                          className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-3"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/60 text-muted-foreground uppercase border-b border-border font-bold text-[11px] tracking-wider">
                    <tr>
                      <th className="py-3.5 px-5">Document</th>
                      <th className="py-3.5 px-4">Category</th>
                      <th className="py-3.5 px-4">Uploaded</th>
                      <th className="py-3.5 px-4">Size</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {filteredDocs.map((doc) => (
                      <tr
                        key={doc.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 border border-blue-200/70 dark:border-blue-900">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground truncate max-w-xs">
                                {doc.name}
                              </p>
                              {doc.status === 'rejected' && doc.remarks && (
                                <p className="text-[11px] text-rose-600 dark:text-rose-400 truncate max-w-xs mt-0.5">
                                  {doc.remarks}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px] border border-border/70">
                            {doc.category}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap">
                          {formatDate(doc.uploadDate)}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap">
                          {doc.size}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <Badge
                            variant={
                              doc.status === 'verified'
                                ? 'success'
                                : doc.status === 'pending'
                                ? 'warning'
                                : 'destructive'
                            }
                          >
                            {doc.status === 'verified'
                              ? 'Verified'
                              : doc.status === 'pending'
                              ? 'Pending Review'
                              : 'Needs Replacement'}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {doc.status === 'rejected' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openUploadForCategory(doc.category)}
                                className="h-8 px-2.5 text-[11px] mr-1"
                              >
                                Replace
                              </Button>
                            )}
                            <button
                              type="button"
                              onClick={() => handlePreviewClick(doc)}
                              title="Preview Document"
                              aria-label={`Preview ${doc.name}`}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-primary hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(doc)}
                              title="Download Document"
                              aria-label={`Download ${doc.name}`}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                            {doc.source !== 'application' && (
                              <button
                                type="button"
                                onClick={() => setDeleteTargetId(doc.id)}
                                title="Delete Document"
                                aria-label={`Delete ${doc.name}`}
                                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Upload Modal */}
      {showUploadModal && (
        <Modal
          isOpen={showUploadModal}
          onClose={() => !isUploading && setShowUploadModal(false)}
          title="Upload Document to Vault"
          description="Select a PDF, PNG, or JPG file (up to 10 MB). Uploaded files are queued for QCYDO verification."
          footer={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowUploadModal(false)}
                disabled={isUploading}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleUploadSubmit}
                isLoading={isUploading}
                disabled={isUploading || !newDocName.trim()}
              >
                {isUploading ? 'Uploading...' : 'Confirm Upload'}
              </Button>
            </>
          }
        >
          <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-foreground mb-1.5">
                Document Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full h-11 px-3 bg-white dark:bg-slate-900 border border-border text-foreground rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-foreground mb-1.5">
                Document File Name
              </label>
              <input
                type="text"
                placeholder="e.g. Barangay_Certificate_of_Residency.pdf"
                value={newDocName}
                onChange={(e) => setNewDocName(e.target.value)}
                required
                className="w-full h-11 px-3 bg-white dark:bg-slate-900 border border-border text-foreground rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 text-center space-y-2 transition-colors"
            >
              <input
                type="file"
                id="vault-file-upload"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={handleFileSelect}
              />
              <label htmlFor="vault-file-upload" className="cursor-pointer block space-y-1.5">
                <UploadCloud className="h-8 w-8 text-primary mx-auto" />
                <p className="font-semibold text-foreground text-sm">
                  {selectedFile ? selectedFile.name : 'Tap to choose or drag file here'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {selectedFile
                    ? `${formatFileSize(selectedFile.size)} • Ready to upload`
                    : 'Supports PDF, PNG, JPG up to 10 MB'}
                </p>
              </label>
            </div>
          </form>
        </Modal>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <Modal
          isOpen={!!previewDoc}
          onClose={() => setPreviewDoc(null)}
          title={previewDoc.name}
          description={`${previewDoc.category} • Uploaded ${formatDate(previewDoc.uploadDate)}`}
          maxWidth="lg"
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => setPreviewDoc(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleDownload(previewDoc)}
                leftIcon={<Download className="h-4 w-4" />}
              >
                Download
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <Badge
                variant={
                  previewDoc.status === 'verified'
                    ? 'success'
                    : previewDoc.status === 'pending'
                    ? 'warning'
                    : 'destructive'
                }
              >
                {previewDoc.status === 'verified'
                  ? 'Verified'
                  : previewDoc.status === 'pending'
                  ? 'Pending Review'
                  : 'Needs Replacement'}
              </Badge>
              <span className="text-muted-foreground">File size: {previewDoc.size}</span>
            </div>

            {previewDoc.file_data &&
            (previewDoc.file_data.startsWith('data:image/') ||
              previewDoc.mime_type?.startsWith('image/')) ? (
              <div className="rounded-2xl overflow-hidden border border-border bg-slate-100 dark:bg-slate-950 flex items-center justify-center max-h-[60vh]">
                <img
                  src={previewDoc.file_data}
                  alt={previewDoc.name}
                  className="max-h-[60vh] w-auto object-contain"
                />
              </div>
            ) : previewDoc.file_data &&
              (previewDoc.file_data.startsWith('data:application/pdf') ||
                previewDoc.mime_type === 'application/pdf') ? (
              <div className="rounded-2xl overflow-hidden border border-border bg-slate-100 dark:bg-slate-950">
                <iframe
                  src={previewDoc.file_data}
                  title={previewDoc.name}
                  className="w-full h-[55vh]"
                />
              </div>
            ) : (
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-border p-8 rounded-2xl flex flex-col items-center justify-center text-center space-y-2.5 min-h-[220px]">
                <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950 text-primary flex items-center justify-center">
                  <FileText className="h-6 w-6" />
                </div>
                <p className="font-semibold text-sm text-foreground break-all">{previewDoc.name}</p>
                <p className="text-xs text-muted-foreground max-w-sm">
                  Inline preview is available for newly uploaded PDF and image files. Use Download to save a copy if stored on the server.
                </p>
              </div>
            )}

            {previewDoc.remarks && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-3 text-xs text-amber-900 dark:text-amber-200">
                <span className="font-bold">Reviewer Note: </span>
                {previewDoc.remarks}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <Modal
          isOpen={!!deleteTargetId}
          onClose={() => !isDeleting && setDeleteTargetId(null)}
          title="Remove Document"
          description="Are you sure you want to permanently remove this file from your Document Vault?"
          footer={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteTargetId(null)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={confirmDelete}
                isLoading={isDeleting}
                disabled={isDeleting}
              >
                Delete Document
              </Button>
            </>
          }
        >
          <div className="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 rounded-xl text-xs flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            <p className="leading-relaxed">
              This action cannot be undone. If an active scholarship application relies on this file, upload a replacement immediately.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
};
