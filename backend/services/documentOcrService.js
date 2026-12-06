// backend/services/documentOcrService.js
// Real backend OCR (Tesseract 5 via tesseract.js), JPEG EXIF orientation correction,
// and multi-page scanned-PDF embedded image extraction.
// Enforces strict page & time limits to prevent server resource exhaustion.
// Never logs raw OCR text or extracted student PII.

const os = require('os');
const path = require('path');
const jpeg = require('jpeg-js');

let Tesseract = null;
try {
  Tesseract = require('tesseract.js');
} catch {
  Tesseract = null;
}

const MAX_SCANNED_PDF_PAGES_TO_OCR = 5;
const MAX_PDF_TEXT_PAGES = 15;
const DEFAULT_OCR_TIMEOUT_MS = Number(process.env.DOCUMENT_OCR_TIMEOUT_MS || 6500);

let pdfJsModulePromise = null;
async function loadPdfJs() {
  if (!pdfJsModulePromise) {
    pdfJsModulePromise = import('pdfjs-dist/legacy/build/pdf.mjs').catch(() => null);
  }
  return pdfJsModulePromise;
}

/**
 * Full-spec PDF text extraction using Mozilla pdfjs-dist (handles Chrome/Word
 * Print-to-PDF Type0 CID fonts, /ToUnicode CMaps, multi-page streams, etc.).
 * Enforces strict page and timeout limits.
 */
async function extractPdfTextWithPdfJs(pdfBuffer, { maxPages = MAX_PDF_TEXT_PAGES, timeoutMs = 5000 } = {}) {
  if (!pdfBuffer || pdfBuffer.length < 32) {
    return { ok: false, text: '', pageCount: 0, engine: 'unavailable' };
  }
  const pdfjs = await loadPdfJs();
  if (!pdfjs || typeof pdfjs.getDocument !== 'function') {
    return { ok: false, text: '', pageCount: 0, engine: 'unavailable' };
  }

  let timer = null;
  try {
    const work = (async () => {
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(pdfBuffer),
        useSystemFonts: true,
        isEvalSupported: false,
        verbosity: 0,
      });
      const pdfDoc = await loadingTask.promise;
      const totalPages = pdfDoc.numPages || 0;
      const pagesToRead = Math.min(totalPages, maxPages);
      const chunks = [];
      for (let p = 1; p <= pagesToRead; p++) {
        const page = await pdfDoc.getPage(p);
        const content = await page.getTextContent();
        const pageStr = (content.items || [])
          .map((item) => (typeof item.str === 'string' ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (pageStr) chunks.push(pageStr);
      }
      try {
        await pdfDoc.destroy();
      } catch {
        // ignore cleanup error
      }
      return {
        ok: true,
        text: chunks.join('\n').trim(),
        pageCount: totalPages,
        pagesAnalyzed: pagesToRead,
        engine: 'pdfjs-dist',
      };
    })();

    const timeout = new Promise((resolve) => {
      timer = setTimeout(
        () => resolve({ ok: false, text: '', pageCount: 0, engine: 'pdfjs-timeout' }),
        timeoutMs
      );
    });

    return await Promise.race([work, timeout]);
  } catch {
    return { ok: false, text: '', pageCount: 0, engine: 'pdfjs-error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Parses JPEG APP1 EXIF Orientation tag (0x0112).
 * Returns 1 (normal), 3 (180°), 6 (90° CW), 8 (270° CW), or 1 if absent.
 */
function parseJpegExifOrientation(buffer) {
  if (!buffer || buffer.length < 16 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return 1;
  }
  try {
    let offset = 2;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      offset += 2;
      if (marker === 0xd9 || marker === 0xda) break;
      if (offset + 2 > buffer.length) break;
      const segLen = buffer.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buffer.length) break;

      if (marker === 0xe1 && segLen >= 16) {
        const exifHeader = buffer.subarray(offset + 2, offset + 8).toString('ascii');
        if (exifHeader === 'Exif\0\0') {
          const tiffStart = offset + 8;
          const byteOrder = buffer.subarray(tiffStart, tiffStart + 2).toString('ascii');
          const littleEndian = byteOrder === 'II';
          if (!littleEndian && byteOrder !== 'MM') return 1;
          const readU16 = (pos) =>
            littleEndian ? buffer.readUInt16LE(pos) : buffer.readUInt16BE(pos);
          const readU32 = (pos) =>
            littleEndian ? buffer.readUInt32LE(pos) : buffer.readUInt32BE(pos);

          const ifdOffset = readU32(tiffStart + 4);
          const ifdPos = tiffStart + ifdOffset;
          if (ifdPos + 2 > buffer.length) return 1;
          const entries = readU16(ifdPos);
          for (let i = 0; i < entries; i++) {
            const entryPos = ifdPos + 2 + i * 12;
            if (entryPos + 12 > buffer.length) break;
            const tag = readU16(entryPos);
            if (tag === 0x0112) {
              const orientation = readU16(entryPos + 8);
              return [1, 3, 6, 8].includes(orientation) ? orientation : 1;
            }
          }
        }
      }
      offset += segLen;
    }
  } catch {
    return 1;
  }
  return 1;
}

/**
 * Applies EXIF rotation (3=180°, 6=90° CW, 8=90° CCW) to an RGBA pixel buffer
 * and returns a freshly encoded upright JPEG buffer for OCR & visual analysis.
 */
function orientJpegBufferIfNeeded(buffer) {
  const orientation = parseJpegExifOrientation(buffer);
  if (orientation === 1) {
    return { buffer, orientation, rotated: false };
  }
  try {
    const decoded = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true });
    if (!decoded || !decoded.width || !decoded.height) {
      return { buffer, orientation, rotated: false };
    }
    const { width: w, height: h, data: src } = decoded;
    let nw = w;
    let nh = h;
    if (orientation === 6 || orientation === 8) {
      nw = h;
      nh = w;
    }
    const dst = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let nx = x;
        let ny = y;
        if (orientation === 3) {
          nx = w - 1 - x;
          ny = h - 1 - y;
        } else if (orientation === 6) {
          nx = h - 1 - y;
          ny = x;
        } else if (orientation === 8) {
          nx = y;
          ny = w - 1 - x;
        }
        const si = (y * w + x) * 4;
        const di = (ny * nw + nx) * 4;
        dst[di] = src[si];
        dst[di + 1] = src[si + 1];
        dst[di + 2] = src[si + 2];
        dst[di + 3] = src[si + 3];
      }
    }
    const encoded = jpeg.encode({ data: dst, width: nw, height: nh }, 88);
    return { buffer: Buffer.from(encoded.data), orientation, rotated: true };
  } catch {
    return { buffer, orientation, rotated: false };
  }
}

