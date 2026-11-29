import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  GraduationCap,
  ClipboardCheck,
  FileText,
  CreditCard,
} from 'lucide-react';
import { cn } from '../../utils/cn';

const STUDENT_BOTTOM_TABS = [
  { label: 'Home', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Programs', to: '/scholarships', icon: GraduationCap },
  { label: 'Status', to: '/applications', icon: ClipboardCheck },
  { label: 'Vault', to: '/documents', icon: FileText },
  { label: 'Scholar ID', to: '/student/registry', icon: CreditCard },
] as const;

export const StudentBottomNav: React.FC = () => {
  return (
    <nav
      aria-label="Student Mobile Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md safe-bottom shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-5 items-center max-w-lg mx-auto px-1 pt-1.5 pb-1">
        {STUDENT_BOTTOM_TABS.map(({ label, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/dashboard'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center min-h-[50px] rounded-xl px-1 py-1 transition-colors select-none',
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex h-7 w-11 items-center justify-center rounded-full transition-colors',
                    isActive && 'bg-blue-50 dark:bg-blue-950/70'
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.4 : 2} />
                </span>
                <span
                  className={cn(
                    'mt-0.5 text-[10px] leading-tight truncate max-w-full',
                    isActive ? 'font-bold' : 'font-medium'
                  )}
                >
                  {label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};
