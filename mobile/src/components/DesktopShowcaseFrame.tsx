import React, { useState } from 'react';
import { Smartphone, Copy, Check, QrCode, Sun, Moon, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { isNativeAndroid } from '../utils/serverConfig';
import { useTheme } from '../context/ThemeContext';

/**
 * On wide desktop monitors (>= 1024px) in a web browser, frames the mobile app
 * inside a realistic smartphone bezel paired with the GovServe EduScholar
 * mobile showcase & phone install panel.
 *
 * On actual smartphones (< 1024px) or inside the native Capacitor Android APK,
 * renders the app 100% edge-to-edge full screen with zero bezel or side panel.
 */
export const DesktopShowcaseFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme, toggleTheme } = useTheme();
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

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

  return (
    <div className="desktop-showcase-root min-h-[100dvh] w-full">
      {/* Desktop Showcase Wrapper (>= 1024px only) */}
      <div className="lg:min-h-[100dvh] lg:w-full lg:flex lg:items-center lg:justify-center lg:gap-12 lg:px-8 lg:py-6">
        {/* LEFT: Realistic Smartphone Bezel (Desktop Only) / Full-Screen (Mobile) */}
        <div className="lg:relative lg:w-[404px] lg:h-[min(820px,92dvh)] lg:rounded-[52px] lg:p-[11px] lg:bg-gradient-to-b lg:from-[#1B2D4B] lg:via-[#0F1E37] lg:to-[#0A1426] lg:ring-1 lg:ring-white/15 lg:shadow-[0_36px_95px_-20px_rgba(0,0,0,0.85)] lg:shrink-0">
          {/* Subtle Top Speaker Bar inside Bezel (Desktop Only) */}
          <div className="hidden lg:flex items-center justify-center pt-1.5 pb-2">
            <div className="h-[5px] w-24 rounded-full bg-[#243756] shadow-inner" />
          </div>

          {/* Contained Phone Screen Viewport (transform creates fixed containing block on desktop) */}
          <div
            id="mobile-viewport-root"
            className="w-full min-h-[100dvh] lg:min-h-0 lg:h-[calc(100%-22px)] lg:rounded-[40px] lg:overflow-hidden lg:relative lg:[transform:translateZ(0)] bg-background"
          >
            <div className="w-full min-h-[100dvh] lg:min-h-0 lg:h-full lg:overflow-y-auto no-scrollbar">
              {children}
            </div>
          </div>
        </div>

        {/* RIGHT: GovServe · EduScholar Desktop Showcase & Phone Install Panel (Desktop >= 1024px Only) */}
        <aside className="hidden lg:flex flex-col max-w-[390px] text-white space-y-6 select-none">
          {/* Top Seal + Phone-Only Pill + Preview Theme Switch */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-white p-1 shadow-lg ring-2 ring-white/15 flex items-center justify-center shrink-0">
                <img
                  src="/logo-system.webp"
                  alt="GovServe Seal"
                  className="h-full w-full object-contain rounded-full"
                />
              </div>
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0F203D] border border-blue-400/25 text-xs font-bold text-blue-200 shadow-xs">
                <Smartphone className="h-3.5 w-3.5 text-sky-400" />
                <span>Phone-Only Student App</span>
              </span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch phone preview to Light Mode' : 'Switch phone preview to Dark Mode'}
              className="h-9.5 w-9.5 rounded-full bg-[#0F203D] border border-white/15 text-blue-200 hover:bg-[#17305A] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4 text-sky-300" />
              )}
            </button>
          </div>

          {/* Headline & Architecture Summary */}
          <div className="space-y-3">
            <h1 className="font-heading font-extrabold text-[30px] leading-[1.15] tracking-tight text-white">
              GovServe · EduScholar
              <br />
              Mobile for QC Students
            </h1>
            <p className="text-[13.5px] leading-relaxed text-slate-300/90">
              Built directly on the{' '}
              <span className="font-bold text-white">EduScholar Quezon City</span> scholarship
              architecture—official QCSP tracks, 6 QC districts &amp; barangays, 6-stage QCYDO
              milestone tracker, camera-ready Document Vault, and official GovServe Digital
              Scholar ID.
            </p>
          </div>

          {/* Install on Your Phone Card */}
          <div className="rounded-[22px] bg-[#0B172C]/90 border border-white/10 p-5 space-y-4 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.65)] backdrop-blur-md">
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
                  <QRCodeSVG value={appUrl} size={148} level="M" />
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Point your phone camera here to open EduScholar on mobile, or install the
                  Android APK (<span className="font-mono text-sky-300">EduScholar-Mobile-Debug.apk</span>).
                </p>
              </div>
            ) : (
              <ol className="space-y-2 text-[13px] text-slate-300 leading-relaxed list-decimal list-inside marker:text-sky-400 marker:font-bold">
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
              className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#3B82F6] hover:to-[#2563EB] active:scale-[0.98] text-white font-bold text-sm shadow-[0_10px_24px_-6px_rgba(37,99,235,0.55)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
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
