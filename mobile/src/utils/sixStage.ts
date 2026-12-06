import type { StudentApplication } from '../types';

export type ProgramKind = 'Scholarship' | 'Bursary' | 'Work-study';
export type PayoutPhase = 'Pending' | 'Scheduled' | 'Released' | 'Reconciled' | 'On hold' | 'Failed';

export interface StageDefinition {
  stage: number;
  key: string;
  title: string;
  shortTitle: string;
  actor: string;
  statusAfter: string;
  connectedSystems: string;
  description: string;
  loopBackNote?: string;
}

/**
 * Official 8-Stage End-to-End EduScholar Workflow
 * (Aligned with "EduScholar: How the System Works" — Figure 3 & Stage-by-Stage Spec)
 */
export const OFFICIAL_EIGHT_STAGES: StageDefinition[] = [
  {
    stage: 1,
    key: 'apply',
    title: 'Apply',
    shortTitle: 'Apply',
    actor: 'Student',
    statusAfter: 'Submitted',
    connectedSystems: 'Scholarship Portal · Citizen Registry · Student Registry',
    description:
      'QCID fills in name, address & barangay; server sets the program and amount; required documents (TOR, COR, School ID) uploaded.',
  },
  {
    stage: 2,
    key: 'verify_credentials',
    title: 'Verify Credentials',
    shortTitle: 'Verify',
    actor: 'School coordinator, admin',
    statusAfter: 'Verified',
    connectedSystems: 'Citizen Registry · Barangay Cert · Partner School DB · Social Services',
    description:
      'Residency (QCID/barangay cert), enrollment & grades (coordinator endorses), and PWD/Solo Parent/4Ps status verified.',
    loopBackNote: 'Returned to student to fix if proof is missing',
  },
  {
    stage: 3,
    key: 'review_and_award',
    title: 'Review & Award',
    shortTitle: 'Award',
    actor: 'Admin (QCYDO)',
    statusAfter: 'Approved',
    connectedSystems: 'Treasury Dashboard & Reports · Financial Aid Disbursement',
    description:
      'Checked against program rules, slots left, fund pool balance, and other city aid flags. Waitlisted if slots or budget run out.',
  },
  {
    stage: 4,
    key: 'link_wallet',
    title: 'Link Wallet',
    shortTitle: 'Wallet',
    actor: 'Student',
    statusAfter: 'Wallet verified',
    connectedSystems: 'Digital Payment Integration · Citizen Registry · Notifications',
    description:
      'Link a fully verified GCash or Maya wallet matching your QCID name, confirmed via OTP or ₱1 test deposit.',
  },
  {
    stage: 5,
    key: 'prepare_payout',
    title: 'Prepare Payout',
    shortTitle: 'Prepare',
    actor: 'Admin / Supervisor',
    statusAfter: 'Pending',
    connectedSystems: 'School Aid Distribution',
    description:
      'Payout prepared from approved award amount (or approved work-study hours × hourly rate). Can be held or cancelled before release.',
  },
  {
    stage: 6,
    key: 'approve_payout',
    title: 'Approve Payout',
    shortTitle: 'Approve',
    actor: 'Treasury (2nd person)',
    statusAfter: 'Scheduled',
    connectedSystems: 'Treasury Dashboard & Reports',
    description:
      'Two-person safeguard: a second Treasury officer approves against the fund pool. Amount and wallet lock once Scheduled.',
  },
  {
    stage: 7,
    key: 'release',
    title: 'Release',
    shortTitle: 'Release',
    actor: 'Treasury',
    statusAfter: 'Released',
    connectedSystems: 'Digital Payment Integration',
    description:
      'Treasury releases payout once the Vault holds enough credited cash and your verified wallet remains unchanged.',
  },
  {
    stage: 8,
    key: 'confirm_reconcile',
    title: 'Confirm & Reconcile',
    shortTitle: 'Reconciled',
    actor: 'Treasury, payment provider',
    statusAfter: 'Reconciled',
    connectedSystems: 'Digital Payment · Treasury Dashboard · Monitoring Reports',
    description:
      'Payment provider confirms receipt, matched to bank record, and student is notified.',
    loopBackNote: 'If transfer fails, funds return to Vault and student re-links a new wallet (Stage 4)',
  },
];

// Backward-compatible alias so existing imports keep working cleanly
export const OFFICIAL_SIX_STAGES: StageDefinition[] = OFFICIAL_EIGHT_STAGES;

export type StatusTone = 'info' | 'warning' | 'success' | 'danger' | 'neutral';

export interface ResolvedStageState {
  rawStatus: string;
  label: string;
  tone: StatusTone;
  currentStage: number; // 1..8
  completedStages: number; // 0..8
  totalStages: number; // 8
  isRejected: boolean;
  isWaitlisted: boolean;
  isOnHold: boolean;
  isFailedTransfer: boolean;
  needsWalletLink: boolean;
  needsAction: boolean;
  programKind: ProgramKind;
  payoutPhase: PayoutPhase | null;
  nextAction: string;
}

