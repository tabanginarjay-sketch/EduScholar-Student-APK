import React, { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X,
  Download,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Minimize2,
  FileText,
  Trash2,
  ScanLine,
  ShieldCheck,
  Award,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
} from 'lucide-react';

const PdfCanvasViewer = lazy(() =>
  import('./PdfCanvasViewer').then((m) => ({ default: m.PdfCanvasViewer }))
);
import { toast } from 'sonner';
import type { VaultDocument, StudentUser } from '../types';
import { formatShortDate, formatCurrency } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { MobileButton } from './MobilePrimitives';

export type PreviewKind = 'image' | 'pdf' | 'award_certificate' | 'text' | 'fallback';

export function resolveDocumentPreviewKind(doc: VaultDocument): PreviewKind {
  const data = (doc.file_data || '').trim();
  const path = (doc.file_path || '').trim();
  const mime = (doc.mime_type || '').toLowerCase();
  const name = (doc.name || '').toLowerCase();

  if (
    data.startsWith('data:image/') ||
    (data && mime.startsWith('image/')) ||
    (!data && /^(https?:\/\/|\/media\/)/i.test(path) && /\.(png|jpe?g|webp|gif|bmp)$/i.test(path))
  ) {
    return 'image';
  }

  if (
    data.startsWith('data:application/pdf') ||
    (data && (mime.includes('pdf') || name.endsWith('.pdf')))
  ) {
    return 'pdf';
  }

  if (
    doc.category === 'award_certificate' ||
    /official_scholar_award_certificate/i.test(doc.name)
  ) {
    return 'award_certificate';
  }

  if (data.startsWith('data:text/')) {
    return 'text';
  }

  return 'fallback';
}

export function getDocumentImageThumb(doc: VaultDocument): string | null {
  const data = (doc.file_data || '').trim();
  const path = (doc.file_path || '').trim();
  const mime = (doc.mime_type || '').toLowerCase();
  if (data.startsWith('data:image/') || (data && mime.startsWith('image/'))) {
    return data;
  }
  if (/^(https?:\/\/|\/media\/)/i.test(path) && /\.(png|jpe?g|webp|gif|bmp)$/i.test(path)) {
    return path;
  }
  return null;
}

function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
    const isBase64 = /;base64/i.test(header);
    if (!isBase64) {
      return new Blob([decodeURIComponent(body)], { type: mime });
    }
    const binary = atob(body.replace(/\s/g, ''));
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function extractCertCode(doc: VaultDocument): string {
  const match = (doc.name || doc.file_path || '').match(/(QC[A-Z0-9-]{4,}|CERT-[A-Z0-9-]+)/i);
  return match ? match[1].replace(/\.pdf$/i, '') : `QCYDO-2026-${String(doc.id).padStart(4, '0')}`;
}

