import type { ClientDocumentQuality } from '../types';

const SAMPLE_MAX_DIM = 320;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image API unavailable'));
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image for quality inspection'));
    img.src = src;
  });
}

/**
 * Lightweight on-device pixel quality inspection for JPEG/PNG documents.
 * Runs on a downscaled <= 320px canvas (<35ms on mid-range Android) to compute
 * natural dimensions, Laplacian blur variance, luminance brightness, contrast,
 * and blank-page ratio. Never transmits raw pixels to any third party.
 */
export async function analyzeImageQuality(
  source: File | string | null | undefined
): Promise<ClientDocumentQuality | null> {
  if (!source) return null;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;

  let objectUrl: string | null = null;
  try {
    let imgSrc = '';
    if (typeof source === 'string') {
      if (!source.startsWith('data:image/')) return null;
      imgSrc = source;
    } else {
      if (!source.type || !source.type.startsWith('image/')) return null;
      objectUrl = URL.createObjectURL(source);
      imgSrc = objectUrl;
    }

    const img = await loadImageElement(imgSrc);
    const naturalWidth = img.naturalWidth || img.width || 0;
    const naturalHeight = img.naturalHeight || img.height || 0;
    if (naturalWidth <= 0 || naturalHeight <= 0) return null;

    const scale = Math.min(1, SAMPLE_MAX_DIM / Math.max(naturalWidth, naturalHeight));
    const sw = Math.max(8, Math.round(naturalWidth * scale));
    const sh = Math.max(8, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, sw, sh);
    const imageData = ctx.getImageData(0, 0, sw, sh);
    const pixels = imageData.data;
    const totalPixels = sw * sh;
    if (totalPixels === 0) return null;

    const luma = new Float32Array(totalPixels);
    let sumLuma = 0;
    let brightPixels = 0;

    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      const y = 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
      luma[i] = y;
      sumLuma += y;
      if (y >= 242) brightPixels++;
    }

    const meanLuma = sumLuma / totalPixels;

    let sumSqDiff = 0;
    let uniformPixels = 0;
    for (let i = 0; i < totalPixels; i++) {
      const diff = luma[i] - meanLuma;
      sumSqDiff += diff * diff;
      if (Math.abs(diff) < 6) uniformPixels++;
    }
    const contrastStd = Math.sqrt(sumSqDiff / totalPixels);

    // 4-neighbor discrete Laplacian variance on interior pixels for sharpness / blur detection
    let lapSum = 0;
    let lapSqSum = 0;
    let lapCount = 0;
    for (let y = 1; y < sh - 1; y++) {
      const rowOffset = y * sw;
      for (let x = 1; x < sw - 1; x++) {
        const i = rowOffset + x;
        const lap =
          4 * luma[i] -
          luma[i - 1] -
          luma[i + 1] -
          luma[i - sw] -
          luma[i + sw];
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }

    const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
    const lapVariance = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

    // Blank ratio considers both washed-out white pages and flat single-color images
    const whiteRatio = brightPixels / totalPixels;
    const flatRatio = uniformPixels / totalPixels;
    const blankRatio = Math.max(
      whiteRatio > 0.96 ? whiteRatio : 0,
      contrastStd < 5 && flatRatio > 0.96 ? flatRatio : 0
    );

    const aspectRatio = Number((naturalWidth / naturalHeight).toFixed(3));

    return {
      width: naturalWidth,
      height: naturalHeight,
      blurScore: Number(lapVariance.toFixed(1)),
      brightness: Number(meanLuma.toFixed(1)),
      contrastStd: Number(contrastStd.toFixed(1)),
      blankRatio: Number(blankRatio.toFixed(3)),
      aspectRatio,
    };
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}
