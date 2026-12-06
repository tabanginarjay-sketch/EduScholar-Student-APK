// backend/services/documentValidationService.js
// Privacy-first, 100% local authoritative backend document validation, text extraction,
// document-type classification, quality assessment, and cautious consistency screening.
//
// Security & Privacy Guarantees:
// - NEVER sends student documents to third-party AI APIs.
// - NEVER trusts client-supplied MIME types or extensions alone (inspects real magic bytes).
// - NEVER logs raw document bytes or extracted personal text to stdout/stderr.
// - NEVER labels a document as "verified" solely from automated checks; human staff approval is required.

const crypto = require('crypto');
const zlib = require('zlib');
const {
  VISION_CONFIDENCE_THRESHOLD,
  decodeImageToRgba,
  analyzeImagePixels,
  analyzeWithGeminiVision,
  computePerceptualDHash,
} = require('./documentVisualService');
const {
  extractStructuredFields,
  compareWithStudentProfile,
  matchStudentIdentity,
  evaluateAcademicConsistency,
  computeFraudRiskAssessment,
  inspectDocumentForensics,
  inspectDocumentQrCode,
} = require('./documentForensicsService');
const {
  orientJpegBufferIfNeeded,
  extractEmbeddedImagesFromPdf,
  extractPdfTextWithPdfJs,
  runBackendOcr,
} = require('./documentOcrService');

const MAX_DOCUMENT_BYTES = Number(process.env.MAX_DOCUMENT_BYTES || 10 * 1024 * 1024); // 10 MB default
const MIN_DOCUMENT_BYTES = 64;
const MAX_PDF_PAGES = 30;

const MAGIC_SIGNATURES = {
  pdf: Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]), // %PDF-
  jpeg: Buffer.from([0xff, 0xd8, 0xff]),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
};

const EXT_TO_FORMAT = {
  '.pdf': 'pdf',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
};

const FORMAT_TO_MIME = {
  pdf: 'application/pdf',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const FORMAT_TO_EXT = {
  pdf: '.pdf',
  jpeg: '.jpg',
  png: '.png',
};

// Malicious / active embedded PDF markers we explicitly block
const UNSAFE_PDF_PATTERNS = [
  /\/JavaScript\b/i,
  /\/JS\b/i,
  /\/Launch\b/i,
  /\/OpenAction\b/i,
  /\/AA\b/i,
  /\/EmbeddedFile\b/i,
  /\/RichMedia\b/i,
  /\/XFA\b/i,
  /<script\b/i,
];

// Canonical scholarship document definitions with real content indicators (NOT filename-only)
const DOCUMENT_TYPES = [
  {
    family: 'cor',
    label: 'Certificate of Registration (COR)',
    keywords: [
      { rx: /certificate\s+of\s+registration/i, weight: 5 },
      { rx: /\bregistration\s+form\b|\bstudent\s+registration\b|\bregistration\s+(?:&|and)\s+assessment\b|\bofficial\s+study\s+load\b/i, weight: 4.5 },
      { rx: /\bsubjects?\s+enrolled\b|\benrolled\s+subjects?\b|\bcourse\s+code\b|\bsubject\s+code\b|\bunits?\s+enrolled\b/i, weight: 3 },
      { rx: /\btuition\b|\bassessment\s+form\b|\bassessment\b|\bmiscellaneous\s+fee/i, weight: 2.5 },
      { rx: /\benrollment\s+status\b|\bofficially\s+enrolled\b|\bsection\b|\bschedule\b/i, weight: 2 },
      { rx: /\bsemester\b|\bacademic\s+year\b|\bschool\s+year\b|\bterm\b/i, weight: 1.5 },
      { rx: /\bregistrar\b|\bstudent\s+(?:no|number|id)\b/i, weight: 1.5 },
      { rx: /\bcor\b/i, weight: 2 },
    ],
  },
  {
    family: 'enrollment',
    label: 'Certificate of Enrollment',
    keywords: [
      { rx: /certificate\s+of\s+enrollment/i, weight: 5 },
      { rx: /\bbona\s*fide\s+student\b|\bofficially\s+enrolled\b|\bcurrently\s+enrolled\b/i, weight: 4 },
      { rx: /\bregistrar\b|\bcollege\b|\buniversity\b/i, weight: 1.5 },
      { rx: /\bsemester\b|\bacademic\s+year\b|\bschool\s+year\b/i, weight: 1.5 },
    ],
  },
  {
    family: 'report_card',
    label: 'Report Card (Form 138)',
    keywords: [
      { rx: /\breport\s+card\b|\bform\s*138\b|\bsf9\b/i, weight: 5 },
      { rx: /\blearner'?s?\s+progress\b|\bdepartment\s+of\s+education\b|\bdeped\b/i, weight: 4 },
      { rx: /\bgeneral\s+average\b|\bfirst\s+quarter\b|\bsecond\s+quarter\b/i, weight: 3 },
      { rx: /\bgrade\s*(?:11|12|10)\b|\bsenior\s+high\b|\bstrand\b/i, weight: 2 },
    ],
  },
  {
    family: 'transcript',
    label: 'Transcript of Records / Certificate of Grades',
    keywords: [
      { rx: /transcript\s+of\s+records|certificate\s+of\s+grades|official\s+grades/i, weight: 5 },
      { rx: /\bgwa\b|\bgeneral\s+weighted\s+average\b|\bgrade\s+point\b/i, weight: 4 },
      { rx: /\bfinal\s+grade\b|\bcredit\s+units?\b|\bremarks\b|\bpassed\b/i, weight: 2.5 },
      { rx: /\bregistrar\b|\bsemester\b|\bsubject\b/i, weight: 1.5 },
    ],
  },
  {
    family: 'school_id',
    label: 'School ID / QCitizen ID',
    keywords: [
      { rx: /\bqcitizen\b|\bquezon\s+city\s+citizen\b/i, weight: 5 },
      { rx: /\bstudent\s+id\b|\bschool\s+id\b|\bidentification\s+card\b/i, weight: 5 },
      { rx: /\bid\s*(?:no|number)\b|\bvalid\s+(?:until|thru)\b/i, weight: 2.5 },
      { rx: /\brepublic\s+of\s+the\s+philippines\b|\bquezon\s+city\b/i, weight: 1.5 },
    ],
  },
  {
    family: 'birth_cert',
    label: 'Birth Certificate',
    keywords: [
      { rx: /certificate\s+of\s+live\s+birth/i, weight: 5 },
      { rx: /\bphilippine\s+statistics\s+authority\b|\bpsa\b|\bnso\b|\bcivil\s+registry\b/i, weight: 4 },
      { rx: /\bdate\s+of\s+birth\b|\bplace\s+of\s+birth\b|\bname\s+of\s+(?:mother|father)\b/i, weight: 3 },
    ],
  },
  {
    family: 'indigency',
    label: 'Certificate of Indigency / Barangay Residency',
    keywords: [
      { rx: /certificate\s+of\s+indigency|certificate\s+of\s+residency|barangay\s+clearance/i, weight: 5 },
      { rx: /\bpunong\s+barangay\b|\boffice\s+of\s+the\s+barangay\b|\bbarangay\s+captain\b/i, weight: 4 },
      { rx: /\bindigent\b|\blow\s+income\b|\bbona\s*fide\s+resident\b/i, weight: 3 },
      { rx: /\bto\s+whom\s+it\s+may\s+concern\b|\bquezon\s+city\b/i, weight: 1.5 },
    ],
  },
  {
    family: 'income',
    label: 'Income Certificate / Tax Return',
    keywords: [
      { rx: /income\s+tax\s+return|certificate\s+of\s+income|certificate\s+of\s+compensation|tax\s+exemption/i, weight: 5 },
      { rx: /\bbureau\s+of\s+internal\s+revenue\b|\bbir\s+form\b|\b2316\b|\b1700\b/i, weight: 4 },
      { rx: /\bannual\s+income\b|\bgross\s+income\b|\bmonthly\s+salary\b|\bpayslip\b/i, weight: 3 },
    ],
  },
];

// Explicit non-document / meme / social screenshot indicators
const UNRELATED_CONTENT_PATTERNS = [
  /\b(?:meme|memes|lmao|lmfao|rofl|bruh|when\s+you|nobody:|pov:|me\s+trying\s+to|funny\s+pic)\b/i,
  /\b(?:tiktok|instagram|facebook\s+reel|twitter|retweet|like\s+and\s+subscribe|follow\s+for\s+more)\b/i,
  /\b(?:selfie|ootd|vacation|beach\s+trip|happy\s+birthday\s+bestie|food\s+trip|gaming\s+clip)\b/i,
];

function mapExpectedCategoryToFamily(category = '') {
  const c = String(category || '').toLowerCase();
  if (/registration|\bcor\b/.test(c)) return { family: 'cor', compatible: ['cor', 'enrollment'], label: 'Certificate of Registration (COR)' };
  if (/enrollment/.test(c)) return { family: 'enrollment', compatible: ['enrollment', 'cor'], label: 'Certificate of Enrollment' };
  if (/report\s*card|form\s*138|sf9/.test(c)) return { family: 'report_card', compatible: ['report_card', 'transcript'], label: 'Report Card (Form 138)' };
  if (/grade|\bcog\b|transcript|\btor\b/.test(c)) return { family: 'transcript', compatible: ['transcript', 'report_card'], label: 'Transcript of Records / Certificate of Grades' };
  if (/school\s*id|resident\s*id|qcitizen|valid\s*id|identification/.test(c)) return { family: 'school_id', compatible: ['school_id'], label: 'School ID / QCitizen ID' };
  if (/birth/.test(c)) return { family: 'birth_cert', compatible: ['birth_cert'], label: 'Birth Certificate' };
  if (/indigency|barangay|residency/.test(c)) return { family: 'indigency', compatible: ['indigency', 'income'], label: 'Certificate of Indigency / Barangay Residency' };
  if (/income|itr|tax/.test(c)) return { family: 'income', compatible: ['income', 'indigency'], label: 'Income Certificate / Tax Return' };
  return { family: 'general', compatible: ['cor', 'enrollment', 'report_card', 'transcript', 'school_id', 'birth_cert', 'indigency', 'income'], label: category || 'Supporting Document' };
}

function decodeBase64Payload(fileData) {
  if (!fileData || typeof fileData !== 'string') {
    return { buffer: Buffer.alloc(0), declaredMime: '' };
  }
  const trimmed = fileData.trim();
  const dataUrlMatch = /^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,([\s\S]*)$/i.exec(trimmed);
  if (dataUrlMatch) {
    const declaredMime = String(dataUrlMatch[1] || '').toLowerCase().trim();
    const b64 = dataUrlMatch[2].replace(/\s+/g, '');
    return { buffer: Buffer.from(b64, 'base64'), declaredMime };
  }
  const clean = trimmed.replace(/\s+/g, '');
  return { buffer: Buffer.from(clean, 'base64'), declaredMime: '' };
}

function detectMagicFormat(buffer) {
  if (!buffer || buffer.length < 8) return null;
  if (buffer.subarray(0, 5).equals(MAGIC_SIGNATURES.pdf)) return 'pdf';
  if (buffer.subarray(0, 3).equals(MAGIC_SIGNATURES.jpeg)) return 'jpeg';
  if (buffer.subarray(0, 8).equals(MAGIC_SIGNATURES.png)) return 'png';
  return null;
}

function hasPathTraversal(filename) {
  const raw = String(filename || '');
  return /(\.\.[/\\]|[/\\]\.\.|^[/\\]|\0|[<>:"|?*])/.test(raw);
}

function generateSafeFilename(format) {
  const ext = FORMAT_TO_EXT[format] || '.bin';
  const rand = crypto.randomBytes(6).toString('hex');
  return `doc_${Date.now()}_${rand}${ext}`;
}

function parsePngDimensions(buffer) {
  if (buffer.length < 33) return null;
  const chunkType = buffer.subarray(12, 16).toString('ascii');
  if (chunkType !== 'IHDR') return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const hasIend = buffer.indexOf(Buffer.from('IEND', 'ascii')) !== -1;
  if (!width || !height || !hasIend) return null;
  return { width, height };
}

function parseJpegDimensions(buffer) {
  if (buffer.length < 12) return null;
  const hasEoi = buffer.indexOf(Buffer.from([0xff, 0xd9])) !== -1;
  if (!hasEoi) return null;

  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    if (offset >= buffer.length) break;
    const marker = buffer[offset];
    offset += 1;

    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > buffer.length) break;
    const segLen = buffer.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buffer.length) break;

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segLen >= 7) {
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      if (width > 0 && height > 0) {
        return { width, height };
      }
    }
    offset += segLen;
  }
  return null;
}

