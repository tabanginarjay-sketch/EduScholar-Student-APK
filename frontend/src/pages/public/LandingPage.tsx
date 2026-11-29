import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  WalletCards,
  Sun,
  Moon,
  ChevronDown,
  ShieldCheck,
  FolderLock,
  Globe,
  Award,
  BookOpen,
  Phone,
  ArrowUpRight,
  ArrowRight,
  Compass,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import api from '../../services/api';

export const LandingPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const [eservicesOpen, setEservicesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  const [liveStats, setLiveStats] = useState({
    totalScholars: '50,000+',
    maxGrant: '₱160,000',
    digitalProcessing: '100%',
    activeProgramsCount: 12,
  });

  useEffect(() => {
    let isMounted = true;
    const fetchLiveStats = async () => {
      try {
        const res = await api.get('/scholarships/public-stats');
        if (isMounted && res.data?.success) {
          setLiveStats({
            totalScholars: res.data.totalScholars || '50,000+',
            maxGrant: res.data.maxGrant || '₱160,000',
            digitalProcessing: res.data.digitalProcessing || '100%',
            activeProgramsCount: res.data.activeProgramsCount || 12,
          });
        }
      } catch (_) {}
    };
    fetchLiveStats();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (user && user.role !== 'student') {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const [openDrawers, setOpenDrawers] = useState<{ [key: string]: boolean }>({
    howToApply: true,
  });

  const toggleDrawer = (key: string) => {
    setOpenDrawers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (eservicesOpen && !target.closest('.landing-eservices-dropdown')) {
        setEservicesOpen(false);
      }
      if (userDropdownOpen && !target.closest('.landing-user-dropdown')) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [eservicesOpen, userDropdownOpen]);

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20 transition-colors duration-200">
      {/* Frosted Minimalist Header */}
      <header className="sticky top-0 z-40 w-full bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-border/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-xl border border-border text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <Link to="/" className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo-system.webp"
                alt="GovServe Logo"
                className="h-9 w-9 object-contain bg-blue-50 dark:bg-slate-800 p-1 rounded-full border border-border shrink-0"
              />
              <div className="min-w-0">
                <span className="font-heading font-extrabold text-base text-foreground leading-none block truncate">
                  GovServe
                </span>
                <span className="text-[10px] text-muted-foreground font-semibold truncate block mt-0.5">
                  EduScholar Portal
                </span>
              </div>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              <Link
                to="/"
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {t('nav.home')}
              </Link>

              <div className="relative landing-eservices-dropdown">
                <button
                  type="button"
                  onClick={() => setEservicesOpen((v) => !v)}
                  className="flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-primary cursor-pointer"
                >
                  <span>{t('nav.eservices')}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {eservicesOpen && (
                  <div className="absolute left-0 top-12 w-72 rounded-2xl border border-border bg-card shadow-xl z-50 p-2 space-y-1">
                    <Link
                      to="/e-scholar"
                      onClick={() => setEservicesOpen(false)}
                      className="block p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 transition-colors"
                    >
                      <p className="text-xs font-bold text-primary">E-SCHOLAR Hub</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Applications, Renewals &amp; Scholar Portal
                      </p>
                    </Link>
                    <Link
                      to="/bursaries"
                      onClick={() => setEservicesOpen(false)}
                      className="block p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <p className="text-xs font-semibold text-foreground">
                        Bursary &amp; Need-Based Aid
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Emergency relief &amp; financial assistance
                      </p>
                    </Link>
                    <Link
                      to="/work-study"
                      onClick={() => setEservicesOpen(false)}
                      className="block p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <p className="text-xs font-semibold text-foreground">
                        Work-Study Opportunities
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Campus placements &amp; time logs
                      </p>
                    </Link>
                  </div>
                )}
              </div>

              <a
                href="/citizens_charter.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {t('nav.charter')}
              </a>

              <Link
                to="/contact"
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {t('nav.contact')}
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-border bg-card text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>

            {user ? (
              <div className="relative landing-user-dropdown">
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full border border-border bg-card p-1 pr-3 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="h-7 w-7 rounded-full bg-primary text-xs font-bold text-white flex items-center justify-center">
                    {user.name?.charAt(0).toUpperCase() ?? 'U'}
                  </div>
                  <span className="text-xs font-semibold text-foreground hidden sm:inline truncate max-w-[120px]">
                    {user.name}
                  </span>
                </button>
                {userDropdownOpen && (
                  <div className="absolute right-0 top-12 w-48 rounded-2xl border border-border bg-card p-1.5 shadow-xl z-50 space-y-1">
                    <Link
                      to="/dashboard"
                      onClick={() => setUserDropdownOpen(false)}
                      className="block rounded-xl px-3 py-2 text-xs font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Student Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={logout}
                      className="w-full rounded-xl px-3 py-2 text-left text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 cursor-pointer"
                    >
                      {t('nav.signout')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/signup" className="hidden sm:inline-flex">
                  <Button variant="outline" size="sm">
                    {t('nav.signup')}
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="primary" size="sm">
                    {t('nav.signin')}
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-border bg-card px-4 py-4 space-y-2 shadow-lg">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('nav.home')}
            </Link>
            <Link
              to="/e-scholar"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-bold text-primary bg-blue-50 dark:bg-blue-950/60"
            >
              E-SCHOLAR Hub
            </Link>
            <Link
              to="/scholar-prog-available"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('nav.programs')}
            </Link>
            <Link
              to="/scholar-eguide"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('nav.eguide')}
            </Link>
            <a
              href="/citizens_charter.pdf"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('nav.charter')}
            </a>
            <Link
              to="/contact"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('nav.contact')}
            </Link>
          </div>
        )}
      </header>

      {/* Clean Institutional Hero */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-10 text-center space-y-5">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-900 text-xs font-semibold text-primary">
          <img src="/lgu_qc_seal.webp" alt="QC Seal" className="h-4 w-4 object-contain" />
          <span>Quezon City Youth Development Office • QCSP</span>
        </div>

        <h1 className="font-heading font-extrabold text-3xl sm:text-5xl tracking-tight text-foreground leading-[1.12] max-w-3xl mx-auto">
          Education and Scholarship for Every QCitizen
        </h1>

        <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
          Apply online, upload documents securely, track every stage of your scholarship review, and access your Digital Scholar ID in one unified student portal.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link to={user ? '/dashboard' : '/e-scholar'} className="w-full sm:w-auto">
            <Button
              variant="primary"
              size="lg"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              {user ? 'Go to Student Dashboard' : 'Start with E-SCHOLAR'}
            </Button>
          </Link>
          <Link to="/scholar-prog-available" className="w-full sm:w-auto">
            <Button variant="outline" size="lg" className="w-full sm:w-auto">
              View Available Programs ({liveStats.activeProgramsCount})
            </Button>
          </Link>
        </div>
      </section>

      {/* Compact Live Program Metrics */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-10">
        <div className="rounded-3xl bg-card border border-border p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-5 divide-y sm:divide-y-0 sm:divide-x divide-border text-center">
          <div className="pt-2 sm:pt-0">
            <p className="font-heading font-extrabold text-2xl sm:text-3xl text-foreground">
              {liveStats.totalScholars}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Scholars Empowered Since 2019</p>
          </div>
          <div className="pt-4 sm:pt-0">
            <p className="font-heading font-extrabold text-2xl sm:text-3xl text-emerald-600 dark:text-emerald-400">
              {liveStats.maxGrant}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Max Annual Grant per Scholar</p>
          </div>
          <div className="pt-4 sm:pt-0">
            <p className="font-heading font-extrabold text-2xl sm:text-3xl text-primary">
              {liveStats.digitalProcessing}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Transparent Online Workflow</p>
          </div>
        </div>
      </section>

      {/* Core Student Service Gateways */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-widest text-primary">
            Official QC Scholarship Hub
          </span>
          <h2 className="font-heading font-bold text-2xl text-foreground">
            Education &amp; Scholarship Services
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Link
            to="/e-scholar"
            className="group p-6 rounded-3xl bg-card border border-border hover:border-primary/50 hover:shadow-md transition-all flex flex-col justify-between space-y-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="h-11 w-11 rounded-2xl bg-primary text-white flex items-center justify-center">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <Badge variant="primary" size="sm">
                  Online Services
                </Badge>
              </div>
              <div>
                <h3 className="font-heading font-bold text-lg text-foreground group-hover:text-primary transition-colors">
                  E-SCHOLAR Hub
                </h3>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Start a new application, submit semestral renewal, or sign in to your personal scholar dashboard.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-border/70 flex items-center justify-between text-xs font-semibold text-primary">
              <span>Open E-SCHOLAR Hub</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>

          <Link
            to="/scholar-prog-available"
            className="group p-6 rounded-3xl bg-card border border-border hover:border-primary/50 hover:shadow-md transition-all flex flex-col justify-between space-y-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary border border-blue-200/70 dark:border-blue-900 flex items-center justify-center">
                  <BookOpen className="h-5 w-5" />
                </div>
                <Badge variant="info" size="sm">
                  {liveStats.activeProgramsCount} Tracks
                </Badge>
              </div>
              <div>
                <h3 className="font-heading font-bold text-lg text-foreground group-hover:text-primary transition-colors">
                  Available Programs
                </h3>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Browse Senior High School, Tertiary College, Postgraduate, and Vocational tracks with full requirements.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-border/70 flex items-center justify-between text-xs font-semibold text-primary">
              <span>Explore Programs</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>

          <Link
            to="/scholar-eguide"
            className="group p-6 rounded-3xl bg-card border border-border hover:border-primary/50 hover:shadow-md transition-all flex flex-col justify-between space-y-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="h-11 w-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900 flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <Badge variant="success" size="sm">
                  Handbook
                </Badge>
              </div>
              <div>
                <h3 className="font-heading font-bold text-lg text-foreground group-hover:text-primary transition-colors">
                  Scholar E-Guide
                </h3>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Review grant coverage, semestral stipends, GWA retention standards, and QCYDO screening rules.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-border/70 flex items-center justify-between text-xs font-semibold text-primary">
              <span>Read E-Guide</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-5">
        <div className="space-y-1">
          <h2 className="font-heading font-bold text-2xl text-foreground">
            Built for Students &amp; Scholars
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Everything you need from initial application to grant disbursement.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              to: '/scholar-prog-available',
              icon: <WalletCards className="h-5 w-5 text-primary" />,
              title: 'Tuition & Stipends',
              desc: 'Tuition coverage alongside semestral stipends for living expenses and school supplies.',
            },
            {
              to: '/scholar-prog-available',
              icon: <Award className="h-5 w-5 text-primary" />,
              title: 'Inclusive Tracks',
              desc: 'Programs for academic achievers, need-based students, athletes, artists, and youth leaders.',
            },
            {
              to: user ? '/dashboard' : '/login',
              icon: <ShieldCheck className="h-5 w-5 text-primary" />,
              title: '6-Stage Live Tracker',
              desc: 'Follow your application transparently from submission and evaluation to official payout.',
            },
            {
              to: '/documents',
              icon: <FolderLock className="h-5 w-5 text-primary" />,
              title: 'Document Vault',
              desc: 'Upload and track verification of your COR, grades, QCitizen ID, and residency records.',
            },
          ].map((feat) => (
            <Link key={feat.title} to={feat.to} className="block">
              <Card hoverEffect className="h-full">
                <CardHeader className="space-y-2.5">
                  <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-900 flex items-center justify-center">
                    {feat.icon}
                  </div>
                  <CardTitle className="text-sm">{feat.title}</CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    {feat.desc}
                  </CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* 3-Step Application Process Accordion */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <div className="rounded-3xl border border-border bg-card overflow-hidden">
          <button
            type="button"
            onClick={() => toggleDrawer('howToApply')}
            aria-expanded={openDrawers.howToApply}
            className="w-full p-5 sm:p-6 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-11 w-11 rounded-2xl bg-primary text-white flex items-center justify-center shrink-0">
                <Compass className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-heading font-bold text-base sm:text-lg text-foreground">
                  How to Apply in 3 Clear Steps
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Simple end-to-end online scholarship workflow via QC GovServe.
                </p>
              </div>
            </div>
            <ChevronDown
              className={`h-5 w-5 text-muted-foreground shrink-0 transition-transform ${
                openDrawers.howToApply ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openDrawers.howToApply && (
            <div className="p-5 sm:p-6 pt-2 border-t border-border/70 grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  step: 'Step 01',
                  title: 'Check Eligibility & Choose Track',
                  desc: 'Compare Senior High, Tertiary, Vocational, and Postgraduate requirements to find your matching program.',
                },
                {
                  step: 'Step 02',
                  title: 'Upload Required Documents',
                  desc: 'Attach clear copies of your QCitizen ID, Barangay Residency, COR, and grades to your Document Vault.',
                },
                {
                  step: 'Step 03',
                  title: 'Track Verification & Receive Grant',
                  desc: 'Monitor all six QCYDO verification stages in real time until final approval and disbursement.',
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-border/70 space-y-2"
                >
                  <Badge variant="primary" size="sm">
                    {s.step}
                  </Badge>
                  <h4 className="font-heading font-bold text-sm text-foreground">{s.title}</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Support Channels */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-5">
        <div className="space-y-1">
          <h2 className="font-heading font-bold text-2xl text-foreground">Stay Updated</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Official Quezon City announcements and citizen support channels.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <a
            href="https://www.facebook.com/share/1AibfJmCmh/"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-card border border-border hover:border-primary/50 transition-all flex flex-col justify-between space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  Social Channel
                </span>
                <h3 className="font-heading font-bold text-base text-foreground group-hover:text-primary">
                  QC Campus Aid Hub on Facebook
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Official advisories, intake opening dates, and Q&amp;A updates.
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0" />
            </div>
          </a>

          <Link
            to="/"
            className="group p-5 rounded-2xl bg-card border border-border hover:border-primary/50 transition-all flex flex-col justify-between space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  Official Portal
                </span>
                <h3 className="font-heading font-bold text-base text-foreground group-hover:text-primary">
                  QC Government GovServe
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Unified Quezon City eServices directory for citizen programs.
                </p>
              </div>
              <Globe className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0" />
            </div>
          </Link>

          <a
            href="tel:122"
            className="group p-5 rounded-2xl bg-card border border-border hover:border-primary/50 transition-all flex flex-col justify-between space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  24/7 Citizen Hotline
                </span>
                <h3 className="font-heading font-bold text-base text-foreground group-hover:text-primary">
                  Call Helpline 122
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Reach City Hall officers for scholarship inquiries and assistance.
                </p>
              </div>
              <Phone className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
          </a>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="bg-[#0D1F3F] text-slate-300 py-10 px-4 sm:px-6 border-t border-slate-800 text-xs">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img src="/logo-system.webp" alt="GovServe" className="h-8 w-8 object-contain" />
              <span className="font-heading font-bold text-white text-base">GovServe</span>
            </div>
            <p className="text-blue-100/75 leading-relaxed">
              Unified Scholarship &amp; Financial Aid Platform for Quezon City Scholars.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-white mb-2.5">Quick Navigation</h4>
            <ul className="space-y-1.5 text-blue-100/75">
              <li><Link to="/campus-aid-hub" className="hover:text-white">Public Services Portal</Link></li>
              <li><Link to="/login" className="hover:text-white">Student Login</Link></li>
              <li><Link to="/scholar-eguide" className="hover:text-white">Scholar E-Guide</Link></li>
              <li><Link to="/scholar-prog-available" className="hover:text-white">Available Programs</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-white mb-2.5">Public Services</h4>
            <ul className="space-y-1.5 text-blue-100/75">
              <li><Link to="/e-scholar" className="hover:text-white">E-SCHOLAR Hub</Link></li>
              <li>
                <a
                  href="https://govservedrrm.up.railway.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white inline-flex items-center gap-1"
                >
                  DRRM Emergency Portal <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <a
                  href="/citizens_charter.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  Citizen&apos;s Charter PDF
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-white mb-2.5">Contact &amp; Office</h4>
            <p className="text-blue-100/75 leading-relaxed">
              Quezon City Hall Complex, Elliptical Road, QC
              <br />
              Mon–Fri 8:00 AM – 5:00 PM
              <br />
              Helpline: 122
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
