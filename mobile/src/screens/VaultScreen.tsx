import React, { useEffect, useState, useCallback, useMemo } from 'react';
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
import {
  MobileCard,
  StatusPill,
  BottomSheet,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
} from '../components/MobilePrimitives';

const CATEGORIES = [
  'Valid School ID / Resident ID',
  'Barangay Certificate of Residency',
  'Academic Transcript',
  'Proof of Income / Indigency',
  'Application Requirement',
  'Supporting Document',
] as const;

const CORE_CHECKLIST = [
  { cat: 'Valid School ID / Resident ID', label: 'QCitizen / School ID', kw: ['id', 'qcitizen'] },
  {
    cat: 'Barangay Certificate of Residency',
    label: 'Barangay Residency',
    kw: ['barangay', 'residency'],
  },
  { cat: 'Academic Transcript', label: 'Grades (COG) / COR', kw: ['grade', 'cog', 'cor', 'transcript'] },
  { cat: 'Proof of Income / Indigency', label: 'Income / Indigency', kw: ['income', 'indigency', 'itr'] },
];

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Could not read file'));
    r.readAsDataURL(file);
  });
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
  const [uploading, setUploading] = useState(false);

  // Preview sheet
  const [preview, setPreview] = useState<VaultDocument | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docsRes, appsRes] = await Promise.allSettled([
        getMyDocuments(),
        getMyApplications(),
      ]);

      if (docsRes.status === 'rejected' && appsRes.status === 'rejected') {
        setError('Unable to reach Document Vault. Check your server connection.');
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
        if (appsRes.value.data[0]?.id) {
          setActiveAppId(String(appsRes.value.data[0].id));
        }
        appsRes.value.data.forEach((app: any) => {
          const list = app.documents_submitted || app.form_data?.documentsSubmitted || [];
          if (Array.isArray(list)) {
            list.forEach((d: any, idx: number) => {
              const s = String(d.status || app.status || '').toLowerCase();
              appDocs.push({
                id: `app-${app.id}-${idx}`,
                name: d.name || 'Attachment.pdf',
                category: d.category || 'Application Requirement',
                uploadDate: d.uploadedAt || app.submission_date || app.created_at || '',
                status:
                  s.includes('approv') || s === 'verified'
                    ? 'verified'
                    : s.includes('reject') || s.includes('revision')
                    ? 'rejected'
                    : 'pending',
                size: d.size || '—',
                file_data: d.file_data || d.fileData,
                mime_type: d.mime_type || d.mimeType,
                remarks: d.remarks || app.remarks,
                source: 'application',
              });
            });
          }
        });
      }

      const seen = new Set<string>();
      const merged = [...vaultList, ...appDocs].filter((d) => {
        const key = d.name.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setDocs(merged);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const checklist = useMemo(
    () =>
      CORE_CHECKLIST.map((req) => {
        const found = docs.find((d) => {
          const hay = `${d.category} ${d.name}`.toLowerCase();
          return d.category === req.cat || req.kw.some((k) => hay.includes(k));
        });
        return { ...req, found };
      }),
    [docs]
  );

  const filtered = useMemo(
    () =>
      docs.filter((d) => filterCat === 'all' || d.category.toLowerCase() === filterCat.toLowerCase()),
    [docs, filterCat]
  );

  const openUploadFor = (cat?: string) => {
    if (cat) setCategory(cat);
    setDocName('');
    setFile(null);
    setUploadOpen(true);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim()) {
      toast.error('Enter a file name or select a file.');
      return;
    }
    if (file && file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds the 10 MB limit.');
      return;
    }

    setUploading(true);
    try {
      const fileData = file ? await readDataUrl(file) : undefined;
      const finalName = /\.(pdf|png|jpe?g)$/i.test(docName.trim())
        ? docName.trim()
        : `${docName.trim()}.pdf`;

      await uploadVaultDocument({
        name: finalName,
        category,
        size: file ? formatSize(file.size) : '—',
        fileData,
        mimeType: file?.type || 'application/pdf',
        applicationId: activeAppId,
      });

      toast.success('Document uploaded to your Vault.');
      setUploadOpen(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: VaultDocument) => {
    if (doc.source !== 'vault') return;
    try {
      await deleteVaultDocument(doc.id);
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      toast.success(`Removed ${doc.name}`);
    } catch {
      toast.error('Could not delete document.');
    }
  };

  const handleDownload = (doc: VaultDocument) => {
    const href = doc.file_data || doc.file_path;
    if (!href) {
      toast.info('Re-upload a file copy to enable local download.');
      return;
    }
    const a = document.createElement('a');
    a.href = href;
    a.download = doc.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="px-4 py-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-heading font-extrabold text-xl text-foreground">Document Vault</h1>
          <p className="text-xs text-muted">
            {docs.filter((d) => d.status === 'verified').length} of {docs.length} verified
          </p>
        </div>
        <MobileButton size="sm" onClick={() => openUploadFor()}>
          <Plus className="h-4 w-4" /> Upload
        </MobileButton>
      </div>

      {/* Core Requirement Checklist */}
      <div className="grid grid-cols-2 gap-2.5">
        {checklist.map((item) => {
          const st = item.found?.status;
          return (
            <MobileCard
              key={item.cat}
              onClick={() => (!item.found || st === 'rejected' ? openUploadFor(item.cat) : undefined)}
              className={`p-3 space-y-1.5 ${
                !item.found
                  ? 'border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20'
                  : st === 'rejected'
                  ? 'border-rose-300 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-foreground truncate">{item.label}</span>
                {!item.found ? (
                  <span className="text-[9px] font-bold uppercase text-amber-700 dark:text-amber-400">
                    Missing
                  </span>
                ) : st === 'verified' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                ) : st === 'rejected' ? (
                  <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
                ) : (
                  <Clock className="h-4 w-4 text-amber-500 shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-muted truncate">
                {item.found ? item.found.name : 'Tap to upload'}
              </p>
            </MobileCard>
          );
        })}
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {['all', ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filterCat === cat
                ? 'bg-primary text-white'
                : 'bg-surface border border-border text-muted'
            }`}
          >
            {cat === 'all' ? 'All Files' : cat}
          </button>
        ))}
      </div>

      {loading ? (
        <MobileLoading label="Loading Document Vault..." />
      ) : error ? (
        <MobileError message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <MobileEmpty
          icon={<FileText className="h-6 w-6" />}
          title="No documents yet"
          description="Upload your QCitizen ID, Barangay Residency, Grades, or Proof of Income."
          action={
            <MobileButton size="sm" onClick={() => openUploadFor()}>
              <UploadCloud className="h-4 w-4" /> Upload Document
            </MobileButton>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((doc) => (
            <MobileCard key={doc.id} className="p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0">
                    <FileText className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground break-words leading-snug">
                      {doc.name}
                    </p>
                    <p className="text-[11px] text-muted mt-0.5">
                      {doc.category} • {formatShortDate(doc.uploadDate)}
                    </p>
                  </div>
                </div>
                <StatusPill
                  label={
                    doc.status === 'verified'
                      ? 'Verified'
                      : doc.status === 'rejected'
                      ? 'Replace'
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
              </div>

              {doc.status === 'rejected' && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
                  <span className="truncate">{doc.remarks || 'Needs clearer replacement.'}</span>
                  <button
                    type="button"
                    onClick={() => openUploadFor(doc.category)}
                    className="font-bold underline shrink-0 cursor-pointer"
                  >
                    Replace
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 pt-0.5">
                <MobileButton
                  size="sm"
                  variant="outline"
                  onClick={() => setPreview(doc)}
                  className="flex-1"
                >
                  <Eye className="h-3.5 w-3.5" /> Preview
                </MobileButton>
                <MobileButton
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownload(doc)}
                  className="flex-1"
                >
                  <Download className="h-3.5 w-3.5" /> Save
                </MobileButton>
                {doc.source === 'vault' && (
                  <button
                    type="button"
                    aria-label="Delete document"
                    onClick={() => handleDelete(doc)}
                    className="h-9 w-9 rounded-xl border border-border text-rose-600 inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </MobileCard>
          ))}
        </div>
      )}

      {/* Upload Sheet */}
      <BottomSheet
        open={uploadOpen}
        onClose={() => !uploading && setUploadOpen(false)}
        title="Upload Document"
        subtitle="PDF, PNG, or JPG up to 10 MB"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-border bg-background text-xs text-foreground"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <label className="block p-5 rounded-2xl border-2 border-dashed border-border bg-background text-center cursor-pointer space-y-1.5">
            <input
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                setFile(picked);
                if (picked) setDocName(picked.name);
              }}
            />
            <UploadCloud className="h-7 w-7 text-primary mx-auto" />
            <p className="text-xs font-bold text-foreground">
              {file ? file.name : 'Tap to choose file or take photo'}
            </p>
            <p className="text-[11px] text-muted">
              {file ? formatSize(file.size) : 'PDF, JPG, PNG supported'}
            </p>
          </label>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">Document Name</label>
            <input
              type="text"
              required
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="e.g. Barangay_Residency.pdf"
              className="w-full h-11 px-3 rounded-xl border border-border bg-background text-xs text-foreground"
            />
          </div>

          <MobileButton type="submit" size="lg" loading={uploading} className="w-full">
            Upload to Vault
          </MobileButton>
        </form>
      </BottomSheet>

      {/* Preview Sheet */}
      <BottomSheet
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.name || 'Document'}
        subtitle={preview ? `${preview.category} • ${formatShortDate(preview.uploadDate)}` : undefined}
      >
        {preview && (
          <div className="space-y-4">
            {preview.file_data &&
            (preview.file_data.startsWith('data:image/') ||
              preview.mime_type?.startsWith('image/')) ? (
              <img
                src={preview.file_data}
                alt={preview.name}
                className="w-full rounded-2xl border border-border max-h-[50dvh] object-contain bg-background"
              />
            ) : preview.file_data &&
              (preview.file_data.startsWith('data:application/pdf') ||
                preview.mime_type === 'application/pdf') ? (
              <iframe
                src={preview.file_data}
                title={preview.name}
                className="w-full h-[50dvh] rounded-2xl border border-border"
              />
            ) : (
              <div className="p-8 rounded-2xl bg-background border border-border text-center space-y-2">
                <FileText className="h-10 w-10 text-primary mx-auto" />
                <p className="text-xs font-bold text-foreground break-all">{preview.name}</p>
                <p className="text-[11px] text-muted">
                  Inline preview is available for uploaded images and PDFs.
                </p>
              </div>
            )}
            <MobileButton size="md" onClick={() => handleDownload(preview)} className="w-full">
              <Download className="h-4 w-4" /> Download Copy
            </MobileButton>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
