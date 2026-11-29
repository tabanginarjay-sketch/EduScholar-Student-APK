import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CreditCard,
  DollarSign,
  FileText,
  GraduationCap,
  HelpCircle,
  Megaphone,
  CheckCircle2,
  ClipboardCheck,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DashboardHeroBanner } from '../dashboard/DashboardHeroBanner';
import { ApplicationProgressTracker } from './ApplicationProgressTracker';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { getAnnouncements, type AnnouncementItem } from '../../api/communication';
import { getCalendarEvents, type CalendarEventItem } from '../../api/calendar';
import { getMyDocuments } from '../../api/documents';
import { getMyApplications } from '../../api/applications';
import { resolveSixStageStatus } from './ui/ApplicationStatusBadge';

const QUICK_SHORTCUTS = [
  {
    title: 'Scholarship Programs',
    desc: 'Browse open QC tracks & eligibility',
    to: '/scholarships',
    icon: GraduationCap,
    color: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
  },
  {
    title: 'My Applications',
    desc: 'Status, resubmissions & certificates',
    to: '/applications',
    icon: ClipboardCheck,
    color: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400',
  },
  {
    title: 'Document Vault',
    desc: 'Upload & track verified credentials',
    to: '/documents',
    icon: FileText,
    color: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
  },
  {
    title: 'Digital Scholar ID',
    desc: 'Official front/back QR scholar pass',
    to: '/student/registry',
    icon: CreditCard,
    color: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400',
  },
  {
    title: 'Bursary & Work-Study',
    desc: 'Emergency aid & campus part-time logs',
    to: '/bursaries',
    icon: DollarSign,
    color: 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400',
  },
  {
    title: 'Messages & Support',
    desc: 'QCYDO advisories & help tickets',
    to: '/support',
    icon: HelpCircle,
    color: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  },
] as const;

export const StudentDashboardView: React.FC = () => {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<CalendarEventItem[]>([]);
  const [rejectedDocsCount, setRejectedDocsCount] = useState(0);
  const [pendingDocsCount, setPendingDocsCount] = useState(0);
  const [totalDocsCount, setTotalDocsCount] = useState(0);
  const [needsAppAction, setNeedsAppAction] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.allSettled([
      getAnnouncements(),
      getCalendarEvents(),
      getMyDocuments(),
      getMyApplications(),
    ]).then(([annRes, calRes, docsRes, appsRes]) => {
      if (!active) return;

      if (annRes.status === 'fulfilled' && Array.isArray(annRes.value?.data?.data)) {
        setAnnouncements(annRes.value.data.data.slice(0, 2));
      }

      if (calRes.status === 'fulfilled' && Array.isArray(calRes.value?.data?.data)) {
        const todayStr = new Date().toISOString().split('T')[0];
        const sorted = [...calRes.value.data.data]
          .filter((ev) => !ev.date || ev.date >= todayStr)
          .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
          .slice(0, 3);
        setUpcomingEvents(sorted);
      }

      if (docsRes.status === 'fulfilled' && Array.isArray(docsRes.value?.data)) {
        const docs = docsRes.value.data;
        setTotalDocsCount(docs.length);
        setRejectedDocsCount(
          docs.filter((d: any) => String(d.status || '').toLowerCase() === 'rejected').length
        );
        setPendingDocsCount(
          docs.filter((d: any) => String(d.status || '').toLowerCase() === 'pending').length
        );
      }

      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value?.data)) {
        const latest = appsRes.value.data[0];
        if (latest) {
          const info = resolveSixStageStatus(latest);
          setNeedsAppAction(info.statusType === 'action_required');
        }
      }
    });

    return () => {
      active = false;
    };
  }, [user?.id]);

  return (
    <div className="space-y-6 pb-4">
      {/* 1. Personalized Greeting */}
      <DashboardHeroBanner role="student" userName={user?.name} />

      {/* 2. Compact Announcements Section (Only when announcements exist) */}
      {announcements.length > 0 && (
        <section aria-label="Official Announcements" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Megaphone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              Latest Announcements
            </h2>
            <Link
              to="/messages"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {announcements.map((item) => (
              <Link
                key={item.id}
                to="/messages"
                className="block rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-300 dark:hover:border-blue-700 transition-colors shadow-soft"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <Badge
                    variant={item.priority === 'urgent' ? 'destructive' : item.priority === 'high' ? 'warning' : 'info'}
                    size="sm"
                  >
                    {item.priority === 'urgent' ? 'Urgent' : 'QCYDO Notice'}
                  </Badge>
                  {item.created_at && (
                    <span className="text-[11px] text-slate-400">
                      {item.created_at.split('T')[0]}
                    </span>
                  )}
                </div>
                <p className="font-heading text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {item.message}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Current Scholarship Application Status & 6-Stage Progress */}
      <ApplicationProgressTracker />

      {/* 4 & 5. Pending Requirements + Upcoming Deadlines (Balanced 2-Column Row) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pending Requirements */}
        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                {needsAppAction || rejectedDocsCount > 0 ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>Pending Requirements</span>
              </CardTitle>
              <Badge
                variant={
                  needsAppAction || rejectedDocsCount > 0
                    ? 'warning'
                    : totalDocsCount === 0
                      ? 'secondary'
                      : 'success'
                }
                size="sm"
              >
                {needsAppAction || rejectedDocsCount > 0
                  ? 'Action Needed'
                  : totalDocsCount === 0
                    ? 'Vault Empty'
                    : `${totalDocsCount} on file`}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {needsAppAction || rejectedDocsCount > 0 ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-1">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  {rejectedDocsCount > 0
                    ? `${rejectedDocsCount} document(s) require re-upload in your Vault`
                    : 'An application document amendment is requested'}
                </p>
                <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                  Submit clear PDF, PNG, or JPG scans to keep your scholarship verification moving.
                </p>
              </div>
            ) : totalDocsCount === 0 ? (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Keep your QCitizen ID, Certificate of Registration (COR), latest grades, and Barangay Residency ready in your Document Vault before applying.
              </p>
            ) : (
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {pendingDocsCount > 0
                  ? `${pendingDocsCount} uploaded document(s) are currently queued for verification. No urgent corrections needed.`
                  : 'All documents currently in your Document Vault are in good standing.'}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Link to={needsAppAction ? '/applications' : '/documents'}>
                <Button
                  variant={needsAppAction || rejectedDocsCount > 0 ? 'primary' : 'outline'}
                  size="sm"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  {needsAppAction
                    ? 'Upload Amended Document'
                    : rejectedDocsCount > 0
                      ? 'Fix Flagged Documents'
                      : 'Open Document Vault'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Upcoming Deadlines */}
        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Upcoming Deadlines & Schedule</span>
              </CardTitle>
              <Link
                to="/calendar"
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Calendar →
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {upcomingEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No upcoming scholarship deadlines posted yet. Check the Calendar for updates.
                </p>
              </div>
            ) : (
              upcomingEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to="/calendar"
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {ev.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>
                        {ev.date}
                        {ev.time ? ` · ${ev.time}` : ''}
                      </span>
                    </p>
                  </div>
                  <Badge variant="outline" size="sm" className="shrink-0">
                    {ev.category || 'Schedule'}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* 6. Quick Action Shortcuts */}
      <section aria-label="Quick Actions" className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Student Services & Shortcuts
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {QUICK_SHORTCUTS.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className="group block">
                <Card hoverEffect className="h-full">
                  <CardContent className="p-4 flex items-center gap-3.5">
                    <div
                      className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-sm font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0 transition-colors" />
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
};