/**
 * Extracts embedded JPEG image streams (/Filter /DCTDecode) from scanned PDF pages.
 * Handles multi-page scanned PDFs up to MAX_SCANNED_PDF_PAGES_TO_OCR pages.
 */
function extractEmbeddedImagesFromPdf(pdfBuffer, maxPages = MAX_SCANNED_PDF_PAGES_TO_OCR) {
  const images = [];
  if (!pdfBuffer || pdfBuffer.length < 32) return images;

  const raw = pdfBuffer.toString('latin1');
  const streamRx = /<<([^>]*\/Subtype\s*\/Image[^>]*\/DCTDecode[^>]*|[^>]*\/DCTDecode[^>]*\/Subtype\s*\/Image[^>]*)>>\s*stream\r?\n/gi;
  let match;
  while ((match = streamRx.exec(raw)) !== null && images.length < maxPages) {
    const startIdx = match.index + match[0].length;
    const endIdx = raw.indexOf('endstream', startIdx);
    if (endIdx <= startIdx) continue;
    let slice = pdfBuffer.subarray(startIdx, endIdx);
    // Trim trailing CR/LF before endstream
    while (slice.length > 2 && (slice[slice.length - 1] === 0x0a || slice[slice.length - 1] === 0x0d)) {
      slice = slice.subarray(0, slice.length - 1);
    }
    // Verify JPEG SOI header
    const soiIdx = slice.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
    if (soiIdx !== -1 && slice.length - soiIdx >= 64) {
      images.push({
        pageIndex: images.length + 1,
        format: 'jpeg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from(slice.subarray(soiIdx)),
      });
    }
  }
  return images;
}

/**
 * Runs real backend OCR via Tesseract 5 (tesseract.js) with strict timeout
 * protection and graceful failure handling.
 */
async function runBackendOcr(imageBuffer, { timeoutMs = DEFAULT_OCR_TIMEOUT_MS } = {}) {
  if (String(process.env.DOCUMENT_OCR_ENGINE || '').toLowerCase() === 'off') {
    return { ok: false, engine: 'disabled', text: '', confidence: 0 };
  }
  if (!Tesseract || !imageBuffer || imageBuffer.length < 64) {
    return { ok: false, engine: 'unavailable', text: '', confidence: 0 };
  }

  let timer = null;
  try {
    const cachePath = path.join(os.tmpdir(), 'eduscholar-tesseract-cache');
    const ocrPromise = Tesseract.recognize(imageBuffer, 'eng', {
      cachePath,
      logger: () => {},
    }).then((result) => ({
      ok: true,
      engine: 'tesseract.js',
      text: String(result?.data?.text || '').trim(),
      confidence: Number(((result?.data?.confidence || 0) / 100).toFixed(2)),
    }));

    const timeoutPromise = new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve({ ok: false, engine: 'tesseract.js-timeout', text: '', confidence: 0 });
      }, timeoutMs);
    });

    return await Promise.race([ocrPromise, timeoutPromise]);
  } catch {
    return { ok: false, engine: 'tesseract.js-error', text: '', confidence: 0 };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

module.exports = {
  MAX_SCANNED_PDF_PAGES_TO_OCR,
  parseJpegExifOrientation,
  orientJpegBufferIfNeeded,
  extractEmbeddedImagesFromPdf,
  extractPdfTextWithPdfJs,
  runBackendOcr,
};
