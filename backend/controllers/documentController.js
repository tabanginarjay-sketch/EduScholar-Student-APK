// backend/controllers/documentController.js
const documentModel = require('../models/documentModel');
const { pool } = require('../config/db');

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

// @desc   Upload a document (metadata + optional fileData)
// @route  POST /api/documents
const createDocument = async (req, res) => {
  try {
    const { name, category, size, expiryDate, applicationId, fileData, mimeType, filePath } = req.body;
    if (!name || !category) {
      return res.status(400).json({ message: 'Document name and category are required.' });
    }
    // Student uploads always enter as 'pending' for authorized reviewer verification
    const initialStatus = req.user.role === 'student' ? 'pending' : (req.body.status || 'verified');
    const document = await documentModel.create({
      user_id: req.user.id,
      application_id: applicationId || null,
      name: String(name).trim().slice(0, 240),
      category: String(category).trim().slice(0, 95),
      status: initialStatus,
      size: size || '1.2 MB',
      file_data: fileData || null,
      file_path: filePath || null,
      mime_type: mimeType || 'application/pdf',
      expiry_date: expiryDate || null,
    });
    res.status(201).json(document);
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
    if (!['verified', 'pending', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be verified, pending, or rejected.' });
    }

    const feedbackText = String(reviewerFeedback ?? feedback ?? '').trim();
    if (status === 'rejected' && !feedbackText) {
      return res.status(400).json({ message: 'Please provide specific correction feedback when rejecting a document.' });
    }

    const updated = await documentModel.updateReviewFeedback(existing.id, {
      status,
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

      await pool.query(
        `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
         VALUES ($1, $2, $3, $4, false, 'document_review', '/vault')`,
        [existing.user_id, notifTitle, notifMsg, status === 'rejected' ? 'warning' : 'success']
      );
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

    const { name, size, fileData, mimeType, category } = req.body || {};
    if (!fileData) {
      return res.status(400).json({ message: 'Please scan or attach a replacement file.' });
    }

    // Create a linked new pending submission while preserving historical original record
    const replacement = await documentModel.create({
      user_id: original.user_id,
      application_id: original.application_id,
      name: String(name || original.name).trim().slice(0, 240),
      category: String(category || original.category).trim().slice(0, 95),
      status: 'pending',
      size: size || '1.0 MB',
      file_data: fileData,
      file_path: `/uploads/${String(name || original.name).trim()}`,
      mime_type: mimeType || 'application/pdf',
      resubmission_of_id: original.id,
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
      message: 'Corrected document submitted for verification.',
      document: replacement,
      replacedDocumentId: original.id,
    });
  } catch (error) {
    console.error('[documentController] resubmitVaultDocument error:', error);
    res.status(500).json({ message: 'Server error resubmitting document' });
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
  createDocument,
  reviewDocumentFeedback,
  resubmitVaultDocument,
  deleteDocument,
};
