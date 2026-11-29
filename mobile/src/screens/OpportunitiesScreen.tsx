import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  GraduationCap,
  Briefcase,
  HandCoins,
  ExternalLink,
  CheckCircle2,
  Calendar,
  FileCheck2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getScholarships,
  getOpportunities,
  getBursaries,
  getWorkStudyJobs,
  getPortalSettings,
  createApplication,
  getMyApplications,
} from '../api/endpoints';
import type {
  ScholarshipProgram,
  ExternalOpportunity,
  BursaryItem,
  WorkStudyJob,
} from '../types';
import { formatCurrency, formatShortDate } from '../utils/sixStage';
import {
  MobileCard,
  StatusPill,
  BottomSheet,
  MobileButton,
  MobileLoading,
  MobileEmpty,
} from '../components/MobilePrimitives';

type Segment = 'scholarships' | 'opportunities' | 'bursaries' | 'workstudy';

export const OpportunitiesScreen: React.FC = () => {
  const navigate = useNavigate();
  const [segment, setSegment] = useState<Segment>('scholarships');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [isPortalOpen, setIsPortalOpen] = useState(true);
  const [hasActiveApp, setHasActiveApp] = useState(false);

  const [scholarships, setScholarships] = useState<ScholarshipProgram[]>([]);
  const [opportunities, setOpportunities] = useState<ExternalOpportunity[]>([]);
  const [bursaries, setBursaries] = useState<BursaryItem[]>([]);
  const [jobs, setJobs] = useState<WorkStudyJob[]>([]);

  const [selectedProgram, setSelectedProgram] = useState<ScholarshipProgram | null>(null);
  const [selectedOpp, setSelectedOpp] = useState<ExternalOpportunity | null>(null);
  const [selectedBursary, setSelectedBursary] = useState<BursaryItem | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const [sRes, oRes, bRes, wRes, pRes, aRes] = await Promise.allSettled([
          getScholarships(),
          getOpportunities(),
          getBursaries(),
          getWorkStudyJobs(),
          getPortalSettings(),
          getMyApplications(),
        ]);

        if (!mounted) return;
        if (sRes.status === 'fulfilled' && Array.isArray(sRes.value.data)) {
          setScholarships(sRes.value.data);
        }
        if (oRes.status === 'fulfilled' && Array.isArray(oRes.value.data)) {
          setOpportunities(oRes.value.data);
        }
        if (bRes.status === 'fulfilled' && Array.isArray(bRes.value.data)) {
          setBursaries(bRes.value.data);
        }
        if (wRes.status === 'fulfilled') {
          const raw = wRes.value.data as any;
          const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
          setJobs(list);
        }
        if (pRes.status === 'fulfilled' && pRes.value.data?.data) {
          setIsPortalOpen(pRes.value.data.data.isOpen !== false);
        }
        if (aRes.status === 'fulfilled' && Array.isArray(aRes.value.data)) {
          const active = aRes.value.data.some((a) => {
            const st = String(a.status || '').toLowerCase();
            return !st.includes('reject') && !st.includes('cancel');
          });
          setHasActiveApp(active);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const q = search.trim().toLowerCase();

  const filteredScholarships = useMemo(
    () =>
      scholarships.filter(
        (s) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          (s.category || s.category_title || '').toLowerCase().includes(q) ||
          (s.eligibility || '').toLowerCase().includes(q)
      ),
    [scholarships, q]
  );

  const filteredOpportunities = useMemo(
    () =>
      opportunities.filter(
        (o) =>
          !q ||
          o.title.toLowerCase().includes(q) ||
          o.provider_name.toLowerCase().includes(q)
      ),
    [opportunities, q]
  );

  const filteredBursaries = useMemo(
    () =>
      bursaries.filter(
        (b) => !q || b.title.toLowerCase().includes(q) || (b.type || '').toLowerCase().includes(q)
      ),
    [bursaries, q]
  );

  const filteredJobs = useMemo(
    () =>
      jobs.filter(
        (j) =>
          !q ||
          j.title.toLowerCase().includes(q) ||
          (j.department || '').toLowerCase().includes(q)
      ),
    [jobs, q]
  );

  const handleApplyProgram = async (prog: ScholarshipProgram) => {
    if (!isPortalOpen) {
      toast.error('Application intake is currently closed.');
      return;
    }
    if (hasActiveApp) {
      toast.warning('You already have an active scholarship application on file.');
      return;
    }
    setApplying(true);
    try {
      await createApplication({
        type: 'Scholarship',
        programId: prog.program_code || String(prog.id),
        programName: prog.title,
        title: prog.title,
        amount: prog.amount || 0,
      });
      toast.success(`Applied to ${prog.title}! Upload your requirements in Document Vault.`);
      setSelectedProgram(null);
      setHasActiveApp(true);
      navigate('/tracker');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not submit application.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="px-4 py-4 space-y-4">
      <div className="space-y-0.5">
        <h1 className="font-heading font-extrabold text-xl text-foreground">
          Opportunities &amp; Aid
        </h1>
        <p className="text-xs text-muted">
          Official QCYDO scholarships, bursaries, and campus work-study tracks.
        </p>
      </div>

      {/* Search Field */}
      <div className="relative">
        <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search programs, providers, or tracks..."
          className="w-full h-11 pl-10 pr-9 rounded-2xl border border-border bg-surface text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        {search && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearch('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Segmented Horizontal Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'scholarships', label: `QCYDO (${scholarships.length})` },
            { id: 'opportunities', label: `External (${opportunities.length})` },
            { id: 'bursaries', label: `Bursaries (${bursaries.length})` },
            { id: 'workstudy', label: `Work-Study (${jobs.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSegment(tab.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap min-h-[36px] transition-colors cursor-pointer ${
              segment === tab.id
                ? 'bg-primary text-white shadow-xs'
                : 'bg-surface border border-border text-muted'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <MobileLoading label="Loading available programs..." />
      ) : (
        <div className="space-y-3">
          {/* QCYDO Scholarships */}
          {segment === 'scholarships' &&
            (filteredScholarships.length === 0 ? (
              <MobileEmpty
                icon={<GraduationCap className="h-6 w-6" />}
                title="No programs matched"
                description="Try clearing your search or check back when the next intake opens."
              />
            ) : (
              filteredScholarships.map((prog) => (
                <MobileCard
                  key={prog.id}
                  onClick={() => setSelectedProgram(prog)}
                  className="p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      {prog.category || prog.category_title || 'QCSP Track'}
                    </span>
                    <StatusPill
                      label={prog.status || 'Open'}
                      tone={
                        String(prog.status).toLowerCase() === 'closed'
                          ? 'danger'
                          : String(prog.status).toLowerCase().includes('closing')
                          ? 'warning'
                          : 'success'
                      }
                    />
                  </div>
                  <h3 className="font-heading font-bold text-sm text-foreground leading-snug">
                    {prog.title}
                  </h3>
                  <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                    {prog.summary || prog.description || prog.eligibility}
                  </p>
                  <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {prog.amount ? formatCurrency(prog.amount) : prog.tuition_grant || 'Full / Partial Grant'}
                    </span>
                    <span className="text-[11px] text-muted inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {prog.deadline ? formatShortDate(prog.deadline) : 'Open Cycle'}
                    </span>
                  </div>
                </MobileCard>
              ))
            ))}

          {/* External Opportunities */}
          {segment === 'opportunities' &&
            (filteredOpportunities.length === 0 ? (
              <MobileEmpty
                icon={<ExternalLink className="h-6 w-6" />}
                title="No external opportunities"
                description="Partner scholarships and grants will appear here once published."
              />
            ) : (
              filteredOpportunities.map((opp) => (
                <MobileCard
                  key={opp.id}
                  onClick={() => setSelectedOpp(opp)}
                  className="p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary truncate">
                      {opp.provider_name}
                    </span>
                    <StatusPill label={opp.category} tone="info" />
                  </div>
                  <h3 className="font-heading font-bold text-sm text-foreground leading-snug">
                    {opp.title}
                  </h3>
                  {opp.description && (
                    <p className="text-xs text-muted line-clamp-2">{opp.description}</p>
                  )}
                  <div className="pt-1 flex items-center justify-between text-[11px] text-muted">
                    <span>{opp.eligibility_badge || opp.provider_type}</span>
                    {opp.deadline && <span>Due {formatShortDate(opp.deadline)}</span>}
                  </div>
                </MobileCard>
              ))
            ))}

          {/* Bursaries */}
          {segment === 'bursaries' &&
            (filteredBursaries.length === 0 ? (
              <MobileEmpty
                icon={<HandCoins className="h-6 w-6" />}
                title="No bursaries available"
                description="Need-based assistance and hardship relief programs appear here."
              />
            ) : (
              filteredBursaries.map((b) => (
                <MobileCard
                  key={b.id}
                  onClick={() => setSelectedBursary(b)}
                  className="p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      {b.type || 'Bursary'}
                    </span>
                    <StatusPill label={b.status || 'Open'} tone="success" />
                  </div>
                  <h3 className="font-heading font-bold text-sm text-foreground">{b.title}</h3>
                  {b.description && (
                    <p className="text-xs text-muted line-clamp-2">{b.description}</p>
                  )}
                  <div className="pt-1 flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(b.amount)}
                    </span>
                    {b.deadline && (
                      <span className="text-[11px] text-muted">
                        Due {formatShortDate(b.deadline)}
                      </span>
                    )}
                  </div>
                </MobileCard>
              ))
            ))}

          {/* Work-Study Jobs */}
          {segment === 'workstudy' &&
            (filteredJobs.length === 0 ? (
              <MobileEmpty
                icon={<Briefcase className="h-6 w-6" />}
                title="No work-study postings"
                description="Campus assistant roles will appear here when open."
              />
            ) : (
              filteredJobs.map((job) => (
                <MobileCard key={job.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary truncate">
                      {job.department}
                    </span>
                    <StatusPill
                      label={job.status || 'Open'}
                      tone={job.status === 'Open' ? 'success' : 'neutral'}
                    />
                  </div>
                  <h3 className="font-heading font-bold text-sm text-foreground">{job.title}</h3>
                  {job.description && (
                    <p className="text-xs text-muted line-clamp-2">{job.description}</p>
                  )}
                  <div className="pt-1.5 border-t border-border/60 flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(job.hourly_rate)}/hr
                    </span>
                    <span className="text-[11px] text-muted">
                      Max {job.max_hours_per_week || 20} hrs/wk
                    </span>
                  </div>
                </MobileCard>
              ))
            ))}
        </div>
      )}

      {/* Program Detail Bottom Sheet */}
      <BottomSheet
        open={Boolean(selectedProgram)}
        onClose={() => setSelectedProgram(null)}
        title={selectedProgram?.title || ''}
        subtitle={selectedProgram?.category || selectedProgram?.category_title}
      >
        {selectedProgram && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-background border border-border">
                <span className="text-[10px] uppercase font-bold text-muted block">Grant Value</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm block mt-0.5">
                  {selectedProgram.amount
                    ? formatCurrency(selectedProgram.amount)
                    : selectedProgram.tuition_grant || 'See guidelines'}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-background border border-border">
                <span className="text-[10px] uppercase font-bold text-muted block">Deadline</span>
                <span className="font-bold text-foreground text-sm block mt-0.5">
                  {selectedProgram.deadline ? formatShortDate(selectedProgram.deadline) : 'Open Cycle'}
                </span>
              </div>
            </div>

            {(selectedProgram.summary || selectedProgram.description) && (
              <p className="text-xs text-muted leading-relaxed">
                {selectedProgram.summary || selectedProgram.description}
              </p>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" /> Eligibility Criteria
              </p>
              {Array.isArray(selectedProgram.qualifications) &&
              selectedProgram.qualifications.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-muted list-disc pl-4">
                  {selectedProgram.qualifications.map((qItem, i) => (
                    <li key={i}>{qItem}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">
                  {selectedProgram.eligibility || 'Quezon City resident currently enrolled in an accredited school.'}
                </p>
              )}
            </div>

            {Array.isArray(selectedProgram.required_documents) &&
              selectedProgram.required_documents.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <FileCheck2 className="h-4 w-4 text-primary" /> Required Documents
                  </p>
                  <ul className="space-y-1.5 text-xs text-muted list-disc pl-4">
                    {selectedProgram.required_documents.map((doc, idx) => (
                      <li key={idx}>
                        {typeof doc === 'string' ? doc : doc.label || doc.name || 'Supporting Document'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            <div className="pt-2 space-y-2">
              <MobileButton
                size="lg"
                className="w-full"
                loading={applying}
                disabled={
                  !isPortalOpen ||
                  hasActiveApp ||
                  String(selectedProgram.status).toLowerCase() === 'closed'
                }
                onClick={() => handleApplyProgram(selectedProgram)}
              >
                {hasActiveApp
                  ? 'Active Application on File'
                  : !isPortalOpen
                  ? 'Portal Intake Closed'
                  : 'Submit Application'}
              </MobileButton>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* External Opportunity Detail Sheet */}
      <BottomSheet
        open={Boolean(selectedOpp)}
        onClose={() => setSelectedOpp(null)}
        title={selectedOpp?.title || ''}
        subtitle={selectedOpp?.provider_name}
      >
        {selectedOpp && (
          <div className="space-y-4">
            <p className="text-xs text-muted leading-relaxed">
              {selectedOpp.description || 'External partner scholarship opportunity.'}
            </p>
            {selectedOpp.external_url && (
              <a
                href={selectedOpp.external_url}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
              >
                <MobileButton size="lg" className="w-full">
                  <span>Open Partner Portal</span>
                  <ExternalLink className="h-4 w-4" />
                </MobileButton>
              </a>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Bursary Detail Sheet */}
      <BottomSheet
        open={Boolean(selectedBursary)}
        onClose={() => setSelectedBursary(null)}
        title={selectedBursary?.title || ''}
        subtitle={selectedBursary?.type}
      >
        {selectedBursary && (
          <div className="space-y-4 text-xs">
            <p className="font-bold text-base text-emerald-600 dark:text-emerald-400">
              {formatCurrency(selectedBursary.amount)}
            </p>
            {selectedBursary.description && (
              <p className="text-muted leading-relaxed">{selectedBursary.description}</p>
            )}
            {selectedBursary.eligibility && (
              <div className="p-3 rounded-xl bg-background border border-border">
                <p className="font-bold text-foreground mb-1">Eligibility</p>
                <p className="text-muted">{selectedBursary.eligibility}</p>
              </div>
            )}
            <MobileButton
              size="md"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setSelectedBursary(null);
                navigate('/vault');
              }}
            >
              Prepare Requirements in Vault
            </MobileButton>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
