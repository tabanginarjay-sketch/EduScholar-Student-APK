import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  ZoomIn,
  ZoomOut,
  FileText,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function decodeBase64Pdf(dataUrl: string): Uint8Array | null {
  try {
    const idx = dataUrl.indexOf(',');
    if (idx === -1) return null;
    const header = dataUrl.slice(0, idx);
    const body = dataUrl.slice(idx + 1);
    if (!/;base64/i.test(header)) {
      const str = decodeURIComponent(body);
      const out = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i);
      return out;
    }
    const bin = atob(body.replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export interface PdfCanvasViewerProps {
  fileData: string;
  fileName: string;
  fullscreen?: boolean;
  onOpenExternal?: () => void;
}

export const PdfCanvasViewer: React.FC<PdfCanvasViewerProps> = ({
  fileData,
  fileName,
  fullscreen = false,
  onOpenExternal,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [zoom, setZoom] = useState(1);

  // Load PDF document once per fileData
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setPageNum(1);
    setNumPages(0);

    const bytes = decodeBase64Pdf(fileData);
    if (!bytes) {
      setLoading(false);
      setErrorMsg('Could not decode PDF binary.');
      return;
    }

    const loadingTask = pdfjsLib.getDocument({ data: bytes });
    loadingTask.promise
      .then((pdf) => {
        if (cancelled) {
          void pdf.cleanup();
          return;
        }
        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setErrorMsg(err?.message || 'Unable to render this PDF inline.');
      });

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
      void loadingTask.destroy();
    };
  }, [fileData]);

  // Render active page at sharp devicePixelRatio whenever pageNum or zoom changes
  useEffect(() => {
    const pdf = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!pdf || !canvas || numPages === 0) return;

    let cancelled = false;

    const renderPage = async () => {
      try {
        renderTaskRef.current?.cancel();
        const page = await pdf.getPage(pageNum);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.max(260, Math.min(360, (canvas.parentElement?.clientWidth || 330) - 20)) * zoom;
        const cssScale = targetCssWidth / baseViewport.width;
        const dpr = Math.min(2.5, window.devicePixelRatio || 2);
        const viewport = page.getViewport({ scale: cssScale * dpr });

        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException' || cancelled) return;
        setErrorMsg('Unable to render page preview.');
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [numPages, pageNum, zoom, fullscreen]);

  if (errorMsg) {
    return (
      <div className="p-6 rounded-2xl bg-surface-2 border border-border text-center space-y-2.5">
        <div className="h-11 w-11 rounded-2xl bg-primary/12 text-primary flex items-center justify-center mx-auto">
          <FileText className="h-5.5 w-5.5" />
        </div>
        <p className="text-xs font-extrabold text-foreground">{fileName}</p>
        <p className="text-[11px] text-muted">{errorMsg}</p>
        {onOpenExternal && (
          <button
            type="button"
            onClick={onOpenExternal}
            className="h-9 px-4 rounded-xl bg-primary text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Open Full PDF
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`relative rounded-2xl overflow-auto border border-border bg-slate-900/90 p-2.5 flex items-start justify-center ${
          fullscreen ? 'h-[62dvh]' : 'h-[42dvh] min-h-[240px]'
        }`}
      >
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-blue-100">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
            <span className="text-[11px] font-bold">Rendering PDF pages...</span>
          </div>
        )}
        <canvas
          ref={canvasRef}
          data-testid="vault-preview-pdf-canvas"
          aria-label={`PDF preview of ${fileName} page ${pageNum}`}
          className={`rounded-lg shadow-lg bg-white transition-opacity duration-200 ${
            loading ? 'opacity-0' : 'opacity-100'
          }`}
        />
      </div>

      {/* PDF Page & Zoom Toolbar */}
      <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
        <div className="flex items-center gap-1">
          {numPages > 1 && (
            <>
              <button
                type="button"
                data-compact-touch="true"
                aria-label="Previous PDF page"
                disabled={pageNum <= 1}
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                className="h-8 w-8 rounded-xl bg-surface-2 border border-border inline-flex items-center justify-center text-foreground disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-[11px] font-extrabold text-foreground tabular-nums px-1.5">
                {pageNum} / {numPages}
              </span>
              <button
                type="button"
                data-compact-touch="true"
                aria-label="Next PDF page"
                disabled={pageNum >= numPages}
                onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                className="h-8 w-8 rounded-xl bg-surface-2 border border-border inline-flex items-center justify-center text-foreground disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            data-compact-touch="true"
            aria-label="Zoom out PDF"
            disabled={zoom <= 1}
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
            className="h-8 px-2 rounded-xl bg-surface-2 border border-border inline-flex items-center justify-center text-foreground disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="text-[10.5px] font-extrabold text-muted tabular-nums min-w-[36px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            data-compact-touch="true"
            aria-label="Zoom in PDF"
            disabled={zoom >= 2}
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.35).toFixed(2))))}
            className="h-8 px-2 rounded-xl bg-surface-2 border border-border inline-flex items-center justify-center text-foreground disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>

        {onOpenExternal && (
          <button
            type="button"
            data-compact-touch="true"
            onClick={onOpenExternal}
            className="h-8 px-2.5 rounded-xl bg-primary/10 text-primary text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Open Full PDF
          </button>
        )}
      </div>
    </div>
  );
};
