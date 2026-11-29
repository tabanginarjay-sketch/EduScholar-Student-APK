import type { StudentApplication } from '../types';

export interface StageDefinition {
  stage: number;
  key: string;
  title: string;
  shortTitle: string;
  description: string;
}

export const OFFICIAL_SIX_STAGES: StageDefinition[] = [
  {
    stage: 1,
    key: 'submitted',
    title: 'Application Submitted',
    shortTitle: 'Submitted',
    description: 'Your scholarship application and initial files have been logged in QCYDO.',
  },
  {
    stage: 2,
    key: 'document_verification',
    title: 'Document Screening',
    shortTitle: 'Screening',
    description: 'Evaluators verify your QCitizen ID, residency, COR, grades, and income records.',
  },
  {
    stage: 3,
    key: 'school_endorsement',
    title: 'School Endorsement',
    shortTitle: 'Endorsed',
    description: 'Your partner school registrar validates enrollment units and academic standing.',
  },
  {
    stage: 4,
    key: 'evaluation',
    title: 'Exam & Evaluation',
    shortTitle: 'Evaluation',
    description: 'Qualifying exam, interview, or committee ranking per your scholarship track.',
  },
  {
    stage: 5,
    key: 'approved',
    title: 'Final Approval',
    shortTitle: 'Approved',
    description: 'Scholarship board approves your grant award and issues your award certificate.',
  },
  {
    stage: 6,
    key: 'disbursed',
    title: 'Grant Disbursed',
    shortTitle: 'Disbursed',
    description: 'City Treasury releases your tuition subsidy and semestral stipend payout.',
  },
];

export type StatusTone = 'info' | 'warning' | 'success' | 'danger' | 'neutral';

export interface ResolvedStageState {
  rawStatus: string;
  label: string;
  tone: StatusTone;
  currentStage: number; // 1..6
  completedStages: number; // 0..6
  isRejected: boolean;
  needsAction: boolean;
  nextAction: string;
}

export function resolveSixStageStatus(app: StudentApplication | null | undefined): ResolvedStageState {
  const raw = String(app?.status || 'Submitted').trim();
  const s = raw.toLowerCase();

  if (s.includes('reject') || s.includes('denied') || s.includes('cancel') || s.includes('disqual')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'danger',
      currentStage: 2,
      completedStages: 1,
      isRejected: true,
      needsAction: false,
      nextAction: app?.remarks || 'Review evaluator remarks and contact QCYDO Help Desk for guidance.',
    };
  }

  if (s.includes('revision') || s.includes('action_required') || s.includes('return') || s.includes('incomplete')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'warning',
      currentStage: 2,
      completedStages: 1,
      isRejected: false,
      needsAction: true,
      nextAction: app?.remarks || 'Upload corrected or missing documents within the 5-day amendment window.',
    };
  }

  if (s.includes('disburs') || s === 'paid' || s.includes('released') || s.includes('credited')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'success',
      currentStage: 6,
      completedStages: 6,
      isRejected: false,
      needsAction: false,
      nextAction: 'Your scholarship grant has been disbursed. Maintain your GWA for next-term renewal.',
    };
  }

  if (s.includes('approv') || s.includes('award') || s.includes('qualified')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'success',
      currentStage: 5,
      completedStages: 5,
      isRejected: false,
      needsAction: false,
      nextAction: 'Award approved! Watch Announcements & Notifications for Treasury payout release.',
    };
  }

  if (
    s.includes('exam') ||
    s.includes('interview') ||
    s.includes('eval') ||
    s.includes('panel') ||
    s.includes('shortlist')
  ) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'info',
      currentStage: 4,
      completedStages: 3,
      isRejected: false,
      needsAction: false,
      nextAction: 'Check your Exam Permit or Interview schedule and await Board deliberation.',
    };
  }

  if (s.includes('school') || s.includes('endorse') || s.includes('registrar')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'info',
      currentStage: 3,
      completedStages: 2,
      isRejected: false,
      needsAction: false,
      nextAction: 'Awaiting enrollment confirmation from your partner school coordinator.',
    };
  }

  if (s.includes('review') || s.includes('screen') || s.includes('verify') || s.includes('pending')) {
    return {
      rawStatus: raw,
      label: raw,
      tone: 'info',
      currentStage: 2,
      completedStages: 1,
      isRejected: false,
      needsAction: false,
      nextAction: 'QCYDO evaluators are reviewing your submitted requirements.',
    };
  }

  return {
    rawStatus: raw,
    label: raw || 'Submitted',
    tone: 'info',
    currentStage: 1,
    completedStages: 1,
    isRejected: false,
    needsAction: false,
    nextAction: 'Application received. Keep your Document Vault complete while screening begins.',
  };
}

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
