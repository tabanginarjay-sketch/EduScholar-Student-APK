import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Camera,
  X,
  RotateCw,
  Crop,
  Sparkles,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  UploadCloud,
  RefreshCw,
  SlidersHorizontal,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  detectDocumentBounds,
  renderEnhancedDocumentScan,
  buildPdfFromJpegDataUrl,
  formatByteSize,
  FULL_CROP,
  type CropInsets,
  type ScanFilterMode,
} from '../utils/documentPdf';
import { tapHaptic } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { MobileButton } from './MobilePrimitives';
import { AnimatedProgressBar } from './MotionPrimitives';

export interface ScannedDocumentResult {
  name: string;
  category: string;
  dataUrl: string;
  mimeType: 'application/pdf' | 'image/jpeg';
  sizeLabel: string;
  approxBytes: number;
  previewImageUrl: string;
}

interface DocumentScannerModalProps {
  open: boolean;
  initialCategory: string;
  initialName?: string;
  categories?: readonly string[];
  modeLabel?: string;
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (result: ScannedDocumentResult) => Promise<void> | void;
}

type ScannerStep = 'capture' | 'edit' | 'preview';

const FILTER_OPTIONS: Array<{ id: ScanFilterMode; label: string }> = [
  { id: 'crisp', label: 'Doc Crisp' },
  { id: 'bw', label: 'Clean B&W' },
  { id: 'grayscale', label: 'Grayscale' },
  { id: 'original', label: 'Original' },
];

