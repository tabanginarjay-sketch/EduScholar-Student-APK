import React, { useState, useEffect } from 'react';
import {
  ExternalLink,
  Sun,
  Moon,
  ChevronDown,
  Menu,
  X,
  ArrowRight,
  GraduationCap,
  ShieldCheck,
  BookOpen,
  FileCheck2,
  IdCard,
  Sparkles,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { toast } from 'sonner';
import { PublicFooter } from '../../components/layout/PublicFooter';

function getInitials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter((w) => w && !w.endsWith('.'));
  if (parts.length === 0) return 'QC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const QCeServicesHomePage: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, isTagalog } = useLanguage();
  const navigate = useNavigate();
  const [eservicesOpen, setEservicesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  const isDark = theme === 'dark';

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (eservicesOpen && !target.closest('.home-eservices-dropdown')) {
        setEservicesOpen(false);
      }
      if (userDropdownOpen && !target.closest('.home-user-dropdown')) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [eservicesOpen, userDropdownOpen]);

  const handleCardClick = (title: string, path?: string, externalUrl?: string) => {
    if (externalUrl) {
      window.open(externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (path) {
      if (
        !user &&
        (path === '/dashboard' || path.startsWith('/admin') || path.startsWith('/supervisor'))
      ) {
        navigate(`/login?redirect=${encodeURIComponent(path)}`);
      } else {
        navigate(path);
      }
    } else {
      toast.info(
        isTagalog
          ? `Ang ${title} ay nakatakda para sa susunod na bersyon. Gamitin ang EduScholar para sa aktibong serbisyo.`
          : `${title} is scheduled for the next release. Access EduScholar for active student services.`
      );
    }
  };

  const otherServices = [
    {
      title: t('service.drrm.title'),
      description: t('service.drrm.desc'),
      active: true,
      externalUrl: 'https://govservedrrm.up.railway.app/',
      bgImage: '/DRRM.png',
      fallbackImage: '/DRRM.jpg',
      kicker: 'Disaster Risk Reduction',
      actionText: isTagalog ? 'Buksan ang Portal' : 'Open Live Portal',
      accent: 'amber',
    },
    {
      title: t('service.citizen.title'),
      description: t('service.citizen.desc'),
      active: true,
      externalUrl: 'https://govservecitizen.eprovider.site/',
      bgImage: '/Citizen.png',
      fallbackImage: '/Citizen.jpg',
      kicker: 'Citizen Engagement',
      actionText: isTagalog ? 'Buksan ang Portal' : 'Open Live Portal',
      accent: 'rose',
    },
    {
      title: t('service.permits.title'),
      description: t('service.permits.desc'),
      active: true,
      externalUrl: 'https://govserve.up.railway.app/',
      bgImage: '/Permits.png',
      fallbackImage: '/Permits.jpg',
      kicker: 'Permits & Licensing',
      actionText: isTagalog ? 'Buksan ang Portal' : 'Open Live Portal',
      accent: 'indigo',
    },
    {
      title: t('service.social.title'),
      description: t('service.social.desc'),
      active: false,
      bgImage: '/Social.png',
      fallbackImage: '/Social.jpg',
      kicker: 'Social Welfare',
      actionText: isTagalog ? 'Paparating' : 'Coming Soon',
      accent: 'slate',
    },
    {
      title: t('service.health.title'),
      description: t('service.health.desc'),
      active: false,
      bgImage: '/Health.png',
      fallbackImage: '/Health.jpg',
      kicker: 'Health & Sanitation',
      actionText: isTagalog ? 'Paparating' : 'Coming Soon',
      accent: 'slate',
    },
    {
      title: t('service.urban.title'),
      description: t('service.urban.desc'),
      active: false,
      bgImage: '/Urban.png',
      fallbackImage: '/Urban.jpg',
      kicker: 'Urban Planning & Housing',
      actionText: isTagalog ? 'Paparating' : 'Coming Soon',
      accent: 'slate',
    },
    {
      title: t('service.treasury.title'),
      description: t('service.treasury.desc'),
      active: false,
      bgImage: '/Treasury.png',
      fallbackImage: '/Treasury.jpg',
      kicker: 'Revenue & Treasury',
      actionText: isTagalog ? 'Paparating' : 'Coming Soon',
      accent: 'slate',
    },
    {
      title: t('service.transport.title'),
      description: t('service.transport.desc'),
      active: false,
      bgImage: '/Transport.png',
      fallbackImage: '/Transport.jpg',
      kicker: 'Transport & Mobility',
      actionText: isTagalog ? 'Paparating' : 'Coming Soon',
      accent: 'slate',
    },
    {
      title: t('service.assets.title'),
      description: t('service.assets.desc'),
      active: false,
      bgImage: '/Assets.png',
      fallbackImage: '/Assets.jpg',
      kicker: 'Public Assets & Facilities',
      actionText: isTagalog ? 'Paparating' : 'Coming Soon',
      accent: 'slate',
    },
  ];

  const userSubtitle =
    user?.role === 'student'
      ? user.application_code || user.reference_id || user.student_id || 'Student Account'
      : user?.role
      ? user.role.replace('_', ' ')
      : '';

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20 transition-colors duration-200">
      {/* Frosted Minimalist Top Navbar */}
      <header className="sticky top-0 z-40 w-full bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-border/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-xl border border-border text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <Link to="/" className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo-system.webp"
                alt="GovServe Logo"
                className="h-9 w-9 object-contain p-1 rounded-full bg-blue-50 dark:bg-slate-800 border border-border shrink-0"
              />
              <div className="min-w-0">
                <span className="font-heading font-extrabold text-base leading-none block truncate text-foreground">
                  GovServe
                </span>
                <span className="text-[10px] font-semibold text-muted-foreground truncate block mt-0.5">
                  EduScholar • QC eServices
                </span>
              </div>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              <Link
                to="/"
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-primary transition-colors"
              >
                {t('nav.home')}
              </Link>

              <div className="relative home-eservices-dropdown">
                <button
                  type="button"
                  onClick={() => setEservicesOpen((v) => !v)}
                  className="flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <span>{t('nav.eservices')}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {eservicesOpen && (
                  <div className="absolute left-0 top-12 w-80 rounded-2xl border border-border bg-card shadow-xl z-50 p-2 space-y-1">
                    <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {t('nav.available')}
                    </p>
                    <Link
                      to="/education-scholarship"
                      onClick={() => setEservicesOpen(false)}
                      className="block p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-primary">
                          {t('nav.eduScholarTitle')}
                        </span>
                        <Badge variant="primary" size="sm">
                          {t('nav.primary')}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t('nav.eduScholarDesc')}
                      </p>
                    </Link>
                    <Link
                      to="/scholar-prog-available"
                      onClick={() => setEservicesOpen(false)}
                      className="block p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <p className="text-xs font-semibold text-foreground">
                        Available Scholarship Programs
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Senior High, Tertiary, Postgraduate &amp; Vocational tracks
                      </p>
                    </Link>
                  </div>
                )}
              </div>

              <Link
                to="/scholar-prog-available"
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Programs
              </Link>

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
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-border bg-card text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>

            {user ? (
              <div className="relative home-user-dropdown">
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full border border-border bg-card p-1 pr-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="h-8 w-8 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(user.name)}
                  </div>
                  <div className="hidden md:block text-left leading-tight">
                    <p className="text-xs font-bold text-foreground truncate max-w-[140px]">
                      {user.name || 'Account'}
                    </p>
                    <p className="text-[10px] text-muted-foreground font-mono truncate max-w-[140px]">
                      {userSubtitle}
                    </p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 top-12 w-56 rounded-2xl border border-border bg-card shadow-xl z-50 p-2 space-y-1">
                    <div className="px-3 py-2 border-b border-border/70">
                      <p className="text-xs font-bold text-foreground truncate">
                        {user.name || 'Account'}
                      </p>
                      {user.email && (
                        <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                      )}
                    </div>
                    <Link
                      to="/dashboard"
                      onClick={() => setUserDropdownOpen(false)}
                      className="block rounded-xl px-3 py-2 text-xs font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Open Student Dashboard
                    </Link>
                    <Link
                      to="/education-scholarship"
                      onClick={() => setUserDropdownOpen(false)}
                      className="block rounded-xl px-3 py-2 text-xs font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {t('nav.eduScholarTitle')}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        logout();
                      }}
                      className="w-full text-left rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer border-t border-border/70 mt-1 pt-2"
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

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-border bg-card px-4 py-4 space-y-2 shadow-lg">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-bold text-primary bg-blue-50 dark:bg-blue-950/60"
            >
              {t('nav.home')}
            </Link>
            <Link
              to="/education-scholarship"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <span>{t('nav.eduScholarTitle')}</span>
              <Badge variant="primary" size="sm">
                Active
              </Badge>
            </Link>
            <Link
              to="/scholar-prog-available"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Available Programs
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

            {!user && (
              <div className="pt-2 border-t border-border flex gap-2">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="flex-1">
                  <Button variant="primary" size="sm" className="w-full">
                    {t('nav.signin')}
                  </Button>
                </Link>
                <Link to="/signup" onClick={() => setMobileMenuOpen(false)} className="flex-1">
                  <Button variant="outline" size="sm" className="w-full">
                    {t('nav.signup')}
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Clean Hero Banner preserving official umaga/gabi Quezon City imagery */}
      <section className="relative overflow-hidden border-b border-border">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{
            backgroundImage: isDark ? "url('/gabi.webp')" : "url('/umaga.webp')",
          }}
        />
        <div
          className={`absolute inset-0 ${
            isDark
              ? 'bg-gradient-to-b from-[#060E1F]/88 via-[#0D1F3F]/82 to-slate-950/95'
              : 'bg-gradient-to-b from-[#0D1F3F]/80 via-[#0D1F3F]/72 to-[#0D1F3F]/85'
          }`}
        />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 lg:py-24">
          <div className="max-w-3xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/12 backdrop-blur-md border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-blue-100">
              <img src="/lgu_qc_seal.webp" alt="QC Seal" className="h-4 w-4 object-contain" />
              <span>Republic of the Philippines • Quezon City GovServe</span>
            </div>

            <h1 className="font-heading font-extrabold text-3xl sm:text-5xl lg:text-[3.25rem] tracking-tight text-white leading-[1.12]">
              {t('home.heroTitle')}
            </h1>

            <p className="text-sm sm:text-lg text-blue-100/90 max-w-2xl mx-auto leading-relaxed">
              {t('home.heroSubtitle')}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                to={user ? '/dashboard' : '/education-scholarship'}
                className="w-full sm:w-auto"
              >
                <Button
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  className="w-full sm:w-auto bg-white text-[#0D1F3F] hover:bg-blue-50 shadow-lg"
                >
                  {user ? 'Open My Student Portal' : 'Explore EduScholar Portal'}
                </Button>
              </Link>
              <Link to="/scholar-prog-available" className="w-full sm:w-auto">
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto bg-white/10 hover:bg-white/20 text-white border-white/25 backdrop-blur-sm"
                >
                  Browse Scholarship Programs
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Flagship EduScholar Student Spotlight */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 -mt-8 relative z-20">
        <div className="rounded-3xl bg-card border border-border shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary" size="md">
                  <Sparkles className="h-3.5 w-3.5" /> Featured Student Service
                </Badge>
                <Badge variant="success" size="sm">
                  6-Stage Live Tracking
                </Badge>
              </div>
              <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
                {t('service.edu.title')}
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {t('service.edu.desc')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-border/70 flex items-center gap-2.5">
                <FileCheck2 className="h-4 w-4 text-primary shrink-0" />
                <span className="font-semibold text-foreground">Document Vault</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-border/70 flex items-center gap-2.5">
                <IdCard className="h-4 w-4 text-primary shrink-0" />
                <span className="font-semibold text-foreground">Digital Scholar ID</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-border/70 flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 text-primary shrink-0" />
                <span className="font-semibold text-foreground">Bursary &amp; Aid</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link to="/e-scholar">
                <Button variant="primary" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  {isTagalog ? 'Buksan ang E-SCHOLAR' : 'Open E-SCHOLAR Hub'}
                </Button>
              </Link>
              <Link to="/scholar-eguide">
                <Button variant="outline" size="md">
                  Scholar E-Guide
                </Button>
              </Link>
              {!user && (
                <Link to="/login">
                  <Button variant="ghost" size="md">
                    Student Sign In
                  </Button>
                </Link>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[210px] lg:min-h-full bg-[#0D1F3F] overflow-hidden">
            <img
              src="/ScholarHat.webp"
              alt="EduScholar Quezon City Scholarship Program"
              onError={(e) => {
                e.currentTarget.src = '/ScholarHat.png';
              }}
              className="w-full h-full object-cover object-center opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1F3F]/85 via-[#0D1F3F]/25 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 text-white">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center">
                  <GraduationCap className="h-5 w-5 text-amber-300" />
                </div>
                <div>
                  <p className="text-xs font-bold leading-tight">QCYDO Official Portal</p>
                  <p className="text-[11px] text-blue-100/80">Quezon City Scholarship Program</p>
                </div>
              </div>
              <ShieldCheck className="h-5 w-5 text-emerald-300 shrink-0" />
            </div>
          </div>
        </div>
      </section>

      {/* About Platform Strip */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-6">
        <div className="rounded-3xl bg-card border border-border p-6 sm:p-8 space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
            {t('home.aboutTag')}
          </p>
          <h2 className="font-heading font-bold text-xl sm:text-2xl text-foreground">
            {t('home.aboutTitle')}
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-4xl">
            {t('home.aboutBody')}
          </p>
        </div>
      </section>

      {/* Other QC eServices Directory */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-widest text-primary">
              {t('home.dirTag')}
            </span>
            <h2 className="font-heading font-bold text-2xl sm:text-3xl text-foreground">
              {t('home.dirTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
              {t('home.dirSubtitle')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {otherServices.map((card, idx) => (
            <button
              type="button"
              key={idx}
              onClick={() => handleCardClick(card.title, undefined, card.externalUrl)}
              className="group text-left rounded-2xl border border-border bg-card overflow-hidden hover:border-primary/50 hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
            >
              <div className="relative h-32 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <img
                  src={card.bgImage}
                  alt={card.title}
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (card.fallbackImage && target.src.includes(card.bgImage)) {
                      target.src = card.fallbackImage;
                    } else {
                      target.style.display = 'none';
                    }
                  }}
                  className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-transparent" />
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/90 dark:bg-slate-900/90 text-foreground backdrop-blur-xs">
                    {card.kicker}
                  </span>
                  <Badge variant={card.active ? 'success' : 'outline'} size="sm">
                    {card.active ? 'Live' : 'Soon'}
                  </Badge>
                </div>
              </div>

              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <h3 className="font-heading font-bold text-base text-foreground group-hover:text-primary transition-colors leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                    {card.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs font-semibold">
                  <span className={card.active ? 'text-primary' : 'text-muted-foreground'}>
                    {card.actionText}
                  </span>
                  {card.externalUrl ? (
                    <ExternalLink className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Clean Institutional Stay Connected Strip */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-14">
        <div className="rounded-3xl bg-[#0D1F3F] text-white p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-blue-900/60">
          <div className="space-y-2 max-w-2xl">
            <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300 block">
              {isTagalog ? 'Manatiling Konektado' : 'Stay Connected'}
            </span>
            <h3 className="font-heading font-bold text-xl sm:text-2xl text-white">
              {isTagalog
                ? 'Sundan ang QC eServices sa Social Media'
                : 'Follow Official QC eServices Updates'}
            </h3>
            <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed">
              {isTagalog
                ? 'Makibalita sa pinakabagong anunsyo ng iskolarship, deadlines, at schedule ng payout.'
                : 'Get official updates on scholarship application windows, requirements, and disbursement dates.'}
            </p>
          </div>
          <a
            href="https://www.facebook.com/share/1AibfJmCmh/"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
          >
            <Button
              variant="primary"
              size="md"
              rightIcon={<ExternalLink className="h-4 w-4" />}
              className="w-full md:w-auto bg-white text-[#0D1F3F] hover:bg-blue-50"
            >
              QC eServices Facebook
            </Button>
          </a>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
};

export default QCeServicesHomePage;
