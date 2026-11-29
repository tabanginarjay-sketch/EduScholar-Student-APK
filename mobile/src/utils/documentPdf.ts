/**
 * Pure client-side Document Scanner image processing & standards-compliant PDF-1.4 exporter.
 * Works identically on Android Capacitor WebView, mobile browsers, and desktop preview
 * with zero heavy external binaries.
 */

export type ScanFilterMode = 'crisp' | 'bw' | 'grayscale' | 'original';

export interface CropInsets {
  top: number;    // 0..0.4 (percentage inset from top)
  bottom: number; // 0..0.4
  left: number;   // 0..0.4
  right: number;  // 0..0.4
}

export const FULL_CROP: CropInsets = { top: 0, bottom: 0, left: 0, right: 0 };

/**
 * Heuristic document edge detector: analyzes luminance contrast from the image borders
 * inward to automatically trim dark/cluttered table margins around bright paper sheets.
 */
export function detectDocumentBounds(img: HTMLImageElement): CropInsets {
  const sampleW = 160;
  const sampleH = Math.max(80, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * sampleW));
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { top: 0.04, bottom: 0.04, left: 0.04, right: 0.04 };

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  // Measure center patch brightness as reference "paper" tone
  let centerSum = 0;
  let centerCount = 0;
  const cx0 = Math.floor(sampleW * 0.35);
  const cx1 = Math.floor(sampleW * 0.65);
  const cy0 = Math.floor(sampleH * 0.35);
  const cy1 = Math.floor(sampleH * 0.65);
  for (let y = cy0; y < cy1; y++) {
    for (let x = cx0; x < cx1; x++) {
      const i = (y * sampleW + x) * 4;
      centerSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      centerCount++;
    }
  }
  const centerLum = centerCount > 0 ? centerSum / centerCount : 200;
  const threshold = Math.max(95, centerLum * 0.72);

  const rowBrightRatio = (y: number) => {
    let bright = 0;
    for (let x = Math.floor(sampleW * 0.15); x < Math.floor(sampleW * 0.85); x++) {
      const i = (y * sampleW + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum >= threshold) bright++;
    }
    return bright / Math.max(1, Math.floor(sampleW * 0.7));
  };

  const colBrightRatio = (x: number) => {
    let bright = 0;
    for (let y = Math.floor(sampleH * 0.15); y < Math.floor(sampleH * 0.85); y++) {
      const i = (y * sampleW + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum >= threshold) bright++;
    }
    return bright / Math.max(1, Math.floor(sampleH * 0.7));
  };

  const maxInsetRatio = 0.32;
  let topPx = 0;
  while (topPx < sampleH * maxInsetRatio && rowBrightRatio(topPx) < 0.45) topPx++;
  let bottomPx = 0;
  while (bottomPx < sampleH * maxInsetRatio && rowBrightRatio(sampleH - 1 - bottomPx) < 0.45) bottomPx++;
  let leftPx = 0;
  while (leftPx < sampleW * maxInsetRatio && colBrightRatio(leftPx) < 0.45) leftPx++;
  let rightPx = 0;
  while (rightPx < sampleW * maxInsetRatio && colBrightRatio(sampleW - 1 - rightPx) < 0.45) rightPx++;

  // If image already fills frame evenly, apply a clean subtle 2% margin trim
  const clamp = (v: number) => Math.min(0.35, Math.max(0, Number(v.toFixed(3))));
  return {
    top: clamp(topPx / sampleH),
    bottom: clamp(bottomPx / sampleH),
    left: clamp(leftPx / sampleW),
    right: clamp(rightPx / sampleW),
  };
}

/**
 * Renders the rotated, cropped, and contrast-enhanced document scan to a JPEG Data URL.
 */
