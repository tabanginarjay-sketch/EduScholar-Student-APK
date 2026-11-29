import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet,
  Calendar,
  Megaphone,
  HelpCircle,
  Bot,
  LifeBuoy,
  CalendarHeart,
  History,
  Accessibility,
  Settings,
  GraduationCap,
  Compass,
  User,
  Bell,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { getInitials } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import { MobileCard, StatusPill } from '../components/MobilePrimitives';
import { StaggerList, StaggerItem } from '../components/MotionPrimitives';

interface MoreMenuItem {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  to?: string;
  badge?: string;
  phaseNote?: string;
}

export const MoreScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unreadCount } = useRealtime();

  const sections: Array<{ title: string; items: MoreMenuItem[] }> = [
    {
      title: 'Scholarship Tools & Milestones',
      items: [
        {
          id: 'programs',
          label: 'Explore Programs & Apply',
          subtitle: 'QCYDO scholarships, bursaries & work-study',
          icon: GraduationCap,
          accent: 'bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300',
          to: '/opportunities',
        },
        {
          id: 'tracker',
          label: '6-Stage Live Tracker',
          subtitle: 'Detailed verification & endorsement timeline',
          icon: Compass,
          accent: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
          to: '/tracker',
        },
        {
          id: 'payouts',
          label: 'Allowance & Payout Hub',
          subtitle: 'Model A milestones, receipts & payout channels',
          icon: Wallet,
          accent: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          badge: 'Phase 4',
          phaseNote: 'Allowance & Payout Hub arrives in Phase 4 of the rollout.',
        },
        {
          id: 'renewal',
          label: 'Scholarship Renewal',
          subtitle: 'Semestral retention & COR/COG submission',
          icon: RefreshCw,
          accent: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
          to: '/renewal',
        },
        {
          id: 'history',
          label: 'Scholarship History',
          subtitle: 'Past applications, renewals & status logs',
          icon: History,
          accent: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
          to: '/history',
        },
      ],
    },
    {
      title: 'Dates, Notices & Activities',
      items: [
        {
          id: 'calendar',
          label: 'Smart Deadline Calendar',
          subtitle: 'Monthly grid, cutoffs & QCYDO schedule',
          icon: Calendar,
          accent: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
          to: '/schedule',
        },
        {
          id: 'announcements',
          label: 'Official Announcements',
          subtitle: 'Verified QCYDO & City Gov bulletins',
          icon: Megaphone,
          accent: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
          to: '/announcements',
        },
        {
          id: 'events',
          label: 'Scholar Events & Activities',
          subtitle: 'Orientations, assemblies & participation',
          icon: CalendarHeart,
          accent: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
          to: '/schedule',
        },
        {
          id: 'notifications',
          label: 'Notifications Inbox',
          subtitle: unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up',
          icon: Bell,
          accent: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
          to: '/notifications',
          badge: unreadCount > 0 ? String(unreadCount) : undefined,
        },
      ],
    },
    {
      title: 'Student Support & Guidance',
      items: [
        {
          id: 'help-center',
          label: 'Student Help Center',
          subtitle: 'FAQs, requirements & Citizen’s Charter',
          icon: HelpCircle,
          accent: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
          to: '/messages',
        },
        {
          id: 'ai-assistant',
          label: 'EduScholar AI Assistant',
          subtitle: 'Official policy & requirements guidance',
          icon: Bot,
          accent: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
          badge: 'Phase 5',
          phaseNote: 'Grounded EduScholar AI Assistant arrives in Phase 5. Use Help Desk in the meantime.',
        },
        {
          id: 'tickets',
          label: 'Support Tickets & Help Desk',
          subtitle: 'Submit concerns & track QCYDO replies',
          icon: LifeBuoy,
          accent: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
          to: '/messages',
        },
      ],
    },
    {
      title: 'Account & Preferences',
      items: [
        {
          id: 'profile',
          label: 'Student Profile',
          subtitle: 'Personal, school, GWA & QC residency info',
          icon: User,
          accent: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
          to: '/profile',
        },
        {
          id: 'accessibility',
          label: 'Accessibility',
          subtitle: 'Text size, high contrast, motion & touch',
          icon: Accessibility,
          accent: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          to: '/accessibility',
        },
        {
          id: 'settings',
          label: 'Settings & Biometric Devices',
          subtitle: 'QR login devices, display & sign out',
          icon: Settings,
          accent: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
          to: '/settings',
        },
      ],
    },
  ];

  const handleOpen = (item: MoreMenuItem) => {
    tapHaptic();
    if (item.to) {
      navigate(item.to);
    } else if (item.phaseNote) {
      toast.info(item.phaseNote);
    }
  };

  return (
    <div className="px-4 py-4 space-y-5">
      {/* Compact Verified Student Summary Banner */}
      <MobileCard
        onClick={() => navigate('/profile')}
        className="p-4 flex items-center gap-3.5"
      >
        <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#1E3A8A] to-[#2563EB] text-white font-heading font-extrabold text-sm flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
          {user?.avatar ? (
            <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
          ) : (
            getInitials(user?.name)
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading font-extrabold text-sm text-foreground truncate">
              {user?.name || 'EduScholar Student'}
            </h1>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          </div>
          <p className="text-[11px] text-muted truncate mt-0.5">{user?.email}</p>
          {user?.student_id && (
            <p className="text-[10.5px] font-mono font-bold text-primary mt-0.5">
              ID: {user.student_id}
            </p>
          )}
        </div>
        <ChevronRight className="h-4 w-4 text-muted shrink-0" />
      </MobileCard>

      {/* Categorized Hub Sections */}
      <StaggerList className="space-y-5">
        {sections.map((sec) => (
          <StaggerItem key={sec.title} className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted px-1">
              {sec.title}
            </p>
            <MobileCard className="divide-y divide-border/70 overflow-hidden">
              {sec.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpen(item)}
                    className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-surface-2/60 active:bg-surface-2 transition-colors cursor-pointer"
                  >
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${item.accent}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-extrabold text-foreground leading-snug truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-muted leading-snug truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.badge && (
                        <StatusPill
                          label={item.badge}
                          tone={
                            /^\d+$/.test(item.badge)
                              ? 'danger'
                              : item.badge === 'Live'
                              ? 'success'
                              : 'neutral'
                          }
                        />
                      )}
                      <ChevronRight className="h-4 w-4 text-muted" />
                    </div>
                  </button>
                );
              })}
            </MobileCard>
          </StaggerItem>
        ))}
      </StaggerList>
    </div>
  );
};
