// backend/services/pushNotificationService.js
// Production Firebase Cloud Messaging (FCM) HTTP v1 dispatch service using Node built-in
// crypto + fetch (zero firebase-admin cold-start overhead on Vercel Serverless).
//
// External credentials required to activate real Android system push delivery:
//   Option A: FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON or base64-encoded service account key)
//   Option B: FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
//
// When credentials are not configured, the service honestly reports `fcmConfigured: false`
// and safely skips remote FCM dispatch without breaking in-app notifications.

const crypto = require('crypto');
const { pool } = require('../config/db');

const CHANNEL_MAP = {
  application: 'eduscholar_applications',
  applications: 'eduscholar_applications',
  scholarship: 'eduscholar_opportunities',
  scholarships: 'eduscholar_opportunities',
  opportunity: 'eduscholar_opportunities',
  document: 'eduscholar_documents',
  document_review: 'eduscholar_documents',
  documents: 'eduscholar_documents',
  renewal: 'eduscholar_opportunities',
  deadline: 'eduscholar_opportunities',
  announcement: 'eduscholar_announcements',
  announcements: 'eduscholar_announcements',
  support: 'eduscholar_support',
  ticket: 'eduscholar_support',
  message: 'eduscholar_support',
  disbursement: 'eduscholar_applications',
  general: 'eduscholar_general',
};

const DEFAULT_PREFERENCES = {
  push_enabled: true,
  scholarship_updates: true,
  application_updates: true,
  document_reminders: true,
  announcements: true,
  support_messages: true,
  sound_enabled: true,
  vibration_enabled: true,
};

let pushTablesReady = false;
let pushTablesPromise = null;

// Short-lived in-memory dedup window (60s) to avoid duplicate push bursts for the same event
const recentDedupMap = new Map();
const DEDUP_WINDOW_MS = 60_000;

// Cached Google OAuth2 access token for FCM HTTP v1 API
let cachedAccessToken = null;
let cachedAccessTokenExpiresAt = 0;

