import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  X,
  GraduationCap,
  Briefcase,
  HandCoins,
  Globe,
  Clock,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  FolderLock,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  getScholarships,
  getOpportunities,
  getBursaries,
  getWorkStudyJobs,
  getPortalSettings,
  getMyApplications,
  getMyDocuments,
  createApplication,
} from '../api/endpoints';
import type {
  ScholarshipProgram,
  ExternalOpportunity,
  BursaryItem,
  WorkStudyJob,
} from '../types';
import { formatCurrency, formatShortDate, daysUntil } from '../utils/sixStage';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { buildCacheKey, readScreenCache, writeScreenCache } from '../utils/screenCache';
import {
  QC_DISTRICTS_CATALOG,
  findOfficialQcBarangay,
  findOfficialQcSchool,
} from '../data/qcDirectory';
import {
  QcSchoolPickerField,
  QcBarangayPickerField,
} from '../components/QcLocationPickers';
import {
  SubScreenHeader,
  MobileCard,
  StatusPill,
  BottomSheet,
  MobileButton,
  MobileLoading,
  MobileEmpty,
} from '../components/MobilePrimitives';
import {
  PullToRefresh,
  StaggerList,
  StaggerItem,
  SPRING_SNAPPY,
} from '../components/MotionPrimitives';
import { ProgramMotionBanner } from '../components/ProgramMotionBanner';

type Segment = 'scholarships' | 'opportunities' | 'bursaries' | 'workstudy';

function getProgramBanner(prog: ScholarshipProgram): string {
  const hay = `${prog.category || ''} ${prog.category_title || ''} ${prog.level || ''} ${prog.title}`.toLowerCase();
  if (hay.includes('shs') || hay.includes('senior high') || hay.includes('stem') || hay.includes('specialized')) {
    return '/media/program-shs.jpg';
  }
  if (hay.includes('economic') || hay.includes('athletic') || hay.includes('leader')) {
    return '/media/hero-campus.jpg';
  }
  return '/media/program-tertiary.jpg';
}

function checkProgramMatch(prog: ScholarshipProgram, gpa?: number | null): { matched: boolean; reason: string } {
  const elig = `${prog.eligibility || ''} ${(prog.qualifications || []).join(' ')}`.toLowerCase();
  if (gpa == null) return { matched: false, reason: 'Add GWA in Profile for auto-match' };
  const gwaLimitMatch = elig.match(/(\d\.\d{1,2})/);
  if (gwaLimitMatch) {
    const req = parseFloat(gwaLimitMatch[1]);
    if (req <= 3.0 && gpa <= req) {
      return { matched: true, reason: `Matches your ${gpa.toFixed(2)} GWA` };
    }
    if (req <= 3.0 && gpa > req) {
      return { matched: false, reason: `Requires GWA <= ${req.toFixed(2)}` };
    }
  }
  return { matched: true, reason: 'Open to QC scholars' };
}

