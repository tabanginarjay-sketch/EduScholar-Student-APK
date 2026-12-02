import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Smartphone, Copy, Check, QrCode, Sun, Moon, X, Wifi } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { isNativeAndroid } from '../utils/serverConfig';
import { useTheme } from '../context/ThemeContext';

const PHONE_SCREEN_WIDTH = 390;
const PHONE_SCREEN_HEIGHT = 844;
const PHONE_BEZEL_PX = 10;
const PHONE_OUTER_WIDTH = PHONE_SCREEN_WIDTH + PHONE_BEZEL_PX * 2; // 410px
const PHONE_OUTER_HEIGHT = PHONE_SCREEN_HEIGHT + PHONE_BEZEL_PX * 2; // 864px

function formatDemoClock(date: Date): string {
  const hours = date.getHours() % 12 || 12;
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${mins}`;
}

function computeDesktopPhoneScale(): { isDesktop: boolean; scale: number } {
  if (typeof window === 'undefined') return { isDesktop: false, scale: 1 };
  const isDesktop = window.innerWidth >= 1024;
  if (!isDesktop) return { isDesktop: false, scale: 1 };

  // Keep true flagship 9:19.5 smartphone proportions (410x864) cleanly fitted inside any laptop/desktop height
  const maxAvailHeight = Math.max(460, window.innerHeight - 40);
  const maxAvailWidth = Math.max(260, window.innerWidth * 0.42);
  const scaleByH = maxAvailHeight / PHONE_OUTER_HEIGHT;
  const scaleByW = maxAvailWidth / PHONE_OUTER_WIDTH;
  const scale = Math.min(1, Math.max(0.56, Math.min(scaleByH, scaleByW)));
  return { isDesktop: true, scale };
}

/**
 * On wide desktop/laptop monitors (>= 1024px) in a web browser, renders the mobile app
 * inside a true-to-scale 9:19.5 flagship smartphone mockup (390x844 OLED screen) that scales
 * proportionally to fit laptop heights without ever looking stretched or chubby.
 *
 * On actual smartphones (< 1024px) or inside the native Capacitor Android APK,
 * renders the app 100% edge-to-edge full screen with zero bezel or side panel.
 */
export const DesktopShowcaseFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [layout, setLayout] = useState(() => computeDesktopPhoneScale());
  const [clockText, setClockText] = useState(() => formatDemoClock(new Date()));

  useEffect(() => {
    if (isNativeAndroid()) return;
    const onResize = () => setLayout(computeDesktopPhoneScale());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!layout.isDesktop) return;
    const tick = () => setClockText(formatDemoClock(new Date()));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [layout.isDesktop]);

  if (isNativeAndroid()) {
    return <>{children}</>;
  }

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5174';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      toast.success('App link copied! Paste it on your phone browser.');
      setTimeout(() => setCopied(false), 2400);
    } catch {
      toast.info(`Open on phone: ${appUrl}`);
    }
  };

  const isDark = theme === 'dark';
  const hasDarkTopCanopy = pathname === '/home' || pathname === '/welcome';
  const scaledWidth = Math.round(PHONE_OUTER_WIDTH * layout.scale);
  const scaledHeight = Math.round(PHONE_OUTER_HEIGHT * layout.scale);

  return (
    <div className="desktop-showcase-root min-h-[100dvh] w-full overflow-x-clip">
      {/* Desktop Showcase Wrapper (>= 1024px only) */}
      <div className="lg:min-h-[100dvh] lg:w-full lg:flex lg:items-center lg:justify-center lg:gap-12 xl:gap-16 lg:px-8 lg:py-4">
        {/* LEFT: True-Proportion 9:19.5 Flagship Smartphone Demo (Desktop Only) / Full-Screen (Mobile) */}
        <div
          className="w-full lg:shrink-0 lg:relative"
          style={
            layout.isDesktop
              ? { width: `${scaledWidth}px`, height: `${scaledHeight}px` }
              : undefined
          }
        >
          <div
            className="w-full lg:relative lg:origin-top-left"
            style={
              layout.isDesktop
                ? {
                    width: `${PHONE_OUTER_WIDTH}px`,
                    height: `${PHONE_OUTER_HEIGHT}px`,
                    transform: `scale(${layout.scale})`,
                  }
                : undefined
            }
          >
            {/* Realistic Metallic Hardware Side Buttons (Desktop Only) */}
            {layout.isDesktop && (
              <>
                {/* Left: Action button + Volume Up + Volume Down */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[3px] top-[118px] w-[3px] h-[28px] rounded-l-sm bg-gradient-to-b from-[#4B5D7A] via-[#27344B] to-[#1A2438] shadow-sm"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[3px] top-[168px] w-[3px] h-[52px] rounded-l-sm bg-gradient-to-b from-[#4B5D7A] via-[#27344B] to-[#1A2438] shadow-sm"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[3px] top-[232px] w-[3px] h-[52px] rounded-l-sm bg-gradient-to-b from-[#4B5D7A] via-[#27344B] to-[#1A2438] shadow-sm"
                />
                {/* Right: Power / Side button */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-[3px] top-[196px] w-[3px] h-[78px] rounded-r-sm bg-gradient-to-b from-[#4B5D7A] via-[#27344B] to-[#1A2438] shadow-sm"
                />
              </>
            )}

            {/* Outer Titanium Phone Chassis + Slim Obsidian Glass Bezel (Desktop Only) */}
            <div
              className={
                layout.isDesktop
                  ? 'w-full h-full rounded-[54px] p-[2px] bg-gradient-to-br from-[#526585] via-[#1C273B] to-[#3B4C69] shadow-[0_38px_90px_-18px_rgba(0,0,0,0.88),0_0_0_1px_rgba(255,255,255,0.12)]'
                  : 'w-full min-h-[100dvh]'
              }
            >
              <div
                className={
                  layout.isDesktop
                    ? 'w-full h-full rounded-[52px] p-[8px] bg-[#060911] ring-1 ring-inset ring-white/10'
                    : 'w-full min-h-[100dvh]'
                }
              >
                {/* Contained Phone OLED Viewport (390x844 true mobile screen on desktop) */}
                <div
                  id="mobile-viewport-root"
                  className={
                    layout.isDesktop
                      ? 'w-full h-full rounded-[44px] overflow-hidden relative [transform:translateZ(0)] bg-background'
                      : 'w-full min-h-[100dvh] overflow-x-clip bg-background'
                  }
                  style={
                    layout.isDesktop
                      ? ({
                          '--app-safe-top': '42px',
                          '--app-safe-bottom': '18px',
                        } as React.CSSProperties)
                      : undefined
                  }
                >
                  {/* Realistic Theme-Adaptive Phone Status Bar & Dynamic Island (Desktop Demo Only) */}
                  {layout.isDesktop && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-0 inset-x-0 z-[200] h-[42px] px-6 flex items-center justify-between select-none transition-colors duration-300 ${
                        isDark || hasDarkTopCanopy ? 'text-white' : 'text-[#0B1B38]'
                      }`}
                    >
                      <span className="text-[12.5px] font-bold tracking-tight tabular-nums leading-none">
                        {clockText}
                      </span>

                      {/* Dynamic Island / Front Camera Cutout Pill */}
                      <div className="absolute left-1/2 -translate-x-1/2 top-[9px] h-[24px] w-[96px] rounded-full bg-[#05070D] ring-1 ring-white/10 flex items-center justify-end pr-2.5 shadow-sm">
                        <span className="h-[10px] w-[10px] rounded-full bg-[#111A30] ring-1 ring-[#2B4375]/70 flex items-center justify-center">
                          <span className="h-[4px] w-[4px] rounded-full bg-[#3B82F6]/65" />
                        </span>
                      </div>

                      {/* Signal Bars + Wi-Fi + Battery Indicator */}
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-end gap-[1.5px] h-[10px]">
                          <span className="w-[2.5px] h-[4px] rounded-[1px] bg-current opacity-90" />
                          <span className="w-[2.5px] h-[6px] rounded-[1px] bg-current opacity-90" />
                          <span className="w-[2.5px] h-[8px] rounded-[1px] bg-current opacity-90" />
                          <span className="w-[2.5px] h-[10px] rounded-[1px] bg-current opacity-90" />
                        </div>
                        <Wifi className="h-[12px] w-[12px] stroke-[2.4]" />
                        <div className="flex items-center gap-[1.5px]">
                          <div className="w-[21px] h-[10.5px] rounded-[3px] border border-current/70 p-[1.5px] flex items-center">
                            <span className="h-full w-[82%] rounded-[1.5px] bg-current" />
                          </div>
                          <span className="w-[1.5px] h-[4.5px] rounded-r-sm bg-current/60" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Interactive Scrollable App Viewport */}
                  <div className="w-full min-h-[100dvh] lg:min-h-0 lg:h-full lg:overflow-y-auto no-scrollbar">
                    {children}
                  </div>

                  {/* Realistic Bottom Gesture Home Indicator Bar (Desktop Demo Only) */}
                  {layout.isDesktop && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-[7px] inset-x-0 z-[200] flex justify-center"
                    >
                      <span
                        className={`h-[4.5px] w-[124px] rounded-full transition-colors duration-300 ${
                          isDark ? 'bg-white/40' : 'bg-[#0B1B38]/30'
                        }`}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: GovServe · EduScholar Desktop Showcase & Phone Install Panel (Desktop >= 1024px Only) */}
        <aside className="hidden lg:flex flex-col max-w-[390px] text-white space-y-5 select-none">
          {/* Top Seal + Live Interactive Demo Pill + Preview Theme Switch */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-white p-1 shadow-lg ring-2 ring-white/15 flex items-center justify-center shrink-0">
                <img
                  src="/logo-system.webp"
                  alt="GovServe Seal"
                  className="h-full w-full object-contain rounded-full"
                />
              </div>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0F203D] border border-blue-400/25 text-xs font-bold text-blue-200 shadow-xs">
                <Smartphone className="h-3.5 w-3.5 text-sky-400" />
                <span>Interactive Mobile Demo</span>
              </span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch phone preview to Light Mode' : 'Switch phone preview to Dark Mode'}
              aria-label={isDark ? 'Switch phone preview to Light Mode' : 'Switch phone preview to Dark Mode'}
              className="h-9.5 w-9.5 rounded-full bg-[#0F203D] border border-white/15 text-blue-200 hover:bg-[#17305A] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4 text-sky-300" />
              )}
            </button>
          </div>

          {/* Headline & Architecture Summary */}
          <div className="space-y-2.5">
            <h1 className="font-heading font-extrabold text-[28px] xl:text-[30px] leading-[1.15] tracking-tight text-white">
              GovServe · EduScholar
              <br />
              Mobile for QC Students
            </h1>
            <p className="text-[13px] leading-relaxed text-slate-300/90">
              Built directly on the{' '}
              <span className="font-bold text-white">EduScholar Quezon City</span> scholarship
              architecture—official QCSP tracks, 6 QC districts &amp; barangays, 6-stage QCYDO
              milestone tracker, camera-ready Document Vault, and official GovServe Digital
              Scholar ID.
            </p>
          </div>

          {/* Install on Your Phone Card */}
          <div className="rounded-[22px] bg-[#0B172C]/90 border border-white/10 p-5 space-y-3.5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <p className="font-heading font-extrabold text-sm text-white">
                Install on Your Phone:
              </p>
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-sky-300 transition-colors cursor-pointer"
              >
                {showQr ? <X className="h-3 w-3" /> : <QrCode className="h-3 w-3" />}
                <span>{showQr ? 'Hide QR' : 'Scan QR'}</span>
              </button>
            </div>

            {showQr ? (
              <div className="flex flex-col items-center text-center gap-3 py-1">
                <div className="p-3 bg-white rounded-2xl shadow-md">
                  <QRCodeSVG value={appUrl} size={142} level="M" />
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Point your phone camera here to open EduScholar on mobile, or install the
                  Android APK (<span className="font-mono text-sky-300">EduScholar-Mobile-Debug.apk</span>).
                </p>
              </div>
            ) : (
              <ol className="space-y-2 text-[12.5px] text-slate-300 leading-relaxed list-decimal list-inside marker:text-sky-400 marker:font-bold">
                <li>
                  Open this link on <span className="font-semibold text-white">Android Chrome</span>{' '}
                  or <span className="font-semibold text-white">iPhone Safari</span> (or install the Android APK).
                </li>
                <li>
                  Tap <span className="font-bold text-white">Add to Home Screen</span> (or Install App).
                </li>
                <li>
                  Runs full-screen with your official <span className="font-semibold text-white">GovServe × EduScholar</span> icon.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#3B82F6] hover:to-[#2563EB] active:scale-[0.98] text-white font-bold text-sm shadow-[0_10px_24px_-6px_rgba(37,99,235,0.55)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-300" />
                  <span>App Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy App Link for Phone</span>
                </>
              )}
            </button>
          </div>

          {/* Subtle Official Seal Footer */}
          <div className="flex items-center gap-2.5 text-[11px] text-slate-400 px-1">
            <img
              src="/logo-system.webp"
              alt="GovServe"
              className="h-6 w-6 rounded-full bg-white p-0.5 object-contain"
            />
            <span>Quezon City Youth Development Office • Official GovServe Student Portal</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
