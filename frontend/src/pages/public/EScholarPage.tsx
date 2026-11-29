import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  RotateCw,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  LayoutDashboard,
  Users,
  Sun,
  Moon,
  ChevronDown,
  X,
  AlertTriangle,
  BookOpen,
  FileText,
  Menu,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { QCSPAlumniModal } from '../../components/public/QCSPAlumniModal';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  saveActiveStudentApplication,
  clearActiveStudentApplication,
} from '../../utils/scholarshipPrograms';
import { getMyApplications } from '../../api/applications';
import { useWebSocket } from '../../context/WebSocketContext';

function getInitials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter((w) => w && !w.endsWith('.'));
  if (parts.length === 0) return 'QC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const EScholarPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const { subscribeToTable } = useWebSocket();
  const location = useLocation();
  const [isAlumniModalOpen, setIsAlumniModalOpen] = useState(false);
  const [eservicesOpen, setEservicesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [blockedModalOpen, setBlockedModalOpen] = useState(false);
  const [showPopup, setShowPopup] = useState(true);

  const [activeApp, setActiveApp] = useState<any | null>(null);
  const [isCheckingApp, setIsCheckingApp] = useState(false);

  const syncApplicationFromDb = React.useCallback(async () => {
    if (!user) {
      setActiveApp(null);
      return;
    }
    try {
      const res = await getMyApplications();
      const apps = Array.isArray(res.data) ? res.data : [];
      const active = apps.find((a: any) => {
        const s = String(a.status || '').toLowerCase();
        return s !== 'rejected' && s !== 'cancelled';
      });

      if (active) {
        const unified = {
          id: active.reference_id || active.application_code || active.id,
          program_name: active.program_name || active.title,
          scholarshipTitle: active.program_name || active.title,
          status: active.status,
          submissionDate: active.submission_date,
        };
        saveActiveStudentApplication(unified);
        setActiveApp(unified);
      } else {
        clearActiveStudentApplication(user.email);
        setActiveApp(null);
      }
    } catch (err) {
      console.warn('[EScholarPage] Error querying applications from database:', err);
    }
  }, [user]);

  useEffect(() => {
    syncApplicationFromDb();
  }, [syncApplicationFromDb]);

  useEffect(() => {
    const unsub = subscribeToTable('applications', () => {
      syncApplicationFromDb();
    });
    return () => unsub();
  }, [subscribeToTable, syncApplicationFromDb]);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('eduscholar_app_sync');
      channel.onmessage = (e) => {
        if (e.data?.type === 'APPLICATION_UPDATED') {
          syncApplicationFromDb();
        }
      };
      return () => channel.close();
    }
  }, [syncApplicationFromDb]);

  const handleStartNewApplication = async () => {
    if (!user) {
      navigate('/login?redirect=' + encodeURIComponent('/scholar-prog-available'));
      return;
    }

    setIsCheckingApp(true);
    try {
      const res = await getMyApplications();
      const apps = Array.isArray(res.data) ? res.data : [];
      const active = apps.find((a: any) => {
        const s = String(a.status || '').toLowerCase();
        return s !== 'rejected' && s !== 'cancelled';
      });

      if (active) {
        const unified = {
          id: active.reference_id || active.application_code || active.id,
          program_name: active.program_name || active.title,
          scholarshipTitle: active.program_name || active.title,
          status: active.status,
          submissionDate: active.submission_date,
        };
        saveActiveStudentApplication(unified);
        setActiveApp(unified);
        setBlockedModalOpen(true);
        return;
      }

      clearActiveStudentApplication(user.email);
      setActiveApp(null);
      navigate('/scholar-prog-available');
    } catch (err) {
      console.warn('[EScholarPage] Network check error, checking cached state:', err);
      if (activeApp) {
        setBlockedModalOpen(true);
      } else {
        navigate('/scholar-prog-available');
      }
    } finally {
      setIsCheckingApp(false);
    }
  };

  useEffect(() => {
    if (location.state?.openPopup) {
      setShowPopup(true);
    }
  }, [location]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (eservicesOpen && !target.closest('.escholar-eservices-dropdown')) {
        setEservicesOpen(false);
      }
      if (userDropdownOpen && !target.closest('.escholar-user-dropdown')) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [eservicesOpen, userDropdownOpen]);

  const isRenewalWindowOpen = Boolean(
    user &&
      (user.status === 'Active Renewal' ||
        user.status === 'Renewal Open' ||
        (user as any).isRenewalTerm === true ||
        (user as any).is_renewal_term === true)
  );

  const isConfirmedGraduate = Boolean(
    user &&
      (user.status === 'Graduated' ||
        (user as any).isGraduated === true ||
        (user as any).is_graduated === true ||
        (user.department && user.department.toLowerCase().includes('alumni')))
  );

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20 transition-colors duration-200">
      {/* Frosted Top Navbar */}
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
                <span className="text-[10px] text-muted-foreground font-semibold block truncate mt-0.5">
                  E-SCHOLAR Hub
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

              <div className="relative escholar-eservices-dropdown">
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
                      to="/education-scholarship"
                      onClick={() => setEservicesOpen(false)}
                      className="block p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 transition-colors"
                    >
                      <p className="text-xs font-bold text-primary">{t('nav.eduScholarTitle')}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        E-SCHOLAR Hub, LGU QC Grants &amp; E-Guide
                      </p>
                    </Link>
                    <a
                      href="https://govservedrrm.up.railway.app/"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setEservicesOpen(false)}
                      className="block p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <p className="text-xs font-semibold text-foreground">
                        Disaster Risk Reduction (DRRM)
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Emergency Response &amp; Monitoring
                      </p>
                    </a>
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
              <div className="relative escholar-user-dropdown">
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
                      {user.application_code || user.student_id || 'Student Account'}
                    </p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
                {userDropdownOpen && (
                  <div className="absolute right-0 top-12 w-52 rounded-2xl border border-border bg-card p-2 shadow-xl z-50 space-y-1">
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
                      Scholar Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        logout();
                      }}
                      className="w-full text-left rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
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
              to="/education-scholarship"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('nav.eduScholarTitle')}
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
          </div>
        )}
      </header>

      {/* Hero preserving official Lightmode/Darkmode backdrop with clean framing */}
      <section className="relative overflow-hidden border-b border-border text-white">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{
            backgroundImage: theme === 'dark' ? "url('/Darkmode.webp')" : "url('/Lightmode.webp')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0D1F3F]/90 via-[#0D1F3F]/80 to-[#1D4ED8]/70" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 relative z-10 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              to="/education-scholarship"
              className="font-semibold text-blue-200 hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {t('nav.eduScholarTitle')}
            </Link>
            <span className="text-blue-300/60">/</span>
            <span className="font-semibold text-white">E-SCHOLAR Hub</span>
          </div>

          <h1 className="font-heading font-extrabold text-2xl sm:text-4xl tracking-tight text-white leading-tight max-w-3xl">
            E-SCHOLAR: Education &amp; Scholarship Services
          </h1>

          <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed max-w-2xl">
            Start a scholarship application, track your six-stage verification progress, renew your active grant, or inspect official QCYDO guidelines.
          </p>
        </div>
      </section>

      {/* Main E-Services Action Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8 pb-16">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
            Student Service Gateway
          </p>
          <h2 className="font-heading font-bold text-xl sm:text-2xl text-foreground">
            Choose a Service
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Manage your scholarship application, browse open tracks, or access your student portal.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Card 1: Scholar Dashboard */}
          <Card hoverEffect className="flex flex-col justify-between">
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="h-11 w-11 rounded-2xl bg-primary text-white flex items-center justify-center shrink-0">
                  <LayoutDashboard className="h-5 w-5" />
                </div>
                <Badge variant="primary" size="sm">
                  Scholar Portal
                </Badge>
              </div>
              <CardTitle className="text-lg">Scholar Dashboard</CardTitle>
              <CardDescription className="text-xs sm:text-sm leading-relaxed">
                View your application progress timeline, upload vault documents, check deadlines, and open your Digital Scholar ID.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Link to="/dashboard">
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  className="w-full"
                >
                  Open Student Dashboard
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card 2: New Application */}
          {!activeApp && (
            <Card hoverEffect className="flex flex-col justify-between">
              <CardHeader className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary border border-blue-200/70 dark:border-blue-900 flex items-center justify-center shrink-0">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <Badge variant="info" size="sm">
                    New Applicants
                  </Badge>
                </div>
                <CardTitle className="text-lg">New Application</CardTitle>
                <CardDescription className="text-xs sm:text-sm leading-relaxed">
                  Apply for Academic Year 2026–2027 scholarship tracks. Review eligibility criteria and submit your required documents online.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0 space-y-2.5">
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleStartNewApplication}
                  isLoading={isCheckingApp}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  className="w-full"
                >
                  {isCheckingApp ? 'Checking Records...' : 'Start New Application'}
                </Button>
                <Link
                  to="/scholar-prog-available"
                  className="block text-center text-xs font-semibold text-primary hover:underline"
                >
                  Browse Available Programs →
                </Link>
              </CardContent>
            </Card>
          )}

          {/* Card 3: Renewal Application */}
          {isRenewalWindowOpen && (
            <Card hoverEffect className="flex flex-col justify-between">
              <CardHeader className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-11 w-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900 flex items-center justify-center shrink-0">
                    <RotateCw className="h-5 w-5" />
                  </div>
                  <Badge variant="success" size="sm">
                    Renewal Open
                  </Badge>
                </div>
                <CardTitle className="text-lg">Renewal Application</CardTitle>
                <CardDescription className="text-xs sm:text-sm leading-relaxed">
                  Submit semestral renewal with your updated GWA transcript and Certificate of Registration (COR).
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Link to="/renewal">
                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<RotateCw className="h-4 w-4" />}
                    className="w-full"
                  >
                    Submit Renewal
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* Card 4: Alumni Info Sheet */}
          {isConfirmedGraduate && (
            <Card hoverEffect className="flex flex-col justify-between">
              <CardHeader className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-11 w-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-900 flex items-center justify-center shrink-0">
                    <Users className="h-5 w-5" />
                  </div>
                  <Badge variant="secondary" size="sm">
                    Graduates
                  </Badge>
                </div>
                <CardTitle className="text-lg">QCSP Alumni Info Sheet</CardTitle>
                <CardDescription className="text-xs sm:text-sm leading-relaxed">
                  Official graduate tracer sheet for QCSP alumni to share employment and career updates.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setIsAlumniModalOpen(true)}
                  leftIcon={<UserCheck className="h-4 w-4" />}
                  className="w-full"
                >
                  Open Alumni Sheet
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Card 5: Official Scholar E-Guide */}
          <Card hoverEffect className="flex flex-col justify-between">
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="h-11 w-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-foreground flex items-center justify-center shrink-0">
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
                <Badge variant="outline" size="sm">
                  Guidelines
                </Badge>
              </div>
              <CardTitle className="text-lg">Scholar E-Guide &amp; Programs</CardTitle>
              <CardDescription className="text-xs sm:text-sm leading-relaxed">
                Check grant amounts, GWA requirements, and official documentary checklists before applying.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0 flex flex-col sm:flex-row gap-2">
              <Link to="/scholar-eguide" className="flex-1">
                <Button variant="outline" size="md" leftIcon={<FileText className="h-4 w-4" />} className="w-full">
                  E-Guide
                </Button>
              </Link>
              <Link to="/scholar-prog-available" className="flex-1">
                <Button variant="secondary" size="md" className="w-full">
                  Programs
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Official Pop-up Announcement Modal (preserved /pop-up.webp asset) */}
      {showPopup && (
        <div
          onClick={() => setShowPopup(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl max-h-[88vh] flex items-center justify-center cursor-default"
          >
            <button
              type="button"
              onClick={() => setShowPopup(false)}
              aria-label="Close Announcement"
              className="absolute -top-3 -right-3 z-20 h-10 w-10 rounded-full bg-slate-900 text-white hover:bg-rose-600 border-2 border-white shadow-xl flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <img
              src="/pop-up.webp"
              alt="QCSP Scholarship Announcement"
              className="max-w-full max-h-[85vh] w-auto h-auto object-contain rounded-2xl shadow-2xl border border-white/20"
            />
          </div>
        </div>
      )}

      <QCSPAlumniModal isOpen={isAlumniModalOpen} onClose={() => setIsAlumniModalOpen(false)} />

      {/* Active Application Warning Modal */}
      {blockedModalOpen && activeApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200 dark:border-amber-800">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-base text-foreground leading-snug">
                    Active Scholarship Application Found
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Quezon City Scholarship Program (QCSP) Policy
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setBlockedModalOpen(false)}
                className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-2xl space-y-2 text-xs text-amber-900 dark:text-amber-200">
              <p className="font-semibold">You currently have an active application on file:</p>
              <div className="bg-card p-3 rounded-xl border border-border space-y-1">
                <p className="font-bold text-foreground text-xs">
                  {activeApp.program_name ||
                    activeApp.scholarshipTitle ||
                    'Quezon City Scholarship Program (QCSP)'}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <span>Status:</span>
                  <span className="font-semibold text-primary capitalize">
                    {activeApp.status || 'Under Review'}
                  </span>
                  <span>•</span>
                  <span className="font-mono">{activeApp.id}</span>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed">
                Applicants may only hold one active scholarship application at a time while evaluation is in progress.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setBlockedModalOpen(false)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/dashboard')}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Track My Application
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EScholarPage;
