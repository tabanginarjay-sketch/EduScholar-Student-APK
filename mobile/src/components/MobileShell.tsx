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
import { playSound } from '../utils/soundManager';
import { DURATION } from '../utils/motion';
import { getInitials } from '../utils/sixStage';
import {
  OfflineBanner,
  NotificationBellButton,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  EASE_SMOOTH,
} from './MotionPrimitives';
import { AskGovServeAssistant } from './LiquidGlassPrimitives';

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
    <div className="mobile-shell-frame liquid-glass-canvas min-h-[100dvh] text-foreground flex flex-col relative">
      <OfflineBanner />

      {/* Main Tab Top Bar (GovServe logo ONLY; cohesive Blue Liquid Glass across primary tabs) */}
      {isTabRoute && !isHomeRoute && (
        <header className="sticky top-0 z-30 safe-top px-3 pt-2.5 pb-1.5 bg-gradient-to-b from-[var(--bg-app)]/92 via-[var(--bg-app)]/65 to-transparent">
          <div className="glass-surface rounded-[22px] h-14 px-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
              <div className="h-9 w-9 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(29,78,216,0.38)] ring-2 ring-[#1D4ED8]/20 dark:ring-sky-400/30">
                <img
                  src="/logo-system.webp"
                  alt="GovServe"
                  className="h-full w-full object-contain rounded-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-heading font-extrabold text-[14.5px] leading-none tracking-tight text-foreground truncate">
                  EduScholar
                </p>
                <p className="text-[10px] text-[#1D4ED8] dark:text-sky-300 font-bold mt-1 truncate">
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
                className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full glass-tile inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Moon className="h-4 w-4 text-[#1D4ED8]" />
                )}
              </motion.button>

              <NotificationBellButton
                variant="adaptive"
                unreadCount={unreadCount}
                onClick={() => navigate('/notifications')}
                className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9"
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
                className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] ring-2 ring-white dark:ring-sky-300/35 text-white text-xs font-extrabold inline-flex items-center justify-center overflow-hidden cursor-pointer shadow-xs"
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
          isHomeRoute
            ? 'pb-[calc(134px+env(safe-area-inset-bottom,0px))]'
            : isTabRoute
            ? 'pb-[calc(96px+env(safe-area-inset-bottom,0px))]'
            : 'pb-6'
        }`}
      >
        <motion.div
          key={location.pathname}
          initial={
            prefersReduced
              ? false
              : isTabSwitch || slideDir === 0
              ? { opacity: 0.72 }
              : { opacity: 0, x: slideDir * 18 }
          }
          animate={{ opacity: 1, x: 0 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : isTabSwitch || slideDir === 0
              ? { duration: DURATION.pageTab, ease: EASE_SMOOTH }
              : { duration: DURATION.pageStack, ease: EASE_SMOOTH }
          }
          className="flex-1 flex flex-col will-change-transform"
        >
          <Outlet />
        </motion.div>
      </main>

      {/* Ask GovServe Floating Glass Integration Point (Home Screen) */}
      {isHomeRoute && <AskGovServeAssistant navContracted={navHidden} />}

      {/* Futuristic Blue Liquid Glass Floating Bottom Navigation (Gentle Contract on Scroll) */}
      {isTabRoute && (
        <motion.nav
          aria-label="Primary student navigation"
          data-nav-hidden={navHidden ? 'true' : 'false'}
          initial={false}
          animate={
            prefersReduced
              ? { y: 0, scale: 1 }
              : {
                  y: navHidden ? 5 : 0,
                  scale: navHidden ? 0.91 : 1,
                }
          }
          transition={
            prefersReduced
              ? { duration: 0 }
              : SPRING_GENTLE
          }
          className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none safe-bottom will-change-transform origin-bottom"
        >
          <div className="w-full max-w-[430px] mx-auto px-3 pb-2.5 pt-1">
            <div
              className={`pointer-events-auto glass-dock rounded-[26px] px-1.5 transition-[padding,box-shadow] duration-200 ${
                navHidden ? 'py-1 opacity-95' : 'py-1.5 opacity-100'
              }`}
            >
              <div className="grid grid-cols-5">
                {BOTTOM_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = location.pathname === tab.path;
                  return (
                    <motion.button
                      key={tab.path}
                      whileTap={prefersReduced ? undefined : { scale: 0.93 }}
                      type="button"
                      aria-label={tab.label}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        if (!active) {
                          hapticSelection();
                          playSound('buttonPress', { fromUserGesture: true });
                          navigate(tab.path);
                        } else {
                          tapHaptic();
                        }
                      }}
                      className={`relative flex flex-col items-center justify-center rounded-2xl transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                        navHidden ? 'min-h-[42px] gap-0' : 'min-h-[52px] gap-0.5'
                      } ${
                        active
                          ? 'text-[#1D4ED8] dark:text-sky-200'
                          : 'text-muted hover:text-foreground'
                      }`}
                    >
                      {active && (
                        <>
                          <motion.span
                            layoutId="eduscholarActiveNavPill"
                            transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                            className="absolute inset-0.5 rounded-[18px] bg-gradient-to-b from-blue-500/18 to-blue-600/10 dark:from-blue-400/25 dark:to-blue-500/12 border border-blue-400/40 dark:border-sky-300/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(191,219,254,0.28)]"
                          />
                          <motion.span
                            layoutId="eduscholarActiveNavBar"
                            transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                            className="absolute top-1 left-1/2 -translate-x-1/2 h-[2.5px] w-6 rounded-full bg-gradient-to-r from-[#2563EB] via-[#60A5FA] to-[#1D4ED8] z-10"
                          />
                        </>
                      )}
                      <span className="relative z-10 flex flex-col items-center justify-center gap-0.5 pt-0.5">
                        <motion.span
                          animate={
                            prefersReduced
                              ? undefined
                              : { scale: active ? 1.08 : 1, y: active && !navHidden ? -1 : 0 }
                          }
                          transition={SPRING_GENTLE}
                          className="inline-flex items-center justify-center"
                        >
                          <Icon
                            className="h-[19px] w-[19px]"
                            strokeWidth={active ? 2.4 : 1.9}
                          />
                        </motion.span>
                        <span
                          className={`text-[10px] leading-none transition-all duration-200 overflow-hidden ${
                            navHidden
                              ? 'max-h-0 opacity-0 mt-0'
                              : 'max-h-4 opacity-100 mt-0.5'
                          } ${active ? 'font-extrabold' : 'font-semibold'}`}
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
