// backend/controllers/documentController.js
const documentModel = require('../models/documentModel');
const pushService = require('../services/pushNotificationService');
const {
  validateUploadedDocumentAsync,
  computeFileHashFromPayload,
} = require('../services/documentValidationService');
const { pool } = require('../config/db');

let cachedReqCategories = null;
let cachedReqCategoriesAt = 0;

async function getConfiguredScholarshipCategories() {
  if (cachedReqCategories && Date.now() - cachedReqCategoriesAt < 5 * 60 * 1000) {
    return cachedReqCategories;
  }
  try {
    const res = await pool.query('SELECT required_documents FROM scholarships');
    const set = new Set();
    for (const row of res.rows || []) {
      const docs = Array.isArray(row.required_documents) ? row.required_documents : [];
      for (const item of docs) {
        const label =
          typeof item === 'string'
            ? item.trim()
            : String(item?.label || item?.name || '').trim();
        if (label) set.add(label);
      }
    }
    cachedReqCategories = Array.from(set);
    cachedReqCategoriesAt = Date.now();
    return cachedReqCategories;
  } catch {
    return [];
  }
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function getStudentProfileForValidation(user) {
  const fallback = {
    id: user?.id,
    name: user?.name || '',
    studentId: user?.student_id || '',
    school: user?.department || '',
    course: user?.major || '',
  };
  if (!user?.id) return fallback;
  try {
    const res = await pool.query(
      'SELECT id, name, student_id, department, major FROM users WHERE id = $1 LIMIT 1',
      [user.id]
    );
    const row = res.rows[0];
    if (!row) return fallback;
    return {
      id: row.id || fallback.id,
      name: row.name || fallback.name,
      studentId: row.student_id || fallback.studentId,
      school: row.department || fallback.school,
      course: row.major || fallback.course,
    };
  } catch {
    return fallback;
  }
}

// @desc   Get documents (role-aware: student gets own, admin can query all or by userId/applicationId)
// @route  GET /api/documents
const getMyDocuments = async (req, res) => {
  try {
    await documentModel.ensureDocumentFeedbackColumns();
    const wantSummary = req.query.summary === '1' || req.query.summary === 'true';

    if (req.user.role !== 'student') {
      if (req.query.applicationId) {
        const docs = await documentModel.findByApplication(req.query.applicationId);
        return res.json(docs);
      }
      if (req.query.userId) {
        const docs = wantSummary
          ? await documentModel.findByUserSummary(Number(req.query.userId))
          : await documentModel.findByUser(Number(req.query.userId));
        return res.json(docs);
      }
      const allDocs = await documentModel.findAll(req.query);
      return res.json(allDocs);
    }

    const documents = wantSummary
      ? await documentModel.findByUserSummary(req.user.id)
      : await documentModel.findByUser(req.user.id);
    res.json(documents);
  } catch (error) {
    console.error('[documentController] getMyDocuments error:', error);
    res.status(500).json({ message: 'Server error fetching documents' });
  }
};

// @desc   Get a single document including full file_data (strictly owner or authorized staff)
// @route  GET /api/documents/:id
const getDocumentById = async (req, res) => {
  try {
    await documentModel.ensureDocumentFeedbackColumns();
    const doc = await documentModel.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: 'Document not found' });
    }
    if (req.user.role === 'student' && doc.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized to access this document.' });
    }
    res.json(doc);
  } catch (error) {
    console.error('[documentController] getDocumentById error:', error);
    res.status(500).json({ message: 'Server error fetching document' });
  }
};

