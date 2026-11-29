import React, { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Home, FileText, FolderLock, IdCard, LayoutGrid, Sun, Moon } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useTheme } from '../context/ThemeContext';
import { isNativeAndroid, tapHaptic } from '../utils/serverConfig';
import { getInitials } from '../utils/sixStage';
import {
  OfflineBanner,
  NotificationBellButton,
  SPRING_GENTLE,
  EASE_SMOOTH,
} from './MotionPrimitives';

const BOTTOM_TABS = [
  { path: '/home', label: 'Home', icon: Home },
  { path: '/applications', label: 'Applications', icon: FileText },
  { path: '/vault', label: 'Documents', icon: FolderLock },
  { path: '/scholar-id', label: 'Scholar ID', icon: IdCard },
  { path: '/more', label: 'More', icon: LayoutGrid },
] as const;

const TAB_INDEX: Record<string, number> = {
  '/home': 0,
  '/applications': 1,
  '/vault': 2,
  '/scholar-id': 3,
  '/more': 4,
};

const TAB_ROUTES = new Set<string>(BOTTOM_TABS.map((t) => t.path));

export const MobileShell: React.FC = () => {
  const { user } = useAuth();
  const { unreadCount } = useRealtime();
  const { theme, toggleTheme } = useTheme();
  const prefersReduced = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();

  const isTabRoute = TAB_ROUTES.has(location.pathname);
  const isHomeRoute = location.pathname === '/home';

  // Compute smooth directional navigation vector
  const prevPathRef = useRef<string>(location.pathname);
  const prevPath = prevPathRef.current;
  let slideDir = 0; // 0 = gentle fade/lift, 1 = slide from right, -1 = slide from left
  if (prevPath !== location.pathname) {
    const prevIdx = TAB_INDEX[prevPath];
    const nextIdx = TAB_INDEX[location.pathname];
    if (prevIdx !== undefined && nextIdx !== undefined) {
      slideDir = nextIdx > prevIdx ? 1 : -1;
    } else if (!isTabRoute) {
      slideDir = 1; // pushing into sub-screen
    } else {
      slideDir = -1; // returning from sub-screen
    }
  }

  useEffect(() => {
    prevPathRef.current = location.pathname;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    const inner = document.querySelector('#mobile-viewport-root > div');
    if (inner) inner.scrollTop = 0;
  }, [location.pathname]);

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
      <OfflineBanner />

      {/* Main Tab Top Bar (GovServe logo ONLY; Home integrates with its curved hero header) */}
      {isTabRoute && !isHomeRoute && (
        <header className="sticky top-0 z-30 hero-navy-mesh text-white safe-top shadow-sm">
          <div className="h-14 px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs ring-1 ring-amber-300/35">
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
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[9px] font-extrabold tracking-wider uppercase">
                    Student
                  </span>
                </div>
                <p className="text-[10.5px] text-blue-200/85 font-medium mt-0.5 truncate">
                  GovServe • Quezon City QCYDO
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <motion.button
                whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                type="button"
                data-compact-touch="true"
                aria-label="Toggle dark mode"
                onClick={() => {
                  tapHaptic();
                  toggleTheme();
                }}
                className="h-9 w-9 rounded-full bg-white/12 border border-white/18 hover:bg-white/20 active:bg-white/25 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Moon className="h-4 w-4 text-white" />
                )}
              </motion.button>

              <NotificationBellButton
                unreadCount={unreadCount}
                onClick={() => navigate('/notifications')}
              />

              <motion.button
                whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                type="button"
                data-compact-touch="true"
                aria-label="Profile and Settings"
                onClick={() => {
                  tapHaptic();
                  navigate('/profile');
                }}
                className="h-9 w-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 ring-2 ring-white/35 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-xs"
              >
                {user?.avatar ? (
                  <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
                ) : (
                  getInitials(user?.name)
                )}
              </motion.button>
            </div>
          </div>
        </header>
      )}

      {/* Active Mobile Screen Content with Lightweight, Reduced-Motion-Safe Transitions */}
      <main
        className={`flex-1 flex flex-col overflow-x-clip ${
          isTabRoute ? 'pb-[calc(94px+env(safe-area-inset-bottom,0px))]' : 'pb-6'
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={
              prefersReduced
                ? { opacity: 1, x: 0, y: 0 }
                : {
                    opacity: 0,
                    x: slideDir === 0 ? 0 : slideDir * 14,
                    y: slideDir === 0 ? 6 : 0,
                  }
            }
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 1, x: 0 }
                : {
                    opacity: 0,
                    x: slideDir === 0 ? 0 : slideDir * -10,
                  }
            }
            transition={{ duration: prefersReduced ? 0 : 0.18, ease: EASE_SMOOTH }}
            className="flex-1 flex flex-col"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Modern Floating Frosted-Glass Bottom Navigation Dock with Animated Active Highlight */}
      {isTabRoute && (
        <nav
          aria-label="Primary student navigation"
          className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none safe-bottom"
        >
          <div className="w-full max-w-[430px] mx-auto px-3 pb-2.5 pt-1">
            <div className="bg-surface/94 dark:bg-[#0F1B31]/95 backdrop-blur-xl border border-border/90 rounded-[24px] card-floating pointer-events-auto px-1.5 py-1.5">
              <div className="grid grid-cols-5">
                {BOTTOM_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = location.pathname === tab.path;
                  return (
                    <motion.button
                      key={tab.path}
                      whileTap={prefersReduced ? undefined : { scale: 0.94 }}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        tapHaptic();
                        if (!active) navigate(tab.path);
                      }}
                      className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-2xl transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                        active
                          ? 'text-primary dark:text-blue-300'
                          : 'text-muted hover:text-foreground'
                      }`}
                    >
                      {active && (
                        <>
                          <motion.span
                            layoutId="eduscholarActiveNavPill"
                            transition={prefersReduced ? { duration: 0 } : SPRING_GENTLE}
                            className="absolute inset-0 rounded-2xl bg-blue-50/95 dark:bg-blue-950/75 border border-blue-200/70 dark:border-blue-800/50"
                          />
                          <motion.span
                            layoutId="eduscholarActiveNavBar"
                            transition={prefersReduced ? { duration: 0 } : SPRING_GENTLE}
                            className="absolute top-1 left-1/2 -translate-x-1/2 h-[3px] w-6 rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#F59E0B] z-10"
                          />
                        </>
                      )}
                      <span className="relative z-10 flex flex-col items-center justify-center gap-0.5 pt-0.5">
                        <Icon
                          className={`h-[19px] w-[19px] transition-transform duration-200 ${
                            active ? 'scale-105 -translate-y-[1px]' : ''
                          }`}
                          strokeWidth={active ? 2.4 : 1.9}
                        />
                        <span
                          className={`text-[10.5px] leading-none mt-0.5 ${
                            active ? 'font-extrabold' : 'font-semibold'
                          }`}
                        >
                          {tab.label}
                        </span>
                      </span>
                    </motion.button>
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
