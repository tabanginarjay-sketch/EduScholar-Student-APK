import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const {
  validateUploadedDocument,
  validateUploadedDocumentAsync,
} = require('../../services/documentValidationService');
const {
  inspectDocumentQrCode,
} = require('../../services/documentForensicsService');
const {
  encryptSensitiveText,
  decryptSensitiveText,
} = require('../../utils/fieldCrypto');
const documentModel = require('../../models/documentModel');
const auditLogModel = require('../../models/auditLogModel');
const documentController = require('../../controllers/documentController');

function makePdf({
  text = 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nStudent Name: Juan Dela Cruz\nStudent ID: 2026-0001\nAcademic Year: 2026-2027\n1st Semester\nRef No: QCU-2026-8841\nDate Issued: 2026-08-15\nOffice of the Registrar',
  extraDict = '',
  pages = 1,
} = {}) {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const streamBuf = zlib.deflateSync(Buffer.from(`BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`, 'latin1'));
  const pageObjs = Array.from({ length: pages }, (_, i) =>
    `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${3 + pages} 0 R >>\nendobj\n`
  ).join('');
  const header = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R ${extraDict} >>\nendobj\n2 0 obj\n<< /Type /Pages /Count ${pages} >>\nendobj\n${pageObjs}${3 + pages} 0 obj\n<< /Length ${streamBuf.length} /Filter /FlateDecode >>\nstream\n`;
  const footer = '\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
  const buf = Buffer.concat([Buffer.from(header, 'latin1'), streamBuf, Buffer.from(footer, 'latin1')]);
  return `data:application/pdf;base64,${buf.toString('base64')}`;
}

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(p) { this.body = p; return this; },
  };
}

describe('AI-Powered Document Verification: OCR Fields, Forensics, QR/Signatures, HEIC & Encryption', () => {
  it('1. extracts structured OCR fields & compares against student profile cleanly', () => {
    const res = validateUploadedDocument({
      fileData: makePdf(),
      fileName: 'QCU_COR_2026.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
      studentProfile: {
        id: 10,
        name: 'Juan Dela Cruz',
        school: 'Quezon City University',
        studentId: '2026-0001',
      },
    });

    expect(res.accepted).toBe(true);
    expect(res.reviewBucket).toBe('NEEDS REVIEW');
    expect(res.extractedFields.schoolName).toMatch(/Quezon City University/i);
    expect(res.extractedFields.academicYear).toBe('2026-2027');
    expect(res.extractedFields.semester).toMatch(/1st Semester/i);
    expect(res.extractedFields.documentReferenceNumber).toBe('QCU-2026-8841');
    expect(res.profileComparison.schoolMatched).toBe(true);
    expect(res.profileComparison.studentIdMatched).toBe(true);
  });

  it('2. flags suspicious PDF editor metadata, post-creation modification, mixed fonts & future date as review indicators', () => {
    const fonts = Array.from({ length: 10 }, (_, i) => `/BaseFont /CustomFont${i}`).join(' ');
    const suspiciousPdf = makePdf({
      text: 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nStudent Name: Juan Dela Cruz\nAcademic Year: 2026-2027\nDate Issued: 2030-09-01\nOffice of the Registrar',
      extraDict: `/Producer (Adobe Photoshop CC) /CreationDate (D:202601011200) /ModDate (D:202612051200) ${fonts}`,
    });

    const res = validateUploadedDocument({
      fileData: suspiciousPdf,
      fileName: 'Edited_COR.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
      studentProfile: { name: 'Juan Dela Cruz', school: 'Quezon City University' },
    });

    expect(res.accepted).toBe(true);
    expect(res.verificationStatus).toBe('needs_manual_review');
    expect(res.issues.some((i) => i.code === 'suspicious_metadata_editor')).toBe(true);
    expect(res.issues.some((i) => i.code === 'modified_after_creation')).toBe(true);
    expect(res.issues.some((i) => i.code === 'suspicious_font_inconsistency')).toBe(true);
    expect(res.issues.some((i) => i.code === 'inconsistent_document_date')).toBe(true);
  });

  it('3. detects embedded PDF digital signatures honestly without fabricating VERIFIED status', () => {
    const signedPdf = makePdf({
      extraDict: '/Type /Sig /ByteRange [0 100 200 300] /SubFilter /adbe.pkcs7.detached',
    });

    const res = validateUploadedDocument({
      fileData: signedPdf,
      fileName: 'Signed_COR.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
      studentProfile: { name: 'Juan Dela Cruz' },
    });

    expect(res.forensics.digitalSignature.present).toBe(true);
    expect(res.forensics.digitalSignature.subFilter).toBe('adbe.pkcs7.detached');
    expect(res.forensics.digitalSignature.chainValidated).toBe(false);
    expect(res.verificationStatus).not.toBe('verified');
  });

  it('4. validates QR verification URLs against official issuer allowlist and flags unknown external domains', () => {
    const officialQr = inspectDocumentQrCode({
      extractedText: 'Verify online at https://registrar.qcu.edu.ph/verify?ref=QCU-8841',
    });
    expect(officialQr.found).toBe(true);
    expect(officialQr.issuerDomainVerified).toBe(true);
    expect(officialQr.status).toBe('official_domain_unconfirmed');
    expect(officialQr.finding).toBeNull();

    const fakeQr = inspectDocumentQrCode({
      extractedText: 'Verify online at https://fake-certs.example.com/ok',
    });
    expect(fakeQr.found).toBe(true);
    expect(fakeQr.issuerDomainVerified).toBe(false);
    expect(fakeQr.finding?.code).toBe('unverified_qr_issuer');
  });

  it('5. detects unconverted raw HEIC files and rejects oversized (>10 MB) files cleanly', () => {
    const heicBuf = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from('ftypheic', 'ascii'),
      Buffer.alloc(128, 0x00),
    ]);
    const heicRes = validateUploadedDocument({
      fileData: `data:image/heic;base64,${heicBuf.toString('base64')}`,
      fileName: 'IMG_001.heic',
      declaredMimeType: 'image/heic',
      expectedCategory: 'Valid School ID / Resident ID',
    });
    expect(heicRes.accepted).toBe(false);
    expect(heicRes.issues.some((i) => i.code === 'heic_conversion_needed')).toBe(true);

    const bigBuf = Buffer.alloc(10 * 1024 * 1024 + 512, 0x41);
    const bigRes = validateUploadedDocument({
      fileData: `data:application/pdf;base64,${bigBuf.toString('base64')}`,
      fileName: 'Huge_File.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
    });
    expect(bigRes.accepted).toBe(false);
    expect(bigRes.issues.some((i) => i.code === 'file_too_large')).toBe(true);
  });

  it('6. handles external Vision/OCR API failures gracefully without crashing', async () => {
    const res = await validateUploadedDocumentAsync({
      fileData: makePdf(),
      fileName: 'COR_Fallback.pdf',
      declaredMimeType: 'application/pdf',
      expectedCategory: 'Certificate of Registration (COR)',
      studentProfile: { name: 'Juan Dela Cruz' },
      visionAnalyzer: async () => {
        throw new Error('Simulated Vision API 503 timeout');
      },
    });
    expect(res.accepted).toBe(true);
    expect(res.detectedCategory).toMatch(/Certificate of Registration/i);
  });

  it('7. supports manual document category reclassification with RBAC and audit trail', async () => {
    vi.restoreAllMocks();
    vi.spyOn(documentModel, 'ensureDocumentFeedbackColumns').mockResolvedValue();
    vi.spyOn(documentModel, 'findById').mockResolvedValue({
      id: 77,
      user_id: 10,
      category: 'Supporting Document',
      status: 'pending',
    });
    vi.spyOn(documentModel, 'updateCategory').mockResolvedValue({
      id: 77,
      user_id: 10,
      category: 'Certificate of Registration (COR)',
      status: 'pending',
      verification_status: 'needs_manual_review',
    });
    vi.spyOn(auditLogModel, 'recordAuditLog').mockResolvedValue();

    // Cross-student blocked
    const forbiddenRes = createMockRes();
    await documentController.updateDocumentCategory(
      { params: { id: '77' }, user: { id: 99, role: 'student' }, body: { category: 'Certificate of Registration (COR)' }, headers: {} },
      forbiddenRes
    );
    expect(forbiddenRes.statusCode).toBe(403);

    // Owner updates category cleanly
    const okRes = createMockRes();
    await documentController.updateDocumentCategory(
      { params: { id: '77' }, user: { id: 10, role: 'student', email: 'juan@qc.edu.ph' }, body: { category: 'Certificate of Registration (COR)' }, headers: {} },
      okRes
    );
    expect(okRes.statusCode).toBe(200);
    expect(okRes.body.document.category).toBe('Certificate of Registration (COR)');
    expect(okRes.body.document.verification_status).toBe('needs_manual_review');
    expect(auditLogModel.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DOCUMENT_CATEGORY_UPDATED', entityId: '77' })
    );
  });

  it('8. encrypts and decrypts sensitive document payloads cleanly with AES-256-GCM when DOCUMENT_ENCRYPTION_KEY is set', () => {
    const prevKey = process.env.DOCUMENT_ENCRYPTION_KEY;
    process.env.DOCUMENT_ENCRYPTION_KEY = 'eduscholar-test-encryption-key-2026';
    try {
      const sample = 'data:application/pdf;base64,JVBERi0xLjQK';
      const encrypted = encryptSensitiveText(sample);
      expect(encrypted).toMatch(/^enc:v1:/);
      expect(encrypted).not.toContain('JVBERi0xLjQK');
      expect(decryptSensitiveText(encrypted)).toBe(sample);
    } finally {
      if (prevKey === undefined) delete process.env.DOCUMENT_ENCRYPTION_KEY;
      else process.env.DOCUMENT_ENCRYPTION_KEY = prevKey;
    }
  });
});
