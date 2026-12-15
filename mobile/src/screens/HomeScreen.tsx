import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Megaphone,
  ChevronRight,
  ChevronDown,
  AlertTriangle,
  Calendar,
  FolderLock,
  Bell,
  GraduationCap,
  ArrowUpRight,
  CheckCircle2,
  QrCode,
  UserCheck,
  FileWarning,
  ClipboardCheck,
  ShieldCheck,
  FileText,
  Compass,
  RotateCcw,
  IdCard,
  MessageSquare,
  Clock,
  HandCoins,
  Briefcase,
  Wallet,
  PauseCircle,
  FilePen,
  Hourglass,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { observeOffscreenPause } from '../utils/devicePerf';
import {
  getMyApplications,
  getAnnouncements,
  getMyDocuments,
  getCalendarEvents,
  getMyScholarRecord,
  getBursaries,
  getWorkStudyJobs,
  getMyDashboard,
} from '../api/endpoints';
import type {
  StudentDashboardSummary,
  StudentApplication,
  AnnouncementItem,
  CalendarEventItem,
  ScholarRegistryRecord,
  BursaryItem,
  WorkStudyJob,
} from '../types';
import {
  OFFICIAL_SIX_STAGES,
  resolveSixStageStatus,
  formatShortDate,
  formatCurrency,
  getInitials,
  daysUntil,
} from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import { buildCacheKey, readScreenCache, writeScreenCache } from '../utils/screenCache';
import {
  StatusPill,
  SectionHeading,
  BottomSheet,
  MobileButton,
  MobileLoading,
} from '../components/MobilePrimitives';
import {
  PullToRefresh,
  StaggerList,
  StaggerItem,
  AnimatedCurrency,
  NotificationBellButton,
  GovServeLiquidWave,
  GovServeRibbonAccent,
  EASE_SMOOTH,
} from '../components/MotionPrimitives';
import {
  LiquidGlassCard,
  LiquidServiceTile,
} from '../components/LiquidGlassPrimitives';
import { ProgramMotionBanner } from '../components/ProgramMotionBanner';

const CORE_DOC_SLOTS = [
  {
    key: 'id',
    label: 'QCitizen / Valid School ID',
    match: (t: string) => /qcitizen|school id|valid id|resident id|student id/i.test(t),
  },
  {
    key: 'brgy',
    label: 'Barangay Certificate of Residency',
    match: (t: string) => /barangay|residency/i.test(t),
  },
  {
    key: 'grades',
    label: 'Certificate of Grades (COG) / COR',
    match: (t: string) => /grade|cog|cor|registration|transcript/i.test(t),
  },
  {
    key: 'income',
    label: 'Proof of Income / Indigency',
    match: (t: string) => /income|indigency|itr|tax/i.test(t),
  },
];

interface ActionItem {
  id: string;
  priority: 'urgent' | 'high' | 'normal';
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface RecentActivityRow {
  id: string;
  title: string;
  meta: string;
  tone: 'blue' | 'emerald' | 'gold';
  to: string;
}

const PAYOUT_STEP: Record<string, string> = {
  PENDING: 'Waiting for Treasury approval',
  ELIGIBLE: 'Waiting for Treasury approval',
  SCHEDULED: 'Scheduled for release',
  PROCESSING: 'Being sent to you now',
};

const PRIORITY_ORDER: Record<'urgent' | 'high' | 'normal', number> = { urgent: 0, high: 1, normal: 2 };

const Reveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number; label?: string }> = ({
  children,
  className = '',
  delay = 0,
  label,
}) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return (
      <section aria-label={label} className={className}>
        {children}
      </section>
    );
  }
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: false, amount: 0.12 }}
      transition={{ duration: 0.45, delay, ease: EASE_SMOOTH }}
    >
      {children}
    </motion.section>
  );
};

const AnimatedCount: React.FC<{
  value: number;
  suffix?: string;
  max?: number;
  className?: string;
  durationMs?: number;
}> = ({ value, suffix = '', max = Number.MAX_SAFE_INTEGER, className = '', durationMs = 780 }) => {
  const prefersReduced = useReducedMotion();
  const target = Math.max(0, Math.min(max, Math.round(value)));
  const [display, setDisplay] = useState<number>(() => (prefersReduced ? target : 0));
  const prevTargetRef = useRef<number>(-1);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(target);
      prevTargetRef.current = target;
      return;
    }
    if (prevTargetRef.current === target) {
      setDisplay(target);
      return;
    }
    const startVal = prevTargetRef.current >= 0 ? prevTargetRef.current : 0;
    prevTargetRef.current = target;
    let rafId = 0;
    const t0 = performance.now();

    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(startVal + (target - startVal) * eased));
      if (p < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, prefersReduced]);

  return <span className={className}>{display.toLocaleString('en-PH')}{suffix}</span>;
};

interface HomeCacheSnapshot {
  applications: StudentApplication[];
  scholarRecord: ScholarRegistryRecord | null;
  announcements: AnnouncementItem[];
  rawDocs: any[];
  deadlines: CalendarEventItem[];
  bursaries: BursaryItem[];
  workStudyJobs: WorkStudyJob[];
  dash?: StudentDashboardSummary | null;
}

