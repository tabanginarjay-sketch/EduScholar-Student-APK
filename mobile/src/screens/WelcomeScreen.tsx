import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  FolderLock,
  IdCard,
  ArrowRight,
  CheckCircle2,
  QrCode,
  Camera,
  ShieldCheck,
} from 'lucide-react';
import { MobileButton } from '../components/MobilePrimitives';
import { tapHaptic } from '../utils/serverConfig';

export const ONBOARDING_KEY = 'eduscholar_mobile_onboarded';

const SLIDES = [
  {
    badge: '6-Stage Live Tracker',
    title: 'Track Your QC Scholarship in Real Time',
    description:
      'Follow every verification milestone from submission and document screening to board approval and Treasury disbursement.',
    accent: 'from-blue-500 to-indigo-600',
    icon: Compass,
    preview: (
      <div className="w-full rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-md space-y-3 text-left">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-blue-200 uppercase tracking-wider">
            QC Excel Scholarship
          </span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[10px] font-bold">
            Stage 4 of 6
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((s) => (
            <div
              key={s}
              className={`h-2 rounded-full ${
                s <= 3 ? 'bg-emerald-400' : s === 4 ? 'bg-amber-400' : 'bg-white/20'
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-blue-100">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>School endorsement verified • Exam ready</span>
        </div>
      </div>
    ),
  },
  {
    badge: 'Smart Document Vault',
    title: 'Snap & Upload Requirements Easily',
    description:
      'Keep your QCitizen ID, COR, grades, and barangay residency organized with instant readiness checks and camera uploads.',
    accent: 'from-emerald-500 to-teal-600',
    icon: FolderLock,
    preview: (
      <div className="w-full rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-md space-y-2.5 text-left">
        {[
          { name: 'Certificate of Registration (COR)', ok: true },
          { name: 'Barangay Certificate of Residency', ok: true },
          { name: 'Official Grades (COG)', ok: false },
        ].map((doc) => (
          <div
            key={doc.name}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/8"
          >
            <span className="text-xs font-semibold text-white truncate">{doc.name}</span>
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                doc.ok
                  ? 'bg-emerald-400/20 text-emerald-200'
                  : 'bg-amber-400/20 text-amber-200'
              }`}
            >
              {doc.ok ? 'Verified' : 'Snap Photo'}
            </span>
          </div>
        ))}
        <div className="flex items-center gap-1.5 text-[11px] text-blue-200 pt-0.5">
          <Camera className="h-3.5 w-3.5 text-amber-300" />
          <span>Supports direct phone camera capture &amp; PDF files</span>
        </div>
      </div>
    ),
  },
  {
    badge: 'Official QCYDO Pass',
    title: 'Your Digital Scholar ID in Your Pocket',
    description:
      'Access your official Quezon City GovServe Digital Scholar ID and high-contrast verification QR pass anytime you need it.',
    accent: 'from-amber-500 to-orange-500',
    icon: IdCard,
    preview: (
      <div className="w-full rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-md flex items-center justify-between gap-3 text-left">
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[10px] font-bold">
            <ShieldCheck className="h-3 w-3" /> Verified Scholar
          </div>
          <p className="font-heading font-extrabold text-sm text-white truncate">
            Official GovServe QR Pass
          </p>
          <p className="text-[11px] text-blue-200 leading-snug">
            Tap to flip front &amp; back for instant registrar or Treasury scanning.
          </p>
        </div>
        <div className="h-16 w-16 rounded-2xl bg-white text-navy flex items-center justify-center shrink-0 shadow-md">
          <QrCode className="h-10 w-10" />
        </div>
      </div>
    ),
  },
];

export const WelcomeScreen: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const finish = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {}
    navigate('/login', { replace: true });
  };

  const current = SLIDES[step];
  const Icon = current.icon;
  const isLast = step === SLIDES.length - 1;

  return (
    <div className="mobile-shell-frame min-h-[100dvh] hero-navy-mesh text-white flex flex-col justify-between px-5 pt-4 pb-6 safe-top safe-bottom">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/12 border border-white/18">
            <img
              src="/logo-system.webp"
              alt="GovServe"
              className="h-6 w-6 rounded-full bg-white object-contain p-0.5"
            />
            <img
              src="/qc_seal.webp"
              alt="Quezon City"
              className="h-6 w-6 rounded-full bg-white object-contain p-0.5"
            />
          </div>
          <span className="font-heading font-extrabold text-sm tracking-tight">EduScholar</span>
        </div>

        <button
          type="button"
          onClick={() => {
            tapHaptic();
            finish();
          }}
          className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-bold text-blue-100 active:bg-white/20 cursor-pointer"
        >
          Skip
        </button>
      </div>

      {/* Center Slide Stage */}
      <div key={step} className="screen-enter my-auto py-6 flex flex-col items-center text-center space-y-5">
        <div
          className={`h-16 w-16 rounded-[22px] bg-gradient-to-br ${current.accent} shadow-lg flex items-center justify-center ring-4 ring-white/15`}
        >
          <Icon className="h-8 w-8 text-white" />
        </div>

        <div className="space-y-2.5 max-w-[320px]">
          <span className="inline-block px-3 py-1 rounded-full bg-white/12 border border-white/18 text-[11px] font-bold text-amber-200 tracking-wide">
            {current.badge}
          </span>
          <h1 className="font-heading font-extrabold text-[24px] leading-tight tracking-tight text-white">
            {current.title}
          </h1>
          <p className="text-xs text-blue-100/85 leading-relaxed">{current.description}</p>
        </div>

        <div className="w-full pt-1">{current.preview}</div>
      </div>

      {/* Footer Step Dots & CTA */}
      <div className="space-y-4">
        <div className="flex items-center justify-center gap-2">
          {SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => setStep(i)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                i === step ? 'w-7 bg-amber-400' : 'w-2 bg-white/30'
              }`}
            />
          ))}
        </div>

        <MobileButton
          size="lg"
          variant="primary"
          className="w-full !bg-white !bg-none !text-navy !shadow-xl"
          onClick={() => {
            if (isLast) finish();
            else setStep((s) => s + 1);
          }}
        >
          <span>{isLast ? 'Get Started' : 'Continue'}</span>
          <ArrowRight className="h-4 w-4" />
        </MobileButton>

        <p className="text-[10px] text-center text-blue-200/70">
          Quezon City Youth Development Office • Official GovServe Student App
        </p>
      </div>
    </div>
  );
};