// @desc   Upload a document (authoritative binary validation, classification & screening)
// @route  POST /api/documents
const createDocument = async (req, res) => {
  try {
    const {
      name,
      category,
      size,
      expiryDate,
      applicationId,
      fileData,
      mimeType,
      filePath,
      clientQuality,
    } = req.body || {};

    if (!name || !category) {
      return res.status(400).json({ message: 'Document name and category are required.' });
    }

    const cleanName = String(name).trim().slice(0, 240);
    const cleanCategory = String(category).trim().slice(0, 95);

    if (req.user.role === 'student' && !fileData) {
      return res.status(422).json({
        success: false,
        message: 'Please attach or scan a valid PDF, JPEG, or PNG document before uploading.',
        validation: {
          accepted: false,
          verificationStatus: 'rejected',
          detectedCategory: 'Missing File',
          detectionConfidence: 0,
          qualityScore: 0,
          issues: [
            {
              code: 'empty_file',
              severity: 'error',
              message: 'No file data was included in the upload request.',
              fixHint: 'Choose a PDF, JPEG, or PNG file or capture one with the Document Scanner.',
            },
          ],
        },
      });
    }

    let validation = null;
    if (fileData) {
      const fileHash = computeFileHashFromPayload(fileData);
      const existingHashMatch = fileHash ? await documentModel.findDuplicateByHash(fileHash) : null;
      const studentProfile = await getStudentProfileForValidation(req.user);
      const allowedCategories = await getConfiguredScholarshipCategories();
      let existingUserDocs = [];
      try {
        existingUserDocs = await documentModel.findByUserSummary(req.user.id);
      } catch {
        existingUserDocs = [];
      }

      validation = await validateUploadedDocumentAsync({
        fileData,
        fileName: cleanName,
        declaredMimeType: mimeType || '',
        expectedCategory: cleanCategory,
        allowedCategories,
        studentProfile,
        clientQuality: clientQuality || null,
        existingHashMatch,
        existingUserDocs,
        visionAnalyzer: req._visionAnalyzer || null,
        ocrRunner: req._ocrRunner || null,
      });

      // Safe non-PII diagnostic log (never logs image bytes, OCR text, or student info)
      console.info(
        '[documentController] validation:',
        JSON.stringify({
          route: 'POST /api/documents',
          validationVersion: '2026.12.06-v2',
          visionProvider: validation.visionProvider,
          accepted: validation.accepted,
          verificationStatus: validation.verificationStatus,
          documentMatch: validation.documentMatch,
          detectedCategory: validation.detectedCategory,
        })
      );

      if (!validation.accepted) {
        try {
          const auditLogModel = require('../models/auditLogModel');
          await auditLogModel.recordAuditLog({
            actorId: req.user.email || String(req.user.id),
            actorRole: req.user.role || 'student',
            action: 'DOCUMENT_VALIDATION_REJECTED',
            previousState: 'none',
            newState: validation.verificationStatus || 'rejected',
            entityType: 'document',
            entityId: '0',
            rationale: `${cleanCategory}: ${(validation.issues || []).map((i) => i.code).join(', ') || 'rejected'}`,
            ipAddress: req.ip || req.headers['x-forwarded-for'],
            userAgent: req.headers['user-agent'],
          });
        } catch (auditErr) {
          console.warn('[documentController] Validation rejection audit warning:', auditErr.message);
        }

        return res.status(422).json({
          success: false,
          message: validation.userMessage,
          validation: {
            accepted: false,
            verificationStatus: validation.verificationStatus,
            statusLabel: validation.statusLabel,
            contentRecognition: validation.contentRecognition,
            readability: validation.readability,
            ocrEngine: validation.ocrEngine,
            requiredDocument: validation.requiredDocument || cleanCategory,
            detectedContent: validation.detectedContent || validation.detectedCategory,
            documentMatch: validation.documentMatch || 'failed',
            visionProvider: validation.visionProvider || 'local-pixel-vision',
            detectedCategory: validation.detectedCategory,
            detectionConfidence: validation.detectionConfidence,
            qualityScore: validation.qualityScore,
            checks: validation.checks || null,
            issues: validation.issues,
            flags: validation.flags,
            userMessage: validation.userMessage,
          },
        });
      }
    }

    // Student uploads ALWAYS enter as 'pending' — only authorized human staff can mark 'verified'
    const initialStatus = req.user.role === 'student' ? 'pending' : (req.body.status || 'pending');
    const document = await documentModel.create({
      user_id: req.user.id,
      application_id: applicationId || null,
      name: cleanName,
      category: cleanCategory,
      status: initialStatus,
      size: validation ? formatFileSize(validation.byteSize) : (size || '1.2 MB'),
      file_data: fileData || null,
      file_path: validation?.safeFilename ? `/uploads/${validation.safeFilename}` : (filePath || null),
      mime_type: validation?.verifiedMimeType || mimeType || 'application/pdf',
      expiry_date: expiryDate || null,
      file_hash: validation?.fileHash || null,
      verification_status: validation
        ? validation.verificationStatus
        : initialStatus === 'verified'
        ? 'verified'
        : 'accepted_for_review',
      detected_category: validation?.detectedCategory || null,
      detection_confidence: validation?.detectionConfidence ?? null,
      quality_score: validation?.qualityScore ?? null,
      ocr_summary: validation?.ocrSummary || null,
      validation_flags: validation
        ? { ...validation.flags, issues: validation.issues }
        : null,
      safe_filename: validation?.safeFilename || null,
      perceptual_hash: validation?.perceptualHash || null,
    });

    try {
      const auditLogModel = require('../models/auditLogModel');
      await auditLogModel.recordAuditLog({
        actorId: req.user.email || String(req.user.id),
        actorRole: req.user.role || 'student',
        action: 'DOCUMENT_UPLOADED_SCREENED',
        previousState: 'none',
        newState: document.verification_status || 'accepted_for_review',
        entityType: 'document',
        entityId: String(document.id),
        rationale: validation
          ? `Screened as ${validation.detectedCategory} (quality ${validation.qualityScore}/100, status ${validation.verificationStatus})`
          : `Uploaded metadata for ${cleanCategory}`,
        ipAddress: req.ip || req.headers['x-forwarded-for'],
        userAgent: req.headers['user-agent'],
      });
    } catch (auditErr) {
      console.warn('[documentController] Upload audit warning:', auditErr.message);
    }

    res.status(201).json({
      ...document,
      validation: validation
        ? {
            accepted: true,
            verificationStatus: validation.verificationStatus,
            validationStatus: validation.validationStatus,
            statusLabel: validation.statusLabel,
            contentRecognition: validation.contentRecognition,
            readability: validation.readability,
            ocrEngine: validation.ocrEngine,
            requiredDocument: validation.requiredDocument || cleanCategory,
            detectedContent: validation.detectedContent || validation.detectedCategory,
            detectedDocumentType: validation.detectedDocumentType || validation.detectedCategory,
            recognitionConfidence: validation.recognitionConfidence ?? validation.detectionConfidence,
            documentMatch: validation.documentMatch || 'passed',
            requirementMatch: validation.requirementMatch || validation.documentMatch || 'passed',
            visionProvider: validation.visionProvider || 'local-pixel-vision',
            detectedCategory: validation.detectedCategory,
            detectionConfidence: validation.detectionConfidence,
            qualityScore: validation.qualityScore,
            qualityAssessment: validation.qualityAssessment || null,
            extractedFields: validation.extractedFields || null,
            identityMatch: validation.identityMatch || null,
            academicConsistency: validation.academicConsistency || null,
            fraudRiskLevel: validation.fraudRiskLevel || 'Low Risk',
            riskIndicators: validation.riskIndicators || [],
            recommendedAction: validation.recommendedAction || 'accept_for_staff_review',
            checks: validation.checks || null,
            issues: validation.issues,
            flags: validation.flags,
            userMessage: validation.userMessage,
          }
        : null,
    });
  } catch (error) {
    console.error('[documentController] createDocument error:', error);
    res.status(500).json({ message: 'Server error uploading document' });
  }
};

