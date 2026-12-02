import type { StudentUser } from '../types';

export const QUICK_PROFILE_KEY = 'eduscholar_quick_profile_v1';

export interface QuickUnlockProfile {
  email: string;
  name: string;
  avatar?: string;
  studentId?: string;
  mpinEnabled: boolean;
  deviceToken?: string;
  updatedAt: number;
}

export function getQuickProfile(): QuickUnlockProfile | null {
  try {
    const raw = localStorage.getItem(QUICK_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QuickUnlockProfile>;
    if (!parsed?.email || !parsed?.name) return null;
    const token =
      typeof parsed.deviceToken === 'string' && parsed.deviceToken.trim().length >= 8
        ? parsed.deviceToken.trim()
        : undefined;
    return {
      email: String(parsed.email).toLowerCase().trim(),
      name: String(parsed.name),
      avatar: parsed.avatar || undefined,
      studentId: parsed.studentId ? String(parsed.studentId).trim() : undefined,
      mpinEnabled: Boolean(parsed.mpinEnabled && token),
      deviceToken: token,
      updatedAt: Number(parsed.updatedAt || Date.now()),
    };
  } catch {
    return null;
  }
}

export function hasValidMpinEnrollment(
  profile: QuickUnlockProfile | null,
  typedEmail?: string
): boolean {
  if (!profile || !profile.mpinEnabled || !profile.deviceToken) return false;
  if (typedEmail && typedEmail.trim()) {
    return typedEmail.trim().toLowerCase() === profile.email.toLowerCase();
  }
  return true;
}

export function saveQuickProfile(
  user: Pick<StudentUser, 'email' | 'name' | 'avatar' | 'student_id' | 'studentId' | 'mpinEnabled'>,
  override?: { deviceToken?: string; mpinEnabled?: boolean }
): QuickUnlockProfile | null {
  if (!user?.email || !user?.name) return null;
  const email = user.email.toLowerCase().trim();
  const prev = getQuickProfile();
  const sameUser = prev && prev.email === email;

  const deviceToken =
    override?.deviceToken !== undefined
      ? override.deviceToken
      : sameUser
      ? prev.deviceToken
      : undefined;

  const mpinFlag =
    override?.mpinEnabled !== undefined
      ? override.mpinEnabled
      : user.mpinEnabled !== undefined
      ? Boolean(user.mpinEnabled && deviceToken)
      : Boolean(sameUser && prev.mpinEnabled && deviceToken);

  const next: QuickUnlockProfile = {
    email,
    name: user.name,
    avatar: user.avatar || (sameUser ? prev.avatar : undefined),
    studentId: user.student_id || user.studentId || (sameUser ? prev.studentId : undefined),
    mpinEnabled: mpinFlag,
    deviceToken: mpinFlag ? deviceToken : undefined,
    updatedAt: Date.now(),
  };

  try {
    localStorage.setItem(QUICK_PROFILE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function clearMpinPairing(): void {
  const prev = getQuickProfile();
  if (!prev) return;
  try {
    localStorage.setItem(
      QUICK_PROFILE_KEY,
      JSON.stringify({
        ...prev,
        mpinEnabled: false,
        deviceToken: undefined,
        updatedAt: Date.now(),
      })
    );
  } catch {
    // ignore
  }
}

export function clearQuickProfile(): void {
  try {
    localStorage.removeItem(QUICK_PROFILE_KEY);
  } catch {
    // ignore
  }
}

export function maskEmailHint(email?: string | null): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}${'•'.repeat(Math.min(5, local.length - 2))}@${domain}`;
}
