// backend/models/userModel.js
const { pool } = require('../config/db');

const findByEmail = async (email) => {
  const result = await pool.query(
    `SELECT u.*, a.application_code, a.reference_id, a.id as application_id
     FROM users u
     LEFT JOIN (
       SELECT DISTINCT ON (user_id) user_id, id, application_code, reference_id
       FROM applications
       ORDER BY user_id, id DESC
     ) a ON a.user_id = u.id
     WHERE LOWER(u.email) = LOWER($1)`,
    [email.trim()]
  );
  return result.rows[0];
};

const findById = async (id) => {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.student_id, u.department, u.major, u.gpa, u.financial_aid_year,
            u.avatar, u.phone, u.address, u.barangay, u.district, u.city, u.province, u.zip_code,
            u.is_pwd, u.is_solo_parent, u.is_indigenous, u.is_4ps, u.is_kasambahay_or_toda, u.is_email_verified,
            u.mpin_enabled, u.status, u.created_at,
            a.application_code, a.reference_id, a.id as application_id
     FROM users u
     LEFT JOIN (
       SELECT DISTINCT ON (user_id) user_id, id, application_code, reference_id
       FROM applications
       ORDER BY user_id, id DESC
     ) a ON a.user_id = u.id
     WHERE u.id = $1`,
    [id]
  );
  return result.rows[0];
};

const create = async ({ name, email, hashedPassword, role = 'student' }) => {
  const result = await pool.query(
    `INSERT INTO users (name, email, password, role, is_email_verified, status)
     VALUES ($1, $2, $3, $4, FALSE, 'pending')
     RETURNING id, name, email, role, is_email_verified, status, created_at`,
    [name, email.toLowerCase().trim(), hashedPassword, role]
  );
  return result.rows[0];
};

const verifyEmail = async (email) => {
  const result = await pool.query(
    `UPDATE users 
     SET is_email_verified = TRUE, status = 'active', updated_at = NOW() 
     WHERE LOWER(email) = LOWER($1) 
     RETURNING id, name, email, role, is_email_verified, status`,
    [email.trim()]
  );
  return result.rows[0];
};

const updateProfile = async (id, fields) => {
  const clauses = [];
  const values = [];
  let i = 1;
  const allowed = [
    'name', 'student_id', 'department', 'major', 'gpa', 'financial_aid_year',
    'avatar', 'phone', 'address', 'barangay', 'district', 'city', 'province', 'zip_code',
    'is_pwd', 'is_solo_parent', 'is_indigenous', 'is_4ps', 'is_kasambahay_or_toda', 'status'
  ];

  for (const key of allowed) {
    if (fields[key] !== undefined) {
      clauses.push(`${key} = $${i++}`);
      values.push(fields[key]);
    }
  }
  if (!clauses.length) return findById(id);
  values.push(id);
  await pool.query(`UPDATE users SET ${clauses.join(', ')}, updated_at = NOW() WHERE id = $${i}`, values);
  return findById(id);
};

const updatePassword = async (email, hashedPassword) => {
  const result = await pool.query(
    `UPDATE users 
     SET password = $1, updated_at = NOW() 
     WHERE LOWER(email) = LOWER($2) 
     RETURNING id, name, email, role, status`,
    [hashedPassword, email.toLowerCase().trim()]
  );
  return result.rows[0];
};

const saveFcmToken = async (userId, token) => {
  try {
    await pool.query(`UPDATE users SET fcm_token = $1, updated_at = NOW() WHERE id = $2`, [token, userId]);
  } catch (err) {
    if (err.code === '42703') { // Column does not exist
      await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS fcm_token TEXT`);
      await pool.query(`UPDATE users SET fcm_token = $1, updated_at = NOW() WHERE id = $2`, [token, userId]);
    } else {
      throw err;
    }
  }
};

const getFcmToken = async (userId) => {
  try {
    const result = await pool.query(`SELECT fcm_token FROM users WHERE id = $1`, [userId]);
    return result.rows[0]?.fcm_token || null;
  } catch (err) {
    return null;
  }
};

const setMpin = async (userId, { mpinHash, deviceTokenHash }) => {
  await pool.query(
    `UPDATE users
     SET mpin_hash = $1,
         mpin_device_token_hash = $2,
         mpin_enabled = TRUE,
         mpin_failed_attempts = 0,
         mpin_locked_until = NULL,
         mpin_updated_at = NOW(),
         updated_at = NOW()
     WHERE id = $3`,
    [mpinHash, deviceTokenHash, userId]
  );
};

const clearMpin = async (userId) => {
  await pool.query(
    `UPDATE users
     SET mpin_hash = NULL,
         mpin_device_token_hash = NULL,
         mpin_enabled = FALSE,
         mpin_failed_attempts = 0,
         mpin_locked_until = NULL,
         updated_at = NOW()
     WHERE id = $1`,
    [userId]
  );
};

const recordMpinFailure = async (userId, { maxAttempts = 5, lockMinutes = 5 } = {}) => {
  const result = await pool.query(
    `UPDATE users
     SET mpin_failed_attempts = COALESCE(mpin_failed_attempts, 0) + 1,
         mpin_locked_until = CASE
           WHEN COALESCE(mpin_failed_attempts, 0) + 1 >= $2 THEN NOW() + ($3 * INTERVAL '1 minute')
           ELSE mpin_locked_until
         END,
         mpin_device_token_hash = CASE
           WHEN COALESCE(mpin_failed_attempts, 0) + 1 >= $2 THEN NULL
           ELSE mpin_device_token_hash
         END,
         updated_at = NOW()
     WHERE id = $1
     RETURNING mpin_failed_attempts, mpin_locked_until`,
    [userId, maxAttempts, lockMinutes]
  );
  return result.rows[0];
};

const resetMpinFailures = async (userId) => {
  await pool.query(
    `UPDATE users
     SET mpin_failed_attempts = 0,
         mpin_locked_until = NULL,
         updated_at = NOW()
     WHERE id = $1`,
    [userId]
  );
};

module.exports = {
  findByEmail,
  findById,
  create,
  verifyEmail,
  updateProfile,
  updatePassword,
  saveFcmToken,
  getFcmToken,
  setMpin,
  clearMpin,
  recordMpinFailure,
  resetMpinFailures,
};
