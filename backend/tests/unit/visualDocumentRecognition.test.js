import { createRequire } from 'node:module';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const jpeg = require('jpeg-js');
const { PNG } = require('pngjs');
const documentModel = require('../../models/documentModel');
const auditLogModel = require('../../models/auditLogModel');
const { pool } = require('../../config/db');
const documentController = require('../../controllers/documentController');

// ---------------------------------------------------------------------------
// Real Pixel Image Generators (encoded into genuine JPEG / PNG binaries)
// ---------------------------------------------------------------------------

function encodeJpegRgba(width, height, rgba, quality = 85) {
  const { data } = jpeg.encode({ data: rgba, width, height }, quality);
  return `data:image/jpeg;base64,${Buffer.from(data).toString('base64')}`;
}

function encodePngRgba(width, height, rgba) {
  const png = new PNG({ width, height });
  png.data = Buffer.from(rgba);
  const buf = PNG.sync.write(png);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function setPx(rgba, w, x, y, r, g, b) {
  const i = (y * w + x) * 4;
  rgba[i] = r;
  rgba[i + 1] = g;
  rgba[i + 2] = b;
  rgba[i + 3] = 255;
}

/** Real 600x428 JPEG of a red apple with green leaf (reproduces images (5).jpeg) */
function makeApplePhotoJpeg(w = 600, h = 428) {
  const rgba = new Uint8Array(w * h * 4);
  const cx = w * 0.5;
  const cy = h * 0.54;
  const rx = w * 0.24;
  const ry = h * 0.34;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Soft cream/gray tabletop background
      let r = 236 - Math.round((y / h) * 18);
      let g = 233 - Math.round((y / h) * 18);
      let b = 228 - Math.round((y / h) * 18);
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const dist = dx * dx + dy * dy;
      if (dist <= 1.0) {
        // Vivid red apple body with glossy highlight
        const shade = Math.max(0.45, 1 - dist * 0.55);
        r = Math.min(255, Math.round(220 * shade + 25));
        g = Math.round(32 * shade);
        b = Math.round(28 * shade);
      } else if (x > cx - 10 && x < cx + 75 && y > cy - ry - 48 && y < cy - ry + 12) {
        // Vivid green apple leaf
        r = 46;
        g = 158;
        b = 52;
      }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return encodeJpegRgba(w, h, rgba, 85);
}

/** Real 640x480 JPEG of an orange tabby cat on a warm couch (no filename hints) */
function makeCatPhotoJpeg(w = 640, h = 480) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Warm living room background
      let r = 148 + Math.round(Math.sin(x / 40) * 12);
      let g = 112 + Math.round(Math.cos(y / 35) * 10);
      let b = 88;
      const dx = (x - w * 0.5) / (w * 0.3);
      const dy = (y - h * 0.55) / (h * 0.32);
      if (dx * dx + dy * dy < 1.0) {
        // Orange-brown fur with smooth stripes
        const stripe = Math.sin(x / 14 + y / 22) > 0 ? 18 : -14;
        r = Math.min(255, 205 + stripe);
        g = Math.max(0, 128 + stripe);
        b = 58;
      }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return encodeJpegRgba(w, h, rgba, 85);
}

/** Real 600x800 JPEG of a human selfie / portrait (skin tones + shirt, no text rows) */
function makeSelfieJpeg(w = 600, h = 800) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 172;
      let g = 186;
      let b = 204;
      const fx = (x - w * 0.5) / (w * 0.28);
      const fy = (y - h * 0.38) / (h * 0.24);
      if (fx * fx + fy * fy <= 1.0) {
        // Human skin tone
        r = 216 - Math.round(Math.abs(fx) * 20);
        g = 166 - Math.round(Math.abs(fx) * 18);
        b = 132 - Math.round(Math.abs(fx) * 14);
      } else if (y > h * 0.62 && Math.abs(x - w * 0.5) < w * 0.38) {
        // Casual colored shirt
        r = 58;
        g = 112;
        b = 190;
      }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return encodeJpegRgba(w, h, rgba, 85);
}

