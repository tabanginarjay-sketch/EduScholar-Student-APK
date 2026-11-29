// backend/controllers/applicationController.js
const applicationModel = require('../models/applicationModel');
const { pool } = require('../config/db');

// @desc   Get applications (role-aware: student gets own, admin/staff get all)
// @route  GET /api/applications
const getMyApplications = async (req, res) => {
  try {
    const filters = { status: req.query.status, type: req.query.type };
    if (req.user.role !== 'student') {
      const allApps = await applicationModel.findAll(filters);
      return res.json(allApps);
    }
    const applications = await applicationModel.findByUser(req.user.id, filters);
    res.json(applications);
  } catch (error) {
    console.error('[applicationController] getMyApplications error:', error);
    res.status(500).json({ message: 'Server error fetching applications' });
  }
};

// @desc   Get single application details
// @route  GET /api/applications/:id
const getApplicationById = async (req, res) => {
  try {
    const application = await applicationModel.findById(req.params.id);
    if (!application) {
      return res.status(404).json({ message: 'Application not found' });
    }
    // Only owner or admin can view
    if (req.user.role === 'student' && application.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized access to application' });
    }
    res.json(application);
  } catch (error) {
    console.error('[applicationController] getApplicationById error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc   Submit a new scholarship/aid application
// @route  POST /api/applications
const createApplication = async (req, res) => {
  try {
    // Validate portal open status for student submissions
    if (req.user?.role === 'student') {
      const portalSettingsModel = require('../models/portalSettingsModel');
      const portalSettings = await portalSettingsModel.getPortalSettings();
      if (!portalSettings.isOpen) {
        return res.status(403).json({
          success: false,
          message: portalSettings.closedMessage || 'The Scholarship Application Portal is currently closed for new submissions.',
          portalSettings,
        });
      }

      // Enforce single active application constraint per student (Gap #31: Duplicate Detection)
      const activeExisting = await applicationModel.findActiveByUserId(req.user.id);
      if (activeExisting) {
        return res.status(409).json({
          success: false,
          message: 'Duplicate Application Conflict Detected: You already have an active application on file. Applicants may only hold one active submission per academic cycle.',
          activeApplication: {
            id: activeExisting.reference_id || activeExisting.application_code || activeExisting.id,
            programName: activeExisting.program_name || activeExisting.title,
            status: activeExisting.status,
            submissionDate: activeExisting.submission_date,
          },
        });
      }

      // Gap #34: Scholarship Conflict & Double-Dipping Prevention Check
      const requestedType = req.body.type || 'Scholarship';
      if (requestedType === 'Scholarship') {
        const registryCheck = await pool.query(
          `SELECT * FROM student_registry WHERE (user_id = $1 OR LOWER(email) = LOWER($2)) AND LOWER(status) LIKE '%active%'`,
          [req.user.id, req.user.email || '']
        );
        if (registryCheck.rows.length > 0) {
          const existingScholar = registryCheck.rows[0];
          return res.status(409).json({
            success: false,
            message: `Scholarship Conflict Detected: You are already an active scholar under "${existingScholar.program_name}". Simultaneous enrollment in multiple merit scholarship programs is disallowed.`,
            conflict: {
              activeProgram: existingScholar.program_name,
              school: existingScholar.school,
              gwa: existingScholar.gwa
            }
          });
        }
      }
    }

    const {
      type, programId, programName, referenceId, title, amount,
      progress, requirementsCount, completedRequirements, jobId, notes,
      formData, documentsSubmitted, remarks
    } = req.body;

    const application = await applicationModel.create({
      user_id: req.user.id,
      type: type || 'Scholarship',
      program_id: programId || 'tertiary-academic',
      program_name: programName || title || 'Quezon City Scholarship Program (QCSP)',
      reference_id: referenceId || null,
      title: title || programName || 'Scholarship Application',
      amount: amount || 0,
      status: 'Under Review',
      submission_date: new Date().toISOString().split('T')[0],
      progress: progress || 50,
      requirements_count: requirementsCount || 4,
      completed_requirements: completedRequirements || 4,
      job_id: jobId || null,
      district: req.body.district || formData?.district || null,
      barangay: req.body.barangay || formData?.barangay || null,
      address: req.body.address || formData?.address || null,
      form_data: formData || req.body,
      documents_submitted: documentsSubmitted || [],
      remarks: remarks || 'Application submitted via student portal. Verification in progress.',
    });

    // 1. Synchronize user profile fields with submitted form data
    if (formData && req.user && req.user.id) {
      try {
        const studentName = formData.firstName && formData.lastName
          ? `${formData.firstName} ${formData.middleName ? formData.middleName + ' ' : ''}${formData.lastName}${formData.suffix && formData.suffix !== 'NA' ? ' ' + formData.suffix : ''}`.trim()
          : null;

        await pool.query(
          `UPDATE users 
           SET name = COALESCE($1, name),
               student_id = COALESCE($2, student_id),
               department = COALESCE($3, department),
               major = COALESCE($4, major),
               gpa = COALESCE($5, gpa),
               phone = COALESCE($6, phone),
               address = COALESCE($7, address),
               barangay = COALESCE($8, barangay),
               city = COALESCE($9, city),
               district = COALESCE($10, district)
           WHERE id = $11`,
          [
            studentName,
            formData.studentId || null,
            formData.school || formData.department || null,
            formData.course || formData.major || null,
            formData.gpa ? Number(formData.gpa) : null,
            formData.mobileNumber || formData.phone || null,
            formData.address || null,
            formData.barangay || null,
            formData.city || null,
            formData.district || null,
            req.user.id
          ]
        );
      } catch (userUpdErr) {
        console.warn('[applicationController] User profile update note:', userUpdErr.message);
      }
    }

    // 2. Insert submitted attachments into documents database table
    if (Array.isArray(documentsSubmitted) && documentsSubmitted.length > 0 && req.user && req.user.id) {
      try {
        for (const doc of documentsSubmitted) {
          let mimeType = 'application/pdf';
          const docName = doc.name || 'Attachment.pdf';
          if (docName.endsWith('.jfif') || docName.endsWith('.jpg') || docName.endsWith('.jpeg') || docName.endsWith('.png')) {
            mimeType = 'image/jpeg';
          } else if (docName.endsWith('.json')) {
            mimeType = 'application/json';
          } else if (docName.endsWith('.md') || docName.endsWith('.txt')) {
            mimeType = 'text/plain';
          }

          await pool.query(
            `INSERT INTO documents (user_id, application_id, name, category, upload_date, status, size, file_path, file_data, mime_type)
             VALUES ($1, $2, $3, $4, CURRENT_DATE, 'verified', $5, $6, $7, $8)
             ON CONFLICT DO NOTHING`,
            [
              req.user.id,
              application.id,
              doc.name || 'Submitted_Attachment.pdf',
              doc.id || doc.category || 'application_attachment',
              doc.size || '1.0 MB',
              doc.filePath || `/uploads/${doc.name}`,
              doc.fileData || doc.dataUrl || null,
              mimeType
            ]
          );
        }
      } catch (docErr) {
        console.warn('[applicationController] Documents insert note:', docErr.message);
      }
    }

    // 3. Dispatch real-time notification to applicant and staff/admin users
    try {
      // 3a. Applicant notification
      if (req.user && req.user.id) {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
           VALUES ($1, $2, $3, 'success', false, 'application_status', '/applications')`,
          [
            req.user.id,
            `Application Submitted: ${application.title || application.program_name}`,
            `Your application for ${application.program_name} (Ref: ${application.application_code || application.reference_id || 'QCSP'}) has been successfully submitted and queued for verification.`
          ]
        );
      }

      // 3b. System Admin & Admin notifications (Scoped ONLY to administrators)
      const staffUsers = await pool.query("SELECT id, role FROM users WHERE role IN ('system_admin', 'admin')");

      for (const staff of staffUsers.rows) {
        const applicantDisplayName = formData?.firstName
          ? `${formData.firstName} ${formData.lastName || ''}`.trim()
          : req.user.name || 'Student';
        const notifTitle = `New Application Submitted: ${application.title || application.program_name}`;
        const notifMsg = `Applicant ${applicantDisplayName} (${req.user.email || 'student@qc.gov.ph'}) submitted an application for ${application.program_name} (Ref: ${application.application_code || application.reference_id || 'QCSP'}).`;
        const notifLink = '/admin/review-queue';

        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
           VALUES ($1, $2, $3, 'info', false, 'application_status', $4)`,
          [staff.id, notifTitle, notifMsg, notifLink]
        );
      }

      // 3c. WebSocket broadcast
      try {
        const { broadcast } = require('../realtime/socketServer');
        broadcast({
          type: 'DB_EVENT',
          channel: 'eduscholar_events',
          table: 'applications',
          action: 'INSERT',
          record: application,
          timestamp: new Date().toISOString(),
        });
      } catch (wsErr) {
        // ws optional
      }
    } catch (notifErr) {
      console.warn('[applicationController] Notification error:', notifErr.message);
    }

    // 4. Replicate transaction immediately to Railway/Localhost via AutoSync
    try {
      const { triggerSyncNow } = require('../services/autoSyncService');
      triggerSyncNow();
    } catch (syncErr) {
      // non-fatal
    }

    res.status(201).json(application);
  } catch (error) {
    console.error('[applicationController] createApplication error:', error);
    res.status(500).json({ message: 'Failed to submit application: ' + error.message });
  }
};

// @desc   Update application review status (staff/admin)
// @route  PATCH /api/applications/:id/status
const updateStatus = async (req, res) => {
  try {
    const { status, notes, remarks, assignedProgramId, assignedProgramName, assignedAmount } = req.body;
    const application = await applicationModel.updateStatus(req.params.id, status, notes, remarks, {
      assignedProgramId,
      assignedProgramName,
      assignedAmount,
    });
    if (!application) return res.status(404).json({ message: 'Application not found' });

    // Broadcast status change immediately to all connected clients
    try {
      const { broadcast } = require('../realtime/socketServer');
      broadcast({
        type: 'DB_EVENT',
        channel: 'eduscholar_events',
        table: 'applications',
        action: 'UPDATE',
        record: application,
        timestamp: new Date().toISOString(),
      });
    } catch (wsErr) {
      // non-fatal
    }

    try {
      const { triggerSyncNow } = require('../services/autoSyncService');
      triggerSyncNow();
    } catch (syncErr) {
      // non-fatal
    }

    res.json(application);
  } catch (error) {
    console.error('[applicationController] updateStatus error:', error);
    res.status(500).json({ message: 'Server error updating application status' });
  }
};

// @desc   Forward/Send Official Award Certificate to Student Email
// @route  POST /api/applications/:id/send-certificate
const sendAwardCertificate = async (req, res) => {
  try {
    const emailService = require('../services/emailService');
    const { pool } = require('../config/db');

    const appRes = await pool.query(
      `SELECT a.*, u.name as user_name, u.email as user_email, u.student_id as user_student_id, u.department as user_dept, u.major as user_major
       FROM applications a
       JOIN users u ON a.user_id = u.id
       WHERE a.id = $1`,
      [req.params.id]
    );

    if (!appRes.rows || appRes.rows.length === 0) {
      return res.status(404).json({ message: 'Application or applicant not found' });
    }

    const app = appRes.rows[0];
    const formData = typeof app.form_data === 'string' ? JSON.parse(app.form_data) : (app.form_data || {});
    const studentName = app.user_name || `${formData.firstName || ''} ${formData.lastName || ''}`.trim() || 'Student';
    const studentEmail = app.user_email || formData.email;
    const studentId = app.user_student_id || formData.studentId || `2026-${String(app.user_id).padStart(5, '0')}`;
    const school = formData.school || app.user_dept || 'Quezon City University (QCU)';
    const course = formData.course || app.user_major || 'B.S. Information Technology';
    const programName = app.title || app.program_name || 'Quezon City Scholarship Program';
    const grantAmount = Number(app.amount) || 20000;
    const certNumber = `QCSP-AWARD-2026-${String(app.id).padStart(5, '0')}`;
    const issueDate = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

    const result = await emailService.sendScholarshipAwardCertificateEmail({
      to: studentEmail,
      name: studentName,
      studentId,
      programTitle: programName,
      awardAmount: grantAmount,
      certificateNumber: certNumber,
      school,
      course,
      issueDate,
    });

    res.json({
      success: true,
      message: `Official Award Certificate successfully sent to ${studentEmail}`,
      certificateNumber: certNumber,
      recipientEmail: studentEmail,
      method: result.method,
    });
  } catch (error) {
    console.error('[applicationController] sendAwardCertificate error:', error);
    res.status(500).json({ message: 'Failed to dispatch certificate email: ' + error.message });
  }
};

// @desc   Resubmit a specific requested missing/amended document (Phase 4 amendment flow)
// @route  POST /api/applications/:id/resubmit-document
const resubmitDocument = async (req, res) => {
  try {
    const { pool } = require('../config/db');
    const { documentId, name, size, fileData, category } = req.body;
    const appId = req.params.id;

    // Verify application belongs to user (or user is staff)
    const appRes = await pool.query('SELECT * FROM applications WHERE id = $1', [appId]);
    if (appRes.rows.length === 0) {
      return res.status(404).json({ message: 'Application not found' });
    }

    const application = appRes.rows[0];
    if (req.user.role === 'student' && application.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    // Determine MIME type
    let mimeType = 'application/pdf';
    const docName = name || 'Resubmitted_Document.pdf';
    if (docName.endsWith('.jfif') || docName.endsWith('.jpg') || docName.endsWith('.jpeg') || docName.endsWith('.png')) {
      mimeType = 'image/jpeg';
    } else if (docName.endsWith('.json')) {
      mimeType = 'application/json';
    }

    // Insert or update document record
    await pool.query(
      `INSERT INTO documents (user_id, application_id, name, category, upload_date, status, size, file_path, file_data, mime_type)
       VALUES ($1, $2, $3, $4, CURRENT_DATE, 'verified', $5, $6, $7, $8)`,
      [
        req.user.id,
        appId,
        docName,
        category || documentId || 'amended_document',
        size || '1.2 MB',
        `/uploads/${docName}`,
        fileData || null,
        mimeType
      ]
    );

    // Update application status back to 'Under Review' and update notes
    const updatedNotes = `Document [${docName}] resubmitted on ${new Date().toLocaleDateString('en-US')}. Re-queued for QCYDO Committee evaluation.`;
    await pool.query(
      `UPDATE applications
       SET status = 'Under Review',
           notes = $2,
           updated_at = NOW()
       WHERE id = $1`,
      [appId, updatedNotes]
    );

    // Notify admins
    try {
      const adminUsers = await pool.query("SELECT id FROM users WHERE role IN ('admin', 'system_admin', 'school_coordinator')");
      for (const admin of adminUsers.rows) {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
           VALUES ($1, $2, $3, 'info', false, 'application_status', '/admin/review-queue')`,
          [
            admin.id,
            `📄 Amended Document Uploaded: ${application.title || application.program_name}`,
            `Applicant ${req.user.name || 'Student'} resubmitted ${docName} for Application #${application.id}.`
          ]
        );
      }
    } catch (notifErr) {
      console.warn('[applicationController] Resubmission admin notification note:', notifErr.message);
    }

    res.json({
      success: true,
      message: `Document "${docName}" successfully resubmitted! Your application status has been returned to "Under Review".`,
      applicationId: appId,
    });
  } catch (error) {
    console.error('[applicationController] resubmitDocument error:', error);
    res.status(500).json({ message: 'Server error resubmitting document' });
  }
};

// @desc   Dispatch official school verification notice and token link to partner school registrar (Stage 3)
// @route  POST /api/applications/:id/send-school-verification
const sendSchoolVerificationNotice = async (req, res) => {
  try {
    const applicationId = req.params.id;
    const { pool } = require('../config/db');
    const appRes = await pool.query(
      `SELECT a.*, u.name as user_name, u.email as user_email, u.student_id as user_student_id, u.department as user_dept, u.major as user_major
       FROM applications a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.id = $1`,
      [applicationId]
    );

    if (!appRes.rows || appRes.rows.length === 0) {
      return res.status(404).json({ message: 'Application not found' });
    }

    const application = appRes.rows[0];
    const formData = typeof application.form_data === 'string'
      ? JSON.parse(application.form_data)
      : (application.form_data || {});

    const studentName = application.user_name || application.applicant_name ||
      (formData.firstName ? `${formData.firstName} ${formData.lastName || ''}`.trim() : 'Applicant');
    const studentId = application.user_student_id || application.student_id || formData.studentId || `2024-QC-${application.id}`;
    const course = application.user_major || formData.course || formData.major || formData.program || 'Undergraduate Degree';
    const referenceNumber = application.application_code || application.reference_id || `APP-QC-2026-${application.id}`;

    // Determine partner school email & name
    const rawSchool = (formData.school || application.school || application.user_dept || formData.department || '').toLowerCase();
    let schoolEmail = 'bcp.edu67@gmail.com';
    let schoolName = 'Bestlink College of the Philippines (BCP)';
    if (rawSchool.includes('qcu') || rawSchool.includes('quezon city university')) {
      schoolEmail = 'qcu.edu67@gmail.com';
      schoolName = 'Quezon City University (QCU)';
    } else if (rawSchool.includes('st') || rawSchool.includes('claire') || rawSchool.includes('calocan')) {
      schoolEmail = 'stclaire.edu67@gmail.com';
      schoolName = 'St. Claire College of Caloocan';
    }

    const crypto = require('crypto');
    const token = crypto.randomBytes(16).toString('hex');
    const verifyUrl = `https://eduscholar.up.railway.app/verify-school/${token}`;

    const { sendSchoolVerificationRequest } = require('../services/brevoService');
    const dispatchResult = await sendSchoolVerificationRequest({
      schoolEmail,
      schoolName,
      studentName,
      studentId,
      course,
      referenceNumber,
      token,
      deadlineHours: 72,
    });

    try {
      await pool.query(
        `UPDATE applications 
         SET status = CASE WHEN status = 'submitted' THEN 'Awaiting School Response' ELSE status END,
             remarks = COALESCE(remarks, '') || ' • Notice sent to ' || $1 || ' (' || NOW()::date || ')'
         WHERE id = $2`,
        [schoolEmail, applicationId]
      );
    } catch (e) {
      // ignore
    }

    res.json({
      success: true,
      message: `Official verification request successfully dispatched to ${schoolName} Registrar (${schoolEmail})`,
      schoolEmail,
      schoolName,
      token,
      verifyUrl,
      messageId: dispatchResult.messageId || 'sent',
    });
  } catch (error) {
    console.error('[applicationController] sendSchoolVerificationNotice error:', error);
    res.status(500).json({ message: 'Failed to dispatch school verification notice: ' + error.message });
  }
};

// @desc   Get full historical applications, renewals & real audit status-change timeline for student
// @route  GET /api/applications/history
const getApplicationHistory = async (req, res) => {
  try {
    const userId = req.user.id;
    const userEmail = req.user.email || '';

    const appsRes = await pool.query(
      `SELECT * FROM applications WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
      [userId]
    );
    const allApps = appsRes.rows || [];

    const appIds = allApps.map((a) => String(a.id));
    const appCodes = allApps
      .map((a) => a.application_code || a.reference_id)
      .filter(Boolean)
      .map(String);
    const entityKeys = [...new Set([...appIds, ...appCodes])];

    let auditTimeline = [];
    try {
      const auditRes = await pool.query(
        `SELECT id, actor_role, action, previous_state, new_state, entity_type, entity_id, rationale, timestamp
         FROM audit_logs
         WHERE (entity_type IN ('application', 'renewal') AND entity_id = ANY($1::text[]))
            OR (LOWER(actor_id) = LOWER($2) AND entity_type IN ('application', 'renewal', 'document'))
         ORDER BY timestamp DESC
         LIMIT 60`,
        [entityKeys.length > 0 ? entityKeys : ['__none__'], userEmail]
      );
      auditTimeline = auditRes.rows || [];
    } catch (auditErr) {
      console.warn('[applicationController] History audit query warning:', auditErr.message);
    }

    // Also include current verified scholar registry summary if enrolled
    let registryRecord = null;
    try {
      const regRes = await pool.query(
        `SELECT student_id, program_id, program_name, current_term, scholarship_age, gwa, status, grant_amount, disbursement_status, updated_at
         FROM student_registry
         WHERE user_id = $1 OR (email IS NOT NULL AND LOWER(email) = LOWER($2))
         ORDER BY id DESC LIMIT 1`,
        [userId, userEmail]
      );
      registryRecord = regRes.rows[0] || null;
    } catch (_) {}

    const renewals = allApps.filter((a) => String(a.type || '').toLowerCase() === 'renewal');
    const initialApplications = allApps.filter(
      (a) => String(a.type || '').toLowerCase() !== 'renewal'
    );

    res.json({
      success: true,
      totalRecords: allApps.length,
      applications: initialApplications,
      renewals,
      allRecords: allApps,
      timeline: auditTimeline,
      registryRecord,
    });
  } catch (error) {
    console.error('[applicationController] getApplicationHistory error:', error);
    res.status(500).json({ message: 'Server error loading scholarship history' });
  }
};

// @desc   Submit continuing scholar semestral renewal (Citizen's Charter Service 2)
// @route  POST /api/applications/renewal
const submitScholarshipRenewal = async (req, res) => {
  try {
    if (req.user?.role !== 'student') {
      return res.status(403).json({ success: false, message: 'Only student accounts can submit scholarship renewals.' });
    }

    const { targetTerm, currentGwa, unitsEnrolled, school, course, phone, barangay, confirmed, documentsSubmitted } =
      req.body || {};

    if (!confirmed) {
      return res.status(400).json({
        success: false,
        message: 'Please confirm your continuing scholar compliance declaration before submitting.',
      });
    }

    // 1. Verify student is a genuine active/approved scholar in student_registry or applications
    const regRes = await pool.query(
      `SELECT * FROM student_registry
       WHERE user_id = $1 OR (email IS NOT NULL AND LOWER(email) = LOWER($2))
       ORDER BY id DESC LIMIT 1`,
      [req.user.id, req.user.email || '']
    );
    const registry = regRes.rows[0] || null;

    const approvedAppRes = await pool.query(
      `SELECT * FROM applications
       WHERE user_id = $1 AND status IN ('Approved', 'Paid')
       ORDER BY id DESC LIMIT 1`,
      [req.user.id]
    );
    const approvedApp = approvedAppRes.rows[0] || null;

    if (!registry && !approvedApp) {
      return res.status(403).json({
        success: false,
        message:
          'Scholarship renewal is available only to active Quezon City scholars. Please submit a new scholarship application first.',
      });
    }

    // 2. Prevent duplicate pending renewal for the current cycle
    const existingRenewal = await pool.query(
      `SELECT id, application_code, status, submission_date
       FROM applications
       WHERE user_id = $1 AND type = 'Renewal' AND status IN ('Submitted', 'Under Review', 'Renewal Processing')
       LIMIT 1`,
      [req.user.id]
    );
    if (existingRenewal.rows.length > 0) {
      const dup = existingRenewal.rows[0];
      return res.status(409).json({
        success: false,
        message: `You already have an active scholarship renewal (${dup.application_code || `#${dup.id}`}) currently ${dup.status}.`,
        activeRenewal: dup,
      });
    }

    // 3. Require at least COR & COG documents (from upload payload or existing vault)
    const attachedDocs = Array.isArray(documentsSubmitted) ? documentsSubmitted : [];
    if (attachedDocs.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please attach your latest Certificate of Registration (COR) and Certificate of Grades (COG) for renewal.',
      });
    }

    const parsedGwa = currentGwa != null && currentGwa !== '' ? Number(currentGwa) : Number(registry?.gwa || 0);
    if (Number.isNaN(parsedGwa) || parsedGwa < 1.0 || parsedGwa > 5.0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid General Weighted Average (GWA) between 1.00 and 5.00.',
      });
    }

    const programId = registry?.program_id || approvedApp?.program_id || 'tertiary-academic';
    const programName = registry?.program_name || approvedApp?.program_name || 'Quezon City Scholarship Program';
    const verifiedAmount = Number(registry?.grant_amount || approvedApp?.amount || 0);
    const termLabel = String(targetTerm || '2nd Semester AY 2026-2027').trim().slice(0, 80);
    const renewalCode = `REN-${new Date().getFullYear()}-${String(req.user.id).padStart(4, '0')}-${Date.now().toString().slice(-4)}`;

    const gwaNote =
      parsedGwa <= 2.5
        ? `Continuing GWA ${parsedGwa.toFixed(2)} meets standard retention threshold (<= 2.50).`
        : `Continuing GWA ${parsedGwa.toFixed(2)} flagged for QCYDO Academic Supervisor review.`;

    const formData = {
      renewal: true,
      targetTerm: termLabel,
      previousTerm: registry?.current_term || null,
      studentId: registry?.student_id || req.user.student_id || null,
      school: school || registry?.school || req.user.department || null,
      course: course || req.user.major || null,
      gpa: parsedGwa,
      unitsEnrolled: unitsEnrolled ? Number(unitsEnrolled) : (registry?.units_enrolled || 18),
      phone: phone || null,
      barangay: barangay || null,
      confirmedAt: new Date().toISOString(),
    };

    const application = await applicationModel.create({
      user_id: req.user.id,
      type: 'Renewal',
      program_id: programId,
      program_name: programName,
      reference_id: renewalCode,
      title: `${programName} — Renewal (${termLabel})`,
      amount: verifiedAmount,
      status: 'Renewal Processing',
      submission_date: new Date().toISOString().split('T')[0],
      progress: 35,
      requirements_count: Math.max(2, attachedDocs.length),
      completed_requirements: attachedDocs.length,
      district: registry?.district || approvedApp?.district || null,
      barangay: barangay || approvedApp?.barangay || null,
      form_data: formData,
      documents_submitted: attachedDocs.map((d) => ({
        name: d.name,
        category: d.category,
        size: d.size,
        mimeType: d.mimeType,
        status: 'pending',
      })),
      remarks: `Semestral renewal submitted for ${termLabel}. ${gwaNote} Target processing: 3 working days (Citizen's Charter Service 2).`,
    });

    // Save uploaded renewal documents to documents table as 'pending'
    const documentModel = require('../models/documentModel');
    for (const doc of attachedDocs) {
      await documentModel.create({
        user_id: req.user.id,
        application_id: application.id,
        name: doc.name || 'Renewal_Document.pdf',
        category: doc.category || 'Renewal Requirement',
        status: 'pending',
        size: doc.size || '1.0 MB',
        file_path: `/uploads/${doc.name || 'Renewal_Document.pdf'}`,
        file_data: doc.fileData || null,
        mime_type: doc.mimeType || 'application/pdf',
      });
    }

    // Immutable audit trail
    try {
      const auditLogModel = require('../models/auditLogModel');
      await auditLogModel.recordAuditLog({
        actorId: req.user.email || String(req.user.id),
        actorRole: 'student',
        action: 'SCHOLARSHIP_RENEWAL_SUBMITTED',
        previousState: registry?.status || 'Active Scholar',
        newState: 'Renewal Processing',
        entityType: 'renewal',
        entityId: String(application.id),
        rationale: `Continuing scholar renewal submitted for ${termLabel} (GWA ${parsedGwa.toFixed(2)})`,
        ipAddress: req.ip || req.headers['x-forwarded-for'],
        userAgent: req.headers['user-agent'],
      });
    } catch (auditErr) {
      console.warn('[applicationController] Renewal audit warning:', auditErr.message);
    }

    // Notifications for student + QCYDO staff
    try {
      await pool.query(
        `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
         VALUES ($1, $2, $3, 'success', false, 'application_status', '/applications')`,
        [
          req.user.id,
          `Renewal Submitted: ${termLabel}`,
          `Your ${programName} renewal (${application.application_code || renewalCode}) is queued for QCYDO Academic Supervisor review (3 working days).`,
        ]
      );
    } catch (_) {}

    res.status(201).json({
      success: true,
      message: `Scholarship renewal submitted for ${termLabel}!`,
      application,
    });
  } catch (error) {
    console.error('[applicationController] submitScholarshipRenewal error:', error);
    res.status(500).json({ success: false, message: 'Server error submitting scholarship renewal' });
  }
};

module.exports = {
  getMyApplications,
  getApplicationById,
  getApplicationHistory,
  createApplication,
  submitScholarshipRenewal,
  updateStatus,
  sendAwardCertificate,
  resubmitDocument,
  sendSchoolVerificationNotice,
};