export function renderEnhancedDocumentScan(params: {
  img: HTMLImageElement;
  rotationDeg: number;
  crop: CropInsets;
  filter: ScanFilterMode;
  maxDimension?: number;
  jpegQuality?: number;
}): { jpegDataUrl: string; width: number; height: number; approxBytes: number } {
  const { img, rotationDeg, crop, filter, maxDimension = 1400, jpegQuality = 0.82 } = params;
  const rad = ((rotationDeg % 360) * Math.PI) / 180;
  const swapped = Math.abs(rotationDeg % 180) === 90;
  const rotW = swapped ? img.naturalHeight : img.naturalWidth;
  const rotH = swapped ? img.naturalWidth : img.naturalHeight;

  // Step 1: Rotate full image onto intermediate canvas
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = rotW;
  rotCanvas.height = rotH;
  const rCtx = rotCanvas.getContext('2d');
  if (!rCtx) throw new Error('Canvas unavailable');

  rCtx.translate(rotW / 2, rotH / 2);
  rCtx.rotate(rad);
  rCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  // Step 2: Apply crop insets & scale to maxDimension
  const sx = Math.round(rotW * crop.left);
  const sy = Math.round(rotH * crop.top);
  const sw = Math.max(40, Math.round(rotW * (1 - crop.left - crop.right)));
  const sh = Math.max(40, Math.round(rotH * (1 - crop.top - crop.bottom)));

  const scale = Math.min(1, maxDimension / Math.max(sw, sh));
  const outW = Math.max(40, Math.round(sw * scale));
  const outH = Math.max(40, Math.round(sh * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Output canvas unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

  // Step 3: Apply document enhancement filter
  if (filter !== 'original') {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];

      if (filter === 'grayscale') {
        const lum = Math.min(255, Math.max(0, Math.round((0.299 * r + 0.587 * g + 0.114 * b - 128) * 1.18 + 136)));
        d[i] = d[i + 1] = d[i + 2] = lum;
      } else if (filter === 'bw') {
        // High-contrast crisp scan look: whiten background paper, darken ink cleanly
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const boosted = (lum - 135) * 2.4 + 150;
        const clamped = Math.min(255, Math.max(0, Math.round(boosted)));
        const finalVal = clamped > 195 ? 255 : clamped < 65 ? 18 : clamped;
        d[i] = d[i + 1] = d[i + 2] = finalVal;
      } else if (filter === 'crisp') {
        // Document Crisp: preserve stamp/signature colors while brightening white paper & sharpening text
        const contrast = 1.24;
        const lift = 14;
        d[i] = Math.min(255, Math.max(0, Math.round((r - 128) * contrast + 128 + lift)));
        d[i + 1] = Math.min(255, Math.max(0, Math.round((g - 128) * contrast + 128 + lift)));
        d[i + 2] = Math.min(255, Math.max(0, Math.round((b - 128) * contrast + 128 + lift)));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const jpegDataUrl = outCanvas.toDataURL('image/jpeg', jpegQuality);
  const b64 = jpegDataUrl.split(',')[1] || '';
  const approxBytes = Math.round((b64.length * 3) / 4);
  return { jpegDataUrl, width: outW, height: outH, approxBytes };
}

/**
 * Wraps a JPEG Data URL into a real, standards-compliant single-page PDF 1.4 binary
 * (A4 portrait or landscape auto-matched to scan orientation) with exact xref offsets.
 */
export function buildPdfFromJpegDataUrl(
  jpegDataUrl: string,
  imgWidth: number,
  imgHeight: number
): { pdfDataUrl: string; approxBytes: number } {
  const b64 = jpegDataUrl.split(',')[1] || '';
  const binaryStr = atob(b64);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  // A4 dimensions in PDF points (72 pt/in): 595.28 x 841.89
  const landscape = imgWidth > imgHeight;
  const pageW = landscape ? 841.89 : 595.28;
  const pageH = landscape ? 595.28 : 841.89;
  const margin = 24;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;

  const ratio = Math.min(availW / Math.max(1, imgWidth), availH / Math.max(1, imgHeight));
  const drawW = Number((imgWidth * ratio).toFixed(2));
  const drawH = Number((imgHeight * ratio).toFixed(2));
  const drawX = Number(((pageW - drawW) / 2).toFixed(2));
  const drawY = Number(((pageH - drawH) / 2).toFixed(2));

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const xrefOffsets: number[] = [0]; // object 0 free entry

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Obj 1: Catalog
  xrefOffsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  xrefOffsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Obj 3: Page
  xrefOffsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(
      2
    )}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // Obj 4: JPEG Image XObject
  xrefOffsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Obj 5: Page Content Stream
  const contentStream = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  xrefOffsets.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Cross-reference table
  const xrefStart = offset;
  pushStr(`xref\n0 ${xrefOffsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < xrefOffsets.length; i++) {
    pushStr(`${String(xrefOffsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${xrefOffsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
  );

  // Concatenate chunks into single Uint8Array -> Base64
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const fullPdf = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    fullPdf.set(c, pos);
    pos += c.length;
  }

  let binaryOut = '';
  const step = 0x8000;
  for (let i = 0; i < fullPdf.length; i += step) {
    binaryOut += String.fromCharCode(...fullPdf.subarray(i, i + step));
  }
  const pdfDataUrl = `data:application/pdf;base64,${btoa(binaryOut)}`;
  return { pdfDataUrl, approxBytes: fullPdf.length };
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
