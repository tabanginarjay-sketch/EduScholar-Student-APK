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
  const isHomeRoute = location.pathname === '/home';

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
      {/* Main Tab Top Bar (Home integrates directly with its hero header for a seamless native look) */}
      {isTabRoute && !isHomeRoute && (
        <header className="sticky top-0 z-30 hero-navy-mesh text-white safe-top shadow-sm">
          <div className="h-14 px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs">
                <img
                  src="/logo-system.webp"
                  alt="GovServe"
                  className="h-full w-full object-contain rounded-full"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="font-heading font-extrabold text-[15px] leading-none tracking-tight">
                    EduScholar
                  </p>
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-200 text-[9px] font-extrabold tracking-wide uppercase">
                    QC
                  </span>
                </div>
                <p className="text-[10px] text-blue-200/85 font-medium mt-0.5 truncate">
                  Quezon City GovServe Student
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
                className="relative h-9.5 w-9.5 rounded-full bg-white/12 border border-white/15 active:bg-white/20 inline-flex items-center justify-center cursor-pointer"
              >
                <Bell className="h-4 w-4 text-white" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 ring-2 ring-[#0E244D] text-white text-[9px] font-extrabold flex items-center justify-center">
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
                className="h-9.5 w-9.5 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 ring-2 ring-white/35 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-xs"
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
          isTabRoute ? 'pb-[calc(94px+env(safe-area-inset-bottom,0px))]' : 'pb-6'
        }`}
      >
        <div key={location.pathname} className="screen-enter flex-1 flex flex-col">
          <Outlet />
        </div>
      </main>

      {/* Modern Floating Frosted-Glass Bottom Navigation Dock */}
      {isTabRoute && (
        <nav
          aria-label="Primary student navigation"
          className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none safe-bottom"
        >
          <div className="w-full max-w-[430px] mx-auto px-3 pb-2.5 pt-1">
            <div className="bg-surface/94 dark:bg-[#0F1A2E]/95 backdrop-blur-xl border border-border/90 rounded-[24px] card-floating pointer-events-auto px-1.5 py-1.5">
              <div className="grid grid-cols-5">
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
                      className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[50px] rounded-2xl transition-all cursor-pointer ${
                        active
                          ? 'text-primary bg-blue-50/90 dark:bg-blue-950/75'
                          : 'text-muted active:bg-surface-2'
                      }`}
                    >
                      <Icon
                        className={`h-[19px] w-[19px] transition-transform ${
                          active ? 'scale-105' : ''
                        }`}
                        strokeWidth={active ? 2.4 : 1.9}
                      />
                      <span
                        className={`text-[10px] leading-none mt-0.5 ${
                          active ? 'font-extrabold' : 'font-semibold'
                        }`}
                      >
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </nav>
      )}
    </div>
  );
};