export const OpportunitiesScreen: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const initialTabParam = searchParams.get('tab');
  const [segment, setSegment] = useState<Segment>(() =>
    initialTabParam === 'bursaries' ||
    initialTabParam === 'workstudy' ||
    initialTabParam === 'opportunities' ||
    initialTabParam === 'scholarships'
      ? initialTabParam
      : 'scholarships'
  );

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'bursaries' || t === 'workstudy' || t === 'opportunities' || t === 'scholarships') {
      setSegment(t);
    }
  }, [searchParams]);
  const oppCacheKey = useMemo(() => buildCacheKey('opportunities', user?.id), [user?.id]);
  const cachedOpp = useMemo(
    () =>
      readScreenCache<{
        scholarships: ScholarshipProgram[];
        opportunities: ExternalOpportunity[];
        bursaries: BursaryItem[];
        jobs: WorkStudyJob[];
        isPortalOpen: boolean;
        hasActiveApp: boolean;
        vaultCount: number;
      }>(oppCacheKey),
    [oppCacheKey]
  );

  const [search, setSearch] = useState('');
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [loading, setLoading] = useState(!cachedOpp);
  const [isPortalOpen, setIsPortalOpen] = useState(() => cachedOpp?.isPortalOpen ?? true);
  const [hasActiveApp, setHasActiveApp] = useState(() => cachedOpp?.hasActiveApp ?? false);
  const [vaultCount, setVaultCount] = useState(() => cachedOpp?.vaultCount ?? 0);

  const [scholarships, setScholarships] = useState<ScholarshipProgram[]>(
    () => cachedOpp?.scholarships || []
  );
  const [opportunities, setOpportunities] = useState<ExternalOpportunity[]>(
    () => cachedOpp?.opportunities || []
  );
  const [bursaries, setBursaries] = useState<BursaryItem[]>(() => cachedOpp?.bursaries || []);
  const [jobs, setJobs] = useState<WorkStudyJob[]>(() => cachedOpp?.jobs || []);

  const [selectedProgram, setSelectedProgram] = useState<ScholarshipProgram | null>(null);
  const [selectedOpp, setSelectedOpp] = useState<ExternalOpportunity | null>(null);
  const [selectedBursary, setSelectedBursary] = useState<BursaryItem | null>(null);

  const [applyWizardProg, setApplyWizardProg] = useState<ScholarshipProgram | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [school, setSchool] = useState(user?.department || '');
  const [course, setCourse] = useState(user?.major || '');
  const [studentId, setStudentId] = useState(user?.student_id || user?.studentId || '');
  const [gpa, setGpa] = useState(user?.gpa != null ? String(user.gpa) : '');
  const [mobile, setMobile] = useState(user?.phone || '');
  const [barangay, setBarangay] = useState(user?.barangay || '');
  const [district, setDistrict] = useState(user?.district || 'District 1');
  const [applying, setApplying] = useState(false);

  const load = useCallback(async () => {
    if (!readScreenCache(oppCacheKey)) setLoading(true);
    try {
      const [sRes, oRes, bRes, wRes, pRes, aRes, dRes] = await Promise.allSettled([
        getScholarships(),
        getOpportunities(),
        getBursaries(),
        getWorkStudyJobs(),
        getPortalSettings(),
        getMyApplications(),
        getMyDocuments({ summary: true }),
      ]);

      const prev = readScreenCache<any>(oppCacheKey);
      let nextSch = prev?.scholarships || [];
      let nextOpp = prev?.opportunities || [];
      let nextBur = prev?.bursaries || [];
      let nextJobs = prev?.jobs || [];
      let nextOpen = prev?.isPortalOpen ?? true;
      let nextActive = prev?.hasActiveApp ?? false;
      let nextVault = prev?.vaultCount ?? 0;

      if (sRes.status === 'fulfilled' && Array.isArray(sRes.value.data)) {
        nextSch = sRes.value.data;
        setScholarships(nextSch);
      }
      if (oRes.status === 'fulfilled' && Array.isArray(oRes.value.data)) {
        nextOpp = oRes.value.data;
        setOpportunities(nextOpp);
      }
      if (bRes.status === 'fulfilled' && Array.isArray(bRes.value.data)) {
        nextBur = bRes.value.data;
        setBursaries(nextBur);
      }
      if (wRes.status === 'fulfilled') {
        const raw = wRes.value.data as any;
        nextJobs = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        setJobs(nextJobs);
      }
      if (pRes.status === 'fulfilled' && pRes.value.data?.data) {
        nextOpen = pRes.value.data.data.isOpen !== false;
        setIsPortalOpen(nextOpen);
      }
      if (aRes.status === 'fulfilled' && Array.isArray(aRes.value.data)) {
        nextActive = aRes.value.data.some((a) => {
          const st = String(a.status || '').toLowerCase();
          return !st.includes('reject') && !st.includes('cancel');
        });
        setHasActiveApp(nextActive);
      }
      if (dRes.status === 'fulfilled' && Array.isArray(dRes.value.data)) {
        nextVault = dRes.value.data.filter((d: any) => d.status !== 'rejected').length;
        setVaultCount(nextVault);
      }

      if (sRes.status === 'fulfilled' || oRes.status === 'fulfilled') {
        writeScreenCache(oppCacheKey, {
          scholarships: nextSch,
          opportunities: nextOpp,
          bursaries: nextBur,
          jobs: nextJobs,
          isPortalOpen: nextOpen,
          hasActiveApp: nextActive,
          vaultCount: nextVault,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [oppCacheKey]);

  useEffect(() => {
    load();
  }, [load]);

  const q = search.trim().toLowerCase();

  const filteredScholarships = useMemo(
    () =>
      scholarships.filter((s) => {
        const matchesSearch =
          !q ||
          s.title.toLowerCase().includes(q) ||
          (s.category || s.category_title || '').toLowerCase().includes(q) ||
          (s.eligibility || '').toLowerCase().includes(q);
        if (!matchesSearch) return false;
        if (onlyMatched) return checkProgramMatch(s, user?.gpa).matched;
        return true;
      }),
    [scholarships, q, onlyMatched, user?.gpa]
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

  const startWizard = (prog: ScholarshipProgram) => {
    if (!isPortalOpen) {
      toast.error('Application intake is currently closed.');
      return;
    }
    if (hasActiveApp) {
      toast.warning('You already have an active scholarship application on file.');
      return;
    }
    setSelectedProgram(null);
    setApplyWizardProg(prog);
    setWizardStep(1);
  };

  const handleSubmitWizard = async () => {
    if (!applyWizardProg) return;
    if (!school.trim() || !barangay.trim()) {
      toast.error('Please fill in your school and Quezon City barangay.');
      setWizardStep(1);
      return;
    }
    setApplying(true);
    try {
      await createApplication({
        type: 'Scholarship',
        programId: applyWizardProg.program_code || String(applyWizardProg.id),
        programName: applyWizardProg.title,
        title: applyWizardProg.title,
        amount: applyWizardProg.amount || 0,
        district,
        barangay: barangay.trim(),
        formData: {
          school: school.trim(),
          course: course.trim(),
          studentId: studentId.trim(),
          gpa: gpa ? Number(gpa) : undefined,
          // The backend checks program eligibility against formData.gwa.
          gwa: gpa ? Number(gpa) : undefined,
          mobileNumber: mobile.trim(),
          barangay: barangay.trim(),
          district,
          city: 'Quezon City',
        },
      });
      toast.success(`Applied to ${applyWizardProg.title}!`);
      setApplyWizardProg(null);
      setHasActiveApp(true);
      navigate('/tracker');
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not submit your application right now.'));
    } finally {
      setApplying(false);
    }
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/home', { replace: true });
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Programs & Aid"
        subtitle="Official QCYDO scholarships, bursaries & work-study"
        variant="navy"
        onBack={handleBack}
        rightSlot={
          <StatusPill
            label={isPortalOpen ? 'Intake Open' : 'Closed'}
            tone={isPortalOpen ? 'success' : 'danger'}
            dot
          />
        }
      />

      <PullToRefresh onRefresh={load}>
        <div className="px-4 py-3.5 space-y-4">

        {/* Search Field */}
        <div className="relative">
          <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search scholarships, grants, or schools..."
            className="w-full h-11.5 pl-10 pr-9 rounded-2xl glass-surface text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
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

        {/* Spring-Animated Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'scholarships', label: `QCYDO (${scholarships.length})` },
              { id: 'opportunities', label: `External (${opportunities.length})` },
              { id: 'bursaries', label: `Bursaries (${bursaries.length})` },
              { id: 'workstudy', label: `Work-Study (${jobs.length})` },
            ] as const
          ).map((tab) => {
            const active = segment === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSegment(tab.id)}
                className={`relative px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap min-h-[36px] transition-colors cursor-pointer ${
                  active ? 'text-white' : 'glass-tile text-muted hover:text-foreground'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="programsSegmentPill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full glass-pill-blue"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Smart Eligibility Matcher Toggle */}
        {segment === 'scholarships' && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl glass-surface">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-primary shrink-0" />
              <p className="text-xs font-bold text-foreground truncate">
                {user?.gpa != null
                  ? `Smart Match (GWA ${Number(user.gpa).toFixed(2)})`
                  : 'Smart Eligibility Match'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOnlyMatched((v) => !v)}
              className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                onlyMatched
                  ? 'glass-pill-blue text-white'
                  : 'glass-tile text-[#1D4ED8] dark:text-sky-200'
              }`}
            >
              {onlyMatched ? 'Showing Matches' : 'Filter Matches'}
            </button>
          </div>
        )}

        {loading ? (
          <MobileLoading label="Loading available programs..." cards={3} />
        ) : (
          <StaggerList key={segment} className="space-y-3.5">
            {/* QCYDO SCHOLARSHIPS WITH PHOTO BANNERS */}
            {segment === 'scholarships' &&
              (filteredScholarships.length === 0 ? (
                <MobileEmpty
                  icon={<GraduationCap className="h-7 w-7" />}
                  title="No Matching Programs"
                  description="Try clearing your search or turning off the Smart Match filter."
                />
              ) : (
                filteredScholarships.map((prog) => {
                  const match = checkProgramMatch(prog, user?.gpa);
                  const deadline = daysUntil(prog.deadline);
                  const banner = getProgramBanner(prog);
                  return (
                    <StaggerItem key={prog.id}>
                      <MobileCard
                        onClick={() => setSelectedProgram(prog)}
                        className="overflow-hidden"
                      >
                        {/* Real Looping Muted H.264 MP4 Background Video */}
                        <ProgramMotionBanner
                          code={prog.program_code}
                          title={prog.title}
                          description={`${prog.summary || ''} ${prog.eligibility || ''} ${(prog.qualifications || []).join(' ')}`}
                          category={prog.category_title || prog.category}
                          level={prog.level}
                          fallbackBanner={banner}
                          heightClass="h-36"
                          topLeftSlot={
                            match.matched ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600/95 text-white text-[10px] font-extrabold shadow-xs">
                                <Sparkles className="h-2.5 w-2.5" /> Best Match
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-[#09162F]/86 text-blue-100 text-[10px] font-bold">
                                {prog.category_title || prog.category || 'QCYDO Track'}
                              </span>
                            )
                          }
                          topRightSlot={
                            deadline ? (
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                                  deadline.urgent
                                    ? 'bg-rose-600/95 text-white'
                                    : 'bg-white/95 text-navy'
                                }`}
                              >
                                {deadline.label}
                              </span>
                            ) : null
                          }
                          bottomLeftSlot={
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 truncate block">
                              {prog.level || prog.category_title || 'Quezon City Scholarship'}
                            </span>
                          }
                          bottomRightSlot={
                            <span className="font-heading font-extrabold text-sm text-emerald-300 tabular-nums shrink-0">
                              {prog.amount ? formatCurrency(prog.amount) : prog.tuition_grant || 'Full Grant'}
                            </span>
                          }
                        />

                        <div className="p-4 space-y-2.5">
                          <h3 className="font-heading font-extrabold text-[15px] text-foreground leading-snug">
                            {prog.title}
                          </h3>
                          {prog.summary && (
                            <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                              {prog.summary}
                            </p>
                          )}
                          <div className="pt-2 border-t border-border/70 flex items-center justify-between text-xs">
                            <span className="text-muted font-medium truncate">
                              {prog.slots ? `${prog.slots} slots open` : 'QCYDO Official Track'}
                            </span>
                            <span className="font-extrabold text-primary inline-flex items-center gap-0.5 shrink-0">
                              View &amp; Apply <ChevronRight className="h-4 w-4" />
                            </span>
                          </div>
                        </div>
                      </MobileCard>
                    </StaggerItem>
                  );
                })
              ))}

            {/* EXTERNAL OPPORTUNITIES */}
            {segment === 'opportunities' &&
              (filteredOpportunities.length === 0 ? (
                <MobileEmpty
                  icon={<Globe className="h-7 w-7" />}
                  title="No External Grants Listed"
                  description="Partner foundation and national scholarship listings will appear here."
                />
              ) : (
                filteredOpportunities.map((opp) => (
                  <StaggerItem key={opp.id}>
                    <MobileCard
                      onClick={() => setSelectedOpp(opp)}
                      className="overflow-hidden"
                    >
                      <ProgramMotionBanner
                        title={opp.title}
                        description={opp.description}
                        category={opp.category}
                        provider={opp.provider_name}
                        heightClass="h-30"
                        bottomLeftSlot={
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 truncate block">
                            {opp.provider_name}
                          </span>
                        }
                      />
                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-heading font-extrabold text-[15px] text-foreground leading-snug">
                            {opp.title}
                          </h3>
                          <StatusPill label={opp.category || 'Grant'} tone="info" />
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="font-extrabold text-[#1D4ED8] dark:text-sky-300 tabular-nums">
                            {opp.amount ? formatCurrency(opp.amount) : opp.funding_type || 'Scholarship'}
                          </span>
                          <span className="text-muted inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" /> {formatShortDate(opp.deadline)}
                          </span>
                        </div>
                      </div>
                    </MobileCard>
                  </StaggerItem>
                ))
              ))}

            {/* BURSARIES */}
            {segment === 'bursaries' &&
              (filteredBursaries.length === 0 ? (
                <MobileEmpty
                  icon={<HandCoins className="h-7 w-7" />}
                  title="No Active Bursaries"
                  description="Emergency financial relief and special aid grants will be listed here."
                />
              ) : (
                filteredBursaries.map((b) => (
                  <StaggerItem key={b.id}>
                    <MobileCard
                      onClick={() => setSelectedBursary(b)}
                      className="overflow-hidden"
                    >
                      <ProgramMotionBanner
                        title={b.title}
                        description={`${b.description || ''} ${b.eligibility || ''}`}
                        category={b.type}
                        heightClass="h-30"
                        bottomLeftSlot={
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 truncate block">
                            {b.type || 'Emergency Aid'}
                          </span>
                        }
                      />
                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-heading font-extrabold text-[15px] text-foreground leading-snug">
                            {b.title}
                          </h3>
                          <StatusPill label={b.status || 'Open'} tone="success" />
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="font-extrabold text-[#1D4ED8] dark:text-sky-300 tabular-nums">
                            {formatCurrency(b.amount)}
                          </span>
                          <span className="text-muted">Due {formatShortDate(b.deadline)}</span>
                        </div>
                      </div>
                    </MobileCard>
                  </StaggerItem>
                ))
              ))}

            {/* WORK STUDY */}
            {segment === 'workstudy' &&
              (filteredJobs.length === 0 ? (
                <MobileEmpty
                  icon={<Briefcase className="h-7 w-7" />}
                  title="No Open Work-Study Roles"
                  description="On-campus and Quezon City LGU student assistant positions will appear here."
                />
              ) : (
                filteredJobs.map((job) => (
                  <StaggerItem key={job.id}>
                    <MobileCard className="overflow-hidden">
                      <ProgramMotionBanner
                        code={job.job_code}
                        title={job.title}
                        description={`${job.description || ''} ${job.department || ''} work-study`}
                        category="work-study"
                        heightClass="h-28"
                        bottomLeftSlot={
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 truncate block">
                            {job.department}
                          </span>
                        }
                      />
                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-heading font-extrabold text-[15px] text-foreground">
                            {job.title}
                          </h3>
                          <StatusPill label={`${formatCurrency(job.hourly_rate)}/hr`} tone="success" />
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>{job.location || 'Quezon City Hall / Partner Campus'}</span>
                          <span>{job.max_hours_per_week || 15} hrs/wk</span>
                        </div>
                      </div>
                    </MobileCard>
                  </StaggerItem>
                ))
              ))}
          </StaggerList>
        )}

        {/* Program Details Bottom Sheet */}
        <BottomSheet
          open={Boolean(selectedProgram)}
          onClose={() => setSelectedProgram(null)}
          title={selectedProgram?.title || 'Program Details'}
          subtitle={selectedProgram?.category_title || selectedProgram?.level}
        >
          {selectedProgram && (
            <div className="space-y-4">
              <div className="rounded-2xl overflow-hidden">
                <ProgramMotionBanner
                  code={selectedProgram.program_code}
                  title={selectedProgram.title}
                  description={`${selectedProgram.summary || ''} ${selectedProgram.eligibility || ''}`}
                  category={selectedProgram.category_title || selectedProgram.category}
                  level={selectedProgram.level}
                  fallbackBanner={getProgramBanner(selectedProgram)}
                  heightClass="h-36"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-background border border-border/70">
                  <p className="text-[10px] font-bold uppercase text-muted">Grant Amount</p>
                  <p className="font-heading font-extrabold text-base text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                    {formatCurrency(selectedProgram.amount)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-background border border-border/70">
                  <p className="text-[10px] font-bold uppercase text-muted">Deadline</p>
                  <p className="font-heading font-extrabold text-sm text-foreground mt-0.5">
                    {formatShortDate(selectedProgram.deadline)}
                  </p>
                </div>
              </div>

              {selectedProgram.eligibility && (
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-foreground">Eligibility</p>
                  <p className="text-xs text-muted leading-relaxed">{selectedProgram.eligibility}</p>
                </div>
              )}

              {Array.isArray(selectedProgram.qualifications) &&
                selectedProgram.qualifications.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-extrabold text-foreground">Qualifications</p>
                    <div className="space-y-1.5">
                      {selectedProgram.qualifications.map((item) => (
                        <div key={item} className="flex items-start gap-2 text-xs text-muted">
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {Array.isArray(selectedProgram.required_documents) &&
                selectedProgram.required_documents.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-extrabold text-foreground">Required Documents</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProgram.required_documents.map((doc, i) => {
                        const label =
                          typeof doc === 'string' ? doc : doc.label || doc.name || 'Document';
                        return (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-xl bg-background border border-border text-[11px] font-semibold text-foreground"
                          >
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

              <MobileButton
                size="lg"
                className="w-full"
                disabled={!isPortalOpen || hasActiveApp}
                onClick={() => startWizard(selectedProgram)}
              >
                {hasActiveApp
                  ? 'Active Application Already On File'
                  : !isPortalOpen
                  ? 'Application Portal Closed'
                  : 'Start Guided Application'}
                {!hasActiveApp && isPortalOpen && <ArrowRight className="h-4 w-4" />}
              </MobileButton>
            </div>
          )}
        </BottomSheet>

        {/* Guided 2-Step Mobile Application Wizard Sheet */}
        <BottomSheet
          open={Boolean(applyWizardProg)}
          onClose={() => setApplyWizardProg(null)}
          title={applyWizardProg?.title || 'Apply for Scholarship'}
          subtitle={`Step ${wizardStep} of 2 • ${
            wizardStep === 1 ? 'Confirm Student & Residency Details' : 'Readiness Check & Submit'
          }`}
        >
          {applyWizardProg && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <div className="h-1.5 rounded-full bg-primary" />
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    wizardStep === 2 ? 'bg-primary' : 'bg-surface-2'
                  }`}
                />
              </div>

              {wizardStep === 1 ? (
                <div className="space-y-3">
                  <QcSchoolPickerField
                    value={school}
                    onChange={(schoolName) => setSchool(schoolName)}
                    label="School / University (Quezon City)"
                    required
                    compact
                    testId="apply-qc-school-picker"
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs font-bold text-foreground block mb-1">
                        Course / Track
                      </label>
                      <input
                        type="text"
                        value={course}
                        onChange={(e) => setCourse(e.target.value)}
                        placeholder="BSIT / STEM"
                        className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-foreground block mb-1">
                        Latest GWA
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={gpa}
                        onChange={(e) => setGpa(e.target.value)}
                        placeholder="1.75"
                        className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs font-bold text-foreground block mb-1">
                        Student ID No.
                      </label>
                      <input
                        type="text"
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        placeholder="2026-00001"
                        className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm font-mono focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-foreground block mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="+63 9XX..."
                        className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <QcBarangayPickerField
                      value={barangay}
                      districtFilter={district}
                      onSelect={(entry) => {
                        setBarangay(entry.barangay);
                        setDistrict(entry.district);
                      }}
                      label="QC Barangay"
                      required
                      compact
                      testId="apply-qc-barangay-picker"
                    />
                    <div>
                      <label className="text-xs font-bold text-foreground block mb-1">District</label>
                      <select
                        value={district}
                        onChange={(e) => {
                          const nextDist = e.target.value;
                          setDistrict(nextDist);
                          const currentBgy = findOfficialQcBarangay(barangay);
                          if (currentBgy && nextDist && currentBgy.district !== nextDist) {
                            setBarangay('');
                          }
                        }}
                        className="w-full h-11 px-3 rounded-xl bg-background border border-border text-xs font-semibold focus:outline-none focus:border-primary"
                      >
                        {QC_DISTRICTS_CATALOG.map((d) => (
                          <option key={d.district} value={d.district}>
                            {d.district}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <MobileButton
                    size="lg"
                    className="w-full mt-1"
                    onClick={() => {
                      const validSchool = findOfficialQcSchool(school);
                      const validBgy = findOfficialQcBarangay(barangay);
                      if (!validSchool) {
                        toast.error('Please select a verified Quezon City school from the list.');
                        return;
                      }
                      if (!validBgy) {
                        toast.error('Please select an official Quezon City barangay (Districts 1–6).');
                        return;
                      }
                      setSchool(validSchool.name);
                      setBarangay(validBgy.barangay);
                      setDistrict(validBgy.district);
                      setWizardStep(2);
                    }}
                  >
                    Review &amp; Continue <ArrowRight className="h-4 w-4" />
                  </MobileButton>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-background border border-border space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Applicant</span>
                      <span className="font-bold text-foreground truncate">{user?.name}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">School</span>
                      <span className="font-bold text-foreground truncate">{school}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Residency</span>
                      <span className="font-bold text-foreground truncate">
                        Brgy. {barangay}, {district}
                      </span>
                    </div>
                    {gpa && (
                      <div className="flex justify-between gap-2">
                        <span className="text-muted">GWA</span>
                        <span className="font-bold text-foreground tabular-nums">{gpa}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-900/60 flex items-start gap-2.5 text-xs">
                    <FolderLock className="h-4.5 w-4.5 text-primary shrink-0 mt-0.5" />
                    <p className="text-muted leading-relaxed">
                      <span className="font-extrabold text-foreground">
                        {vaultCount} file{vaultCount === 1 ? '' : 's'} in your Document Vault.
                      </span>{' '}
                      You can submit now and upload or snap remaining requirements right after.
                    </p>
                  </div>

                  <div className="flex items-start gap-2 text-[11px] text-muted">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      I certify that all information provided is true and accurate for Quezon City
                      Youth Development Office evaluation.
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <MobileButton variant="outline" onClick={() => setWizardStep(1)}>
                      <ArrowLeft className="h-4 w-4" /> Edit Info
                    </MobileButton>
                    <MobileButton loading={applying} onClick={handleSubmitWizard}>
                      Submit Now
                    </MobileButton>
                  </div>
                </div>
              )}
            </div>
          )}
        </BottomSheet>

        {/* External Opportunity Sheet */}
        <BottomSheet
          open={Boolean(selectedOpp)}
          onClose={() => setSelectedOpp(null)}
          title={selectedOpp?.title || 'Opportunity'}
          subtitle={selectedOpp?.provider_name}
        >
          {selectedOpp && (
            <div className="space-y-4">
              <p className="text-xs text-muted leading-relaxed">
                {selectedOpp.description || 'External partner scholarship open to qualified Quezon City students.'}
              </p>
              {selectedOpp.external_url && (
                <a
                  href={selectedOpp.external_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-primary text-white font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  Open Provider Portal <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          )}
        </BottomSheet>

        {/* Bursary Sheet */}
        <BottomSheet
          open={Boolean(selectedBursary)}
          onClose={() => setSelectedBursary(null)}
          title={selectedBursary?.title || 'Bursary'}
          subtitle={selectedBursary?.type}
        >
          {selectedBursary && (
            <div className="space-y-3 text-xs text-muted leading-relaxed">
              <p className="font-heading font-extrabold text-lg text-emerald-600 dark:text-emerald-400">
                {formatCurrency(selectedBursary.amount)}
              </p>
              <p>{selectedBursary.description || selectedBursary.eligibility}</p>
              <MobileButton
                className="w-full"
                onClick={() => {
                  setSelectedBursary(null);
                  navigate('/messages');
                }}
              >
                Inquire via QCYDO Help Desk
              </MobileButton>
            </div>
          )}
        </BottomSheet>
      </div>
      </PullToRefresh>
    </div>
  );
};