export const HomeScreen: React.FC = () => {
  const { user } = useAuth();
  const { subscribe, isConnected, unreadCount } = useRealtime();
  const prefersReduced = useReducedMotion();
  const navigate = useNavigate();

  const homeCacheKey = useMemo(() => buildCacheKey('home', user?.id), [user?.id]);
  const cachedHome = useMemo(() => readScreenCache<HomeCacheSnapshot>(homeCacheKey), [homeCacheKey]);

  const [loading, setLoading] = useState(!cachedHome);
  const [applications, setApplications] = useState<StudentApplication[]>(
    () => cachedHome?.applications || []
  );
  const [scholarRecord, setScholarRecord] = useState<ScholarRegistryRecord | null>(
    () => cachedHome?.scholarRecord || null
  );
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(
    () => cachedHome?.announcements || []
  );
  const [rawDocs, setRawDocs] = useState<any[]>(() => cachedHome?.rawDocs || []);
  const [deadlines, setDeadlines] = useState<CalendarEventItem[]>(
    () => cachedHome?.deadlines || []
  );
  const [bursaries, setBursaries] = useState<BursaryItem[]>(() => cachedHome?.bursaries || []);
  const [workStudyJobs, setWorkStudyJobs] = useState<WorkStudyJob[]>(
    () => cachedHome?.workStudyJobs || []
  );
  const [dash, setDash] = useState<StudentDashboardSummary | null>(() => cachedHome?.dash || null);
  const [fundingTab, setFundingTab] = useState<'bursaries' | 'workstudy'>('bursaries');
  const [openAnnouncement, setOpenAnnouncement] = useState<AnnouncementItem | null>(null);

  // Smooth expandable disclosures keeping Home compact and context-focused
  const [heroExpanded, setHeroExpanded] = useState(false);
  const [showAllActions, setShowAllActions] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => observeOffscreenPause(headerRef.current), []);

  const loadData = useCallback(async (isRefresh = false): Promise<boolean> => {
    const hasWarmCache = Boolean(readScreenCache<HomeCacheSnapshot>(homeCacheKey));
    if (!isRefresh && !hasWarmCache) setLoading(true);
    try {
      const [appsRes, annRes, docsRes, calRes, regRes, burRes, wsRes, dashRes] = await Promise.allSettled([
        getMyApplications(),
        getAnnouncements(),
        getMyDocuments({ summary: true }),
        getCalendarEvents(),
        getMyScholarRecord(),
        getBursaries(),
        getWorkStudyJobs(),
        getMyDashboard(),
      ]);

      const prev = readScreenCache<HomeCacheSnapshot>(homeCacheKey);
      let nextApps = prev?.applications || [];
      let nextAnns = prev?.announcements || [];
      let nextDocs = prev?.rawDocs || [];
      let nextDeadlines = prev?.deadlines || [];
      let nextRecord = prev?.scholarRecord || null;
      let nextBursaries = prev?.bursaries || [];
      let nextWs = prev?.workStudyJobs || [];
      let nextDash = prev?.dash || null;
      if (dashRes.status === 'fulfilled' && dashRes.value.data?.applications) {
        nextDash = dashRes.value.data;
        setDash(nextDash);
      }

      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data)) {
        nextApps = appsRes.value.data;
        setApplications(nextApps);
      }
      if (annRes.status === 'fulfilled') {
        const list = annRes.value.data?.data || [];
        nextAnns = Array.isArray(list) ? list : [];
        setAnnouncements(nextAnns);
      }
      if (docsRes.status === 'fulfilled' && Array.isArray(docsRes.value.data)) {
        nextDocs = docsRes.value.data;
        setRawDocs(nextDocs);
      }
      if (calRes.status === 'fulfilled') {
        const events = calRes.value.data?.data || [];
        const today = new Date().toISOString().split('T')[0];
        nextDeadlines = events
          .filter((e) => e.date >= today)
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 3);
        setDeadlines(nextDeadlines);
      }
      if (regRes.status === 'fulfilled' && regRes.value.data) {
        nextRecord = regRes.value.data;
        setScholarRecord(nextRecord);
      }
      if (burRes.status === 'fulfilled' && Array.isArray(burRes.value.data)) {
        nextBursaries = burRes.value.data;
        setBursaries(nextBursaries);
      }
      if (wsRes.status === 'fulfilled') {
        const raw = wsRes.value.data as any;
        nextWs = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        setWorkStudyJobs(nextWs);
      }

      const ok = appsRes.status === 'fulfilled' || docsRes.status === 'fulfilled';
      if (ok) {
        // Strip heavy base64 document data before caching Home metadata snapshot
        const lightDocs = nextDocs.map((d: any) => ({
          id: d.id,
          name: d.name,
          file_name: d.file_name,
          category: d.category,
          status: d.status,
          reviewer_feedback: d.reviewer_feedback,
          resubmission_of_id: d.resubmission_of_id,
        }));
        writeScreenCache<HomeCacheSnapshot>(homeCacheKey, {
          applications: nextApps,
          scholarRecord: nextRecord,
          announcements: nextAnns,
          rawDocs: lightDocs,
          deadlines: nextDeadlines,
          bursaries: nextBursaries,
          workStudyJobs: nextWs,
          dash: nextDash,
        });
      }
      return ok;
    } catch {
      return false;
    } finally {
      setLoading(false);
    }
  }, [homeCacheKey]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const unsub = subscribe('applications', () => void loadData(true));
    return unsub;
  }, [subscribe, loadData]);

  const activeApp = applications[0] || null;
  const resolved = useMemo(
    () => (activeApp ? resolveSixStageStatus(activeApp) : null),
    [activeApp]
  );
  const latestAnn = announcements[0] || null;

  const missingSlotsCount = useMemo(() => {
    return CORE_DOC_SLOTS.filter(
      (slot) =>
        !rawDocs.some(
          (d) =>
            String(d.status || '').toLowerCase() !== 'rejected' &&
            slot.match(`${d.category || ''} ${d.name || d.file_name || ''}`)
        )
    ).length;
  }, [rawDocs]);

  // Contextual prioritized next-action feed built strictly from real backend data
  const actionItems = useMemo<ActionItem[]>(() => {
    const items: ActionItem[] = [];

    const supersededIds = new Set<string>();
    rawDocs.forEach((d) => {
      if (d.resubmission_of_id) supersededIds.add(String(d.resubmission_of_id));
    });

    // 1. Rejected documents needing immediate correction
    const rejectedDocs = rawDocs.filter(
      (d) =>
        String(d.status || '').toLowerCase() === 'rejected' &&
        !supersededIds.has(String(d.id))
    );
    if (rejectedDocs.length > 0) {
      items.push({
        id: 'rejected-docs',
        priority: 'urgent',
        badge: 'Action Required',
        title: `Correct ${rejectedDocs.length} Rejected Document${rejectedDocs.length > 1 ? 's' : ''}`,
        description:
          rejectedDocs[0]?.reviewer_feedback ||
          `Replace ${rejectedDocs[0]?.name || 'your flagged document'} within the 5-day QCYDO revision window.`,
        ctaLabel: 'Fix Now',
        to: '/vault',
        icon: FileWarning,
      });
    } else if (resolved?.needsAction) {
      items.push({
        id: 'app-amend',
        priority: 'urgent',
        badge: 'Evaluator Request',
        title: 'Respond to QCYDO Document Request',
        description: resolved.nextAction,
        ctaLabel: 'Review',
        to: '/applications',
        icon: AlertTriangle,
      });
    }

    // 2. Missing core scholarship requirements
    const missingSlots = CORE_DOC_SLOTS.filter(
      (slot) =>
        !rawDocs.some(
          (d) =>
            String(d.status || '').toLowerCase() !== 'rejected' &&
            slot.match(`${d.category || ''} ${d.name || d.file_name || ''}`)
        )
    );
    if (missingSlots.length > 0) {
      items.push({
        id: 'missing-docs',
        priority: 'high',
        badge: `${missingSlots.length} Missing`,
        title:
          missingSlots.length === 1
            ? `Upload ${missingSlots[0].label}`
            : `Upload ${missingSlots.length} Missing Requirements`,
        description:
          missingSlots.length === 1
            ? 'Complete your core Document Vault requirements to keep screening on track.'
            : `Missing: ${missingSlots.map((s) => s.label).slice(0, 2).join(', ')}${missingSlots.length > 2 ? '…' : ''}`,
        ctaLabel: 'Open Vault',
        to: '/vault',
        icon: FolderLock,
      });
    }

    // 3. Incomplete student profile fields
    const missingProfileFields: string[] = [];
    if (!user?.phone) missingProfileFields.push('mobile number');
    if (!user?.barangay) missingProfileFields.push('QC barangay');
    if (!user?.department && !scholarRecord?.school) missingProfileFields.push('school');
    if (user?.gpa == null && scholarRecord?.gwa == null) missingProfileFields.push('GWA');
    if (missingProfileFields.length > 0) {
      items.push({
        id: 'complete-profile',
        priority: 'normal',
        badge: 'Profile',
        title: 'Complete Your Scholar Profile',
        description: `Add your ${missingProfileFields.slice(0, 2).join(' and ')} to speed up school endorsement.`,
        ctaLabel: 'Update',
        to: '/profile',
        icon: UserCheck,
      });
    }

    // 4. Upcoming deadlines within 14 days
    const soonDeadline = deadlines.find((ev) => {
      const cd = daysUntil(ev.date);
      return Boolean(cd && cd.days >= 0 && cd.days <= 14);
    });
    if (soonDeadline) {
      const cd = daysUntil(soonDeadline.date);
      items.push({
        id: `deadline-${soonDeadline.id}`,
        priority: cd && cd.days <= 5 ? 'urgent' : 'high',
        badge: cd?.label || 'Upcoming',
        title: soonDeadline.title,
        description: `Due ${formatShortDate(soonDeadline.date)}${soonDeadline.time ? ` • ${soonDeadline.time}` : ''}`,
        ctaLabel: 'Calendar',
        to: '/schedule',
        icon: Calendar,
      });
    }

    // 5. Unread official notifications
    if (unreadCount > 0) {
      items.push({
        id: 'unread-notices',
        priority: 'normal',
        badge: `${unreadCount} Unread`,
        title: 'Review Official QCYDO Updates',
        description: 'You have unread verification updates or notices in your inbox.',
        ctaLabel: 'Inbox',
        to: '/notifications',
        icon: Bell,
      });
    }

    if (dash?.payouts.on_hold) {
      items.push({
        id: 'payout-hold',
        priority: 'urgent',
        badge: 'On Hold',
        title: dash.payouts.on_hold === 1 ? 'Your Payout Is On Hold' : `${dash.payouts.on_hold} Payouts Are On Hold`,
        description: 'Message the scholarship office to find out what they need from you.',
        ctaLabel: 'Ask',
        to: '/messages',
        icon: PauseCircle,
      });
    }

    if (dash?.applications.drafts) {
      items.push({
        id: 'drafts',
        priority: 'high',
        badge: 'Unfinished',
        title: `Finish ${dash.applications.drafts} Draft Application${dash.applications.drafts > 1 ? 's' : ''}`,
        description: 'Complete and submit before the deadline so QCYDO can review it.',
        ctaLabel: 'Finish',
        to: '/applications',
        icon: FilePen,
      });
    }

    if (dash?.applications.waitlisted) {
      items.push({
        id: 'waitlist',
        priority: 'normal',
        badge: 'Waitlist',
        title: `You're On the Waitlist for ${dash.applications.waitlisted} Program${dash.applications.waitlisted > 1 ? 's' : ''}`,
        description: "We'll notify you right away if a slot opens up.",
        ctaLabel: 'View',
        to: '/applications',
        icon: Hourglass,
      });
    }

    if (dash?.workStudy.pending) {
      items.push({
        id: 'time-logs',
        priority: 'normal',
        badge: 'Waiting',
        title: `${dash.workStudy.pending} Time Log${dash.workStudy.pending > 1 ? 's' : ''} Waiting for Approval`,
        description: 'Nothing to do yet. Hours are paid once your supervisor approves them.',
        ctaLabel: 'View',
        to: '/applications',
        icon: Clock,
      });
    }

    return items
      .map((item, index) => ({ item, index }))
      .sort((a, b) => PRIORITY_ORDER[a.item.priority] - PRIORITY_ORDER[b.item.priority] || a.index - b.index)
      .map(({ item }) => item)
      .slice(0, 7);
  }, [rawDocs, resolved, user, scholarRecord, deadlines, unreadCount, dash]);

  const rejectedDocCount = useMemo(() => {
    const superseded = new Set(rawDocs.map((d) => String(d.resubmission_of_id || '')).filter(Boolean));
    return rawDocs.filter(
      (d) => String(d.status || '').toLowerCase() === 'rejected' && !superseded.has(String(d.id))
    ).length;
  }, [rawDocs]);

  const glance = useMemo(() => {
    const inProgress =
      dash?.applications.in_progress ??
      applications.filter((a) => !/approved|granted|rejected|denied|cancel|draft|completed|disbursed/i.test(String(a.status || ''))).length;
    const toFix = dash?.documents.to_fix ?? rejectedDocCount;
    const next = dash?.payouts.next || null;
    const showHours = Boolean(dash && dash.workStudy.total > 0);
    return { inProgress, toFix, next, showHours };
  }, [dash, applications, rejectedDocCount]);

  // Recent Activity derived strictly from live backend records
  const recentActivity = useMemo<RecentActivityRow[]>(() => {
    const rows: RecentActivityRow[] = [];

    if (activeApp) {
      rows.push({
        id: `act-app-${activeApp.id}`,
        title: activeApp.program_name || activeApp.scholarshipTitle || 'Scholarship Application',
        meta: `${activeApp.status} • ${formatShortDate(activeApp.submission_date || activeApp.created_at)}`,
        tone: resolved?.tone === 'success' ? 'emerald' : 'blue',
        to: '/tracker',
      });
    }

    const latestDoc = rawDocs[0];
    if (latestDoc) {
      const docStatus = String(latestDoc.status || 'pending').toLowerCase();
      rows.push({
        id: `act-doc-${latestDoc.id}`,
        title: latestDoc.name || latestDoc.file_name || 'Uploaded Requirement',
        meta: `Vault • ${docStatus.charAt(0).toUpperCase() + docStatus.slice(1)}${latestDoc.upload_date ? ` • ${formatShortDate(latestDoc.upload_date)}` : ''}`,
        tone: docStatus === 'verified' ? 'emerald' : docStatus === 'rejected' ? 'gold' : 'blue',
        to: '/vault',
      });
    }

    if (scholarRecord?.is_verified_scholar) {
      rows.push({
        id: 'act-reg',
        title: 'Official Scholar Registry Active',
        meta: `${scholarRecord.current_term || 'Current Term'} • ${scholarRecord.disbursement_status || 'Verified'}`,
        tone: 'emerald',
        to: '/scholar-id',
      });
    }

    return rows.slice(0, 3);
  }, [activeApp, resolved, rawDocs, scholarRecord]);

  const firstName = (user?.name || 'Scholar').trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const verifiedSchool = scholarRecord?.school || user?.department || 'QC Partner School';
  const verifiedGwa =
    scholarRecord?.gwa != null
      ? Number(scholarRecord.gwa)
      : user?.gpa != null
      ? Number(user.gpa)
      : null;
  const studentIdNumber = scholarRecord?.student_id || user?.student_id || null;
  const grantAmount = activeApp?.amount || scholarRecord?.grant_amount || null;
  const progressPercent = resolved
    ? Math.round((resolved.completedStages / 8) * 100)
    : 0;
  const currentStageMeta = resolved
    ? OFFICIAL_SIX_STAGES[Math.max(0, Math.min(7, resolved.currentStage - 1))]
    : null;
  const nextStageMeta =
    resolved && resolved.currentStage < 8 && !resolved.isRejected
      ? OFFICIAL_SIX_STAGES[resolved.currentStage]
      : null;

  const primaryAction = actionItems[0] || null;
  const visibleActions = actionItems.slice(0, 3);
  const secondaryActions = actionItems.slice(3);
  const ringRadius = 27;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (progressPercent / 100) * ringCircumference;
  const ringTipAngle = (progressPercent / 100) * 2 * Math.PI;
  const ringTipX = Number((32 + ringRadius * Math.cos(ringTipAngle)).toFixed(2));
  const ringTipY = Number((32 + ringRadius * Math.sin(ringTipAngle)).toFixed(2));

  return (
    <PullToRefresh onRefresh={() => loadData(true)}>
      <div className="flex flex-col flex-1 relative">
        {/* PRESTIGE SEAMLESS CURVED GOVSERVE ROYAL NAVY AURORA HEADER */}
        <header
          ref={headerRef}
          data-testid="home-aurora-header"
          className="relative overflow-hidden hero-navy-mesh text-white pt-[calc(var(--app-safe-top)+10px)] px-4 pb-14 rounded-b-[32px] shadow-[0_12px_26px_-10px_rgba(8,20,52,0.48)] border-b border-blue-400/25"
        >
          {/* Living GPU-Composited Sapphire & QC Gold Aurora Orbs (2 feathered layers; pause off-screen) */}
          <div
            aria-hidden="true"
            className="hero-orb-sky pointer-events-none absolute -top-14 -right-10 h-52 w-52 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.42)_0%,rgba(37,99,235,0.16)_50%,transparent_74%)]"
          />
          <div
            aria-hidden="true"
            className="hero-orb-gold pointer-events-none absolute -bottom-12 -left-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.32)_0%,rgba(245,158,11,0.1)_48%,transparent_72%)]"
          />

          <div className="relative z-10 space-y-3">
            {/* Row 1: Official Crest + Brand + Utility Bell & Avatar (No refresh/theme toggles) */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                <div className="h-8.5 w-8.5 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-[0_6px_16px_-4px_rgba(0,0,0,0.45)] ring-2 ring-amber-300/55">
                  <img
                    src="/logo-system.webp"
                    alt="GovServe"
                    className="h-full w-full object-contain rounded-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block font-heading font-extrabold text-[14.5px] leading-none tracking-tight text-white truncate">
                    EduScholar
                  </span>
                  <p className="text-[10px] text-sky-200/90 font-bold mt-0.5 truncate">
                    GovServe • Quezon City QCYDO
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <NotificationBellButton
                  variant="hero"
                  unreadCount={unreadCount}
                  onClick={() => navigate('/notifications')}
                  className="h-8.5 w-8.5"
                />

                <motion.button
                  whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Student Profile"
                  onClick={() => {
                    tapHaptic();
                    navigate('/profile');
                  }}
                  className="h-8.5 w-8.5 rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] ring-2 ring-amber-300/70 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-sm"
                >
                  {user?.avatar ? (
                    <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                  ) : (
                    getInitials(user?.name)
                  )}
                </motion.button>
              </div>
            </div>

            {/* Row 2: Borderless Personalized Greeting & Metallic Verified Scholar Badge */}
            <div className="flex items-end justify-between gap-2 pt-0.5">
              <div className="min-w-0">
                <h1 className="font-heading font-extrabold text-[19px] leading-tight tracking-tight text-white truncate">
                  {greeting}, <span className="gold-text-shimmer">{firstName}</span>
                </h1>
                <p className="text-[11px] text-blue-100/80 font-medium truncate mt-0.5">
                  {studentIdNumber ? `ID ${studentIdNumber}` : verifiedSchool}
                  {user?.barangay ? ` • Brgy. ${user.barangay}` : ''}
                </p>
              </div>

              {scholarRecord?.is_verified_scholar ? (
                <span className="verified-gold-shimmer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/22 border border-amber-300/45 text-[10.5px] font-extrabold text-amber-200 shrink-0 shadow-[0_4px_12px_-4px_rgba(245,158,11,0.38)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span>Verified Scholar</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/16 border border-white/22 text-[10.5px] font-bold text-blue-100 shrink-0">
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      isConnected ? 'bg-emerald-400' : 'bg-sky-300'
                    }`}
                  />
                  <span>{isConnected ? 'Live Sync' : 'Synced'}</span>
                </span>
              )}
            </div>
          </div>

          {/* Signature Living GovServe 3-Layer Flowing Wave Ribbon */}
          <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-11 opacity-95" />
        </header>

        {/* Main Scrollable Dashboard Content (Prestige Grant Pass overlaps the Navy Canopy!) */}
        <div className="relative z-10 px-3.5 -mt-5 space-y-4 pb-2">
          {loading ? (
            <MobileLoading label="Loading your scholar dashboard..." cards={3} />
          ) : (
            <>
              {/* 1. PRESTIGE SCHOLARSHIP GRANT PASS CARD (High-Contrast Pearl/Obsidian + Gold Trim + Circular Ring) */}
              <section aria-label="Scholarship Summary">
                {activeApp && resolved ? (
                  <div className="rounded-[26px] overflow-hidden relative bg-gradient-to-br from-white via-[#FAFDFE] to-[#EAF3FF] dark:from-[#0F2248] dark:via-[#0B1834] dark:to-[#081228] border border-blue-200/90 dark:border-blue-400/25 shadow-[0_12px_28px_-10px_rgba(9,24,62,0.24),0_2px_6px_rgba(9,24,62,0.06)] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.68)] [contain:layout_style]">
                    {/* Flowing Royal-Blue to QC-Gold Top Specular Hairline */}
                    <div className="h-[3.5px] w-full prestige-trim-flow" />

                    {/* Faint Embossed Official Seal Watermark */}
                    <img
                      src="/logo-system.webp"
                      alt=""
                      aria-hidden="true"
                      width={128}
                      height={128}
                      decoding="async"
                      className="pointer-events-none select-none absolute -right-5 -top-4 h-32 w-32 opacity-[0.055] dark:opacity-[0.09] grayscale"
                    />

                    {/* Subtle Flowing GovServe Wavy Ribbon along Bottom Edge */}
                    <GovServeLiquidWave className="absolute inset-x-0 bottom-0 h-11 opacity-60 dark:opacity-75" />

                    <div className="relative z-10 p-4 space-y-3.5">
                      {/* Header: Refined Eyebrow + Status Pill */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#1D4ED8] dark:text-sky-300">
                          <span className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-amber-400/30" />
                          <span>Active Scholarship</span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold tracking-tight border ${
                            resolved.isRejected
                              ? 'bg-rose-500/12 border-rose-300/60 text-rose-700 dark:text-rose-300 dark:border-rose-500/35'
                              : resolved.needsAction
                              ? 'bg-amber-500/14 border-amber-300/60 text-amber-800 dark:text-amber-300 dark:border-amber-500/35'
                              : 'bg-emerald-500/12 border-emerald-300/70 text-emerald-700 dark:bg-emerald-500/16 dark:text-emerald-300 dark:border-emerald-400/35'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              resolved.isRejected
                                ? 'bg-rose-500'
                                : resolved.needsAction
                                ? 'bg-amber-500 ring-2 ring-amber-400/35'
                                : 'bg-emerald-500 ring-2 ring-emerald-400/35'
                            }`}
                          />
                          <span>{resolved.label}</span>
                        </span>
                      </div>

                      {/* Title + Grant Award + Animated Circular Progress Ring */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              tapHaptic();
                              navigate('/tracker');
                            }}
                            className="w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-lg"
                          >
                            <h2 className="font-heading font-extrabold text-[17.5px] min-[380px]:text-[18.5px] text-[#0A162E] dark:text-white leading-[1.2] tracking-tight line-clamp-2 group-hover:text-[#1D4ED8] dark:group-hover:text-sky-300 transition-colors">
                              {activeApp.program_name ||
                                activeApp.scholarshipTitle ||
                                activeApp.title ||
                                scholarRecord?.program_name ||
                                'Quezon City Scholarship'}
                            </h2>
                            {activeApp.application_code && (
                              <p className="text-[10.5px] font-mono font-semibold text-muted tracking-wide mt-0.5">
                                {activeApp.application_code}
                              </p>
                            )}
                          </button>

                          <div>
                            <p className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-muted">
                              Grant Award
                            </p>
                            {grantAmount ? (
                              <AnimatedCurrency
                                amount={grantAmount}
                                className="font-heading font-extrabold text-[26px] min-[380px]:text-[28px] leading-none tracking-tight text-[#0A162E] dark:text-white mt-1 block"
                              />
                            ) : (
                              <span className="font-heading font-extrabold text-[24px] leading-none text-muted mt-1 block">
                                —
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Sculpted Living Circular SVG Progress Ring */}
                        <button
                          type="button"
                          data-testid="home-progress-ring"
                          onClick={() => {
                            tapHaptic();
                            navigate('/tracker');
                          }}
                          aria-label={`Progress ${progressPercent} percent — open tracker`}
                          className="relative h-[76px] w-[76px] shrink-0 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                        >
                          {/* Breathing Ambient Sapphire-Gold Aura Behind Ring */}
                          <span
                            aria-hidden="true"
                            className={`ring-halo-breathe pointer-events-none absolute inset-1 rounded-full ${
                              resolved.isRejected
                                ? 'bg-[radial-gradient(circle,rgba(244,63,94,0.22)_0%,transparent_72%)]'
                                : 'bg-[radial-gradient(circle,rgba(56,189,248,0.24)_0%,rgba(245,158,11,0.12)_55%,transparent_76%)]'
                            }`}
                          />
                          <svg className="relative z-10 h-[76px] w-[76px] -rotate-90 overflow-visible" viewBox="0 0 64 64">
                            <defs>
                              <linearGradient id="homePrestigeRing" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                                <stop offset="0%" stopColor="#1D4ED8" />
                                <stop offset="48%" stopColor="#38BDF8" />
                                <stop offset="82%" stopColor="#F59E0B" />
                                <stop offset="100%" stopColor="#1D4ED8" />
                              </linearGradient>
                            </defs>
                            {/* Subtle Base Track */}
                            <circle
                              cx="32"
                              cy="32"
                              r={ringRadius}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="5"
                              className="text-blue-200/70 dark:text-white/12"
                            />
                            {/* Smooth Chromatic Progress Arc */}
                            <motion.circle
                              cx="32"
                              cy="32"
                              r={ringRadius}
                              fill="none"
                              stroke={resolved.isRejected ? '#F43F5E' : 'url(#homePrestigeRing)'}
                              strokeWidth="5"
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              initial={prefersReduced ? false : { strokeDashoffset: ringCircumference }}
                              animate={{ strokeDashoffset: ringDashOffset }}
                              transition={{ duration: prefersReduced ? 0 : 0.72, ease: EASE_SMOOTH }}
                            />
                            {/* Glowing Living Beacon Dot at Exact Progress Arc Tip */}
                            {!resolved.isRejected && progressPercent > 0 && progressPercent < 100 && (
                              <g>
                                <circle
                                  cx={ringTipX}
                                  cy={ringTipY}
                                  r="5"
                                  fill="rgba(245,158,11,0.34)"
                                  className="ring-tip-pulse"
                                />
                                <circle
                                  cx={ringTipX}
                                  cy={ringTipY}
                                  r="2.6"
                                  fill="#FFFFFF"
                                  stroke="#F59E0B"
                                  strokeWidth="1.2"
                                />
                              </g>
                            )}
                          </svg>
                          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center leading-none pointer-events-none">
                            <AnimatedCount
                              value={progressPercent}
                              suffix="%"
                              max={100}
                              className={`font-heading font-extrabold text-[15px] tabular-nums ${
                                resolved.isRejected
                                  ? 'text-rose-600 dark:text-rose-300'
                                  : 'ring-percent-flow'
                              }`}
                            />
                            <span className="text-[7.5px] font-extrabold uppercase tracking-wide text-muted mt-0.5">
                              {resolved.currentStage} of 6
                            </span>
                          </div>
                        </button>
                      </div>

                      {/* Modern 6-Segment Living Progress Conduit + Readable Stage Context */}
                      <div
                        onClick={() => {
                          tapHaptic();
                          navigate('/tracker');
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            tapHaptic();
                            navigate('/tracker');
                          }
                        }}
                        className="space-y-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-xl"
                      >
                        <div
                          data-testid="home-stage-track"
                          className={`grid grid-cols-8 gap-1 ${
                            !prefersReduced && !resolved.isRejected && progressPercent > 0
                              ? 'stage-conduit-wave'
                              : ''
                          }`}
                          role="progressbar"
                          aria-valuenow={progressPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Application stage ${resolved.currentStage} of 8: ${currentStageMeta?.title || resolved.label}`}
                        >
                          {OFFICIAL_SIX_STAGES.map((stage) => {
                            const isCompleted =
                              stage.stage <= resolved.completedStages && !resolved.isRejected;
                            const isCurrent = stage.stage === resolved.currentStage;
                            const isErr = resolved.isRejected && isCurrent;
                            const isWarn = resolved.needsAction && isCurrent;

                            return (
                              <span
                                key={stage.key}
                                className={`h-[7px] rounded-full transition-colors duration-200 ${
                                  isErr
                                    ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)]'
                                    : isWarn
                                    ? 'stage-bar-warn'
                                    : isCurrent
                                    ? 'stage-bar-active'
                                    : isCompleted
                                    ? 'stage-bar-completed'
                                    : 'bg-blue-950/10 dark:bg-white/12'
                                }`}
                              />
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11.5px] leading-snug">
                          <span className="font-bold text-foreground truncate">
                            Stage {resolved.currentStage} of 8 ·{' '}
                            <span className="text-[#1D4ED8] dark:text-sky-300">
                              {currentStageMeta?.title || 'In Progress'}
                            </span>
                          </span>
                          <span className="text-[10.5px] font-semibold text-muted shrink-0 whitespace-nowrap">
                            {resolved.isRejected
                              ? 'Review notice'
                              : resolved.needsAction
                              ? 'Action needed'
                              : nextStageMeta
                              ? `Next: ${nextStageMeta.shortTitle}`
                              : 'Completed'}
                          </span>
                        </div>
                      </div>

                      {/* Sleek Inline Quick Meta Pills + Expandable Details Toggle */}
                      <div className="pt-2 border-t border-blue-200/55 dark:border-blue-400/15">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                            {verifiedGwa != null && (
                              <span className="px-2 py-1 rounded-lg bg-blue-500/10 dark:bg-blue-400/15 border border-blue-300/40 dark:border-blue-400/20 text-[10.5px] font-extrabold text-[#1D4ED8] dark:text-sky-200 tabular-nums shrink-0">
                                GWA {verifiedGwa.toFixed(2)}
                              </span>
                            )}
                            <button
                              type="button"
                              data-compact-touch="true"
                              onClick={() => {
                                tapHaptic();
                                navigate('/scholar-id');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-400/15 dark:bg-amber-400/15 border border-amber-400/40 text-[10.5px] font-extrabold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                            >
                              <QrCode className="h-3 w-3 shrink-0" />
                              <span>Scholar ID</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-expanded={heroExpanded}
                            onClick={() => {
                              tapHaptic();
                              setHeroExpanded((v) => !v);
                            }}
                            className="inline-flex items-center gap-1 py-1 text-[11px] font-bold text-muted hover:text-[#1D4ED8] dark:hover:text-sky-300 transition-colors cursor-pointer shrink-0"
                          >
                            <span>{heroExpanded ? 'Less' : 'Details'}</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                heroExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <AnimatePresence initial={false}>
                          {heroExpanded && (
                            <motion.div
                              initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                              transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_SMOOTH }}
                              className="overflow-hidden"
                            >
                              <div className="pt-2.5 pb-0.5 space-y-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    tapHaptic();
                                    navigate('/tracker');
                                  }}
                                  className="w-full text-left flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-blue-50/80 dark:bg-[#09152B]/70 border border-blue-200/60 dark:border-blue-400/15 text-[11.5px] text-foreground/90 leading-snug cursor-pointer"
                                >
                                  <span className="line-clamp-2 flex-1">{resolved.nextAction}</span>
                                  <ArrowUpRight className="h-4 w-4 text-[#1D4ED8] dark:text-sky-300 shrink-0" />
                                </button>
                                <p className="text-[11px] text-muted px-0.5 truncate">
                                  <strong className="text-foreground">Institution:</strong> {verifiedSchool}
                                </p>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[26px] overflow-hidden relative bg-gradient-to-br from-white via-[#FAFDFE] to-[#EAF3FF] dark:from-[#0F2248] dark:via-[#0B1834] dark:to-[#081228] border border-blue-200/90 dark:border-blue-400/25 shadow-[0_22px_46px_-14px_rgba(9,24,62,0.34)] p-5 space-y-3">
                    <div className="h-[3.5px] absolute inset-x-0 top-0 bg-gradient-to-r from-[#1D4ED8] via-[#38BDF8] to-[#F59E0B]" />
                    <GovServeLiquidWave className="absolute inset-x-0 bottom-0 h-12 opacity-70" />
                    <div className="relative z-10 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-sky-300">
                          AY 2026–2027 Open
                        </span>
                        <h2 className="font-heading font-extrabold text-[18px] text-foreground pt-0.5">
                          Ready for Your Scholarship?
                        </h2>
                        <p className="text-xs text-muted leading-relaxed">
                          Explore official Quezon City scholarship tracks matching your GWA and submit requirements cleanly from your phone.
                        </p>
                      </div>
                      <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#3B82F6] text-white flex items-center justify-center shrink-0 shadow-[0_10px_22px_-8px_rgba(29,78,216,0.55)]">
                        <GraduationCap className="h-5 w-5" />
                      </div>
                    </div>
                    <MobileButton className="w-full relative z-10" onClick={() => navigate('/opportunities')}>
                      <GraduationCap className="h-4 w-4" /> Explore Matching Programs
                    </MobileButton>
                  </div>
                )}
              </section>

              <Reveal label="At a Glance" className="space-y-2">
                <SectionHeading title="At a Glance" subtitle="Your scholarship today" />
                <div data-testid="home-glance" className="grid grid-cols-2 gap-2.5">
                  {[
                    {
                      key: 'apps',
                      icon: FileText,
                      tone: 'bg-blue-500/12 text-[#1D4ED8] dark:text-sky-300',
                      value: <AnimatedCount value={glance.inProgress} />,
                      label: 'Applications in progress',
                      note: dash?.latest ? `Latest: ${dash.latest.status}` : applications.length ? `${applications.length} total` : 'None yet',
                      to: '/applications',
                    },
                    {
                      key: 'docs',
                      icon: FileWarning,
                      tone: glance.toFix
                        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                        : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
                      value: <AnimatedCount value={glance.toFix} />,
                      label: 'Documents to fix',
                      note: dash ? `${dash.documents.verified} verified · ${dash.documents.pending} in review` : glance.toFix ? 'Re-upload in the vault' : 'All good',
                      to: '/vault',
                    },
                    {
                      key: 'payout',
                      icon: Wallet,
                      tone: 'bg-amber-500/14 text-amber-700 dark:text-amber-300',
                      value: glance.next ? <AnimatedCurrency amount={glance.next.amount} /> : <span>—</span>,
                      label: 'Next payout',
                      note: glance.next ? PAYOUT_STEP[glance.next.status] || glance.next.status : 'None scheduled yet',
                      to: '/tracker',
                    },
                    glance.showHours && dash
                      ? {
                          key: 'hours',
                          icon: Clock,
                          tone: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
                          value: <AnimatedCount value={dash.workStudy.week} />,
                          label: 'Work-study hours this week',
                          note: dash.workStudy.pending ? `${dash.workStudy.pending} waiting for approval` : 'All logs approved',
                          to: '/applications',
                        }
                      : {
                          key: 'awarded',
                          icon: GraduationCap,
                          tone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
                          value: <AnimatedCount value={dash?.applications.awarded ?? 0} />,
                          label: 'Programs awarded',
                          note: dash?.payouts.received_this_year
                            ? `${formatCurrency(dash.payouts.received_this_year)} received this year`
                            : 'Payouts show here once released',
                          to: '/history',
                        },
                  ].map((tile) => {
                    const Icon = tile.icon;
                    return (
                      <button
                        key={tile.key}
                        type="button"
                        data-testid={`glance-${tile.key}`}
                        onClick={() => {
                          tapHaptic();
                          navigate(tile.to);
                        }}
                        className="glass-surface rounded-[20px] p-3 text-left flex flex-col gap-1.5 min-w-0 cursor-pointer active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                      >
                        <span className={`h-8 w-8 rounded-xl inline-flex items-center justify-center ${tile.tone}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="font-heading font-extrabold text-[22px] leading-none tracking-tight text-foreground tabular-nums truncate">
                          {tile.value}
                        </span>
                        <span className="text-[11.5px] font-bold text-foreground leading-snug">{tile.label}</span>
                        <span className="text-[10.5px] text-muted leading-snug line-clamp-2">{tile.note}</span>
                      </button>
                    );
                  })}
                </div>
              </Reveal>

              <Reveal label="Needs Your Attention" className="space-y-2">
                <SectionHeading
                  title="Needs Your Attention"
                  subtitle={
                    actionItems.length > 0
                      ? `Most urgent first · ${actionItems.length} item${actionItems.length > 1 ? 's' : ''}`
                      : 'Nothing to do right now'
                  }
                  actionLabel={secondaryActions.length > 0 ? (showAllActions ? 'Show less' : `+${secondaryActions.length} more`) : undefined}
                  onAction={secondaryActions.length > 0 ? () => setShowAllActions((v) => !v) : undefined}
                />

                {!primaryAction ? (
                  <LiquidGlassCard className="p-3.5 flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <ClipboardCheck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-foreground">
                        You&apos;re All Caught Up!
                      </p>
                      <p className="text-[11.5px] text-muted mt-0.5 leading-snug">
                        No missing core documents or urgent deadlines right now.
                      </p>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                  </LiquidGlassCard>
                ) : (
                  <div className="space-y-2">
                    {[...visibleActions, ...(showAllActions ? secondaryActions : [])].map((task) => {
                      const Icon = task.icon;
                      const isUrgent = task.priority === 'urgent';
                      return (
                        <LiquidGlassCard
                          key={task.id}
                          variant={isUrgent ? 'urgent' : 'surface'}
                          onClick={() => navigate(task.to)}
                          className="p-3.5 flex items-center gap-3 relative overflow-hidden"
                        >
                          <div
                            className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 ${
                              isUrgent
                                ? 'bg-amber-500 text-white shadow-[0_6px_14px_-4px_rgba(245,158,11,0.5)]'
                                : 'bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(29,78,216,0.45)]'
                            }`}
                          >
                            <Icon className="h-4.5 w-4.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <StatusPill
                              label={task.badge}
                              tone={isUrgent ? 'warning' : 'info'}
                            />
                            <p className="text-[13px] font-extrabold text-foreground leading-snug mt-1">
                              {task.title}
                            </p>
                            <p className="text-[11px] text-muted leading-snug line-clamp-2 mt-0.5">
                              {task.description}
                            </p>
                          </div>
                          <span className="text-[11px] font-extrabold text-[#1D4ED8] dark:text-sky-300 inline-flex items-center gap-0.5 shrink-0">
                            {task.ctaLabel}
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </LiquidGlassCard>
                      );
                    })}
                  </div>
                )}
              </Reveal>

              {deadlines.length > 0 && (
                <Reveal label="Coming Up" className="space-y-2">
                  <SectionHeading
                    title="Coming Up"
                    subtitle="Deadlines and events from QCYDO"
                    actionLabel="Smart Calendar"
                    onAction={() => navigate('/schedule')}
                  />
                  <div className="space-y-2">
                    {deadlines.map((ev) => {
                      const countdown = daysUntil(ev.date);
                      return (
                        <LiquidGlassCard
                          key={ev.id}
                          onClick={() => navigate('/schedule')}
                          className="p-3 flex items-center gap-3"
                        >
                          <div className="h-11 w-11 rounded-2xl glass-tile text-[#1D4ED8] dark:text-sky-200 flex flex-col items-center justify-center shrink-0 leading-none">
                            <span className="text-[9.5px] font-extrabold uppercase">
                              {new Date(ev.date).toLocaleDateString('en-US', { month: 'short' })}
                            </span>
                            <span className="font-heading font-extrabold text-sm mt-0.5 tabular-nums">
                              {new Date(ev.date).getDate()}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-extrabold text-foreground truncate">
                              {ev.title}
                            </p>
                            <p className="text-[11px] text-muted mt-0.5 truncate">
                              {ev.category}
                              {ev.time ? ` • ${ev.time}` : ''}
                            </p>
                          </div>
                          {countdown && (
                            <StatusPill
                              label={countdown.label}
                              tone={countdown.urgent ? 'danger' : 'info'}
                            />
                          )}
                        </LiquidGlassCard>
                      );
                    })}
                  </div>
                </Reveal>
              )}
              <Reveal label="Quick Services" className="space-y-2.5">
                <SectionHeading
                  title="Quick Services"
                  subtitle="Direct access to GovServe student services"
                  actionLabel="All Tools"
                  onAction={() => navigate('/more')}
                />
                <StaggerList staggerDelay={0.025} className="grid grid-cols-4 gap-2">
                  {[
                    {
                      label: 'Programs',
                      icon: GraduationCap,
                      to: '/opportunities',
                      highlight: true,
                    },
                    {
                      label: 'Applications',
                      icon: FileText,
                      to: '/applications',
                      badge: applications.length > 0 ? applications.length : undefined,
                    },
                    {
                      label: 'Doc Vault',
                      icon: FolderLock,
                      to: '/vault',
                      badge: missingSlotsCount > 0 ? missingSlotsCount : undefined,
                    },
                    {
                      label: 'Tracker',
                      icon: Compass,
                      to: '/tracker',
                    },
                    {
                      label: 'Renewal',
                      icon: RotateCcw,
                      to: '/renewal',
                    },
                    {
                      label: 'Schedule',
                      icon: Calendar,
                      to: '/schedule',
                      badge: deadlines.length > 0 ? deadlines.length : undefined,
                    },
                    {
                      label: 'Scholar ID',
                      icon: IdCard,
                      to: '/scholar-id',
                    },
                    {
                      label: 'Support',
                      icon: MessageSquare,
                      to: '/messages',
                    },
                  ].map((svc) => (
                    <StaggerItem key={svc.label}>
                      <LiquidServiceTile
                        label={svc.label}
                        icon={svc.icon}
                        badge={svc.badge}
                        highlight={Boolean(svc.highlight)}
                        onClick={() => navigate(svc.to)}
                      />
                    </StaggerItem>
                  ))}
                </StaggerList>
              </Reveal>
              {(bursaries.length > 0 || workStudyJobs.length > 0) && (
                <Reveal label="Bursaries and Work-Study" className="space-y-2.5">
                  <div className="flex items-end justify-between gap-2 px-0.5">
                    <div className="min-w-0">
                      <p className="text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-sky-300">
                        More Ways to Fund Your Studies
                      </p>
                      <h2 className="font-heading font-extrabold text-[15.5px] text-foreground tracking-tight leading-snug mt-0.5">
                        Bursaries &amp; Work-Study
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        tapHaptic();
                        navigate(
                          fundingTab === 'bursaries'
                            ? '/opportunities?tab=bursaries'
                            : '/opportunities?tab=workstudy'
                        );
                      }}
                      className="text-xs font-bold text-primary active:opacity-70 cursor-pointer py-1 shrink-0"
                    >
                      Explore All
                    </button>
                  </div>

                  {/* Distinct Visual Identity Switcher: Navy+Gold Bursaries vs Royal+Emerald Work-Study */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl glass-surface">
                    <button
                      type="button"
                      onClick={() => {
                        tapHaptic();
                        setFundingTab('bursaries');
                      }}
                      className={`min-h-[38px] px-2.5 rounded-xl text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        fundingTab === 'bursaries'
                          ? 'bg-gradient-to-r from-[#0B1B38] via-[#132C59] to-[#B45309] text-white shadow-[0_8px_18px_-6px_rgba(180,83,9,0.55)]'
                          : 'text-muted hover:text-foreground'
                      }`}
                    >
                      <HandCoins className={`h-3.5 w-3.5 shrink-0 ${fundingTab === 'bursaries' ? 'text-amber-300' : 'text-amber-600 dark:text-amber-400'}`} />
                      <span>Bursaries ({bursaries.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        tapHaptic();
                        setFundingTab('workstudy');
                      }}
                      className={`min-h-[38px] px-2.5 rounded-xl text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        fundingTab === 'workstudy'
                          ? 'bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#059669] text-white shadow-[0_8px_18px_-6px_rgba(5,150,105,0.45)]'
                          : 'text-muted hover:text-foreground'
                      }`}
                    >
                      <Briefcase className={`h-3.5 w-3.5 shrink-0 ${fundingTab === 'workstudy' ? 'text-emerald-200' : 'text-emerald-600 dark:text-emerald-400'}`} />
                      <span>Work-Study ({workStudyJobs.length})</span>
                    </button>
                  </div>

                  <AnimatePresence mode="wait">
                    {fundingTab === 'bursaries' ? (
                      <motion.div
                        key="funding-bursaries"
                        initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                        className="space-y-2.5"
                      >
                        {/* Swipeable Cinematic Visual Bursary Cards (Matching Programs & Aid Motion Banners) */}
                        <div className="-mx-3.5 px-3.5 scroll-px-3.5 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
                          {bursaries.map((b) => {
                            const dl = b.deadline ? daysUntil(b.deadline) : null;
                            const isPast = Boolean(dl && dl.days < 0);
                            return (
                              <div
                                key={b.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  tapHaptic();
                                  navigate('/opportunities?tab=bursaries');
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    tapHaptic();
                                    navigate('/opportunities?tab=bursaries');
                                  }
                                }}
                                className="w-[266px] shrink-0 snap-start rounded-[22px] overflow-hidden glass-surface border border-amber-300/50 dark:border-amber-400/25 shadow-[0_16px_32px_-16px_rgba(9,24,62,0.32)] active:scale-[0.985] transition-transform cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                              >
                                <ProgramMotionBanner
                                  title={b.title}
                                  description={`${b.description || ''} ${b.eligibility || ''}`}
                                  category={b.type}
                                  heightClass="h-[124px]"
                                  topLeftSlot={
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-950/82 border border-amber-300/55 text-[11px] font-extrabold text-amber-200 tabular-nums shadow-sm">
                                      {formatCurrency(b.amount)}
                                    </span>
                                  }
                                  topRightSlot={
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold border ${
                                        isPast
                                          ? 'bg-amber-950/85 border-amber-300/50 text-amber-200'
                                          : 'bg-emerald-950/85 border-emerald-400/55 text-emerald-200'
                                      }`}
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          isPast ? 'bg-amber-300' : 'bg-emerald-400'
                                        }`}
                                      />
                                      {isPast ? 'Next Cycle' : 'Open Now'}
                                    </span>
                                  }
                                  bottomLeftSlot={
                                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-300 truncate block">
                                      {b.type || 'Emergency Aid'}
                                    </span>
                                  }
                                />
                                <div className="p-3 space-y-2">
                                  <h3 className="font-heading font-extrabold text-[13.5px] text-foreground leading-snug line-clamp-2 min-h-[37px]">
                                    {b.title}
                                  </h3>
                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60 text-[10.5px]">
                                    <span className="text-muted font-medium truncate">
                                      {b.deadline ? `Due ${formatShortDate(b.deadline)}` : 'QCYDO Need-Based Aid'}
                                    </span>
                                    <span className="font-extrabold text-amber-700 dark:text-amber-300 inline-flex items-center gap-0.5 shrink-0">
                                      Details <ChevronRight className="h-3.5 w-3.5" />
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            tapHaptic();
                            navigate('/opportunities?tab=bursaries');
                          }}
                          className="w-full py-2.5 px-3.5 rounded-2xl glass-surface border border-amber-300/45 dark:border-amber-400/20 text-[11.5px] font-extrabold text-amber-800 dark:text-amber-200 flex items-center justify-between cursor-pointer active:scale-[0.99] transition-transform"
                        >
                          <span>See all bursaries &amp; emergency aid ({bursaries.length})</span>
                          <ChevronRight className="h-4 w-4 shrink-0" />
                        </button>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="funding-workstudy"
                        initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                        className="space-y-2.5"
                      >
                        {/* Swipeable Cinematic Visual Work-Study Cards (Matching Programs & Aid Motion Banners) */}
                        <div className="-mx-3.5 px-3.5 scroll-px-3.5 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
                          {workStudyJobs.map((job) => {
                            const rate = Math.round(Number(job.hourly_rate || 120));
                            const slots = Math.max(
                              1,
                              (job.slots_available ?? 3) - (job.slots_filled ?? 0)
                            );
                            return (
                              <div
                                key={job.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  tapHaptic();
                                  navigate('/opportunities?tab=workstudy');
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    tapHaptic();
                                    navigate('/opportunities?tab=workstudy');
                                  }
                                }}
                                className="w-[266px] shrink-0 snap-start rounded-[22px] overflow-hidden glass-surface border border-emerald-300/50 dark:border-emerald-400/25 shadow-[0_16px_32px_-16px_rgba(9,24,62,0.32)] active:scale-[0.985] transition-transform cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                              >
                                <ProgramMotionBanner
                                  code={job.job_code}
                                  title={job.title}
                                  description={`${job.description || ''} ${job.department || ''} work-study`}
                                  category="work-study"
                                  heightClass="h-[124px]"
                                  topLeftSlot={
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-950/82 border border-sky-300/55 text-[11px] font-extrabold text-sky-200 tabular-nums shadow-sm">
                                      ₱{rate}/hr
                                    </span>
                                  }
                                  topRightSlot={
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/85 border border-emerald-400/55 text-[9.5px] font-extrabold text-emerald-200">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                      {slots} slots open
                                    </span>
                                  }
                                  bottomLeftSlot={
                                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-300 truncate block">
                                      {job.department || 'Campus Office'}
                                    </span>
                                  }
                                />
                                <div className="p-3 space-y-2">
                                  <h3 className="font-heading font-extrabold text-[13.5px] text-foreground leading-snug line-clamp-2 min-h-[37px]">
                                    {job.title}
                                  </h3>
                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60 text-[10.5px]">
                                    <span className="text-muted font-medium truncate">
                                      {job.max_hours_per_week || 15} hrs/wk · {job.location || 'QC Campus'}
                                    </span>
                                    <span className="font-extrabold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-0.5 shrink-0">
                                      Apply <ChevronRight className="h-3.5 w-3.5" />
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            tapHaptic();
                            navigate('/opportunities?tab=workstudy');
                          }}
                          className="w-full py-2.5 px-3.5 rounded-2xl glass-surface border border-emerald-300/45 dark:border-emerald-400/20 text-[11.5px] font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center justify-between cursor-pointer active:scale-[0.99] transition-transform"
                        >
                          <span>See all work-study jobs ({workStudyJobs.length})</span>
                          <ChevronRight className="h-4 w-4 shrink-0" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Reveal>
              )}
              {latestAnn && (
                <Reveal label="Official Announcements" className="space-y-2">
                  <SectionHeading
                    title="Latest Announcements"
                    actionLabel="View All"
                    onAction={() => navigate('/announcements')}
                  />
                  <LiquidGlassCard
                    onClick={() => setOpenAnnouncement(latestAnn)}
                    className="p-3.5 flex items-center gap-3"
                  >
                    <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#3B82F6] text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_-6px_rgba(29,78,216,0.45)]">
                      <Megaphone className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-sky-300">
                          {latestAnn.sent_by || 'QCYDO Advisory'}
                        </span>
                        <span className="text-[10px] text-muted">
                          • {formatShortDate(latestAnn.created_at)}
                        </span>
                      </div>
                      <p className="text-[13px] font-extrabold text-foreground truncate mt-0.5">
                        {latestAnn.title}
                      </p>
                      <p className="text-[11px] text-muted line-clamp-1 mt-0.5">
                        {latestAnn.message}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#1D4ED8] dark:text-sky-300 shrink-0" />
                  </LiquidGlassCard>
                </Reveal>
              )}
              {recentActivity.length > 0 && (
                <Reveal label="Recent Activity" className="space-y-2">
                  <SectionHeading
                    title="Recent Activity"
                    actionLabel="History"
                    onAction={() => navigate('/history')}
                  />
                  <LiquidGlassCard className="divide-y divide-blue-200/40 dark:divide-blue-400/15 overflow-hidden">
                    {recentActivity.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          tapHaptic();
                          navigate(item.to);
                        }}
                        className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-blue-500/5 transition-colors cursor-pointer"
                      >
                        <span className="h-8 w-8 rounded-xl glass-tile text-[#1D4ED8] dark:text-sky-300 inline-flex items-center justify-center shrink-0">
                          <Clock className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-bold text-foreground truncate">
                            {item.title}
                          </p>
                          <p className="text-[10.5px] text-muted truncate mt-0.5">
                            {item.meta}
                          </p>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 text-muted shrink-0" />
                      </button>
                    ))}
                  </LiquidGlassCard>
                </Reveal>
              )}

              {/* Official Legal & Data Privacy Notice (Preserved) */}
              <footer className="pt-1 pb-2 text-center">
                <p className="text-[10.5px] text-muted leading-relaxed">
                  Official Quezon City Youth Development Office • GovServe Student Portal
                  <br />
                  Protected under RA 10173 (Data Privacy Act of 2012)
                </p>
              </footer>
            </>
          )}
        </div>

        {/* Announcement Detail Sheet */}
        <BottomSheet
          open={Boolean(openAnnouncement)}
          onClose={() => setOpenAnnouncement(null)}
          title={openAnnouncement?.title || 'Official Advisory'}
          subtitle={
            openAnnouncement
              ? `${openAnnouncement.sent_by || 'QCYDO'} • ${formatShortDate(openAnnouncement.created_at)}`
              : undefined
          }
        >
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
            {openAnnouncement?.message}
          </p>
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
