import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Megaphone,
  ChevronRight,
  AlertTriangle,
  Calendar,
  FolderLock,
  Bell,
  GraduationCap,
  RefreshCw,
  ArrowUpRight,
  Sparkles,
  CheckCircle2,
  Check,
  Sun,
  Moon,
  QrCode,
  UserCheck,
  FileWarning,
  ClipboardCheck,
  ShieldCheck,
  Award,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useTheme } from '../context/ThemeContext';
import {
  getMyApplications,
  getAnnouncements,
  getMyDocuments,
  getCalendarEvents,
  getMyScholarRecord,
} from '../api/endpoints';
import type {
  StudentApplication,
  AnnouncementItem,
  CalendarEventItem,
  ScholarRegistryRecord,
} from '../types';
import {
  OFFICIAL_SIX_STAGES,
  resolveSixStageStatus,
  formatShortDate,
  getInitials,
  daysUntil,
} from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import {
  MobileCard,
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
  AnimatedProgressBar,
  AnimatedCurrency,
  NotificationBellButton,
  GovServeRibbonAccent,
  EASE_SMOOTH,
  SPRING_GENTLE,
} from '../components/MotionPrimitives';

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

const COMPACT_STAGE_LABELS = [
  'Applied',
  'Docs',
  'School',
  'Review',
  'Award',
  'Payout',
] as const;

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

