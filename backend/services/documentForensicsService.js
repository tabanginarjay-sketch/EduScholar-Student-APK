// backend/services/documentForensicsService.js
// Local structured OCR field extraction, profile comparison, authenticity-risk
// metadata/font forensics, QR code decoding & official-issuer domain validation,
// and PDF digital signature inspection.
// IMPORTANT: All findings are screening indicators for staff review — NEVER
// definitive proof of forgery or authenticity.

let jsQR = null;
try {
  jsQR = require('jsqr');
} catch {
  jsQR = null;
}

const DEFAULT_OFFICIAL_ISSUER_DOMAINS = [
  'quezoncity.gov.ph',
  'qcu.edu.ph',
  'psa.gov.ph',
  'ched.gov.ph',
  'dost.gov.ph',
  'deped.gov.ph',
  'up.edu.ph',
  'upd.edu.ph',
  'pup.edu.ph',
  'ust.edu.ph',
  'feu.edu.ph',
  'ue.edu.ph',
  'admu.edu.ph',
  'ateneo.edu',
  'dlsu.edu.ph',
  'bir.gov.ph',
  'dswd.gov.ph',
];

const SUSPICIOUS_EDITOR_PATTERNS = [
  { name: 'Adobe Photoshop', rx: /adobe\s*photoshop|photoshop/i },
  { name: 'Canva', rx: /\bcanva\b/i },
  { name: 'GIMP', rx: /\bgimp\b/i },
  { name: 'Photopea', rx: /\bphotopea\b/i },
  { name: 'PicsArt', rx: /\bpicsart\b/i },
  { name: 'Snapseed', rx: /\bsnapseed\b/i },
  { name: 'iLovePDF', rx: /\bilovepdf\b/i },
  { name: 'Sejda PDF Editor', rx: /\bsejda\b/i },
  { name: 'PDFescape', rx: /\bpdfescape\b/i },
  { name: 'Paint.NET', rx: /paint\.net/i },
];

function getOfficialIssuerDomains() {
  const extra = String(process.env.OFFICIAL_ISSUER_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_OFFICIAL_ISSUER_DOMAINS, ...extra]));
}

function isOfficialDomain(hostname) {
  const host = String(hostname || '').toLowerCase().trim();
  if (!host) return false;
  return getOfficialIssuerDomains().some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  );
}

/**
 * Extracts structured scholarship-relevant fields from OCR / PDF text without
 * persisting unnecessary raw personal information.
 */