export const DocumentScannerModal: React.FC<DocumentScannerModalProps> = ({
  open,
  initialCategory,
  initialName = '',
  categories,
  modeLabel = 'Built-in Document Scanner',
  submitting = false,
  onClose,
  onConfirm,
}) => {
  const [step, setStep] = useState<ScannerStep>('capture');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [crop, setCrop] = useState<CropInsets>(FULL_CROP);
  const [filter, setFilter] = useState<ScanFilterMode>('crisp');
  const [showCropSliders, setShowCropSliders] = useState(false);

  const [renderedJpeg, setRenderedJpeg] = useState('');
  const [renderedDims, setRenderedDims] = useState({ width: 0, height: 0, approxBytes: 0 });
  const [exportFormat, setExportFormat] = useState<'pdf' | 'jpeg'>('pdf');
  const [docName, setDocName] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const prefersReduced = useReducedMotion();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera is unavailable on this device. Choose or take a photo below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.getCapabilities === 'function') {
        const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
        setTorchSupported(Boolean(caps?.torch));
      }
      setCameraReady(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err: any) {
      const n = String(err?.name || '');
      if (n === 'NotAllowedError' || n === 'PermissionDeniedError') {
        setCameraError('Camera permission was denied. Allow camera access or select a photo from your device.');
      } else {
        setCameraError('No live camera detected. Select a photo of your document to crop, enhance & export as PDF.');
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setStep('capture');
    setCategory(initialCategory);
    const defaultSlug = (initialName || initialCategory || 'EduScholar_Document')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    setDocName(defaultSlug);
    setSourceImg(null);
    setRotationDeg(0);
    setCrop(FULL_CROP);
    setFilter('crisp');
    setExportFormat('pdf');
    setShowCropSliders(false);
    playSound('modalOpen');
    void startCamera();
    return () => stopCamera();
  }, [open, initialCategory, initialName, startCamera, stopCamera]);

  // Re-render enhanced preview whenever crop, rotation, or filter changes
  useEffect(() => {
    if (!sourceImg || (step !== 'edit' && step !== 'preview')) return;
    try {
      const res = renderEnhancedDocumentScan({
        img: sourceImg,
        rotationDeg,
        crop,
        filter,
        maxDimension: 1400,
        jpegQuality: 0.82,
      });
      setRenderedJpeg(res.jpegDataUrl);
      setRenderedDims({ width: res.width, height: res.height, approxBytes: res.approxBytes });
    } catch {
      toast.error('Could not render document preview.');
    }
  }, [sourceImg, rotationDeg, crop, filter, step]);

  const loadCapturedImageUrl = (url: string, suggestedName?: string) => {
    const img = new Image();
    img.onload = () => {
      stopCamera();
      setSourceImg(img);
      const autoCrop = detectDocumentBounds(img);
      setCrop(autoCrop);
      setRotationDeg(0);
      setFilter('crisp');
      if (suggestedName) {
        const clean = suggestedName.replace(/\.[^.]+$/, '');
        if (clean) setDocName(clean);
      }
      setStep('edit');
    };
    img.onerror = () => toast.error('Could not read that image. Please try another photo.');
    img.src = url;
  };

  const handleCaptureFrame = () => {
    const v = videoRef.current;
    if (!v || v.videoWidth === 0 || v.videoHeight === 0) return;
    tapHaptic();
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    loadCapturedImageUrl(c.toDataURL('image/jpeg', 0.92));
  };

  const handlePickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      toast.error('Image exceeds the 12 MB limit.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast.error('Select a photo (JPG/PNG) to use the scanner, or upload PDFs via File Picker.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => loadCapturedImageUrl(String(reader.result || ''), file.name);
    reader.readAsDataURL(file);
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
      tapHaptic();
    } catch {
      setTorchSupported(false);
    }
  };

  const applyAutoEdgeTrim = () => {
    if (!sourceImg) return;
    tapHaptic();
    const detected = detectDocumentBounds(sourceImg);
    setCrop(detected);
    toast.success('Document edges auto-framed.');
  };

  const handleFinalSubmit = async () => {
    if (!renderedJpeg || !renderedDims.width) return;
    tapHaptic();
    const baseName = (docName.trim() || 'Scanned_Document').replace(/\.(pdf|jpg|jpeg)$/i, '');

    if (exportFormat === 'pdf') {
      const { pdfDataUrl, approxBytes } = buildPdfFromJpegDataUrl(
        renderedJpeg,
        renderedDims.width,
        renderedDims.height
      );
      await onConfirm({
        name: `${baseName}.pdf`,
        category,
        dataUrl: pdfDataUrl,
        mimeType: 'application/pdf',
        sizeLabel: formatByteSize(approxBytes),
        approxBytes,
        previewImageUrl: renderedJpeg,
      });
    } else {
      await onConfirm({
        name: `${baseName}.jpg`,
        category,
        dataUrl: renderedJpeg,
        mimeType: 'image/jpeg',
        sizeLabel: formatByteSize(renderedDims.approxBytes),
        approxBytes: renderedDims.approxBytes,
        previewImageUrl: renderedJpeg,
      });
    }
  };

  if (!open) return null;

  const portalTarget =
    typeof document !== 'undefined'
      ? document.getElementById('mobile-viewport-root') || document.body
      : null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[130] bg-[#050C1B] text-white flex flex-col max-w-[430px] mx-auto"
      role="dialog"
      aria-modal="true"
      aria-label={modeLabel}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePickPhoto}
      />

      {/* Top Scanner Bar */}
      <div className="px-4 safe-pt-2.5 pb-3 flex items-center justify-between gap-2 bg-[#08152E] border-b border-white/10">
        <button
          type="button"
          data-compact-touch="true"
          onClick={() => {
            if (step === 'preview') setStep('edit');
            else if (step === 'edit') {
              setStep('capture');
              void startCamera();
            } else {
              stopCamera();
              onClose();
            }
          }}
          aria-label="Back or close scanner"
          className="h-9 w-9 rounded-xl bg-white/10 inline-flex items-center justify-center cursor-pointer"
        >
          {step === 'capture' ? <X className="h-4.5 w-4.5" /> : <ArrowLeft className="h-4.5 w-4.5" />}
        </button>

        <div className="min-w-0 text-center">
          <p className="font-heading font-extrabold text-sm leading-tight truncate">{modeLabel}</p>
          <p className="text-[10.5px] text-blue-200/80">
            {step === 'capture'
              ? 'Step 1 of 3 • Capture Document'
              : step === 'edit'
              ? 'Step 2 of 3 • Crop & Enhance'
              : 'Step 3 of 3 • Preview & Export PDF'}
          </p>
        </div>

        <div className="w-9 flex justify-end">
          {step === 'capture' && torchSupported && (
            <button
              type="button"
              data-compact-touch="true"
              aria-label={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
              onClick={toggleTorch}
              className={`h-9 w-9 rounded-xl inline-flex items-center justify-center cursor-pointer ${
                torchOn ? 'bg-amber-400 text-[#0B162C]' : 'bg-white/10 text-white'
              }`}
            >
              {torchOn ? <FlashlightOff className="h-4 w-4" /> : <Flashlight className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* STEP 1: LIVE CAMERA CAPTURE */}
      {step === 'capture' && (
        <div className="flex-1 flex flex-col justify-between p-4 safe-pb-6 gap-4 overflow-y-auto">
          {cameraReady ? (
            <div className="relative flex-1 min-h-[340px] rounded-[24px] overflow-hidden bg-black border border-white/15">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {/* Document Edge Framing Guides + Subtle Blue Scanning Beam */}
              <div className="absolute inset-6 pointer-events-none overflow-hidden rounded-xl">
                <span className="absolute top-0 left-0 h-8 w-8 border-t-[3.5px] border-l-[3.5px] border-amber-400 rounded-tl-xl" />
                <span className="absolute top-0 right-0 h-8 w-8 border-t-[3.5px] border-r-[3.5px] border-amber-400 rounded-tr-xl" />
                <span className="absolute bottom-0 left-0 h-8 w-8 border-b-[3.5px] border-l-[3.5px] border-amber-400 rounded-bl-xl" />
                <span className="absolute bottom-0 right-0 h-8 w-8 border-b-[3.5px] border-r-[3.5px] border-amber-400 rounded-br-xl" />
                {!prefersReduced && (
                  <motion.div
                    aria-hidden="true"
                    data-testid="scanner-beam"
                    animate={{ y: ['0%', '100%', '0%'] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-transparent via-sky-400/28 to-transparent pointer-events-none flex items-center"
                  >
                    <div className="w-full h-[1.5px] bg-gradient-to-r from-transparent via-sky-300/90 to-transparent shadow-[0_0_12px_rgba(56,189,248,0.75)]" />
                  </motion.div>
                )}
              </div>
              <div className="absolute bottom-3 inset-x-4 text-center">
                <span className="inline-block px-3 py-1 rounded-full bg-black/65 backdrop-blur-md text-[11px] font-semibold text-blue-100">
                  Align all 4 corners of your document inside the gold frame
                </span>
              </div>
            </div>
          ) : (
            <div className="my-auto rounded-[24px] bg-[#0B1B38] border border-white/12 p-6 text-center space-y-4">
              <div className="h-14 w-14 rounded-2xl bg-blue-500/20 text-sky-300 flex items-center justify-center mx-auto">
                <Camera className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <h3 className="font-heading font-extrabold text-base">
                  {cameraError ? 'Use Photo Scanner' : 'Starting Camera...'}
                </h3>
                <p className="text-xs text-blue-100/80 leading-relaxed">
                  {cameraError ||
                    'Position your COR, Certificate of Grades, or ID flat in good lighting.'}
                </p>
              </div>
              <div className="space-y-2 pt-1">
                <MobileButton
                  size="lg"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadCloud className="h-4.5 w-4.5" /> Select Document Photo to Scan
                </MobileButton>
                {cameraError && (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="text-xs font-bold text-sky-300 inline-flex items-center gap-1 py-1.5 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Live Camera
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Shutter & Gallery Dock */}
          {cameraReady && (
            <div className="flex items-center justify-between gap-4 px-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-11 px-3.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="h-4 w-4 text-amber-300" /> Gallery
              </button>

              <button
                type="button"
                aria-label="Capture document scan"
                onClick={handleCaptureFrame}
                className="h-16 w-16 rounded-full bg-white p-1.5 shadow-xl active:scale-95 transition-transform cursor-pointer"
              >
                <span className="block h-full w-full rounded-full border-4 border-[#0B1B38] bg-white" />
              </button>

              <div className="w-[88px]" />
            </div>
          )}
        </div>
      )}

      {/* STEP 2: EDGE CROP & IMAGE ENHANCEMENT */}
      {step === 'edit' && (
        <div className="flex-1 flex flex-col justify-between p-4 safe-pb-6 gap-3 overflow-y-auto">
          <div className="flex-1 min-h-[250px] rounded-[20px] bg-[#0B1528] border border-white/12 p-3 flex items-center justify-center overflow-hidden">
            {renderedJpeg ? (
              <img
                src={renderedJpeg}
                alt="Enhanced document scan preview"
                className="max-h-[340px] max-w-full object-contain rounded-lg shadow-xl"
              />
            ) : null}
          </div>

          {/* Tool Strip: Auto Edge, Rotate, Crop Trim */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={applyAutoEdgeTrim}
              className="h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/12 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Crop className="h-3.5 w-3.5 text-amber-300" /> Auto Edges
            </button>
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                setRotationDeg((r) => (r + 90) % 360);
              }}
              className="h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/12 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5 text-sky-300" /> Rotate 90°
            </button>
            <button
              type="button"
              onClick={() => setShowCropSliders((v) => !v)}
              className={`h-10 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                showCropSliders
                  ? 'bg-primary border-primary text-white'
                  : 'bg-white/10 border-white/12 text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Fine Crop
            </button>
          </div>

          {/* Fine Crop Sliders */}
          {showCropSliders && (
            <div className="p-3 rounded-2xl bg-[#0B1B38] border border-white/12 space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-bold text-blue-100">Adjust Crop Margins</span>
                <button
                  type="button"
                  data-compact-touch="true"
                  onClick={() => setCrop(FULL_CROP)}
                  className="text-amber-300 font-bold cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {(['top', 'bottom', 'left', 'right'] as const).map((edge) => (
                  <label key={edge} className="space-y-0.5 block">
                    <div className="flex justify-between text-[10px] text-blue-200/80 uppercase">
                      <span>{edge}</span>
                      <span>{Math.round(crop[edge] * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={35}
                      value={Math.round(crop[edge] * 100)}
                      onChange={(e) =>
                        setCrop((prev) => ({ ...prev, [edge]: Number(e.target.value) / 100 }))
                      }
                      className="w-full accent-amber-400"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Enhancement Filter Chips */}
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-200/75 inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-amber-300" /> Enhancement Filter
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-compact-touch="true"
                  onClick={() => {
                    tapHaptic();
                    setFilter(opt.id);
                  }}
                  className={`h-9 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    filter === opt.id
                      ? 'bg-primary border-primary text-white'
                      : 'bg-white/8 border-white/12 text-blue-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <MobileButton size="lg" className="w-full" onClick={() => setStep('preview')}>
            Preview &amp; Export PDF →
          </MobileButton>
        </div>
      )}

      {/* STEP 3: PREVIEW BEFORE SUBMISSION + PDF EXPORT */}
      {step === 'preview' && (
        <div className="flex-1 flex flex-col justify-between p-4 safe-pb-6 gap-4 overflow-y-auto">
          <div className="space-y-3">
            <div className="rounded-[20px] bg-[#0B1528] border border-white/12 p-3 flex flex-col items-center gap-2">
              {renderedJpeg && (
                <img
                  src={renderedJpeg}
                  alt="Final scanned document preview"
                  className="max-h-[210px] object-contain rounded-lg shadow-lg"
                />
              )}
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  Clear scan ready ({renderedDims.width}×{renderedDims.height}px •{' '}
                  {formatByteSize(renderedDims.approxBytes)})
                </span>
              </div>
            </div>

            {/* Export Format Toggle: PDF vs JPEG */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-blue-100">Export Format</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setExportFormat('pdf')}
                  className={`h-11 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    exportFormat === 'pdf'
                      ? 'bg-primary border-primary text-white'
                      : 'bg-white/8 border-white/15 text-blue-100'
                  }`}
                >
                  <FileText className="h-4 w-4" /> PDF Document (.pdf)
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat('jpeg')}
                  className={`h-11 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    exportFormat === 'jpeg'
                      ? 'bg-primary border-primary text-white'
                      : 'bg-white/8 border-white/15 text-blue-100'
                  }`}
                >
                  <ImageIcon className="h-4 w-4" /> Image (.jpg)
                </button>
              </div>
            </div>

            {categories && categories.length > 0 && (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-blue-100">Requirement Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#0B1B38] border border-white/15 text-xs text-white focus:outline-none focus:border-primary"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-blue-100">Document Filename</label>
              <div className="flex items-center rounded-xl bg-[#0B1B38] border border-white/15 overflow-hidden">
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="Certificate_of_Registration"
                  className="flex-1 h-11 px-3 bg-transparent text-xs text-white focus:outline-none"
                />
                <span className="px-3 text-xs font-mono font-bold text-amber-300">
                  .{exportFormat === 'pdf' ? 'pdf' : 'jpg'}
                </span>
              </div>
            </div>
          </div>

          {submitting && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
                <span>Encrypting &amp; uploading document...</span>
              </div>
              <AnimatedProgressBar
                percent={78}
                trackClass="bg-white/15"
                colorClass="bg-gradient-to-r from-blue-500 to-sky-400"
              />
            </div>
          )}

          <MobileButton
            size="lg"
            loading={submitting}
            className="w-full"
            onClick={() => void handleFinalSubmit()}
          >
            <UploadCloud className="h-4.5 w-4.5" /> Confirm &amp; Upload{' '}
            {exportFormat === 'pdf' ? 'PDF' : 'Image'}
          </MobileButton>
        </div>
      )}
    </div>
  );

  return portalTarget ? createPortal(modalNode, portalTarget) : modalNode;
};
