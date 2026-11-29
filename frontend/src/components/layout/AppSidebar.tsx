import React from 'react';
import {
  LayoutDashboard,
  GraduationCap,
  DollarSign,
  CheckSquare,
  Star,
  FileText,
  Building2,
  Users,
  ShieldCheck,
  BarChart3,
  Layers,
  HelpCircle,
  Clock,
  UserCheck,
  BookOpen,
  ShieldAlert,
  Database,
  Sliders,
  AlertTriangle,
  KeyRound,
  Activity,
  FileCode,
  HardDrive,
  User,
  X,
  CreditCard,
  Compass,
  Calendar,
  MessageSquare,
  Bell,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { cn } from '../../utils/cn';

interface SidebarItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  roles?: readonly string[];
}

interface SidebarGroup {
  label: string;
  items: SidebarItem[];
}

// Clean, well-organized Student Information Architecture (All 10 priority areas)
const STUDENT_SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    label: 'OVERVIEW',
    items: [
      { label: 'Home / Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'My Applications', to: '/applications', icon: CheckSquare },
    ],
  },
  {
    label: 'SCHOLARSHIPS & AID',
    items: [
      { label: 'Scholarship Programs', to: '/scholarships', icon: GraduationCap },
      { label: 'Opportunities', to: '/apply', icon: Compass },
      { label: 'Bursary & Aid', to: '/bursaries', icon: DollarSign },
      { label: 'Work-Study', to: '/work-study', icon: Clock },
    ],
  },
  {
    label: 'MY RECORDS',
    items: [
      { label: 'Document Vault', to: '/documents', icon: FileText },
      { label: 'Digital Scholar ID', to: '/student/registry', icon: CreditCard },
    ],
  },
  {
    label: 'UPDATES & SUPPORT',
    items: [
      { label: 'Calendar & Deadlines', to: '/calendar', icon: Calendar },
      { label: 'Messages', to: '/messages', icon: MessageSquare },
      { label: 'Notifications', to: '/notifications', icon: Bell },
      { label: 'Help Desk & Support', to: '/support', icon: HelpCircle },
      { label: 'Profile & Settings', to: '/profile-management', icon: User },
    ],
  },
];