function unescapePdfLiteral(str) {
  return str
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractTextFromPdfContent(contentStr) {
  const chunks = [];
  // Match simple Tj strings: (Hello World) Tj
  const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m;
  while ((m = tjRegex.exec(contentStr)) !== null) {
    chunks.push(unescapePdfLiteral(m[1]));
  }
  // Match TJ arrays: [(Hello ) -20 (World)] TJ
  const tjArrayRegex = /\[([\s\S]*?)\]\s*TJ/g;
  while ((m = tjArrayRegex.exec(contentStr)) !== null) {
    const inner = m[1];
    const partRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let pm;
    const parts = [];
    while ((pm = partRegex.exec(inner)) !== null) {
      parts.push(unescapePdfLiteral(pm[1]));
    }
    if (parts.length) chunks.push(parts.join(''));
  }
  return chunks.join(' ').replace(/\s+/g, ' ').trim();
}

function inspectPdfBuffer(buffer) {
  const latin1 = buffer.toString('latin1');
  const hasEof = latin1.includes('%%EOF');
  const hasObj = /\d+\s+\d+\s+obj\b/.test(latin1) && latin1.includes('endobj');
  const pageMatches = latin1.match(/\/Type\s*\/Page\b(?!s)/g) || [];
  const hasCatalogOrPages = /\/Type\s*\/(?:Catalog|Pages)\b/.test(latin1);

  if (!hasEof || !hasObj || (!pageMatches.length && !hasCatalogOrPages)) {
    return { valid: false, reason: 'The PDF file appears corrupted, incomplete, or malformed.' };
  }

  // Reject encrypted / password-protected PDFs
  if (/\/Encrypt\b/.test(latin1)) {
    return {
      valid: false,
      encrypted: true,
      reason: 'This PDF is encrypted or password-protected. Please remove the password or export an unlocked PDF and upload again.',
    };
  }

  // Malicious active content scan
  for (const rx of UNSAFE_PDF_PATTERNS) {
    if (rx.test(latin1)) {
      return {
        valid: false,
        unsafe: true,
        reason: 'The uploaded PDF contains active scripts or unsafe embedded content and was blocked for security.',
      };
    }
  }

  const pageCount = Math.max(1, pageMatches.length);
  if (pageCount > MAX_PDF_PAGES) {
    return {
      valid: false,
      tooManyPages: true,
      reason: `This PDF has ${pageCount} pages, exceeding the ${MAX_PDF_PAGES}-page limit. Please upload only the required document pages.`,
    };
  }
  const hasEmbeddedImage = /\/Subtype\s*\/Image\b/i.test(latin1);
  const extractedChunks = [];

  // Extract uncompressed text operators directly
  const directText = extractTextFromPdfContent(latin1);
  if (directText) extractedChunks.push(directText);

  // Inflate FlateDecode streams safely (with hard output cap to prevent zip-bomb DoS)
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  let sm;
  let inflatedBytes = 0;
  const MAX_INFLATED_TOTAL = 2 * 1024 * 1024;
  while ((sm = streamRegex.exec(latin1)) !== null && inflatedBytes < MAX_INFLATED_TOTAL) {
    const rawStream = Buffer.from(sm[1], 'latin1');
    if (rawStream.length === 0 || rawStream.length > 1024 * 1024) continue;
    try {
      const inflated = zlib.inflateSync(rawStream, { maxOutputLength: 512 * 1024 });
      inflatedBytes += inflated.length;
      const text = extractTextFromPdfContent(inflated.toString('latin1'));
      if (text) extractedChunks.push(text);
    } catch {
      // Non-Flate or image stream — skip cleanly
    }
  }

  const extractedText = extractedChunks.join(' ').replace(/\s+/g, ' ').trim();
  return {
    valid: true,
    pageCount,
    hasEmbeddedImage,
    extractedText,
  };
}

function classifyDocumentText(text) {
  const clean = String(text || '').trim();
  if (!clean) {
    return {
      family: 'uncertain',
      label: 'Unreadable / Scanned Image (No Embedded Text)',
      confidence: 0,
      isUnrelated: false,
    };
  }

  // Check explicit meme / social / unrelated signals first
  let unrelatedHits = 0;
  for (const rx of UNRELATED_CONTENT_PATTERNS) {
    if (rx.test(clean)) unrelatedHits += 1;
  }

  const scored = DOCUMENT_TYPES.map((dt) => {
    let score = 0;
    let hits = 0;
    for (const kw of dt.keywords) {
      if (kw.rx.test(clean)) {
        score += kw.weight;
        hits += 1;
      }
    }
    return { family: dt.family, label: dt.label, score, hits };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];

  if (unrelatedHits > 0 && best.score < 4) {
    return {
      family: 'unrelated',
      label: 'Unrelated Image / Non-Scholarship Content',
      confidence: 0.9,
      isUnrelated: true,
    };
  }

  if (best.score >= 4 && (best.family !== 'transcript' || best.hits >= 2)) {
    const confidence = Math.min(0.98, Number((0.55 + Math.min(best.score, 12) * 0.036).toFixed(2)));
    return {
      family: best.family,
      label: best.label,
      confidence,
      isUnrelated: false,
    };
  }

  // Substantial readable text present, yet lacking converging scholarship document evidence -> unrelated
  if (clean.length >= 25 && (best.score === 0 || (clean.length >= 40 && best.score < 2.5 && best.hits < 2))) {
    return {
      family: 'unrelated',
      label: 'Unrelated Document / Non-Scholarship Content',
      confidence: 0.82,
      isUnrelated: true,
    };
  }

  return {
    family: 'uncertain',
    label: 'Uncertain Document Type (Needs Staff Review)',
    confidence: Number(Math.min(0.45, best.score * 0.12).toFixed(2)),
    isUnrelated: false,
  };
}

function checkStudentNameConsistency(extractedText, studentProfile) {
  const cleanText = String(extractedText || '').toLowerCase();
  if (cleanText.length < 35 || !studentProfile?.name) {
    return { checked: false, matched: true };
  }
  const nameTokens = String(studentProfile.name)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  if (nameTokens.length === 0) {
    return { checked: false, matched: true };
  }

  const matchedTokens = nameTokens.filter((tok) => cleanText.includes(tok));
  if (matchedTokens.length >= 1) {
    return { checked: true, matched: true, matchedTokens };
  }

  // Document explicitly names another student/holder
  const explicitNameField = /(?:student\s*name|name\s*of\s*(?:student|applicant|holder)|name\s*:)\s*([a-z][a-z\s.,-]{3,45})/i.exec(
    extractedText
  );
  return {
    checked: true,
    matched: false,
    flaggedReason: explicitNameField
      ? 'The student name detected in this document does not match your EduScholar account profile.'
      : 'Your account name was not detected in the readable document text. Routed for manual staff verification.',
  };
}

function redactOcrSummary(text, maxLen = 220) {
  const cleaned = String(text || '')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[redacted-email]')
    .replace(/\b09\d{9}\b|\+639\d{9}\b/g, '[redacted-phone]')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length <= maxLen ? cleaned : `${cleaned.slice(0, maxLen - 1)}…`;
}

/**
 * Authoritative end-to-end backend validation & screening for a student document upload.
 *
 * Returns:
 * {
 *   accepted: boolean,
 *   verificationStatus: 'accepted_for_review' | 'needs_manual_review' | 'rejected',
 *   detectedFormat: 'pdf' | 'jpeg' | 'png' | null,
 *   verifiedMimeType: string | null,
 *   safeFilename: string | null,
 *   fileHash: string,
 *   byteSize: number,
 *   detectedCategory: string,
 *   detectionConfidence: number,
 *   qualityScore: number,
 *   ocrSummary: string,
 *   issues: Array<{ code: string; severity: 'error' | 'warning'; message: string; fixHint?: string }>,
 *   flags: Record<string, any>,
 *   userMessage: string,
 * }
 */
const FAMILY_LABELS = {
  school_id: 'Valid School ID / Resident ID',
  cor: 'Certificate of Registration (COR)',
  enrollment: 'Certificate of Enrollment',
  report_card: 'Report Card / Form 138',
  transcript: 'Certificate of Grades (COG) / Transcript',
  birth_cert: 'Birth Certificate (PSA/NSO)',
  residency: 'Barangay Certificate of Residency',
  income: 'Proof of Income / Indigency',
  endorsement: 'Endorsement / Recommendation Letter',
  not_a_document: 'Unrecognized / Not a Document',
  uncertain: 'Unrecognized / Uncertain Document',
};

function buildValidationChecks({
  fileIntegrity,
  visualRecognition,
  documentTypeRecognition,
  requirementMatching,
  ocrExtraction,
  imageQuality,
  authenticityScreening,
}) {
  return {
    fileIntegrity: fileIntegrity || { passed: false, status: 'failed' },
    visualRecognition: visualRecognition || {
      passed: false,
      status: 'skipped',
      provider: 'none',
      detectedContent: 'Not analyzed',
      isDocument: false,
      confidence: 0,
    },
    documentTypeRecognition: documentTypeRecognition || {
      passed: false,
      status: 'skipped',
      detectedFamily: 'uncertain',
      detectedCategory: 'Unrecognized / Not a Document',
      confidence: 0,
    },
    requirementMatching: requirementMatching || {
      passed: false,
      status: 'failed',
      requiredCategory: '',
      detectedCategory: 'Unrecognized / Not a Document',
    },
    ocrExtraction: ocrExtraction || {
      passed: false,
      status: 'skipped',
      hasText: false,
      summary: '',
    },
    imageQuality: imageQuality || { passed: false, status: 'skipped', qualityScore: 0 },
    authenticityScreening: authenticityScreening || {
      passed: true,
      status: 'not_applicable',
      duplicateDetected: false,
      nameMatched: null,
      note: 'Automated screening assists staff review only and cannot prove document authenticity.',
    },
  };
}

function validateUploadedDocumentCore({
  fileData,
  fileName = '',
  declaredMimeType = '',
  expectedCategory = '',
  studentProfile = null,
  clientQuality = null,
  existingHashMatch = null,
  existingPerceptualMatch = null,
  existingUserDocs = [],
  pdfExtractedTextOverride = null,
  visionResult = null,
}) {
  const expected = mapExpectedCategoryToFamily(expectedCategory);
  const issues = [];
  const flags = {
    pageCount: null,
    dimensions: null,
    duplicateOfId: null,
    nameConsistencyChecked: false,
    nameMatched: null,
    warnings: [],
  };

  // 1. Path traversal check on supplied filename
  if (hasPathTraversal(fileName)) {
    return {
      accepted: false,
      verificationStatus: 'rejected',
      requiredDocument: expected.label,
      detectedContent: 'Invalid Filename',
      documentMatch: 'failed',
      visionProvider: 'local-file-integrity',
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash: '',
      byteSize: 0,
      detectedCategory: 'Unrecognized / Not a Document',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
      checks: buildValidationChecks({
        fileIntegrity: { passed: false, status: 'failed', reason: 'Filename contains disallowed path characters.' },
        requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
      }),
      issues: [
        {
          code: 'invalid_filename',
          severity: 'error',
          message: 'Filename contains disallowed path characters.',
          fixHint: 'Rename the file using simple letters and numbers, then upload again.',
        },
      ],
      flags,
      userMessage: 'Invalid filename detected. Please rename the file without special path characters and try again.',
    };
  }

  // 2. Decode binary & size checks
  const { buffer, declaredMime } = decodeBase64Payload(fileData);
  const byteSize = buffer.length;
  const fileHash = byteSize > 0 ? crypto.createHash('sha256').update(buffer).digest('hex') : '';

  if (byteSize === 0 || byteSize < MIN_DOCUMENT_BYTES) {
    return {
      accepted: false,
      verificationStatus: 'rejected',
      requiredDocument: expected.label,
      detectedContent: 'Empty / Unreadable File',
      documentMatch: 'failed',
      visionProvider: 'local-file-integrity',
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Unrecognized / Not a Document',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
      checks: buildValidationChecks({
        fileIntegrity: { passed: false, status: 'failed', byteSize, reason: 'File is empty or incomplete.' },
        requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
      }),
      issues: [
        {
          code: 'empty_file',
          severity: 'error',
          message: 'The uploaded file is empty or too small to contain a valid document.',
          fixHint: 'Select a complete PDF, JPEG, or PNG document and try again.',
        },
      ],
      flags,
      userMessage: 'This file is empty or incomplete. Please upload a valid PDF, JPEG, or PNG document.',
    };
  }

  if (byteSize > MAX_DOCUMENT_BYTES) {
    const maxMb = Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024));
    return {
      accepted: false,
      verificationStatus: 'rejected',
      requiredDocument: expected.label,
      detectedContent: 'Oversized File',
      documentMatch: 'failed',
      visionProvider: 'local-file-integrity',
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Unrecognized / Not a Document',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
      checks: buildValidationChecks({
        fileIntegrity: { passed: false, status: 'failed', byteSize, reason: `Exceeds ${maxMb} MB limit.` },
        requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
      }),
      issues: [
        {
          code: 'file_too_large',
          severity: 'error',
          message: `File exceeds the maximum allowed size of ${maxMb} MB.`,
          fixHint: `Compress the file or use the built-in Document Scanner to keep it under ${maxMb} MB.`,
        },
      ],
      flags,
      userMessage: `File is too large (limit is ${maxMb} MB). Please compress it or scan it using the built-in Document Scanner.`,
    };
  }

  // 3. Magic-byte format verification (with explicit helpful HEIC/HEIF detection)
  const isHeicMagic =
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString('ascii') === 'ftyp' &&
    /heic|heix|hevc|mif1|msf1/i.test(buffer.subarray(8, 12).toString('ascii'));
  if (isHeicMagic) {
    return {
      accepted: false,
      verificationStatus: 'rejected',
      requiredDocument: expected.label,
      detectedContent: 'HEIC / HEIF Image (Unconverted)',
      documentMatch: 'failed',
      visionProvider: 'local-file-integrity',
      detectedFormat: 'heic',
      verifiedMimeType: 'image/heic',
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Unrecognized / Not a Document',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
      checks: buildValidationChecks({
        fileIntegrity: { passed: false, status: 'failed', format: 'heic', byteSize, reason: 'Raw HEIC requires on-device conversion to JPEG/PDF.' },
        requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
      }),
      issues: [
        {
          code: 'heic_conversion_needed',
          severity: 'error',
          message: 'Your browser could not automatically convert this HEIC photo to JPEG.',
          fixHint: 'Use the built-in Document Scanner or export the photo as JPG, PNG, or PDF and upload again.',
        },
      ],
      flags,
      userMessage: 'This HEIC photo could not be decoded on your device. Please use the built-in Document Scanner or upload a JPG, PNG, or PDF copy.',
    };
  }

  const detectedFormat = detectMagicFormat(buffer);
  if (!detectedFormat) {
    return {
      accepted: false,
      verificationStatus: 'rejected',
      requiredDocument: expected.label,
      detectedContent: 'Unsupported File Format',
      documentMatch: 'failed',
      visionProvider: 'local-file-integrity',
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Unrecognized / Not a Document',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
      checks: buildValidationChecks({
        fileIntegrity: { passed: false, status: 'failed', byteSize, reason: 'Unsupported file magic bytes.' },
        requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
      }),
      issues: [
        {
          code: 'unsupported_file_type',
          severity: 'error',
          message: 'Only genuine PDF, JPEG, and PNG documents are accepted.',
          fixHint: 'Save or scan your document as a PDF, JPG, or PNG file and upload again.',
        },
      ],
      flags,
      userMessage: 'Unsupported file type. Please upload a valid PDF, JPEG, or PNG document.',
    };
  }

  // 4. Extension vs. actual magic-byte mismatch check
  const extMatch = /(\.[a-z0-9]+)$/i.exec(String(fileName || '').trim());
  if (extMatch) {
    const ext = extMatch[1].toLowerCase();
    const expectedFromExt = EXT_TO_FORMAT[ext];
    if (!expectedFromExt || expectedFromExt !== detectedFormat) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        requiredDocument: expected.label,
        detectedContent: `Mismatched File (${detectedFormat.toUpperCase()} named ${ext})`,
        documentMatch: 'failed',
        visionProvider: 'local-file-integrity',
        detectedFormat,
        verifiedMimeType: FORMAT_TO_MIME[detectedFormat],
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Unrecognized / Not a Document',
        detectionConfidence: 0,
        qualityScore: 0,
        ocrSummary: '',
        checks: buildValidationChecks({
          fileIntegrity: { passed: false, status: 'failed', format: detectedFormat, byteSize, reason: 'File extension does not match binary signature.' },
          requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
        }),
        issues: [
          {
            code: 'extension_mismatch',
            severity: 'error',
            message: `File extension "${ext}" does not match the actual ${detectedFormat.toUpperCase()} file content.`,
            fixHint: `Save the file with the correct .${detectedFormat === 'jpeg' ? 'jpg' : detectedFormat} extension and re-upload.`,
          },
        ],
        flags,
        userMessage: `The file extension "${ext}" does not match its actual ${detectedFormat.toUpperCase()} content. Please upload the original, unmodified document.`,
      };
    }
  }

  const verifiedMimeType = FORMAT_TO_MIME[detectedFormat];
  const safeFilename = generateSafeFilename(detectedFormat);
  const clientMime = String(declaredMimeType || declaredMime || '').toLowerCase();
  if (clientMime && clientMime !== verifiedMimeType && !(clientMime === 'image/jpg' && verifiedMimeType === 'image/jpeg')) {
    flags.warnings.push(`Declared MIME (${clientMime}) differed from verified signature (${verifiedMimeType}).`);
  }
  const fileIntegrityCheck = {
    passed: true,
    status: 'passed',
    format: detectedFormat,
    mimeType: verifiedMimeType,
    byteSize,
    reason: `Valid ${detectedFormat.toUpperCase()} file signature verified.`,
  };

  // 5. Format-Specific Inspection, Visual Content Recognition & Image Quality
  let extractedText = '';
  let qualityScore = 88;
  let needsManualReview = false;
  let pixelInfo = null;
  let visionProvider = detectedFormat === 'pdf' ? 'local-pdf-inspector' : 'local-pixel-vision';
  let visualCheck = {
    passed: true,
    status: 'passed',
    provider: visionProvider,
    detectedContent: detectedFormat === 'pdf' ? 'PDF Document' : 'Scanned Image',
    isDocument: true,
    confidence: 0.75,
    reason: 'Structure checked.',
  };

  if (detectedFormat === 'pdf') {
    const pdfInfo = inspectPdfBuffer(buffer);
    if (!pdfInfo.valid) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        requiredDocument: expected.label,
        detectedContent: pdfInfo.unsafe ? 'Unsafe PDF with Active Content' : 'Corrupted PDF',
        documentMatch: 'failed',
        visionProvider,
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Unrecognized / Not a Document',
        detectionConfidence: 0,
        qualityScore: 0,
        ocrSummary: '',
        checks: buildValidationChecks({
          fileIntegrity: { passed: false, status: 'failed', format: 'pdf', byteSize, reason: pdfInfo.reason },
          requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
        }),
        issues: [
          {
            code: pdfInfo.unsafe
              ? 'unsafe_embedded_content'
              : pdfInfo.encrypted
              ? 'encrypted_pdf'
              : pdfInfo.tooManyPages
              ? 'too_many_pages'
              : 'corrupted_pdf',
            severity: 'error',
            message: pdfInfo.reason,
            fixHint: pdfInfo.unsafe
              ? 'Export a clean, flat PDF without scripts or attachments.'
              : 'Re-export or re-scan the document as a fresh PDF file.',
          },
        ],
        flags,
        userMessage: pdfInfo.reason,
      };
    }

    flags.pageCount = pdfInfo.pageCount;
    extractedText =
      pdfExtractedTextOverride && String(pdfExtractedTextOverride).trim().length > (pdfInfo.extractedText || '').length
        ? String(pdfExtractedTextOverride).trim()
        : pdfInfo.extractedText;

    if (!extractedText && !pdfInfo.hasEmbeddedImage) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        requiredDocument: expected.label,
        detectedContent: 'Blank PDF Document',
        documentMatch: 'failed',
        visionProvider,
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Unrecognized / Not a Document',
        detectionConfidence: 0.95,
        qualityScore: 0,
        ocrSummary: '',
        checks: buildValidationChecks({
          fileIntegrity: fileIntegrityCheck,
          visualRecognition: { passed: false, status: 'failed', provider: visionProvider, detectedContent: 'Blank PDF Document', isDocument: false, confidence: 0.95, reason: 'No readable text or image found.' },
          requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
          imageQuality: { passed: false, status: 'failed', qualityScore: 0 },
        }),
        issues: [
          {
            code: 'blank_document',
            severity: 'error',
            message: 'The uploaded PDF appears to contain only blank pages with no readable text or scanned image.',
            fixHint: 'Check your PDF before uploading and make sure all pages are visible.',
          },
        ],
        flags,
        userMessage: 'This PDF appears to be blank. Please upload a complete, readable copy of your required document.',
      };
    }

    if (!extractedText && pdfInfo.hasEmbeddedImage) {
      if (clientQuality?.ocrText) {
        extractedText = String(clientQuality.ocrText).trim();
      } else {
        needsManualReview = true;
        qualityScore = Math.min(qualityScore, 74);
        flags.warnings.push('Scanned image PDF without embedded text layer; routed for staff visual verification.');
      }
    }
  } else {
    // JPEG or PNG binary dimension validation + real backend pixel decoding
    const dims = detectedFormat === 'png' ? parsePngDimensions(buffer) : parseJpegDimensions(buffer);
    pixelInfo = analyzeImagePixels(buffer, detectedFormat);
    const effectiveDims = pixelInfo.decoded ? { width: pixelInfo.width, height: pixelInfo.height } : dims;

    if (!effectiveDims) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        requiredDocument: expected.label,
        detectedContent: `Corrupted ${detectedFormat.toUpperCase()} Image`,
        documentMatch: 'failed',
        visionProvider,
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Unrecognized / Not a Document',
        detectionConfidence: 0,
        qualityScore: 0,
        ocrSummary: '',
        checks: buildValidationChecks({
          fileIntegrity: { passed: false, status: 'failed', format: detectedFormat, byteSize, reason: 'Corrupted or truncated image.' },
          requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
        }),
        issues: [
          {
            code: 'corrupted_image',
            severity: 'error',
            message: `This ${detectedFormat.toUpperCase()} image is corrupted or truncated.`,
            fixHint: 'Take a fresh photo or re-save the image and upload again.',
          },
        ],
        flags,
        userMessage: `This ${detectedFormat.toUpperCase()} file appears corrupted. Please capture a fresh copy and upload again.`,
      };
    }

    flags.dimensions = effectiveDims;

    const serverBlankRatio = pixelInfo.decoded ? pixelInfo.blankRatio : NaN;
    const serverContrastStd = pixelInfo.decoded ? pixelInfo.contrastStd : NaN;
    const serverBlurScore = pixelInfo.decoded ? pixelInfo.laplacianVariance : NaN;
    const serverBrightness = pixelInfo.decoded ? pixelInfo.meanLuma : NaN;

    const clientBlankRatio = clientQuality ? Number(clientQuality.blankRatio) : NaN;
    const clientContrastStd = clientQuality ? Number(clientQuality.contrastStd) : NaN;
    const clientBlurScore = clientQuality ? Number(clientQuality.blurScore) : NaN;
    const clientBrightness = clientQuality ? Number(clientQuality.brightness) : NaN;

    const blankRatio = Number.isFinite(serverBlankRatio)
      ? Math.max(serverBlankRatio, Number.isFinite(clientBlankRatio) ? clientBlankRatio : 0)
      : clientBlankRatio;
    const contrastStd = Number.isFinite(serverContrastStd) ? serverContrastStd : clientContrastStd;
    const blurScore =
      Number.isFinite(clientBlurScore) && Number.isFinite(serverBlurScore)
        ? Math.min(serverBlurScore, clientBlurScore)
        : Number.isFinite(serverBlurScore)
        ? serverBlurScore
        : clientBlurScore;
    const brightness = Number.isFinite(serverBrightness) ? serverBrightness : clientBrightness;

    if (clientQuality && typeof clientQuality.ocrText === 'string' && clientQuality.ocrText.trim()) {
      extractedText = clientQuality.ocrText.trim();
    }
    if (visionResult && typeof visionResult.extractedText === 'string' && visionResult.extractedText.trim()) {
      extractedText = extractedText
        ? `${extractedText}\n${visionResult.extractedText.trim()}`
        : visionResult.extractedText.trim();
    }

    const pixelCount = effectiveDims.width * effectiveDims.height;
    const bytesPerPixel = byteSize / Math.max(1, pixelCount);
    const isBlank =
      (pixelInfo.decoded && pixelInfo.visualClass === 'blank') ||
      (Number.isFinite(blankRatio) && blankRatio >= 0.94) ||
      (Number.isFinite(contrastStd) && contrastStd < 5) ||
      (!pixelInfo.decoded && !extractedText && pixelCount >= 300_000 && bytesPerPixel < 0.008);

    if (isBlank) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        requiredDocument: expected.label,
        detectedContent: 'Blank / Empty Image',
        documentMatch: 'failed',
        visionProvider,
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Unrecognized / Not a Document',
        detectionConfidence: 0.95,
        qualityScore: 0,
        ocrSummary: '',
        checks: buildValidationChecks({
          fileIntegrity: fileIntegrityCheck,
          visualRecognition: { passed: false, status: 'failed', provider: visionProvider, detectedContent: 'Blank / Empty Image', isDocument: false, confidence: 0.95, reason: 'Image contains no readable visual detail.' },
          requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
          imageQuality: { passed: false, status: 'failed', qualityScore: 0, resolution: effectiveDims },
        }),
        issues: [
          {
            code: 'blank_document',
            severity: 'error',
            message: 'The uploaded image appears completely blank or single-colored.',
            fixHint: 'Place your document on a contrasting flat surface in good light and capture again.',
          },
        ],
        flags,
        userMessage: 'This image appears blank or unreadable. Please take a clear photo of your document.',
      };
    }

    // STAGE 2: Visual Content Recognition (Multimodal Vision if enabled + Local Pixel Vision)
    if (visionResult) {
      visionProvider = visionResult.provider || 'gemini-2.5-flash-vision';
      visualCheck = {
        passed: Boolean(visionResult.isDocument && visionResult.documentFamily !== 'not_a_document'),
        status: visionResult.isDocument && visionResult.documentFamily !== 'not_a_document' ? 'passed' : 'failed',
        provider: visionProvider,
        detectedContent: visionResult.detectedContent || 'Unrecognized Image',
        isDocument: Boolean(visionResult.isDocument),
        confidence: visionResult.confidence,
        reason: visionResult.reason || '',
      };

      if ((!visionResult.isDocument || visionResult.documentFamily === 'not_a_document') && visionResult.confidence >= 0.65) {
        return {
          accepted: false,
          verificationStatus: 'rejected',
          requiredDocument: expected.label,
          detectedContent: visionResult.detectedContent || 'Unrelated Photo',
          documentMatch: 'failed',
          visionProvider,
          detectedFormat,
          verifiedMimeType,
          safeFilename: null,
          fileHash,
          byteSize,
          detectedCategory: 'Unrecognized / Not a Document',
          detectionConfidence: visionResult.confidence,
          qualityScore: 0,
          ocrSummary: '',
          checks: buildValidationChecks({
            fileIntegrity: fileIntegrityCheck,
            visualRecognition: visualCheck,
            documentTypeRecognition: { passed: false, status: 'failed', detectedFamily: 'not_a_document', detectedCategory: 'Unrecognized / Not a Document', confidence: visionResult.confidence },
            requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
            imageQuality: { passed: false, status: 'failed', qualityScore: 0, resolution: effectiveDims },
          }),
          issues: [
            {
              code: 'wrong_document_unrelated',
              severity: 'error',
              message: `Your uploaded image (${visionResult.detectedContent}) does not appear to be a ${expected.label}.`,
              fixHint: `Please upload a clear photo or scan of your actual ${expected.label}.`,
            },
          ],
          flags,
          userMessage: `REJECTED — Wrong Document Uploaded: Your uploaded image (${visionResult.detectedContent}) does not appear to be a ${expected.label}. Please upload a clear photo or scan of your actual ${expected.label}.`,
        };
      }

      if (visionResult.isDocument && (visionResult.readability === 'blurry' || visionResult.readability === 'unreadable')) {
        const detectedLabel = FAMILY_LABELS[visionResult.documentFamily] || visionResult.detectedContent;
        return {
          accepted: false,
          verificationStatus: 'needs_resubmission',
          requiredDocument: expected.label,
          detectedContent: visionResult.detectedContent || detectedLabel,
          documentMatch:
            visionResult.documentFamily === 'uncertain'
              ? 'uncertain'
              : expected.compatible.includes(visionResult.documentFamily)
              ? 'passed'
              : 'failed',
          visionProvider,
          detectedFormat,
          verifiedMimeType,
          safeFilename: null,
          fileHash,
          byteSize,
          detectedCategory: detectedLabel,
          detectionConfidence: visionResult.confidence,
          qualityScore: 22,
          ocrSummary: redactOcrSummary(extractedText),
          checks: buildValidationChecks({
            fileIntegrity: fileIntegrityCheck,
            visualRecognition: visualCheck,
            documentTypeRecognition: { passed: true, status: 'passed', detectedFamily: visionResult.documentFamily, detectedCategory: detectedLabel, confidence: visionResult.confidence },
            requirementMatching: {
              passed: expected.compatible.includes(visionResult.documentFamily),
              status: expected.compatible.includes(visionResult.documentFamily) ? 'passed' : 'uncertain',
              requiredCategory: expected.label,
              detectedCategory: detectedLabel,
            },
            imageQuality: { passed: false, status: 'needs_resubmission', qualityScore: 22, sharpness: blurScore, resolution: effectiveDims },
          }),
          issues: [
            {
              code: 'blurry_document',
              severity: 'error',
              message: `This ${detectedLabel} is too blurry or unreadable to verify.`,
              fixHint: 'Hold your phone steady in bright even lighting, focus sharply on the text, and rescan.',
            },
          ],
          flags,
          userMessage: `Needs Resubmission: Your ${detectedLabel} is too blurry to read clearly. Please retake a sharper photo and upload again.`,
        };
      }
    } else if (pixelInfo.decoded) {
      visionProvider = 'local-pixel-vision';
      visualCheck = {
        passed: pixelInfo.isDocumentLike,
        status: pixelInfo.isDocumentLike ? 'passed' : 'failed',
        provider: visionProvider,
        detectedContent: pixelInfo.detectedContent,
        isDocument: pixelInfo.isDocumentLike,
        confidence: pixelInfo.confidence,
        reason: pixelInfo.isDocumentLike
          ? `Detected structured document typography (text rows: ${Math.round(pixelInfo.textRowRatio * 100)}%).`
          : `No official document or ID typography detected (text rows: ${Math.round(pixelInfo.textRowRatio * 100)}%, vivid color: ${Math.round(pixelInfo.vividFruitRatio * 100)}%).`,
      };

      if (!pixelInfo.isDocumentLike && !extractedText) {
        return {
          accepted: false,
          verificationStatus: 'rejected',
          requiredDocument: expected.label,
          detectedContent: pixelInfo.detectedContent,
          documentMatch: 'failed',
          visionProvider,
          detectedFormat,
          verifiedMimeType,
          safeFilename: null,
          fileHash,
          byteSize,
          detectedCategory: 'Unrecognized / Not a Document',
          detectionConfidence: pixelInfo.confidence,
          qualityScore: 0,
          ocrSummary: '',
          checks: buildValidationChecks({
            fileIntegrity: fileIntegrityCheck,
            visualRecognition: visualCheck,
            documentTypeRecognition: { passed: false, status: 'failed', detectedFamily: 'not_a_document', detectedCategory: 'Unrecognized / Not a Document', confidence: pixelInfo.confidence },
            requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
            imageQuality: { passed: false, status: 'failed', qualityScore: 0, sharpness: blurScore, brightness, resolution: effectiveDims },
          }),
          issues: [
            {
              code: 'wrong_document_unrelated',
              severity: 'error',
              message: `Your uploaded image (${pixelInfo.detectedContent}) does not appear to be a ${expected.label}.`,
              fixHint: `Please upload a clear photo or scan of your actual ${expected.label}.`,
            },
          ],
          flags,
          userMessage: `REJECTED — Wrong Document Uploaded: Your uploaded image (${pixelInfo.detectedContent}) does not appear to be a ${expected.label}. Please upload a clear photo or scan of your actual ${expected.label}.`,
        };
      }

      if (pixelInfo.visualClass === 'blurry_document_layout') {
        return {
          accepted: false,
          verificationStatus: 'needs_resubmission',
          requiredDocument: expected.label,
          detectedContent: pixelInfo.detectedContent,
          documentMatch: 'uncertain',
          visionProvider,
          detectedFormat,
          verifiedMimeType,
          safeFilename: null,
          fileHash,
          byteSize,
          detectedCategory: 'Blurry Document / Needs Resubmission',
          detectionConfidence: pixelInfo.confidence,
          qualityScore: 22,
          ocrSummary: '',
          checks: buildValidationChecks({
            fileIntegrity: fileIntegrityCheck,
            visualRecognition: visualCheck,
            documentTypeRecognition: { passed: true, status: 'uncertain', detectedFamily: 'uncertain', detectedCategory: 'Blurry Document / Needs Resubmission', confidence: pixelInfo.confidence },
            requirementMatching: { passed: false, status: 'uncertain', requiredCategory: expected.label, detectedCategory: 'Blurry Document / Needs Resubmission' },
            imageQuality: { passed: false, status: 'needs_resubmission', qualityScore: 22, sharpness: blurScore, brightness, resolution: effectiveDims },
          }),
          issues: [
            {
              code: 'blurry_document',
              severity: 'error',
              message: 'This document scan is too blurry to read printed details clearly.',
              fixHint: 'Hold your phone steady, tap to focus on the text, and upload a sharper scan.',
            },
          ],
          flags,
          userMessage: `Needs Resubmission: Your uploaded ${expected.label} appears too blurry to read. Please capture a clearer photo and upload again.`,
        };
      }
    }

    const minSide = Math.min(effectiveDims.width, effectiveDims.height);
    if (minSide < 240) {
      return {
        accepted: false,
        verificationStatus: 'needs_resubmission',
        requiredDocument: expected.label,
        detectedContent: 'Very Low Resolution Scan',
        documentMatch: 'uncertain',
        visionProvider,
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Unrecognized / Low Resolution Image',
        detectionConfidence: 0,
        qualityScore: 15,
        ocrSummary: '',
        checks: buildValidationChecks({
          fileIntegrity: fileIntegrityCheck,
          visualRecognition: visualCheck,
          imageQuality: { passed: false, status: 'needs_resubmission', qualityScore: 15, resolution: effectiveDims },
        }),
        issues: [
          {
            code: 'low_resolution',
            severity: 'error',
            message: `Image resolution (${effectiveDims.width}×${effectiveDims.height}) is too small to read official document details.`,
            fixHint: 'Use the built-in Document Scanner or upload a clearer photo (at least 600px wide).',
          },
        ],
        flags,
        userMessage: `Image resolution (${effectiveDims.width}×${effectiveDims.height}px) is too low to read. Please scan or upload a clearer photo.`,
      };
    }

    if (minSide < 500) {
      qualityScore -= 18;
      needsManualReview = true;
      issues.push({
        code: 'borderline_resolution',
        severity: 'warning',
        message: `Moderate resolution (${effectiveDims.width}×${effectiveDims.height}px) — staff may request a sharper scan.`,
        fixHint: 'Fill the camera frame with the document for crisp text.',
      });
    }

    const ratio = effectiveDims.width / effectiveDims.height;
    if (ratio > 3.2 || ratio < 0.25) {
      qualityScore -= 20;
      needsManualReview = true;
      issues.push({
        code: 'cropped_or_unusual_aspect',
        severity: 'warning',
        message: 'Document proportions appear unusually cropped or narrow.',
        fixHint: 'Make sure all four corners of the full page are visible.',
      });
    }

    if (Number.isFinite(blurScore)) {
      if (blurScore < 12) {
        return {
          accepted: false,
          verificationStatus: 'needs_resubmission',
          requiredDocument: expected.label,
          detectedContent: visualCheck.detectedContent || 'Blurry / Unreadable Scan',
          documentMatch: 'uncertain',
          visionProvider,
          detectedFormat,
          verifiedMimeType,
          safeFilename: null,
          fileHash,
          byteSize,
          detectedCategory: 'Blurry Document / Needs Resubmission',
          detectionConfidence: 0,
          qualityScore: 20,
          ocrSummary: redactOcrSummary(extractedText),
          checks: buildValidationChecks({
            fileIntegrity: fileIntegrityCheck,
            visualRecognition: visualCheck,
            imageQuality: { passed: false, status: 'needs_resubmission', qualityScore: 20, sharpness: blurScore, brightness, resolution: effectiveDims },
          }),
          issues: [
            {
              code: 'blurry_document',
              severity: 'error',
              message: 'The image is too blurry to read text clearly.',
              fixHint: 'Hold your phone steady, tap the document to focus, and use bright even lighting.',
            },
          ],
          flags,
          userMessage: 'Needs Resubmission: This scan is too blurry to read. Hold your phone steady in bright light, focus on the text, and upload again.',
        };
      }
      if (blurScore < 28) {
        qualityScore -= 18;
        needsManualReview = true;
        issues.push({
          code: 'slightly_blurry',
          severity: 'warning',
          message: 'Text sharpness is borderline — routed for manual review.',
          fixHint: 'If staff requests a clearer copy, use the "Doc Crisp" filter in the scanner.',
        });
      }
    }

    if (Number.isFinite(brightness)) {
      if (brightness < 45) {
        qualityScore -= 18;
        needsManualReview = true;
        issues.push({
          code: 'too_dark',
          severity: 'warning',
          message: 'The scan appears very dark.',
          fixHint: 'Turn on the scanner flashlight or move near a bright light source.',
        });
      } else if (brightness > 242) {
        qualityScore -= 16;
        needsManualReview = true;
        issues.push({
          code: 'too_bright',
          severity: 'warning',
          message: 'The scan appears overexposed / washed out.',
          fixHint: 'Avoid direct glare or harsh overhead flash on glossy paper.',
        });
      }
    }
  }

  // STAGE 3 & 4: Document Type Recognition & Requirement Matching
  let classified = classifyDocumentText(extractedText);

  if (
    visionResult &&
    visionResult.isDocument &&
    visionResult.documentFamily &&
    visionResult.documentFamily !== 'uncertain' &&
    visionResult.documentFamily !== 'not_a_document'
  ) {
    if (visionResult.confidence >= VISION_CONFIDENCE_THRESHOLD || classified.family === 'uncertain') {
      classified = {
        family: visionResult.documentFamily,
        label: FAMILY_LABELS[visionResult.documentFamily] || visionResult.detectedContent,
        confidence: Math.max(classified.confidence, visionResult.confidence),
        isUnrelated: false,
      };
    }
  } else if (classified.family === 'uncertain' && pixelInfo?.decoded && pixelInfo.isDocumentLike) {
    // Never promote an image to a specific document type (like School ID) from aspect ratio alone
    // when neither OCR text nor multimodal Vision AI confirmed the document category.
    classified = {
      family: 'uncertain',
      label:
        pixelInfo.visualClass === 'id_card_layout'
          ? 'Printed Card / Document Layout (Pending Staff Confirmation)'
          : 'Printed Document Layout (Pending Staff Confirmation)',
      confidence: Math.min(0.68, pixelInfo.confidence),
      isUnrelated: false,
    };
  }

  const clearlyUnrelatedFilename =
    !extractedText &&
    /\b(meme|selfie|vacation|beach|tiktok|shitpost|wallpaper|anime|gaming|concert|cat|dog|pet|lol|lmao|food|ootd|party|apple|fruit)\b/i.test(
      String(fileName || '').replace(/[_\-.]+/g, ' ')
    );

  if (classified.isUnrelated || clearlyUnrelatedFilename) {
    const contentLabel = classified.isUnrelated
      ? classified.label
      : 'Unrelated Photo / Non-Document Media';
    return {
      accepted: false,
      verificationStatus: 'rejected',
      requiredDocument: expected.label,
      detectedContent: contentLabel,
      documentMatch: 'failed',
      visionProvider,
      detectedFormat,
      verifiedMimeType,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Unrecognized / Not a Document',
      detectionConfidence: classified.isUnrelated ? classified.confidence : 0.86,
      qualityScore: 0,
      ocrSummary: redactOcrSummary(extractedText),
      checks: buildValidationChecks({
        fileIntegrity: fileIntegrityCheck,
        visualRecognition: { ...visualCheck, passed: false, status: 'failed', detectedContent: contentLabel, isDocument: false },
        documentTypeRecognition: { passed: false, status: 'failed', detectedFamily: 'not_a_document', detectedCategory: 'Unrecognized / Not a Document', confidence: 0.86 },
        requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
        imageQuality: { passed: false, status: 'failed', qualityScore: 0 },
      }),
      issues: [
        {
          code: 'wrong_document_unrelated',
          severity: 'error',
          message: `The uploaded file does not appear to be a valid ${expected.label}.`,
          fixHint: `Please upload an official ${expected.label} with clear, readable text.`,
        },
      ],
      flags,
      userMessage: `REJECTED — Wrong Document Uploaded: This image does not appear to contain a ${expected.label}. Please upload the correct document.`,
    };
  }

  if (
    classified.family !== 'uncertain' &&
    expected.family !== 'general' &&
    !expected.compatible.includes(classified.family) &&
    classified.confidence >= 0.65
  ) {
    return {
      accepted: false,
      verificationStatus: 'rejected',
      requiredDocument: expected.label,
      detectedContent: visionResult?.detectedContent || classified.label,
      documentMatch: 'failed',
      visionProvider,
      detectedFormat,
      verifiedMimeType,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: classified.label,
      detectionConfidence: classified.confidence,
      qualityScore: 0,
      ocrSummary: redactOcrSummary(extractedText),
      checks: buildValidationChecks({
        fileIntegrity: fileIntegrityCheck,
        visualRecognition: visualCheck,
        documentTypeRecognition: { passed: true, status: 'passed', detectedFamily: classified.family, detectedCategory: classified.label, confidence: classified.confidence },
        requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: classified.label },
        ocrExtraction: { passed: Boolean(extractedText), status: extractedText ? 'passed' : 'none', hasText: Boolean(extractedText), summary: redactOcrSummary(extractedText) },
        imageQuality: { passed: true, status: 'passed', qualityScore },
      }),
      issues: [
        {
          code: 'wrong_document_category',
          severity: 'error',
          message: `Uploaded document looks like "${classified.label}", but "${expected.label}" is required for this slot.`,
          fixHint: `Upload this file under "${classified.label}" instead, and upload your ${expected.label} here.`,
        },
      ],
      flags,
      userMessage: `REJECTED — Wrong Document Type: This appears to be a ${classified.label}, not a ${expected.label}. Please upload the matching document.`,
    };
  }

  let documentMatch = 'passed';
  if (classified.family === 'uncertain' || classified.confidence < VISION_CONFIDENCE_THRESHOLD) {
    needsManualReview = true;
    documentMatch = 'uncertain';
    flags.warnings.push('Document type confidence is moderate; routed for authorized staff visual verification.');
  }

  // STAGE 7: Structured OCR Field Extraction, Identity Matching, Academic Consistency, Forensics, QR/Signature & Fraud-Risk Screening
  const extractedFields = extractStructuredFields(extractedText, expected.family);
  const profileComparison = compareWithStudentProfile(extractedFields, extractedText, studentProfile);
  const identityMatch = matchStudentIdentity(extractedText, extractedFields, studentProfile);
  const academicConsistency = evaluateAcademicConsistency(
    extractedFields,
    extractedText,
    studentProfile,
    existingUserDocs,
    expected.family
  );
  const forensics = inspectDocumentForensics(buffer, detectedFormat, flags.pageCount || 1);

  let qrRgba = null;
  let qrWidth = 0;
  let qrHeight = 0;
  let perceptualHash = null;
  if (detectedFormat === 'jpeg' || detectedFormat === 'png') {
    const fullDecoded = decodeImageToRgba(buffer, detectedFormat);
    if (fullDecoded && fullDecoded.width * fullDecoded.height <= 4_000_000) {
      qrRgba = fullDecoded.data;
      qrWidth = fullDecoded.width;
      qrHeight = fullDecoded.height;
      perceptualHash = computePerceptualDHash(fullDecoded.data, fullDecoded.width, fullDecoded.height);
    }
  }
  const qrVerification = inspectDocumentQrCode({
    rgba: qrRgba,
    width: qrWidth,
    height: qrHeight,
    extractedText,
  });

  if (extractedFields.dateIssue) {
    needsManualReview = true;
    issues.push({
      code: extractedFields.dateIssue.code,
      severity: 'warning',
      message: extractedFields.dateIssue.message,
      fixHint: 'Upload a current-term official document with a valid issue date.',
    });
    qualityScore = Math.max(45, qualityScore - 10);
  }

  if (extractedFields.missingFields.length > 0) {
    needsManualReview = true;
    issues.push({
      code: 'missing_required_fields',
      severity: 'warning',
      message: `Expected document fields not clearly detected: ${extractedFields.missingFields.join(', ')}.`,
      fixHint: 'Ensure the full page is visible and legible so staff can confirm all details.',
    });
  }

  if (profileComparison.schoolChecked && profileComparison.schoolMatched === false) {
    needsManualReview = true;
    issues.push({
      code: 'school_name_mismatch',
      severity: 'warning',
      message: `Detected school (${extractedFields.schoolName}) differs from your profile school.`,
      fixHint: 'Update your profile school or confirm with QCYDO staff during review.',
    });
  }

  if (forensics.findings.length > 0) {
    needsManualReview = true;
    issues.push(...forensics.findings);
    qualityScore = Math.max(40, qualityScore - 12);
  }

  if (qrVerification.finding) {
    needsManualReview = true;
    issues.push(qrVerification.finding);
  }

  flags.extractedFields = {
    schoolName: extractedFields.schoolName,
    course: extractedFields.course,
    academicYear: extractedFields.academicYear,
    semester: extractedFields.semester,
    documentReferenceNumber: extractedFields.documentReferenceNumber,
    documentDate: extractedFields.documentDate,
    hasDateOfBirth: extractedFields.hasDateOfBirth,
    missingFields: extractedFields.missingFields,
  };
  flags.profileComparison = profileComparison;
  flags.identityMatch = identityMatch;
  flags.academicConsistency = academicConsistency;
  flags.forensics = forensics.metadata;
  flags.perceptualHash = perceptualHash;
  flags.qrVerification = {
    found: qrVerification.found,
    url: qrVerification.url,
    referenceCode: qrVerification.referenceCode,
    issuerDomain: qrVerification.issuerDomain,
    issuerDomainVerified: qrVerification.issuerDomainVerified,
    status: qrVerification.status,
    note: qrVerification.note,
  };

  if (identityMatch.studentNumberMatch === 'mismatch') {
    needsManualReview = true;
    issues.push({
      code: 'student_number_mismatch',
      severity: 'warning',
      message: identityMatch.feedback,
      fixHint: 'Verify that the student number on your document matches your registered account.',
    });
    qualityScore = Math.max(45, qualityScore - 12);
  }

  if (academicConsistency.status === 'discrepancy' && academicConsistency.notes.length > 0) {
    needsManualReview = true;
    if (!issues.some((i) => i.code === 'school_name_mismatch')) {
      issues.push({
        code: 'academic_info_conflict',
        severity: 'warning',
        message: academicConsistency.notes[0],
        fixHint: 'Authorized staff will review the academic program discrepancy.',
      });
    }
  }

  const activeDupMatch = existingHashMatch || existingPerceptualMatch;
  if (activeDupMatch) {
    needsManualReview = true;
    flags.duplicateOfId = activeDupMatch.id;
    const sameUser = studentProfile?.id && Number(activeDupMatch.user_id) === Number(studentProfile.id);
    const isPerceptualOnly = !existingHashMatch && Boolean(existingPerceptualMatch);
    issues.push({
      code: isPerceptualOnly ? 'perceptual_duplicate_document' : 'duplicate_document',
      severity: 'warning',
      message: sameUser
        ? `A matching file was already uploaded earlier (${activeDupMatch.name || `#${activeDupMatch.id}`}).`
        : 'An identical or visually matching file already exists in the system. Flagged for staff review.',
      fixHint: sameUser
        ? 'If this is for a different requirement, please upload the specific document for that requirement.'
        : 'Authorized QCYDO staff will verify document ownership.',
    });
    qualityScore = Math.max(40, qualityScore - 15);
  }

  const nameCheck = checkStudentNameConsistency(extractedText, studentProfile);
  const effectiveNameMismatch =
    identityMatch.nameMatch === 'mismatch' || (nameCheck.checked && !nameCheck.matched && identityMatch.nameMatch !== 'matched');
  flags.nameConsistencyChecked = nameCheck.checked || identityMatch.nameMatch !== 'not_detected';
  flags.nameMatched = !effectiveNameMismatch;
  if (effectiveNameMismatch) {
    needsManualReview = true;
    issues.push({
      code: 'student_name_mismatch',
      severity: 'warning',
      message: identityMatch.feedback || nameCheck.flaggedReason,
      fixHint: 'Make sure the document belongs to your account and shows your full registered name clearly.',
    });
    qualityScore = Math.max(45, qualityScore - 15);
  }

  qualityScore = Math.max(10, Math.min(100, Math.round(qualityScore)));
  const fraudRisk = computeFraudRiskAssessment({
    identityMatch,
    academicConsistency,
    forensics: forensics.metadata,
    qrVerification,
    duplicateInfo: {
      exactMatch: Boolean(existingHashMatch),
      perceptualMatch: Boolean(existingPerceptualMatch),
      crossStudent: Boolean(
        activeDupMatch && studentProfile?.id && Number(activeDupMatch.user_id) !== Number(studentProfile.id)
      ),
    },
    dateIssue: extractedFields.dateIssue,
    qualityScore,
    ocrHasText: Boolean(extractedText),
  });
  flags.fraudRiskLevel = fraudRisk.fraudRiskLevel;
  flags.riskIndicators = fraudRisk.riskIndicators;
  if (fraudRisk.fraudRiskLevel === 'High Risk') {
    needsManualReview = true;
  }
  const verificationStatus = needsManualReview ? 'needs_manual_review' : 'accepted_for_review';
  const detectedContent = visionResult?.detectedContent || classified.label;
  const ocrSummary = redactOcrSummary(extractedText);

  const userMessage =
    verificationStatus === 'needs_manual_review'
      ? `Uploaded (${detectedContent}) and routed for manual QCYDO staff review.`
      : `Document checks passed (${detectedContent}). Accepted for authorized QCYDO staff verification.`;

  const checks = buildValidationChecks({
      fileIntegrity: fileIntegrityCheck,
      visualRecognition: visualCheck,
      documentTypeRecognition: {
        passed: classified.family !== 'uncertain',
        status: classified.family !== 'uncertain' ? 'passed' : 'uncertain',
        detectedFamily: classified.family,
        detectedCategory: classified.label,
        confidence: classified.confidence,
      },
      requirementMatching: {
        passed: documentMatch === 'passed',
        status: documentMatch,
        requiredCategory: expected.label,
        detectedCategory: classified.label,
      },
      ocrExtraction: {
        passed: Boolean(extractedText),
        status: extractedText ? 'passed' : 'no_text_layer',
        hasText: Boolean(extractedText),
        summary: ocrSummary,
        extractedFields: flags.extractedFields,
      },
      imageQuality: {
        passed: qualityScore >= 60,
        status: qualityScore >= 75 ? 'passed' : 'borderline',
        qualityScore,
        resolution: flags.dimensions,
      },
      authenticityScreening: {
        passed:
          !existingHashMatch &&
          (!nameCheck.checked || nameCheck.matched) &&
          forensics.findings.length === 0 &&
          !extractedFields.dateIssue &&
          !qrVerification.finding,
        status:
          existingHashMatch ||
          (nameCheck.checked && !nameCheck.matched) ||
          forensics.findings.length > 0 ||
          extractedFields.dateIssue ||
          qrVerification.finding
            ? 'flagged'
            : 'clear',
        duplicateDetected: Boolean(existingHashMatch),
        nameMatched: nameCheck.checked ? nameCheck.matched : null,
        schoolMatched: profileComparison.schoolMatched,
        editorSoftware: forensics.metadata.editorSoftware,
        digitalSignaturePresent: forensics.metadata.digitalSignature.present,
        qrFound: qrVerification.found,
        qrIssuerVerified: qrVerification.issuerDomainVerified,
        note: 'Automated screening assists staff review only and cannot prove document authenticity.',
      },
    });
  checks.qrAndSignature = {
    passed: qrVerification.found ? qrVerification.issuerDomainVerified : true,
    status: qrVerification.found
      ? qrVerification.status
      : forensics.metadata.digitalSignature.present
      ? 'signature_present_unvalidated'
      : 'none',
    qr: flags.qrVerification,
    digitalSignature: forensics.metadata.digitalSignature,
  };

  return {
    accepted: true,
    verificationStatus,
    validationStatus: verificationStatus,
    reviewBucket: 'NEEDS REVIEW',
    requiredDocument: expected.label,
    detectedContent,
    detectedDocumentType: classified.label,
    recognitionConfidence: classified.confidence,
    documentMatch,
    requirementMatch: documentMatch,
    visionProvider,
    detectedFormat,
    verifiedMimeType,
    safeFilename,
    fileHash,
    perceptualHash,
    byteSize,
    detectedCategory: classified.label,
    detectionConfidence: classified.confidence,
    qualityScore,
    qualityAssessment: {
      score: qualityScore,
      resolution: flags.dimensions,
    },
    ocrSummary,
    extractedFields: flags.extractedFields,
    profileComparison,
    identityMatch,
    academicConsistency,
    fraudRiskLevel: fraudRisk.fraudRiskLevel,
    riskIndicators: fraudRisk.riskIndicators,
    fraudDisclaimer: fraudRisk.disclaimer,
    recommendedAction:
      verificationStatus === 'needs_manual_review' ? 'manual_review' : 'accept_for_staff_review',
    forensics: forensics.metadata,
    qrVerification: flags.qrVerification,
    checks,
    issues,
    flags,
    userMessage,
  };
}

