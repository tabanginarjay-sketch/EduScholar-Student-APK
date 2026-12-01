import { describe, it, expect } from 'vitest';
import {
  OFFICIAL_SIX_STAGES,
  resolveSixStageStatus,
  formatCurrency,
  formatShortDate,
  getInitials,
  daysUntil,
} from '../../src/utils/sixStage';
import type { StudentApplication } from '../../src/types';

const baseApp = (status: string, remarks?: string): StudentApplication => ({
  id: 101,
  type: 'Scholarship',
  program_name: 'QC Tertiary Academic Scholarship',
  status,
  remarks,
});

describe('Mobile Unit: sixStage scholarship status & formatting helpers', () => {
  it('defines all 6 official QCYDO stages in sequential order', () => {
    expect(OFFICIAL_SIX_STAGES).toHaveLength(6);
    expect(OFFICIAL_SIX_STAGES.map((s) => s.stage)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('resolves every lifecycle stage accurately from backend application status', () => {
    expect(resolveSixStageStatus(baseApp('Submitted'))).toMatchObject({
      currentStage: 1,
      completedStages: 1,
      tone: 'info',
      isRejected: false,
      needsAction: false,
    });

    expect(resolveSixStageStatus(baseApp('Under Review'))).toMatchObject({
      currentStage: 2,
      completedStages: 1,
      tone: 'info',
    });

    expect(resolveSixStageStatus(baseApp('School Endorsement Pending'))).toMatchObject({
      currentStage: 3,
      completedStages: 2,
      tone: 'info',
    });

    expect(resolveSixStageStatus(baseApp('Interview Scheduled'))).toMatchObject({
      currentStage: 4,
      completedStages: 3,
      tone: 'info',
    });

    expect(resolveSixStageStatus(baseApp('Approved'))).toMatchObject({
      currentStage: 5,
      completedStages: 5,
      tone: 'success',
    });

    expect(resolveSixStageStatus(baseApp('Paid'))).toMatchObject({
      currentStage: 6,
      completedStages: 6,
      tone: 'success',
    });
  });

  it('flags rejected and revision-needed applications with reviewer remarks', () => {
    const rejected = resolveSixStageStatus(baseApp('Rejected', 'Did not meet GWA threshold.'));
    expect(rejected.isRejected).toBe(true);
    expect(rejected.tone).toBe('danger');
    expect(rejected.nextAction).toContain('GWA threshold');

    const revision = resolveSixStageStatus(baseApp('For Revision', 'Re-upload clearer COR scan.'));
    expect(revision.needsAction).toBe(true);
    expect(revision.isRejected).toBe(false);
    expect(revision.tone).toBe('warning');
    expect(revision.nextAction).toContain('clearer COR');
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