// @desc   Authorized reviewer updates document verification status & exact feedback
// @route  PATCH /api/documents/:id/feedback
const reviewDocumentFeedback = async (req, res) => {
  try {
    if (req.user.role === 'student') {
      return res.status(403).json({ message: 'Only authorized QCYDO or partner school reviewers can verify documents.' });
    }

    const existing = await documentModel.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Document not found.' });
    }

    const { status, feedback, reviewerFeedback } = req.body || {};
    const allowedStatuses = ['verified', 'pending', 'rejected', 'needs_clarification', 'resubmission_requested'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Status must be verified, pending, rejected, needs_clarification, or resubmission_requested.' });
    }

    const mappedStatus =
      status === 'resubmission_requested'
        ? 'rejected'
        : status === 'needs_clarification'
        ? 'pending'
        : status;
    const mappedVerificationStatus =
      status === 'resubmission_requested'
        ? 'needs_resubmission'
        : status === 'needs_clarification'
        ? 'needs_clarification'
        : undefined;

    const feedbackText = String(reviewerFeedback ?? feedback ?? '').trim();
    if ((mappedStatus === 'rejected' || status === 'needs_clarification') && !feedbackText) {
      return res.status(400).json({ message: 'Please provide specific correction or clarification feedback.' });
    }

    const updated = await documentModel.updateReviewFeedback(existing.id, {
      status: mappedStatus,
      verificationStatus: mappedVerificationStatus,
      reviewerFeedback: feedbackText || null,
      reviewedBy: req.user.id,
      reviewerName: req.user.name || req.user.role,
    });

    // Record immutable audit log
    try {
      const auditLogModel = require('../models/auditLogModel');
      await auditLogModel.recordAuditLog({
        actorId: req.user.email || String(req.user.id),
        actorRole: req.user.role,
        action: `DOCUMENT_${status.toUpperCase()}`,
        previousState: existing.status,
        newState: status,
        entityType: 'document',
        entityId: String(existing.id),
        rationale: feedbackText || `Document marked ${status}`,
        ipAddress: req.ip || req.headers['x-forwarded-for'],
        userAgent: req.headers['user-agent'],
      });
    } catch (auditErr) {
      console.warn('[documentController] Audit warning:', auditErr.message);
    }

    // Notify student of verification result
    try {
      const notifTitle =
        status === 'rejected'
          ? `Action Needed: ${existing.name} Needs Correction`
          : status === 'verified'
          ? `Document Approved: ${existing.name}`
          : `Document Under Review: ${existing.name}`;
      const notifMsg =
        status === 'rejected'
          ? `Reviewer feedback: ${feedbackText}. Open Document Vault to scan and resubmit a corrected copy.`
          : feedbackText || `Your ${existing.category} (${existing.name}) has been marked as ${status}.`;

      const notifRes = await pool.query(
        `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
         VALUES ($1, $2, $3, $4, false, 'document_review', '/vault')
         RETURNING id`,
        [existing.user_id, notifTitle, notifMsg, status === 'rejected' ? 'warning' : 'success']
      );
      void pushService.sendPushToUser(existing.user_id, {
        notificationId: notifRes.rows[0]?.id,
        title: notifTitle,
        message: notifMsg,
        category: 'document_review',
        link: '/vault',
        dedupKey: `doc-review:${existing.id}:${status}`,
      });
    } catch (notifErr) {
      console.warn('[documentController] Notification warning:', notifErr.message);
    }

    res.json({ success: true, document: updated });
  } catch (error) {
    console.error('[documentController] reviewDocumentFeedback error:', error);
    res.status(500).json({ message: 'Server error saving document verification feedback' });
  }
};

