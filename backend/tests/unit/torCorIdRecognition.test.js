import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const jpeg = require('jpeg-js');
const { PNG } = require('pngjs');
const documentModel = require('../../models/documentModel');
const auditLogModel = require('../../models/auditLogModel');
const { pool } = require('../../config/db');
const documentController = require('../../controllers/documentController');

function setPx(rgba, w, x, y, r, g, b) {
  const i = (y * w + x) * 4;
  rgba[i] = r;
  rgba[i + 1] = g;
  rgba[i + 2] = b;
  rgba[i + 3] = 255;
}

function makeTextPdf({ text = '', pages = 1, encrypted = false } = {}) {
  const escaped = String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const streamBuf = text
    ? zlib.deflateSync(Buffer.from(`BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`, 'latin1'))
    : Buffer.alloc(0);
  const pageObjs = Array.from({ length: pages }, (_, i) =>
    `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${3 + pages} 0 R >>\nendobj\n`
  ).join('');
  const encTag = encrypted ? '/Encrypt 99 0 R' : '';
  const header = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count ${pages} >>\nendobj\n${pageObjs}${3 + pages} 0 obj\n<< /Length ${streamBuf.length}${text ? ' /Filter /FlateDecode' : ''} >>\nstream\n`;
  const footer = `\nendstream\nendobj\ntrailer\n<< /Root 1 0 R ${encTag} >>\n%%EOF\n`;
  const buf = Buffer.concat([Buffer.from(header, 'latin1'), streamBuf, Buffer.from(footer, 'latin1')]);
  return `data:application/pdf;base64,${buf.toString('base64')}`;
}

function makePrintedDocJpegBuffer(w = 800, h = 1000) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 250, g = 250, b = 250;
      const rowMod = y % 40;
      if (y >= 80 && y <= h - 80 && rowMod >= 10 && rowMod <= 22 && x >= 70 && x <= w - 70) {
        if (((x - 70) % 9) < 4 && ((x - 70) % 64) < 52) {
          r = 18; g = 20; b = 24;
        }
      }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return Buffer.from(jpeg.encode({ data: rgba, width: w, height: h }, 90).data);
}

/** Wraps an embedded JPEG buffer inside a real scanned-image PDF (/Subtype /Image /Filter /DCTDecode) */
function makeScannedImagePdf(jpegBuf) {
  const header = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n4 0 obj\n<< /Type /XObject /Subtype /Image /Width 800 /Height 1000 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuf.length} >>\nstream\n`;
  const footer = '\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
  const buf = Buffer.concat([Buffer.from(header, 'latin1'), jpegBuf, Buffer.from(footer, 'latin1')]);
  return `data:application/pdf;base64,${buf.toString('base64')}`;
}

/** Injects an EXIF APP1 Orientation=6 (90° CW) segment into a valid JPEG buffer */
function injectExifOrientation6(jpegBuf) {
  const tiff = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // little-endian TIFF header
    0x01, 0x00, // 1 IFD entry
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, // Orientation = 6
    0x00, 0x00, 0x00, 0x00,
  ]);
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), tiff]);
  const app1 = Buffer.concat([
    Buffer.from([0xff, 0xe1, ((payload.length + 2) >> 8) & 0xff, (payload.length + 2) & 0xff]),
    payload,
  ]);
  return Buffer.concat([jpegBuf.subarray(0, 2), app1, jpegBuf.subarray(2)]);
}

function makeSchoolIdJpegBuffer(w = 800, h = 500) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 248, g = 250, b = 252;
      if (y < 72) { r = 18; g = 48; b = 112; }
      const isBand = y >= 110 && y <= 430 && (y % 48) >= 12 && (y % 48) <= 26;
      if (isBand && x >= 240 && x <= 740 && ((x - 240) % 10) < 5 && ((x - 240) % 60) < 48) {
        r = 20; g = 22; b = 26;
      }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return Buffer.from(jpeg.encode({ data: rgba, width: w, height: h }, 92).data);
}

function makeAppleJpegBuffer(w = 600, h = 428) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 255, g = 255, b = 255;
      const dx = (x - w * 0.5) / (w * 0.24);
      const dy = (y - h * 0.54) / (h * 0.34);
      if (dx * dx + dy * dy <= 1.0) { r = 220; g = 28; b = 24; }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return Buffer.from(jpeg.encode({ data: rgba, width: w, height: h }, 85).data);
}

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(p) { this.body = p; return this; },
  };
}

