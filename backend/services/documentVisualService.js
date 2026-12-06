// backend/services/documentVisualService.js
// Real backend visual content & document-structure recognition service.
// 1. Always decodes JPEG/PNG pixels locally (jpeg-js / pngjs) to analyze sharpness,
//    brightness, blankness, HSV color saturation, natural-photo signatures, and
//    horizontal printed text-row / ID-card structure.
// 2. Optionally invokes Google Gemini Vision (gemini-2.5-flash) ONLY when explicitly
//    enabled by the administrator via DOCUMENT_VISION_PROVIDER=gemini + GEMINI_API_KEY.
//    Never logs raw image bytes or extracted PII.

const jpeg = require('jpeg-js');
const { PNG } = require('pngjs');

const MAX_ANALYSIS_DIM = 240;
const VISION_CONFIDENCE_THRESHOLD = 0.72;

function decodeImageToRgba(buffer, format) {
  try {
    if (format === 'jpeg') {
      const decoded = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true });
      if (!decoded || !decoded.width || !decoded.height || !decoded.data) return null;
      return { width: decoded.width, height: decoded.height, data: decoded.data };
    }
    if (format === 'png') {
      const decoded = PNG.sync.read(buffer);
      if (!decoded || !decoded.width || !decoded.height || !decoded.data) return null;
      return { width: decoded.width, height: decoded.height, data: decoded.data };
    }
  } catch {
    return null;
  }
  return null;
}

function downsampleRgba(width, height, data, maxDim = MAX_ANALYSIS_DIM) {
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const sw = Math.max(8, Math.round(width * scale));
  const sh = Math.max(8, Math.round(height * scale));
  if (sw === width && sh === height) {
    return { sw, sh, rgba: data };
  }
  const rgba = new Uint8Array(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    const srcY = Math.min(height - 1, Math.floor((y * height) / sh));
    for (let x = 0; x < sw; x++) {
      const srcX = Math.min(width - 1, Math.floor((x * width) / sw));
      const si = (srcY * width + srcX) * 4;
      const di = (y * sw + x) * 4;
      rgba[di] = data[si];
      rgba[di + 1] = data[si + 1];
      rgba[di + 2] = data[si + 2];
      rgba[di + 3] = data[si + 3];
    }
  }
  return { sw, sh, rgba };
}

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, v: max };
}

/**
 * Local backend computer-vision pixel analyzer for JPEG & PNG buffers.
 * Separates natural/organic non-document photos (fruits, animals, selfies, landscapes)
 * from structured documents (ID cards, COR, transcripts, certificates).
 */
