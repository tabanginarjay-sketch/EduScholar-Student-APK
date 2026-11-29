import {
  Bell,
  Menu,
  ChevronDown,
  CheckCheck,
  Sun,
  Moon,
  User as UserIcon,
  Palette,
  Lock,
  LogOut,
  CreditCard,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import {
  getSystemNotifications,
  saveSystemNotifications,
  mergeNotifications,
} from '../../utils/systemNotifications';
import {
  markAllNotificationsRead,
  markNotificationRead,
  getMyNotifications,
} from '../../api/notifications';
import { NotificationDetailModal } from '../notifications/NotificationDetailModal';
import type { AppNotification } from '../../types';

interface AppHeaderProps {
  onMenu: () => void;
}

function getUserInitials(name?: string): string {
  if (!name || !name.trim()) return 'ST';
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => !w.endsWith('.'));
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return (name[0] || 'S').toUpperCase();
}

export function AppHeader({ onMenu }: AppHeaderProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, isTagalog } = useLanguage();
  const [open, setOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [eservicesOpen, setEservicesOpen] = useState(false);
  const [selectedNotif, setSelectedNotif] = useState<AppNotification | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    getSystemNotifications(user)
  );

  const isStudent = !user?.role || user.role === 'student';
  const displayName = user?.name?.trim() || 'Student Account';
  const displaySubtitle = isStudent
    ? user?.student_id ||
      user?.studentId ||
      user?.application_code ||
      user?.reference_id ||
      user?.email ||
      'Verified Student'
    : (user?.role || 'Staff').replace('_', ' ');

  useEffect(() => {
    let isMounted = true;
    const refresh = async () => {
      const localScoped = getSystemNotifications(user);
      try {
        const res = await getMyNotifications();
        if (
          isMounted &&
          res.data?.notifications &&
          Array.isArray(res.data.notifications)
        ) {
          const merged = mergeNotifications(localScoped, res.data.notifications);
          setNotifications(merged);
          return;
        }
      } catch {
        // Fallback to local scoped notifications
      }
      if (isMounted) {
        setNotifications(localScoped);
      }
    };

    refresh();
    window.addEventListener('qc_new_notification', refresh);
    return () => {
      isMounted = false;
      window.removeEventListener('qc_new_notification', refresh);
    };
  }, [user]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(updated);
    saveSystemNotifications(updated);
    try {
      await markAllNotificationsRead();
    } catch {
      // local state already updated
    }
  };

  const handleSelectNotification = async (notif: AppNotification) => {
    if (!notif.read) {
      const updated = notifications.map((item) =>
        item.id === notif.id ? { ...item, read: true } : item
      );
      setNotifications(updated);
      saveSystemNotifications(updated);
      try {
        await markNotificationRead(notif.id);
      } catch {
        // local state updated
      }
    }
    setSelectedNotif(notif);
    setNotifOpen(false);
  };

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (notifOpen && !target.closest('.notif-panel') && !target.closest('.notif-trigger')) {
        setNotifOpen(false);
      }
      if (eservicesOpen && !target.closest('.dropdown-eservices')) {
        setEservicesOpen(false);
      }
      if (open && !target.closest('.user-menu-dropdown')) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [notifOpen, eservicesOpen, open]);

  return (
    <header className="w-full h-16 shrink-0 flex items-center justify-between border-b border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 sm:px-5 lg:px-6 text-slate-900 dark:text-slate-100 sticky top-0 z-30 transition-colors duration-200">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Toggle Navigation Sidebar"
          title="Toggle Navigation Sidebar"
          className="h-10 w-10 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Mobile Brand Identity */}
        <Link to="/dashboard" className="flex lg:hidden items-center gap-2 min-w-0">
          <img
            src="/logo-system.webp"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/logo-system.png';
            }}
            alt="GovServe Logo"
            className="h-8 w-8 object-contain rounded-full border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800 shrink-0"
          />
          <div className="min-w-0 leading-tight">
            <span className="font-heading font-extrabold text-sm text-[#0d1f3f] dark:text-white block truncate">
              EduScholar
            </span>
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 hidden xs:block truncate">
              GovServe QC
            </span>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden lg:flex items-center gap-1">
          <Link
            to="/"
            className="flex items-center px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {t('nav.home')}
          </Link>

          {!user && (
            <div className="relative dropdown-eservices">
              <button
                type="button"
                onClick={() => setEservicesOpen(!eservicesOpen)}
                className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>{t('nav.eservices')}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {eservicesOpen && (
                <div className="absolute left-0 top-11 w-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden z-50 p-2">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 rounded-xl mb-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {t('nav.available')}
                    </p>
                  </div>
                  <Link
                    to="/education-scholarship"
                    onClick={() => setEservicesOpen(false)}
                    className="block p-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80 hover:bg-blue-100/80 transition-colors"
                  >
                    <p className="text-xs font-bold text-blue-900 dark:text-blue-200">
                      {t('nav.eduScholarTitle')}
                    </p>
                    <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                      E-SCHOLAR Hub, LGU QC Grants
                    </p>
                  </Link>
                </div>
              )}
            </div>
          )}

          <a
            href="/citizens_charter.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <span>{isTagalog ? 'Karta ng Mamamayan' : t('nav.charter')}</span>
          </a>
        </nav>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="hidden sm:block">
          <LanguageSwitcher />
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="h-10 w-10 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen(!notifOpen)}
            aria-label="Open Notifications"
            title="Notifications"
            className="notif-trigger relative h-10 w-10 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="notif-panel fixed sm:absolute right-3 sm:right-0 top-16 sm:top-12 w-[calc(100vw-24px)] max-w-sm sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-large z-50">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 mb-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white">
                    Notifications
                  </h3>
                  {unreadCount > 0 && (
                    <span className="bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                {notifications.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 py-8">
                    No notifications right now.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleSelectNotification(n)}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs transition-colors cursor-pointer hover:border-blue-300 dark:hover:border-blue-700 ${
                        n.read
                          ? 'bg-white dark:bg-slate-800/50 border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          : 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-200/80 dark:border-blue-900/60 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="font-bold text-slate-900 dark:text-white leading-snug line-clamp-1">
                          {n.title}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">{n.date}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug line-clamp-2">
                        {n.message}
                      </p>
                    </button>
                  ))
                )}
              </div>

              <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                <Link
                  to="/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  Open Notification Center →
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

        {/* User Menu Dropdown */}
        <div className="relative user-menu-dropdown">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label="Account Menu"
            className="flex items-center gap-2 rounded-xl p-1 sm:pl-2 sm:pr-1.5 transition-colors cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
          >
            <div className="text-right hidden md:block leading-tight max-w-[150px]">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate font-heading">
                {displayName}
              </p>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {displaySubtitle}
              </p>
            </div>

            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={displayName}
                className="h-8 w-8 rounded-full object-cover ring-2 ring-slate-200 dark:ring-slate-700 shrink-0"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0d1f3f] dark:bg-blue-600 font-bold text-xs text-white shrink-0">
                {getUserInitials(user?.name)}
              </div>
            )}

            <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block shrink-0" />
          </button>

          {open && (
            <div className="absolute right-0 top-12 w-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-large z-50">
              <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 mb-1 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-blue-600 dark:text-blue-400 font-mono font-semibold truncate mt-0.5">
                  {displaySubtitle}
                </p>
                {user?.email && (
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">{user.email}</p>
                )}
              </div>

              <div className="space-y-0.5 py-1">
                {isStudent && (
                  <Link
                    to="/student/registry"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                  >
                    <CreditCard className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Digital Scholar ID</span>
                  </Link>
                )}

                <Link
                  to="/profile-management"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <UserIcon className="h-4 w-4 text-slate-500" />
                  <span>Profile & Account</span>
                </Link>

                <Link
                  to="/profile-management?tab=appearance"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <Palette className="h-4 w-4 text-slate-500" />
                  <span>Appearance & Theme</span>
                </Link>

                <Link
                  to="/profile-management?tab=security"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <Lock className="h-4 w-4 text-slate-500" />
                  <span>Security & Password</span>
                </Link>

                <Link
                  to="/notifications"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <Bell className="h-4 w-4 text-slate-500" />
                  <span>Notifications</span>
                </Link>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-1 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 cursor-pointer transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t('nav.signout')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <NotificationDetailModal
        notification={selectedNotif}
        isOpen={Boolean(selectedNotif)}
        onClose={() => setSelectedNotif(null)}
        userRole={user?.role}
      />
    </header>
  );
}
