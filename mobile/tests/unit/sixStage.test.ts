import { describe, it, expect } from 'vitest';
import {
  OFFICIAL_EIGHT_STAGES,
  OFFICIAL_SIX_STAGES,
  resolveEightStageStatus,
  resolveSixStageStatus,
  formatCurrency,
  formatShortDate,
  getInitials,
  daysUntil,
} from '../../src/utils/sixStage';
import type { StudentApplication } from '../../src/types';

const baseApp = (status: string, remarks?: string, type = 'Scholarship'): StudentApplication => ({
  id: 101,
  type,
  program_name: 'QC Tertiary Academic Scholarship',
  status,
  remarks,
});

describe('Mobile Unit: eight-stage scholarship status & formatting helpers', () => {
  it('defines all 8 official budget-to-payout stages in sequential order', () => {
    expect(OFFICIAL_EIGHT_STAGES).toHaveLength(8);
    expect(OFFICIAL_SIX_STAGES).toHaveLength(8);
    expect(OFFICIAL_EIGHT_STAGES.map((s) => s.stage)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(OFFICIAL_EIGHT_STAGES[0].title).toBe('Apply');
    expect(OFFICIAL_EIGHT_STAGES[3].title).toBe('Link Wallet');
    expect(OFFICIAL_EIGHT_STAGES[7].title).toBe('Confirm & Reconcile');
  });

  it('resolves every 8-stage lifecycle status accurately from backend application status', () => {
    expect(resolveEightStageStatus(baseApp('Submitted'))).toMatchObject({
      currentStage: 1,
      completedStages: 1,
      totalStages: 8,
      tone: 'info',
      isRejected: false,
      needsAction: false,
      programKind: 'Scholarship',
    });

    expect(resolveEightStageStatus(baseApp('Under Review'))).toMatchObject({
      currentStage: 2,
      completedStages: 1,
      tone: 'info',
    });

    expect(resolveEightStageStatus(baseApp('Verified'))).toMatchObject({
      currentStage: 3,
      completedStages: 2,
      tone: 'info',
    });

    expect(resolveEightStageStatus(baseApp('Waitlisted'))).toMatchObject({
      currentStage: 3,
      completedStages: 2,
      isWaitlisted: true,
      tone: 'warning',
    });

    expect(resolveEightStageStatus(baseApp('Approved'))).toMatchObject({
      currentStage: 4,
      completedStages: 3,
      needsWalletLink: true,
      tone: 'success',
    });

    expect(resolveEightStageStatus(baseApp('Wallet Verified'))).toMatchObject({
      currentStage: 5,
      completedStages: 4,
      payoutPhase: 'Pending',
      tone: 'success',
    });

    expect(resolveEightStageStatus(baseApp('Scheduled'))).toMatchObject({
      currentStage: 6,
      completedStages: 6,
      payoutPhase: 'Scheduled',
      tone: 'info',
    });

    expect(resolveEightStageStatus(baseApp('Released'))).toMatchObject({
      currentStage: 7,
      completedStages: 7,
      payoutPhase: 'Released',
      tone: 'success',
    });

    expect(resolveEightStageStatus(baseApp('Reconciled'))).toMatchObject({
      currentStage: 8,
      completedStages: 8,
      payoutPhase: 'Reconciled',
      tone: 'success',
    });

    expect(resolveSixStageStatus(baseApp('Paid'))).toMatchObject({
      currentStage: 8,
      completedStages: 8,
      payoutPhase: 'Reconciled',
      tone: 'success',
    });
  });

  it('places web portal workflow statuses at the right stage', () => {
    expect(resolveEightStageStatus(baseApp('Awaiting School Response'))).toMatchObject({ currentStage: 2, completedStages: 1 });
    expect(resolveEightStageStatus(baseApp('School Endorsed'))).toMatchObject({ currentStage: 3, completedStages: 2 });
    expect(resolveEightStageStatus(baseApp('Interview Scheduled'))).toMatchObject({ currentStage: 3 });
    expect(resolveEightStageStatus(baseApp('On Academic Hold'))).toMatchObject({ isOnHold: true });
    expect(resolveEightStageStatus(baseApp('Needs Revision'))).toMatchObject({ currentStage: 2, needsAction: true });
  });

  it('uses the application type from the backend to tell program kinds apart', () => {
    const job = { ...baseApp('Under Review', undefined, 'Work-Study'), program_name: 'QCU Library Technical Assistant' };
    expect(resolveEightStageStatus(job).programKind).toBe('Work-study');
    expect(resolveEightStageStatus({ ...baseApp('Under Review', undefined, 'Bursary'), program_name: 'Emergency Aid' }).programKind).toBe('Bursary');
    expect(resolveEightStageStatus(baseApp('Under Review', undefined, 'Renewal')).programKind).toBe('Scholarship');
    expect(resolveEightStageStatus({ ...baseApp('Submitted', undefined, ''), program_name: 'Campus Work-Study Program' }).programKind).toBe('Work-study');
  });

  it('flags rejected, returned-to-fix, and failed-transfer loop-back states cleanly', () => {
    const rejected = resolveEightStageStatus(baseApp('Rejected', 'Did not meet GWA threshold.'));
    expect(rejected.isRejected).toBe(true);
    expect(rejected.tone).toBe('danger');
    expect(rejected.nextAction).toContain('GWA threshold');

    const revision = resolveEightStageStatus(baseApp('Returned to Fix', 'Re-upload clearer COR scan.'));
    expect(revision.currentStage).toBe(2);
    expect(revision.needsAction).toBe(true);
    expect(revision.isRejected).toBe(false);
    expect(revision.tone).toBe('warning');
    expect(revision.nextAction).toContain('clearer COR');

    const failedTransfer = resolveEightStageStatus(baseApp('Transfer Failed'));
    expect(failedTransfer.currentStage).toBe(4);
    expect(failedTransfer.isFailedTransfer).toBe(true);
    expect(failedTransfer.needsWalletLink).toBe(true);
    expect(failedTransfer.payoutPhase).toBe('Failed');
    expect(failedTransfer.tone).toBe('warning');
  });

  it('formats PHP currency, dates, initials, and deadline urgency safely', () => {
    expect(formatCurrency(25000)).toContain('25,000');
    expect(formatCurrency(null)).toContain('0');

    expect(formatShortDate(null)).toBe('—');
    expect(formatShortDate('not-a-date')).toBe('not-a-date');
    expect(formatShortDate('2026-09-30')).toContain('2026');

    expect(getInitials('Juan Dela Cruz')).toBe('JC');
    expect(getInitials('Maria')).toBe('MA');
    expect(getInitials('')).toBe('S');

    const today = new Date();
    const inTwoDays = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2).toISOString();
    const past = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 3).toISOString();
    expect(daysUntil(inTwoDays)).toMatchObject({ days: 2, label: '2d left', urgent: true });
    expect(daysUntil(past)).toMatchObject({ label: 'Closed', urgent: false });
    expect(daysUntil(null)).toBeNull();
  });
});