// Preserved Staff / Admin / Supervisor / Coordinator / Treasury Navigation (Untouched)
const STAFF_SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    label: 'CORE NAVIGATION',
    items: [
      {
        label: 'Dashboard',
        to: '/dashboard',
        icon: LayoutDashboard,
        roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const,
      },
    ],
  },
  {
    label: 'Student Campus Aid Portal',
    items: [
      { label: 'Scholarship Programs', to: '/scholarships', icon: GraduationCap, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
      { label: 'Bursary & Need-Based Aid', to: '/bursaries', icon: DollarSign, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
      { label: 'Work-Study Opportunities', to: '/work-study', icon: Clock, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
      { label: 'My Applications', to: '/applications', icon: CheckSquare, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
      { label: 'Document Vault', to: '/documents', icon: FileText, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
    ],
  },
  {
    label: 'Admin Portal (QCYDO)',
    items: [
      { label: 'Scholarship Application Portal', to: '/admin/scholarships', icon: GraduationCap, roles: ['admin', 'system_admin'] as const },
      { label: 'School Aid Distribution', to: '/admin/school-aid-distribution', icon: DollarSign, roles: ['admin', 'system_admin'] as const },
      { label: 'Student Registry', to: '/admin/student-registry', icon: ShieldCheck, roles: ['admin', 'system_admin'] as const },
      { label: 'Partner School Database', to: '/admin/partner-schools', icon: Building2, roles: ['admin', 'system_admin'] as const },
      { label: 'Education Monitoring Reports', to: '/admin/education-reports', icon: BarChart3, roles: ['admin', 'system_admin'] as const },
    ],
  },
  {
    label: 'Supervisor Portal',
    items: [
      { label: 'Evaluations', to: '/supervisor/evaluations', icon: Star, roles: ['supervisor'] as const },
      { label: 'Enrollment Verification', to: '/supervisor/enrollment-verification', icon: UserCheck, roles: ['supervisor'] as const },
      { label: 'My Assigned Students', to: '/supervisor/assigned-students', icon: Users, roles: ['supervisor'] as const },
    ],
  },
  {
    label: 'School Portal',
    items: [
      { label: 'Partner School Database', to: '/admin/partner-schools', icon: Building2, roles: ['school_coordinator'] as const },
      { label: 'Academic Monitoring', to: '/school/academic-monitoring', icon: BookOpen, roles: ['school_coordinator'] as const },
      { label: 'Review Endorsements', to: '/school/endorsements', icon: UserCheck, roles: ['school_coordinator'] as const },
      { label: 'Batch Verification', to: '/school/batch-verification', icon: CheckSquare, roles: ['school_coordinator'] as const },
    ],
  },
  {
    label: 'Treasury Portal',
    items: [
      { label: 'Payroll Authorization', to: '/treasury/payroll', icon: CheckSquare, roles: ['treasury'] as const },
      { label: 'Budget Management', to: '/treasury/budget', icon: DollarSign, roles: ['treasury'] as const },
      { label: 'Reconciliation', to: '/treasury/reconciliation', icon: FileText, roles: ['treasury'] as const },
    ],
  },
  {
    label: 'System Admin Console',
    items: [
      { label: 'User Management', to: '/admin/users', icon: Users, roles: ['system_admin'] as const },
      { label: 'Super Admin Settings', to: '/admin/super-admin', icon: ShieldCheck, roles: ['system_admin'] as const },
      { label: 'Roles & Permissions', to: '/admin/roles-permissions', icon: KeyRound, roles: ['system_admin'] as const },
      { label: 'System Configuration', to: '/admin/system-config', icon: Sliders, roles: ['system_admin'] as const },
      { label: 'Master Student DB', to: '/admin/master-student-db', icon: Database, roles: ['system_admin'] as const },
      { label: 'Employer Management', to: '/admin/employers', icon: Building2, roles: ['system_admin'] as const },
      { label: 'Fund Pools', to: '/admin/fund-pools', icon: DollarSign, roles: ['system_admin'] as const },
      { label: 'System Workflows', to: '/admin/workflows', icon: Layers, roles: ['system_admin'] as const },
      { label: 'API Integrations', to: '/admin/api-integrations', icon: FileCode, roles: ['system_admin'] as const },
      { label: 'Audit & System Logs', to: '/admin/system-logs', icon: Activity, roles: ['system_admin'] as const },
      { label: 'Database Admin', to: '/admin/database', icon: HardDrive, roles: ['system_admin'] as const },
      { label: 'Maintenance Mode', to: '/admin/maintenance', icon: AlertTriangle, roles: ['system_admin'] as const },
      { label: 'Security Management', to: '/admin/security', icon: ShieldAlert, roles: ['system_admin'] as const },
    ],
  },
  {
    label: 'UTILITIES',
    items: [
      { label: 'My Profile & Account', to: '/profile-management', icon: User, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
      { label: 'User Management', to: '/admin/users', icon: Users, roles: ['admin', 'system_admin'] as const },
      { label: 'Messages', to: '/messages', icon: FileText, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
      { label: 'Calendar', to: '/calendar', icon: Clock, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
      { label: 'Help Desk & Support', to: '/contact', icon: HelpCircle, roles: ['admin', 'supervisor', 'school_coordinator', 'treasury', 'system_admin'] as const },
    ],
  },
];

interface AppSidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
  mobileOpen?: boolean;
  onClose?: () => void;
}

const TRANSLATE_SIDEBAR: Record<string, string> = {
  OVERVIEW: 'PANGKALAHATAN',
  'Home / Dashboard': 'Tahanan / Dashboard',
  'My Applications': 'Aking mga Aplikasyon',
  'SCHOLARSHIPS & AID': 'ISKOLARSHIP AT TULONG',
  'Scholarship Programs': 'Mga Programa ng Iskolarship',
  Opportunities: 'Mga Oportunidad',
  'Bursary & Aid': 'Bursary at Tulong',
  'Work-Study': 'Work-Study',
  'MY RECORDS': 'AKING MGA REKORD',
  'Document Vault': 'Vault ng Dokumento',
  'Digital Scholar ID': 'Digital Scholar ID',
  'UPDATES & SUPPORT': 'ABISO AT SUPORTA',
  'Calendar & Deadlines': 'Kalendaryo at Takdang Araw',
  Messages: 'Mga Mensahe',
  Notifications: 'Mga Abiso',
  'Help Desk & Support': 'Tulong at Suporta',
  'Profile & Settings': 'Profile at Mga Setting',
};

export function AppSidebar({ collapsed = false, mobileOpen = false, onClose }: AppSidebarProps) {
  const { user } = useAuth();
  const { isTagalog } = useLanguage();
  const role = user?.role ?? 'student';
  const isStudent = role === 'student';

  const groups = isStudent ? STUDENT_SIDEBAR_GROUPS : STAFF_SIDEBAR_GROUPS;

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className={cn(
        'flex flex-col font-sans transition-all duration-300 ease-in-out z-50 shrink-0',
        'fixed inset-y-0 left-0 h-[100dvh] lg:static lg:h-full',
        'w-[276px] sm:w-72 max-w-[85vw] lg:max-w-none',
        mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        collapsed ? 'lg:w-20' : 'lg:w-64',
        isStudent
          ? 'bg-white dark:bg-slate-900 border-r border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-300 shadow-xl lg:shadow-none'
          : 'bg-slate-900 border-r border-slate-800 text-slate-300 shadow-2xl'
      )}
    >
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center justify-between px-4 gap-3 border-b',
          isStudent
            ? 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900'
            : 'border-slate-800/80 bg-slate-900'
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo-system.webp"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/logo-system.png';
            }}
            alt="GovServe Logo"
            className={cn(
              'h-9 w-9 min-w-[36px] min-h-[36px] object-contain rounded-full shrink-0',
              isStudent
                ? 'bg-slate-50 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700'
                : 'bg-blue-600/25 p-0.5 border border-blue-500/40 shadow-md'
            )}
          />
          <div className={cn('flex flex-col min-w-0', collapsed ? 'lg:hidden' : 'flex')}>
            <span
              className={cn(
                'font-heading font-extrabold text-sm tracking-tight leading-none truncate',
                isStudent ? 'text-[#0d1f3f] dark:text-white' : 'text-white'
              )}
            >
              GovServe · EduScholar
            </span>
            <span
              className={cn(
                'text-[10px] font-semibold tracking-wide mt-1 truncate',
                isStudent ? 'text-slate-500 dark:text-slate-400' : 'text-blue-400 uppercase font-bold'
              )}
            >
              {isStudent ? 'QC Student Portal' : 'Campus Aid Hub'}
            </span>
          </div>
        </div>

        {/* Mobile Close Button (44px target) */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation sidebar"
          className={cn(
            'flex lg:hidden h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer shrink-0',
            isStudent
              ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
              : 'text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60'
          )}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || item.roles.includes(role)
          );
          if (visibleItems.length === 0) return null;

          const groupLabel =
            isTagalog && TRANSLATE_SIDEBAR[group.label]
              ? TRANSLATE_SIDEBAR[group.label]
              : group.label;

          return (
            <div key={group.label} className="space-y-1">
              <p
                className={cn(
                  'px-3 pb-1 text-[10px] font-bold uppercase tracking-wider truncate',
                  isStudent
                    ? 'text-slate-400 dark:text-slate-500'
                    : 'text-slate-400',
                  collapsed ? 'lg:hidden' : 'block'
                )}
              >
                {groupLabel}
              </p>
              {collapsed && (
                <div
                  className={cn(
                    'hidden lg:block h-px my-2 mx-1',
                    isStudent ? 'bg-slate-200 dark:bg-slate-800' : 'bg-slate-800/80'
                  )}
                  title={groupLabel}
                />
              )}

              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const itemLabel =
                    isTagalog && TRANSLATE_SIDEBAR[item.label]
                      ? TRANSLATE_SIDEBAR[item.label]
                      : item.label;

                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/dashboard'}
                      onClick={onClose}
                      title={collapsed ? itemLabel : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center rounded-xl transition-all duration-150 min-h-[42px]',
                          collapsed
                            ? 'lg:justify-center lg:p-2.5 justify-between px-3 py-2 text-[13px] font-semibold'
                            : 'justify-between px-3 py-2 text-[13px] font-semibold',
                          isStudent
                            ? isActive
                              ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-bold'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                            : isActive
                              ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30 font-bold'
                              : 'text-slate-400 hover:bg-slate-800/80 hover:text-white'
                        )
                      }
                    >
                      <div
                        className={cn(
                          'flex items-center min-w-0',
                          collapsed ? 'lg:justify-center gap-2.5' : 'gap-2.5'
                        )}
                      >
                        <Icon
                          className={cn(
                            'shrink-0',
                            collapsed ? 'lg:h-5 lg:w-5 h-4 w-4' : 'h-[17px] w-[17px]'
                          )}
                        />
                        <span className={cn('truncate', collapsed ? 'lg:hidden inline' : 'inline')}>
                          {itemLabel}
                        </span>
                      </div>
                      {item.badge && (
                        <span
                          className={cn(
                            'rounded-md bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-300',
                            collapsed ? 'lg:hidden inline' : 'inline'
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle Institutional Footer for Student Sidebar */}
      {isStudent && !collapsed && (
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5">
            <img
              src="/lgu_qc_seal.webp"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/lgu_qc_seal.png';
              }}
              alt="Quezon City Seal"
              className="h-7 w-7 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                Quezon City QCYDO
              </p>
              <a
                href="/citizens_charter.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Citizen&apos;s Charter →
              </a>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
