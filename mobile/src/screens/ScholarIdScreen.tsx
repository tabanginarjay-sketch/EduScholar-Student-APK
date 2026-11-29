import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  RotateCw,
  QrCode,
  Copy,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Camera,
  Sparkles,
  Sun,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { getMyScholarRecord } from '../api/endpoints';
import type { ScholarRegistryRecord } from '../types';
import { formatCurrency, getInitials } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import {
  MobileCard,
  MobileButton,
  StatusPill,
  BottomSheet,
  MobileLoading,
} from '../components/MobilePrimitives';
import { PullToRefresh, StaggerList, StaggerItem } from '../components/MotionPrimitives';

export const ScholarIdScreen: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [record, setRecord] = useState<ScholarRegistryRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showQrSheet, setShowQrSheet] = useState(false);

  const loadRecord = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await getMyScholarRecord();
      setRecord(res.data || null);
    } catch {
      setRecord(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRecord();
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
  const avatar = record?.avatar || user?.avatar;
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
      toast.success(`Scholar ID (${studentId}) copied.`);
    } catch {
      toast.info(`Scholar ID: ${studentId}`);
    }
  };

  return (
    <PullToRefresh onRefresh={() => loadRecord(true)}>
      <div className="px-4 py-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="font-heading font-extrabold text-xl text-foreground tracking-tight">
              Digital Scholar ID
            </h1>
            <p className="text-xs text-muted mt-0.5">
              Official GovServe × EduScholar verification pass
            </p>
          </div>
          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            aria-label="Refresh scholar record"
            onClick={() => loadRecord(true)}
            className="h-10 w-10 rounded-2xl bg-surface border border-border card-elevated inline-flex items-center justify-center text-muted cursor-pointer shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-primary' : ''}`} />
          </motion.button>
        </div>

        {loading ? (
          <MobileLoading label="Loading official scholar registry..." cards={2} />
        ) : (
          <StaggerList className="space-y-4">
            {/* Compact Verification Banner */}
            <StaggerItem>
              <MobileCard className="p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`h-9.5 w-9.5 rounded-xl flex items-center justify-center shrink-0 ${
                      isVerifiedScholar
                        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-blue-50 text-primary dark:bg-blue-950/60 dark:text-blue-300'
                    }`}
                  >
                    {isVerifiedScholar ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <AlertCircle className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-foreground truncate">
                      {isVerifiedScholar ? 'Verified QCYDO Scholar' : 'Official Applicant Pass'}
                    </p>
                    <p className="text-[11px] text-muted truncate">
                      Tap card for 3D flip • Scan QR on back
                    </p>
                  </div>
                </div>
                <StatusPill
                  label={statusLabel}
                  tone={isVerifiedScholar ? 'success' : 'info'}
                  dot
                />
              </MobileCard>
            </StaggerItem>

            {/* Interactive 3D Spring-Flip Official Scholar ID Card with Holographic Shimmer */}
            <StaggerItem>
              <div className="perspective-1200 w-full max-w-[342px] mx-auto">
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
                  <div className="absolute inset-0 rounded-[26px] overflow-hidden shadow-[0_22px_48px_-14px_rgba(11,27,56,0.36)] border border-slate-200/90 bg-[#E8ECF2] backface-hidden select-none">
                    <img
                      src="/scholar_id_front.png"
                      alt="Official EduScholar Front Template"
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
                          <span className="font-heading font-black text-[28px] tracking-tight text-white leading-none">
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
                      <h2 className="font-heading font-black text-[13.5px] leading-tight text-[#8F6A20] tracking-wide uppercase truncate w-full">
                        {fullName}
                      </h2>
                      <span className="font-heading font-extrabold text-[9.5px] leading-tight text-[#8F6A20]/90 tracking-[0.16em] uppercase mt-0.5">
                        {isVerifiedScholar ? 'QUEZON CITY SCHOLAR' : 'SCHOLAR APPLICANT'}
                      </span>
                    </div>

                    {/* Dynamic Values Aligned Precisely Above Printed Lines */}
                    <div className="absolute left-[29.2%] top-[52.4%] w-[52%] text-[11px] font-extrabold font-mono text-[#0B162C] truncate leading-none">
                      {studentId}
                    </div>
                    <div className="absolute left-[29.2%] top-[59.4%] w-[52%] text-[10.5px] font-extrabold text-[#0B162C] truncate leading-none">
                      {school}
                    </div>
                    <div className="absolute left-[29.2%] top-[66.5%] w-[52%] text-[10.5px] font-extrabold text-[#0B162C] truncate leading-none">
                      {programName}
                    </div>
                    <div className="absolute left-[29.2%] top-[73.2%] w-[52%] text-[10.5px] font-extrabold text-[#0B162C] truncate leading-none">
                      {currentTerm}
                    </div>

                    {/* Subtle Security Holographic Light Sweep */}
                    <div className="id-holo-shimmer" />
                  </div>

                  {/* BACK SIDE */}
                  <div className="absolute inset-0 rounded-[26px] overflow-hidden shadow-[0_22px_48px_-14px_rgba(11,27,56,0.36)] border border-slate-200/90 bg-[#E8ECF2] backface-hidden rotate-y-180 select-none">
                    <img
                      src="/scholar_id_back.png"
                      alt="Official EduScholar Back Template"
                      className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        tapHaptic();
                        setShowQrSheet(true);
                      }}
                      aria-label="Enlarge verification QR code"
                      className="absolute left-[27.2%] top-[18.4%] w-[43.4%] h-[27.1%] bg-white rounded-[8px] border-[2px] border-slate-900 p-2 flex items-center justify-center shadow-sm cursor-pointer"
                    >
                      <QRCodeSVG
                        value={qrPayload}
                        size={120}
                        level="H"
                        style={{ width: '100%', height: '100%' }}
                      />
                    </button>

                    <div className="absolute left-[35.5%] top-[51.7%] w-[51.5%] text-[10px] font-extrabold text-[#0B162C] truncate leading-none">
                      {fullName}
                    </div>
                    <div className="absolute left-[40.5%] top-[56.1%] w-[46.5%] text-[10px] font-bold text-[#0B162C] truncate leading-none">
                      Parent / Guardian
                    </div>
                    <div className="absolute left-[51.8%] top-[60.5%] w-[35.5%] text-[9.5px] font-extrabold font-mono text-[#0B162C] truncate leading-none">
                      {phone}
                    </div>
                    <div className="absolute left-[14.2%] top-[68.8%] w-[72.8%] text-[10px] font-bold text-[#0B162C] truncate leading-none">
                      {addressLine}
                    </div>
                  </div>
                </motion.div>
              </div>
            </StaggerItem>

            {/* Sleek Action Controls */}
            <StaggerItem className="grid grid-cols-3 gap-2">
              <MobileButton
                variant="secondary"
                size="sm"
                onClick={() => setIsFlipped((prev) => !prev)}
              >
                <RotateCw className="h-3.5 w-3.5" />
                {isFlipped ? 'Front' : 'Flip Card'}
              </MobileButton>
              <MobileButton
                variant="primary"
                size="sm"
                onClick={() => setShowQrSheet(true)}
              >
                <QrCode className="h-3.5 w-3.5" />
                Zoom QR
              </MobileButton>
              <MobileButton variant="outline" size="sm" onClick={handleCopyId}>
                <Copy className="h-3.5 w-3.5" />
                Copy ID
              </MobileButton>
            </StaggerItem>

            {/* Registry Standing Summary */}
            <StaggerItem>
              <MobileCard className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    <h2 className="font-heading font-extrabold text-sm text-foreground">
                      Registry Standing
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="text-[11px] font-bold text-primary inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" /> {avatar ? 'Update Photo' : 'Add ID Photo'}
                  </button>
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
              </MobileCard>
            </StaggerItem>
          </StaggerList>
        )}

        {/* High-Contrast QR Pass Sheet */}
        <BottomSheet
          open={showQrSheet}
          onClose={() => setShowQrSheet(false)}
          title="Official Verification QR Pass"
          subtitle="Present to QCYDO, School Registrar, or City Treasury"
        >
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="p-4 bg-white rounded-3xl border-2 border-slate-200 shadow-sm">
              <QRCodeSVG value={qrPayload} size={220} level="H" />
            </div>

            <div className="space-y-1">
              <p className="font-heading font-extrabold text-base text-foreground">{fullName}</p>
              <p className="text-xs font-mono font-extrabold text-primary">{studentId}</p>
              <p className="text-xs text-muted">{school}</p>
            </div>

            <div className="w-full p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-900/60 text-[11px] text-amber-900 dark:text-amber-200 font-semibold flex items-center justify-center gap-1.5">
              <Sun className="h-3.5 w-3.5 shrink-0" />
              <span>Tip: Raise screen brightness for fast scanner reading</span>
            </div>

            <div className="w-full p-3 rounded-2xl bg-background border border-border text-[11px] text-muted flex items-center justify-center gap-2">
              <img src="/logo-system.webp" alt="GovServe" className="h-5 w-5 object-contain" />
              <img src="/qc_seal.webp" alt="QC" className="h-5 w-5 object-contain" />
              <span>Verified via Quezon City GovServe Registry</span>
            </div>

            <MobileButton className="w-full" onClick={handleCopyId}>
              <Copy className="h-4 w-4" /> Copy Scholar ID Number
            </MobileButton>
          </div>
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
