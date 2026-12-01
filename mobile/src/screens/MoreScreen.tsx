import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet,
  Calendar,
  Megaphone,
  Bot,
  LifeBuoy,
  History,
  Accessibility,
  GraduationCap,
  Compass,
  User,
  Bell,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  LogOut,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { getInitials } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import {
  MobileCard,
  StatusPill,
  BottomSheet,
  MobileButton,
  CollapsingTitle,
} from '../components/MobilePrimitives';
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
  const { user, logout } = useAuth();
  const { unreadCount } = useRealtime();
  const [confirmLogout, setConfirmLogout] = useState(false);

  const sections: Array<{ title: string; items: MoreMenuItem[] }> = [
    {
      title: 'Account & App Settings',
      items: [
        {
          id: 'profile',
          label: 'Account Settings',
          subtitle: 'Profile photo, school, GWA & QC residency',
          icon: User,
          accent: 'bg-[#EBF3FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300',
          to: '/profile',
        },
        {
          id: 'settings',
          label: 'Security & Privacy',
          subtitle: 'Passkeys (Face ID / Fingerprint), QR & theme',
          icon: ShieldCheck,
          accent: 'bg-[#EBF3FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300',
          to: '/settings',
        },
        {
          id: 'accessibility',
          label: 'Accessibility',
          subtitle: 'Text size, high contrast, motion & touch',
          icon: Accessibility,
          accent: 'bg-[#EBF3FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300',
          to: '/accessibility',
        },
        {
          id: 'notifications',
          label: 'Notifications Inbox',
          subtitle: unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up',
          icon: Bell,
          accent: 'bg-[#EBF3FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300',
          to: '/notifications',
          badge: unreadCount > 0 ? String(unreadCount) : undefined,
        },
      ],
    },
    {
      title: 'Scholarship Tools & Schedules',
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
          id: 'renewal',
          label: 'Scholarship Renewal',
          subtitle: 'Semestral retention & COR/COG submission',
          icon: RefreshCw,
          accent: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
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
        {
          id: 'calendar',
          label: 'Smart Deadline Calendar',
          subtitle: 'Monthly grid, cutoffs & QCYDO events',
          icon: Calendar,
          accent: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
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
          id: 'payouts',
          label: 'Allowance & Payout Hub',
          subtitle: 'Disbursement milestones & payout channels',
          icon: Wallet,
          accent: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
          badge: 'Phase 4',
          phaseNote: 'Allowance & Payout Hub arrives in Phase 4 of the rollout.',
        },
      ],
    },
    {
      title: 'Help & About EduScholar',
      items: [
        {
          id: 'tickets',
          label: 'Help & Support Desk',
          subtitle: 'Submit concerns, FAQs & track QCYDO replies',
          icon: LifeBuoy,
          accent: 'bg-[#EBF3FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300',
          to: '/messages',
        },
        {
          id: 'ai-assistant',
          label: 'Ask GovServe Assistant',
          subtitle: 'Planned AI policy & requirements guide',
          icon: Bot,
          accent: 'bg-blue-500/12 text-[#1D4ED8] dark:bg-blue-950/60 dark:text-sky-300',
          badge: 'Planned',
          phaseNote: 'Automated AI answers require a future AI backend integration. Tap Support Desk for live staff help.',
        },
        {
          id: 'about',
          label: 'About EduScholar',
          subtitle: 'Citizen’s Charter, QCYDO & app preferences',
          icon: Info,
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

  const handleSignOut = () => {
    logout();
    setConfirmLogout(false);
    toast.success('Signed out safely.');
    navigate('/login', { replace: true });
  };

  return (
    <div className="px-4 py-4 space-y-4">
      <CollapsingTitle
        title="More"
        subtitle="Account, scholarship tools & support"
      />

      {/* Clean Reference-Inspired Circular Avatar Profile Card */}
      <MobileCard
        onClick={() => navigate('/profile')}
        className="p-4 flex items-center gap-3.5 rounded-[22px]"
      >
        <div className="h-14 w-14 rounded-full bg-gradient-to-br from-[#1E3A8A] to-[#2563EB] text-white font-heading font-extrabold text-base flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-blue-100 dark:ring-blue-900/60 shadow-xs">
          {user?.avatar ? (
            <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
          ) : (
            getInitials(user?.name)
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading font-extrabold text-[15.5px] text-foreground truncate">
              {user?.name || 'EduScholar Student'}
            </h1>
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
          </div>
          <p className="text-xs text-muted truncate mt-0.5">{user?.email}</p>
          {user?.student_id && (
            <p className="text-[11px] font-mono font-bold text-primary mt-0.5">
              ID: {user.student_id}
            </p>
          )}
        </div>
        <ChevronRight className="h-4.5 w-4.5 text-muted shrink-0" />
      </MobileCard>

      {/* Clean Grouped Menu Sections */}
      <StaggerList className="space-y-4">
        {sections.map((sec) => (
          <StaggerItem key={sec.title} className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted px-1">
              {sec.title}
            </p>
            <MobileCard className="divide-y divide-border/70 overflow-hidden rounded-[22px]">
              {sec.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpen(item)}
                    className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-surface-2/60 active:bg-surface-2 transition-colors cursor-pointer"
                  >
                    <div
                      className={`h-9.5 w-9.5 rounded-full flex items-center justify-center shrink-0 ${item.accent}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-bold text-foreground leading-snug truncate">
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

        {/* Clean Soft-Rose Full-Width Pill Log Out Button (Reference Bottom-Right) */}
        <StaggerItem className="pt-1 pb-2">
          <button
            type="button"
            onClick={() => {
              tapHaptic();
              setConfirmLogout(true);
            }}
            className="w-full min-h-[50px] px-4 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 font-extrabold text-sm inline-flex items-center justify-center gap-2 hover:bg-rose-100/75 active:scale-[0.98] transition-all cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </StaggerItem>
      </StaggerList>

      {/* Sign Out Confirmation Sheet */}
      <BottomSheet
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Sign Out of EduScholar?"
        subtitle={user?.email}
      >
        <div className="space-y-4 text-xs">
          <p className="text-muted leading-relaxed">
            Your applications, uploaded documents, and Digital Scholar ID remain safely stored in your official GovServe account.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <MobileButton variant="outline" onClick={() => setConfirmLogout(false)}>
              Cancel
            </MobileButton>
            <MobileButton variant="danger" onClick={handleSignOut}>
              Log Out
            </MobileButton>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
