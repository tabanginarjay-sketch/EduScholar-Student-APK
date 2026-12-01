// backend/tests/helpers/testDb.js
// Isolated PostgreSQL test database harness (NEVER touches production Neon PostgreSQL!).
// Connects strictly to localhost/127.0.0.1 eduscholar_test, mocks outbound SMTP email,
// and creates/cleans synthetic isolated test records per suite.

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// 1. Hard safety assertions before loading backend modules
if (process.env.NODE_ENV !== 'test') {
  throw new Error('SAFETY ABORT: testDb.js may only run with NODE_ENV=test');
}

const forbiddenRemotePattern = /neon\.tech|supabase|railway\.app|render\.com|amazonaws\.com/i;
for (const key of ['DATABASE_URL', 'TEST_DATABASE_URL', 'NEON_DATABASE_URL', 'POSTGRES_URL']) {
  if (process.env[key] && forbiddenRemotePattern.test(process.env[key])) {
    throw new Error(`SAFETY ABORT: ${key} points to a remote/production database.`);
  }
}

// Force isolated local test DB name
process.env.TEST_DB_NAME = process.env.TEST_DB_NAME || 'eduscholar_test';

// 2. Stub external email service before loading routes/controllers so ZERO real emails are sent
const emailService = require('../../services/emailService');
const sentEmails = [];

function stubExternalServices() {
  const capture = (type) => async (...args) => {
    sentEmails.push({ type, args, sentAt: new Date().toISOString() });
    return { success: true, mocked: true };
  };
  for (const method of Object.keys(emailService)) {
    if (typeof emailService[method] === 'function') {
      emailService[method] = capture(method);
    }
  }
}

stubExternalServices();

const { pool, initDb } = require('../../config/db');
const JWT_SECRET = process.env.JWT_SECRET || 'eduscholar_test_jwt_secret_isolated_2026';

let initialized = false;

async function ensureIsolatedTestDb() {
  if (initialized) return;

  // Verify database name at SQL level before any writes
  await initDb();
  const dbCheck = await pool.query('SELECT current_database() AS db_name');
  const activeDb = dbCheck.rows[0]?.db_name;
  if (!activeDb || !/test/i.test(activeDb)) {
    throw new Error(`SAFETY ABORT: Connected database "${activeDb}" is not a test database.`);
  }

  // Ensure document feedback columns & passkey/QR tables exist cleanly
  const documentModel = require('../../models/documentModel');
  if (typeof documentModel.ensureDocumentFeedbackColumns === 'function') {
    await documentModel.ensureDocumentFeedbackColumns();
  }

  initialized = true;
}

function uniqueSuffix() {
  return `${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function signTestToken(user, expiresIn = '2h') {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn }
  );
}

async function createTestUser({
  role = 'student',
  name = 'Synthetic Test Student',
  emailPrefix = 'teststudent',
  password = 'Strong#TestPass2026!',
  status = 'active',
  isVerified = true,
  studentId = null,
} = {}) {
  const tag = uniqueSuffix();
  const email = `${emailPrefix}.${tag}@qcu.edu.ph`.toLowerCase();
  const sid = studentId || (role === 'student' ? `TST-2026-${tag.slice(-6).toUpperCase()}` : null);
  const hash = await bcrypt.hash(password, 6);

  const res = await pool.query(
    `INSERT INTO users (name, email, password, role, student_id, department, major, gpa, financial_aid_year, status, is_email_verified)
     VALUES ($1, $2, $3, $4, $5, 'Quezon City University (QCU)', 'BSIT', 1.75, '3rd Year', $6, $7)
     RETURNING *`,
    [name, email, hash, role, sid, status, isVerified]
  );

  const user = res.rows[0];
  return {
    user,
    password,
    token: signTestToken(user),
  };
}

async function createVerifiedScholarRecord(user, overrides = {}) {
  const res = await pool.query(
    `INSERT INTO student_registry (
       user_id, student_id, full_name, email, school, program_id, program_name,
       current_term, gwa, units_enrolled, status, grant_amount, disbursement_status, district
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING *`,
    [
      user.id,
      overrides.student_id || user.student_id || `SCH-2026-${user.id}`,
      overrides.full_name || user.name,
      overrides.email || user.email,
      overrides.school || 'Quezon City University (QCU)',
      overrides.program_id || 'tertiary-academic',
      overrides.program_name || 'Quezon City Tertiary Academic Scholarship',
      overrides.current_term || '1st Semester AY 2026-2027',
      overrides.gwa ?? 1.65,
      overrides.units_enrolled ?? 21,
      overrides.status || 'Active & In Good Standing',
      overrides.grant_amount ?? 15000,
      overrides.disbursement_status || 'Scheduled',
      overrides.district || 'District 5',
    ]
  );
  return res.rows[0];
}

async function cleanupTestUsers(userIds = []) {
  const validIds = userIds.filter((id) => Number.isInteger(Number(id)));
  if (validIds.length === 0) return;

  // Clean dependent synthetic rows safely across isolated test DB
  const tables = [
    'passkey_challenges',
    'user_passkeys',
    'qr_login_challenges',
    'trusted_student_devices',
    'user_otps',
    'support_tickets',
    'notifications',
    'documents',
    'applications',
    'student_registry',
  ];

  for (const tbl of tables) {
    try {
      await pool.query(`DELETE FROM ${tbl} WHERE user_id = ANY($1::int[])`, [validIds]);
    } catch {
      // Table may not be initialized in minimal unit cases
    }
  }

  try {
    await pool.query(`DELETE FROM chat_messages WHERE sender_id = ANY($1::int[]) OR recipient_id = ANY($1::int[])`, [validIds]);
  } catch {}

  try {
    await pool.query(`DELETE FROM announcements WHERE created_by_user_id = ANY($1::int[])`, [validIds]);
  } catch {}

  await pool.query(`DELETE FROM users WHERE id = ANY($1::int[])`, [validIds]);
}

function clearSentEmails() {
  sentEmails.length = 0;
}

module.exports = {
  pool,
  JWT_SECRET,
  sentEmails,
  clearSentEmails,
  ensureIsolatedTestDb,
  signTestToken,
  createTestUser,
  createVerifiedScholarRecord,
  cleanupTestUsers,
  uniqueSuffix,
};
