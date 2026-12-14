import zlib from 'node:zlib';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const request = require('supertest');
const testDb = require('../helpers/testDb');
const app = require('../../index');

function makeValidCorPdf(variantLabel = 'Official Copy') {
  const text = [
    'QUEZON CITY UNIVERSITY',
    'CERTIFICATE OF REGISTRATION (COR)',
    `Document Copy: ${variantLabel}`,
    'Student Name: Synthetic Test Scholar',
    'Student Number: 2026-0001',
    'Course: BSIT',
    'Academic Year: 2026-2027 1st Semester',
    'Enrolled Subjects: CS101 IT102',
    'Units Enrolled: 21',
    'Officially Enrolled',
  ].join('\n');
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const streamBuf = zlib.deflateSync(Buffer.from(`BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`, 'latin1'));
  const header = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length ${streamBuf.length} /Filter /FlateDecode >>\nstream\n`;
  const footer = '\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
  const buf = Buffer.concat([Buffer.from(header, 'latin1'), streamBuf, Buffer.from(footer, 'latin1')]);
  return `data:application/pdf;base64,${buf.toString('base64')}`;
}

describe('Backend Integration: Student Services (Applications, Vault, Resubmission, Renewal, Registry)', () => {
  const createdUserIds = [];

  beforeAll(async () => {
    await testDb.ensureIsolatedTestDb();
    // Ensure application portal is open in isolated test DB
    await testDb.pool.query(
      `UPDATE portal_settings
       SET setting_value = jsonb_set(setting_value, '{isOpen}', 'true'::jsonb, true)
       WHERE setting_key = 'application_portal'`
    );
  });

  afterAll(async () => {
    await testDb.cleanupTestUsers(createdUserIds);
  });

  it('browses scholarships, submits an application, prevents duplicate active submission, and blocks cross-student access', async () => {
    const { user: studentA, token: tokenA } = await testDb.createTestUser({ emailPrefix: 'appstudenta' });
    const { user: studentB, token: tokenB } = await testDb.createTestUser({ emailPrefix: 'appstudentb' });
    createdUserIds.push(studentA.id, studentB.id);

    // Browse scholarship catalog
    const catalogRes = await request(app).get('/api/scholarships');
    expect(catalogRes.status).toBe(200);
    expect(Array.isArray(catalogRes.body)).toBe(true);

    // Submit a new scholarship application
    const createRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        type: 'Scholarship',
        programId: 'tertiary-academic',
        programName: 'Quezon City Tertiary Academic Scholarship',
        title: 'Tertiary Academic Scholarship',
        amount: 15000,
        formData: {
          school: 'Quezon City University (QCU)',
          course: 'BSIT',
          gpa: 1.5,
          barangay: 'San Bartolome',
          district: 'District 5',
        },
      });
    expect(createRes.status).toBe(201);
    const appId = createRes.body.id;
    expect(appId).toBeTruthy();

    // Student A sees their own application
    const listA = await request(app)
      .get('/api/applications')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.some((a) => a.id === appId)).toBe(true);

    // Student B CANNOT view Student A's application
    const forbidB = await request(app)
      .get(`/api/applications/${appId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbidB.status).toBe(403);

    // Duplicate active application by Student A is blocked with 409
    const dupRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        type: 'Scholarship',
        programId: 'tertiary-academic',
        programName: 'Duplicate Attempt',
      });
    expect(dupRes.status).toBe(409);
  });

  it('validates document uploads, enforces pending status, supports reviewer feedback, and handles replacement resubmission', async () => {
    const { user: student, token: studentToken } = await testDb.createTestUser({ emailPrefix: 'vaultstudent' });
    const { user: otherStudent, token: otherToken } = await testDb.createTestUser({ emailPrefix: 'vaultother' });
    const { user: staff, token: staffToken } = await testDb.createTestUser({
      role: 'admin',
      emailPrefix: 'vaultstaff',
      name: 'Synthetic QCYDO Reviewer',
    });
    createdUserIds.push(student.id, otherStudent.id, staff.id);

    // Validation: missing name/category rejected with 400
    const badDoc = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ name: '' });
    expect(badDoc.status).toBe(400);

    // Valid upload: even if student tries to send status='verified', server forces 'pending'
    const uploadRes = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        name: 'Certificate_of_Registration.pdf',
        category: 'Certificate of Registration (COR)',
        size: '420 KB',
        mimeType: 'application/pdf',
        fileData: makeValidCorPdf('Initial Registration Copy'),
        status: 'verified', // tamper attempt
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.status).toBe('pending');
    const docId = uploadRes.body.id;

    // Student cannot self-review documents (RBAC 403)
    const selfReview = await request(app)
      .patch(`/api/documents/${docId}/feedback`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ status: 'verified' });
    expect(selfReview.status).toBe(403);

    // Staff rejecting without feedback fails validation (400)
    const rejectNoFeedback = await request(app)
      .patch(`/api/documents/${docId}/feedback`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'rejected', reviewerFeedback: '' });
    expect(rejectNoFeedback.status).toBe(400);

    // Staff rejects with specific feedback (200)
    const rejectOk = await request(app)
      .patch(`/api/documents/${docId}/feedback`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'rejected', reviewerFeedback: 'Registrar stamp is blurry; please rescan clearly.' });
    expect(rejectOk.status).toBe(200);
    expect(rejectOk.body.document.status).toBe('rejected');
    expect(rejectOk.body.document.reviewer_feedback).toContain('Registrar stamp');

    // Another student cannot resubmit someone else's document (403)
    const crossResub = await request(app)
      .post(`/api/documents/${docId}/resubmit`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ fileData: 'data:application/pdf;base64,JVBERi0xLjQK' });
    expect(crossResub.status).toBe(403);

    // Missing fileData rejected (400)
    const emptyResub = await request(app)
      .post(`/api/documents/${docId}/resubmit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ name: 'Clear_COR.pdf' });
    expect(emptyResub.status).toBe(400);

    // Valid replacement resubmission creates a new linked pending document
    const goodResub = await request(app)
      .post(`/api/documents/${docId}/resubmit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        name: 'Clear_COR_Resubmitted.pdf',
        category: 'Certificate of Registration (COR)',
        size: '510 KB',
        mimeType: 'application/pdf',
        fileData: makeValidCorPdf('Resubmitted Clear Copy'),
      });
    expect(goodResub.status).toBe(201);
    expect(goodResub.body.document.status).toBe('pending');
    expect(goodResub.body.replacedDocumentId).toBe(docId);

    // Staff approves replacement; approving prevents further resubmission (400)
    const repId = goodResub.body.document.id;
    const approveRes = await request(app)
      .patch(`/api/documents/${repId}/feedback`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'verified', reviewerFeedback: 'Verified clear copy.' });
    expect(approveRes.status).toBe(200);

    const resubApproved = await request(app)
      .post(`/api/documents/${repId}/resubmit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ fileData: 'data:application/pdf;base64,JVBERi0xLjQK' });
    expect(resubApproved.status).toBe(400);
  });

  it('retrieves verified scholar academic record (/api/registry/me) and enforces renewal validation & duplicate protection', async () => {
    const { user: nonScholar, token: nonScholarToken } = await testDb.createTestUser({
      emailPrefix: 'nonscholar',
    });
    const { user: scholar, token: scholarToken } = await testDb.createTestUser({
      emailPrefix: 'activescholar',
      name: 'Verified Test Scholar',
    });
    createdUserIds.push(nonScholar.id, scholar.id);

    await testDb.createVerifiedScholarRecord(scholar, {
      school: 'Bestlink College of the Philippines',
      gwa: 1.45,
      units_enrolled: 21,
    });

    // Missing compliance declaration rejected (400)
    const missingConfirm = await request(app)
      .post('/api/applications/renewal')
      .set('Authorization', `Bearer ${scholarToken}`)
      .send({
        targetTerm: '2nd Semester AY 2026-2027',
        currentGwa: 1.5,
        documentsSubmitted: [{ name: 'COR.pdf', category: 'COR' }],
      });
    expect(missingConfirm.status).toBe(400);

    // Non-scholar blocked from renewal (403)
    const forbidRenewal = await request(app)
      .post('/api/applications/renewal')
      .set('Authorization', `Bearer ${nonScholarToken}`)
      .send({
        targetTerm: '2nd Semester AY 2026-2027',
        currentGwa: 1.75,
        confirmed: true,
        documentsSubmitted: [{ name: 'COR.pdf', category: 'COR' }],
      });
    expect(forbidRenewal.status).toBe(403);

    // Verified scholar retrieves real registry record cleanly (regression guard for SQL column fix!)
    const regRes = await request(app)
      .get('/api/registry/me')
      .set('Authorization', `Bearer ${scholarToken}`);
    expect(regRes.status).toBe(200);
    expect(regRes.body.is_verified_scholar).toBe(true);
    expect(regRes.body.school).toBe('Bestlink College of the Philippines');
    expect(regRes.body.gwa).toBe(1.45);
    expect(regRes.body.units_enrolled).toBe(21);

    // Renewal without documents rejected (400)
    const noDocs = await request(app)
      .post('/api/applications/renewal')
      .set('Authorization', `Bearer ${scholarToken}`)
      .send({ targetTerm: '2nd Semester AY 2026-2027', currentGwa: 1.5, confirmed: true, documentsSubmitted: [] });
    expect(noDocs.status).toBe(400);

    // Renewal with out-of-range GWA rejected (400)
    const badGwa = await request(app)
      .post('/api/applications/renewal')
      .set('Authorization', `Bearer ${scholarToken}`)
      .send({
        targetTerm: '2nd Semester AY 2026-2027',
        currentGwa: 9.5,
        confirmed: true,
        documentsSubmitted: [{ name: 'COR.pdf', category: 'COR' }],
      });
    expect(badGwa.status).toBe(400);

    // Valid renewal submission succeeds (201)
    const okRenewal = await request(app)
      .post('/api/applications/renewal')
      .set('Authorization', `Bearer ${scholarToken}`)
      .send({
        targetTerm: '2nd Semester AY 2026-2027',
        currentGwa: 1.5,
        unitsEnrolled: 21,
        confirmed: true,
        documentsSubmitted: [
          { name: 'COR_2ndSem.pdf', category: 'Certificate of Registration', size: '300 KB', mimeType: 'application/pdf' },
          { name: 'COG_1stSem.pdf', category: 'Certificate of Grades', size: '280 KB', mimeType: 'application/pdf' },
        ],
      });
    expect(okRenewal.status).toBe(201);
    expect(okRenewal.body.success).toBe(true);
    expect(okRenewal.body.application.type).toBe('Renewal');

    // Duplicate pending renewal rejected (409)
    const dupRenewal = await request(app)
      .post('/api/applications/renewal')
      .set('Authorization', `Bearer ${scholarToken}`)
      .send({
        targetTerm: '2nd Semester AY 2026-2027',
        currentGwa: 1.5,
        confirmed: true,
        documentsSubmitted: [{ name: 'COR_2ndSem.pdf', category: 'COR' }],
      });
    expect(dupRenewal.status).toBe(409);
  });
});
