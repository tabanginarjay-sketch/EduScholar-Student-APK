// backend/models/documentModel.js
const { pool } = require('../config/db');
const { encryptSensitiveText, decryptSensitiveText } = require('../utils/fieldCrypto');

function hydrateDocumentRow(row) {
  if (!row) return row;
  if (row.file_data && typeof row.file_data === 'string') {
    return { ...row, file_data: decryptSensitiveText(row.file_data) };
  }
  return row;
}

let feedbackColsReady = false;
let feedbackColsPromise = null;
async function ensureDocumentFeedbackColumns() {
  if (feedbackColsReady) return;
  if (feedbackColsPromise) return feedbackColsPromise;
  feedbackColsPromise = (async () => {
    try {
      await pool.query(`
        ALTER TABLE documents
          ADD COLUMN IF NOT EXISTS reviewer_feedback TEXT,
          ADD COLUMN IF NOT EXISTS reviewed_by INTEGER,
          ADD COLUMN IF NOT EXISTS reviewer_name VARCHAR(160),
          ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS resubmission_of_id INTEGER,
          ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64),
          ADD COLUMN IF NOT EXISTS verification_status VARCHAR(32),
          ADD COLUMN IF NOT EXISTS detected_category VARCHAR(120),
          ADD COLUMN IF NOT EXISTS detection_confidence NUMERIC(4,2),
          ADD COLUMN IF NOT EXISTS quality_score INTEGER,
          ADD COLUMN IF NOT EXISTS ocr_summary TEXT,
          ADD COLUMN IF NOT EXISTS validation_flags JSONB,
          ADD COLUMN IF NOT EXISTS safe_filename VARCHAR(255),
          ADD COLUMN IF NOT EXISTS perceptual_hash VARCHAR(32);
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_documents_file_hash ON documents (file_hash);
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_documents_perceptual_hash ON documents (perceptual_hash);
      `);
      feedbackColsReady = true;
    } catch (err) {
      console.warn('[documentModel] Feedback columns check warning:', err.message);
    } finally {
      feedbackColsPromise = null;
    }
  })();
  return feedbackColsPromise;
}

