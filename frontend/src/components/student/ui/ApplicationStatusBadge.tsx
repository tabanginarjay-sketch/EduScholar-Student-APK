import React from 'react';
import { CheckCircle2, Clock, AlertTriangle, XCircle, FileCheck2 } from 'lucide-react';
import { Badge, type BadgeProps } from '../../ui/Badge';

export interface OfficialMilestoneSpec {
  step: number;
  name: string;
  shortDesc: string;
  explanation: string;
}

// Preserves the exact 6 official EduScholar QCYDO verification stages
export const OFFICIAL_SIX_MILESTONES: OfficialMilestoneSpec[] = [
  {
    step: 1,
    name: 'Application',
    shortDesc: 'Form Encoded',
    explanation: 'Your scholarship application and profile have been recorded in the EduScholar database.',
  },
  {
    step: 2,
    name: 'Document Review',
    shortDesc: 'Vault Verification',
    explanation: 'QCYDO screening officers verify your uploaded COR, grades, residency, and supporting files.',
  },
  {
    step: 3,
    name: 'Eligibility',
    shortDesc: 'School Endorsement',
    explanation: 'Academic standing, GWA threshold, unit load, and QC residency are validated by your school coordinator.',
  },
  {
    step: 4,
    name: 'Assessment',
    shortDesc: 'Board Scoring',
    explanation: 'The QCYDO Evaluation Board reviews need scoring, interview standing, and grant allocation.',
  },
  {
    step: 5,
    name: 'Approval',
    shortDesc: 'Final Decision',
    explanation: 'Official scholarship award decision is signed and queued for grant release.',
  },
  {
    step: 6,
    name: 'Confirmation',
    shortDesc: 'Stipend Remittance',
    explanation: 'City Treasury confirms tuition credit and semestral stipend remittance to your registered channel.',
  },
];

export interface ResolvedStageInfo {
  stage: number; // 1..6
  rawStatus: string;
  displayLabel: string;
  badgeVariant: NonNullable<BadgeProps['variant']>;
  statusType: 'in_progress' | 'action_required' | 'approved' | 'rejected';
  progressPercent: number;
  nextAction: string;
  remark: string;
}

/**
 * Maps exact backend application status values to the 6 official stages
 * WITHOUT mutating or inventing backend states.
 */
