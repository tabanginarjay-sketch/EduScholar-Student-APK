import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Eye,
  Download,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Camera,
  FolderOpen,
  ChevronRight,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getMyDocuments,
  getMyApplications,
  uploadVaultDocument,
  deleteVaultDocument,
} from '../api/endpoints';
import type { VaultDocument } from '../types';
import { formatShortDate } from '../utils/sixStage';
import { compressImageToDataUrl } from '../utils/imageCompress';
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
import {
  PullToRefresh,
  StaggerList,
  StaggerItem,
  AnimatedProgressBar,
} from '../components/MotionPrimitives';

const CATEGORIES = [
  'Valid School ID / Resident ID',
  'Barangay Certificate of Residency',
  'Academic Transcript',
  'Proof of Income / Indigency',
  'Application Requirement',
  'Supporting Document',
] as const;

const CORE_CHECKLIST = [
  {
    cat: 'Valid School ID / Resident ID',
    label: 'QCitizen / School ID',
    match: (t: string) => /qcitizen|school id|valid id|resident id|student id/i.test(t),
  },
  {
    cat: 'Barangay Certificate of Residency',
    label: 'Barangay Residency',
    match: (t: string) => /barangay|residency/i.test(t),
  },
  {
    cat: 'Academic Transcript',
    label: 'Grades (COG) / COR',
    match: (t: string) => /grade|cog|cor|registration|transcript/i.test(t),
  },
  {
    cat: 'Proof of Income / Indigency',
    label: 'Income / Indigency',
    match: (t: string) => /income|indigency|itr|tax/i.test(t),
  },
];

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const VaultScreen: React.FC = () => {
  const [docs, setDocs] = useState<VaultDocument[]>([]);
  const [activeAppId, setActiveAppId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState<string>('all');

  // Upload bottom sheet
  const [uploadOpen, setUploadOpen] = useState(false);
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [docName, setDocName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const pickerRef = useRef<HTMLInputElement | null>(null);

  // Preview / Action sheet
  const [preview, setPreview] = useState<VaultDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docsRes, appsRes] = await Promise.allSettled([
        getMyDocuments(),
        getMyApplications(),
      ]);

      if (docsRes.status === 'rejected' && appsRes.status === 'rejected') {
        setError(
          toFriendlyErrorMessage(
            docsRes.reason,
            "We're temporarily unable to load your Document Vault. Please try again."
          )
        );
        setLoading(false);
        return;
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
            source: 'vault',
          }))
          : [];

      const appDocs: VaultDocument[] = [];
      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data)) {
        const apps = appsRes.value.data;
        if (apps[0]?.id) setActiveAppId(String(apps[0].id));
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
              source: 'application',
            });
          });
        });
      }

      setDocs([...vaultList, ...appDocs]);
    } catch {
      setError('Failed to load Document Vault.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const checklistStatus = useMemo(() => {
    return CORE_CHECKLIST.map((item) => {
      const matched = docs.find((d) =>
        item.match(`${d.category} ${d.name}`)
      );
      return { ...item, doc: matched || null };
    });
  }, [docs]);

  const readyCount = checklistStatus.filter(
    (c) => c.doc && c.doc.status !== 'rejected'
  ).length;
  const rejectedCount = docs.filter((d) => d.status === 'rejected').length;

  const filteredDocs = useMemo(() => {
    if (filterCat === 'all') return docs;
    if (filterCat === 'action') return docs.filter((d) => d.status === 'rejected');
    return docs.filter((d) => d.category === filterCat);
  }, [docs, filterCat]);

  const openUploadFor = (cat: string) => {
    setCategory(cat);
    setDocName('');
    setFile(null);
    setFilePreview(null);
    setUploadOpen(true);
  };

  const handleFileChosen = (chosen: File | null) => {
    setFile(chosen);
    if (!chosen) {
      setFilePreview(null);
      return;
    }
    if (!docName.trim()) {
      setDocName(chosen.name);
    }
    if (chosen.type.startsWith('image/')) {
      const url = URL.createObjectURL(chosen);
      setFilePreview(url);
    } else {
      setFilePreview(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error('Please snap a photo or choose a PDF/image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds the 10 MB limit.');
      return;
    }
    setUploading(true);
    try {
      const { dataUrl, approxBytes, mimeType } = await compressImageToDataUrl(file, 1200, 0.78);
      await uploadVaultDocument({
        name: docName.trim() || file.name,
        category,
        size: formatSize(approxBytes),
        fileData: dataUrl,
        mimeType,
        applicationId: activeAppId,
      });
      toast.success('Document uploaded to your Vault!');
      setUploadOpen(false);
      setFile(null);
      setFilePreview(null);
      setDocName('');
      await load();
    } catch (err: any) {
      toast.error(
        toFriendlyErrorMessage(
          err,
          'Could not upload your document right now. Please check your connection and try again.'
        )
      );
    } finally {
      setUploading(false);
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

  return (
    <PullToRefresh onRefresh={load}>
      <div className="px-4 py-4 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="font-heading font-extrabold text-xl text-foreground tracking-tight">
              Document Vault
            </h1>
            <p className="text-xs text-muted mt-0.5">
              Snap photos or upload official requirements
            </p>
          </div>
          <MobileButton size="sm" onClick={() => openUploadFor(CATEGORIES[0])}>
            <Plus className="h-4 w-4" /> Upload
          </MobileButton>
        </div>

        {loading ? (
          <MobileLoading label="Loading your Document Vault..." cards={3} />
        ) : error ? (
          <MobileError message={error} onRetry={load} />
        ) : (
          <>
            {/* Readiness Hero Card */}
            <MobileCard className="p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                    Core Requirements Checklist
                  </p>
                  <p className="font-heading font-extrabold text-base text-foreground mt-0.5 tabular-nums">
                    {readyCount} of 4 Ready
                  </p>
                </div>
                <StatusPill
                  label={
                    rejectedCount > 0
                      ? `${rejectedCount} Need Fix`
                      : readyCount === 4
                        ? 'Complete'
                        : `${4 - readyCount} Missing`
                  }
                  tone={rejectedCount > 0 ? 'danger' : readyCount === 4 ? 'success' : 'warning'}
                  dot
                />
              </div>

              <AnimatedProgressBar
                percent={(readyCount / 4) * 100}
                colorClass={readyCount === 4 ? 'bg-emerald-500' : 'bg-primary'}
              />

              {/* 2x2 Interactive Core Slots */}
              <div className="grid grid-cols-2 gap-2">
                {checklistStatus.map((slot) => {
                  const st = slot.doc?.status;
                  return (
                    <button
                      key={slot.cat}
                      type="button"
                      onClick={() =>
                        slot.doc && st !== 'rejected'
                          ? setPreview(slot.doc)
                          : openUploadFor(slot.cat)
                      }
                      className={`p-3 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer space-y-1.5 ${st === 'verified'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60'
                        : st === 'rejected'
                          ? 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900/60'
                          : st === 'pending'
                            ? 'bg-blue-50/60 dark:bg-blue-950/25 border-blue-200/80 dark:border-blue-900/60'
                            : 'bg-background border-dashed border-border'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-extrabold text-foreground truncate">
                          {slot.label}
                        </span>
                        {st === 'verified' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : st === 'rejected' ? (
                          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                        ) : st === 'pending' ? (
                          <Clock className="h-4 w-4 text-primary shrink-0" />
                        ) : (
                          <Plus className="h-4 w-4 text-amber-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-muted truncate">
                        {slot.doc
                          ? st === 'rejected'
                            ? 'Tap to re-upload'
                            : slot.doc.name
                          : 'Tap to snap / upload'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </MobileCard>

            {/* Compact Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {[
                { id: 'all', label: `All (${docs.length})` },
                ...(rejectedCount > 0 ? [{ id: 'action', label: `Needs Fix (${rejectedCount})` }] : []),
                ...CATEGORIES.slice(0, 4).map((c) => ({
                  id: c,
                  label: c.split(' / ')[0].replace('Barangay Certificate of Residency', 'Barangay'),
                })),
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilterCat(chip.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap min-h-[36px] transition-colors cursor-pointer ${filterCat === chip.id
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-surface border border-border text-muted'
                    }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Clean Compact File Rows (Tap any row for full preview & actions) */}
            {filteredDocs.length === 0 ? (
              <MobileEmpty
                icon={<UploadCloud className="h-7 w-7" />}
                title="No Documents Here Yet"
                description="Snap a photo or upload a PDF of your scholarship requirements so evaluators can verify them quickly."
                action={
                  <MobileButton className="w-full" onClick={() => openUploadFor(CATEGORIES[0])}>
                    <Camera className="h-4 w-4" /> Upload First File
                  </MobileButton>
                }
              />
            ) : (
              <StaggerList className="space-y-2">
                {filteredDocs.map((doc) => {
                  const isImage =
                    doc.mime_type?.startsWith('image/') ||
                    /\.(jpg|jpeg|png|webp)$/i.test(doc.name);
                  return (
                    <StaggerItem key={`${doc.source}-${doc.id}`}>
                      <MobileCard
                        onClick={() => setPreview(doc)}
                        className={`p-3.5 flex items-center gap-3 ${doc.status === 'rejected'
                          ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/30 dark:bg-rose-950/15'
                          : ''
                          }`}
                      >
                        <div
                          className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 ${doc.status === 'verified'
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : doc.status === 'rejected'
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-blue-50 text-primary dark:bg-blue-950/60 dark:text-blue-300'
                            }`}
                        >
                          {isImage ? (
                            <ImageIcon className="h-5 w-5" />
                          ) : (
                            <FileText className="h-5 w-5" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-foreground truncate">
                            {doc.name}
                          </p>
                          <p className="text-[11px] text-muted truncate mt-0.5">
                            {doc.category} • {formatShortDate(doc.uploadDate)}
                          </p>
                          {doc.status === 'rejected' && doc.remarks && (
                            <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 truncate mt-0.5">
                              Note: {doc.remarks}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <StatusPill
                            label={
                              doc.status === 'verified'
                                ? 'Verified'
                                : doc.status === 'rejected'
                                  ? 'Fix'
                                  : 'Pending'
                            }
                            tone={
                              doc.status === 'verified'
                                ? 'success'
                                : doc.status === 'rejected'
                                  ? 'danger'
                                  : 'warning'
                            }
                          />
                          <ChevronRight className="h-4 w-4 text-muted" />
                        </div>
                      </MobileCard>
                    </StaggerItem>
                  );
                })}
              </StaggerList>
            )}
          </>
        )}

        {/* Camera-Ready Upload Bottom Sheet */}
        <BottomSheet
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          title="Upload Requirement"
          subtitle="Photos are auto-compressed for fast, reliable mobile upload."
        >
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">Requirement Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-12 px-3.5 rounded-2xl border border-border bg-background text-xs font-semibold text-foreground focus:outline-none focus:border-primary"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Dual Camera / File Picker */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="p-4 rounded-2xl border border-primary/30 bg-blue-50/70 dark:bg-blue-950/40 text-primary dark:text-blue-300 flex flex-col items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
              >
                <Camera className="h-6 w-6" />
                <span className="text-xs font-extrabold">Take Photo</span>
                <span className="text-[10px] opacity-80">Phone Camera</span>
              </button>
              <button
                type="button"
                onClick={() => pickerRef.current?.click()}
                className="p-4 rounded-2xl border border-border bg-background text-foreground flex flex-col items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
              >
                <FolderOpen className="h-6 w-6 text-primary" />
                <span className="text-xs font-extrabold">Choose File</span>
                <span className="text-[10px] text-muted">PDF, JPG, PNG</span>
              </button>
            </div>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
            />
            <input
              ref={pickerRef}
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
            />

            {file && (
              <div className="p-3 rounded-2xl bg-background border border-border flex items-center gap-3">
                {filePreview ? (
                  <img
                    src={filePreview}
                    alt="Preview"
                    className="h-12 w-12 rounded-xl object-cover border border-border shrink-0"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-primary flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-foreground truncate">{file.name}</p>
                  <p className="text-[11px] text-muted">{formatSize(file.size)}</p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">Document Label</label>
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="e.g., COR_1stSem_2026.jpg"
                className="w-full h-11 px-3.5 rounded-2xl border border-border bg-background text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <MobileButton type="submit" size="lg" loading={uploading} disabled={!file} className="w-full">
              <UploadCloud className="h-4 w-4" /> Save to Document Vault
            </MobileButton>
          </form>
        </BottomSheet>

        {/* File Preview & Actions Bottom Sheet */}
        <BottomSheet
          open={Boolean(preview)}
          onClose={() => setPreview(null)}
          title={preview?.name || 'Document'}
          subtitle={
            preview ? `${preview.category} • ${formatShortDate(preview.uploadDate)}` : undefined
          }
        >
          {preview && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <StatusPill
                  label={
                    preview.status === 'verified'
                      ? 'Verified by QCYDO'
                      : preview.status === 'rejected'
                        ? 'Needs Replacement'
                        : 'Pending Review'
                  }
                  tone={
                    preview.status === 'verified'
                      ? 'success'
                      : preview.status === 'rejected'
                        ? 'danger'
                        : 'warning'
                  }
                  dot
                />
                <span className="text-xs text-muted font-medium">{preview.size}</span>
              </div>

              {preview.remarks && (
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                  Evaluator remark: {preview.remarks}
                </div>
              )}

              {preview.file_data?.startsWith('data:image/') ? (
                <img
                  src={preview.file_data}
                  alt={preview.name}
                  className="w-full max-h-[300px] object-contain rounded-2xl border border-border bg-background"
                />
              ) : (
                <div className="p-6 rounded-2xl bg-background border border-border text-center space-y-2">
                  <Eye className="h-7 w-7 text-primary mx-auto" />
                  <p className="text-xs font-bold text-foreground">Stored securely in QCYDO Vault</p>
                  <p className="text-[11px] text-muted">
                    Tap Save Copy below to download or open on your device.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                {preview.status === 'rejected' ? (
                  <MobileButton
                    variant="primary"
                    onClick={() => {
                      const cat = preview.category;
                      setPreview(null);
                      openUploadFor(cat);
                    }}
                  >
                    <RefreshCw className="h-4 w-4" /> Replace File
                  </MobileButton>
                ) : (
                  <MobileButton variant="primary" onClick={() => handleDownload(preview)}>
                    <Download className="h-4 w-4" /> Save Copy
                  </MobileButton>
                )}

                {preview.source === 'vault' ? (
                  <MobileButton
                    variant="outline"
                    loading={deleting}
                    className="!text-rose-600 !border-rose-200 dark:!border-rose-900/70"
                    onClick={() => handleDelete(preview)}
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </MobileButton>
                ) : (
                  <MobileButton variant="outline" onClick={() => setPreview(null)}>
                    Close
                  </MobileButton>
                )}
              </div>
            </div>
          )}
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
