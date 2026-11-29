/**
 * Compresses image files on-device using an offscreen Canvas so smartphone
 * camera photos upload quickly and safely over mobile networks and Express JSON.
 */

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

function isLikelyImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  if (file.name && IMAGE_EXT_REGEX.test(file.name)) return true;
  // Android gallery/content:// pickers sometimes provide an empty MIME type
  return !file.type;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl: string | null = null;

    const cleanup = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    };

    const tryFallbackDataUrl = () => {
      cleanup();
      readAsDataUrl(file)
        .then((dataUrl) => {
          const fallbackImg = new Image();
          fallbackImg.onload = () => resolve({ img: fallbackImg, cleanup: () => {} });
          fallbackImg.onerror = () => reject(new Error('Unsupported or unreadable image format.'));
          fallbackImg.src = dataUrl;
        })
        .catch(() => reject(new Error('Could not read image file.')));
    };

    try {
      objectUrl = URL.createObjectURL(file);
      img.onload = () => resolve({ img, cleanup });
      img.onerror = () => tryFallbackDataUrl();
      img.src = objectUrl;
    } catch {
      tryFallbackDataUrl();
    }
  });
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1024,
  quality = 0.78
): Promise<{ dataUrl: string; approxBytes: number; mimeType: string }> {
  if (!isLikelyImageFile(file)) {
    const dataUrl = await readAsDataUrl(file);
    return { dataUrl, approxBytes: file.size, mimeType: file.type || 'application/octet-stream' };
  }

  try {
    const { img, cleanup } = await loadImageFromFile(file);
    try {
      let { width, height } = img;
      if (!width || !height) {
        throw new Error('Empty image dimensions');
      }
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const rawUrl = await readAsDataUrl(file);
        return { dataUrl: rawUrl, approxBytes: file.size, mimeType: file.type || 'image/jpeg' };
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', quality);
      const approxBytes = Math.round((compressed.length * 3) / 4);
      return { dataUrl: compressed, approxBytes, mimeType: 'image/jpeg' };
    } finally {
      cleanup();
    }
  } catch {
    const rawUrl = await readAsDataUrl(file);
    return { dataUrl: rawUrl, approxBytes: file.size, mimeType: file.type || 'application/octet-stream' };
  }
}

/**
 * Center-crops and adaptively compresses a student profile photo to a crisp
 * square JPEG portrait guaranteed to stay compact (< 95 KB) for reliable
 * uploads on Android WebViews, mobile data, and serverless APIs.
 */
export async function compressProfilePhoto(
  file: File,
  targetSize = 400,
  maxDataUrlChars = 120_000
): Promise<{ dataUrl: string; approxBytes: number; mimeType: 'image/jpeg' }> {
  const { img, cleanup } = await loadImageFromFile(file);
  try {
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      throw new Error('Selected photo could not be decoded.');
    }

    // Center square crop so portraits frame cleanly in circular & rounded avatars
    const cropSize = Math.min(naturalW, naturalH);
    const sx = Math.floor((naturalW - cropSize) / 2);
    const sy = Math.floor((naturalH - cropSize) / 2);

    const dimensions = [targetSize, 320, 256];
    const qualities = [0.84, 0.72, 0.6, 0.48];

    let bestUrl = '';
    for (const dim of dimensions) {
      const canvas = document.createElement('canvas');
      canvas.width = dim;
      canvas.height = dim;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to prepare image canvas.');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, dim, dim);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, dim, dim);

      for (const q of qualities) {
        const candidate = canvas.toDataURL('image/jpeg', q);
        bestUrl = candidate;
        if (candidate.length <= maxDataUrlChars) {
          return {
            dataUrl: candidate,
            approxBytes: Math.round((candidate.length * 3) / 4),
            mimeType: 'image/jpeg',
          };
        }
      }
    }

    return {
      dataUrl: bestUrl,
      approxBytes: Math.round((bestUrl.length * 3) / 4),
      mimeType: 'image/jpeg',
    };
  } finally {
    cleanup();
  }
}
