import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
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
  Sun,
  Moon,
  QrCode,
  UserCheck,
  FileWarning,
  ClipboardCheck,
  Accessibility,
  ShieldCheck,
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
  resolveSixStageStatus,
  formatCurrency,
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
  EASE_SMOOTH,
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

const SHORT_STAGES = [
  'Submitted',
  'Ack',
  'Routing',
  'School',
  'Verdict',
  'Award',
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

export const HomeScreen: React.FC = () => {
  const { user } = useAuth();
  const { subscribe, isConnected, unreadCount } = useRealtime();
  const { theme, toggleTheme } = useTheme();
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
  const resolved = activeApp ? resolveSixStageStatus(activeApp) : null;
  const latestAnn = announcements[0] || null;

  // Build prioritized, non-cluttered My Action Center strictly from real backend data
  const actionItems = useMemo<ActionItem[]>(() => {
    const items: ActionItem[] = [];

    // 1. Rejected documents needing immediate correction
    const rejectedDocs = rawDocs.filter((d) => String(d.status || '').toLowerCase() === 'rejected');
    if (rejectedDocs.length > 0) {
      items.push({
        id: 'rejected-docs',
        priority: 'urgent',
        badge: 'Action Required',
        title: `Correct ${rejectedDocs.length} Rejected Document${rejectedDocs.length > 1 ? 's' : ''}`,
        description: `Replace ${rejectedDocs[0]?.name || 'your flagged document'} within the 5-day QCYDO revision window.`,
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
            ? 'Complete your core Document Vault requirements to avoid verification delays.'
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
        ctaLabel: 'Open Inbox',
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

  return (
    <PullToRefresh onRefresh={() => loadData(true)}>
      <div className="flex flex-col flex-1">
        {/* Seamless Curved GovServe Navy Hero with Preserved Campus Backdrop */}
        <div className="hero-navy-mesh text-white px-4 pt-3 pb-16 safe-top rounded-b-[32px] shadow-md relative overflow-hidden">
          <img
            src="/media/hero-campus.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-22 mix-blend-luminosity pointer-events-none scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#09162F]/82 via-[#0F254E]/78 to-[#173D95]/92 pointer-events-none" />

          <div className="relative z-10">
            {/* Top Brand + Controls Row */}
            <div className="flex items-center justify-between gap-2 pb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs">
                  <img
                    src="/logo-system.webp"
                    alt="GovServe"
                    className="h-full w-full object-contain rounded-full"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-heading font-extrabold text-[15px] leading-none">
                      EduScholar
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-200 text-[9px] font-extrabold uppercase tracking-wider">
                      QC
                    </span>
                  </div>
                  <p className="text-[10px] text-blue-200/85 font-medium mt-0.5 truncate">
                    Quezon City GovServe
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Toggle dark mode"
                  onClick={() => {
                    tapHaptic();
                    toggleTheme();
                  }}
                  className="h-9 w-9 rounded-full bg-white/12 backdrop-blur-md border border-white/18 active:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Moon className="h-4 w-4 text-white" />
                  )}
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Refresh home"
                  onClick={() => {
                    tapHaptic();
                    void loadData(true);
                  }}
                  className="h-9 w-9 rounded-full bg-white/12 backdrop-blur-md border border-white/18 active:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className={`h-4 w-4 text-white ${refreshing ? 'animate-spin' : ''}`} />
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Notifications"
                  onClick={() => {
                    tapHaptic();
                    navigate('/notifications');
                  }}
                  className="relative h-9 w-9 rounded-full bg-white/12 backdrop-blur-md border border-white/18 active:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                >
                  <Bell className="h-4 w-4 text-white" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 ring-2 ring-[#0E244D] text-white text-[9px] font-extrabold flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  data-compact-touch="true"
                  aria-label="Student Profile"
                  onClick={() => {
                    tapHaptic();
                    navigate('/profile');
                  }}
                  className="h-9 w-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 ring-2 ring-white/40 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer"
                >
                  {user?.avatar ? (
                    <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                  ) : (
                    getInitials(user?.name)
                  )}
                </motion.button>
              </div>
            </div>

            {/* Greeting & Verified Scholar Status */}
            <div className="flex items-end justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-xs font-medium text-blue-200/90">{greeting},</p>
                <h1 className="font-heading font-extrabold text-[23px] leading-tight tracking-tight truncate">
                  {firstName}
                </h1>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/14 backdrop-blur-md border border-white/20 text-[10px] font-bold text-blue-50 shrink-0">
                {scholarRecord?.is_verified_scholar ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
                    <span>QC Scholar</span>
                  </>
                ) : (
                  <>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'
                      }`}
                    />
                    <span>{isConnected ? 'Live Sync' : 'Synced'}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Main Scrollable Dashboard Content */}
        <div className="relative z-10 px-4 -mt-11 space-y-5 pb-3">
          {loading ? (
            <MobileLoading label="Loading your scholar dashboard..." cards={3} />
          ) : (
            <StaggerList className="space-y-5">
              {/* 1. SCHOLARSHIP STATUS & VISUAL 6-STAGE APPLICATION TIMELINE */}
              <StaggerItem>
                {activeApp && resolved ? (
                  <motion.div
                    whileTap={{ scale: 0.985 }}
                    onClick={() => {
                      tapHaptic();
                      navigate('/tracker');
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && navigate('/tracker')}
                    className="rounded-[24px] bg-surface border border-border/80 card-floating p-4 space-y-3.5 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                          Current Scholarship Status
                        </p>
                        <h2 className="font-heading font-extrabold text-[16px] text-foreground leading-snug mt-0.5">
                          {activeApp.program_name ||
                            activeApp.scholarshipTitle ||
                            activeApp.title ||
                            scholarRecord?.program_name ||
                            'Quezon City Scholarship'}
                        </h2>
                        {activeApp.application_code && (
                          <p className="text-[11px] font-mono text-muted mt-0.5">
                            {activeApp.application_code}
                          </p>
                        )}
                      </div>
                      <StatusPill label={resolved.label} tone={resolved.tone} dot />
                    </div>

                    {/* Visual 6-Stage Milestone Timeline */}
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs font-bold text-foreground tabular-nums">
                          Stage {resolved.currentStage} of 6{' '}
                          <span className="text-muted font-medium">
                            ({Math.round((resolved.completedStages / 6) * 100)}%)
                          </span>
                        </span>
                        {(activeApp.amount || scholarRecord?.grant_amount) ? (
                          <span className="font-heading font-extrabold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {formatCurrency(activeApp.amount || scholarRecord?.grant_amount)}
                          </span>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-6 gap-1">
                        {SHORT_STAGES.map((stageLabel, idx) => {
                          const step = idx + 1;
                          const done = step <= resolved.completedStages && !resolved.isRejected;
                          const current = step === resolved.currentStage;
                          return (
                            <div key={stageLabel} className="space-y-1 text-center">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{ delay: step * 0.04, duration: 0.3, ease: EASE_SMOOTH }}
                                style={{ originX: 0 }}
                                className={`h-2 rounded-full ${
                                  resolved.isRejected && current
                                    ? 'bg-rose-500'
                                    : resolved.needsAction && current
                                    ? 'bg-amber-500'
                                    : done
                                    ? 'bg-emerald-500'
                                    : current
                                    ? 'bg-primary'
                                    : 'bg-surface-2'
                                }`}
                              />
                              <p
                                className={`text-[9px] leading-none truncate ${
                                  current
                                    ? 'font-extrabold text-primary'
                                    : done
                                    ? 'font-bold text-emerald-600 dark:text-emerald-400'
                                    : 'font-medium text-muted'
                                }`}
                              >
                                {stageLabel}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-background border border-border/70 flex items-center justify-between gap-2.5">
                      <p className="text-xs text-muted leading-snug line-clamp-2 flex-1">
                        {resolved.nextAction}
                      </p>
                      <span className="h-8 w-8 rounded-xl bg-primary/10 text-primary inline-flex items-center justify-center shrink-0">
                        <ArrowUpRight className="h-4 w-4" />
                      </span>
                    </div>

                    {/* Verified Scholar Snapshot Strip */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/70">
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-wider text-muted">
                          GWA
                        </p>
                        <p className="font-heading font-extrabold text-xs text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                          {verifiedGwa != null ? verifiedGwa.toFixed(2) : '—'}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-wider text-muted">
                          School
                        </p>
                        <p className="font-bold text-xs text-foreground truncate mt-0.5">
                          {verifiedSchool}
                        </p>
                      </div>
                      <button
                        type="button"
                        data-compact-touch="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          tapHaptic();
                          navigate('/scholar-id');
                        }}
                        className="text-left min-w-0 cursor-pointer"
                      >
                        <p className="text-[9px] font-bold uppercase tracking-wider text-muted">
                          Digital ID
                        </p>
                        <p className="font-extrabold text-xs text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 mt-0.5">
                          <QrCode className="h-3 w-3 shrink-0" />
                          <span className="truncate">Open Pass →</span>
                        </p>
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <div className="rounded-[24px] bg-surface border border-border/80 card-floating overflow-hidden">
                    <div className="h-28 relative">
                      <img
                        src="/media/program-tertiary.jpg"
                        alt="QC Scholarships"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#09162F]/85 via-[#09162F]/25 to-transparent" />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                        <Sparkles className="h-3 w-3" /> AY 2026-2027 Open
                      </span>
                    </div>
                    <div className="p-4 space-y-3 text-center">
                      <div className="space-y-1">
                        <h2 className="font-heading font-extrabold text-base text-foreground">
                          Ready for Your QC Scholarship?
                        </h2>
                        <p className="text-xs text-muted leading-relaxed">
                          Discover Quezon City scholarship tracks matching your GWA and apply right from your phone.
                        </p>
                      </div>
                      <MobileButton className="w-full" onClick={() => navigate('/opportunities')}>
                        <GraduationCap className="h-4 w-4" /> Find Matching Programs
                      </MobileButton>
                    </div>
                  </div>
                )}
              </StaggerItem>

              {/* 2. MY ACTION CENTER (Prioritized Student Tasks) */}
              <StaggerItem className="space-y-2.5">
                <SectionHeading
                  title="My Action Center"
                  subtitle={
                    actionItems.length > 0
                      ? `${actionItems.length} task${actionItems.length > 1 ? 's' : ''} needing your attention`
                      : 'All requirements up to date'
                  }
                />

                {actionItems.length === 0 ? (
                  <MobileCard className="p-4 flex items-center gap-3 border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25">
                    <div className="h-10 w-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                      <ClipboardCheck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                        You&apos;re All Caught Up!
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300/90 mt-0.5 leading-snug">
                        No missing core documents or urgent deadlines right now.
                      </p>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                  </MobileCard>
                ) : (
                  <div className="space-y-2">
                    {actionItems.map((task) => {
                      const Icon = task.icon;
                      const isUrgent = task.priority === 'urgent';
                      const isHigh = task.priority === 'high';
                      return (
                        <MobileCard
                          key={task.id}
                          onClick={() => navigate(task.to)}
                          className={`p-3.5 flex items-center gap-3 ${
                            isUrgent
                              ? 'border-amber-300/85 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25'
                              : ''
                          }`}
                        >
                          <div
                            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isUrgent
                                ? 'bg-amber-500 text-white'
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
                            <p className="text-xs font-extrabold text-foreground leading-snug mt-1">
                              {task.title}
                            </p>
                            <p className="text-[11px] text-muted leading-snug line-clamp-2 mt-0.5">
                              {task.description}
                            </p>
                          </div>
                          <span className="text-[11px] font-extrabold text-primary inline-flex items-center gap-0.5 shrink-0">
                            {task.ctaLabel}
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </MobileCard>
                      );
                    })}
                  </div>
                )}
              </StaggerItem>

              {/* 3. CLEAN QUICK ACTIONS (Zero Excessive Statistics) */}
              <StaggerItem className="grid grid-cols-4 gap-2">
                {[
                  {
                    label: 'Programs',
                    icon: GraduationCap,
                    to: '/opportunities',
                    cls: 'bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300',
                  },
                  {
                    label: 'Calendar',
                    icon: Calendar,
                    to: '/schedule',
                    cls: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
                  },
                  {
                    label: 'Notices',
                    icon: Megaphone,
                    to: '/announcements',
                    cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
                  },
                  {
                    label: 'Comfort',
                    icon: Accessibility,
                    to: '/accessibility',
                    cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <MobileCard
                      key={item.label}
                      onClick={() => navigate(item.to)}
                      className="py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 text-center"
                    >
                      <div className={`h-10 w-10 rounded-2xl flex items-center justify-center ${item.cls}`}>
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <span className="text-[11px] font-bold text-foreground leading-none">
                        {item.label}
                      </span>
                    </MobileCard>
                  );
                })}
              </StaggerItem>

              {/* 4. OFFICIAL ANNOUNCEMENTS */}
              {latestAnn && (
                <StaggerItem className="space-y-2.5">
                  <SectionHeading
                    title="Official Announcements"
                    actionLabel="View All"
                    onAction={() => navigate('/announcements')}
                  />
                  <MobileCard
                    onClick={() => setOpenAnnouncement(latestAnn)}
                    className="p-3.5 bg-gradient-to-r from-blue-50/80 to-indigo-50/50 dark:from-blue-950/40 dark:to-indigo-950/25 border-blue-200/70 dark:border-blue-900/60 flex items-center gap-3"
                  >
                    <div className="h-10 w-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Megaphone className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                          {latestAnn.sent_by || 'QCYDO'}
                        </span>
                        <span className="text-[10px] text-muted">
                          • {formatShortDate(latestAnn.created_at)}
                        </span>
                      </div>
                      <p className="text-xs font-extrabold text-foreground truncate mt-0.5">
                        {latestAnn.title}
                      </p>
                      <p className="text-[11px] text-muted line-clamp-1 mt-0.5">
                        {latestAnn.message}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-primary shrink-0" />
                  </MobileCard>
                </StaggerItem>
              )}

              {/* 5. SMART UPCOMING DEADLINES */}
              {deadlines.length > 0 && (
                <StaggerItem className="space-y-2.5">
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
                          <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex flex-col items-center justify-center shrink-0 leading-none">
                            <span className="text-[9px] font-extrabold uppercase">
                              {new Date(ev.date).toLocaleDateString('en-US', { month: 'short' })}
                            </span>
                            <span className="font-heading font-extrabold text-sm mt-0.5 tabular-nums">
                              {new Date(ev.date).getDate()}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold text-foreground truncate">
                              {ev.title}
                            </p>
                            <p className="text-[11px] text-muted mt-0.5">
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
                </StaggerItem>
              )}
            </StaggerList>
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