function extractStructuredFields(text, expectedFamily = 'general') {
  const raw = String(text || '');
  const normalized = raw.replace(/\s+/g, ' ').trim();

  // Academic Year (e.g., AY 2026-2027, S.Y. 2025-2026)
  const ayMatch =
    /(?:A\.?Y\.?|S\.?Y\.?|Academic\s+Year|School\s+Year)?\s*(20\d{2})\s*[-–/]\s*(20\d{2})/i.exec(
      normalized
    );
  const academicYear = ayMatch ? `${ayMatch[1]}-${ayMatch[2]}` : null;

  // Semester / Term
  const semMatch =
    /\b((?:1st|2nd|3rd|First|Second|Third)\s+(?:Semester|Sem|Term|Trimester)|Summer\s+(?:Term|Class|Session)?|Midyear)\b/i.exec(
      normalized
    );
  const semester = semMatch ? semMatch[1].trim() : null;

  // School / University / College name
  const schoolMatch =
    /\b((?:Quezon\s+City\s+University|University\s+of\s+the\s+Philippines(?:\s+Diliman)?|Polytechnic\s+University\s+of\s+the\s+Philippines|Ateneo\s+de\s+Manila\s+University|Far\s+Eastern\s+University|University\s+of\s+Santo\s+Tomas|Technological\s+Institute\s+of\s+the\s+Philippines|National\s+University|New\s+Era\s+University|Miriam\s+College|Trinity\s+University\s+of\s+Asia|Our\s+Lady\s+of\s+Fatima\s+University|Bestlink\s+College\s+of\s+the\s+Philippines|[A-Z][A-Za-z0-9&.\s]{2,48}(?:University|College|Institute|High\s+School|Academy)))\b/i.exec(
      raw
    );
  const schoolName = schoolMatch ? schoolMatch[1].replace(/\s+/g, ' ').trim().slice(0, 90) : null;

  // Course / Program / Strand
  const courseMatch =
    /\b((?:Bachelor\s+of\s+(?:Science|Arts|Secondary\s+Education|Elementary\s+Education)\s+in\s+[A-Za-z\s&]{3,55}|BS(?:CS|IT|IS|BA|EE|CE|ME|CpE|N|A|Ed|Psych|Bio|Chem|Math|Arch|HM|TM)|AB\s+[A-Za-z\s]{3,35}|BEEd|BSEd|Senior\s+High\s+School\s*(?:-\s*)?(?:STEM|ABM|HUMSS|GAS|TVL)?))\b/i.exec(
      raw
    );
  const course = courseMatch ? courseMatch[1].replace(/\s+/g, ' ').trim().slice(0, 80) : null;

  // Document reference / control / registry / OR number (prefer explicit Ref/Control/Registry over Student ID)
  const refMatch =
    /(?:Ref(?:erence)?|Control|Registry|Cert(?:ificate)?|O\.?R\.?|Receipt|Document)\s*(?:No\.?|Number|#|:)\s*[:#]?\s*([A-Z0-9-]{4,28})/i.exec(
      raw
    ) ||
    /Student\s+ID\s*(?:No\.?|Number|#|:)\s*[:#]?\s*([A-Z0-9-]{4,28})/i.exec(raw);
  const documentReferenceNumber = refMatch ? refMatch[1].trim() : null;

  // Date of birth presence (masked boolean only — avoids storing unnecessary raw DOB)
  const hasDateOfBirth =
    /(?:Date\s+of\s+Birth|Birth\s*Date|Born\s+on|DOB)\s*[:\-]?\s*(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i.test(
      raw
    );

  // Issue / document date extraction & sanity check
  const datePatterns = [
    /(?:Date\s+Issued|Issued\s+on|Date\s+Printed|Date)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})/i,
    /(?:Date\s+Issued|Issued\s+on|Date\s+Printed|Date)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+20\d{2})/i,
    /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+20\d{2})\b/i,
  ];
  let documentDate = null;
  let parsedDateObj = null;
  for (const rx of datePatterns) {
    const m = rx.exec(raw);
    if (m && m[1]) {
      const candidate = new Date(m[1]);
      if (!Number.isNaN(candidate.getTime())) {
        documentDate = m[1].trim();
        parsedDateObj = candidate;
        break;
      }
    }
  }

  let dateIssue = null;
  if (parsedDateObj) {
    const now = new Date();
    const diffDays = (parsedDateObj.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > 7) {
      dateIssue = {
        code: 'inconsistent_document_date',
        message: `Document date (${documentDate}) appears to be in the future.`,
      };
    } else if (
      ['cor', 'enrollment', 'residency', 'income'].includes(expectedFamily) &&
      diffDays < -365 * 5
    ) {
      dateIssue = {
        code: 'inconsistent_document_date',
        message: `Document date (${documentDate}) appears older than 5 years for a current-term requirement.`,
      };
    }
  }

  // Missing core fields check (only when text was actually extracted)
  const missingFields = [];
  if (normalized.length >= 40) {
    if (['cor', 'enrollment'].includes(expectedFamily)) {
      if (!academicYear) missingFields.push('Academic Year');
      if (!schoolName) missingFields.push('School Name');
    } else if (['transcript', 'report_card'].includes(expectedFamily)) {
      if (!schoolName) missingFields.push('School Name');
    } else if (expectedFamily === 'birth_cert') {
      if (!hasDateOfBirth && !documentReferenceNumber) {
        missingFields.push('Date of Birth or Registry Number');
      }
    }
  }

  return {
    schoolName,
    course,
    academicYear,
    semester,
    documentReferenceNumber,
    documentDate,
    hasDateOfBirth,
    dateIssue,
    missingFields,
  };
}

/**
 * Compares extracted document fields against the authenticated student's profile.
 */
