import jsQR from 'jsqr';

interface CropBox {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

const SCREENSHOT_CROPS: CropBox[] = [
  // Exact upper-middle region where the Digital Scholar ID back QR sits on phone screenshots
  { sx: 0.14, sy: 0.12, sw: 0.72, sh: 0.54 },
  // Tighter crop around the ID card QR window
  { sx: 0.22, sy: 0.16, sw: 0.56, sh: 0.42 },
  // Center viewport (typical QR screenshot / centered card)
  { sx: 0.12, sy: 0.22, sw: 0.76, sh: 0.58 },
  // Lower-center viewport (Official Verification QR Pass bottom sheet)
  { sx: 0.1, sy: 0.36, sw: 0.8, sh: 0.58 },
  // Tight dead-center square
  { sx: 0.24, sy: 0.24, sw: 0.52, sh: 0.52 },
];

function runJsQrOnImageData(imageData: ImageData): string | null {
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return decoded?.data || null;
}

/**
 * Applies gentle contrast stretching on a copy of ImageData to rescue
 * dim, compressed, or low-contrast screenshots of QR codes.
 */
function buildHighContrastCopy(src: ImageData): ImageData {
  const out = new Uint8ClampedArray(src.data.length);
  let minL = 255;
  let maxL = 0;

  for (let i = 0; i < src.data.length; i += 4) {
    const lum = 0.299 * src.data[i] + 0.587 * src.data[i + 1] + 0.114 * src.data[i + 2];
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }

  const range = Math.max(1, maxL - minL);
  const mid = minL + range * 0.52;

  for (let i = 0; i < src.data.length; i += 4) {
    const lum = 0.299 * src.data[i] + 0.587 * src.data[i + 1] + 0.114 * src.data[i + 2];
    // Push darks darker and lights brighter while preserving module edges
    const norm = ((lum - minL) / range) * 255;
    const v = lum < mid ? Math.max(0, norm * 0.65) : Math.min(255, norm * 1.25 + 24);
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = 255;
  }

  return new ImageData(out, src.width, src.height);
}

function tryDecodeCanvas(
  img: HTMLImageElement | HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetMaxDim: number,
  tryContrastBoost: boolean
): string | null {
  if (sw < 24 || sh < 24) return null;
  const scale = Math.min(2.2, targetMaxDim / Math.max(sw, sh));
  const dw = Math.max(24, Math.round(sw * scale));
  const dh = Math.max(24, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  // Fill white behind any transparent edges so quiet zones stay crisp
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dw, dh);
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

  const imageData = ctx.getImageData(0, 0, dw, dh);
  const direct = runJsQrOnImageData(imageData);
  if (direct) return direct;

  if (tryContrastBoost) {
    const boosted = buildHighContrastCopy(imageData);
    return runJsQrOnImageData(boosted);
  }

  return null;
}

/**
 * Multi-pass QR decoder designed for both official downloaded QR PNGs AND
 * full-screen smartphone screenshots of the Digital Scholar ID card.
 */
export async function decodeQrFromImageElement(
  img: HTMLImageElement | HTMLCanvasElement
): Promise<string | null> {
  const natW = img instanceof HTMLImageElement ? img.naturalWidth || img.width : img.width;
  const natH = img instanceof HTMLImageElement ? img.naturalHeight || img.height : img.height;
  if (!natW || !natH) return null;

  // Pass 1: Native hardware-accelerated BarcodeDetector when supported (Android Chrome / Edge / WebView)
  try {
    const DetectorCtor = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
    if (typeof DetectorCtor === 'function') {
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const detected = await detector.detect(img);
      const raw = detected?.[0]?.rawValue;
      if (typeof raw === 'string' && raw.trim()) {
        return raw.trim();
      }
    }
  } catch {
    // Fall through cleanly to jsQR multi-pass
  }

  // Pass 2: Full-frame multi-scale jsQR (handles high-DPI 1080x2400 screenshots & clean PNGs)
  const maxNative = Math.max(natW, natH);
  const fullScales = Array.from(
    new Set([Math.min(maxNative, 1400), 1000, 720, 480].filter((s) => s >= 200))
  );
  for (const dim of fullScales) {
    const hit = tryDecodeCanvas(img, 0, 0, natW, natH, dim, false);
    if (hit) return hit;
  }

  // Pass 3: Full-frame contrast-boosted rescue
  const fullContrastHit = tryDecodeCanvas(img, 0, 0, natW, natH, 900, true);
  if (fullContrastHit) return fullContrastHit;

  // Pass 4: Targeted region crops (isolates small Scholar ID card QR inside tall phone screenshots)
  for (const crop of SCREENSHOT_CROPS) {
    const cx = Math.round(natW * crop.sx);
    const cy = Math.round(natH * crop.sy);
    const cw = Math.round(natW * crop.sw);
    const ch = Math.round(natH * crop.sh);
    const hit = tryDecodeCanvas(img, cx, cy, cw, ch, 720, true);
    if (hit) return hit;
  }

  return null;
}

export interface OfficialQrDownloadOptions {
  svgElement: SVGSVGElement | null;
  studentId: string;
  fullName: string;
  school: string;
}

function loadSvgAsImage(svgElement: SVGSVGElement): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const clone = svgElement.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '640');
    clone.setAttribute('height', '640');
    const serialized = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Renders a razor-sharp 1024x1240 Official EduScholar Verification QR Pass PNG
 * with generous pure-white quiet zones so both live cameras and image-upload QR Login
 * decode it reliably on the first try.
 */
