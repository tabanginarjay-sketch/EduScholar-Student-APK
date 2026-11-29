/**
 * Compresses image files on-device using an offscreen Canvas so smartphone
 * camera photos upload quickly and safely over mobile networks and Express JSON.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1024,
  quality = 0.78
): Promise<{ dataUrl: string; approxBytes: number; mimeType: string }> {
  if (!file.type.startsWith('image/')) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
    return { dataUrl, approxBytes: file.size, mimeType: file.type || 'application/octet-stream' };
  }

  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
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
        resolve({ dataUrl: rawUrl, approxBytes: file.size, mimeType: file.type });
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', quality);
      const approxBytes = Math.round((compressed.length * 3) / 4);
      resolve({ dataUrl: compressed, approxBytes, mimeType: 'image/jpeg' });
    };
    img.onerror = () => resolve({ dataUrl: rawUrl, approxBytes: file.size, mimeType: file.type });
    img.src = rawUrl;
  });
}