function compareWithStudentProfile(extractedFields, text, studentProfile) {
  const result = {
    schoolChecked: false,
    schoolMatched: null,
    studentIdChecked: false,
    studentIdMatched: null,
  };
  if (!studentProfile || !text || String(text).trim().length < 25) return result;

  const lowerText = String(text).toLowerCase();
  const expectedSchool = String(studentProfile.school || studentProfile.department || '')
    .toLowerCase()
    .trim();
  if (expectedSchool && expectedSchool.length >= 4 && extractedFields?.schoolName) {
    result.schoolChecked = true;
    const extSchool = extractedFields.schoolName.toLowerCase();
    const tokens = expectedSchool
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !['the', 'of', 'and', 'for'].includes(t));
    const hits = tokens.filter((t) => extSchool.includes(t) || lowerText.includes(t)).length;
    result.schoolMatched = tokens.length === 0 ? true : hits >= Math.min(2, tokens.length);
  }

  const expectedSid = String(studentProfile.studentId || studentProfile.student_id || '').trim();
  if (expectedSid && expectedSid.length >= 5) {
    result.studentIdChecked = true;
    result.studentIdMatched = lowerText.includes(expectedSid.toLowerCase());
  }

  return result;
}

/**
 * Inspects PDF and JPEG/PNG binary metadata for manipulation indicators,
 * font inconsistencies, and embedded PDF digital signature dictionaries.
 */