export const HomeScreen: React.FC = () => {
  const { user } = useAuth();
  const { subscribe, isConnected, unreadCount } = useRealtime();
  const { theme, toggleTheme } = useTheme();
  const prefersReduced = useReducedMotion();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [scholarRecord, setScholarRecord] = useState<ScholarRegistryRecord | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [rawDocs, setRawDocs] = useState<any[]>([]);
  const [deadlines, setDeadlines] = useState<CalendarEventItem[]>([]);
  const [openAnnouncement, setOpenAnnouncement] = useState<AnnouncementItem | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [appsRes, annRes, docsRes, calRes, regRes] = await Promise.allSettled([
        getMyApplications(),
        getAnnouncements(),
        getMyDocuments(),
        getCalendarEvents(),
        getMyScholarRecord(),
      ]);

      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data)) {
        setApplications(appsRes.value.data);
      }
      if (annRes.status === 'fulfilled') {
        const list = annRes.value.data?.data || [];
        setAnnouncements(Array.isArray(list) ? list : []);
      }
      if (docsRes.status === 'fulfilled' && Array.isArray(docsRes.value.data)) {
        setRawDocs(docsRes.value.data);
      }
      if (calRes.status === 'fulfilled') {
        const events = calRes.value.data?.data || [];
        const today = new Date().toISOString().split('T')[0];
        const upcoming = events
          .filter((e) => e.date >= today)
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 3);
        setDeadlines(upcoming);
      }
      if (regRes.status === 'fulfilled' && regRes.value.data) {
        setScholarRecord(regRes.value.data);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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

  // Build prioritized, uncluttered My Action Center strictly from real backend data
  const actionItems = useMemo<ActionItem[]>(() => {
    const items: ActionItem[] = [];

    // Respect resubmission replacements so corrected docs don't trigger stale urgent alerts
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

    return items.slice(0, 4);
  }, [rawDocs, resolved, user, scholarRecord, deadlines, unreadCount]);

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
    ? Math.round((resolved.completedStages / 6) * 100)
    : 0;
  const currentStageMeta = resolved
    ? OFFICIAL_SIX_STAGES[Math.max(0, Math.min(5, resolved.currentStage - 1))]
    : null;

  return (
    <PullToRefresh onRefresh={() => loadData(true)}>
      <div className="flex flex-col flex-1">
        {/* Premium Curved GovServe Navy Hero with Subtle Ambient Glow */}
        <div className="hero-navy-mesh text-white px-4 pt-3 pb-16 safe-top rounded-b-[32px] shadow-md relative overflow-hidden">
          <img
            src="/media/hero-campus.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none scale-105"
          />
          <div
            aria-hidden="true"
            className="hero-ambient-glow absolute -inset-6 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#08142C]/84 via-[#0E234B]/78 to-[#173D95]/92 pointer-events-none" />
          <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-11 opacity-70" />

          <div className="relative z-10">
            {/* Top GovServe Brand + Controls Row (GovServe logo ONLY) */}
            <div className="flex items-center justify-between gap-2 pb-4">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-9 w-9 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(0,0,0,0.28)] ring-1 ring-amber-300/40">
                  <img
                    src="/logo-system.webp"
                    alt="GovServe"
                    className="h-full w-full object-contain rounded-full"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-heading font-extrabold text-[15px] leading-none tracking-tight whitespace-nowrap">
                      EduScholar
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[8.5px] font-extrabold uppercase tracking-wider shrink-0">
                      Student
                    </span>
                  </div>
                  <p className="text-[10px] text-blue-200/85 font-medium mt-0.5 truncate">
                    GovServe • Quezon City QCYDO
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 min-[380px]:gap-1.5 shrink-0">
                <motion.button
                  whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Toggle dark mode"
                  onClick={() => {
                    tapHaptic();
                    toggleTheme();
                  }}
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full bg-white/12 backdrop-blur-md border border-white/18 hover:bg-white/20 active:bg-white/25 inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4 text-amber-300" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4 text-white" />
                  )}
                </motion.button>

                <motion.button
                  whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Refresh home"
                  onClick={() => {
                    tapHaptic();
                    void loadData(true);
                  }}
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full bg-white/12 backdrop-blur-md border border-white/18 hover:bg-white/20 active:bg-white/25 inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4 text-white ${refreshing ? 'animate-spin' : ''}`} />
                </motion.button>

                <NotificationBellButton
                  unreadCount={unreadCount}
                  onClick={() => navigate('/notifications')}
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9"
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
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 ring-2 ring-white/40 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-xs"
                >
                  {user?.avatar ? (
                    <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                  ) : (
                    getInitials(user?.name)
                  )}
                </motion.button>
              </div>
            </div>

            {/* Personalized Greeting (Fade + Slide Up Entrance) */}
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: EASE_SMOOTH }}
              className="flex items-end justify-between gap-3 pt-1"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-blue-200/90">{greeting},</p>
                <h1 className="font-heading font-extrabold text-[24px] leading-tight tracking-tight truncate">
                  {firstName}
                </h1>
                {(studentIdNumber || user?.barangay) && (
                  <p className="text-[11px] text-blue-100/80 font-medium mt-0.5 truncate">
                    {studentIdNumber ? `ID ${studentIdNumber}` : ''}
                    {studentIdNumber && user?.barangay ? ' • ' : ''}
                    {user?.barangay ? `Brgy. ${user.barangay}` : ''}
                  </p>
                )}
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/14 backdrop-blur-md border border-white/22 text-[11px] font-bold text-blue-50 shrink-0 shadow-xs">
                {scholarRecord?.is_verified_scholar ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span>Verified Scholar</span>
                  </>
                ) : (
                  <>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isConnected ? 'bg-emerald-400' : 'bg-amber-300'
                      }`}
                    />
                    <span>{isConnected ? 'Live Sync' : 'Synced'}</span>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        </div>

        {/* Main Scrollable Dashboard Content */}
        <div className="relative z-10 px-4 -mt-11 space-y-5 pb-4">
          {loading ? (
            <MobileLoading label="Loading your scholar dashboard..." cards={3} />
          ) : (
            <>
              {/* 1. CURRENT SCHOLARSHIP STATUS HERO CARD (Fade + Slide Up) */}
              <motion.section
                aria-label="Current Scholarship Status"
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: 0.04, ease: EASE_SMOOTH }}
              >
                {activeApp && resolved ? (
                  <motion.div
                    whileTap={prefersReduced ? undefined : { scale: 0.988 }}
                    transition={SPRING_GENTLE}
                    onClick={() => {
                      tapHaptic();
                      navigate('/tracker');
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate('/tracker');
                      }
                    }}
                    className="rounded-[26px] bg-surface border border-border/90 card-floating overflow-hidden cursor-pointer transition-shadow hover:border-primary/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    {/* Restrained GovTech Royal-to-Gold Top Accent Hairline */}
                    <div className="h-[3.5px] w-full bg-gradient-to-r from-[#0E234B] via-[#1D4ED8] to-[#F59E0B]" />

                    <div className="p-4 space-y-4">
                      {/* Program Title & Status Pill */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-primary">
                            <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            <span>Current Scholarship Status</span>
                          </div>
                          <h2 className="font-heading font-extrabold text-[16.5px] text-foreground leading-snug mt-1">
                            {activeApp.program_name ||
                              activeApp.scholarshipTitle ||
                              activeApp.title ||
                              scholarRecord?.program_name ||
                              'Quezon City Scholarship'}
                          </h2>
                          {activeApp.application_code && (
                            <p className="text-[11px] font-mono font-semibold text-muted mt-0.5">
                              {activeApp.application_code}
                            </p>
                          )}
                        </div>
                        <StatusPill label={resolved.label} tone={resolved.tone} dot />
                      </div>

                      {/* Grant Amount Highlight + Stage Summary Row */}
                      <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-background border border-border/80">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-muted">
                            Stage {resolved.currentStage} of 6 •{' '}
                            <span className="font-extrabold text-primary tabular-nums">
                              {progressPercent}%
                            </span>
                          </p>
                          <p className="font-heading font-extrabold text-[13.5px] text-foreground truncate mt-0.5">
                            {currentStageMeta?.title || 'In Progress'}
                          </p>
                        </div>

                        {grantAmount ? (
                          <div className="text-right shrink-0 pl-2 border-l border-border/70">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                              Grant Award
                            </p>
                            <AnimatedCurrency
                              amount={grantAmount}
                              className="font-heading font-extrabold text-[17px] text-emerald-700 dark:text-emerald-400 leading-tight block"
                            />
                          </div>
                        ) : null}
                      </div>

                      {/* Animated Scholarship Progress Bar & 6-Stage Milestone Nodes */}
                      <div className="space-y-2.5">
                        <AnimatedProgressBar
                          percent={Math.max(8, progressPercent)}
                          delay={0.12}
                          className="h-2.5"
                          colorClass={
                            resolved.isRejected
                              ? 'bg-rose-500'
                              : resolved.needsAction
                              ? 'bg-amber-500'
                              : resolved.completedStages >= 5
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                              : 'bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6]'
                          }
                        />

                        <div className="grid grid-cols-6 gap-1">
                          {OFFICIAL_SIX_STAGES.map((stage) => {
                            const done =
                              stage.stage <= resolved.completedStages && !resolved.isRejected;
                            const current = stage.stage === resolved.currentStage;
                            const isErr = resolved.isRejected && current;
                            const isWarn = resolved.needsAction && current;

                            return (
                              <motion.div
                                key={stage.key}
                                initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  delay: prefersReduced ? 0 : 0.1 + stage.stage * 0.035,
                                  duration: 0.24,
                                  ease: EASE_SMOOTH,
                                }}
                                className="flex flex-col items-center gap-1 text-center"
                              >
                                <span
                                  className={`h-5 w-5 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold transition-colors duration-300 ${
                                    isErr
                                      ? 'bg-rose-500 text-white ring-2 ring-rose-500/25'
                                      : isWarn
                                      ? 'bg-amber-500 text-white ring-2 ring-amber-500/25'
                                      : done
                                      ? 'bg-emerald-500 text-white'
                                      : current
                                      ? 'bg-primary text-white ring-4 ring-primary/18'
                                      : 'bg-surface-2 text-muted border border-border'
                                  }`}
                                >
                                  {done ? (
                                    <Check className="h-3 w-3 stroke-[3]" />
                                  ) : (
                                    stage.stage
                                  )}
                                </span>
                                <span
                                  className={`text-[10px] leading-tight whitespace-nowrap ${
                                    isErr
                                      ? 'font-extrabold text-rose-600 dark:text-rose-400'
                                      : isWarn
                                      ? 'font-extrabold text-amber-700 dark:text-amber-300'
                                      : current
                                      ? 'font-extrabold text-primary'
                                      : done
                                      ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                      : 'font-medium text-muted'
                                  }`}
                                >
                                  {COMPACT_STAGE_LABELS[stage.stage - 1] || stage.shortTitle}
                                </span>
                              </motion.div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Application Status Feedback & Tracker Shortcut */}
                      <div
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 ${
                          resolved.needsAction
                            ? 'bg-amber-50/75 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60'
                            : resolved.isRejected
                            ? 'bg-rose-50/75 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60'
                            : 'bg-blue-50/55 dark:bg-blue-950/30 border-blue-200/60 dark:border-blue-900/50'
                        }`}
                      >
                        <p className="text-xs font-medium text-foreground/90 leading-snug line-clamp-2 flex-1">
                          {resolved.nextAction}
                        </p>
                        <span className="h-8 w-8 rounded-xl bg-surface border border-border/80 text-primary inline-flex items-center justify-center shrink-0 shadow-xs">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>

                      {/* Verified Scholar Snapshot Strip: GWA, School & Digital Scholar ID Shortcut */}
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 pt-3 border-t border-border/75 items-center">
                        <div className="shrink-0 pr-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                            GWA
                          </p>
                          <p className="font-heading font-extrabold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                            {verifiedGwa != null ? verifiedGwa.toFixed(2) : '—'}
                          </p>
                        </div>

                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted inline-flex items-center gap-1">
                            <Building2 className="h-3 w-3 shrink-0" /> School
                          </p>
                          <p className="font-bold text-xs text-foreground truncate mt-0.5">
                            {verifiedSchool}
                          </p>
                        </div>

                        <motion.button
                          whileTap={prefersReduced ? undefined : { scale: 0.94 }}
                          type="button"
                          data-compact-touch="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            tapHaptic();
                            navigate('/scholar-id');
                          }}
                          className="h-10 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300/80 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-amber-100/80 dark:hover:bg-amber-950/70"
                        >
                          <QrCode className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                          <span>Scholar ID</span>
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <div className="rounded-[26px] bg-surface border border-border/80 card-floating overflow-hidden">
                    <div className="h-32 relative">
                      <img
                        src="/media/program-tertiary.jpg"
                        alt="Quezon City Scholarships"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#08142C]/88 via-[#08142C]/30 to-transparent" />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-extrabold inline-flex items-center gap-1 shadow-xs">
                        <Sparkles className="h-3 w-3" /> AY 2026-2027 Open
                      </span>
                    </div>
                    <div className="p-4 space-y-3 text-center">
                      <div className="space-y-1">
                        <h2 className="font-heading font-extrabold text-base text-foreground">
                          Ready for Your Scholarship?
                        </h2>
                        <p className="text-xs text-muted leading-relaxed">
                          Explore official Quezon City scholarship tracks matching your GWA and apply right from your phone.
                        </p>
                      </div>
                      <MobileButton className="w-full" onClick={() => navigate('/opportunities')}>
                        <GraduationCap className="h-4 w-4" /> Find Matching Programs
                      </MobileButton>
                    </div>
                  </div>
                )}
              </motion.section>

              {/* 2. MY ACTION CENTER (Short Staggered Entrance) */}
              <section aria-label="My Action Center" className="space-y-2.5">
                <SectionHeading
                  title="My Action Center"
                  subtitle={
                    actionItems.length > 0
                      ? `${actionItems.length} priority item${actionItems.length > 1 ? 's' : ''} for your scholarship`
                      : 'All requirements up to date'
                  }
                />

                {actionItems.length === 0 ? (
                  <motion.div
                    initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.08, ease: EASE_SMOOTH }}
                  >
                    <MobileCard className="p-4 flex items-center gap-3 border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/55 dark:bg-emerald-950/25">
                      <div className="h-10 w-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <ClipboardCheck className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                          You&apos;re All Caught Up!
                        </p>
                        <p className="text-[11.5px] text-emerald-800 dark:text-emerald-300/90 mt-0.5 leading-snug">
                          No missing core documents or urgent deadlines right now.
                        </p>
                      </div>
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    </MobileCard>
                  </motion.div>
                ) : (
                  <StaggerList staggerDelay={0.045} className="space-y-2">
                    {actionItems.map((task) => {
                      const Icon = task.icon;
                      const isUrgent = task.priority === 'urgent';
                      const isHigh = task.priority === 'high';
                      return (
                        <StaggerItem key={task.id}>
                          <MobileCard
                            onClick={() => navigate(task.to)}
                            className={`p-3.5 flex items-center gap-3 relative overflow-hidden ${
                              isUrgent
                                ? 'border-amber-300/90 dark:border-amber-800/70 bg-amber-50/55 dark:bg-amber-950/25'
                                : ''
                            }`}
                          >
                            {/* Subtle Left Priority Strip */}
                            <span
                              aria-hidden="true"
                              className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full ${
                                isUrgent
                                  ? 'bg-amber-500'
                                  : isHigh
                                  ? 'bg-primary'
                                  : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <div
                              className={`h-10 w-10 ml-1 rounded-xl flex items-center justify-center shrink-0 ${
                                isUrgent
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : isHigh
                                  ? 'bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300'
                                  : 'bg-surface-2 text-foreground'
                              }`}
                            >
                              <Icon className="h-4.5 w-4.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <StatusPill
                                  label={task.badge}
                                  tone={isUrgent ? 'warning' : isHigh ? 'info' : 'neutral'}
                                />
                              </div>
                              <p className="text-[13px] font-extrabold text-foreground leading-snug mt-1">
                                {task.title}
                              </p>
                              <p className="text-[11.5px] text-muted leading-snug line-clamp-2 mt-0.5">
                                {task.description}
                              </p>
                            </div>
                            <span className="text-[11.5px] font-extrabold text-primary inline-flex items-center gap-0.5 shrink-0">
                              {task.ctaLabel}
                              <ChevronRight className="h-3.5 w-3.5" />
                            </span>
                          </MobileCard>
                        </StaggerItem>
                      );
                    })}
                  </StaggerList>
                )}
              </section>

              {/* 3. QUICK ACTIONS (Soft Pastel GovTech Tiles inspired by reference) */}
              <section aria-label="Quick Actions" className="space-y-2.5">
                <SectionHeading
                  title="Quick Actions"
                  actionLabel="See all"
                  onAction={() => navigate('/more')}
                />
                <StaggerList staggerDelay={0.035} className="grid grid-cols-4 gap-2">
                  {[
                    {
                      label: 'Programs',
                      icon: GraduationCap,
                      to: '/opportunities',
                      tile: 'bg-[#EBF3FF] dark:bg-blue-950/60 border-blue-200/60 dark:border-blue-800/50',
                      iconColor: 'text-[#1D4ED8] dark:text-blue-300',
                    },
                    {
                      label: 'Documents',
                      icon: FolderLock,
                      to: '/vault',
                      tile: 'bg-[#E7F8F1] dark:bg-emerald-950/55 border-emerald-200/60 dark:border-emerald-800/50',
                      iconColor: 'text-emerald-700 dark:text-emerald-300',
                    },
                    {
                      label: 'Notices',
                      icon: Megaphone,
                      to: '/announcements',
                      tile: 'bg-[#FEF6E0] dark:bg-amber-950/55 border-amber-200/70 dark:border-amber-800/50',
                      iconColor: 'text-amber-700 dark:text-amber-300',
                    },
                    {
                      label: 'Calendar',
                      icon: Calendar,
                      to: '/schedule',
                      tile: 'bg-[#F3EEFF] dark:bg-violet-950/55 border-violet-200/60 dark:border-violet-800/50',
                      iconColor: 'text-violet-700 dark:text-violet-300',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <StaggerItem key={item.label}>
                        <button
                          type="button"
                          onClick={() => {
                            tapHaptic();
                            navigate(item.to);
                          }}
                          className="w-full flex flex-col items-center gap-1.5 group cursor-pointer focus-visible:outline-none"
                        >
                          <div
                            className={`h-14 w-full rounded-[20px] border flex items-center justify-center shadow-xs transition-all duration-150 group-active:scale-[0.94] ${item.tile}`}
                          >
                            <Icon className={`h-5 w-5 ${item.iconColor}`} />
                          </div>
                          <span className="text-[11px] font-bold text-foreground leading-tight text-center">
                            {item.label}
                          </span>
                        </button>
                      </StaggerItem>
                    );
                  })}
                </StaggerList>
              </section>

              {/* 4. OFFICIAL ANNOUNCEMENTS */}
              {latestAnn && (
                <section aria-label="Official Announcements" className="space-y-2.5">
                  <SectionHeading
                    title="Official Announcements"
                    actionLabel="View All"
                    onAction={() => navigate('/announcements')}
                  />
                  <MobileCard
                    onClick={() => setOpenAnnouncement(latestAnn)}
                    className="p-3.5 bg-gradient-to-r from-blue-50/75 to-surface dark:from-blue-950/35 dark:to-surface border-blue-200/75 dark:border-blue-900/60 flex items-center gap-3"
                  >
                    <div className="h-10 w-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Megaphone className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-primary">
                          {latestAnn.sent_by || 'QCYDO'}
                        </span>
                        <span className="text-[10.5px] text-muted">
                          • {formatShortDate(latestAnn.created_at)}
                        </span>
                      </div>
                      <p className="text-[13px] font-extrabold text-foreground truncate mt-0.5">
                        {latestAnn.title}
                      </p>
                      <p className="text-[11.5px] text-muted line-clamp-1 mt-0.5">
                        {latestAnn.message}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-primary shrink-0" />
                  </MobileCard>
                </section>
              )}

              {/* 5. SMART UPCOMING DEADLINES */}
              {deadlines.length > 0 && (
                <section aria-label="Upcoming Deadlines" className="space-y-2.5">
                  <SectionHeading
                    title="Upcoming Deadlines"
                    actionLabel="Smart Calendar"
                    onAction={() => navigate('/schedule')}
                  />
                  <div className="space-y-2">
                    {deadlines.map((ev) => {
                      const countdown = daysUntil(ev.date);
                      return (
                        <MobileCard
                          key={ev.id}
                          onClick={() => navigate('/schedule')}
                          className="p-3.5 flex items-center gap-3"
                        >
                          <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex flex-col items-center justify-center shrink-0 leading-none border border-blue-100/80 dark:border-blue-900/50">
                            <span className="text-[10px] font-extrabold uppercase">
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
                            <p className="text-[11.5px] text-muted mt-0.5">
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
                        </MobileCard>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Official Legal & Data Privacy Notice (Preserved) */}
              <footer className="pt-1 pb-2 text-center">
                <p className="text-[11px] text-muted leading-relaxed">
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