export function inferProgramKind(app: StudentApplication | null | undefined): ProgramKind {
  const hay = `${app?.program_name || ''} ${app?.scholarshipTitle || ''} ${app?.title || ''} ${(app as any)?.program_type || ''}`.toLowerCase();
  if (hay.includes('work-study') || hay.includes('work study') || hay.includes('campus job')) {
    return 'Work-study';
  }
  if (hay.includes('bursary') || hay.includes('need-based') || hay.includes('relief')) {
    return 'Bursary';
  }
  return 'Scholarship';
}

const WALLET_STORAGE_KEY = 'eduscholar_linked_wallets_v1';

export interface LinkedWalletRecord {
  provider: 'GCash' | 'Maya';
  accountName: string;
  mobileNumber: string;
  method: 'OTP' | 'PHP1_TEST';
  verifiedAt: string;
}

export function getLinkedWalletForApp(appId?: number | string | null): LinkedWalletRecord | null {
  if (!appId) return null;
  try {
    const raw = localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, LinkedWalletRecord>;
    return map[String(appId)] || null;
  } catch {
    return null;
  }
}

export function saveLinkedWalletForApp(
  appId: number | string,
  record: LinkedWalletRecord
): void {
  try {
    const raw = localStorage.getItem(WALLET_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, LinkedWalletRecord>) : {};
    map[String(appId)] = record;
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage restrictions
  }
}