function inspectDocumentForensics(buffer, format, pageCount = 1) {
  const findings = [];
  const metadata = {
    editorSoftware: null,
    modifiedAfterCreation: false,
    distinctFontCount: null,
    digitalSignature: {
      present: false,
      subFilter: null,
      chainValidated: false,
      note: 'No embedded cryptographic PDF signature detected.',
    },
  };

  if (!buffer || buffer.length === 0) {
    return { findings, metadata };
  }

  // Scan latin1 header/metadata text safely (capped at 1.5 MB slice for speed)
  const scanStr = buffer.subarray(0, Math.min(buffer.length, 1_500_000)).toString('latin1');

  if (format === 'pdf') {
    const prodMatch = /\/Producer\s*\(([^)]{1,140})\)/i.exec(scanStr);
    const creatorMatch = /\/Creator\s*\(([^)]{1,140})\)/i.exec(scanStr);
    const softwareMeta = `${prodMatch ? prodMatch[1] : ''} ${creatorMatch ? creatorMatch[1] : ''}`.trim();

    for (const tool of SUSPICIOUS_EDITOR_PATTERNS) {
      if (tool.rx.test(softwareMeta)) {
        metadata.editorSoftware = tool.name;
        findings.push({
          code: 'suspicious_metadata_editor',
          severity: 'warning',
          message: `PDF metadata references editing software (${tool.name}). Flagged for staff review (not proof of forgery).`,
          fixHint: 'Upload the original PDF exported directly from your school portal or registrar if available.',
        });
        break;
      }
    }

    // CreationDate vs ModDate comparison
    const cDate = /\/CreationDate\s*\(D:(\d{8})(\d{4})?/i.exec(scanStr);
    const mDate = /\/ModDate\s*\(D:(\d{8})(\d{4})?/i.exec(scanStr);
    if (cDate && mDate && mDate[1] > cDate[1]) {
      metadata.modifiedAfterCreation = true;
      findings.push({
        code: 'modified_after_creation',
        severity: 'warning',
        message: 'PDF metadata indicates the file was modified on a later date after initial creation.',
        fixHint: 'Authorized staff will verify against original institutional records.',
      });
    }

    // Font inconsistency indicator
    const fontMatches = scanStr.match(/\/BaseFont\s*\/([A-Za-z0-9+_-]{2,64})/g) || [];
    const uniqueFonts = new Set(
      fontMatches.map((f) => f.replace(/^\/BaseFont\s*\//, '').replace(/^[A-Z]{6}\+/, ''))
    );
    metadata.distinctFontCount = uniqueFonts.size;
    if ((pageCount || 1) <= 2 && uniqueFonts.size >= 9) {
      findings.push({
        code: 'suspicious_font_inconsistency',
        severity: 'warning',
        message: `Unusually high number of distinct fonts (${uniqueFonts.size}) detected on a short document. Flagged for manual review.`,
        fixHint: 'Ensure you uploaded an unmodified official copy.',
      });
    }

    // PDF Digital Signature inspection (/Type /Sig, /ByteRange, /SubFilter)
    const hasSigType = /\/Type\s*\/Sig\b/.test(scanStr) || /\/FT\s*\/Sig\b/.test(scanStr);
    const hasByteRange = /\/ByteRange\s*\[/.test(scanStr);
    const subFilterMatch = /\/SubFilter\s*\/([A-Za-z0-9._-]+)/.exec(scanStr);
    if (hasSigType || (hasByteRange && subFilterMatch)) {
      metadata.digitalSignature = {
        present: true,
        subFilter: subFilterMatch ? subFilterMatch[1] : 'unknown',
        chainValidated: false,
        note: 'Embedded PDF digital signature dictionary detected. Cryptographic CA certificate-chain validation requires institutional trust-store integration; routed for staff verification.',
      };
    }
  } else if (format === 'jpeg' || format === 'png') {
    // Check EXIF / XMP / PNG tEXt chunks for editing software
    const metaSlice = buffer.subarray(0, Math.min(buffer.length, 200_000)).toString('latin1');
    for (const tool of SUSPICIOUS_EDITOR_PATTERNS) {
      if (tool.rx.test(metaSlice)) {
        metadata.editorSoftware = tool.name;
        findings.push({
          code: 'possible_image_manipulation',
          severity: 'warning',
          message: `Image metadata references photo-editing software (${tool.name}). Flagged as a review indicator (not proof of forgery).`,
          fixHint: 'Upload an unedited photo or scan directly from the built-in Document Scanner.',
        });
        break;
      }
    }
  }

  return { findings, metadata };
}

/**
 * Decodes QR codes from decoded RGBA image pixels (via jsqr) or extracts
 * verification URLs from PDF text, then validates the destination domain
 * against official issuing institution domains.
 * NEVER treats a QR code as proof of authenticity on its own.
 */
function inspectDocumentQrCode({ rgba = null, width = 0, height = 0, extractedText = '' } = {}) {
  let rawQrData = null;

  if (jsQR && rgba && width > 0 && height > 0) {
    try {
      const clamped = rgba instanceof Uint8ClampedArray ? rgba : new Uint8ClampedArray(rgba);
      const decoded = jsQR(clamped, width, height, { inversionAttempts: 'dontInvert' });
      if (decoded && decoded.data) {
        rawQrData = String(decoded.data).trim();
      }
    } catch {
      rawQrData = null;
    }
  }

  // Fallback: look for verification URLs embedded in PDF text
  if (!rawQrData && extractedText) {
    const urlMatch = /https?:\/\/[^\s)>"']{6,200}/i.exec(extractedText);
    if (urlMatch) {
      rawQrData = urlMatch[0].trim();
    }
  }

  if (!rawQrData) {
    return {
      found: false,
      url: null,
      referenceCode: null,
      issuerDomain: null,
      issuerDomainVerified: false,
      status: 'none',
      note: 'No QR code or verification URL detected.',
      finding: null,
    };
  }

  let parsedUrl = null;
  try {
    if (/^https?:\/\//i.test(rawQrData)) {
      parsedUrl = new URL(rawQrData);
    }
  } catch {
    parsedUrl = null;
  }

  if (parsedUrl) {
    const domainVerified = isOfficialDomain(parsedUrl.hostname);
    return {
      found: true,
      url: parsedUrl.origin + parsedUrl.pathname,
      referenceCode: parsedUrl.searchParams.get('ref') || parsedUrl.searchParams.get('id') || null,
      issuerDomain: parsedUrl.hostname,
      issuerDomainVerified: domainVerified,
      status: domainVerified ? 'official_domain_unconfirmed' : 'unverified_external_domain',
      note: domainVerified
        ? `QR points to recognized official domain (${parsedUrl.hostname}). Live institutional verification API is not configured; staff confirmation required.`
        : `QR points to an unrecognized external domain (${parsedUrl.hostname}). Cannot be treated as proof of authenticity.`,
      finding: domainVerified
        ? null
        : {
            code: 'unverified_qr_issuer',
            severity: 'warning',
            message: `Document QR code points to an unrecognized external domain (${parsedUrl.hostname}). Flagged for staff review.`,
            fixHint: 'Authorized staff will verify the document directly with the issuing institution.',
          },
    };
  }

  // Non-URL reference code inside QR
  return {
    found: true,
    url: null,
    referenceCode: rawQrData.slice(0, 64),
    issuerDomain: null,
    issuerDomainVerified: false,
    status: 'reference_code_only',
    note: 'QR contains a reference string without an official issuer URL; requires staff verification.',
    finding: null,
  };
}

module.exports = {
  extractStructuredFields,
  compareWithStudentProfile,
  inspectDocumentForensics,
  inspectDocumentQrCode,
  isOfficialDomain,
};
