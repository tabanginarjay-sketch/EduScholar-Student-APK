// backend/services/walletIdentityMatcher.js
const { normalizePhMobile } = require('./walletCryptoService');

const SUFFIX_SET = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v', 'vi']);

const MISMATCH_USER_MESSAGE =
  'Your wallet account information does not match your verified student profile. Please check your selected wallet or contact scholarship support.';

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeToken(str) {
  return stripDiacritics(str)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNameParts(fullName, explicit = {}) {
  const explicitFirst = normalizeToken(explicit.firstName || '');
  const explicitMiddle = normalizeToken(explicit.middleName || '');
  const explicitLast = normalizeToken(explicit.lastName || '');
  const explicitSuffix = normalizeToken(explicit.suffix || '');

  if (explicitFirst && explicitLast) {
    return {
      firstTokens: explicitFirst.split(' ').filter(Boolean),
      middleTokens: explicitMiddle ? explicitMiddle.split(' ').filter(Boolean) : [],
      lastTokens: explicitLast.split(' ').filter(Boolean),
      suffix: explicitSuffix,
      allTokens: [explicitFirst, explicitMiddle, explicitLast]
        .filter(Boolean)
        .join(' ')
        .split(' ')
        .filter(Boolean),
    };
  }

  const normalized = normalizeToken(fullName || explicit.accountHolderName || '');
  if (!normalized) {
    return { firstTokens: [], middleTokens: [], lastTokens: [], suffix: '', allTokens: [] };
  }

  const rawTokens = normalized.split(' ').filter(Boolean);
  let suffix = '';
  if (rawTokens.length > 2 && SUFFIX_SET.has(rawTokens[rawTokens.length - 1])) {
    suffix = rawTokens.pop();
  }

  if (rawTokens.length === 1) {
    return {
      firstTokens: [rawTokens[0]],
      middleTokens: [],
      lastTokens: [],
      suffix,
      allTokens: [...rawTokens],
    };
  }

  const firstTokens = [rawTokens[0]];
  const lastTokens = [rawTokens[rawTokens.length - 1]];
  const middleTokens = rawTokens.slice(1, -1);

  return {
    firstTokens,
    middleTokens,
    lastTokens,
    suffix,
    allTokens: [...rawTokens],
  };
}

function isInitialMatch(tokenA, tokenB) {
  if (!tokenA || !tokenB) return false;
  if (tokenA === tokenB) return true;
  if (tokenA.length === 1 && tokenB.startsWith(tokenA)) return true;
  if (tokenB.length === 1 && tokenA.startsWith(tokenB)) return true;
  return false;
}

function matchMiddleNames(studentMid, providerMid) {
  if (!studentMid.length || !providerMid.length) {
    return { matched: true, note: 'Middle name optional when omitted by one side' };
  }
  const sJoined = studentMid.join(' ');
  const pJoined = providerMid.join(' ');
  if (sJoined === pJoined) return { matched: true, note: 'Exact middle name match' };

  // Handle middle initial vs full middle name (e.g. "A" vs "Antonio")
  const sFirst = studentMid[0];
  const pFirst = providerMid[0];
  if (isInitialMatch(sFirst, pFirst)) {
    return { matched: true, note: 'Middle initial match' };
  }

  return { matched: false, note: 'Middle name differs' };
}

/**
 * Compares provider-authorized wallet identity against the verified EduScholar student profile.
 * Never auto-overwrites student profile; returns structured discrepancies for staff review.
 */
function matchStudentIdentity(studentProfile, providerIdentity) {
  const discrepancies = [];

  const studentParts = parseNameParts(studentProfile?.name || '', {
    firstName: studentProfile?.first_name || studentProfile?.firstName,
    middleName: studentProfile?.middle_name || studentProfile?.middleName,
    lastName: studentProfile?.last_name || studentProfile?.lastName,
    suffix: studentProfile?.suffix,
  });

  const providerFullName =
    providerIdentity?.accountHolderName ||
    [
      providerIdentity?.firstName,
      providerIdentity?.middleName,
      providerIdentity?.lastName,
      providerIdentity?.suffix,
    ]
      .filter(Boolean)
      .join(' ');

  const providerParts = parseNameParts(providerFullName, {
    firstName: providerIdentity?.firstName,
    middleName: providerIdentity?.middleName,
    lastName: providerIdentity?.lastName,
    suffix: providerIdentity?.suffix,
  });

  if (!studentParts.allTokens.length || !providerParts.allTokens.length) {
    return {
      matched: false,
      confidence: 0,
      message: MISMATCH_USER_MESSAGE,
      discrepancies: ['Incomplete name data from student profile or wallet provider'],
    };
  }

  // 1. Check Last Name match (must match strictly, or match multi-word surname like "Dela Cruz")
  const studentAll = studentParts.allTokens;
  const providerAll = providerParts.allTokens;

  const studentLast = studentParts.lastTokens.join(' ');
  const providerLast = providerParts.lastTokens.join(' ');
  const lastMatches =
    studentLast === providerLast ||
    (studentAll.length >= 2 &&
      providerAll.length >= 2 &&
      studentAll.slice(-2).join(' ') === providerAll.slice(-2).join(' ')) ||
    studentAll[studentAll.length - 1] === providerAll[providerAll.length - 1];

  if (!lastMatches) {
    discrepancies.push('Last name does not match verified student profile');
  }

  // 2. Check First Name match (supports compound Filipino first names like "Ar-jay" -> "ar jay" or "Maria Clara")
  const studentFirstJoined = studentParts.firstTokens.join('');
  const providerFirstJoined = providerParts.firstTokens.join('');
  const studentFirstLead = studentAll[0];
  const providerFirstLead = providerAll[0];

  const firstMatches =
    studentParts.firstTokens.join(' ') === providerParts.firstTokens.join(' ') ||
    studentFirstJoined === providerFirstJoined ||
    studentFirstLead === providerFirstLead ||
    (studentAll.length >= 2 &&
      `${studentAll[0]}${studentAll[1]}` === providerFirstJoined) ||
    (providerAll.length >= 2 &&
      `${providerAll[0]}${providerAll[1]}` === studentFirstJoined);

  if (!firstMatches) {
    discrepancies.push('First name does not match verified student profile');
  }

  // 3. Check Middle Name / Middle Initial (when both sides provide one)
  // Exclude compound surname prefix (e.g., "dela" in "Dela Cruz") from middle-name mismatch
  const COMPOUND_SURNAME_PREFIXES = new Set(['de', 'del', 'dela', 'san', 'santa', 'santo', 'la', 'las', 'los']);
  const filteredStudentMid = studentParts.middleTokens.filter((t) => !COMPOUND_SURNAME_PREFIXES.has(t));
  const filteredProviderMid = providerParts.middleTokens.filter((t) => !COMPOUND_SURNAME_PREFIXES.has(t));

  // If one side has compound first name (e.g. "Ar-jay" split to "ar", "jay") and other has "arjay", ignore that token
  const effectiveStudentMid =
    studentAll.length >= 2 && `${studentAll[0]}${studentAll[1]}` === providerFirstJoined
      ? filteredStudentMid.slice(1)
      : filteredStudentMid;
  const effectiveProviderMid =
    providerAll.length >= 2 && `${providerAll[0]}${providerAll[1]}` === studentFirstJoined
      ? filteredProviderMid.slice(1)
      : filteredProviderMid;

  const midCheck = matchMiddleNames(effectiveStudentMid, effectiveProviderMid);
  if (!midCheck.matched) {
    discrepancies.push('Middle name/initial does not match verified student profile');
  }

  // 4. Suffix check (only if both sides specify a suffix)
  if (studentParts.suffix && providerParts.suffix && studentParts.suffix !== providerParts.suffix) {
    discrepancies.push('Name suffix does not match verified student profile');
  }

  // 5. Optional mobile number check (when both student profile phone and provider mobile are present)
  const studentMobile = normalizePhMobile(studentProfile?.phone || '');
  const providerMobile = normalizePhMobile(providerIdentity?.mobileNumber || '');
  let mobileStatus = 'not_compared';
  if (studentMobile && providerMobile) {
    if (studentMobile === providerMobile) {
      mobileStatus = 'matched';
    } else {
      // Mobile mismatch is noted for audit/review; students may hold a separate verified GCash/Maya SIM,
      // but name MUST match. If name matched, keep mobile discrepancy noted in metadata.
      mobileStatus = 'different_from_profile_phone';
    }
  }

  const matched = discrepancies.length === 0;
  return {
    matched,
    confidence: matched ? (mobileStatus === 'matched' ? 1.0 : 0.92) : 0.0,
    mobileStatus,
    message: matched ? 'Identity verified against student profile.' : MISMATCH_USER_MESSAGE,
    discrepancies,
  };
}

module.exports = {
  matchStudentIdentity,
  parseNameParts,
  normalizeToken,
  MISMATCH_USER_MESSAGE,
};
