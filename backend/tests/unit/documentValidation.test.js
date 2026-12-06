import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const {
  validateUploadedDocument,
  detectMagicFormat,
  inspectPdfBuffer,
  computeFileHashFromPayload,
} = require('../../services/documentValidationService');

// ---------------------------------------------------------------------------
// Synthetic Binary Generators (100% synthetic test fixtures, zero real PII)
// ---------------------------------------------------------------------------

function makeSyntheticPdf({
  text = 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nStudent Name: Juan Dela Cruz\nEnrolled Units: 21\nAcademic Year 2026-2027 First Semester\nOffice of the Registrar',
  pages = 1,
  compressStream = true,
  corrupt = false,
  maliciousToken = '',
} = {}) {
  const escaped = String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
  const contentStreamStr = text ? `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET` : '';
  const streamBuf = compressStream
    ? zlib.deflateSync(Buffer.from(contentStreamStr, 'latin1'))
    : Buffer.from(contentStreamStr, 'latin1');

  const pageObjs = [];
  for (let i = 0; i < pages; i++) {
    pageObjs.push(
      `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${3 + pages} 0 R >>\nendobj\n`
    );
  }

  const header = '%PDF-1.4\n';
  const catalog = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R ${maliciousToken} >>\nendobj\n`;
  const pagesDict = `2 0 obj\n<< /Type /Pages /Count ${pages} >>\nendobj\n`;
  const streamHeader = `${3 + pages} 0 obj\n<< /Length ${streamBuf.length}${
    compressStream ? ' /Filter /FlateDecode' : ''
  } >>\nstream\n`;
  const streamFooter = '\nendstream\nendobj\n';
  const trailer = corrupt ? '' : 'trailer\n<< /Root 1 0 R >>\n%%EOF\n';

  const buf = Buffer.concat([
    Buffer.from(header + catalog + pagesDict + pageObjs.join('') + streamHeader, 'latin1'),
    streamBuf,
    Buffer.from(streamFooter + trailer, 'latin1'),
  ]);
  return `data:application/pdf;base64,${buf.toString('base64')}`;
}

function makeSyntheticJpeg(width = 1200, height = 1600, extraText = '') {
  // Minimal valid JPEG SOI + APP0 + SOF0 (with width/height) + payload padding + EOI
  const sof0 = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
  ]);
  const comment = extraText
    ? Buffer.concat([
        Buffer.from([0xff, 0xfe]),
        Buffer.from([(extraText.length + 2) >> 8, (extraText.length + 2) & 0xff]),
        Buffer.from(extraText, 'latin1'),
      ])
    : Buffer.alloc(0);
  const padding = Buffer.alloc(24 * 1024, 0x42);
  const buf = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    Buffer.from('JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00', 'latin1'),
    sof0,
    comment,
    padding,
    Buffer.from([0xff, 0xd9]),
  ]);
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

function makeSyntheticPng(width = 1100, height = 1400) {
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write('IHDR', 4, 'ascii');
  ihdr.writeUInt32BE(width, 8);
  ihdr.writeUInt32BE(height, 12);
  ihdr[16] = 8; // bit depth
  ihdr[17] = 2; // RGB
  const idatPayload = Buffer.alloc(24 * 1024, 0x33);
  const iend = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  const buf = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ihdr,
    idatPayload,
    iend,
  ]);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

const GOOD_QUALITY = {
  width: 1200,
  height: 1600,
  blurScore: 88.4,
  brightness: 162,
  contrastStd: 48.2,
  blankRatio: 0.12,
  aspectRatio: 0.75,
};

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

// ---------------------------------------------------------------------------
// 1–13: Core Validation, Classification, Quality & Screening Engine Tests
// ---------------------------------------------------------------------------

describe('Document Validation, Recognition & Screening Service', () => {
  it('1. accepts a valid COR PDF with matching student name as accepted_for_review', () => {
    const pdf = makeSyntheticPdf({
      text: 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nStudent Name: Juan Dela Cruz\nEnrolled Units: 21\nAcademic Year 2026-2027\nOffice of the Registrar',
    });
    const res = validateUploadedDocument({
      fileData: pdf,
      fileName: 'COR_2026_1stSem.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
      studentProfile: { name: 'Juan Dela Cruz' },
    });

    expect(res.accepted).toBe(true);
    expect(res.verificationStatus).toBe('accepted_for_review');
    expect(res.verifiedMimeType).toBe('application/pdf');
    expect(res.detectedCategory).toMatch(/Certificate of Registration/i);
    expect(res.flags.nameMatched).toBe(true);
    expect(res.safeFilename).toMatch(/^doc_[a-z0-9_]+\.pdf$/i);
    expect(res.fileHash).toHaveLength(64);
  });

  it('2. accepts valid JPEG and valid PNG document images with clean quality metrics', () => {
    const jpeg = makeSyntheticJpeg(1200, 1600);
    const jpegRes = validateUploadedDocument({
      fileData: jpeg,
      fileName: 'QCitizen_School_ID.jpg',
      declaredMimeType: 'image/jpeg',
      expectedCategory: 'Valid School ID / Resident ID',
      clientQuality: GOOD_QUALITY,
    });
    expect(jpegRes.accepted).toBe(true);
    expect(jpegRes.verifiedMimeType).toBe('image/jpeg');
    expect(jpegRes.flags.dimensions).toEqual({ width: 1200, height: 1600 });

    const png = makeSyntheticPng(1100, 1400);
    const pngRes = validateUploadedDocument({
      fileData: png,
      fileName: 'Barangay_Residency_Cert.png',
      declaredMimeType: 'image/png',
      expectedCategory: 'Barangay Certificate of Residency',
      clientQuality: GOOD_QUALITY,
    });
    expect(pngRes.accepted).toBe(true);
    expect(pngRes.verifiedMimeType).toBe('image/png');
    expect(pngRes.flags.dimensions).toEqual({ width: 1100, height: 1400 });
  });

  it('3. rejects a random personal photo uploaded as Certificate of Registration (COR)', () => {
    const selfieJpeg = makeSyntheticJpeg(1200, 1600);
    const res = validateUploadedDocument({
      fileData: selfieJpeg,
      fileName: 'beach_vacation_selfie.jpg',
      declaredMimeType: 'image/jpeg',
      expectedCategory: 'Certificate of Registration (COR)',
      clientQuality: GOOD_QUALITY,
    });

    expect(res.accepted).toBe(false);
    expect(res.verificationStatus).toBe('rejected');
    expect(res.issues.some((i) => i.code === 'wrong_document_unrelated')).toBe(true);
  });

  it('4. rejects a meme uploaded as a scholarship document', () => {
    const memePng = makeSyntheticPng(1080, 1080);
    const res = validateUploadedDocument({
      fileData: memePng,
      fileName: 'funny_cat_meme_lol.png',
      declaredMimeType: 'image/png',
      expectedCategory: 'Proof of Income / Indigency',
      clientQuality: GOOD_QUALITY,
    });

    expect(res.accepted).toBe(false);
    expect(res.verificationStatus).toBe('rejected');
    expect(res.issues.some((i) => i.code === 'wrong_document_unrelated')).toBe(true);
  });

  it('5. rejects incorrect file extensions (JPEG bytes named .pdf and PDF bytes named .jpg)', () => {
    const jpegAsPdf = validateUploadedDocument({
      fileData: makeSyntheticJpeg(1200, 1600),
      fileName: 'Fake_COR.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
    });
    expect(jpegAsPdf.accepted).toBe(false);
    expect(jpegAsPdf.issues.some((i) => i.code === 'extension_mismatch')).toBe(true);

    const pdfAsJpg = validateUploadedDocument({
      fileData: makeSyntheticPdf(),
      fileName: 'Fake_ID.jpg',
      declaredMimeType: 'image/jpeg',
      expectedCategory: 'Valid School ID / Resident ID',
    });
    expect(pdfAsJpg.accepted).toBe(false);
    expect(pdfAsJpg.issues.some((i) => i.code === 'extension_mismatch')).toBe(true);
  });

  it('6. rejects corrupted PDFs and malicious PDFs containing active JavaScript', () => {
    const corrupted = validateUploadedDocument({
      fileData: makeSyntheticPdf({ corrupt: true }),
      fileName: 'Corrupted_COR.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
    });
    expect(corrupted.accepted).toBe(false);
    expect(corrupted.issues.some((i) => i.code === 'corrupted_pdf')).toBe(true);

    const malicious = validateUploadedDocument({
      fileData: makeSyntheticPdf({ maliciousToken: '/OpenAction << /S /JavaScript /JS (app.alert(1)) >>' }),
      fileName: 'Malicious_COR.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
    });
    expect(malicious.accepted).toBe(false);
    expect(malicious.issues.some((i) => i.code === 'unsafe_embedded_content')).toBe(true);
  });

  it('7. rejects empty files', () => {
    const res = validateUploadedDocument({
      fileData: 'data:application/pdf;base64,',
      fileName: 'Empty_COR.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
    });
    expect(res.accepted).toBe(false);
    expect(res.issues.some((i) => i.code === 'empty_file')).toBe(true);
  });

  it('8. rejects unsupported file types (GIF, executable MZ binary, HTML script)', () => {
    const gifBuf = Buffer.concat([Buffer.from('GIF89a', 'ascii'), Buffer.alloc(300, 0x11)]);
    const gifRes = validateUploadedDocument({
      fileData: `data:image/gif;base64,${gifBuf.toString('base64')}`,
      fileName: 'animated.gif',
      declaredMimeType: 'image/gif',
      expectedCategory: 'Supporting Document',
    });
    expect(gifRes.accepted).toBe(false);
    expect(gifRes.issues.some((i) => i.code === 'unsupported_file_type')).toBe(true);

    const exeBuf = Buffer.concat([Buffer.from('MZ\x90\x00', 'latin1'), Buffer.alloc(300, 0x00)]);
    const exeRes = validateUploadedDocument({
      fileData: `data:application/octet-stream;base64,${exeBuf.toString('base64')}`,
      fileName: 'payload.exe',
      declaredMimeType: 'application/octet-stream',
      expectedCategory: 'Supporting Document',
    });
    expect(exeRes.accepted).toBe(false);
    expect(exeRes.issues.some((i) => i.code === 'unsupported_file_type')).toBe(true);
    expect(detectMagicFormat(exeBuf)).toBeNull();
  });

  it('9. rejects severely blurry document images with actionable fix hints', () => {
    const res = validateUploadedDocument({
      fileData: makeSyntheticJpeg(1200, 1600),
      fileName: 'Blurry_ID.jpg',
      declaredMimeType: 'image/jpeg',
      expectedCategory: 'Valid School ID / Resident ID',
      clientQuality: {
        ...GOOD_QUALITY,
        blurScore: 4.5,
      },
    });
    expect(res.accepted).toBe(false);
    expect(res.issues.some((i) => i.code === 'blurry_document')).toBe(true);
  });

  it('10. rejects blank document uploads (blank PDF and blank PNG)', () => {
    const blankPdf = validateUploadedDocument({
      fileData: makeSyntheticPdf({ text: '', compressStream: false }),
      fileName: 'Blank_Document.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
    });
    expect(blankPdf.accepted).toBe(false);
    expect(blankPdf.issues.some((i) => i.code === 'blank_document')).toBe(true);

    const blankPng = validateUploadedDocument({
      fileData: makeSyntheticPng(1100, 1400),
      fileName: 'Blank_Scan.png',
      declaredMimeType: 'image/png',
      expectedCategory: 'Barangay Certificate of Residency',
      clientQuality: {
        ...GOOD_QUALITY,
        blankRatio: 0.995,
        contrastStd: 1.2,
      },
    });
    expect(blankPng.accepted).toBe(false);
    expect(blankPng.issues.some((i) => i.code === 'blank_document')).toBe(true);
  });

  it('11. supports and counts multi-page PDF documents cleanly', () => {
    const multiPagePdf = makeSyntheticPdf({
      pages: 3,
      text: 'QUEZON CITY UNIVERSITY\nOFFICIAL TRANSCRIPT OF RECORDS (TOR)\nCertificate of Grades (COG)\nStudent Name: Juan Dela Cruz\nGeneral Weighted Average (GWA): 1.45\nRegistrar Certified',
    });
    const rawBuf = Buffer.from(multiPagePdf.split(',')[1], 'base64');
    expect(inspectPdfBuffer(rawBuf).pageCount).toBe(3);

    const res = validateUploadedDocument({
      fileData: multiPagePdf,
      fileName: 'Official_TOR_3Pages.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Grades (COG) / Transcript',
      studentProfile: { name: 'Juan Dela Cruz' },
    });
    expect(res.accepted).toBe(true);
    expect(res.flags.pageCount).toBe(3);
    expect(res.verificationStatus).toBe('accepted_for_review');
  });

  it('12. flags mismatched student name for manual staff review without auto-verifying', () => {
    const wrongNamePdf = makeSyntheticPdf({
      text: 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nStudent Name: Maria Clara Santos\nEnrolled Units: 18\nRegistrar',
    });
    const res = validateUploadedDocument({
      fileData: wrongNamePdf,
      fileName: 'COR_Maria.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
      studentProfile: { name: 'Juan Dela Cruz' },
    });

    expect(res.accepted).toBe(true);
    expect(res.verificationStatus).toBe('needs_manual_review');
    expect(res.flags.nameConsistencyChecked).toBe(true);
    expect(res.flags.nameMatched).toBe(false);
    expect(res.issues.some((i) => i.code === 'student_name_mismatch')).toBe(true);
  });

  it('13. flags duplicate document SHA-256 hash for manual review', () => {
    const pdf = makeSyntheticPdf();
    const hash = computeFileHashFromPayload(pdf);
    expect(hash).toHaveLength(64);

    const res = validateUploadedDocument({
      fileData: pdf,
      fileName: 'COR_Duplicate.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
      studentProfile: { name: 'Juan Dela Cruz' },
      existingHashMatch: {
        id: 77,
        user_id: 10,
        name: 'COR_Original.pdf',
        category: 'Certificate of Registration (COR)',
      },
    });

    expect(res.accepted).toBe(true);
    expect(res.verificationStatus).toBe('needs_manual_review');
    expect(res.flags.duplicateOfId).toBe(77);
    expect(res.issues.some((i) => i.code === 'duplicate_document')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 14–16: Controller Security, Staff Audit & Resubmission Workflow Tests
// ---------------------------------------------------------------------------

describe('Document Controller Access Control, Staff Verification & Resubmission', () => {
  const documentModel = require('../../models/documentModel');
  const auditLogModel = require('../../models/auditLogModel');
  const pushService = require('../../services/pushNotificationService');
  const { pool } = require('../../config/db');
  const documentController = require('../../controllers/documentController');

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(documentModel, 'ensureDocumentFeedbackColumns').mockResolvedValue();
    vi.spyOn(auditLogModel, 'recordAuditLog').mockResolvedValue();
    vi.spyOn(pushService, 'sendPushToUser').mockResolvedValue({ sent: 0 });
  });

  it('14. blocks cross-student unauthorized file and history access with HTTP 403', async () => {
    vi.spyOn(documentModel, 'findById').mockResolvedValue({
      id: 42,
      user_id: 101,
      name: 'StudentA_COR.pdf',
      status: 'pending',
    });

    const reqDoc = {
      params: { id: '42' },
      user: { id: 202, role: 'student', email: 'studentb@qc.edu.ph' },
    };
    const resDoc = createMockRes();
    await documentController.getDocumentById(reqDoc, resDoc);
    expect(resDoc.statusCode).toBe(403);

    const resHist = createMockRes();
    await documentController.getDocumentHistory(reqDoc, resHist);
    expect(resHist.statusCode).toBe(403);
  });

  it('15. enforces staff-only document approval & rejection with audit trail and reviewer identity', async () => {
    const existingDoc = {
      id: 55,
      user_id: 101,
      name: 'COR_2026.pdf',
      category: 'Certificate of Registration (COR)',
      status: 'pending',
    };
    vi.spyOn(documentModel, 'findById').mockResolvedValue(existingDoc);
    const updateSpy = vi
      .spyOn(documentModel, 'updateReviewFeedback')
      .mockImplementation(async (id, payload) => ({
        ...existingDoc,
        status: payload.status,
        verification_status: payload.status === 'verified' ? 'verified' : 'rejected',
        reviewer_feedback: payload.reviewerFeedback,
        reviewed_by: payload.reviewedBy,
        reviewer_name: payload.reviewerName,
        reviewed_at: '2026-12-06T12:00:00Z',
      }));
    vi.spyOn(pool, 'query').mockResolvedValue({ rows: [{ id: 901 }] });

    // Student cannot verify
    const studentRes = createMockRes();
    await documentController.reviewDocumentFeedback(
      {
        params: { id: '55' },
        user: { id: 101, role: 'student' },
        body: { status: 'verified' },
        headers: {},
      },
      studentRes
    );
    expect(studentRes.statusCode).toBe(403);

    // Authorized staff approves
    const approveRes = createMockRes();
    await documentController.reviewDocumentFeedback(
      {
        params: { id: '55' },
        user: { id: 7, role: 'admin', name: 'QCYDO Evaluator', email: 'evaluator@qcydo.gov.ph' },
        body: { status: 'verified', reviewerFeedback: 'Verified against registrar copy.' },
        headers: {},
      },
      approveRes
    );
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.document.status).toBe('verified');
    expect(approveRes.body.document.reviewer_name).toBe('QCYDO Evaluator');
    expect(updateSpy).toHaveBeenCalledWith(
      55,
      expect.objectContaining({ status: 'verified', reviewedBy: 7, reviewerName: 'QCYDO Evaluator' })
    );

    // Authorized staff rejects with required rationale
    const rejectRes = createMockRes();
    await documentController.reviewDocumentFeedback(
      {
        params: { id: '55' },
        user: { id: 7, role: 'admin', name: 'QCYDO Evaluator', email: 'evaluator@qcydo.gov.ph' },
        body: { status: 'rejected', reviewerFeedback: 'Missing registrar dry seal.' },
        headers: {},
      },
      rejectRes
    );
    expect(rejectRes.statusCode).toBe(200);
    expect(rejectRes.body.document.status).toBe('rejected');
    expect(auditLogModel.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DOCUMENT_REJECTED', entityId: '55' })
    );
  });

  it('16. validates document replacement/resubmission (rejects bad file 422, accepts valid file 201)', async () => {
    const originalDoc = {
      id: 88,
      user_id: 101,
      application_id: 12,
      name: 'Old_COR.pdf',
      category: 'Certificate of Registration (COR)',
      status: 'rejected',
    };
    vi.spyOn(documentModel, 'findById').mockResolvedValue(originalDoc);
    vi.spyOn(documentModel, 'findDuplicateByHash').mockResolvedValue(null);
    vi.spyOn(pool, 'query').mockResolvedValue({
      rows: [{ name: 'Juan Dela Cruz', student_id: '2026-0001' }],
    });
    const createSpy = vi
      .spyOn(documentModel, 'create')
      .mockImplementation(async (data) => ({ id: 89, ...data }));

    // Bad replacement (meme PNG for COR) -> HTTP 422
    const badRes = createMockRes();
    await documentController.resubmitVaultDocument(
      {
        params: { id: '88' },
        user: { id: 101, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
        body: {
          name: 'funny_meme.png',
          mimeType: 'image/png',
          fileData: makeSyntheticPng(1000, 1000),
          clientQuality: GOOD_QUALITY,
        },
        headers: {},
      },
      badRes
    );
    expect(badRes.statusCode).toBe(422);
    expect(badRes.body.success).toBe(false);
    expect(createSpy).not.toHaveBeenCalled();

    // Valid replacement COR PDF -> HTTP 201 linked via resubmission_of_id
    const goodRes = createMockRes();
    await documentController.resubmitVaultDocument(
      {
        params: { id: '88' },
        user: { id: 101, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
        body: {
          name: 'Corrected_COR_2026.pdf',
          mimeType: 'application/pdf',
          fileData: makeSyntheticPdf(),
        },
        headers: {},
      },
      goodRes
    );
    expect(goodRes.statusCode).toBe(201);
    expect(goodRes.body.success).toBe(true);
    expect(goodRes.body.replacedDocumentId).toBe(88);
    expect(goodRes.body.document.resubmission_of_id).toBe(88);
    expect(goodRes.body.document.status).toBe('pending');
    expect(goodRes.body.document.verification_status).toBe('accepted_for_review');
  });
});
