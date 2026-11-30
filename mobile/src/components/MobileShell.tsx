import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Home, FileText, FolderLock, IdCard, LayoutGrid, Sun, Moon } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useTheme } from '../context/ThemeContext';
import { isNativeAndroid, tapHaptic, hapticSelection } from '../utils/serverConfig';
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
  const { theme, toggleTheme, reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);
  const location = useLocation();
  const navigate = useNavigate();

  const isTabRoute = TAB_ROUTES.has(location.pathname);
  const isHomeRoute = location.pathname === '/home';

  // Hide-on-scroll bottom navigation state (GPU transform only; never hides under reduced motion)
  const [navHidden, setNavHidden] = useState(false);

  // Classify tab-to-tab instant crossfade vs sub-screen directional push/pop
  const prevPathRef = useRef<string>(location.pathname);
  const prevPath = prevPathRef.current;
  const prevIdx = TAB_INDEX[prevPath];
  const nextIdx = TAB_INDEX[location.pathname];
  const isTabSwitch =
    prevPath !== location.pathname && prevIdx !== undefined && nextIdx !== undefined;
  let slideDir = 0; // 1 = push into sub-screen, -1 = pop back to tab, 0 = tab crossfade
  if (prevPath !== location.pathname && !isTabSwitch) {
    slideDir = !isTabRoute ? 1 : -1;
  }

  useEffect(() => {
    prevPathRef.current = location.pathname;
    setNavHidden(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    const inner = document.querySelector('#mobile-viewport-root > div');
    if (inner) inner.scrollTop = 0;
  }, [location.pathname]);

  // Passive rAF-throttled hide-on-scroll listener for bottom dock
  useEffect(() => {
    if (!isTabRoute || prefersReduced) {
      setNavHidden(false);
      return;
    }

    let rafId = 0;
    const innerEl = document.querySelector('#mobile-viewport-root > div') as HTMLElement | null;
    let lastY = Math.max(window.scrollY || 0, innerEl?.scrollTop || 0);
    let anchorY = lastY;
    let baselineViewportH = window.visualViewport?.height || window.innerHeight;

    const getScrollMetrics = () => {
      const useInner = innerEl && innerEl.scrollHeight > innerEl.clientHeight + 2;
      if (useInner) {
        return {
          y: innerEl.scrollTop,
          maxScroll: innerEl.scrollHeight - innerEl.clientHeight,
        };
      }
      return {
        y: window.scrollY || 0,
        maxScroll: document.documentElement.scrollHeight - window.innerHeight,
      };
    };

    const evaluate = () => {
      rafId = 0;
      // Never hide while a BottomSheet, modal dialog, or virtual keyboard is open
      const modalOpen = Boolean(
        document.querySelector('[data-bottom-sheet-open="true"], [role="dialog"]')
      );
      const activeTag = document.activeElement?.tagName;
      const inputFocused =
        activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      const currentVpH = window.visualViewport?.height || window.innerHeight;
      const keyboardOpen = inputFocused || currentVpH < baselineViewportH - 140;

      if (modalOpen || keyboardOpen) {
        setNavHidden(false);
        return;
      }

      const { y, maxScroll } = getScrollMetrics();
      const deltaFromLast = y - lastY;
      lastY = y;

      // Always reveal near top or near bottom of page
      if (y <= 24 || maxScroll <= 40 || maxScroll - y <= 36) {
        anchorY = y;
        setNavHidden(false);
        return;
      }

      if (deltaFromLast > 0) {
        // Scrolling down
        if (y - anchorY >= 24) {
          setNavHidden(true);
          anchorY = y;
        }
      } else if (deltaFromLast < 0) {
        // Scrolling up
        if (anchorY - y >= 12) {
          setNavHidden(false);
          anchorY = y;
        }
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(evaluate);
    };

    const onResize = () => {
      const h = window.visualViewport?.height || window.innerHeight;
      if (h > baselineViewportH) baselineViewportH = h;
      onScroll();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    innerEl?.addEventListener('scroll', onScroll, { passive: true });
    window.visualViewport?.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('scroll', onScroll);
      innerEl?.removeEventListener('scroll', onScroll);
      window.visualViewport?.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isTabRoute, prefersReduced, location.pathname]);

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

      {/* Active Mobile Screen Content: Instant Zero-Lag Tab Crossfade + Directional Sub-Screen Slide */}
      <main
        className={`flex-1 flex flex-col overflow-x-clip ${
          isTabRoute ? 'pb-[calc(94px+env(safe-area-inset-bottom,0px))]' : 'pb-6'
        }`}
      >
        <motion.div
          key={location.pathname}
          initial={
            prefersReduced
              ? false
              : isTabSwitch || slideDir === 0
              ? { opacity: 0.72 }
              : { opacity: 0, x: slideDir * 14 }
          }
          animate={{ opacity: 1, x: 0 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : isTabSwitch || slideDir === 0
              ? { duration: 0.14, ease: EASE_SMOOTH }
              : { duration: 0.19, ease: EASE_SMOOTH }
          }
          className="flex-1 flex flex-col will-change-transform"
        >
          <Outlet />
        </motion.div>
      </main>

      {/* Modern Floating Frosted-Glass Bottom Navigation Dock (Hide-on-Scroll GPU Transform) */}
      {isTabRoute && (
        <motion.nav
          aria-label="Primary student navigation"
          data-nav-hidden={navHidden ? 'true' : 'false'}
          initial={false}
          animate={
            prefersReduced
              ? { y: '0%', opacity: 1 }
              : { y: navHidden ? '115%' : '0%', opacity: navHidden ? 0.92 : 1 }
          }
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: 0.22, ease: EASE_SMOOTH }
          }
          className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none safe-bottom will-change-transform"
        >
          <div className="w-full max-w-[430px] mx-auto px-3 pb-2.5 pt-1">
            <div
              className={`bg-surface/94 dark:bg-[#0F1B31]/95 backdrop-blur-xl border border-border/90 rounded-[24px] card-floating px-1.5 py-1.5 ${
                navHidden ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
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
                        if (!active) {
                          hapticSelection();
                          navigate(tab.path);
                        } else {
                          tapHaptic();
                        }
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
        </motion.nav>
      )}
    </div>
  );
};