export function resolveSixStageStatus(app: any): ResolvedStageInfo {
  const rawStatus = String(app?.status || 'Submitted').trim();
  const status = rawStatus.toLowerCase();
  const remarks = String(app?.remarks || app?.notes || '').trim();

  // Stage 6: Paid / Disbursed
  if (
    status === 'paid' ||
    status === 'disbursed' ||
    status === 'completed' ||
    status === 'released' ||
    status === 'confirmed & disbursed' ||
    status === 'transferred & credited'
  ) {
    return {
      stage: 6,
      rawStatus,
      displayLabel: rawStatus || 'Paid',
      badgeVariant: 'success',
      statusType: 'approved',
      progressPercent: 100,
      nextAction: 'Your grant has been confirmed and released. View your Award Certificate or Digital Scholar ID.',
      remark:
        remarks ||
        'Educational grant and semestral stipend remitted to your registered payout channel by City Treasury.',
    };
  }

  // Stage 5→6: Approved / Granted
  if (status === 'approved' || status === 'granted') {
    return {
      stage: 6,
      rawStatus,
      displayLabel: rawStatus,
      badgeVariant: 'success',
      statusType: 'approved',
      progressPercent: 90,
      nextAction: 'Approved by QCYDO Board. Await Treasury disbursement notice on your calendar and notifications.',
      remark:
        remarks ||
        'Your scholarship application has been officially approved by the QCYDO Board and forwarded for stipend remittance.',
    };
  }

  // Disapproved / Rejected
  if (status === 'rejected' || status === 'disapproved' || status === 'denied') {
    return {
      stage: 5,
      rawStatus,
      displayLabel: rawStatus,
      badgeVariant: 'destructive',
      statusType: 'rejected',
      progressPercent: 83,
      nextAction: 'Review officer remarks below. You may contact QCYDO Support or apply in the next open cycle.',
      remark:
        remarks ||
        'Application was not approved based on program eligibility criteria or incomplete verification.',
    };
  }

  // Returned / Needs Revision / Action Required
  if (
    status === 'action_required' ||
    status === 'action required' ||
    status === 'needs revision' ||
    status === 'incomplete' ||
    status === 'returned'
  ) {
    return {
      stage: 2,
      rawStatus,
      displayLabel: rawStatus === 'action_required' ? 'Action Required' : rawStatus,
      badgeVariant: 'warning',
      statusType: 'action_required',
      progressPercent: 30,
      nextAction: 'Upload the requested corrected or missing document before your 5-day amendment window closes.',
      remark:
        remarks ||
        'One or more supporting documents need correction or re-upload to continue verification.',
    };
  }

  // Stage 4: Assessment / Interview Scheduled / Board Scoring
  if (
    status === 'interview scheduled' ||
    status === 'assessment' ||
    status === 'assessment phase' ||
    status === 'screening' ||
    status === 'shortlisted' ||
    status === 'evaluated' ||
    status.includes('assess') ||
    status.includes('evaluat') ||
    status.includes('board scoring')
  ) {
    return {
      stage: 4,
      rawStatus,
      displayLabel: rawStatus,
      badgeVariant: 'info',
      statusType: 'in_progress',
      progressPercent: 66,
      nextAction:
        status === 'interview scheduled'
          ? 'Check your Calendar and Notifications for your scheduled interview or exam permit.'
          : 'Your application is under QCYDO Board evaluation. No action needed right now.',
      remark:
        remarks ||
        'QCYDO Evaluation Board and Supervisor are completing financial need scoring and allocation review.',
    };
  }

  // Stage 3: Eligibility & School Endorsement
  if (
    status === 'eligibility' ||
    status === 'eligible' ||
    status === 'eligibility verified' ||
    status === 'school endorsed' ||
    status === 'awaiting school response' ||
    status.includes('endorse') ||
    status.includes('school')
  ) {
    return {
      stage: 3,
      rawStatus,
      displayLabel: rawStatus,
      badgeVariant: 'primary',
      statusType: 'in_progress',
      progressPercent: 50,
      nextAction: 'Your school registrar endorsement is being processed. Keep your enrollment active.',
      remark:
        remarks ||
        'Academic standing, enrolled units, and Quezon City residency are verified with your partner school.',
    };
  }

  // Stage 2: Under Review / Pending / Document Review
  if (
    status === 'under review' ||
    status === 'pending' ||
    status === 'in review' ||
    status === 'reviewing' ||
    status === 'document review' ||
    status === 'renewal processing'
  ) {
    return {
      stage: 2,
      rawStatus,
      displayLabel: rawStatus,
      badgeVariant: 'primary',
      statusType: 'in_progress',
      progressPercent: 33,
      nextAction: 'Documents are in QCYDO screening queue. Watch notifications in case an amendment is requested.',
      remark:
        remarks ||
        'Application received. Uploaded requirements are queued for verification by the QCYDO Screening Committee.',
    };
  }

  // Stage 1: Submitted / Draft
  return {
    stage: 1,
    rawStatus,
    displayLabel: rawStatus,
    badgeVariant: 'secondary',
    statusType: 'in_progress',
    progressPercent: 16,
    nextAction: 'Your form is encoded. Ensure all required documents are uploaded in your Document Vault.',
    remark:
      remarks ||
      'Application form has been encoded in the EduScholar system and queued for initial screening.',
  };
}

export const ApplicationStatusBadge: React.FC<{
  status?: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({ status, size = 'sm', className }) => {
  const info = resolveSixStageStatus({ status });

  const Icon =
    info.statusType === 'approved'
      ? CheckCircle2
      : info.statusType === 'rejected'
        ? XCircle
        : info.statusType === 'action_required'
          ? AlertTriangle
          : info.stage === 1
            ? FileCheck2
            : Clock;

  return (
    <Badge variant={info.badgeVariant} size={size} className={className}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{info.displayLabel}</span>
    </Badge>
  );
};