async function renderAwardCertificatePng(params: {
  scholarName: string;
  studentId?: string;
  school?: string;
  programLabel: string;
  grantAmount?: number | null;
  certCode: string;
  issuedDate: string;
}): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 840;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Ivory certificate surface
  const bg = ctx.createLinearGradient(0, 0, 1200, 840);
  bg.addColorStop(0, '#FFFFFF');
  bg.addColorStop(0.55, '#F8FBFF');
  bg.addColorStop(1, '#EEF5FF');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 840);

  // Royal Navy top canopy banner
  const topGrad = ctx.createLinearGradient(0, 0, 1200, 180);
  topGrad.addColorStop(0, '#08142C');
  topGrad.addColorStop(0.55, '#132C59');
  topGrad.addColorStop(1, '#1D4ED8');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 1200, 175);

  // Gold accent border frame
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 1152, 792);
  ctx.strokeStyle = 'rgba(29, 78, 216, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, 1128, 768);

  // Gold hairline under top banner
  const trimGrad = ctx.createLinearGradient(0, 175, 1200, 175);
  trimGrad.addColorStop(0, '#1D4ED8');
  trimGrad.addColorStop(0.5, '#FBBF24');
  trimGrad.addColorStop(1, '#1D4ED8');
  ctx.fillStyle = trimGrad;
  ctx.fillRect(24, 173, 1152, 6);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('REPUBLIC OF THE PHILIPPINES  •  QUEZON CITY GOVERNMENT', 600, 74);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('QUEZON CITY YOUTH DEVELOPMENT OFFICE (QCYDO)', 600, 118);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('GovServe EduScholar Digital Scholarship Registry', 600, 150);

  // Main Certificate Title
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL CERTIFICATE OF SCHOLARSHIP AWARD', 600, 244);

  ctx.fillStyle = '#475569';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('This official digital certificate is proudly awarded to', 600, 294);

  // Scholar Name
  ctx.fillStyle = '#0A162E';
  ctx.font = '800 46px Georgia, serif';
  ctx.fillText(params.scholarName.toUpperCase(), 600, 366);

  // Underline
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(320, 384, 560, 3);

  ctx.fillStyle = '#334155';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  const metaLine = [params.studentId ? `Scholar ID: ${params.studentId}` : '', params.school || 'Quezon City Partner Institution']
    .filter(Boolean)
    .join('   •   ');
  ctx.fillText(metaLine, 600, 426);

  // Award Box
  ctx.fillStyle = '#EFF6FF';
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(140, 462, 920, 156, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1E40AF';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.programLabel, 600, 514);

  if (params.grantAmount) {
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Approved Grant Award: ${formatCurrency(params.grantAmount)}`, 600, 566);
  }

  ctx.fillStyle = '#047857';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('STATUS: OFFICIALLY APPROVED & VERIFIED BY QCYDO', 600, 600);

  // Footer verification block
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 15px monospace';
  ctx.fillText(`Certificate No.: ${params.certCode}`, 90, 710);
  ctx.fillText(`Issued Date: ${params.issuedDate}`, 90, 738);
  ctx.fillText('Verification: GovServe QCYDO Digital Vault Seal', 90, 766);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0A162E';
  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('QCYDO Scholarship Secretariat', 1110, 720);
  ctx.fillStyle = '#64748B';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('Quezon City Hall, Elliptical Road, Diliman, QC', 1110, 746);

  return canvas.toDataURL('image/png');
}

export interface DocumentViewerModalProps {
  doc: VaultDocument | null;
  user?: StudentUser | null;
  programLabel?: string;
  grantAmount?: number | null;
  deleting?: boolean;
  onClose: () => void;
  onResubmit?: (doc: VaultDocument) => void;
  onDelete?: (doc: VaultDocument) => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  doc,
  user,
  programLabel = 'Quezon City Scholarship Program',
  grantAmount = null,
  deleting = false,
  onClose,
  onResubmit,
  onDelete,
}) => {
  const prefersReduced = useReducedMotion();
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [downloadingCert, setDownloadingCert] = useState(false);

  const kind = useMemo(() => (doc ? resolveDocumentPreviewKind(doc) : 'fallback'), [doc]);

  // Reset viewer zoom/rotation whenever a new file is opened
  useEffect(() => {
    if (doc) {
      playSound('modalOpen');
      setZoom(1);
      setRotation(0);
      setFullscreen(false);
    }
  }, [doc]);

  // Build real Blob URL for PDFs & downloadable files so Chrome/Safari/Edge render & open cleanly
  const blobUrl = useMemo(() => {
    if (!doc?.file_data) return null;
    if (!doc.file_data.startsWith('data:')) return null;
    const blob = dataUrlToBlob(doc.file_data, doc.mime_type || 'application/pdf');
    if (!blob) return null;
    return URL.createObjectURL(blob);
  }, [doc?.file_data, doc?.mime_type]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const decodedText = useMemo(() => {
    if (kind !== 'text' || !doc?.file_data) return null;
    try {
      const idx = doc.file_data.indexOf(',');
      if (idx === -1) return null;
      const body = doc.file_data.slice(idx + 1);
      return /;base64/i.test(doc.file_data.slice(0, idx)) ? atob(body) : decodeURIComponent(body);
    } catch {
      return null;
    }
  }, [kind, doc?.file_data]);

  const certCode = doc ? extractCertCode(doc) : '';

  const handleOpenExternal = () => {
    if (!doc) return;
    tapHaptic();
    const targetUrl = blobUrl || (doc.file_path && /^https?:\/\//i.test(doc.file_path) ? doc.file_path : null);
    if (!targetUrl) {
      toast.info('Tap Download to save a copy to your device.');
      return;
    }
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadFile = async () => {
    if (!doc) return;
    tapHaptic();

    if (kind === 'award_certificate') {
      setDownloadingCert(true);
      try {
        const pngDataUrl = await renderAwardCertificatePng({
          scholarName: user?.name || 'Quezon City Scholar',
          studentId: user?.student_id || user?.studentId,
          school: user?.department,
          programLabel,
          grantAmount,
          certCode,
          issuedDate: formatShortDate(doc.uploadDate),
        });
        const a = document.createElement('a');
        a.href = pngDataUrl;
        a.download = `${doc.name.replace(/\.pdf$/i, '')}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success('Official Award Certificate downloaded!');
      } catch {
        toast.error('Could not export certificate right now.');
      } finally {
        setDownloadingCert(false);
      }
      return;
    }

    const href = blobUrl || doc.file_data || doc.file_path;
    if (!href) {
      toast.info('No downloadable binary is attached to this record.');
      return;
    }
    const a = document.createElement('a');
    a.href = href;
    a.download = doc.name || 'document';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success(`Downloading ${doc.name}`);
  };

  const portalTarget =
    typeof document !== 'undefined'
      ? document.getElementById('mobile-viewport-root') || document.body
      : null;

  const imageSrc = doc ? getDocumentImageThumb(doc) : null;

  const content = (
    <AnimatePresence>
      {doc && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Viewing ${doc.name}`}
          data-bottom-sheet-open="true"
          data-testid="vault-document-viewer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0 : 0.18 }}
          className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-950/75 backdrop-blur-[4px]"
          onClick={onClose}
        >
          <motion.div
            initial={prefersReduced ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-[430px] bg-surface border-t border-border/80 shadow-2xl flex flex-col overflow-hidden transition-all ${
              fullscreen
                ? 'h-[98dvh] rounded-t-[22px]'
                : 'max-h-[90dvh] rounded-t-[28px]'
            }`}
          >
            {/* Top Grabber */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="h-1 w-10 rounded-full bg-border" />
            </div>

            {/* Viewer Header */}
            <div className="px-4 pb-3 pt-1 flex items-start justify-between gap-2.5 border-b border-border/70 shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                      doc.status === 'verified'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : doc.status === 'rejected'
                        ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {doc.status === 'verified' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : doc.status === 'rejected' ? (
                      <AlertCircle className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    {doc.status === 'verified'
                      ? 'Approved'
                      : doc.status === 'rejected'
                      ? 'Needs Fix'
                      : 'Pending Review'}
                  </span>
                  <span className="text-[10px] font-bold text-muted uppercase tracking-wide truncate">
                    {kind === 'pdf'
                      ? 'PDF'
                      : kind === 'image'
                      ? 'Image'
                      : kind === 'award_certificate'
                      ? 'Official Certificate'
                      : 'Document'}
                  </span>
                </div>
                <h3 className="font-heading font-extrabold text-[14.5px] text-foreground leading-snug truncate mt-1">
                  {doc.name}
                </h3>
                <p className="text-[11px] text-muted truncate">
                  {doc.category} • {doc.size} • Uploaded {formatShortDate(doc.uploadDate)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(kind === 'image' || kind === 'pdf') && (
                  <button
                    type="button"
                    aria-label={fullscreen ? 'Exit fullscreen preview' : 'Expand fullscreen preview'}
                    data-compact-touch="true"
                    onClick={() => {
                      tapHaptic();
                      setFullscreen((v) => !v);
                    }}
                    className="h-9 w-9 rounded-xl bg-surface-2 text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    {fullscreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close document viewer"
                  data-compact-touch="true"
                  onClick={onClose}
                  className="h-9 w-9 rounded-xl bg-surface-2 text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Scrollable Preview Body */}
            <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 pb-[calc(var(--app-safe-bottom)+18px)]">
              {/* CASE 1: IMAGE VIEWER WITH ZOOM & ROTATE */}
              {kind === 'image' && imageSrc && (
                <div className="space-y-2">
                  <div
                    className={`relative rounded-2xl overflow-auto border border-border bg-slate-950/92 flex items-center justify-center ${
                      fullscreen ? 'h-[62dvh]' : 'h-[38dvh] min-h-[230px]'
                    }`}
                  >
                    <img
                      src={imageSrc}
                      alt={doc.name}
                      data-testid="vault-preview-image"
                      style={{
                        transform: `scale(${zoom}) rotate(${rotation}deg)`,
                        transformOrigin: 'center center',
                      }}
                      className="max-w-full max-h-full object-contain transition-transform duration-200 select-none"
                    />
                  </div>

                  {/* Image Interactive Toolbar */}
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-compact-touch="true"
                        aria-label="Zoom out"
                        disabled={zoom <= 1}
                        onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))))}
                        className="h-8 px-2.5 rounded-xl bg-surface-2 border border-border text-xs font-bold text-foreground inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      >
                        <ZoomOut className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-[11px] font-extrabold text-muted tabular-nums min-w-[38px] text-center">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        data-compact-touch="true"
                        aria-label="Zoom in"
                        disabled={zoom >= 2.5}
                        onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(2))))}
                        className="h-8 px-2.5 rounded-xl bg-surface-2 border border-border text-xs font-bold text-foreground inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        data-compact-touch="true"
                        aria-label="Rotate image 90 degrees"
                        onClick={() => setRotation((r) => (r + 90) % 360)}
                        className="h-8 px-2.5 rounded-xl bg-surface-2 border border-border text-xs font-bold text-foreground inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCw className="h-3.5 w-3.5" /> Rotate
                      </button>
                    </div>

                    {blobUrl && (
                      <button
                        type="button"
                        data-compact-touch="true"
                        onClick={handleOpenExternal}
                        className="h-8 px-2.5 rounded-xl bg-primary/10 text-primary text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Full Tab
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* CASE 2: REAL MOBILE-COMPATIBLE CANVAS PDF VIEWER (Works on Android, iOS & Desktop) */}
              {kind === 'pdf' && doc.file_data && (
                <Suspense
                  fallback={
                    <div className="h-[240px] rounded-2xl bg-slate-900/90 border border-border flex flex-col items-center justify-center gap-2 text-blue-100">
                      <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                      <span className="text-[11px] font-bold">Loading PDF viewer...</span>
                    </div>
                  }
                >
                  <PdfCanvasViewer
                    fileData={doc.file_data}
                    fileName={doc.name}
                    fullscreen={fullscreen}
                    onOpenExternal={blobUrl ? handleOpenExternal : undefined}
                  />
                </Suspense>
              )}

              {/* CASE 3: OFFICIAL QCYDO SCHOLAR AWARD CERTIFICATE */}
              {kind === 'award_certificate' && (
                <div
                  data-testid="vault-preview-certificate"
                  className="rounded-2xl overflow-hidden border-2 border-amber-400/70 dark:border-amber-400/45 bg-gradient-to-br from-white via-[#F9FBFF] to-[#EEF4FF] dark:from-[#0E1E3F] dark:via-[#0A1733] dark:to-[#081228] shadow-md"
                >
                  <div className="hero-navy-mesh px-4 py-3.5 text-center text-white relative overflow-hidden">
                    <div className="h-[3px] absolute inset-x-0 bottom-0 prestige-trim-flow" />
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <img
                        src="/logo-system.webp"
                        alt="GovServe"
                        className="h-7 w-7 rounded-full bg-white p-0.5 ring-2 ring-amber-300/70"
                      />
                      <span className="text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-amber-200">
                        Quezon City Government • QCYDO
                      </span>
                    </div>
                    <p className="font-heading font-extrabold text-[13px] tracking-tight">
                      Official Certificate of Scholarship Award
                    </p>
                  </div>

                  <div className="p-4 text-center space-y-2.5">
                    <p className="text-[10.5px] text-muted font-medium">
                      Proudly awarded &amp; digitally verified for
                    </p>
                    <p className="font-heading font-extrabold text-[18px] text-[#0A162E] dark:text-white tracking-tight">
                      {user?.name || 'Quezon City Scholar'}
                    </p>
                    <div className="h-[2px] w-28 mx-auto bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
                    <p className="text-[11px] font-semibold text-muted">
                      {[user?.student_id || user?.studentId ? `ID ${user?.student_id || user?.studentId}` : null, user?.department]
                        .filter(Boolean)
                        .join(' • ') || 'Quezon City Accredited Institution'}
                    </p>

                    <div className="p-3 rounded-xl bg-blue-500/8 dark:bg-blue-400/12 border border-blue-300/40 dark:border-blue-400/25 space-y-1">
                      <p className="text-xs font-extrabold text-[#1D4ED8] dark:text-sky-200">
                        {programLabel}
                      </p>
                      {grantAmount ? (
                        <p className="font-heading font-extrabold text-base text-foreground tabular-nums">
                          {formatCurrency(grantAmount)} Grant Award
                        </p>
                      ) : null}
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        <Award className="h-3.5 w-3.5" /> Officially Approved &amp; Sealed
                      </span>
                    </div>

                    <div className="pt-1 flex items-center justify-between text-[10px] font-mono text-muted border-t border-border/60">
                      <span>No. {certCode}</span>
                      <span>Issued {formatShortDate(doc.uploadDate)}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* CASE 4: TEXT DOCUMENT PREVIEW */}
              {kind === 'text' && decodedText && (
                <pre className="p-3.5 rounded-2xl bg-background border border-border text-[11px] text-foreground font-mono whitespace-pre-wrap max-h-[38dvh] overflow-auto">
                  {decodedText}
                </pre>
              )}

              {/* CASE 5: FALLBACK STRUCTURED METADATA RECORD */}
              {kind === 'fallback' && (
                <div className="p-5 rounded-2xl bg-surface-2 border border-border/80 text-center space-y-2">
                  <div className="h-12 w-12 rounded-2xl bg-primary/12 text-primary flex items-center justify-center mx-auto">
                    <FileText className="h-6 w-6" />
                  </div>
                  <p className="text-xs font-extrabold text-foreground">
                    Verified Vault Record Attached
                  </p>
                  <p className="text-[11px] text-muted leading-relaxed">
                    This legacy record was logged without an embedded preview file. You can upload or scan a fresh copy anytime.
                  </p>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" /> QCYDO Vault Reference #{doc.id}
                  </div>
                </div>
              )}

              {/* Reviewer Feedback Callout */}
              {doc.reviewer_feedback && (
                <div
                  className={`p-3.5 rounded-2xl text-xs leading-relaxed space-y-1 ${
                    doc.status === 'rejected'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
                      : 'bg-surface-2 text-foreground'
                  }`}
                >
                  <p className="font-extrabold">
                    Authorized Reviewer Feedback
                    {doc.reviewer_name ? ` (${doc.reviewer_name})` : ''}
                  </p>
                  <p>{doc.reviewer_feedback}</p>
                </div>
              )}

              {/* Replacement Scanner CTA for non-verified vault files */}
              {doc.status !== 'verified' && doc.source === 'vault' && onResubmit && (
                <MobileButton
                  size="md"
                  className="w-full"
                  onClick={() => onResubmit(doc)}
                >
                  <ScanLine className="h-4 w-4" /> Scan &amp; Resubmit Replacement
                </MobileButton>
              )}

              {/* Download & Delete Row */}
              <div className="grid grid-cols-2 gap-2.5">
                <MobileButton
                  variant="outline"
                  loading={downloadingCert}
                  onClick={() => void handleDownloadFile()}
                >
                  <Download className="h-4 w-4" />{' '}
                  {kind === 'award_certificate' ? 'Save PNG' : 'Download'}
                </MobileButton>
                <MobileButton
                  variant="danger"
                  loading={deleting}
                  disabled={doc.source !== 'vault' || !onDelete}
                  onClick={() => onDelete && onDelete(doc)}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </MobileButton>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
};

