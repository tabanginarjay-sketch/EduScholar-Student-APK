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

const MAX_DOCUMENT_BYTES = Number(process.env.MAX_DOCUMENT_BYTES || 10 * 1024 * 1024); // 10 MB default
const MIN_DOCUMENT_BYTES = 64;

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
      { rx: /\bregistration\s+form\b|\bstudent\s+registration\b/i, weight: 4 },
      { rx: /\bsubjects?\s+enrolled\b|\bcourse\s+code\b|\bunits?\s+enrolled\b/i, weight: 3 },
      { rx: /\btuition\b|\bassessment\b|\bmiscellaneous\s+fee/i, weight: 2.5 },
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

  if (best.score >= 4) {
    const confidence = Math.min(0.98, Number((0.55 + Math.min(best.score, 12) * 0.036).toFixed(2)));
    return {
      family: best.family,
      label: best.label,
      confidence,
      isUnrelated: false,
    };
  }

  // Substantial readable text present, yet zero scholarship/official document indicators -> unrelated
  if (clean.length >= 25 && best.score === 0) {
    return {
      family: 'unrelated',
      label: 'Unrelated Document / Non-Scholarship Content',
      confidence: 0.78,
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
function validateUploadedDocument({
  fileData,
  fileName = '',
  declaredMimeType = '',
  expectedCategory = '',
  studentProfile = null,
  clientQuality = null,
  existingHashMatch = null,
}) {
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
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash: '',
      byteSize: 0,
      detectedCategory: 'Rejected (Invalid Filename)',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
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
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Empty / Unreadable File',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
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
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Oversized File',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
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

  // 3. Magic-byte format verification
  const detectedFormat = detectMagicFormat(buffer);
  if (!detectedFormat) {
    return {
      accepted: false,
      verificationStatus: 'rejected',
      detectedFormat: null,
      verifiedMimeType: null,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: 'Unsupported File Format',
      detectionConfidence: 0,
      qualityScore: 0,
      ocrSummary: '',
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
        detectedFormat,
        verifiedMimeType: FORMAT_TO_MIME[detectedFormat],
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Extension Mismatch',
        detectionConfidence: 0,
        qualityScore: 0,
        ocrSummary: '',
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

  // 5. Deep structure & quality inspection per format
  let extractedText = '';
  let qualityScore = 88;
  let needsManualReview = false;

  if (detectedFormat === 'pdf') {
    const pdfInfo = inspectPdfBuffer(buffer);
    if (!pdfInfo.valid) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: pdfInfo.unsafe ? 'Blocked Unsafe PDF' : 'Corrupted PDF',
        detectionConfidence: 0,
        qualityScore: 0,
        ocrSummary: '',
        issues: [
          {
            code: pdfInfo.unsafe ? 'unsafe_embedded_content' : 'corrupted_pdf',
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
    extractedText = pdfInfo.extractedText;

    // Completely blank PDF (no text and no embedded scanned image)
    if (!extractedText && !pdfInfo.hasEmbeddedImage) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Blank PDF Document',
        detectionConfidence: 0.95,
        qualityScore: 5,
        ocrSummary: '',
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
      // Scanned image PDF without embedded OCR text layer
      if (clientQuality?.ocrText) {
        extractedText = String(clientQuality.ocrText).trim();
      } else {
        needsManualReview = true;
        qualityScore = Math.min(qualityScore, 74);
        flags.warnings.push('Scanned image PDF without embedded text layer; routed for staff visual verification.');
      }
    }
  } else {
    // JPEG or PNG binary dimension validation
    const dims = detectedFormat === 'png' ? parsePngDimensions(buffer) : parseJpegDimensions(buffer);
    if (!dims) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: `Corrupted ${detectedFormat.toUpperCase()} Image`,
        detectionConfidence: 0,
        qualityScore: 0,
        ocrSummary: '',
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

    flags.dimensions = dims;

    // Resolution checks
    const minSide = Math.min(dims.width, dims.height);
    if (minSide < 240) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Very Low Resolution Image',
        detectionConfidence: 0,
        qualityScore: 15,
        ocrSummary: '',
        issues: [
          {
            code: 'low_resolution',
            severity: 'error',
            message: `Image resolution (${dims.width}×${dims.height}) is too small to read official document details.`,
            fixHint: 'Use the built-in Document Scanner or upload a clearer photo (at least 600px wide).',
          },
        ],
        flags,
        userMessage: `Image resolution (${dims.width}×${dims.height}px) is too low to read. Please scan or upload a clearer photo.`,
      };
    }

    if (minSide < 500) {
      qualityScore -= 18;
      needsManualReview = true;
      issues.push({
        code: 'borderline_resolution',
        severity: 'warning',
        message: `Moderate resolution (${dims.width}×${dims.height}px) — staff may request a sharper scan.`,
        fixHint: 'Fill the camera frame with the document for crisp text.',
      });
    }

    // Extreme aspect ratio / cropped edge check
    const ratio = dims.width / dims.height;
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

    // Client-assisted on-device pixel metrics (blur, brightness, blankness, OCR text)
    if (clientQuality && typeof clientQuality === 'object') {
      const blankRatio = Number(clientQuality.blankRatio);
      const contrastStd = Number(clientQuality.contrastStd);
      const blurScore = Number(clientQuality.blurScore);
      const brightness = Number(clientQuality.brightness);

      if ((Number.isFinite(blankRatio) && blankRatio >= 0.94) || (Number.isFinite(contrastStd) && contrastStd < 5)) {
        return {
          accepted: false,
          verificationStatus: 'rejected',
          detectedFormat,
          verifiedMimeType,
          safeFilename: null,
          fileHash,
          byteSize,
          detectedCategory: 'Blank Image',
          detectionConfidence: 0.95,
          qualityScore: 5,
          ocrSummary: '',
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

      if (Number.isFinite(blurScore)) {
        if (blurScore < 12) {
          return {
            accepted: false,
            verificationStatus: 'rejected',
            detectedFormat,
            verifiedMimeType,
            safeFilename: null,
            fileHash,
            byteSize,
            detectedCategory: 'Blurry / Unreadable Scan',
            detectionConfidence: 0,
            qualityScore: 20,
            ocrSummary: '',
            issues: [
              {
                code: 'blurry_document',
                severity: 'error',
                message: 'The image is too blurry to read text clearly.',
                fixHint: 'Hold your phone steady, tap the document to focus, and use bright even lighting.',
              },
            ],
            flags,
            userMessage: 'This scan is too blurry to read. Hold your phone steady in bright light, focus on the text, and upload again.',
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

      if (typeof clientQuality.ocrText === 'string' && clientQuality.ocrText.trim()) {
        extractedText = clientQuality.ocrText.trim();
      }
    }

    // Server-side fallback blankness heuristic (extremely compressed uniform PNG/JPEG with huge dimensions)
    const pixelCount = dims.width * dims.height;
    const bytesPerPixel = byteSize / Math.max(1, pixelCount);
    if (!extractedText && pixelCount >= 300_000 && bytesPerPixel < 0.008) {
      return {
        accepted: false,
        verificationStatus: 'rejected',
        detectedFormat,
        verifiedMimeType,
        safeFilename: null,
        fileHash,
        byteSize,
        detectedCategory: 'Blank / Uniform Image',
        detectionConfidence: 0.9,
        qualityScore: 8,
        ocrSummary: '',
        issues: [
          {
            code: 'blank_document',
            severity: 'error',
            message: 'This image contains almost no visual detail and appears blank.',
            fixHint: 'Verify your file is a complete scan of your required document.',
          },
        ],
        flags,
        userMessage: 'This image appears blank or lacks readable document detail. Please upload a clear scan.',
      };
    }
  }

  // 6. Content-Based Document Type Recognition & Required Category Matching
  const expected = mapExpectedCategoryToFamily(expectedCategory);
  const classified = classifyDocumentText(extractedText);

  // Secondary non-document media check when no document text is present (never used to approve)
  const clearlyUnrelatedFilename =
    !extractedText &&
    /\b(meme|selfie|vacation|beach|tiktok|shitpost|wallpaper|anime|gaming|concert|cat|dog|pet|lol|lmao|food|ootd|party)\b/i.test(
      String(fileName || '').replace(/[_\-.]+/g, ' ')
    );

  if (classified.isUnrelated || clearlyUnrelatedFilename) {
    return {
      accepted: false,
      verificationStatus: 'rejected',
      detectedFormat,
      verifiedMimeType,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: classified.isUnrelated ? classified.label : 'Unrelated Photo / Non-Document Media',
      detectionConfidence: classified.isUnrelated ? classified.confidence : 0.86,
      qualityScore: Math.min(qualityScore, 30),
      ocrSummary: redactOcrSummary(extractedText),
      issues: [
        {
          code: 'wrong_document_unrelated',
          severity: 'error',
          message: `The uploaded file does not appear to be a valid ${expected.label}.`,
          fixHint: `Please upload an official ${expected.label} with clear, readable text.`,
        },
      ],
      flags,
      userMessage: `Rejected: The uploaded file does not appear to contain a ${expected.label}. Please upload the correct official document.`,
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
      detectedFormat,
      verifiedMimeType,
      safeFilename: null,
      fileHash,
      byteSize,
      detectedCategory: classified.label,
      detectionConfidence: classified.confidence,
      qualityScore,
      ocrSummary: redactOcrSummary(extractedText),
      issues: [
        {
          code: 'wrong_document_category',
          severity: 'error',
          message: `Uploaded document looks like "${classified.label}", but "${expected.label}" is required for this slot.`,
          fixHint: `Upload this file under "${classified.label}" instead, and upload your ${expected.label} here.`,
        },
      ],
      flags,
      userMessage: `Wrong document category: This looks like a ${classified.label}, not a ${expected.label}. Please upload the matching document.`,
    };
  }

  if (classified.family === 'uncertain') {
    needsManualReview = true;
    flags.warnings.push('Document type could not be confirmed automatically; routed for authorized staff review.');
  }

  // 7. Cautious Authenticity & Consistency Screening (NEVER auto-verifies!)
  if (existingHashMatch) {
    needsManualReview = true;
    flags.duplicateOfId = existingHashMatch.id;
    const sameUser = studentProfile?.id && Number(existingHashMatch.user_id) === Number(studentProfile.id);
    issues.push({
      code: 'duplicate_document',
      severity: 'warning',
      message: sameUser
        ? `This exact file was already uploaded earlier (${existingHashMatch.name || `#${existingHashMatch.id}`}).`
        : 'An identical file hash already exists in the system. Flagged for staff review.',
      fixHint: sameUser
        ? 'If this is for a different requirement, please upload the specific document for that requirement.'
        : 'Authorized QCYDO staff will verify document ownership.',
    });
    qualityScore = Math.max(40, qualityScore - 15);
  }

  const nameCheck = checkStudentNameConsistency(extractedText, studentProfile);
  flags.nameConsistencyChecked = nameCheck.checked;
  flags.nameMatched = nameCheck.matched;
  if (nameCheck.checked && !nameCheck.matched) {
    needsManualReview = true;
    issues.push({
      code: 'student_name_mismatch',
      severity: 'warning',
      message: nameCheck.flaggedReason,
      fixHint: 'Make sure the document belongs to your account and shows your full registered name clearly.',
    });
    qualityScore = Math.max(45, qualityScore - 15);
  }

  qualityScore = Math.max(10, Math.min(100, Math.round(qualityScore)));
  const verificationStatus = needsManualReview ? 'needs_manual_review' : 'accepted_for_review';
  const userMessage =
    verificationStatus === 'needs_manual_review'
      ? 'Uploaded and routed for manual QCYDO staff review. See the screening notes below.'
      : `Document checks passed (${classified.label}). Accepted for authorized QCYDO staff verification.`;

  return {
    accepted: true,
    verificationStatus,
    detectedFormat,
    verifiedMimeType,
    safeFilename,
    fileHash,
    byteSize,
    detectedCategory: classified.label,
    detectionConfidence: classified.confidence,
    qualityScore,
    ocrSummary: redactOcrSummary(extractedText),
    issues,
    flags,
    userMessage,
  };
}

function computeFileHashFromPayload(fileData) {
  const { buffer } = decodeBase64Payload(fileData);
  if (!buffer || buffer.length === 0) return '';
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

module.exports = {
  MAX_DOCUMENT_BYTES,
  validateUploadedDocument,
  computeFileHashFromPayload,
  detectMagicFormat,
  inspectPdfBuffer,
  classifyDocumentText,
  mapExpectedCategoryToFamily,
  checkStudentNameConsistency,
  redactOcrSummary,
};