describe('Complete TOR, COR & School ID Document Recognition Suite (18 Real-Flow Scenarios)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(documentModel, 'ensureDocumentFeedbackColumns').mockResolvedValue();
    vi.spyOn(documentModel, 'findDuplicateByHash').mockResolvedValue(null);
    vi.spyOn(documentModel, 'create').mockImplementation(async (d) => ({ id: 700, ...d }));
    vi.spyOn(auditLogModel, 'recordAuditLog').mockResolvedValue();
    vi.spyOn(pool, 'query').mockImplementation(async (sql) => {
      if (String(sql).includes('FROM scholarships')) {
        return {
          rows: [
            {
              required_documents: [
                'Certificate of Registration (COR)',
                'Valid School ID / Resident ID',
                'Certificate of Grades (COG) / Transcript',
              ],
            },
          ],
        };
      }
      return {
        rows: [
          {
            id: 10,
            name: 'Juan Dela Cruz',
            student_id: '2026-0001',
            department: 'Quezon City University',
          },
        ],
      };
    });
  });

  const studentUser = {
    id: 10,
    role: 'student',
    name: 'Juan Dela Cruz',
    student_id: '2026-0001',
    department: 'Quezon City University',
    email: 'juan@qc.edu.ph',
  };

  it('1. Valid text-based TOR PDF -> ACCEPTED FOR STAFF REVIEW', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'QCU_TOR_2026.pdf',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            text: 'QUEZON CITY UNIVERSITY\nOFFICIAL TRANSCRIPT OF RECORDS (TOR)\nStudent Name: Juan Dela Cruz\nStudent ID: 2026-0001\nCourse: BSCS\nAcademic Year 2025-2026 2nd Semester\nGeneral Weighted Average (GWA): 1.35\nCredit Units: 21\nFinal Grade: Passed\nOffice of the Registrar',
          }),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.statusLabel).toBe('ACCEPTED FOR STAFF REVIEW');
    expect(res.body.validation.documentMatch).toBe('passed');
    expect(res.body.validation.detectedCategory).toMatch(/Transcript/i);
  });

  it('2. Scanned TOR PDF (embedded JPEG page) -> OCR extracts text & ACCEPTED FOR STAFF REVIEW', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        _ocrRunner: async () => ({
          ok: true,
          engine: 'tesseract.js',
          text: 'QUEZON CITY UNIVERSITY\nTRANSCRIPT OF RECORDS\nJuan Dela Cruz\nGWA: 1.40\nCredit Units: 18\nFinal Grade: Passed\nRegistrar',
          confidence: 0.91,
        }),
        body: {
          name: 'Scanned_TOR.pdf',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'application/pdf',
          fileData: makeScannedImagePdf(makePrintedDocJpegBuffer()),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.ocrEngine).toBe('tesseract.js');
    expect(res.body.validation.flags.scannedPagesAnalyzed).toBe(1);
    expect(res.body.validation.statusLabel).toBe('ACCEPTED FOR STAFF REVIEW');
  });

  it('3. Multi-page TOR PDF (3 pages) -> ACCEPTED FOR STAFF REVIEW with pageCount=3', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'TOR_3Pages.pdf',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            pages: 3,
            text: 'QUEZON CITY UNIVERSITY\nOFFICIAL TRANSCRIPT OF RECORDS\nStudent Name: Juan Dela Cruz\nGWA: 1.50\nFinal Grade: Passed\nRegistrar',
          }),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.flags.pageCount).toBe(3);
    expect(res.body.validation.statusLabel).toBe('ACCEPTED FOR STAFF REVIEW');
  });

  it('4. Valid COR PDF -> ACCEPTED FOR STAFF REVIEW', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'QCU_COR_1stSem.pdf',
          category: 'Certificate of Registration (COR)',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            text: 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nStudent Name: Juan Dela Cruz\nStudent Number: 2026-0001\nCourse: BSIT\nAcademic Year: 2026-2027 1st Semester\nEnrolled Subjects: CS101 IT102\nUnits Enrolled: 21\nOfficially Enrolled',
          }),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.statusLabel).toBe('ACCEPTED FOR STAFF REVIEW');
    expect(res.body.validation.detectedCategory).toMatch(/Certificate of Registration/i);
  });

  it('5. Scanned COR image -> backend OCR classifies COR & ACCEPTED FOR STAFF REVIEW', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        _ocrRunner: async () => ({
          ok: true,
          engine: 'tesseract.js',
          text: 'QUEZON CITY UNIVERSITY\nOFFICIAL STUDY LOAD / REGISTRATION FORM\nJuan Dela Cruz\nAcademic Year 2026-2027 1st Semester\nEnrolled Subjects: 7\nUnits Enrolled: 21\nTuition Assessment',
          confidence: 0.89,
        }),
        body: {
          name: 'cor_scan.jpg',
          category: 'Certificate of Registration (COR)',
          mimeType: 'image/jpeg',
          fileData: `data:image/jpeg;base64,${makePrintedDocJpegBuffer().toString('base64')}`,
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.ocrEngine).toBe('tesseract.js');
    expect(res.body.validation.statusLabel).toBe('ACCEPTED FOR STAFF REVIEW');
  });

  it('6. Rotated School ID image (EXIF Orientation 6) -> auto-rotated upright & ACCEPTED FOR STAFF REVIEW', async () => {
    const rotatedBuf = injectExifOrientation6(makeSchoolIdJpegBuffer(500, 800));
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        _ocrRunner: async () => ({
          ok: true,
          engine: 'tesseract.js',
          text: 'QUEZON CITY UNIVERSITY\nSTUDENT ID\nJuan Dela Cruz\nID Number: 2026-0001\nValid Until 2027',
          confidence: 0.9,
        }),
        body: {
          name: 'rotated_school_id.jpg',
          category: 'Valid School ID / Resident ID',
          mimeType: 'image/jpeg',
          fileData: `data:image/jpeg;base64,${rotatedBuf.toString('base64')}`,
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.flags.autoRotated).toBe(true);
    expect(res.body.validation.flags.exifOrientation).toBe(6);
    expect(res.body.validation.statusLabel).toBe('ACCEPTED FOR STAFF REVIEW');
  });

  it('7. Random PDF containing unrelated text (biology essay mentioning university once) -> REJECTED — NOT A DOCUMENT', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'Biology_Notes.pdf',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            text: 'Chapter 4: Photosynthesis and Cellular Respiration. Plants convert sunlight into chemical energy using chlorophyll in their chloroplasts during daytime cycles.',
          }),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(422);
    expect(res.body.validation.statusLabel).toBe('REJECTED — NOT A DOCUMENT');
    expect(res.body.validation.documentMatch).toBe('failed');
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('8. Screenshot of an unrelated webpage/document -> OCR detects non-scholarship content & REJECTED — NOT A DOCUMENT', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        _ocrRunner: async () => ({
          ok: true,
          engine: 'tesseract.js',
          text: 'Top 10 Best Coffee Recipes for Rainy Mornings. Stir espresso with steamed milk, cinnamon, and caramel syrup. Subscribe to our newsletter for weekly kitchen tips.',
          confidence: 0.92,
        }),
        body: {
          name: 'screenshot_page.jpg',
          category: 'Valid School ID / Resident ID',
          mimeType: 'image/jpeg',
          fileData: `data:image/jpeg;base64,${makePrintedDocJpegBuffer().toString('base64')}`,
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(422);
    expect(res.body.validation.statusLabel).toBe('REJECTED — NOT A DOCUMENT');
    expect(res.body.validation.documentMatch).toBe('failed');
  });

  it('9. Scanned PDF containing an apple photo -> REJECTED — NOT A DOCUMENT', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'Apple_Inside_PDF.pdf',
          category: 'Certificate of Registration (COR)',
          mimeType: 'application/pdf',
          fileData: makeScannedImagePdf(makeAppleJpegBuffer()),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(422);
    expect(res.body.validation.statusLabel).toBe('REJECTED — NOT A DOCUMENT');
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('10. Cross-document mismatches: COR as TOR, TOR as COR, School ID as TOR -> REJECTED — WRONG DOCUMENT TYPE', async () => {
    // COR uploaded as TOR
    const r1 = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'cor_for_tor.pdf',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            text: 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nEnrolled Subjects: CS101\nTuition Assessment\nUnits Enrolled: 21',
          }),
        },
        headers: {},
      },
      r1
    );
    expect(r1.statusCode).toBe(422);
    expect(r1.body.validation.statusLabel).toBe('REJECTED — WRONG DOCUMENT TYPE');

    // TOR uploaded as COR
    const r2 = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'tor_for_cor.pdf',
          category: 'Certificate of Registration (COR)',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            text: 'QUEZON CITY UNIVERSITY\nOFFICIAL TRANSCRIPT OF RECORDS\nGeneral Weighted Average (GWA): 1.35\nFinal Grade: Passed\nCredit Units: 21',
          }),
        },
        headers: {},
      },
      r2
    );
    expect(r2.statusCode).toBe(422);
    expect(r2.body.validation.statusLabel).toBe('REJECTED — WRONG DOCUMENT TYPE');

    // School ID uploaded as TOR
    const r3 = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        _ocrRunner: async () => ({
          ok: true,
          engine: 'tesseract.js',
          text: 'QUEZON CITY UNIVERSITY\nSTUDENT ID\nIdentification Card\nID Number: 2026-0001\nValid Until 2027',
          confidence: 0.91,
        }),
        body: {
          name: 'id_for_tor.jpg',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'image/jpeg',
          fileData: `data:image/jpeg;base64,${makeSchoolIdJpegBuffer().toString('base64')}`,
        },
        headers: {},
      },
      r3
    );
    expect(r3.statusCode).toBe(422);
    expect(r3.body.validation.statusLabel).toBe('REJECTED — WRONG DOCUMENT TYPE');
  });

  it('11. Encrypted / password-protected PDF -> REJECTED — INVALID FILE', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'Locked_TOR.pdf',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({ text: 'Protected', encrypted: true }),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(422);
    expect(res.body.validation.statusLabel).toBe('REJECTED — INVALID FILE');
    expect(res.body.validation.issues.some((i) => i.code === 'encrypted_pdf')).toBe(true);
  });

  it('12. Identity mismatch: different student name -> flags identityMatch.status=mismatch & routes to MANUAL REVIEW', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'Maria_TOR.pdf',
          category: 'Certificate of Grades (COG) / Transcript',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            text: 'QUEZON CITY UNIVERSITY\nOFFICIAL TRANSCRIPT OF RECORDS\nStudent Name: Maria Clara Santos\nStudent Number: 2026-0001\nGeneral Weighted Average (GWA): 1.25\nFinal Grade: Passed\nRegistrar',
          }),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.identityMatch.status).toBe('mismatch');
    expect(res.body.validation.identityMatch.nameMatch).toBe('mismatch');
    expect(res.body.validation.statusLabel).toBe('MANUAL REVIEW');
    expect(['Moderate Risk', 'High Risk']).toContain(res.body.validation.fraudRiskLevel);
  });

  it('13. Matching student name + different student number -> flags studentNumberMatch=mismatch & MANUAL REVIEW', async () => {
    const res = createMockRes();
    await documentController.createDocument(
      {
        user: studentUser,
        body: {
          name: 'COR_WrongStudentNo.pdf',
          category: 'Certificate of Registration (COR)',
          mimeType: 'application/pdf',
          fileData: makeTextPdf({
            text: 'QUEZON CITY UNIVERSITY\nCERTIFICATE OF REGISTRATION (COR)\nStudent Name: Dela Cruz, Juan M.\nStudent Number: 2025-9999\nAcademic Year: 2026-2027 1st Semester\nEnrolled Subjects: CS101\nUnits Enrolled: 21',
          }),
        },
        headers: {},
      },
      res
    );
    expect(res.statusCode).toBe(201);
    expect(res.body.validation.identityMatch.nameMatch).toBe('matched');
    expect(res.body.validation.identityMatch.studentNumberMatch).toBe('mismatch');
    expect(res.body.validation.statusLabel).toBe('MANUAL REVIEW');
    expect(res.body.validation.riskIndicators.some((r) => r.code === 'student_number_mismatch')).toBe(true);
  });
});
