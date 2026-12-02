import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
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
import { EASE_SMOOTH, GovServeRibbonAccent } from '../components/MotionPrimitives';

export const ONBOARDING_KEY = 'eduscholar_mobile_onboarded';

const SLIDES = [
  {
    badge: '6-Stage Live Tracker',
    title: 'Track Your QC Scholarship in Real Time',
    description:
      'Follow every verification milestone from submission and document screening to board approval and Treasury disbursement.',
    photo: '/media/hero-campus.jpg',
    icon: Compass,
    pill: 'Stage 4 of 6 • Exam Ready',
    footerIcon: CheckCircle2,
    footerText: 'Real-time QCYDO & partner school sync',
  },
  {
    badge: 'Smart Document Vault',
    title: 'Snap & Upload Requirements Easily',
    description:
      'Keep your QCitizen ID, COR, grades, and barangay residency organized with instant readiness checks and direct camera uploads.',
    photo: '/media/program-tertiary.jpg',
    icon: FolderLock,
    pill: 'Auto-Compressed Camera Upload',
    footerIcon: Camera,
    footerText: 'Supports phone camera capture & PDFs',
  },
  {
    badge: 'Official QCYDO Pass',
    title: 'Your Digital Scholar ID in Your Pocket',
    description:
      'Access your official Quezon City GovServe Digital Scholar ID and high-contrast verification QR pass anytime you need it.',
    photo: '/media/program-shs.jpg',
    icon: IdCard,
    pill: 'Verified QCYDO QR Pass',
    footerIcon: QrCode,
    footerText: 'Tap to flip front & back for instant scanning',
  },
];

export const WelcomeScreen: React.FC = () => {
  const navigate = useNavigate();
  const [[step, dir], setStepDir] = useState<[number, number]>([0, 1]);

  const goTo = (next: number) => {
    if (next < 0 || next >= SLIDES.length) return;
    tapHaptic();
    setStepDir([next, next > step ? 1 : -1]);
  };

  const finish = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {}
    navigate('/login', { replace: true });
  };

  const current = SLIDES[step];
  const Icon = current.icon;
  const FooterIcon = current.footerIcon;
  const isLast = step === SLIDES.length - 1;

  return (
    <div className="mobile-shell-frame relative min-h-[100dvh] hero-navy-mesh text-white flex flex-col justify-between px-5 safe-pt-4 safe-pb-6 overflow-hidden">
      {/* Living GPU-Composited Royal Aurora Orbs */}
      <div
        aria-hidden="true"
        className="hero-orb-sky pointer-events-none absolute -top-16 -right-12 h-60 w-60 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.42)_0%,rgba(37,99,235,0.16)_52%,transparent_74%)] blur-[3px]"
      />
      <div
        aria-hidden="true"
        className="hero-orb-gold pointer-events-none absolute -bottom-16 -left-12 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.3)_0%,rgba(245,158,11,0.1)_48%,transparent_72%)] blur-[3px]"
      />
      {/* Top Bar */}
      <div className="flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center p-0.5 rounded-full bg-white ring-2 ring-amber-300/60 shadow-sm">
            <img
              src="/logo-system.webp"
              alt="GovServe"
              className="h-7 w-7 rounded-full bg-white object-contain p-0.5"
            />
          </div>
          <span className="font-heading font-extrabold text-sm tracking-tight">
            EduScholar <span className="gold-text-shimmer">QC</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            tapHaptic();
            finish();
          }}
          className="px-3.5 py-1.5 rounded-full bg-white/12 border border-white/15 text-xs font-bold text-blue-100 active:bg-white/20 cursor-pointer"
        >
          Skip
        </button>
      </div>

      {/* Swipeable Photo Slide Stage */}
      <div className="my-auto py-4 relative">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ duration: 0.28, ease: EASE_SMOOTH }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.22}
            onDragEnd={(_, info) => {
              if (info.offset.x < -55 && step < SLIDES.length - 1) goTo(step + 1);
              else if (info.offset.x > 55 && step > 0) goTo(step - 1);
            }}
            className="flex flex-col items-center text-center space-y-5 cursor-grab active:cursor-grabbing"
          >
            {/* Editorial Campus Photo Card */}
            <div className="w-full aspect-[16/10] rounded-[26px] overflow-hidden relative shadow-[0_20px_48px_-14px_rgba(0,0,0,0.55)] border border-white/20">
              <motion.img
                src={current.photo}
                alt={current.title}
                initial={{ scale: 1.08 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.65, ease: EASE_SMOOTH }}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09162F]/90 via-[#09162F]/20 to-transparent" />

              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#09162F]/75 backdrop-blur-md border border-white/20 text-[10px] font-extrabold text-amber-300 inline-flex items-center gap-1.5">
                <Icon className="h-3 w-3" />
                <span>{current.badge}</span>
              </div>

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-left">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/14 backdrop-blur-md border border-white/20 text-[11px] font-bold text-white">
                  <FooterIcon className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">{current.pill}</span>
                </div>
                <div className="h-8 w-8 rounded-full bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4 text-amber-300" />
                </div>
              </div>
            </div>

            <div className="space-y-2 max-w-[320px]">
              <h1 className="font-heading font-extrabold text-[23px] leading-tight tracking-tight text-white">
                {current.title}
              </h1>
              <p className="text-xs text-blue-100/85 leading-relaxed">{current.description}</p>
              <p className="text-[11px] font-semibold text-amber-200/90 pt-0.5">
                {current.footerText}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer Step Dots & CTA */}
      <div className="relative z-10 space-y-4">
        <div className="flex items-center justify-center gap-2">
          {SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => goTo(i)}
              className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                i === step ? 'w-8 bg-amber-400' : 'w-2 bg-white/30'
              }`}
            />
          ))}
        </div>

        <MobileButton
          size="lg"
          variant="primary"
          className="w-full !bg-white/95 !bg-none !text-[#0B1B38] !border-white/80 !shadow-[0_18px_40px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,1)] backdrop-blur-md"
          onClick={() => {
            if (isLast) finish();
            else goTo(step + 1);
          }}
        >
          <span>{isLast ? 'Get Started' : 'Continue'}</span>
          <ArrowRight className="h-4 w-4" />
        </MobileButton>

        <p className="text-[10px] text-center text-blue-200/70">
          Swipe left or right • Quezon City Youth Development Office
        </p>
      </div>

      {/* Living GovServe Flowing Wave Ribbon along Bottom Edge */}
      <GovServeRibbonAccent className="absolute inset-x-0 bottom-0 h-10 opacity-50" />
    </div>
  );
};