function parseServiceAccount() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson && rawJson.trim()) {
    try {
      const trimmed = rawJson.trim();
      const decoded = trimmed.startsWith('{')
        ? trimmed
        : Buffer.from(trimmed, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: String(parsed.project_id),
          clientEmail: String(parsed.client_email),
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch (err) {
      console.warn('[pushService] Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err.message);
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    return {
      projectId: String(projectId).trim(),
      clientEmail: String(clientEmail).trim(),
      privateKey: String(privateKey).replace(/\\n/g, '\n'),
    };
  }
  return null;
}

function isFcmConfigured() {
  return Boolean(parseServiceAccount());
}

async function ensurePushTables() {
  if (pushTablesReady) return;
  if (pushTablesPromise) return pushTablesPromise;
  pushTablesPromise = (async () => {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS device_push_tokens (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token TEXT NOT NULL UNIQUE,
          platform VARCHAR(24) NOT NULL DEFAULT 'android',
          device_id VARCHAR(120),
          device_name VARCHAR(160),
          is_active BOOLEAN NOT NULL DEFAULT true,
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_device_push_tokens_user_active
          ON device_push_tokens (user_id, is_active);

        CREATE TABLE IF NOT EXISTS notification_preferences (
          user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          push_enabled BOOLEAN NOT NULL DEFAULT true,
          scholarship_updates BOOLEAN NOT NULL DEFAULT true,
          application_updates BOOLEAN NOT NULL DEFAULT true,
          document_reminders BOOLEAN NOT NULL DEFAULT true,
          announcements BOOLEAN NOT NULL DEFAULT true,
          support_messages BOOLEAN NOT NULL DEFAULT true,
          sound_enabled BOOLEAN NOT NULL DEFAULT true,
          vibration_enabled BOOLEAN NOT NULL DEFAULT true,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      pushTablesReady = true;
    } catch (err) {
      console.warn('[pushService] ensurePushTables warning:', err.message);
    } finally {
      pushTablesPromise = null;
    }
  })();
  return pushTablesPromise;
}

function normalizePreferences(row) {
  if (!row) return { ...DEFAULT_PREFERENCES };
  return {
    push_enabled: row.push_enabled !== false,
    scholarship_updates: row.scholarship_updates !== false,
    application_updates: row.application_updates !== false,
    document_reminders: row.document_reminders !== false,
    announcements: row.announcements !== false,
    support_messages: row.support_messages !== false,
    sound_enabled: row.sound_enabled !== false,
    vibration_enabled: row.vibration_enabled !== false,
  };
}

async function getUserNotificationPreferences(userId) {
  await ensurePushTables();
  try {
    const res = await pool.query(
      `SELECT push_enabled, scholarship_updates, application_updates, document_reminders,
              announcements, support_messages, sound_enabled, vibration_enabled
       FROM notification_preferences
       WHERE user_id = $1
       LIMIT 1`,
      [userId]
    );
    return normalizePreferences(res.rows[0]);
  } catch (err) {
    console.warn('[pushService] getUserNotificationPreferences warning:', err.message);
    return { ...DEFAULT_PREFERENCES };
  }
}

async function saveUserNotificationPreferences(userId, patch = {}) {
  await ensurePushTables();
  const current = await getUserNotificationPreferences(userId);
  const next = {
    push_enabled: typeof patch.push_enabled === 'boolean' ? patch.push_enabled : current.push_enabled,
    scholarship_updates:
      typeof patch.scholarship_updates === 'boolean'
        ? patch.scholarship_updates
        : current.scholarship_updates,
    application_updates:
      typeof patch.application_updates === 'boolean'
        ? patch.application_updates
        : current.application_updates,
    document_reminders:
      typeof patch.document_reminders === 'boolean'
        ? patch.document_reminders
        : current.document_reminders,
    announcements:
      typeof patch.announcements === 'boolean' ? patch.announcements : current.announcements,
    support_messages:
      typeof patch.support_messages === 'boolean'
        ? patch.support_messages
        : current.support_messages,
    sound_enabled:
      typeof patch.sound_enabled === 'boolean' ? patch.sound_enabled : current.sound_enabled,
    vibration_enabled:
      typeof patch.vibration_enabled === 'boolean'
        ? patch.vibration_enabled
        : current.vibration_enabled,
  };

  await pool.query(
    `INSERT INTO notification_preferences (
       user_id, push_enabled, scholarship_updates, application_updates,
       document_reminders, announcements, support_messages,
       sound_enabled, vibration_enabled, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       push_enabled = EXCLUDED.push_enabled,
       scholarship_updates = EXCLUDED.scholarship_updates,
       application_updates = EXCLUDED.application_updates,
       document_reminders = EXCLUDED.document_reminders,
       announcements = EXCLUDED.announcements,
       support_messages = EXCLUDED.support_messages,
       sound_enabled = EXCLUDED.sound_enabled,
       vibration_enabled = EXCLUDED.vibration_enabled,
       updated_at = NOW()`,
    [
      userId,
      next.push_enabled,
      next.scholarship_updates,
      next.application_updates,
      next.document_reminders,
      next.announcements,
      next.support_messages,
      next.sound_enabled,
      next.vibration_enabled,
    ]
  );

  return next;
}

async function registerDeviceToken(userId, { token, platform = 'android', deviceId = null, deviceName = null }) {
  await ensurePushTables();
  const cleanToken = String(token || '').trim();
  if (!cleanToken || cleanToken.length < 20) {
    throw new Error('Invalid push registration token.');
  }
  const cleanPlatform = ['android', 'ios', 'web'].includes(String(platform).toLowerCase())
    ? String(platform).toLowerCase()
    : 'android';

  // Re-bind token atomically to the currently authenticated student (ensures account switching isolation)
  const result = await pool.query(
    `INSERT INTO device_push_tokens (user_id, token, platform, device_id, device_name, is_active, last_seen_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, true, NOW(), NOW())
     ON CONFLICT (token) DO UPDATE SET
       user_id = EXCLUDED.user_id,
       platform = EXCLUDED.platform,
       device_id = COALESCE(EXCLUDED.device_id, device_push_tokens.device_id),
       device_name = COALESCE(EXCLUDED.device_name, device_push_tokens.device_name),
       is_active = true,
       last_seen_at = NOW(),
       updated_at = NOW()
     RETURNING id, platform, device_id, device_name, is_active, updated_at`,
    [
      userId,
      cleanToken,
      cleanPlatform,
      deviceId ? String(deviceId).slice(0, 120) : null,
      deviceName ? String(deviceName).slice(0, 160) : null,
    ]
  );
  return result.rows[0];
}

async function unregisterDeviceToken(userId, token) {
  await ensurePushTables();
  const cleanToken = String(token || '').trim();
  if (cleanToken) {
    const res = await pool.query(
      `UPDATE device_push_tokens
       SET is_active = false, updated_at = NOW()
       WHERE user_id = $1 AND token = $2`,
      [userId, cleanToken]
    );
    return res.rowCount || 0;
  }
  const res = await pool.query(
    `UPDATE device_push_tokens
     SET is_active = false, updated_at = NOW()
     WHERE user_id = $1 AND is_active = true`,
    [userId]
  );
  return res.rowCount || 0;
}

async function getActiveDeviceCount(userId) {
  await ensurePushTables();
  try {
    const res = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM device_push_tokens
       WHERE user_id = $1 AND is_active = true`,
      [userId]
    );
    return res.rows[0]?.count || 0;
  } catch {
    return 0;
  }
}

function classifyPreferenceKey(category, title = '') {
  const hay = `${category || ''} ${title || ''}`.toLowerCase();
  if (/(document|vault|resubmit|cor|cog|grade|id\s*verification)/.test(hay)) {
    return 'document_reminders';
  }
  if (/(support|ticket|message|chat|reply|help\s*desk)/.test(hay)) {
    return 'support_messages';
  }
  if (/(announce|advisory|memo|bulletin)/.test(hay)) {
    return 'announcements';
  }
  if (/(opportunit|bursary|work.?study|renewal|deadline|new\s+scholarship)/.test(hay)) {
    return 'scholarship_updates';
  }
  return 'application_updates';
}

function resolveChannelId(category, title = '') {
  const raw = String(category || '').toLowerCase().trim();
  if (CHANNEL_MAP[raw]) return CHANNEL_MAP[raw];
  const prefKey = classifyPreferenceKey(category, title);
  if (prefKey === 'document_reminders') return 'eduscholar_documents';
  if (prefKey === 'support_messages') return 'eduscholar_support';
  if (prefKey === 'announcements') return 'eduscholar_announcements';
  if (prefKey === 'scholarship_updates') return 'eduscholar_opportunities';
  return 'eduscholar_applications';
}

function resolveStudentRoute(link, category, title = '') {
  const safeRoutes = [
    '/home',
    '/applications',
    '/tracker',
    '/vault',
    '/opportunities',
    '/scholar-id',
    '/notifications',
    '/announcements',
    '/messages',
    '/renewal',
    '/schedule',
    '/history',
    '/settings',
    '/profile',
  ];
  const rawLink = String(link || '').trim();
  if (rawLink && safeRoutes.some((r) => rawLink === r || rawLink.startsWith(`${r}?`))) {
    return rawLink;
  }
  const prefKey = classifyPreferenceKey(category, title);
  if (prefKey === 'document_reminders') return '/vault';
  if (prefKey === 'support_messages') return '/messages';
  if (prefKey === 'announcements') return '/announcements';
  if (prefKey === 'scholarship_updates') {
    return /renewal/i.test(`${category || ''} ${title || ''}`) ? '/renewal' : '/opportunities';
  }
  return '/tracker';
}

/**
 * Strips sensitive personal numbers (e.g., full student IDs, phone numbers, emails)
 * from lock-screen/system push previews so private student data stays protected.
 */
function sanitizePreviewText(raw, maxLen = 140) {
  const cleaned = String(raw || '')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[protected email]')
    .replace(/\b09\d{9}\b|\+639\d{9}\b/g, '[protected number]')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getFcmAccessToken(sa) {
  const now = Date.now();
  if (cachedAccessToken && cachedAccessTokenExpiresAt - 60_000 > now) {
    return cachedAccessToken;
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64Url(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    })
  );
  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  const signature = signer
    .sign(sa.privateKey, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const assertion = `${unsignedJwt}.${signature}`;
  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`FCM OAuth token exchange failed (${resp.status}): ${errText.slice(0, 180)}`);
  }
  const data = await resp.json();
  cachedAccessToken = data.access_token;
  cachedAccessTokenExpiresAt = now + (Number(data.expires_in || 3600) * 1000);
  return cachedAccessToken;
}

function isDuplicatePush(dedupKey) {
  if (!dedupKey) return false;
  const now = Date.now();
  for (const [k, exp] of recentDedupMap.entries()) {
    if (exp <= now) recentDedupMap.delete(k);
  }
  if (recentDedupMap.has(dedupKey)) return true;
  recentDedupMap.set(dedupKey, now + DEDUP_WINDOW_MS);
  return false;
}

/**
 * Dispatches an FCM HTTP v1 push notification to all active Android/iOS tokens
 * belonging to `userId`, honoring user category/sound/vibration preferences and
 * deduplicating bursts cleanly.
 */
async function sendPushToUser(userId, payload = {}) {
  try {
    const sa = parseServiceAccount();
    if (!sa) {
      return { sent: 0, skippedReason: 'fcm_not_configured' };
    }

    await ensurePushTables();

    const title = sanitizePreviewText(payload.title || 'EduScholar Update', 80);
    const body = sanitizePreviewText(
      payload.message || payload.body || 'Open EduScholar to view your latest update.',
      140
    );
    const category = String(payload.category || 'general');
    const route = resolveStudentRoute(payload.link, category, title);
    const channelId = resolveChannelId(category, title);
    const dedupKey = payload.dedupKey || `${userId}:${category}:${title}:${route}`;

    if (isDuplicatePush(dedupKey)) {
      return { sent: 0, skippedReason: 'duplicate_suppressed' };
    }

    const prefs = await getUserNotificationPreferences(userId);
    if (!prefs.push_enabled) {
      return { sent: 0, skippedReason: 'push_disabled_by_user' };
    }
    const prefKey = classifyPreferenceKey(category, title);
    if (prefs[prefKey] === false) {
      return { sent: 0, skippedReason: `category_disabled:${prefKey}` };
    }

    const tokenRes = await pool.query(
      `SELECT id, token, platform
       FROM device_push_tokens
       WHERE user_id = $1 AND is_active = true
       ORDER BY last_seen_at DESC
       LIMIT 10`,
      [userId]
    );
    if (!tokenRes.rows.length) {
      return { sent: 0, skippedReason: 'no_active_tokens' };
    }

    const accessToken = await getFcmAccessToken(sa);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.projectId)}/messages:send`;

    let sent = 0;
    const staleTokenIds = [];

    for (const row of tokenRes.rows) {
      const fcmMessage = {
        message: {
          token: row.token,
          notification: {
            title,
            body,
          },
          data: {
            route,
            category,
            notificationId: String(payload.notificationId || ''),
            dedupKey: String(dedupKey).slice(0, 80),
          },
          android: {
            priority: channelId === 'eduscholar_applications' || channelId === 'eduscholar_documents' ? 'HIGH' : 'NORMAL',
            collapse_key: category.slice(0, 48),
            notification: {
              channel_id: channelId,
              color: '#1D4ED8',
              visibility: 'PRIVATE',
              default_sound: prefs.sound_enabled,
              default_vibrate_timings: prefs.vibration_enabled,
              notification_priority: 'PRIORITY_HIGH',
            },
          },
        },
      };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(fcmMessage),
      });

      if (resp.ok) {
        sent += 1;
      } else {
        const errJson = await resp.json().catch(() => ({}));
        const errCode =
          errJson?.error?.details?.[0]?.errorCode ||
          errJson?.error?.status ||
          '';
        if (errCode === 'UNREGISTERED' || errCode === 'INVALID_ARGUMENT' || resp.status === 404) {
          staleTokenIds.push(row.id);
        }
      }
    }

    if (staleTokenIds.length > 0) {
      await pool
        .query(
          `UPDATE device_push_tokens
           SET is_active = false, updated_at = NOW()
           WHERE id = ANY($1::int[])`,
          [staleTokenIds]
        )
        .catch(() => {});
    }

    return { sent, invalidated: staleTokenIds.length };
  } catch (err) {
    console.warn('[pushService] sendPushToUser warning:', err.message);
    return { sent: 0, error: err.message };
  }
}

module.exports = {
  DEFAULT_PREFERENCES,
  isFcmConfigured,
  ensurePushTables,
  getUserNotificationPreferences,
  saveUserNotificationPreferences,
  registerDeviceToken,
  unregisterDeviceToken,
  getActiveDeviceCount,
  resolveChannelId,
  resolveStudentRoute,
  sanitizePreviewText,
  sendPushToUser,
};