function analyzeImagePixels(buffer, format) {
  const decoded = decodeImageToRgba(buffer, format);
  if (!decoded) {
    return { decoded: false };
  }

  const { width, height, data } = decoded;
  const { sw, sh, rgba } = downsampleRgba(width, height, data);
  const total = sw * sh;
  const luma = new Float32Array(total);
  const satArr = new Float32Array(total);

  let sumLuma = 0;
  let brightPixels = 0;
  let neutralPaperPixels = 0;
  let darkInkPixels = 0;
  let highSatPixels = 0;
  let vividFruitColorPixels = 0;
  let skyBluePixels = 0;
  let foliageGreenPixels = 0;
  let skinTonePixels = 0;
  const colorBuckets = new Set();

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[i] = y;
    sumLuma += y;

    if (y >= 242) brightPixels++;

    const { h, s, v } = rgbToHsv(r, g, b);
    satArr[i] = s;
    // Neutral paper / light card background (low saturation, bright-to-mid luminance)
    if (s <= 0.18 && v >= 0.62) neutralPaperPixels++;
    // Dark printed ink / text strokes (must be low-saturation dark ink, not vivid red/green fruit)
    if (y <= 95 && s <= 0.35) darkInkPixels++;
    // High-saturation organic/photo colors
    if (s >= 0.42 && v >= 0.22) {
      highSatPixels++;
      // Vivid reds, oranges, yellows, apple-greens
      if ((h <= 55 || h >= 335) || (h >= 70 && h <= 145 && s >= 0.48)) {
        vividFruitColorPixels++;
      }
    }
    // Sky blue (upper/general) & natural foliage green
    if (h >= 190 && h <= 245 && s >= 0.28 && v >= 0.45) skyBluePixels++;
    if (h >= 70 && h <= 160 && s >= 0.25 && v >= 0.2 && v <= 0.85) foliageGreenPixels++;
    // Human skin-tone band (for selfie/portrait detection when text structure is absent)
    if (
      r > 95 &&
      g > 40 &&
      b > 20 &&
      r > g &&
      r > b &&
      Math.abs(r - g) > 15 &&
      s >= 0.16 &&
      s <= 0.68 &&
      v >= 0.35
    ) {
      skinTonePixels++;
    }

    const bucket = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    colorBuckets.add(bucket);
  }

  const meanLuma = sumLuma / total;
  let sumSqDiff = 0;
  let uniformPixels = 0;
  for (let i = 0; i < total; i++) {
    const diff = luma[i] - meanLuma;
    sumSqDiff += diff * diff;
    if (Math.abs(diff) < 6) uniformPixels++;
  }
  const contrastStd = Math.sqrt(sumSqDiff / total);

  // Server-side discrete Laplacian variance (sharpness / blur)
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < sh - 1; y++) {
    const row = y * sw;
    for (let x = 1; x < sw - 1; x++) {
      const i = row + x;
      const lap = 4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - sw] - luma[i + sw];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const laplacianVariance = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  // Horizontal text-row detection: printed documents & IDs have distinct rows with
  // repeated sharp dark-on-light glyph transitions (many small horizontal edges).
  let textLikeRows = 0;
  let softTextLikeRows = 0;
  let totalSharpTransitions = 0;
  let activeTextBandRuns = 0;
  let inTextBand = false;

  for (let y = 2; y < sh - 2; y++) {
    const row = y * sw;
    let sharpTransitions = 0;
    let softTransitions = 0;
    let rowDarkOnLight = 0;
    for (let x = 2; x < sw - 2; x++) {
      const i = row + x;
      const dx = Math.abs(luma[i] - luma[i - 1]);
      if (dx >= 34) {
        sharpTransitions++;
        const darkerIdx = luma[i] <= luma[i - 1] ? i : i - 1;
        if (
          Math.min(luma[i], luma[i - 1]) < 110 &&
          Math.max(luma[i], luma[i - 1]) > 155 &&
          satArr[darkerIdx] <= 0.35
        ) {
          rowDarkOnLight++;
        }
      } else if (dx >= 14 && dx < 34) {
        softTransitions++;
      }
    }
    const isTextRow = sharpTransitions >= Math.max(6, Math.round(sw * 0.045)) && rowDarkOnLight >= 4;
    const isSoftTextRow =
      !isTextRow && softTransitions >= Math.max(8, Math.round(sw * 0.055));

    if (isTextRow) {
      textLikeRows++;
      totalSharpTransitions += sharpTransitions;
      if (!inTextBand) {
        activeTextBandRuns++;
        inTextBand = true;
      }
    } else {
      inTextBand = false;
      if (isSoftTextRow) softTextLikeRows++;
    }
  }

  const effectiveRows = Math.max(1, sh - 4);
  const textRowRatio = textLikeRows / effectiveRows;
  const softTextRowRatio = softTextLikeRows / effectiveRows;
  const neutralPaperRatio = neutralPaperPixels / total;
  const darkInkRatio = darkInkPixels / total;
  const highSatRatio = highSatPixels / total;
  const vividFruitRatio = vividFruitColorPixels / total;
  const skyRatio = skyBluePixels / total;
  const foliageRatio = foliageGreenPixels / total;
  const skinRatio = skinTonePixels / total;
  const whiteRatio = brightPixels / total;
  const flatRatio = uniformPixels / total;
  const blankRatio = Math.max(
    whiteRatio > 0.96 ? whiteRatio : 0,
    contrastStd < 5 && flatRatio > 0.96 ? flatRatio : 0
  );
  const aspectRatio = width / Math.max(1, height);
  const foregroundRatio = Math.max(0.01, 1 - neutralPaperRatio);
  const foregroundVividFruitRatio = vividFruitRatio / foregroundRatio;
  const foregroundHighSatRatio = highSatRatio / foregroundRatio;

  // Classify visual structure honestly (never promote studio objects on white backgrounds)
  let visualClass = 'uncertain_document';
  let detectedContent = 'Unrecognized Image';
  let confidence = 0.5;
  let isDocumentLike = false;

  if (blankRatio >= 0.94 || contrastStd < 5) {
    visualClass = 'blank';
    detectedContent = 'Blank / Empty Image';
    confidence = 0.96;
    isDocumentLike = false;
  } else if (
    // Clear printed dark-ink text lines + paper/card background + non-vivid foreground
    darkInkRatio >= 0.015 &&
    textRowRatio >= 0.1 &&
    activeTextBandRuns >= 2 &&
    neutralPaperRatio >= 0.3 &&
    vividFruitRatio < 0.12 &&
    foregroundVividFruitRatio < 0.3 &&
    foregroundHighSatRatio < 0.48
  ) {
    isDocumentLike = true;
    const looksLikeIdAspect = aspectRatio >= 1.25 && aspectRatio <= 1.85;
    if (looksLikeIdAspect && textRowRatio < 0.42) {
      visualClass = 'id_card_layout';
      detectedContent = 'Identification Card Layout';
      confidence = 0.72;
    } else {
      visualClass = 'document_page_layout';
      detectedContent = 'Printed Document Layout';
      confidence = 0.74;
    }
  } else if (
    // Blurry document: predominantly paper/card neutral background with faint text bands & low sharpness
    neutralPaperRatio >= 0.42 &&
    highSatRatio < 0.18 &&
    vividFruitRatio < 0.08 &&
    foregroundVividFruitRatio < 0.25 &&
    (softTextRowRatio >= 0.08 || textRowRatio >= 0.04) &&
    laplacianVariance < 32
  ) {
    isDocumentLike = true;
    visualClass = 'blurry_document_layout';
    detectedContent = 'Blurry Document / Card Scan';
    confidence = 0.72;
  } else {
    // Non-document natural photograph detection (fruits/food, animals/pets, selfies, landscapes)
    const strongFruitOrObject =
      vividFruitRatio >= 0.1 ||
      foregroundVividFruitRatio >= 0.3 ||
      (highSatRatio >= 0.18 && darkInkRatio < 0.015);
    const strongLandscape =
      (skyRatio >= 0.12 && foliageRatio >= 0.1) ||
      (skyRatio + foliageRatio >= 0.28 && textRowRatio < 0.06);
    const strongPortraitOrSelfie =
      skinRatio >= 0.18 && textRowRatio < 0.06 && neutralPaperRatio < 0.55;
    const lacksDocumentInkAndText =
      darkInkRatio < 0.015 ||
      (textRowRatio < 0.06 && (neutralPaperRatio < 0.55 || highSatRatio >= 0.14));

    if (strongFruitOrObject || strongLandscape || strongPortraitOrSelfie || lacksDocumentInkAndText) {
      visualClass = 'non_document_photo';
      isDocumentLike = false;
      if (strongLandscape) {
        detectedContent = 'Outdoor Scenery / Landscape Photo';
        confidence = 0.88;
      } else if (strongPortraitOrSelfie) {
        detectedContent = 'Portrait / Selfie Photograph';
        confidence = 0.86;
      } else if (vividFruitRatio >= 0.1 || foregroundVividFruitRatio >= 0.3) {
        detectedContent = 'Colorful Object / Fruit or Food Photo';
        confidence = 0.92;
      } else {
        detectedContent = 'Non-Document Photograph / Unrelated Image';
        confidence = 0.86;
      }
    } else {
      visualClass = 'uncertain_document';
      detectedContent = 'Unrecognized / Uncertain Image';
      confidence = 0.48;
      isDocumentLike = false;
    }
  }

  return {
    decoded: true,
    provider: 'local-pixel-vision',
    width,
    height,
    aspectRatio: Number(aspectRatio.toFixed(3)),
    meanLuma: Number(meanLuma.toFixed(1)),
    contrastStd: Number(contrastStd.toFixed(1)),
    laplacianVariance: Number(laplacianVariance.toFixed(1)),
    blankRatio: Number(blankRatio.toFixed(3)),
    neutralPaperRatio: Number(neutralPaperRatio.toFixed(3)),
    darkInkRatio: Number(darkInkRatio.toFixed(3)),
    highSatRatio: Number(highSatRatio.toFixed(3)),
    vividFruitRatio: Number(vividFruitRatio.toFixed(3)),
    foregroundVividFruitRatio: Number(foregroundVividFruitRatio.toFixed(3)),
    foregroundHighSatRatio: Number(foregroundHighSatRatio.toFixed(3)),
    skyRatio: Number(skyRatio.toFixed(3)),
    foliageRatio: Number(foliageRatio.toFixed(3)),
    skinRatio: Number(skinRatio.toFixed(3)),
    textRowRatio: Number(textRowRatio.toFixed(3)),
    softTextRowRatio: Number(softTextRowRatio.toFixed(3)),
    activeTextBandRuns,
    totalSharpTransitions,
    colorBuckets: colorBuckets.size,
    visualClass,
    detectedContent,
    confidence,
    isDocumentLike,
  };
}