// @desc   Student resubmits a corrected replacement for a rejected/pending document
// @route  POST /api/documents/:id/resubmit
const resubmitVaultDocument = async (req, res) => {
  try {
    await documentModel.ensureDocumentFeedbackColumns();
    const original = await documentModel.findById(req.params.id);
    if (!original) {
      return res.status(404).json({ message: 'Original document not found.' });
    }
    if (req.user.role === 'student' && original.user_id !== req.user.id) {
      return res.status(403).json({ message: 'You can only resubmit your own documents.' });
    }
    if (original.status === 'verified') {
      return res.status(400).json({ message: 'This document is already approved and does not need resubmission.' });
    }

    const { name, size, fileData, mimeType, category, clientQuality } = req.body || {};
    if (!fileData) {
      return res.status(400).json({ message: 'Please scan or attach a replacement file.' });
    }

    const replacementName = String(name || original.name).trim().slice(0, 240);
    const replacementCategory = String(category || original.category).trim().slice(0, 95);

    const fileHash = computeFileHashFromPayload(fileData);
    const existingHashMatch = fileHash
      ? await documentModel.findDuplicateByHash(fileHash, original.id)
      : null;
    const studentProfile = await getStudentProfileForValidation(req.user);
    const allowedCategories = await getConfiguredScholarshipCategories();

    const validation = await validateUploadedDocumentAsync({
      fileData,
      fileName: replacementName,
      declaredMimeType: mimeType || '',
      expectedCategory: replacementCategory,
      allowedCategories,
      studentProfile,
      clientQuality: clientQuality || null,
      existingHashMatch,
      visionAnalyzer: req._visionAnalyzer || null,
      ocrRunner: req._ocrRunner || null,
    });

    if (!validation.accepted) {
      return res.status(422).json({
        success: false,
        message: validation.userMessage,
        validation: {
          accepted: false,
          verificationStatus: validation.verificationStatus,
          statusLabel: validation.statusLabel,
          contentRecognition: validation.contentRecognition,
          readability: validation.readability,
          ocrEngine: validation.ocrEngine,
          requiredDocument: validation.requiredDocument || replacementCategory,
          detectedContent: validation.detectedContent || validation.detectedCategory,
          documentMatch: validation.documentMatch || 'failed',
          visionProvider: validation.visionProvider || 'local-pixel-vision',
          detectedCategory: validation.detectedCategory,
          detectionConfidence: validation.detectionConfidence,
          qualityScore: validation.qualityScore,
          checks: validation.checks || null,
          issues: validation.issues,
          flags: validation.flags,
          userMessage: validation.userMessage,
        },
      });
    }

    // Create a linked new pending submission while preserving historical original record
    const replacement = await documentModel.create({
      user_id: original.user_id,
      application_id: original.application_id,
      name: replacementName,
      category: replacementCategory,
      status: 'pending',
      size: formatFileSize(validation.byteSize) || size || '1.0 MB',
      file_data: fileData,
      file_path: `/uploads/${validation.safeFilename}`,
      mime_type: validation.verifiedMimeType || mimeType || 'application/pdf',
      resubmission_of_id: original.id,
      file_hash: validation.fileHash,
      verification_status: validation.verificationStatus,
      detected_category: validation.detectedCategory,
      detection_confidence: validation.detectionConfidence,
      quality_score: validation.qualityScore,
      ocr_summary: validation.ocrSummary,
      validation_flags: { ...validation.flags, issues: validation.issues },
      safe_filename: validation.safeFilename,
    });

    // Record audit entry
    try {
      const auditLogModel = require('../models/auditLogModel');
      await auditLogModel.recordAuditLog({
        actorId: req.user.email || String(req.user.id),
        actorRole: req.user.role || 'student',
        action: 'DOCUMENT_RESUBMITTED',
        previousState: original.status,
        newState: 'pending',
        entityType: 'document',
        entityId: String(replacement.id),
        rationale: `Replacement uploaded for document #${original.id} (${original.name})`,
        ipAddress: req.ip || req.headers['x-forwarded-for'],
        userAgent: req.headers['user-agent'],
      });
    } catch (auditErr) {
      console.warn('[documentController] Resubmit audit warning:', auditErr.message);
    }

    // Notify QCYDO reviewers in a single batch INSERT (eliminates N+1 per-staff loop)
    try {
      await pool.query(
        `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
         SELECT id, $1, $2, 'info', false, 'document_review', '/admin/review-queue'
         FROM users
         WHERE role IN ('admin', 'system_admin', 'school_coordinator')`,
        [
          `Document Resubmitted: ${replacement.category}`,
          `${req.user.name || 'Student'} uploaded a corrected copy (${replacement.name}) replacing flagged file #${original.id}.`,
        ]
      );
    } catch (notifErr) {
      console.warn('[documentController] Resubmit notify warning:', notifErr.message);
    }

    res.status(201).json({
      success: true,
      message: validation.userMessage || 'Corrected document submitted for verification.',
      document: replacement,
      replacedDocumentId: original.id,
      validation: {
        accepted: true,
        verificationStatus: validation.verificationStatus,
        statusLabel: validation.statusLabel,
        contentRecognition: validation.contentRecognition,
        readability: validation.readability,
        ocrEngine: validation.ocrEngine,
        requiredDocument: validation.requiredDocument || replacementCategory,
        detectedContent: validation.detectedContent || validation.detectedCategory,
        documentMatch: validation.documentMatch || 'passed',
        visionProvider: validation.visionProvider || 'local-pixel-vision',
        detectedCategory: validation.detectedCategory,
        detectionConfidence: validation.detectionConfidence,
        qualityScore: validation.qualityScore,
        checks: validation.checks || null,
        issues: validation.issues,
        flags: validation.flags,
        userMessage: validation.userMessage,
      },
    });
  } catch (error) {
    console.error('[documentController] resubmitVaultDocument error:', error);
    res.status(500).json({ message: 'Server error resubmitting document' });
  }
};

