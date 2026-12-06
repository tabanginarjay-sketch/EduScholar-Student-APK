import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  RotateCw,
  QrCode,
  Copy,
  Download,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Camera,
  Sparkles,
  Wallet,
  Share2,
  MousePointerClick,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { getMyScholarRecord } from '../api/endpoints';
import type { ScholarRegistryRecord } from '../types';
import { formatCurrency, getInitials } from '../utils/sixStage';
import { tapHaptic, hapticSuccess, hapticError } from '../utils/serverConfig';
import { downloadOfficialQrPassPng } from '../utils/qrImageDecoder';
import { buildCacheKey, readScreenCache, writeScreenCache } from '../utils/screenCache';
import {
  MobileCard,
  MobileButton,
  StatusPill,
  BottomSheet,
  MobileLoading,
} from '../components/MobilePrimitives';
import {
  PullToRefresh,
  StaggerList,
  StaggerItem,
  GovServeRibbonAccent,
} from '../components/MotionPrimitives';
import { PrestigeTabHeroHeader } from '../components/PrestigeAuroraHeader';

export const ScholarIdScreen: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const cacheKey = useMemo(() => buildCacheKey('scholar_id', user?.id), [user?.id]);
  const cachedRecord = useMemo(
    () => readScreenCache<ScholarRegistryRecord | null>(cacheKey),
    [cacheKey]
  );
  const [record, setRecord] = useState<ScholarRegistryRecord | null>(() => cachedRecord);
  const [loading, setLoading] = useState(cachedRecord === null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showQrSheet, setShowQrSheet] = useState(false);
  const [showWalletSheet, setShowWalletSheet] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const exportQrSvgRef = useRef<SVGSVGElement | null>(null);

  const loadRecord = useCallback(async (isRefresh = false) => {
    if (!isRefresh && readScreenCache<ScholarRegistryRecord | null>(cacheKey) === null) {
      setLoading(true);
    }
    try {
      const res = await getMyScholarRecord();
      const next = res.data || null;
      setRecord(next);
      writeScreenCache(cacheKey, next);
    } catch {
      if (readScreenCache<ScholarRegistryRecord | null>(cacheKey) === null) {
        setRecord(null);
      }
    } finally {
      setLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    void loadRecord();
  }, [loadRecord]);

  const studentId =
    record?.student_id ||
    user?.student_id ||
    user?.studentId ||
    user?.application_code ||
    `QC-${user?.id ?? 'PENDING'}`;
  const fullName = record?.full_name || user?.name || 'EduScholar Student';
  const school = record?.school || user?.department || 'Quezon City Partner Institution';
  const programName = record?.program_name || 'Quezon City Scholarship Program';
  const currentTerm = record?.current_term || user?.financialAidYear || 'AY 2026-2027';
  const statusLabel = record?.status || user?.status || 'Registered Applicant';
  const avatar = user?.avatar || record?.avatar;
  const phone = record?.phone || user?.phone || 'Not provided yet';
  const addressLine = record?.barangay
    ? `Brgy. ${record.barangay}, Quezon City`
    : user?.barangay
    ? `Brgy. ${user.barangay}, Quezon City`
    : user?.address || 'Quezon City, Metro Manila';

  const isVerifiedScholar =
    Boolean(record?.is_verified_scholar) ||
    /active|approved|good standing|disbursed/i.test(statusLabel);

  const verificationUrl = `https://eduscholar.qc.gov.ph/verify?id=${encodeURIComponent(
    studentId
  )}&name=${encodeURIComponent(fullName)}`;

  const qrPayload = JSON.stringify({
    system: 'EduScholar QCSP',
    studentId,
    fullName,
    school,
    program: programName,
    status: statusLabel,
    term: currentTerm,
    verifyUrl: verificationUrl,
  });

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(studentId);
      hapticSuccess();
      toast.success(`Scholar ID (${studentId}) copied.`);
    } catch {
      tapHaptic();
      toast.info(`Scholar ID: ${studentId}`);
    }
  };

  const handleDownloadQrPass = async () => {
    if (downloadingQr) return;
    tapHaptic();
    setDownloadingQr(true);
    try {
      const result = await downloadOfficialQrPassPng({
        svgElement: exportQrSvgRef.current,
        studentId,
        fullName,
        school,
      });
      if (result.ok) {
        hapticSuccess();
        toast.success(`Saved official QR Pass (${result.filename})! Use this for instant QR Login.`);
      } else {
        hapticError();
        toast.error('Could not generate QR PNG right now. Please try again.');
      }
    } catch {
      hapticError();
      toast.error('Could not save QR image right now. Please try again.');
    } finally {
      setDownloadingQr(false);
    }
  };

  const handleShareId = async () => {
    tapHaptic();
    const shareText = `EduScholar Official Scholar Verification\nName: ${fullName}\nScholar ID: ${studentId}\nProgram: ${programName}\nVerify: ${verificationUrl}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `EduScholar Digital ID — ${fullName}`,
          text: shareText,
          url: verificationUrl,
        });
        return;
      } catch {
        // User dismissed native share sheet or unsupported context -> fall back cleanly
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      toast.success('Official verification details copied to clipboard.');
    } catch {
      toast.info(`Scholar ID: ${studentId}`);
    }
  };

  return (
    <PullToRefresh onRefresh={() => loadRecord(true)}>
      <div className="flex flex-col flex-1 relative">
        {/* PRESTIGE SEAMLESS CURVED GOVSERVE ROYAL NAVY AURORA HEADER */}
        <PrestigeTabHeroHeader
          titlePrefix="Digital"
          titleHighlight="Scholar ID"
          subtitle={
            isVerifiedScholar
              ? 'Verified QCYDO Scholar • Tap card to flip'
              : 'Official Applicant Pass • Tap card to flip'
          }
          testId="scholar-id-aurora-header"
          rightSlot={
            <span className="verified-gold-shimmer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/22 border border-amber-300/45 text-[10.5px] font-extrabold text-amber-200 shrink-0 shadow-[0_4px_12px_-4px_rgba(245,158,11,0.38)]">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>{isVerifiedScholar ? 'Verified ID' : 'Active Pass'}</span>
            </span>
          }
        />

        <div className="relative z-10 px-3.5 -mt-5 pb-4 space-y-4">
          {loading ? (
            <MobileLoading label="Loading official scholar registry..." cards={2} />
          ) : (
            <StaggerList className="space-y-4">
              {/* Dark-Navy & Gold Ribbon Official Digital Scholar ID Presentation Stage */}
              <StaggerItem>
                <section
                  aria-label="Digital Scholar ID Showcase"
                  className="relative rounded-[28px] hero-navy-mesh text-white overflow-hidden shadow-[0_22px_48px_-14px_rgba(8,20,44,0.48)] border border-blue-300/25"
                >
                  <div className="h-[3.5px] w-full prestige-trim-flow relative z-20" />
                  <img
                    src="/media/hero-campus.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-luminosity pointer-events-none"
                  />
                  <div
                    aria-hidden="true"
                    className="hero-ambient-glow absolute -inset-6 pointer-events-none"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#08142C]/78 via-[#0E234B]/74 to-[#0B1C3D]/94 pointer-events-none" />
                  <GovServeRibbonAccent className="absolute bottom-24 left-0 right-0 h-14 opacity-55" />

                  <div className="relative z-10 p-4 space-y-4">
                    {/* Stage Header Row */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
                          Official Credential
                        </p>
                        <div className="inline-flex items-center gap-1.5 mt-0.5 text-[11px] text-blue-100/90">
                          {isVerifiedScholar ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                          )}
                          <span className="truncate font-semibold">
                            {isFlipped ? 'Back Side • Tap QR to expand' : 'Front Side • Tap card to flip'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          data-compact-touch="true"
                          aria-label={isFlipped ? 'Show ID front' : 'Flip to QR back'}
                          onClick={() => {
                            tapHaptic();
                            setIsFlipped((prev) => !prev);
                          }}
                          className="h-9 px-3 rounded-full bg-white/14 border border-white/22 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer active:bg-white/25"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                          <span>Flip</span>
                        </motion.button>
                      </div>
                    </div>

                  {/* Interactive 3D Spring-Flip Official Scholar ID Card (STRICTLY PRESERVED) */}
                  <div className="perspective-1200 w-full max-w-[316px] mx-auto">
                    <motion.div
                      onClick={() => {
                        tapHaptic();
                        setIsFlipped((prev) => !prev);
                      }}
                      animate={{ rotateY: isFlipped ? 180 : 0 }}
                      transition={{ type: 'spring', stiffness: 180, damping: 22, mass: 0.9 }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setIsFlipped((prev) => !prev);
                        }
                      }}
                      aria-label={isFlipped ? 'Flip to front of Scholar ID' : 'Flip to back QR side'}
                      className="relative w-full aspect-[2369/3464] transform-style-preserve-3d cursor-pointer"
                    >
                      {/* FRONT SIDE */}
                      <div className="absolute inset-0 rounded-[24px] overflow-hidden shadow-[0_24px_52px_-12px_rgba(0,0,0,0.58)] border border-white/30 bg-[#E8ECF2] backface-hidden select-none">
                        <img
                          src="/scholar_id_front.webp"
                          alt="Official EduScholar Front Template"
                          width={960}
                          height={1404}
                          decoding="async"
                          className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                        />

                        {/* Portrait Photo Overlay */}
                        <div className="absolute left-[31.8%] top-[14.1%] w-[35.4%] h-[27.3%] rounded-[12px] overflow-hidden border-[2px] border-[#9A7A3A] bg-gradient-to-br from-[#0B1B38] to-[#1D4ED8] flex items-center justify-center shadow-inner">
                          {avatar ? (
                            <img
                              src={avatar}
                              alt={fullName}
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-center px-2 gap-1">
                              <span className="font-heading font-black text-[26px] tracking-tight text-white leading-none">
                                {getInitials(fullName)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate('/profile');
                                }}
                                className="mt-1 px-2 py-0.5 rounded-full bg-white/15 text-[9px] font-bold text-blue-100 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Camera className="h-2.5 w-2.5" /> Add Photo
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Clean Name Plate */}
                        <div className="absolute left-[18%] top-[42.1%] w-[64%] h-[7.1%] rounded-lg bg-[#E9EDF2] flex flex-col items-center justify-center px-2 text-center">
                          <h2 className="font-heading font-black text-[13px] leading-tight text-[#8F6A20] tracking-wide uppercase truncate w-full">
                            {fullName}
                          </h2>
                          <span className="font-heading font-extrabold text-[9px] leading-tight text-[#8F6A20]/90 tracking-[0.15em] uppercase mt-0.5">
                            {isVerifiedScholar ? 'QUEZON CITY SCHOLAR' : 'SCHOLAR APPLICANT'}
                          </span>
                        </div>

                        {/* Dynamic Values Aligned Precisely Above Printed Lines */}
                        <div className="absolute left-[29.2%] top-[52.4%] w-[52%] text-[10.5px] font-extrabold font-mono text-[#0B162C] truncate leading-none">
                          {studentId}
                        </div>
                        <div className="absolute left-[29.2%] top-[59.4%] w-[52%] text-[10px] font-extrabold text-[#0B162C] truncate leading-none">
                          {school}
                        </div>
                        <div className="absolute left-[29.2%] top-[66.5%] w-[52%] text-[10px] font-extrabold text-[#0B162C] truncate leading-none">
                          {programName}
                        </div>
                        <div className="absolute left-[29.2%] top-[73.2%] w-[52%] text-[10px] font-extrabold text-[#0B162C] truncate leading-none">
                          {currentTerm}
                        </div>

                        {/* Subtle Security Holographic Light Sweep */}
                        <div className="id-holo-shimmer" />
                      </div>

                      {/* BACK SIDE */}
                      <div className="absolute inset-0 rounded-[24px] overflow-hidden shadow-[0_24px_52px_-12px_rgba(0,0,0,0.58)] border border-white/30 bg-[#E8ECF2] backface-hidden rotate-y-180 select-none">
                        <img
                          src="/scholar_id_back.webp"
                          alt="Official EduScholar Back Template"
                          width={960}
                          height={1532}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                        />

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            tapHaptic();
                            setShowQrSheet(true);
                          }}
                          aria-label="Click here to enlarge and download verification QR code"
                          className="absolute left-[27.2%] top-[17.8%] w-[43.4%] h-[25.4%] bg-white rounded-[8px] border-[2px] border-slate-900 p-1 flex items-center justify-center shadow-sm cursor-pointer hover:ring-2 hover:ring-blue-500/70 transition-shadow"
                        >
                          <QRCodeSVG
                            value={qrPayload}
                            size={140}
                            level="H"
                            includeMargin
                            style={{ width: '100%', height: '100%' }}
                          />
                        </button>

                        {/* Clear Tap-Here Callout Badge cleanly seated on the lower QR frame edge above Emergency Contact */}
                        <button
                          type="button"
                          data-testid="scholar-id-qr-callout"
                          onClick={(e) => {
                            e.stopPropagation();
                            tapHaptic();
                            setShowQrSheet(true);
                          }}
                          className="absolute left-1/2 -translate-x-1/2 top-[42.6%] whitespace-nowrap px-2 py-[2px] rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#1D4ED8] text-white text-[7.8px] font-extrabold tracking-tight shadow-[0_4px_10px_-2px_rgba(29,78,216,0.75)] ring-[1.5px] ring-white inline-flex items-center gap-1 cursor-pointer active:scale-95"
                        >
                          <MousePointerClick className="h-2.5 w-2.5 text-amber-300 shrink-0" />
                          <span>Click here · Save QR</span>
                        </button>

                        <div className="absolute left-[35.5%] top-[51.7%] w-[51.5%] text-[9.5px] font-extrabold text-[#0B162C] truncate leading-none">
                          {fullName}
                        </div>
                        <div className="absolute left-[40.5%] top-[56.1%] w-[46.5%] text-[9.5px] font-bold text-[#0B162C] truncate leading-none">
                          Parent / Guardian
                        </div>
                        <div className="absolute left-[51.8%] top-[60.5%] w-[35.5%] text-[9px] font-extrabold font-mono text-[#0B162C] truncate leading-none">
                          {phone}
                        </div>
                        <div className="absolute left-[14.2%] top-[68.8%] w-[72.8%] text-[9.5px] font-bold text-[#0B162C] truncate leading-none">
                          {addressLine}
                        </div>
                      </div>
                    </motion.div>
                  </div>

                  {/* Signature Reference Bottom Pill Controls: Add to Wallet + Share ID */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => {
                        tapHaptic();
                        setShowWalletSheet(true);
                      }}
                      className="min-h-[46px] px-4 rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white text-xs font-extrabold shadow-[0_10px_24px_-6px_rgba(37,99,235,0.65)] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Wallet className="h-4 w-4 shrink-0" />
                      <span>Add to Wallet</span>
                    </motion.button>

                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => void handleShareId()}
                      className="min-h-[46px] px-4 rounded-full bg-white/16 border border-white/24 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 hover:bg-white/22 transition-colors cursor-pointer"
                    >
                      <Share2 className="h-4 w-4 shrink-0" />
                      <span>Share ID</span>
                    </motion.button>
                  </div>

                  {/* Secondary Quick Actions Row */}
                  <div className="flex items-center justify-center flex-wrap gap-x-3.5 gap-y-1.5 pt-0.5 text-[11px] font-bold text-blue-100/95">
                    <button
                      type="button"
                      data-compact-touch="true"
                      onClick={() => {
                        tapHaptic();
                        setShowQrSheet(true);
                      }}
                      className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5 text-amber-300" /> Zoom QR Pass
                    </button>
                    <span className="text-white/25">•</span>
                    <button
                      type="button"
                      data-compact-touch="true"
                      disabled={downloadingQr}
                      onClick={() => void handleDownloadQrPass()}
                      className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-300" /> Download QR
                    </button>
                    <span className="text-white/25">•</span>
                    <button
                      type="button"
                      data-compact-touch="true"
                      onClick={() => void handleCopyId()}
                      className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5 text-blue-300" /> Copy ID
                    </button>
                  </div>
                </div>
              </section>
            </StaggerItem>

            {/* Registry Standing Summary */}
            <StaggerItem>
              <MobileCard className="p-4 space-y-3 rounded-[22px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    <h2 className="font-heading font-extrabold text-sm text-foreground">
                      Registry Standing
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill
                      label={statusLabel}
                      tone={isVerifiedScholar ? 'success' : 'info'}
                      dot
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-background border border-border/70">
                    <p className="text-[10px] text-muted uppercase font-bold">Academic Term</p>
                    <p className="font-extrabold text-foreground mt-0.5 truncate">{currentTerm}</p>
                  </div>
                  <div className="p-3 rounded-2xl bg-background border border-border/70">
                    <p className="text-[10px] text-muted uppercase font-bold">GWA Standing</p>
                    <p className="font-extrabold text-foreground mt-0.5 tabular-nums">
                      {record?.gwa != null
                        ? Number(record.gwa).toFixed(2)
                        : user?.gpa != null
                        ? Number(user.gpa).toFixed(2)
                        : 'Not recorded'}
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-background border border-border/70">
                    <p className="text-[10px] text-muted uppercase font-bold">Grant Allocation</p>
                    <p className="font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                      {record?.grant_amount ? formatCurrency(record.grant_amount) : 'Per Program'}
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-background border border-border/70">
                    <p className="text-[10px] text-muted uppercase font-bold">Disbursement</p>
                    <p className="font-extrabold text-foreground mt-0.5 truncate">
                      {record?.disbursement_status || 'Pending Schedule'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="w-full py-2.5 rounded-xl bg-blue-50/75 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/50 text-xs font-bold text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <Sparkles className="h-3.5 w-3.5" /> {avatar ? 'Update ID Profile Photo' : 'Add ID Profile Photo'}
                </button>
              </MobileCard>
            </StaggerItem>
          </StaggerList>
        )}

        {/* High-Resolution Offscreen SVG used for 1-Tap Official QR PNG Export */}
        <div aria-hidden="true" className="sr-only pointer-events-none">
          <QRCodeSVG ref={exportQrSvgRef} value={qrPayload} size={512} level="H" includeMargin />
        </div>

        {/* High-Contrast QR Pass Sheet (Fluidly adapts from compact 320x568 phones to flagship displays with zero scroll) */}
        <BottomSheet
          open={showQrSheet}
          onClose={() => setShowQrSheet(false)}
          title="Official Verification QR Pass"
          subtitle="Present to QCYDO, Registrar, or save for QR Login"
        >
          <div className="flex flex-col items-center text-center gap-[clamp(8px,1.4cqh,12px)]">
            <div className="p-[clamp(6px,1.2cqh,10px)] bg-white rounded-2xl border-2 border-slate-200 shadow-sm">
              <QRCodeSVG
                value={qrPayload}
                size={200}
                level="H"
                includeMargin
                style={{
                  width: 'clamp(124px, 24cqh, 192px)',
                  height: 'clamp(124px, 24cqh, 192px)',
                }}
              />
            </div>

            <div className="space-y-0.5">
              <p className="font-heading font-extrabold text-[clamp(13.5px,2cqh,15px)] text-foreground leading-tight">
                {fullName}
              </p>
              <p className="text-xs font-mono font-extrabold text-primary">{studentId}</p>
              <p className="text-[11px] text-muted leading-tight">{school}</p>
            </div>

            <div className="w-full px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 text-[10.5px] text-[#1D4ED8] dark:text-sky-200 font-semibold flex items-center justify-center gap-1.5">
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>Download QR PNG for instant QR Login (clearer than screenshots)</span>
            </div>

            <div className="w-full grid grid-cols-2 gap-2">
              <MobileButton
                size="sm"
                loading={downloadingQr}
                className="w-full"
                onClick={() => void handleDownloadQrPass()}
              >
                <Download className="h-3.5 w-3.5" /> Download QR
              </MobileButton>
              <MobileButton size="sm" variant="outline" className="w-full" onClick={handleCopyId}>
                <Copy className="h-3.5 w-3.5" /> Copy ID
              </MobileButton>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-muted">
              <img src="/logo-system.webp" alt="GovServe" className="h-4 w-4 object-contain rounded-full" />
              <span>Verified via Quezon City GovServe Registry</span>
            </div>
          </div>
        </BottomSheet>

        {/* Add to Digital Wallet Pass Sheet */}
        <BottomSheet
          open={showWalletSheet}
          onClose={() => setShowWalletSheet(false)}
          title="Add to Digital Wallet"
          subtitle="GovServe Official Scholar Pass"
        >
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl hero-navy-mesh text-white space-y-2.5 relative overflow-hidden">
              <div className="flex items-center justify-between gap-2 relative z-10">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo-system.webp"
                    alt="GovServe"
                    className="h-7 w-7 rounded-full bg-white p-0.5 object-contain"
                  />
                  <div>
                    <p className="font-heading font-extrabold text-xs">EduScholar Pass</p>
                    <p className="text-[10px] text-blue-200">{currentTerm}</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-emerald-200 text-[10px] font-bold">
                  {isVerifiedScholar ? 'Verified' : 'Registered'}
                </span>
              </div>
              <div className="pt-1 relative z-10">
                <p className="font-heading font-extrabold text-sm">{fullName}</p>
                <p className="text-[11px] font-mono text-amber-300">{studentId}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-blue-50/75 dark:bg-blue-950/35 border border-blue-200/75 dark:border-blue-800/50 text-foreground leading-relaxed">
              Google Wallet &amp; Apple Wallet pass issuance activates automatically once QCYDO connects its signed issuer credentials. Meanwhile, you can use your high-contrast official QR Pass below at any campus or QCYDO counter.
            </div>

            <div className="grid grid-cols-2 gap-2">
              <MobileButton
                size="md"
                onClick={() => {
                  setShowWalletSheet(false);
                  setShowQrSheet(true);
                }}
              >
                <QrCode className="h-4 w-4" /> Open QR Pass
              </MobileButton>
              <MobileButton
                variant="outline"
                size="md"
                onClick={() => {
                  setShowWalletSheet(false);
                  void handleShareId();
                }}
              >
                <Share2 className="h-4 w-4" /> Share Pass
              </MobileButton>
            </div>
          </div>
        </BottomSheet>
        </div>
      </div>
    </PullToRefresh>
  );
};