export function resolveEightStageStatus(
  app: StudentApplication | null | undefined
): ResolvedStageState {
  const raw = String(app?.status || 'Submitted').trim();
  const s = raw.toLowerCase();
  const programKind = inferProgramKind(app);
  const localWallet = getLinkedWalletForApp(app?.id);

  // Rejected / Cancelled
  if (s.includes('reject') || s.includes('denied') || s.includes('cancel') || s.includes('disqual')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'danger',
      currentStage: 3,
      completedStages: 2,
      totalStages: 8,
      isRejected: true,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: null,
      nextAction: app?.remarks || 'Review QCYDO remarks and contact the Help Desk for guidance.',
    };
  }

  // Loop-back #2: Failed transfer -> money returns to Vault -> student links new wallet (Stage 4)
  if (s.includes('fail') || s.includes('bounc')) {
    return {
      rawStatus: raw,
      label: 'Transfer Failed — Re-link Wallet',
      tone: 'warning',
      currentStage: 4,
      completedStages: 3,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: true,
      needsWalletLink: true,
      needsAction: true,
      programKind,
      payoutPhase: 'Failed',
      nextAction:
        'Payout transfer failed and funds safely returned to the Vault. Link and verify a new GCash or Maya wallet.',
    };
  }

  // Loop-back #1: Returned to fix credentials (Stage 2)
  if (s.includes('revision') || s.includes('action_required') || s.includes('return') || s.includes('incomplete')) {
    return {
      rawStatus: raw,
      label: 'Returned to Fix',
      tone: 'warning',
      currentStage: 2,
      completedStages: 1,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: true,
      programKind,
      payoutPhase: null,
      nextAction:
        app?.remarks ||
        'Upload corrected or missing credentials (TOR, COR, School ID, or residency proof) so verification can resume.',
    };
  }

  // Stage 8: Reconciled / Paid / Completed
  if (s.includes('reconcil') || s === 'paid' || s.includes('credited') || s.includes('completed')) {
    return {
      rawStatus: raw,
      label: 'Reconciled',
      tone: 'success',
      currentStage: 8,
      completedStages: 8,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: 'Reconciled',
      nextAction:
        'Payout confirmed by payment provider and reconciled with Treasury bank records.',
    };
  }

  // Stage 7: Released / Disbursed
  if (s.includes('releas') || s.includes('disburs')) {
    return {
      rawStatus: raw,
      label: 'Released',
      tone: 'success',
      currentStage: 7,
      completedStages: 7,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: 'Released',
      nextAction:
        'Treasury has released your payout from the Vault. Awaiting provider receipt confirmation and bank reconciliation.',
    };
  }

  // Stage 6: Scheduled (2nd-person Treasury approved — exclude legacy "Interview Scheduled")
  if (s.includes('schedul') && !s.includes('interview')) {
    return {
      rawStatus: raw,
      label: 'Scheduled',
      tone: 'info',
      currentStage: 6,
      completedStages: 6,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: 'Scheduled',
      nextAction:
        'Approved by a second Treasury officer. Amount and wallet are now locked pending Vault release.',
    };
  }

  // On hold (side branch of Payout Lifecycle)
  if (s.includes('hold')) {
    return {
      rawStatus: raw,
      label: 'Payout On Hold',
      tone: 'warning',
      currentStage: 5,
      completedStages: 4,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: true,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: 'On hold',
      nextAction:
        app?.remarks || 'Payout is temporarily on hold while Treasury/Admin verifies wallet or hours.',
    };
  }

  // Stage 5: Prepare payout (Pending payout)
  if (s.includes('prepare') || s.includes('payout_pending')) {
    return {
      rawStatus: raw,
      label: 'Payout Pending',
      tone: 'info',
      currentStage: 5,
      completedStages: 5,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: 'Pending',
      nextAction:
        'Payout prepared and awaiting second-person Treasury approval (two-person safeguard).',
    };
  }

  // Stage 4: Wallet verified (from backend OR student completed local wallet verification)
  if (s.includes('wallet')) {
    return {
      rawStatus: raw,
      label: 'Wallet Verified',
      tone: 'success',
      currentStage: 5,
      completedStages: 4,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: 'Pending',
      nextAction:
        'Your GCash/Maya wallet is verified. QCYDO Admin is preparing your payout for Treasury approval.',
    };
  }

  // Waitlisted at Stage 3 (slots or fund pool budget reached)
  if (s.includes('waitlist')) {
    return {
      rawStatus: raw,
      label: 'Waitlisted',
      tone: 'warning',
      currentStage: 3,
      completedStages: 2,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: true,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: null,
      nextAction:
        'Program slots or fund pool budget are currently full. You remain queued if additional drawdown or slots open.',
    };
  }

  // Stage 3: Approved / Awarded -> Prompts Student for Stage 4 (Link Wallet)
  // NOTE: Never mark a wallet verified from frontend localStorage; only server-verified status advances Stage 4.
  if (s.includes('approv') || s.includes('award') || s.includes('qualified')) {
    void localWallet;
    return {
      rawStatus: raw,
      label: 'Approved — Link Wallet',
      tone: 'success',
      currentStage: 4,
      completedStages: 3,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: true,
      needsAction: true,
      programKind,
      payoutPhase: null,
      nextAction:
        'Award approved! Link and verify your GCash or Maya wallet (Stage 4) so Treasury can prepare your payout.',
    };
  }

  // Stage 3: Under QCYDO Award Review / Evaluation
  if (
    s.includes('exam') ||
    s.includes('interview') ||
    s.includes('eval') ||
    s.includes('panel') ||
    s.includes('shortlist') ||
    s.includes('endorse') ||
    s.includes('verified')
  ) {
    return {
      rawStatus: raw,
      label: s.includes('verified') ? 'Verified' : raw,
      tone: 'info',
      currentStage: 3,
      completedStages: 2,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: null,
      nextAction:
        'Credentials verified. QCYDO Admin is reviewing program rules, remaining slots, and fund pool balance.',
    };
  }

  // Stage 2: Verify Credentials
  if (s.includes('review') || s.includes('screen') || s.includes('verify') || s.includes('pending')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'info',
      currentStage: 2,
      completedStages: 1,
      totalStages: 8,
      isRejected: false,
      isWaitlisted: false,
      isOnHold: false,
      isFailedTransfer: false,
      needsWalletLink: false,
      needsAction: false,
      programKind,
      payoutPhase: null,
      nextAction:
        'School coordinator & QCYDO staff are verifying your residency, enrollment, grades, and sector proof.',
    };
  }

  // Stage 1: Submitted
  return {
    rawStatus: raw,
    label: raw || 'Submitted',
    tone: 'info',
    currentStage: 1,
    completedStages: 1,
    totalStages: 8,
    isRejected: false,
    isWaitlisted: false,
    isOnHold: false,
    isFailedTransfer: false,
    needsWalletLink: false,
    needsAction: false,
    programKind,
    payoutPhase: null,
    nextAction:
      'Application logged with server-assigned program & amount. Awaiting Stage 2 credential verification.',
  };
}

// Backward-compatible alias
export const resolveSixStageStatus = resolveEightStageStatus;

export function formatCurrency(amount?: number | null): string {
  const n = Number(amount || 0);
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatShortDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getInitials(name?: string | null): string {
  const parts = String(name || 'S')
    .trim()
    .split(/\s+/)
    .filter((p) => p && !p.endsWith('.'));
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function daysUntil(value?: string | null): { days: number; label: string; urgent: boolean } | null {
  if (!value) return null;
  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diff = Math.round((startTarget - startToday) / 86400000);
  if (diff < 0) return { days: diff, label: 'Closed', urgent: false };
  if (diff === 0) return { days: 0, label: 'Today', urgent: true };
  if (diff === 1) return { days: 1, label: 'Tomorrow', urgent: true };
  return { days: diff, label: `${diff}d left`, urgent: diff <= 7 };
}