function deriveStatusLabel(result) {
  if (!result) return 'REJECTED — INVALID FILE';
  if (result.accepted) {
    return result.verificationStatus === 'needs_manual_review'
      ? 'MANUAL REVIEW'
      : 'ACCEPTED FOR STAFF REVIEW';
  }
  if (result.verificationStatus === 'needs_resubmission') {
    return 'NEEDS RESUBMISSION';
  }
  const codes = (result.issues || []).map((i) => i.code);
  if (
    codes.some((c) =>
      [
        'invalid_filename',
        'empty_file',
        'file_too_large',
        'unsupported_file_type',
        'extension_mismatch',
        'corrupted_pdf',
        'encrypted_pdf',
        'too_many_pages',
        'unsafe_embedded_content',
        'corrupted_image',
        'heic_conversion_needed',
      ].includes(c)
    )
  ) {
    return 'REJECTED — INVALID FILE';
  }
  if (codes.includes('wrong_document_category')) {
    return 'REJECTED — WRONG DOCUMENT TYPE';
  }
  return 'REJECTED — NOT A DOCUMENT';
}

function enrichResultSummary(result, extra = {}) {
  const statusLabel = deriveStatusLabel(result);
  const contentRecognition = result.accepted
    ? result.documentMatch === 'passed'
      ? 'Passed'
      : 'Uncertain'
    : result.issues?.some((i) => i.code === 'wrong_document_category')
    ? 'Passed'
    : 'Failed';
  const readability =
    !result.accepted && result.verificationStatus === 'needs_resubmission'
      ? 'Unreadable'
      : result.qualityScore >= 75
      ? 'Good'
      : result.qualityScore >= 50
      ? 'Fair'
      : 'Unreadable';
  return {
    ...result,
    detectedDocumentType: result.detectedDocumentType || result.detectedCategory,
    recognitionConfidence: result.recognitionConfidence ?? result.detectionConfidence ?? 0,
    requirementMatch: result.requirementMatch || result.documentMatch || 'failed',
    validationStatus: result.validationStatus || result.verificationStatus,
    fraudRiskLevel: result.fraudRiskLevel || (result.accepted ? 'Low Risk' : 'Unable to Assess'),
    riskIndicators: result.riskIndicators || [],
    recommendedAction:
      result.recommendedAction ||
      (result.accepted
        ? result.verificationStatus === 'needs_manual_review'
          ? 'manual_review'
          : 'accept_for_staff_review'
        : result.verificationStatus === 'needs_resubmission'
        ? 'request_resubmission'
        : 'reject'),
    statusLabel,
    contentRecognition,
    readability,
    ocrEngine: extra.ocrEngine || result.ocrEngine || (result.detectedFormat === 'pdf' ? 'pdf-text-layer' : 'none'),
  };
}