// @desc   Get verification & audit history for a document (owner or authorized staff only)
// @route  GET /api/documents/:id/history
const getDocumentHistory = async (req, res) => {
  try {
    await documentModel.ensureDocumentFeedbackColumns();
    const doc = await documentModel.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: 'Document not found' });
    }
    if (req.user.role === 'student' && doc.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized to access this document history.' });
    }

    const entityIds = [String(doc.id)];
    if (doc.resubmission_of_id) {
      entityIds.push(String(doc.resubmission_of_id));
    }

    let history = [];
    try {
      const result = await pool.query(
        `SELECT id, actor_id, actor_role, action, previous_state, new_state, entity_id, rationale, timestamp
         FROM audit_logs
         WHERE entity_type = 'document' AND entity_id = ANY($1::text[])
         ORDER BY timestamp DESC
         LIMIT 50`,
        [entityIds]
      );
      history = result.rows;
    } catch (err) {
      console.warn('[documentController] getDocumentHistory query warning:', err.message);
    }

    res.json({
      documentId: doc.id,
      verificationStatus: doc.verification_status || doc.status,
      history,
    });
  } catch (error) {
    console.error('[documentController] getDocumentHistory error:', error);
    res.status(500).json({ message: 'Server error fetching document history' });
  }
};

// @desc   Manual document category reclassification when automatic recognition is uncertain
// @route  PATCH /api/documents/:id/category
const updateDocumentCategory = async (req, res) => {
  try {
    await documentModel.ensureDocumentFeedbackColumns();
    const existing = await documentModel.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Document not found.' });
    }
    if (req.user.role === 'student' && existing.user_id !== req.user.id) {
      return res.status(403).json({ message: 'You can only update your own documents.' });
    }
    if (existing.status === 'verified') {
      return res.status(400).json({ message: 'Verified documents cannot be reclassified.' });
    }

    const nextCategory = String(req.body?.category || '').trim().slice(0, 95);
    if (!nextCategory) {
      return res.status(400).json({ message: 'A valid document category is required.' });
    }

    const updated = await documentModel.updateCategory(existing.id, nextCategory);

    try {
      const auditLogModel = require('../models/auditLogModel');
      await auditLogModel.recordAuditLog({
        actorId: req.user.email || String(req.user.id),
        actorRole: req.user.role || 'student',
        action: 'DOCUMENT_CATEGORY_UPDATED',
        previousState: existing.category,
        newState: nextCategory,
        entityType: 'document',
        entityId: String(existing.id),
        rationale: `Manual classification updated from "${existing.category}" to "${nextCategory}" (routed for staff review)`,
        ipAddress: req.ip || req.headers['x-forwarded-for'],
        userAgent: req.headers['user-agent'],
      });
    } catch (auditErr) {
      console.warn('[documentController] Category update audit warning:', auditErr.message);
    }

    res.json({ success: true, document: updated });
  } catch (error) {
    console.error('[documentController] updateDocumentCategory error:', error);
    res.status(500).json({ message: 'Server error updating document category' });
  }
};

// @desc   Delete a document (owner or admin only)
// @route  DELETE /api/documents/:id
const deleteDocument = async (req, res) => {
  try {
    const existing = await documentModel.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Document not found' });
    if (req.user.role === 'student' && existing.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized to delete this document.' });
    }
    const removed = await documentModel.remove(req.params.id);
    if (!removed) return res.status(404).json({ message: 'Document not found' });
    res.json({ message: 'Document deleted', id: removed.id });
  } catch (error) {
    console.error('[documentController] deleteDocument error:', error);
    res.status(500).json({ message: 'Server error deleting document' });
  }
};

module.exports = {
  getMyDocuments,
  getDocumentById,
  getDocumentHistory,
  createDocument,
  reviewDocumentFeedback,
  updateDocumentCategory,
  resubmitVaultDocument,
  deleteDocument,
};
