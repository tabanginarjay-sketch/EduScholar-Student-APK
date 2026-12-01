import React, { useEffect, useState, useCallback, useMemo } from 'react';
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
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  Sun,
  Moon,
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
  EASE_SMOOTH,
} from '../components/MotionPrimitives';
import {
  LiquidGlassCard,
  LiquidGlassPill,
  LiquidServiceTile,
} from '../components/LiquidGlassPrimitives';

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

  // Smooth expandable disclosures keeping Home compact and context-focused
  const [heroExpanded, setHeroExpanded] = useState(false);
  const [showAllActions, setShowAllActions] = useState(false);

  const loadData = useCallback(async (isRefresh = false): Promise<boolean> => {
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
      return appsRes.status === 'fulfilled' || docsRes.status === 'fulfilled';
    } catch {
      return false;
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

    return items.slice(0, 4);
  }, [rawDocs, resolved, user, scholarRecord, deadlines, unreadCount]);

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
    ? Math.round((resolved.completedStages / 6) * 100)
    : 0;
  const currentStageMeta = resolved
    ? OFFICIAL_SIX_STAGES[Math.max(0, Math.min(5, resolved.currentStage - 1))]
    : null;
  const nextStageMeta =
    resolved && resolved.currentStage < 6 && !resolved.isRejected
      ? OFFICIAL_SIX_STAGES[resolved.currentStage]
      : null;

  const primaryAction = actionItems[0] || null;
  const secondaryActions = actionItems.slice(1);

  return (
    <PullToRefresh onRefresh={() => loadData(true)}>
      <div className="flex flex-col flex-1 relative">
        {/* Compact Frosted GovServe Header (Atmospheric Blue Liquid Glass — zero bulky banner) */}
        <header className="sticky top-0 z-30 safe-top px-3 pt-2.5 pb-1.5 bg-gradient-to-b from-[var(--bg-app)]/92 via-[var(--bg-app)]/65 to-transparent">
          <div className="glass-surface rounded-[24px] px-3.5 py-2.5 space-y-2">
            {/* Top Brand + Glass Utility Pills */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                <div className="h-9 w-9 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(29,78,216,0.38)] ring-2 ring-[#1D4ED8]/20 dark:ring-sky-400/30">
                  <img
                    src="/logo-system.webp"
                    alt="GovServe"
                    className="h-full w-full object-contain rounded-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block font-heading font-extrabold text-[14.5px] leading-none tracking-tight text-foreground truncate">
                    EduScholar
                  </span>
                  <p className="text-[10px] text-[#1D4ED8] dark:text-sky-300 font-bold mt-1 truncate">
                    GovServe • Quezon City QCYDO
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <motion.button
                  whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Toggle dark mode"
                  onClick={() => {
                    tapHaptic();
                    toggleTheme();
                  }}
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full glass-tile inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4 text-amber-300" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4 text-[#1D4ED8]" />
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
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full glass-tile inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4 text-[#1D4ED8] dark:text-sky-200 ${
                      refreshing ? 'animate-spin' : ''
                    }`}
                  />
                </motion.button>

                <NotificationBellButton
                  variant="adaptive"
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
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] ring-2 ring-white dark:ring-sky-300/35 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-xs"
                >
                  {user?.avatar ? (
                    <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                  ) : (
                    getInitials(user?.name)
                  )}
                </motion.button>
              </div>
            </div>

            {/* Compact Personalized Identity Bar */}
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-blue-200/45 dark:border-blue-400/15">
              <div className="min-w-0">
                <h1 className="font-heading font-extrabold text-[17px] leading-tight tracking-tight text-foreground truncate">
                  {greeting}, <span className="text-[#1D4ED8] dark:text-sky-300">{firstName}</span>
                </h1>
                <p className="text-[10.5px] text-muted font-medium truncate">
                  {studentIdNumber ? `ID ${studentIdNumber}` : verifiedSchool}
                  {user?.barangay ? ` • Brgy. ${user.barangay}` : ''}
                </p>
              </div>

              <LiquidGlassPill tone={scholarRecord?.is_verified_scholar ? 'gold' : 'blue'}>
                {scholarRecord?.is_verified_scholar ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span>Verified Scholar</span>
                  </>
                ) : (
                  <>
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        isConnected ? 'bg-emerald-500' : 'bg-blue-500'
                      }`}
                    />
                    <span>{isConnected ? 'Live Sync' : 'Synced'}</span>
                  </>
                )}
              </LiquidGlassPill>
            </div>
          </div>
        </header>

        {/* Main Scrollable Dashboard Content */}
        <div className="relative z-10 px-3.5 pt-2.5 space-y-4 pb-2">
          {loading ? (
            <MobileLoading label="Loading your scholar dashboard..." cards={3} />
          ) : (
            <>
              {/* 1. ACTIVE SCHOLARSHIP SUMMARY (Apple Liquid Glass × Premium Banking Card) */}
              <motion.section
                aria-label="Scholarship Summary"
                initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, ease: EASE_SMOOTH }}
              >
                {activeApp && resolved ? (
                  <LiquidGlassCard variant="hero" className="rounded-[28px] overflow-hidden relative">
                    {/* Soft Blue Ambient Luminance & Specular Top Rim */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-12 -right-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.22)_0%,rgba(29,78,216,0.06)_55%,transparent_75%)] dark:bg-[radial-gradient(circle,rgba(96,165,250,0.26)_0%,rgba(29,78,216,0.1)_55%,transparent_75%)]"
                    />

                    {/* Subtle Flowing GovServe Wavy Ribbon along Bottom Edge */}
                    <GovServeLiquidWave className="absolute inset-x-0 bottom-0 h-14 opacity-75 dark:opacity-85" />

                    <div className="relative z-10 p-5 space-y-5">
                      {/* Header: Refined Label + Compact Status Indicator */}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-sky-300">
                          Active Scholarship
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight ${
                            resolved.isRejected
                              ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                              : resolved.needsAction
                              ? 'bg-amber-500/14 text-amber-800 dark:text-amber-300'
                              : 'bg-blue-500/10 text-[#1D4ED8] dark:bg-sky-400/16 dark:text-sky-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              resolved.isRejected
                                ? 'bg-rose-500'
                                : resolved.needsAction
                                ? 'bg-amber-500'
                                : 'bg-[#2563EB] dark:bg-sky-400'
                            }`}
                          />
                          <span>{resolved.label}</span>
                        </span>
                      </div>

                      {/* Scholarship Title & Application Reference (Primary Focus) */}
                      <button
                        type="button"
                        onClick={() => {
                          tapHaptic();
                          navigate('/tracker');
                        }}
                        className="w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-xl"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="font-heading font-extrabold text-[19px] min-[380px]:text-[20px] text-foreground leading-[1.22] tracking-tight">
                            {activeApp.program_name ||
                              activeApp.scholarshipTitle ||
                              activeApp.title ||
                              scholarRecord?.program_name ||
                              'Quezon City Scholarship'}
                          </h2>
                          <ChevronRight className="h-4.5 w-4.5 text-muted group-hover:text-[#1D4ED8] dark:group-hover:text-sky-300 transition-colors shrink-0 mt-1" />
                        </div>
                        {activeApp.application_code && (
                          <p className="text-[11.5px] font-mono font-medium text-muted tracking-wide mt-1">
                            {activeApp.application_code}
                          </p>
                        )}
                      </button>

                      {/* Grant Award + Prominent Progress Percentage (Borderless Editorial Split) */}
                      <div className="flex items-end justify-between gap-4 pt-0.5">
                        <div className="min-w-0 relative">
                          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                            Grant Award
                          </p>
                          {grantAmount ? (
                            <AnimatedCurrency
                              amount={grantAmount}
                              className="font-heading font-extrabold text-[27px] min-[380px]:text-[30px] leading-none tracking-tight text-foreground dark:text-white mt-1.5 block drop-shadow-[0_4px_14px_rgba(37,99,235,0.2)]"
                            />
                          ) : (
                            <span className="font-heading font-extrabold text-[26px] leading-none text-muted mt-1.5 block">
                              —
                            </span>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                            Progress
                          </p>
                          <span className="font-heading font-extrabold text-[26px] min-[380px]:text-[28px] leading-none tracking-tight text-[#1D4ED8] dark:text-sky-300 tabular-nums mt-1.5 block">
                            {progressPercent}%
                          </span>
                        </div>
                      </div>

                      {/* Modern 6-Segment Fluid Progress Track + Readable Stage Context */}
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
                        className="space-y-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-xl"
                      >
                        <div
                          className="grid grid-cols-6 gap-1.5"
                          role="progressbar"
                          aria-valuenow={progressPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Application stage ${resolved.currentStage} of 6: ${currentStageMeta?.title || resolved.label}`}
                        >
                          {OFFICIAL_SIX_STAGES.map((stage) => {
                            const isCompleted =
                              stage.stage <= resolved.completedStages && !resolved.isRejected;
                            const isCurrent = stage.stage === resolved.currentStage;
                            const isErr = resolved.isRejected && isCurrent;
                            const isWarn = resolved.needsAction && isCurrent;

                            return (
                              <motion.span
                                key={stage.key}
                                initial={
                                  prefersReduced
                                    ? false
                                    : { opacity: 0.45, scaleX: 0.65 }
                                }
                                animate={{ opacity: 1, scaleX: 1 }}
                                transition={{
                                  duration: prefersReduced ? 0 : 0.36,
                                  delay: prefersReduced ? 0 : stage.stage * 0.04,
                                  ease: EASE_SMOOTH,
                                }}
                                className={`h-[7px] rounded-full origin-left transition-all duration-300 ${
                                  isErr
                                    ? 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.45)]'
                                    : isWarn
                                    ? 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
                                    : isCurrent
                                    ? 'bg-gradient-to-r from-[#2563EB] to-[#60A5FA] shadow-[0_0_12px_rgba(37,99,235,0.55)] ring-1 ring-white/50 dark:ring-sky-200/40'
                                    : isCompleted
                                    ? 'bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6]'
                                    : 'bg-blue-950/10 dark:bg-white/12'
                                }`}
                              />
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[12px] leading-snug">
                          <span className="font-bold text-foreground truncate">
                            Stage {resolved.currentStage} of 6 ·{' '}
                            <span className="text-[#1D4ED8] dark:text-sky-300">
                              {currentStageMeta?.title || 'In Progress'}
                            </span>
                          </span>
                          <span className="text-[11px] font-medium text-muted shrink-0 whitespace-nowrap">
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

                      {/* Expandable Academic & Status Details (Concise by Default) */}
                      <div className="pt-2 border-t border-blue-200/45 dark:border-blue-400/15">
                        <button
                          type="button"
                          aria-expanded={heroExpanded}
                          onClick={() => {
                            tapHaptic();
                            setHeroExpanded((v) => !v);
                          }}
                          className="w-full min-h-[36px] flex items-center justify-between text-[12px] font-semibold text-foreground/85 hover:text-[#1D4ED8] dark:hover:text-sky-300 transition-colors cursor-pointer"
                        >
                          <span>
                            {heroExpanded ? 'Hide academic & status details' : 'Academic & status details'}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 text-muted transition-transform duration-200 ${
                              heroExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {heroExpanded && (
                            <motion.div
                              initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                              transition={{ duration: prefersReduced ? 0 : 0.24, ease: EASE_SMOOTH }}
                              className="overflow-hidden"
                            >
                              <div className="pt-2.5 pb-1 space-y-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    tapHaptic();
                                    navigate('/tracker');
                                  }}
                                  className="w-full text-left flex items-center justify-between gap-2.5 py-2 px-3 rounded-2xl bg-white/55 dark:bg-[#09152B]/60 backdrop-blur-sm text-xs text-foreground/90 leading-snug hover:bg-white/75 dark:hover:bg-[#0E1E3C]/80 transition-colors cursor-pointer"
                                >
                                  <span className="line-clamp-2 flex-1">{resolved.nextAction}</span>
                                  <ArrowUpRight className="h-4 w-4 text-[#1D4ED8] dark:text-sky-300 shrink-0" />
                                </button>

                                <div className="flex items-center justify-between gap-3 pt-1">
                                  <div className="flex items-center gap-4 min-w-0">
                                    <div className="shrink-0">
                                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-muted">
                                        GWA
                                      </p>
                                      <p className="font-heading font-extrabold text-[14px] text-foreground tabular-nums mt-0.5">
                                        {verifiedGwa != null ? verifiedGwa.toFixed(2) : '—'}
                                      </p>
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-muted">
                                        Institution
                                      </p>
                                      <p className="font-bold text-[12px] text-foreground truncate mt-0.5">
                                        {verifiedSchool}
                                      </p>
                                    </div>
                                  </div>

                                  <motion.button
                                    whileTap={prefersReduced ? undefined : { scale: 0.94 }}
                                    type="button"
                                    data-compact-touch="true"
                                    onClick={() => {
                                      tapHaptic();
                                      navigate('/scholar-id');
                                    }}
                                    className="h-9 px-3 rounded-xl glass-tile text-[#1D4ED8] dark:text-sky-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <QrCode className="h-3.5 w-3.5 shrink-0" />
                                    <span>Scholar ID</span>
                                  </motion.button>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </LiquidGlassCard>
                ) : (
                  <LiquidGlassCard variant="hero" className="rounded-[28px] p-5 space-y-3 relative overflow-hidden">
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
                  </LiquidGlassCard>
                )}
              </motion.section>

              {/* 2. CONTEXTUAL NEXT-ACTION PRIORITY CARD */}
              <section aria-label="Next Action" className="space-y-2">
                <SectionHeading
                  title="Next Step For You"
                  subtitle={
                    actionItems.length > 0
                      ? `${actionItems.length} priority item${actionItems.length > 1 ? 's' : ''} detected`
                      : 'All core tasks complete'
                  }
                  actionLabel={secondaryActions.length > 0 ? (showAllActions ? 'Collapse' : `+${secondaryActions.length} more`) : undefined}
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
                    {[primaryAction, ...(showAllActions ? secondaryActions : [])].map((task) => {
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
              </section>

              {/* 3. INTERACTIVE QUICK SERVICES SUPER-APP GRID (8 Existing Real Services) */}
              <section aria-label="Quick Services" className="space-y-2.5">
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
              </section>

              {/* 4. LATEST ANNOUNCEMENTS */}
              {latestAnn && (
                <section aria-label="Official Announcements" className="space-y-2">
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
                </section>
              )}

              {/* 5. UPCOMING DEADLINES */}
              {deadlines.length > 0 && (
                <section aria-label="Upcoming Deadlines" className="space-y-2">
                  <SectionHeading
                    title="Upcoming Deadlines"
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
                </section>
              )}

              {/* 6. RECENT ACTIVITY (Real Student Records) */}
              {recentActivity.length > 0 && (
                <section aria-label="Recent Activity" className="space-y-2">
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
                </section>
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