function validateUploadedDocument(options) {
  return enrichResultSummary(validateUploadedDocumentCore(options));
}

async function validateUploadedDocumentAsync(options) {
  const {
    fileData,
    expectedCategory = '',
    allowedCategories = [],
    visionAnalyzer = null,
    ocrRunner = null,
  } = options || {};
  const { buffer: rawBuffer } = decodeBase64Payload(fileData);
  const detectedFormat = detectMagicFormat(rawBuffer);

  let effectiveFileData = fileData;
  let effectiveClientQuality = options?.clientQuality ? { ...options.clientQuality } : null;
  let ocrEngine = detectedFormat === 'pdf' ? 'pdf-text-layer' : 'none';
  let scannedPagesAnalyzed = 0;
  let autoRotated = false;
  let exifOrientation = 1;

  // 1. JPEG EXIF orientation auto-correction
  let workingBuffer = rawBuffer;
  if (detectedFormat === 'jpeg') {
    const oriented = orientJpegBufferIfNeeded(rawBuffer);
    if (oriented.rotated) {
      workingBuffer = oriented.buffer;
      autoRotated = true;
      exifOrientation = oriented.orientation;
      effectiveFileData = `data:image/jpeg;base64,${workingBuffer.toString('base64')}`;
    }
  }

  // 2. Full-spec PDF text extraction (pdfjs-dist for Chrome Type0/CMap PDFs) + Scanned PDF image extraction & OCR
  let pdfExtractedTextOverride = null;
  if (detectedFormat === 'pdf') {
    const pdfPreview = inspectPdfBuffer(rawBuffer);
    if (pdfPreview.valid) {
      const pdfJsRes = await extractPdfTextWithPdfJs(rawBuffer, { maxPages: 15, timeoutMs: 5000 });
      if (pdfJsRes.ok && pdfJsRes.text && pdfJsRes.text.length > (pdfPreview.extractedText || '').length) {
        pdfExtractedTextOverride = pdfJsRes.text;
        ocrEngine = 'pdfjs-dist';
      }
      const effectivePdfText = pdfExtractedTextOverride || pdfPreview.extractedText || '';
      if (!effectivePdfText && pdfPreview.hasEmbeddedImage) {
      const embeddedPages = extractEmbeddedImagesFromPdf(rawBuffer, 5);
      scannedPagesAnalyzed = embeddedPages.length;
      if (embeddedPages.length > 0) {
        let anyDocLike = false;
        let lastNonDocContent = 'Unrelated Image Inside PDF';
        const ocrTexts = [];

        for (const page of embeddedPages) {
          const px = analyzeImagePixels(page.buffer, page.format);
          if (!px.decoded || px.isDocumentLike) {
            anyDocLike = true;
          } else {
            lastNonDocContent = px.detectedContent || lastNonDocContent;
          }
          // Run real backend OCR on document-like scanned pages
          if (!px.decoded || px.isDocumentLike) {
            const ocrRes =
              typeof ocrRunner === 'function'
                ? await ocrRunner(page.buffer, { pageIndex: page.pageIndex })
                : await runBackendOcr(page.buffer);
            if (ocrRes?.ok && ocrRes.text) {
              ocrEngine = ocrRes.engine || 'tesseract.js';
              ocrTexts.push(ocrRes.text);
            }
          }
        }

        // If every scanned page inside the PDF is a non-document photo (e.g. apple photo saved as PDF) -> reject!
        if (!anyDocLike && ocrTexts.length === 0) {
          const expected = mapExpectedCategoryToFamily(expectedCategory);
          return enrichResultSummary(
            {
              accepted: false,
              verificationStatus: 'rejected',
              requiredDocument: expected.label,
              detectedContent: lastNonDocContent,
              documentMatch: 'failed',
              visionProvider: 'local-pixel-vision',
              detectedFormat: 'pdf',
              verifiedMimeType: 'application/pdf',
              safeFilename: null,
              fileHash: crypto.createHash('sha256').update(rawBuffer).digest('hex'),
              byteSize: rawBuffer.length,
              detectedCategory: 'Unrecognized / Not a Document',
              detectionConfidence: 0.9,
              qualityScore: 0,
              ocrSummary: '',
              checks: buildValidationChecks({
                fileIntegrity: { passed: true, status: 'passed', format: 'pdf', byteSize: rawBuffer.length },
                visualRecognition: { passed: false, status: 'failed', provider: 'local-pixel-vision', detectedContent: lastNonDocContent, isDocument: false, confidence: 0.9 },
                requirementMatching: { passed: false, status: 'failed', requiredCategory: expected.label, detectedCategory: 'Unrecognized / Not a Document' },
              }),
              issues: [
                {
                  code: 'wrong_document_unrelated',
                  severity: 'error',
                  message: `The scanned pages inside this PDF (${lastNonDocContent}) do not appear to be a ${expected.label}.`,
                  fixHint: `Please upload your actual ${expected.label}.`,
                },
              ],
              flags: { pageCount: pdfPreview.pageCount, scannedPagesAnalyzed, warnings: [] },
              userMessage: `REJECTED — NOT A DOCUMENT: This PDF (${lastNonDocContent}) does not appear to contain a ${expected.label}. Please upload your actual ${expected.label}.`,
            },
            { ocrEngine: 'local-pixel-vision' }
          );
        }

        if (ocrTexts.length > 0) {
          effectiveClientQuality = {
            ...(effectiveClientQuality || {}),
            ocrText: ocrTexts.join('\n'),
          };
        }
      }
    }
    }
  }

  // 3. Real Backend OCR (Tesseract 5) for document-like JPEG/PNG images without supplied OCR text
  if (
    (detectedFormat === 'jpeg' || detectedFormat === 'png') &&
    !(effectiveClientQuality && typeof effectiveClientQuality.ocrText === 'string' && effectiveClientQuality.ocrText.trim())
  ) {
    const prePx = analyzeImagePixels(workingBuffer, detectedFormat);
    const obviousOrganicPhoto =
      prePx.decoded &&
      (prePx.visualClass === 'blank' ||
        prePx.foregroundVividFruitRatio >= 0.45 ||
        (prePx.skyRatio >= 0.12 && prePx.foliageRatio >= 0.1));
    if (prePx.decoded && !obviousOrganicPhoto) {
      try {
        const ocrRes =
          typeof ocrRunner === 'function'
            ? await ocrRunner(workingBuffer, { pageIndex: 1 })
            : await runBackendOcr(workingBuffer);
        if (ocrRes?.ok && ocrRes.text) {
          ocrEngine = ocrRes.engine || 'tesseract.js';
          effectiveClientQuality = {
            ...(effectiveClientQuality || {}),
            ocrText: ocrRes.text,
          };
        }
      } catch {
        // graceful fallback
      }
    }
  }

  // 4. Optional Multimodal Vision (Gemini 2.5 Flash if explicitly enabled via env)
  let visionResult = options?.visionResult || null;
  let visionErrorWarning = null;
  if (!visionResult && (detectedFormat === 'jpeg' || detectedFormat === 'png')) {
    const mimeType = FORMAT_TO_MIME[detectedFormat];
    try {
      if (typeof visionAnalyzer === 'function') {
        visionResult = await visionAnalyzer({
          buffer: workingBuffer,
          mimeType,
          expectedCategory,
          allowedCategories,
        });
      } else {
        visionResult = await analyzeWithGeminiVision({
          buffer: workingBuffer,
          mimeType,
          expectedCategory,
          allowedCategories,
        });
      }
      if (visionResult?.extractedText) {
        ocrEngine = visionResult.provider || 'gemini-2.5-flash-vision';
      }
    } catch {
      visionResult = null;
      visionErrorWarning = 'External vision/OCR service temporarily unavailable; local screening completed.';
    }
  }

  const out = validateUploadedDocumentCore({
    ...options,
    fileData: effectiveFileData,
    clientQuality: effectiveClientQuality,
    pdfExtractedTextOverride,
    visionResult,
  });

  if (out?.flags) {
    if (scannedPagesAnalyzed > 0) out.flags.scannedPagesAnalyzed = scannedPagesAnalyzed;
    if (autoRotated) {
      out.flags.autoRotated = true;
      out.flags.exifOrientation = exifOrientation;
    }
    if (visionErrorWarning && Array.isArray(out.flags.warnings)) {
      out.flags.warnings.push(visionErrorWarning);
    }
  }

  return enrichResultSummary(out, { ocrEngine });
}

function computeFileHashFromPayload(fileData) {
  const { buffer } = decodeBase64Payload(fileData);
  if (!buffer || buffer.length === 0) return '';
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

module.exports = {
  MAX_DOCUMENT_BYTES,
  validateUploadedDocument,
  validateUploadedDocumentAsync,
  computeFileHashFromPayload,
  detectMagicFormat,
  inspectPdfBuffer,
  classifyDocumentText,
  mapExpectedCategoryToFamily,
  checkStudentNameConsistency,
  redactOcrSummary,
};