export async function downloadOfficialQrPassPng({
  svgElement,
  studentId,
  fullName,
  school,
}: OfficialQrDownloadOptions): Promise<{ ok: boolean; filename: string; shared?: boolean }> {
  const safeId = (studentId || 'SCHOLAR').replace(/[^A-Za-z0-9_-]/g, '-');
  const filename = `EduScholar-QR-${safeId}.png`;

  if (!svgElement) {
    return { ok: false, filename };
  }

  const qrImg = await loadSvgAsImage(svgElement);
  const W = 1024;
  const H = 1240;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ok: false, filename };

  // Pure white base canvas for maximum scanner reliability
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // GovServe Royal Navy header banner
  const grad = ctx.createLinearGradient(0, 0, W, 168);
  grad.addColorStop(0, '#08142C');
  grad.addColorStop(0.55, '#0F2552');
  grad.addColorStop(1, '#1D4ED8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 168);

  // Gold accent bar
  const goldGrad = ctx.createLinearGradient(0, 168, W, 176);
  goldGrad.addColorStop(0, '#D97706');
  goldGrad.addColorStop(0.5, '#FBBF24');
  goldGrad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(0, 168, W, 8);

  // Header typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 42px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  ctx.fillText('EduScholar · Official QR Pass', W / 2, 82);

  ctx.fillStyle = '#BFDBFE';
  ctx.font = '600 24px Inter, system-ui, sans-serif';
  ctx.fillText('Quezon City GovServe • QCYDO Student Portal', W / 2, 128);

  // Clean subtle rounded frame AROUND a generous pure-white quiet zone
  const boxX = 122;
  const boxY = 232;
  const boxSize = 780;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxSize, boxSize, 36);
  ctx.stroke();

  // Draw crisp 640x640 QR with 70px pure-white margin on every side inside the frame
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImg, boxX + 70, boxY + 70, 640, 640);

  // Student identity metadata below QR
  ctx.fillStyle = '#0A162E';
  ctx.font = '800 36px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  const trimmedName = fullName.length > 34 ? `${fullName.slice(0, 33)}…` : fullName;
  ctx.fillText(trimmedName, W / 2, 1082);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(studentId, W / 2, 1128);

  ctx.fillStyle = '#526583';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  const trimmedSchool = school.length > 48 ? `${school.slice(0, 47)}…` : school;
  ctx.fillText(trimmedSchool, W / 2, 1168);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.fillText('Scan or upload this official QR Pass in EduScholar QR Login', W / 2, 1210);

  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );

  // Trigger standard browser file download
  if (blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true, filename };
  }

  // Fallback to data URL download if toBlob returns null
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { ok: true, filename };
}