const findAll = async (filters = {}) => {
  try {
    const clauses = [];
    const values = [];
    let i = 1;

    if (filters.userId) {
      clauses.push(`d.user_id = $${i++}`);
      values.push(filters.userId);
    }
    if (filters.applicationId) {
      clauses.push(`d.application_id = $${i++}`);
      values.push(filters.applicationId);
    }
    if (filters.category) {
      clauses.push(`d.category = $${i++}`);
      values.push(filters.category);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT d.*, u.name as user_name, u.email as user_email, u.student_id
       FROM documents d
       LEFT JOIN users u ON d.user_id = u.id
       ${where}
       ORDER BY d.upload_date DESC, d.id DESC`,
      values
    );
    return result.rows;
  } catch (err) {
    console.error('[documentModel] findAll query error:', err.message);
    return [];
  }
};

const findByUser = async (userId) => {
  try {
    await ensureDocumentFeedbackColumns();
    const result = await pool.query(
      'SELECT * FROM documents WHERE user_id = $1 ORDER BY upload_date DESC, id DESC',
      [userId]
    );
    return result.rows.map(hydrateDocumentRow);
  } catch (err) {
    console.error('[documentModel] findByUser error:', err.message);
    return [];
  }
};

// Lightweight metadata projection omitting heavy base64 `file_data` blobs for list/dashboard views
const findByUserSummary = async (userId) => {
  try {
    await ensureDocumentFeedbackColumns();
    const result = await pool.query(
      `SELECT id, user_id, application_id, name, category, upload_date, status, size,
              file_path, mime_type, expiry_date, reviewer_feedback, reviewed_by,
              reviewer_name, reviewed_at, resubmission_of_id,
              file_hash, verification_status, detected_category, detection_confidence,
              quality_score, ocr_summary, validation_flags, safe_filename,
              (file_data IS NOT NULL) AS has_file_data
       FROM documents
       WHERE user_id = $1
       ORDER BY upload_date DESC, id DESC`,
      [userId]
    );
    return result.rows;
  } catch (err) {
    console.error('[documentModel] findByUserSummary error:', err.message);
    return [];
  }
};

const findByApplication = async (applicationId) => {
  try {
    const result = await pool.query(
      'SELECT * FROM documents WHERE application_id = $1 ORDER BY upload_date DESC, id DESC',
      [applicationId]
    );
    return result.rows;
  } catch (err) {
    console.error('[documentModel] findByApplication error:', err.message);
    return [];
  }
};

const findById = async (id) => {
  try {
    const result = await pool.query('SELECT * FROM documents WHERE id = $1', [id]);
    return hydrateDocumentRow(result.rows[0]);
  } catch (err) {
    console.error('[documentModel] findById error:', err.message);
    return null;
  }
};

const findDuplicateByHash = async (fileHash, excludeId = null) => {
  if (!fileHash) return null;
  try {
    await ensureDocumentFeedbackColumns();
    const result = await pool.query(
      `SELECT id, user_id, name, category, status, upload_date
       FROM documents
       WHERE file_hash = $1
         AND status <> 'rejected'
         AND ($2::integer IS NULL OR id <> $2)
       ORDER BY id DESC
       LIMIT 1`,
      [fileHash, excludeId ? Number(excludeId) : null]
    );
    return result.rows[0] || null;
  } catch (err) {
    console.error('[documentModel] findDuplicateByHash error:', err.message);
    return null;
  }
};

const findSimilarByPerceptualHash = async (perceptualHash, excludeId = null) => {
  if (!perceptualHash) return null;
  try {
    const { hammingDistanceHex } = require('../services/documentVisualService');
    await ensureDocumentFeedbackColumns();
    const result = await pool.query(
      `SELECT id, user_id, name, category, status, perceptual_hash
       FROM documents
       WHERE perceptual_hash IS NOT NULL
         AND status <> 'rejected'
         AND ($1::integer IS NULL OR id <> $1)
       ORDER BY id DESC
       LIMIT 200`,
      [excludeId ? Number(excludeId) : null]
    );
    for (const row of result.rows) {
      if (hammingDistanceHex(perceptualHash, row.perceptual_hash) <= 6) {
        return row;
      }
    }
    return null;
  } catch (err) {
    console.error('[documentModel] findSimilarByPerceptualHash error:', err.message);
    return null;
  }
};

const create = async (data) => {
  try {
    await ensureDocumentFeedbackColumns();
    const serializedFlags =
      data.validation_flags == null
        ? null
        : typeof data.validation_flags === 'string'
        ? data.validation_flags
        : JSON.stringify(data.validation_flags);

    const result = await pool.query(
      `INSERT INTO documents (
         user_id, application_id, name, category, upload_date, status, size,
         file_path, file_data, mime_type, expiry_date, resubmission_of_id,
         file_hash, verification_status, detected_category, detection_confidence,
         quality_score, ocr_summary, validation_flags, safe_filename, perceptual_hash
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20,$21)
       RETURNING *`,
      [
        data.user_id,
        data.application_id || null,
        data.name || 'Attachment.pdf',
        data.category || 'general',
        data.upload_date || new Date().toISOString().split('T')[0],
        data.status || 'pending',
        data.size || '1.2 MB',
        data.file_path || null,
        data.file_data ? encryptSensitiveText(data.file_data) : null,
        data.mime_type || 'application/pdf',
        data.expiry_date || null,
        data.resubmission_of_id || null,
        data.file_hash || null,
        data.verification_status || (data.status === 'verified' ? 'verified' : 'accepted_for_review'),
        data.detected_category || null,
        data.detection_confidence != null ? Number(data.detection_confidence) : null,
        data.quality_score != null ? Number(data.quality_score) : null,
        data.ocr_summary || null,
        serializedFlags,
        data.safe_filename || null,
        data.perceptual_hash || null,
      ]
    );
    return hydrateDocumentRow(result.rows[0]);
  } catch (err) {
    console.error('[documentModel] create error:', err.message);
    throw err;
  }
};

const updateReviewFeedback = async (id, { status, verificationStatus, reviewerFeedback, reviewedBy, reviewerName }) => {
  await ensureDocumentFeedbackColumns();
  const safeStatus = ['verified', 'pending', 'rejected'].includes(status) ? status : 'pending';
  const nextVerificationStatus =
    verificationStatus ||
    (safeStatus === 'verified'
      ? 'verified'
      : safeStatus === 'rejected'
      ? 'rejected'
      : 'needs_manual_review');
  const result = await pool.query(
    `UPDATE documents
     SET status = $2,
         verification_status = $3,
         reviewer_feedback = $4,
         reviewed_by = $5,
         reviewer_name = $6,
         reviewed_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, safeStatus, nextVerificationStatus, reviewerFeedback || null, reviewedBy || null, reviewerName || null]
  );
  return result.rows[0] || null;
};

const updateCategory = async (id, category) => {
  await ensureDocumentFeedbackColumns();
  const result = await pool.query(
    `UPDATE documents
     SET category = $2,
         verification_status = CASE WHEN status = 'verified' THEN 'verified' ELSE 'needs_manual_review' END
     WHERE id = $1
     RETURNING *`,
    [id, String(category).trim().slice(0, 95)]
  );
  return hydrateDocumentRow(result.rows[0] || null);
};

const remove = async (id) => {
  try {
    const result = await pool.query('DELETE FROM documents WHERE id = $1 RETURNING id', [id]);
    return result.rows[0];
  } catch (err) {
    console.error('[documentModel] remove error:', err.message);
    return null;
  }
};

module.exports = {
  ensureDocumentFeedbackColumns,
  findAll,
  findByUser,
  findByUserSummary,
  findByApplication,
  findById,
  findDuplicateByHash,
  findSimilarByPerceptualHash,
  create,
  updateReviewFeedback,
  updateCategory,
  remove,
};
