import React, { useEffect, useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  RotateCw,
  QrCode,
  Copy,
  User,
  Building2,
  GraduationCap,
  BookOpen,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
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

export const ScholarIdScreen: React.FC = () => {
  const { user } = useAuth();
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
  const currentTerm = record?.current_term || user?.financialAidYear || 'AY 2026–2027';
  const statusLabel = record?.status || user?.status || 'Registered Applicant';
  const avatar = record?.avatar || user?.avatar;
  const phone = record?.phone || user?.phone || 'Not provided';
  const addressLine = record?.barangay
    ? `${record.barangay}, Quezon City`
    : user?.barangay
    ? `${user.barangay}, Quezon City`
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
    <div className="px-4 py-4 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-heading font-extrabold text-xl text-foreground">
            Digital Scholar ID
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Official QCYDO verification card &amp; QR pass
          </p>
        </div>
        <button
          type="button"
          aria-label="Refresh scholar record"
          onClick={() => loadRecord(true)}
          className="h-10 w-10 rounded-2xl bg-surface border border-border inline-flex items-center justify-center text-muted active:scale-95 cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-primary' : ''}`} />
        </button>
      </div>

      {loading ? (
        <MobileLoading label="Loading official scholar registry..." />
      ) : (
        <>
          {/* Verification Status Strip */}
          <MobileCard className="p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isVerifiedScholar
                    ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {isVerifiedScholar ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <AlertCircle className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground truncate">
                  {isVerifiedScholar ? 'Verified QCYDO Scholar' : 'Applicant ID Pass'}
                </p>
                <p className="text-[11px] text-muted truncate">
                  Tap card to flip front &amp; back QR
                </p>
              </div>
            </div>
            <StatusPill
              label={statusLabel}
              tone={isVerifiedScholar ? 'success' : 'info'}
            />
          </MobileCard>

          {/* Interactive 3D Official Scholar ID Card (Preserves Official Front/Back Templates) */}
          <div className="perspective-1000 w-full max-w-[336px] mx-auto">
            <div
              onClick={() => {
                tapHaptic();
                setIsFlipped((prev) => !prev);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsFlipped((prev) => !prev);
                }
              }}
              aria-label={isFlipped ? 'Flip to front of Scholar ID' : 'Flip to back QR side'}
              className={`relative w-full min-h-[504px] transition-transform duration-700 transform-style-preserve-3d cursor-pointer ${
                isFlipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* FRONT SIDE */}
              <div className="w-full min-h-[504px] bg-white text-slate-900 rounded-3xl shadow-xl border border-slate-200 overflow-hidden relative backface-hidden flex flex-col justify-between select-none">
                <div
                  className="absolute inset-0 bg-cover bg-center bg-no-repeat z-0"
                  style={{ backgroundImage: 'url("/scholar_id_front.png")' }}
                />

                <div className="relative z-10 flex flex-col h-full justify-between p-4 pt-5 text-slate-900">
                  <div className="h-9" />

                  {/* Official Portrait Frame */}
                  <div className="flex justify-center mt-2">
                    <div className="w-[132px] h-[162px] rounded-2xl overflow-hidden border-[3px] border-[#a07b3b] shadow-md bg-navy text-white flex items-center justify-center">
                      {avatar ? (
                        <img
                          src={avatar}
                          alt={fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-1.5 text-center px-2">
                          <span className="font-heading font-black text-3xl tracking-tight text-white">
                            {getInitials(fullName)}
                          </span>
                          <span className="text-[9px] uppercase tracking-widest text-blue-200 font-semibold">
                            No Photo Yet
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Scholar Name */}
                  <div className="text-center mt-2.5 mb-1">
                    <h2 className="font-heading font-black text-base text-[#8f6d2b] tracking-wide uppercase px-2 truncate">
                      {fullName}
                    </h2>
                    <span className="font-heading font-extrabold text-[11px] text-[#8f6d2b] tracking-wider uppercase block">
                      {isVerifiedScholar ? 'SCHOLAR' : 'APPLICANT'}
                    </span>
                  </div>

                  {/* Core Credentials */}
                  <div className="space-y-2.5 px-2.5 mb-5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6.5 h-6.5 rounded-full bg-[#1b3a6b] text-white flex items-center justify-center shrink-0">
                        <User className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                        <span className="text-[9px] font-black uppercase text-slate-900 tracking-wider block">
                          STUDENT NUMBER:
                        </span>
                        <span className="font-bold text-slate-950 font-mono text-[11px] truncate block">
                          {studentId}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="w-6.5 h-6.5 rounded-full bg-[#b82229] text-white flex items-center justify-center shrink-0">
                        <Building2 className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                        <span className="text-[9px] font-black uppercase text-slate-900 tracking-wider block">
                          SCHOOL:
                        </span>
                        <span className="font-bold text-slate-950 text-[11px] truncate block">
                          {school}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="w-6.5 h-6.5 rounded-full bg-[#d49919] text-white flex items-center justify-center shrink-0">
                        <GraduationCap className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                        <span className="text-[9px] font-black uppercase text-slate-900 tracking-wider block">
                          SCHOLARSHIP PROGRAM:
                        </span>
                        <span className="font-bold text-slate-950 text-[11px] truncate block">
                          {programName}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="w-6.5 h-6.5 rounded-full bg-[#1b5e8a] text-white flex items-center justify-center shrink-0">
                        <BookOpen className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                        <span className="text-[9px] font-black uppercase text-slate-900 tracking-wider block">
                          S.Y.:
                        </span>
                        <span className="font-bold text-slate-950 text-[11px] truncate block">
                          {currentTerm}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="h-5" />
                </div>
              </div>

              {/* BACK SIDE */}
              <div className="w-full min-h-[504px] bg-white text-slate-900 rounded-3xl shadow-xl border border-slate-200 overflow-hidden absolute inset-0 backface-hidden rotate-y-180 flex flex-col justify-between select-none">
                <div
                  className="absolute inset-0 bg-cover bg-center bg-no-repeat z-0"
                  style={{ backgroundImage: 'url("/scholar_id_back.png")' }}
                />

                <div className="relative z-10 flex flex-col h-full justify-between p-4 pt-5 text-slate-900">
                  <div className="text-center mt-5">
                    <span className="font-heading font-black text-[11px] text-slate-900 tracking-wide uppercase">
                      SCAN FOR VERIFICATION &amp; CONTACT INFO
                    </span>
                  </div>

                  <div className="flex justify-center my-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        tapHaptic();
                        setShowQrSheet(true);
                      }}
                      className="bg-white p-2.5 rounded-xl border-2 border-slate-900 shadow-md active:scale-95 transition-transform cursor-pointer"
                      aria-label="Enlarge verification QR code"
                    >
                      <QRCodeSVG value={qrPayload} size={128} level="H" />
                    </button>
                  </div>

                  <div className="text-center">
                    <span className="font-heading font-black text-[11px] text-slate-950 tracking-wider uppercase block">
                      CONTACT &amp; RESIDENCY DETAILS
                    </span>
                  </div>

                  <div className="space-y-2 px-2.5 text-xs mb-7">
                    <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                      <span className="text-[9px] font-black uppercase text-slate-900 shrink-0">
                        FULL NAME:
                      </span>
                      <span className="font-bold text-slate-950 text-[11px] truncate">
                        {fullName}
                      </span>
                    </div>

                    <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                      <span className="text-[9px] font-black uppercase text-slate-900 shrink-0">
                        CONTACT NO.:
                      </span>
                      <span className="font-bold text-slate-950 font-mono text-[11px] truncate">
                        {phone}
                      </span>
                    </div>

                    <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                      <span className="text-[9px] font-black uppercase text-slate-900 shrink-0">
                        ADDRESS:
                      </span>
                      <span className="font-bold text-slate-950 text-[11px] truncate">
                        {addressLine}
                      </span>
                    </div>

                    <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                      <span className="text-[9px] font-black uppercase text-slate-900 shrink-0">
                        QCYDO STATUS:
                      </span>
                      <span className="font-bold text-slate-950 text-[11px] truncate">
                        {statusLabel}
                      </span>
                    </div>
                  </div>

                  <div className="h-8" />
                </div>
              </div>
            </div>
          </div>

          {/* Card Controls */}
          <div className="grid grid-cols-3 gap-2">
            <MobileButton
              variant="secondary"
              size="sm"
              onClick={() => setIsFlipped((prev) => !prev)}
            >
              <RotateCw className="h-3.5 w-3.5" />
              {isFlipped ? 'Front' : 'Flip ID'}
            </MobileButton>
            <MobileButton
              variant="primary"
              size="sm"
              onClick={() => setShowQrSheet(true)}
            >
              <QrCode className="h-3.5 w-3.5" />
              QR Pass
            </MobileButton>
            <MobileButton variant="outline" size="sm" onClick={handleCopyId}>
              <Copy className="h-3.5 w-3.5" />
              Copy ID
            </MobileButton>
          </div>

          {/* Registry Summary Card */}
          <MobileCard className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h2 className="font-heading font-bold text-sm text-foreground">
                Scholar Registry Record
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-background border border-border/70">
                <p className="text-[10px] text-muted uppercase font-bold">Academic Term</p>
                <p className="font-bold text-foreground mt-0.5 truncate">{currentTerm}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-background border border-border/70">
                <p className="text-[10px] text-muted uppercase font-bold">GWA / Standing</p>
                <p className="font-bold text-foreground mt-0.5">
                  {record?.gwa != null
                    ? Number(record.gwa).toFixed(2)
                    : user?.gpa != null
                    ? Number(user.gpa).toFixed(2)
                    : 'Not recorded'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-background border border-border/70">
                <p className="text-[10px] text-muted uppercase font-bold">Grant Allocation</p>
                <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {record?.grant_amount ? formatCurrency(record.grant_amount) : 'Per Program'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-background border border-border/70">
                <p className="text-[10px] text-muted uppercase font-bold">Disbursement</p>
                <p className="font-bold text-foreground mt-0.5 truncate">
                  {record?.disbursement_status || 'Pending Schedule'}
                </p>
              </div>
            </div>
          </MobileCard>
        </>
      )}

      {/* High-Contrast QR Pass Sheet for In-Person Scanning */}
      <BottomSheet
        open={showQrSheet}
        onClose={() => setShowQrSheet(false)}
        title="Official Verification QR Pass"
        subtitle="Present this QR code to QCYDO, School Registrar, or City Treasury"
      >
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="p-4 bg-white rounded-3xl border-2 border-slate-200 shadow-sm">
            <QRCodeSVG value={qrPayload} size={220} level="H" />
          </div>

          <div className="space-y-1">
            <p className="font-heading font-extrabold text-base text-foreground">{fullName}</p>
            <p className="text-xs font-mono font-bold text-primary">{studentId}</p>
            <p className="text-xs text-muted">{school}</p>
          </div>

          <div className="w-full p-3 rounded-2xl bg-background border border-border text-[11px] text-muted flex items-center justify-center gap-2">
            <img src="/logo-system.webp" alt="EduScholar" className="h-5 w-5 object-contain" />
            <span>Verified via Quezon City GovServe EduScholar Registry</span>
          </div>

          <MobileButton className="w-full" onClick={handleCopyId}>
            <Copy className="h-4 w-4" /> Copy Scholar ID Number
          </MobileButton>
        </div>
      </BottomSheet>
    </div>
  );
};