/**
 * Optional approved multimodal vision recognition using Google Gemini 2.5 Flash.
 * ONLY runs when DOCUMENT_VISION_PROVIDER=gemini AND GEMINI_API_KEY (or GOOGLE_API_KEY)
 * are explicitly configured on the backend server.
 */
async function analyzeWithGeminiVision({
  buffer,
  mimeType,
  expectedCategory,
  allowedCategories = [],
}) {
  const providerMode = String(process.env.DOCUMENT_VISION_PROVIDER || '').toLowerCase().trim();
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (providerMode !== 'gemini' || !apiKey) {
    return null;
  }

  const categoryList =
    allowedCategories.length > 0
      ? allowedCategories.join(', ')
      : [
          'Valid School ID / Resident ID',
          'Certificate of Registration (COR)',
          'Certificate of Enrollment',
          'Certificate of Grades (COG) / Transcript',
          'Report Card / Form 138',
          'Birth Certificate (PSA/NSO)',
          'Barangay Certificate of Residency',
          'Proof of Income / Indigency',
          'Endorsement / Recommendation Letter',
        ].join(', ');

  const prompt = [
    'You are an automated document-screening classifier for the Quezon City EduScholar scholarship portal.',
    'Analyze ONLY the actual visual content of the attached image. Do NOT guess a document type if the image is not a real document.',
    `The student is trying to upload a document for this requirement: "${expectedCategory || 'Scholarship Document'}".`,
    `Valid scholarship document categories: ${categoryList}.`,
    'If the image shows an apple, fruit, food, animal, pet, selfie, random portrait, landscape, scenery, meme, wallpaper, or any non-document object, set isDocument=false, documentFamily="not_a_document", and set detectedContent to what is actually shown (e.g., "Apple / Fruit", "Cat / Animal", "Selfie / Portrait", "Random Landscape").',
    'Never claim an official document is authentic/genuine — only identify what is visually shown, whether it matches a document category, and whether text is readable or blurry.',
    'Return strictly valid JSON with keys:',
    '{ "isDocument": boolean, "detectedContent": string, "documentFamily": "school_id"|"cor"|"enrollment"|"report_card"|"transcript"|"birth_cert"|"residency"|"income"|"endorsement"|"not_a_document"|"uncertain", "confidence": number (0 to 1), "readability": "clear"|"blurry"|"unreadable"|"blank", "extractedText": string (concise readable headings/name/school text, max 500 chars), "reason": string }',
  ].join('\n');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: buffer.toString('base64'),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 450,
          responseMimeType: 'application/json',
        },
      }),
    });
    clearTimeout(timer);

    if (!response.ok) return null;
    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) return null;
    const parsed = JSON.parse(rawText);
    const confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));

    return {
      provider: 'gemini-2.5-flash-vision',
      isDocument: Boolean(parsed.isDocument),
      detectedContent: String(parsed.detectedContent || 'Unrecognized Image').slice(0, 120),
      documentFamily: String(parsed.documentFamily || 'uncertain'),
      confidence,
      readability: String(parsed.readability || 'clear'),
      extractedText: String(parsed.extractedText || '').slice(0, 600),
      reason: String(parsed.reason || '').slice(0, 260),
    };
  } catch {
    return null;
  }
}

/**
 * Computes a 64-bit perceptual difference hash (dHash, 16-char hex) from RGBA
 * pixels to detect visually similar / re-compressed duplicate image uploads.
 */
function computePerceptualDHash(rgba, width, height) {
  if (!rgba || width < 9 || height < 8) return null;
  const gw = 9;
  const gh = 8;
  const gray = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) {
    const sy = Math.min(height - 1, Math.floor((y * height) / gh));
    for (let x = 0; x < gw; x++) {
      const sx = Math.min(width - 1, Math.floor((x * width) / gw));
      const idx = (sy * width + sx) * 4;
      gray[y * gw + x] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    }
  }
  let hex = '';
  for (let y = 0; y < gh; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) {
      const bit = gray[y * gw + x] > gray[y * gw + x + 1] ? 1 : 0;
      byte = (byte << 1) | bit;
    }
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

function hammingDistanceHex(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

module.exports = {
  VISION_CONFIDENCE_THRESHOLD,
  decodeImageToRgba,
  analyzeImagePixels,
  analyzeWithGeminiVision,
  computePerceptualDHash,
  hammingDistanceHex,
};
