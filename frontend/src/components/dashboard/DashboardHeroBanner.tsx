import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import type { UserRole } from '../../types';

export interface TabOption {
  id: string;
  label: string;
  link?: string;
}

interface DashboardHeroBannerProps {
  role: UserRole;
  userName?: string;
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
}

function getGreetingPrefix(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

export const DashboardHeroBanner: React.FC<DashboardHeroBannerProps> = ({
  role,
  userName,
  activeTab: externalActiveTab,
  onTabChange,
}) => {
  const navigate = useNavigate();
  const [internalActiveTab, setInternalActiveTab] = useState(
    role === 'student' ? 'applications' : 'all'
  );
  const activeTab = externalActiveTab || internalActiveTab;

  const trimmedName = userName && userName.trim() !== '' ? userName.trim() : '';
  const firstName = trimmedName ? trimmedName.split(/\s+/)[0] : '';
  const displayName = trimmedName || (role === 'student' ? 'Scholar' : 'User');

  const todayFormatted = new Intl.DateTimeFormat('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const getRoleConfig = () => {
    switch (role) {
      case 'treasury':
        return {
          welcome: `Welcome, ${displayName}`,
          subtitle:
            'Authorize funding tranches, review incoming Admin Grant Drawdown Requests, and reconcile beneficiary payouts.',
          tabs: [
            { id: 'all', label: 'Fiscal Overview', link: '/treasury/dashboard' },
            { id: 'budget', label: 'Budget & Fund Pools', link: '/treasury/budget' },
            { id: 'reconciliation', label: 'Disbursement Reconciliation', link: '/treasury/reconciliation' },
            { id: 'payroll', label: 'Payroll Authorization', link: '/treasury/payroll' },
            { id: 'messages', label: 'Inter-Agency Hotline', link: '/messages' },
          ],
        };

      case 'supervisor':
        return {
          welcome: `Welcome, ${displayName}`,
          subtitle:
            'Perform student performance evaluations, monitor assigned scholars, and verify university enrollment status.',
          tabs: [
            { id: 'all', label: 'Supervision Hub', link: '/supervisor/dashboard' },
            { id: 'evaluations', label: 'Student Evaluations', link: '/supervisor/evaluations' },
            { id: 'verification', label: 'Enrollment Verification', link: '/supervisor/enrollment-verification' },
            { id: 'assigned', label: 'Assigned Scholars', link: '/supervisor/assigned-students' },
            { id: 'messages', label: 'Messages & Support', link: '/messages' },
          ],
        };

      case 'school_coordinator':
        return {
          welcome: `Welcome, ${displayName}`,
          subtitle:
            'Batch verify enrolled scholars, certify university masterlists, monitor academic records, and track retention.',
          tabs: [
            { id: 'all', label: 'Registrar Hub', link: '/school/dashboard' },
            { id: 'endorsements', label: 'Review Endorsements', link: '/school/endorsements' },
            { id: 'batch', label: 'Batch Verification', link: '/school/batch-verification' },
            { id: 'academic', label: 'Academic Monitoring', link: '/school/academic-monitoring' },
            { id: 'reports', label: 'Education Reports', link: '/admin/education-reports' },
            { id: 'contact', label: 'Help Desk', link: '/support' },
          ],
        };

      case 'admin':
      case 'system_admin':
        return {
          welcome: `Welcome, ${displayName}`,
          subtitle:
            'Monitor active scholarship review queues, financial disbursement batches, partner school compliance, and budget metrics.',
          tabs: [
            { id: 'all', label: 'All Operations', link: '/admin/dashboard' },
            { id: 'review', label: 'Scholarships Queue', link: '/admin/application-review' },
            { id: 'schools', label: 'Partner Schools', link: '/admin/partner-schools' },
            { id: 'distribution', label: 'School Aid Distribution', link: '/admin/school-aid-distribution' },
            { id: 'registry', label: 'Student Registry', link: '/admin/student-registry' },
            { id: 'analytics', label: 'Advanced Analytics', link: '/analytics' },
          ],
        };

      case 'student':
      default:
        return {
          welcome: firstName ? `${getGreetingPrefix()}, ${firstName}` : `${getGreetingPrefix()}`,
          subtitle:
            'Track your scholarship status, manage required documents, and stay updated on Quezon City educational grants.',
          tabs: [
            { id: 'applications', label: 'Application Status', link: '/dashboard' },
            { id: 'programs', label: 'Scholarship Programs', link: '/scholarships' },
            { id: 'documents', label: 'Document Vault', link: '/documents' },
            { id: 'registry', label: 'Digital Scholar ID', link: '/student/registry' },
          ],
        };
    }
  };

  const config = getRoleConfig();

  const handleTabClick = (tab: TabOption) => {
    setInternalActiveTab(tab.id);
    if (onTabChange) onTabChange(tab.id);
    if (tab.id === 'applications' && window.location.pathname === '/dashboard') {
      const el = document.getElementById('application-milestones');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (tab.link && tab.link !== window.location.pathname) {
      navigate(tab.link);
    }
  };

  return (
    <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0d1f3f] via-[#132b56] to-[#1b3c75] p-5 sm:p-7 text-white shadow-medium border border-white/10">
      {/* Subtle Official QC Seal Watermark */}
      <img
        src="/lgu_qc_seal.webp"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).src = '/lgu_qc_seal.png';
        }}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -bottom-10 h-48 w-48 sm:h-56 sm:w-56 object-contain opacity-[0.10] select-none"
      />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-blue-200">
          <img
            src="/logo-system.webp"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/logo-system.png';
            }}
            alt="GovServe"
            className="h-5 w-5 rounded-full bg-white p-0.5 shrink-0"
          />
          <span className="uppercase tracking-wider font-bold text-white/95">
            GovServe · EduScholar
          </span>
          <span className="text-white/40">•</span>
          <span>Quezon City QCYDO</span>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-blue-100 w-fit">
          <CalendarDays className="h-3.5 w-3.5 text-amber-300 shrink-0" />
          <span>{todayFormatted}</span>
        </div>
      </div>

      <div className="relative z-10 mt-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
          {config.welcome}
        </h1>
        <p className="mt-1.5 max-w-2xl text-xs sm:text-sm text-blue-100/85 leading-relaxed">
          {config.subtitle}
        </p>
      </div>

      {/* Responsive Quick Navigation Rail */}
      <div className="relative z-10 mt-5 -mx-1 flex items-center gap-2 overflow-x-auto no-scrollbar px-1 pb-0.5">
        {config.tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabClick(tab)}
              className={`shrink-0 inline-flex items-center rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer min-h-[38px] ${isSelected
                  ? 'bg-white text-[#0d1f3f] shadow-xs font-bold'
                  : 'bg-white/10 hover:bg-white/20 text-blue-100 border border-white/15'
                }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </section>
  );
};
