import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Megaphone,
  ChevronRight,
  AlertTriangle,
  Calendar,
  FileText,
  FolderLock,
  IdCard,
  MessageSquare,
  Bell,
  Settings,
  GraduationCap,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import {
  getMyApplications,
  getAnnouncements,
  getMyDocuments,
  getCalendarEvents,
} from '../api/endpoints';
import type {
  StudentApplication,
  AnnouncementItem,
  CalendarEventItem,
} from '../types';
import {
  resolveSixStageStatus,
  formatCurrency,
  formatShortDate,
} from '../utils/sixStage';
import {
  MobileCard,
  StatusPill,
  SectionHeading,
  BottomSheet,
  MobileButton,
  MobileLoading,
} from '../components/MobilePrimitives';

export const HomeScreen: React.FC = () => {
  const { user } = useAuth();
  const { subscribe, isConnected } = useRealtime();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [rejectedDocCount, setRejectedDocCount] = useState(0);
  const [totalDocs, setTotalDocs] = useState(0);
  const [deadlines, setDeadlines] = useState<CalendarEventItem[]>([]);
  const [openAnnouncement, setOpenAnnouncement] = useState<AnnouncementItem | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [appsRes, annRes, docsRes, calRes] = await Promise.allSettled([
        getMyApplications(),
        getAnnouncements(),
        getMyDocuments(),
        getCalendarEvents(),
      ]);

      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data)) {
        setApplications(appsRes.value.data);
      }
      if (annRes.status === 'fulfilled') {
        const list = annRes.value.data?.data || [];
        setAnnouncements(Array.isArray(list) ? list : []);
      }
      if (docsRes.status === 'fulfilled' && Array.isArray(docsRes.value.data)) {
        const docs = docsRes.value.data;
        setTotalDocs(docs.length);
        setRejectedDocCount(docs.filter((d: any) => d.status === 'rejected').length);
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
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const unsub = subscribe('applications', () => loadData(true));
    return unsub;
  }, [subscribe, loadData]);

  const firstName = (user?.name || 'Scholar').trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const activeApp = applications[0] || null;
  const resolved = activeApp ? resolveSixStageStatus(activeApp) : null;
  const latestAnn = announcements[0] || null;

  return (
    <div className="px-4 py-4 space-y-5">
      {/* Greeting Strip */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{greeting},</p>
          <h1 className="font-heading font-extrabold text-xl text-foreground truncate">
            {firstName}
          </h1>
          <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted">
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
            <span>{isConnected ? 'Live QCYDO Sync' : 'Standard Sync'}</span>
          </div>
        </div>

        <button
          type="button"
          aria-label="Refresh home"
          onClick={() => loadData(true)}
          className="h-10 w-10 rounded-2xl bg-surface border border-border inline-flex items-center justify-center text-muted active:scale-95 cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-primary' : ''}`} />
        </button>
      </div>

      {loading ? (
        <MobileLoading label="Loading your scholar overview..." />
      ) : (
        <>
          {/* Compact Announcement Banner */}
          {latestAnn && (
            <MobileCard
              onClick={() => setOpenAnnouncement(latestAnn)}
              className="p-3.5 bg-blue-50/70 dark:bg-blue-950/35 border-blue-200/80 dark:border-blue-900/70 flex items-center gap-3"
            >
              <div className="h-9 w-9 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
                <Megaphone className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  Announcement
                </p>
                <p className="text-xs font-bold text-foreground truncate mt-0.5">
                  {latestAnn.title}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted shrink-0" />
            </MobileCard>
          )}

          {/* Primary Card: Current Application Status & 6-Stage Summary */}
          {activeApp && resolved ? (
            <MobileCard
              onClick={() => navigate('/tracker')}
              className="p-4 space-y-3.5 border-primary/20"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                    Current Application
                  </p>
                  <h2 className="font-heading font-bold text-base text-foreground leading-snug mt-0.5">
                    {activeApp.program_name ||
                      activeApp.scholarshipTitle ||
                      activeApp.title ||
                      'Quezon City Scholarship'}
                  </h2>
                  {activeApp.application_code && (
                    <p className="text-[11px] font-mono text-muted mt-0.5">
                      {activeApp.application_code}
                    </p>
                  )}
                </div>
                <StatusPill label={resolved.label} tone={resolved.tone} />
              </div>

              {/* 6-Stage Mini Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-foreground">
                    Stage {resolved.currentStage} of 6
                  </span>
                  {activeApp.amount ? (
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(activeApp.amount)}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {[1, 2, 3, 4, 5, 6].map((step) => {
                    const done = step <= resolved.completedStages && !resolved.isRejected;
                    const current = step === resolved.currentStage;
                    return (
                      <div
                        key={step}
                        className={`h-2 rounded-full ${
                          resolved.isRejected && current
                            ? 'bg-rose-500'
                            : resolved.needsAction && current
                            ? 'bg-amber-500'
                            : done
                            ? 'bg-emerald-500'
                            : current
                            ? 'bg-primary'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-background border border-border/70 text-xs text-muted leading-relaxed flex items-center justify-between gap-2">
                <span className="line-clamp-2">{resolved.nextAction}</span>
                <ChevronRight className="h-4 w-4 text-primary shrink-0" />
              </div>
            </MobileCard>
          ) : (
            <MobileCard className="p-5 space-y-3 text-center">
              <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center mx-auto">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h2 className="font-heading font-bold text-base text-foreground">
                  No Active Application Yet
                </h2>
                <p className="text-xs text-muted leading-relaxed">
                  Explore open Quezon City scholarship programs and check your eligibility.
                </p>
              </div>
              <MobileButton
                size="md"
                className="w-full"
                onClick={() => navigate('/opportunities')}
              >
                Browse Scholarship Programs
              </MobileButton>
            </MobileCard>
          )}

          {/* Pending / Action Needed Alert */}
          {(rejectedDocCount > 0 || resolved?.needsAction) && (
            <MobileCard
              onClick={() => navigate('/vault')}
              className="p-3.5 bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70 flex items-center gap-3"
            >
              <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                  Action Required on Requirements
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                  {rejectedDocCount > 0
                    ? `${rejectedDocCount} document(s) need replacement in Document Vault.`
                    : 'Upload amended documents to resume QCYDO review.'}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-amber-700 dark:text-amber-300 shrink-0" />
            </MobileCard>
          )}

          {/* Quick Action Shortcuts */}
          <div className="space-y-2.5">
            <SectionHeading title="Quick Actions" />
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {
                  label: 'Applications',
                  sub: `${applications.length} record${applications.length === 1 ? '' : 's'}`,
                  icon: FileText,
                  to: '/applications',
                  color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-300',
                },
                {
                  label: 'Doc Vault',
                  sub: `${totalDocs} file${totalDocs === 1 ? '' : 's'}`,
                  icon: FolderLock,
                  to: '/vault',
                  color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300',
                },
                {
                  label: 'Scholar ID',
                  sub: 'QR Pass',
                  icon: IdCard,
                  to: '/scholar-id',
                  color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300',
                },
                {
                  label: 'Messages',
                  sub: 'Help Desk',
                  icon: MessageSquare,
                  to: '/messages',
                  color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300',
                },
                {
                  label: 'Alerts',
                  sub: 'Updates',
                  icon: Bell,
                  to: '/notifications',
                  color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300',
                },
                {
                  label: 'Settings',
                  sub: 'Theme & App',
                  icon: Settings,
                  to: '/settings',
                  color: 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-300',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <MobileCard
                    key={item.label}
                    onClick={() => navigate(item.to)}
                    className="p-3 flex flex-col items-start gap-2"
                  >
                    <div className={`h-9 w-9 rounded-xl flex items-center justify-center ${item.color}`}>
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 w-full">
                      <p className="text-xs font-bold text-foreground truncate">{item.label}</p>
                      <p className="text-[10px] text-muted truncate">{item.sub}</p>
                    </div>
                  </MobileCard>
                );
              })}
            </div>
          </div>

          {/* Upcoming Deadlines */}
          {deadlines.length > 0 && (
            <div className="space-y-2.5">
              <SectionHeading title="Upcoming Deadlines" />
              <div className="space-y-2">
                {deadlines.map((ev) => (
                  <MobileCard key={ev.id} className="p-3.5 flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-primary flex items-center justify-center shrink-0">
                      <Calendar className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-foreground truncate">{ev.title}</p>
                      <p className="text-[11px] text-muted mt-0.5">
                        {formatShortDate(ev.date)} {ev.time ? `• ${ev.time}` : ''}
                      </p>
                    </div>
                    <StatusPill
                      label={ev.category}
                      tone={ev.category === 'Deadline' ? 'danger' : 'info'}
                    />
                  </MobileCard>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Announcement Detail Sheet */}
      <BottomSheet
        open={Boolean(openAnnouncement)}
        onClose={() => setOpenAnnouncement(null)}
        title={openAnnouncement?.title || 'Announcement'}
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
  );
};
