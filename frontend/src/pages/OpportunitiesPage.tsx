import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  Building2,
  Landmark,
  Heart,
  University,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import { getOpportunities } from '../api/opportunities';
import type { Opportunity } from '../types';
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
import { PageHeader } from '../components/student/ui/PageHeader';
import { EmptyState, LoadingState } from '../components/student/ui/StateFeedback';

const providerIcons = {
  Corporation: Building2,
  Government: Landmark,
  Foundation: Heart,
  University: University,
};

const categoryMap: Record<
  string,
  { label: string; variant: 'primary' | 'info' | 'warning' | 'success' }
> = {
  Scholarship: { label: 'Scholarship', variant: 'primary' },
  Bursary: { label: 'Bursary', variant: 'info' },
  Grant: { label: 'Grant', variant: 'success' },
};

const QC_OPPORTUNITIES: Opportunity[] = [
  {
    id: 'opp-01',
    title: 'Quezon City Tertiary Education Subsidy (QCTES)',
    provider_name: 'Quezon City Youth Development Office (QCYDO)',
    provider_type: 'Government',
    category: 'Scholarship',
    funding_type: 'Merit-Based',
    eligibility_badge: 'QC Resident, Enrolled College Student',
    deadline: '2026-09-30',
    description:
      'City-wide financial aid providing educational grants, book stipends, and connectivity subsidies.',
    amount: 25000,
    location: 'Quezon City',
    status: 'open',
  },
  {
    id: 'opp-02',
    title: 'Economic Scholarship (Need-Based Financial Assistance)',
    provider_name: 'Quezon City LGU & Social Services Development Dept',
    provider_type: 'Government',
    category: 'Bursary',
    funding_type: 'Need-Based',
    eligibility_badge: 'Indigency / Low Income Family, Enrolled in HEI',
    deadline: '2026-09-28',
    description:
      'Provides ₱5,000 tuition grant + ₱5,000 living stipend per semester (₱20,000 / school year) for qualified indigent and low-income students.',
    amount: 10000,
    location: 'Quezon City',
    status: 'open',
  },
  {
    id: 'opp-03',
    title: 'QC Tech Giants STEM Excellence Grant (QC-EXCEL)',
    provider_name: 'QC Science & Tech Innovation Council',
    provider_type: 'Foundation',
    category: 'Grant',
    funding_type: 'Merit-Based',
    eligibility_badge: 'GWA 1.75 or better, Priority STEM Degree',
    deadline: '2026-09-25',
    description:
      'Merit award for promising tech innovators, developers, and engineers studying in accredited QC universities.',
    amount: 50000,
    location: 'Quezon City',
    status: 'open',
  },
];

export const OpportunitiesPage: React.FC = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);

  const categories = ['All', 'Scholarship', 'Bursary', 'Grant'];

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await getOpportunities();
        const data = Array.isArray(res.data) ? res.data : [];
        if (mounted) setItems(data.length ? data : QC_OPPORTUNITIES);
      } catch {
        if (mounted) setItems(QC_OPPORTUNITIES);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const filtered = items.filter((o) => {
    const matchesSearch =
      (o.title ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (o.description ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (o.provider_name ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat = selectedCategory === 'All' || o.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const handleApplyRoute = () => {
    navigate('/scholar-prog-available');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Scholarship Discovery"
        title="Scholarship Opportunities"
        description="Explore city-funded and partner scholarships, bursaries, and educational grants."
        badge={
          <Badge variant="primary" size="sm">
            {loading ? 'Loading...' : `${filtered.length} Open`}
          </Badge>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/scholarships')}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            All QCSP Programs
          </Button>
        }
      />

      {/* Search & Filter Controls (Full Light + Dark Parity) */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by provider, program title, or keyword..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 pl-10 pr-4 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-blue-600 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer min-h-[38px] ${
                selectedCategory === cat
                  ? 'bg-primary border-primary text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading scholarship opportunities..." rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-6 w-6 text-blue-600" />}
          title="No Matching Opportunities"
          description="Try clearing your search or switching back to All categories."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('All');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((o) => {
            const ProviderIcon = providerIcons[o.provider_type] ?? Building2;
            const cat = categoryMap[o.category] ?? {
              label: o.category,
              variant: 'primary' as const,
            };
            return (
              <Card key={o.id} hoverEffect className="flex flex-col justify-between">
                <CardHeader className="space-y-2 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={cat.variant} size="sm">
                      {cat.label}
                    </Badge>
                    {o.status === 'closing_soon' && (
                      <Badge variant="warning" size="sm">
                        Closing Soon
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-base leading-snug">{o.title}</CardTitle>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <ProviderIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-medium truncate">{o.provider_name}</span>
                  </div>
                  <CardDescription className="line-clamp-2">{o.description}</CardDescription>
                </CardHeader>

                <CardContent className="space-y-3 pt-1">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/70 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Funding
                      </span>
                      <span className="font-heading font-extrabold text-base text-slate-900 dark:text-white">
                        {o.amount ? formatCurrency(o.amount) : 'Varies'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Deadline
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 mt-0.5">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        {o.deadline ? formatDate(o.deadline) : 'Rolling'}
                      </span>
                    </div>
                  </div>
                  {o.eligibility_badge && (
                    <div className="text-xs text-blue-900 dark:text-blue-200 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/70 rounded-xl px-3 py-2">
                      <span className="font-bold">Eligibility: </span>
                      {o.eligibility_badge}
                    </div>
                  )}
                </CardContent>

                <CardFooter className="pt-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setSelected(o)}
                    className="w-full"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  >
                    View Details & Apply
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {selected && (
        <Modal
          isOpen={!!selected}
          onClose={() => setSelected(null)}
          title={selected.title}
          description={`${selected.provider_name} · ${selected.category}`}
          maxWidth="lg"
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => setSelected(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  handleApplyRoute();
                  setSelected(null);
                }}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Start Application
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
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Provider Type</span>
                <span className="font-semibold text-slate-900 dark:text-white capitalize">
                  {selected.provider_type}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Funding</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {selected.amount ? formatCurrency(selected.amount) : 'Varies'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Deadline</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {selected.deadline ? formatDate(selected.deadline) : 'Rolling'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Location</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {selected.location ?? 'Quezon City'}
                </span>
              </div>
            </div>
            {selected.eligibility_badge && (
              <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-200/80 dark:border-blue-800/70 text-xs">
                <h4 className="font-bold text-blue-900 dark:text-blue-200 mb-1">
                  Eligibility
                </h4>
                <p className="text-blue-800 dark:text-blue-300">{selected.eligibility_badge}</p>
              </div>
            )}
            {selected.external_url && (
              <button
                type="button"
                onClick={() => setRedirectUrl(selected.external_url || null)}
                className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-semibold hover:underline text-xs cursor-pointer"
              >
                Visit provider website <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </Modal>
      )}

      {redirectUrl && (
        <Modal
          isOpen={!!redirectUrl}
          onClose={() => setRedirectUrl(null)}
          title="External Link Confirmation"
          description="You are about to open an external scholarship provider portal."
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => setRedirectUrl(null)}>
                Cancel
              </Button>
              <a
                href={redirectUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setRedirectUrl(null)}
              >
                <Button variant="primary" size="sm">
                  Open External Site
                </Button>
              </a>
            </>
          }
        >
          <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>Destination URL:</p>
            <p className="font-mono p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 break-all">
              {redirectUrl}
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default OpportunitiesPage;