/** Real 800x600 JPEG of an outdoor sky + green trees landscape */
function makeLandscapeJpeg(w = 800, h = 600) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y < h * 0.52) {
        // Sky blue gradient
        const t = y / (h * 0.52);
        setPx(rgba, w, x, y, Math.round(70 + t * 80), Math.round(145 + t * 60), Math.round(235 - t * 15));
      } else {
        // Green hills and foliage
        const wave = Math.sin(x / 35) * 12;
        setPx(rgba, w, x, y, 42, Math.min(255, Math.round(138 + wave)), 54);
      }
    }
  }
  return encodeJpegRgba(w, h, rgba, 85);
}

/** Real 800x500 JPEG of an actual School ID Card (ID card aspect ratio + crisp text rows) */
function makeActualSchoolIdJpeg(w = 800, h = 500) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Clean white/off-white ID card stock
      let r = 248;
      let g = 250;
      let b = 252;
      // Top navy school header bar
      if (y < 76) {
        r = 18;
        g = 48;
        b = 112;
      }
      // Card border
      if (x < 8 || x >= w - 8 || y < 8 || y >= h - 8) {
        r = 35;
        g = 55;
        b = 95;
      }
      // Crisp printed text rows across the right side of the ID card (student name, ID #, course)
      const isTextBand =
        (y >= 115 && y <= 132) ||
        (y >= 165 && y <= 182) ||
        (y >= 215 && y <= 232) ||
        (y >= 265 && y <= 282) ||
        (y >= 315 && y <= 332) ||
        (y >= 365 && y <= 382) ||
        (y >= 415 && y <= 432);
      if (isTextBand && x >= 250 && x <= 740) {
        // Alternating dark ink glyphs & spaces simulating printed characters
        const glyphOn = ((x - 250) % 10) < 5 && ((x - 250) % 60) < 48;
        if (glyphOn) {
          r = 22;
          g = 24;
          b = 28;
        }
      }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return encodeJpegRgba(w, h, rgba, 92);
}

/** Real 800x1050 PNG of an actual Certificate of Registration (dense printed rows on white paper) */
function makeActualCorPng(w = 800, h = 1050) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 252;
      let g = 252;
      let b = 252;
      // Crisp horizontal document text lines & subject table rows
      const rowMod = y % 42;
      const inLine = y >= 80 && y <= 960 && rowMod >= 10 && rowMod <= 24;
      if (inLine && x >= 70 && x <= 730) {
        const glyphOn = ((x - 70) % 9) < 4 && ((x - 70) % 72) < 58;
        if (glyphOn) {
          r = 18;
          g = 20;
          b = 24;
        }
      }
      setPx(rgba, w, x, y, r, g, b);
    }
  }
  return encodePngRgba(w, h, rgba);
}

/** Real 800x500 JPEG of a blurry School ID (washed/softened low-contrast text bands, low Laplacian) */
function makeBlurrySchoolIdJpeg(w = 800, h = 500) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 232;
      // Soft heavily blurred horizontal text smudges (no sharp edges)
      const band = Math.sin((y / 22) * Math.PI);
      if (y > 90 && y < 420 && x > 180 && x < 720 && band > 0.45) {
        v = Math.round(232 - (band - 0.45) * 48);
      }
      setPx(rgba, w, x, y, v, v, v + 2);
    }
  }
  return encodeJpegRgba(w, h, rgba, 60);
}

