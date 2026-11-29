import React, { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Home, GraduationCap, Compass, FolderLock, IdCard, Bell } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { isNativeAndroid, tapHaptic } from '../utils/serverConfig';
import { getInitials } from '../utils/sixStage';

const BOTTOM_TABS = [
  { path: '/home', label: 'Home', icon: Home },
  { path: '/opportunities', label: 'Programs', icon: GraduationCap },
  { path: '/tracker', label: 'Tracker', icon: Compass },
  { path: '/vault', label: 'Vault', icon: FolderLock },
  { path: '/scholar-id', label: 'Scholar ID', icon: IdCard },
] as const;

const TAB_ROUTES = new Set<string>(BOTTOM_TABS.map((t) => t.path));

export const MobileShell: React.FC = () => {
  const { user } = useAuth();
  const { unreadCount } = useRealtime();
  const location = useLocation();
  const navigate = useNavigate();

  const isTabRoute = TAB_ROUTES.has(location.pathname);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    SplashScreen.hide().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isNativeAndroid()) return;

    let removeListener: (() => Promise<void>) | undefined;
    CapApp.addListener('backButton', ({ canGoBack }) => {
      if (location.pathname === '/home') {
        CapApp.minimizeApp().catch(() => CapApp.exitApp().catch(() => {}));
      } else if (TAB_ROUTES.has(location.pathname)) {
        navigate('/home', { replace: true });
      } else if (canGoBack) {
        navigate(-1);
      } else {
        navigate('/home', { replace: true });
      }
    })
      .then((h) => {
        removeListener = () => h.remove();
      })
      .catch(() => {});

    return () => {
      removeListener?.().catch(() => {});
    };
  }, [location.pathname, navigate]);

  return (
    <div className="mobile-shell-frame min-h-[100dvh] bg-background text-foreground flex flex-col relative">
      {/* Main Tab Top App Bar (sub-screens render their own SubScreenHeader) */}
      {isTabRoute && (
        <header className="sticky top-0 z-30 bg-navy text-white safe-top shadow-xs">
          <div className="h-14 px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-full bg-white/15 p-1 flex items-center justify-center shrink-0">
                <img
                  src="/logo-system.webp"
                  alt="EduScholar"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="font-heading font-extrabold text-sm leading-none tracking-tight">
                  EduScholar
                </p>
                <p className="text-[10px] text-blue-200/80 font-medium mt-0.5 truncate">
                  Quezon City GovServe
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  tapHaptic();
                  navigate('/notifications');
                }}
                className="relative h-10 w-10 rounded-full bg-white/10 active:bg-white/20 inline-flex items-center justify-center cursor-pointer"
              >
                <Bell className="h-4.5 w-4.5 text-white" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                aria-label="Profile and Settings"
                onClick={() => {
                  tapHaptic();
                  navigate('/profile');
                }}
                className="h-9 w-9 rounded-full bg-blue-600 border-2 border-white/30 text-white text-xs font-bold inline-flex items-center justify-center overflow-hidden cursor-pointer"
              >
                {user?.avatar ? (
                  <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                ) : (
                  getInitials(user?.name)
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Active Mobile Screen Content */}
      <main
        className={`flex-1 flex flex-col ${
          isTabRoute ? 'pb-[calc(76px+env(safe-area-inset-bottom,0px))]' : 'pb-6'
        }`}
      >
        <div key={location.pathname} className="screen-enter flex-1 flex flex-col">
          <Outlet />
        </div>
      </main>

      {/* Fixed Native-Style Bottom Tab Navigation */}
      {isTabRoute && (
        <nav
          aria-label="Primary student navigation"
          className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none"
        >
          <div className="w-full max-w-[430px] mx-auto bg-surface/95 backdrop-blur-md border-t border-border/90 safe-bottom pointer-events-auto shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
            <div className="grid grid-cols-5 h-16 px-1">
              {BOTTOM_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = location.pathname === tab.path;
                return (
                  <button
                    key={tab.path}
                    type="button"
                    onClick={() => {
                      tapHaptic();
                      if (!active) navigate(tab.path);
                    }}
                    className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors cursor-pointer ${
                      active ? 'text-primary' : 'text-muted'
                    }`}
                  >
                    <span
                      className={`px-3 py-1 rounded-full transition-colors ${
                        active ? 'bg-blue-50 dark:bg-blue-950/70' : ''
                      }`}
                    >
                      <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.4 : 2} />
                    </span>
                    <span className={`text-[10px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      )}
    </div>
  );
};
