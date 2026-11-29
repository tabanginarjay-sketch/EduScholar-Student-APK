import React, { useState, useEffect } from 'react';
import { Search, ArrowRight, WalletCards, Coins, Calendar } from 'lucide-react';
import { getBursaries } from '../api/scholarships';
import { getOpportunities } from '../api/opportunities';
import type { Bursary } from '../types';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, formatDate } from '../utils/cn';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/student/ui/PageHeader';
import { EmptyState, LoadingState } from '../components/student/ui/StateFeedback';

const QC_BURSARIES: Bursary[] = [
  {
    id: 'bur-01',
    title: 'Quezon City Special Higher Education Emergency Aid (SHEA)',
    type: 'Emergency Assistance',
    amount: 20000,
    deadline: '2026-11-30',
    eligibility: 'Quezon City resident student with documented urgent financial or medical crisis',
    funds_available: 120,
    description:
      'City emergency support for continuous collegiate enrollment during unforeseen family emergencies or financial hardship.',
    status: 'Open',
  },
  {
    id: 'bur-02',
    title: 'Tertiary Student Connectivity & Academic Device Subsidy',
    type: 'Equity & Access',
    amount: 15000,
    deadline: '2026-10-15',
    eligibility: 'Enrolled college student, household income below priority threshold',
    funds_available: 250,
    description:
      'Direct allowance for educational technology, laptops, textbooks, and digital connectivity supplies.',
    status: 'Open',
  },
  {
    id: 'bur-03',
    title: 'Quezon City Youth Calamity & Displacement Relief',
    amount: 10000,
    type: 'Emergency Assistance',
    deadline: '2026-12-31',
    eligibility: 'Bona fide QC resident affected by local calamity, flood, or fire emergency',
    funds_available: 85,
    description: 'Rapid relief stipend provided through the Quezon City Crisis Relief Desk.',
    status: 'Open',
  },
];

export const BursariesPage: React.FC = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<Bursary[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'equity' | 'hardship' | 'emergency'>('all');
  const [selected, setSelected] = useState<Bursary | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const [bursariesRes, oppRes] = await Promise.all([
          getBursaries(),
          getOpportunities({ category: 'Bursary' }),
        ]);
        const bData: any[] = Array.isArray(bursariesRes.data) ? bursariesRes.data : [];
        const oppData: any[] = Array.isArray(oppRes.data) ? oppRes.data : [];

        const combined: Bursary[] = [
          ...oppData.map((o) => ({
            id: o.id ?? `bur-opp-${Math.random()}`,
            title: o.title ?? 'Bursary Opportunity',
            type: o.funding_type ?? 'Provider Bursary',
            amount: o.amount ?? 0,
            deadline: o.deadline,
            eligibility: o.eligibility_badge ?? 'See description',
            description: o.description,
            status:
              o.status === 'closed'
                ? 'Closed'
                : o.status === 'closing_soon'
                  ? 'Closing Soon'
                  : 'Open',
          })),
          ...bData.map((b) => ({
            id: b.id ?? `bur-${Math.random()}`,
            title: b.title,
            type: b.type ?? 'General Bursary',
            amount: b.amount ?? 0,
            deadline: b.deadline,
            eligibility: b.eligibility,
            funds_available: b.funds_available,
            description: b.description,
            status: b.status ?? 'Open',
          })),
        ];
        if (mounted) setItems(combined.length ? combined : QC_BURSARIES);
      } catch {
        if (mounted) setItems(QC_BURSARIES);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const filtered = items.filter((b) => {
    const matchesSearch =
      b.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (b.description ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (b.type ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const typeLower = (b.type ?? '').toLowerCase();
    let matchesTab = true;
    if (activeTab === 'equity') {
      matchesTab =
        typeLower.includes('equity') ||
        typeLower.includes('federal') ||
        typeLower.includes('national');
    } else if (activeTab === 'hardship') {
      matchesTab =
        typeLower.includes('hardship') ||
        typeLower.includes('regional') ||
        typeLower.includes('institutional') ||
        typeLower.includes('support') ||
        typeLower.includes('general') ||
        typeLower.includes('provider');
    } else if (activeTab === 'emergency') {
      matchesTab =
        typeLower.includes('emergency') ||
        typeLower.includes('crisis') ||
        typeLower.includes('aid') ||
        typeLower.includes('instant');
    }
    return matchesSearch && matchesTab;
  });

  const handleProceedToApplication = () => {
    setSelected(null);
    navigate('/scholar-prog-available');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Need-Based Financial Aid"
        title="Bursaries & Emergency Aid"
        description="Targeted financial assistance supporting Quezon City students facing hardship, connectivity gaps, or unexpected emergencies."
        badge={
          <Badge variant="info" size="sm">
            {filtered.length} Available
          </Badge>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/work-study')}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            Work-Study
          </Button>
        }
      />

      {/* Responsive Search + Filter Rail (Safe at 360px) */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search bursaries, emergency relief, device subsidy..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 pl-10 pr-4 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-blue-600 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'all', label: 'All Aid' },
            { id: 'emergency', label: 'Emergency Aid' },
            { id: 'equity', label: 'Equity & Device' },
            { id: 'hardship', label: 'Hardship Funds' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer min-h-[38px] ${
                activeTab === tab.id
                  ? 'bg-primary border-primary text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading bursary programs..." rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<WalletCards className="h-6 w-6 text-blue-600" />}
          title="No Matching Bursaries"
          description="Try switching to All Aid or clearing your search keyword."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveTab('all');
                setSearchTerm('');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((b) => (
            <Card key={b.id} hoverEffect className="flex flex-col justify-between">
              <CardHeader className="space-y-2 pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={b.status === 'Closing Soon' ? 'warning' : 'success'} size="sm">
                    {b.status}
                  </Badge>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {b.type}
                  </span>
                </div>
                <CardTitle className="text-base leading-snug">{b.title}</CardTitle>
                <CardDescription className="line-clamp-2">{b.description}</CardDescription>
              </CardHeader>

              <CardContent className="space-y-3 pt-1">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-heading font-extrabold text-base text-slate-900 dark:text-white">
                      {formatCurrency(b.amount)}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    <Calendar className="h-3 w-3" />
                    {b.deadline ? formatDate(b.deadline) : 'Rolling'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                  <strong className="text-slate-800 dark:text-slate-100">Eligibility: </strong>
                  {b.eligibility}
                </p>
              </CardContent>

              <CardFooter className="pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelected(b)}
                  className="w-full"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  View Requirements & Apply
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {selected && (
        <Modal
          isOpen={!!selected}
          onClose={() => setSelected(null)}
          title={selected.title}
          description={`${selected.type} · ${formatCurrency(selected.amount)}`}
          maxWidth="lg"
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => setSelected(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleProceedToApplication}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Proceed to QCSP Catalog
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-xs sm:text-sm">
            <div>
              <h4 className="font-bold text-slate-900 dark:text-white mb-1">Overview</h4>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {selected.description}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Award Value</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {formatCurrency(selected.amount)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Deadline</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {selected.deadline ? formatDate(selected.deadline) : 'Rolling'}
                </span>
              </div>
            </div>
            <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-200/80 dark:border-blue-800/70 text-xs">
              <h4 className="font-bold text-blue-900 dark:text-blue-200 mb-1">
                Eligibility Criteria
              </h4>
              <p className="text-blue-800 dark:text-blue-300 leading-relaxed">
                {selected.eligibility}
              </p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default BursariesPage;