function createMockRes() {
  return {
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
}

// ---------------------------------------------------------------------------
// End-to-End Upload Flow & Visual Document Recognition Tests (§7 Matrix)
// ---------------------------------------------------------------------------

describe('Visual Document Recognition & Wrong-File Rejection (Full Upload Controller Flow)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(documentModel, 'ensureDocumentFeedbackColumns').mockResolvedValue();
    vi.spyOn(documentModel, 'findDuplicateByHash').mockResolvedValue(null);
    vi.spyOn(documentModel, 'create').mockImplementation(async (data) => ({ id: 501, ...data }));
    vi.spyOn(auditLogModel, 'recordAuditLog').mockResolvedValue();
    vi.spyOn(pool, 'query').mockImplementation(async (sql) => {
      if (String(sql).includes('FROM scholarships')) {
        return {
          rows: [
            {
              required_documents: [
                'Valid School ID / Resident ID',
                'Certificate of Registration (COR)',
                'Certificate of Grades (COG) / Transcript',
                'Birth Certificate (PSA/NSO)',
                'Proof of Income / Indigency',
              ],
            },
          ],
        };
      }
      return { rows: [{ name: 'Juan Dela Cruz', student_id: '2026-0001' }] };
    });
  });

  it('1. School ID required + Apple photo (images (5).jpeg) -> REJECTED (never accepted or labeled School ID)', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'images (5).jpeg',
        category: 'Valid School ID / Resident ID',
        mimeType: 'image/jpeg',
        fileData: makeApplePhotoJpeg(600, 428),
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.validation.accepted).toBe(false);
    expect(res.body.validation.verificationStatus).toBe('rejected');
    expect(res.body.validation.documentMatch).toBe('failed');
    expect(res.body.validation.qualityScore).toBe(0);
    expect(res.body.validation.detectedCategory).toBe('Unrecognized / Not a Document');
    expect(res.body.validation.checks.fileIntegrity.passed).toBe(true);
    expect(res.body.validation.checks.visualRecognition.passed).toBe(false);
    expect(res.body.validation.checks.requirementMatching.passed).toBe(false);
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('2. School ID required + Cat photo -> REJECTED', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'photo_2026_1206.jpg',
        category: 'Valid School ID / Resident ID',
        mimeType: 'image/jpeg',
        fileData: makeCatPhotoJpeg(),
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body.validation.verificationStatus).toBe('rejected');
    expect(res.body.validation.documentMatch).toBe('failed');
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('3. School ID required + Selfie -> REJECTED', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'IMG_20261206_115000.jpg',
        category: 'Valid School ID / Resident ID',
        mimeType: 'image/jpeg',
        fileData: makeSelfieJpeg(),
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body.validation.verificationStatus).toBe('rejected');
    expect(res.body.validation.documentMatch).toBe('failed');
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('4. School ID required + Actual School ID -> Correct document detected & accepted for review', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'my_qcu_id.jpg',
        category: 'Valid School ID / Resident ID',
        mimeType: 'image/jpeg',
        fileData: makeActualSchoolIdJpeg(),
        clientQuality: {
          width: 800,
          height: 500,
          blurScore: 95,
          brightness: 195,
          contrastStd: 52,
          blankRatio: 0.1,
          aspectRatio: 1.6,
          ocrText: 'QUEZON CITY UNIVERSITY STUDENT ID\nJuan Dela Cruz\nID Number: 2026-0001\nValid Until 2027',
        },
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.validation.accepted).toBe(true);
    expect(res.body.validation.documentMatch).toBe('passed');
    expect(res.body.validation.detectedCategory).toMatch(/School ID/i);
    expect(res.body.validation.verificationStatus).toBe('accepted_for_review');
    expect(res.body.status).toBe('pending'); // Never auto-verified without human staff
  });

  it('5. COR required + Actual School ID -> REJECTED as Wrong Document Type', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'school_id_front.jpg',
        category: 'Certificate of Registration (COR)',
        mimeType: 'image/jpeg',
        fileData: makeActualSchoolIdJpeg(),
        clientQuality: {
          width: 800,
          height: 500,
          blurScore: 92,
          brightness: 195,
          contrastStd: 50,
          blankRatio: 0.1,
          aspectRatio: 1.6,
          ocrText: 'QUEZON CITY UNIVERSITY STUDENT ID\nQCitizen ID\nStudent Number 2026-0001',
        },
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body.validation.accepted).toBe(false);
    expect(res.body.validation.verificationStatus).toBe('rejected');
    expect(res.body.validation.documentMatch).toBe('failed');
    expect(res.body.validation.issues.some((i) => i.code === 'wrong_document_category')).toBe(true);
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('6. COR required + Actual COR -> Correct document detected & accepted for review', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'cor_1st_sem_2026.png',
        category: 'Certificate of Registration (COR)',
        mimeType: 'image/png',
        fileData: makeActualCorPng(),
        clientQuality: {
          width: 800,
          height: 1050,
          blurScore: 110,
          brightness: 215,
          contrastStd: 54,
          blankRatio: 0.15,
          aspectRatio: 0.76,
          ocrText: 'CERTIFICATE OF REGISTRATION (COR)\nQUEZON CITY UNIVERSITY\nStudent Name: Juan Dela Cruz\nEnrolled Units: 21\nAcademic Year 2026-2027\nOffice of the Registrar',
        },
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.validation.accepted).toBe(true);
    expect(res.body.validation.documentMatch).toBe('passed');
    expect(res.body.validation.detectedCategory).toMatch(/Certificate of Registration/i);
    expect(res.body.validation.verificationStatus).toBe('accepted_for_review');
  });

  it('7. Birth Certificate required + Random landscape -> REJECTED', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'DSC_0192.jpg',
        category: 'Birth Certificate (PSA/NSO)',
        mimeType: 'image/jpeg',
        fileData: makeLandscapeJpeg(),
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body.validation.verificationStatus).toBe('rejected');
    expect(res.body.validation.documentMatch).toBe('failed');
    expect(res.body.validation.detectedContent).toMatch(/Landscape|Scenery/i);
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('8. School ID required + Blurry actual ID -> Needs Resubmission (HTTP 422, not accepted as valid)', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      body: {
        name: 'blurry_id_scan.jpg',
        category: 'Valid School ID / Resident ID',
        mimeType: 'image/jpeg',
        fileData: makeBlurrySchoolIdJpeg(),
        clientQuality: {
          width: 800,
          height: 500,
          blurScore: 6.5,
          brightness: 210,
          contrastStd: 18,
          blankRatio: 0.25,
          aspectRatio: 1.6,
        },
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body.validation.accepted).toBe(false);
    expect(['needs_resubmission', 'rejected']).toContain(res.body.validation.verificationStatus);
    expect(documentModel.create).not.toHaveBeenCalled();
  });

  it('9. Multimodal Vision Provider path: Gemini-style Apple / Fruit response returns exact detectedContent & rejects', async () => {
    const req = {
      user: { id: 10, role: 'student', name: 'Juan Dela Cruz', email: 'juan@qc.edu.ph' },
      _visionAnalyzer: async () => ({
        provider: 'gemini-2.5-flash-vision',
        isDocument: false,
        detectedContent: 'Apple / Fruit',
        documentFamily: 'not_a_document',
        confidence: 0.98,
        readability: 'clear',
        extractedText: '',
        reason: 'The image clearly depicts a red apple, not an identification card.',
      }),
      body: {
        name: 'images (5).jpeg',
        category: 'Valid School ID / Resident ID',
        mimeType: 'image/jpeg',
        fileData: makeApplePhotoJpeg(600, 428),
      },
      headers: {},
    };
    const res = createMockRes();
    await documentController.createDocument(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body.validation.verificationStatus).toBe('rejected');
    expect(res.body.validation.detectedContent).toBe('Apple / Fruit');
    expect(res.body.validation.detectedCategory).toBe('Unrecognized / Not a Document');
    expect(res.body.validation.documentMatch).toBe('failed');
    expect(res.body.validation.visionProvider).toBe('gemini-2.5-flash-vision');
  });
});
