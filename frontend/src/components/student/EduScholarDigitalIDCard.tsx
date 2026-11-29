import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ShieldCheck,
  Building2,
  GraduationCap,
  QrCode,
  RotateCw,
  Printer,
  Copy,
  User,
  BookOpen,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { toast } from 'sonner';

export interface DigitalIDData {
  studentId: string;
  fullName: string;
  email?: string;
  school: string;
  department?: string;
  programName: string;
  yearLevel?: string;
  gwa?: number | string;
  status: string;
  validUntil?: string;
  avatar?: string;
  barangay?: string;
  address?: string;
  phone?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  currentTerm?: string;
  scholarshipAge?: string;
  grantAmount?: number;
}

interface EduScholarDigitalIDCardProps {
  data: DigitalIDData;
  className?: string;
}

function getInitials(name: string): string {
  const parts = (name || 'S').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const EduScholarDigitalIDCard: React.FC<EduScholarDigitalIDCardProps> = ({
  data,
  className = '',
}) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);

  // Preserve exact verification URL and QR payload structure for official scanners
  const verificationUrl = `https://eduscholar.qc.gov.ph/verify?id=${encodeURIComponent(
    data.studentId
  )}&name=${encodeURIComponent(data.fullName)}`;

  const qrPayload = JSON.stringify({
    system: 'EduScholar QCSP',
    studentId: data.studentId,
    fullName: data.fullName,
    school: data.school,
    program: data.programName,
    status: data.status || 'Active & Good Standing',
    term: data.currentTerm || 'AY 2026-2027',
    verifyUrl: verificationUrl,
  });

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(data.studentId);
      toast.success(`Student ID (${data.studentId}) copied to clipboard.`);
    } catch {
      toast.info(`Student ID: ${data.studentId}`);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const emergencyName = data.emergencyContactName || data.fullName || 'Not provided';
  const emergencyPhone = data.emergencyContactPhone || data.phone || 'Not provided';
  const completeAddress =
    data.address ||
    (data.barangay ? `${data.barangay}, Quezon City` : 'Quezon City, Metro Manila');

  return (
    <div className={`space-y-4 ${className}`}>
      {/* OFFICIAL SCHOLAR ID CARD WITH 3D FLIP */}
      <div className="relative group perspective-1000 w-full max-w-[332px] sm:max-w-[356px] mx-auto">
        <div
          className={`relative w-full min-h-[505px] sm:min-h-[540px] transition-all duration-700 transform-style-preserve-3d ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* FRONT SIDE OF OFFICIAL SCHOLAR ID TEMPLATE */}
          <div className="w-full bg-white text-slate-900 rounded-3xl shadow-xl border border-slate-200 overflow-hidden relative backface-hidden min-h-[505px] sm:min-h-[540px] flex flex-col justify-between select-none">
            <div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat z-0"
              style={{ backgroundImage: 'url("/scholar_id_front.png")' }}
            />

            <div className="relative z-10 flex flex-col flex-1 justify-between p-4 sm:p-5 pt-6 text-slate-900">
              {/* Top Clearance for Official GovServe / EduScholar Seals */}
              <div className="h-9 sm:h-10" />

              {/* ID Photo Container */}
              <div className="flex justify-center mt-2">
                <button
                  type="button"
                  className="w-[132px] h-[162px] sm:w-[144px] sm:h-[176px] rounded-2xl overflow-hidden border-[3px] border-[#a07b3b] shadow-md bg-[#0D1F3F] cursor-pointer hover:scale-[1.02] transition-transform flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() => setShowQRModal(true)}
                  title="Tap to open QR Verification Pass"
                >
                  {data.avatar ? (
                    <img
                      src={data.avatar}
                      alt={data.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#0D1F3F] to-[#1D4ED8] text-white p-3">
                      <span className="font-heading font-extrabold text-3xl tracking-wider">
                        {getInitials(data.fullName)}
                      </span>
                      <span className="text-[9px] uppercase tracking-widest text-blue-200 mt-1 font-semibold">
                        QC Scholar
                      </span>
                    </div>
                  )}
                </button>
              </div>

              {/* Scholar Name */}
              <div className="text-center mt-2.5 mb-1 px-2">
                <h2 className="font-heading font-black text-base sm:text-lg text-[#8f6d2b] tracking-wide uppercase truncate">
                  {data.fullName || 'STUDENT NAME'}
                </h2>
                <span className="font-heading font-extrabold text-[11px] text-[#8f6d2b] tracking-widest uppercase block">
                  SCHOLAR
                </span>
              </div>

              {/* Official Details */}
              <div className="space-y-2.5 sm:space-y-3 px-2 sm:px-3 mb-5 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#1b3a6b] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <User className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                    <span className="text-[9px] font-black uppercase text-slate-800 tracking-wider block">
                      STUDENT NUMBER
                    </span>
                    <span className="font-bold text-slate-950 font-mono text-xs block truncate">
                      {data.studentId || 'Pending Assignment'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#b82229] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Building2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                    <span className="text-[9px] font-black uppercase text-slate-800 tracking-wider block">
                      SCHOOL
                    </span>
                    <span className="font-bold text-slate-950 text-xs truncate block">
                      {data.school || 'Not Specified'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#d49919] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <GraduationCap className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                    <span className="text-[9px] font-black uppercase text-slate-800 tracking-wider block">
                      SCHOLARSHIP PROGRAM
                    </span>
                    <span className="font-bold text-slate-950 text-xs truncate block">
                      {data.programName || 'Quezon City Scholarship Program'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#1b5e8a] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <BookOpen className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0 border-b border-slate-900/60 pb-0.5">
                    <span className="text-[9px] font-black uppercase text-slate-800 tracking-wider block">
                      ACADEMIC TERM
                    </span>
                    <span className="font-bold text-slate-950 text-xs block truncate">
                      {data.currentTerm || 'AY 2026-2027'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="h-5" />
            </div>
          </div>

          {/* BACK SIDE OF OFFICIAL SCHOLAR ID TEMPLATE */}
          <div className="w-full bg-white text-slate-900 rounded-3xl shadow-xl border border-slate-200 overflow-hidden backface-hidden rotate-y-180 absolute inset-0 min-h-[505px] sm:min-h-[540px] flex flex-col justify-between select-none">
            <div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat z-0"
              style={{ backgroundImage: 'url("/scholar_id_back.png")' }}
            />

            <div className="relative z-10 flex flex-col flex-1 justify-between p-4 sm:p-5 pt-6 text-slate-900">
              <div className="text-center mt-5">
                <span className="font-heading font-black text-[11px] text-slate-900 tracking-wide uppercase">
                  SCAN FOR VERIFICATION &amp; CONTACT INFO
                </span>
              </div>

              <div className="flex justify-center my-2">
                <button
                  type="button"
                  className="bg-white p-2.5 rounded-xl border-2 border-slate-900 shadow-md cursor-pointer hover:scale-105 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() => setShowQRModal(true)}
                  title="Tap to enlarge verification QR code"
                >
                  <QRCodeSVG value={qrPayload} size={132} level="H" />
                </button>
              </div>

              <div className="text-center">
                <span className="font-heading font-black text-[11px] text-slate-950 tracking-wider uppercase block">
                  EMERGENCY CONTACT &amp; ADDRESS
                </span>
              </div>

              <div className="space-y-2 px-2 sm:px-3 text-xs mb-7">
                <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                  <span className="text-[9px] font-black uppercase text-slate-800 shrink-0">
                    CONTACT PERSON:
                  </span>
                  <span className="font-bold text-slate-950 text-[11px] truncate">
                    {emergencyName}
                  </span>
                </div>

                <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                  <span className="text-[9px] font-black uppercase text-slate-800 shrink-0">
                    CONTACT NUMBER:
                  </span>
                  <span className="font-bold text-slate-950 font-mono text-[11px] truncate">
                    {emergencyPhone}
                  </span>
                </div>

                <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                  <span className="text-[9px] font-black uppercase text-slate-800 shrink-0">
                    RESIDENCE:
                  </span>
                  <span className="font-bold text-slate-950 text-[11px] truncate">
                    {completeAddress}
                  </span>
                </div>

                <div className="border-b border-slate-900/60 pb-0.5 flex items-baseline justify-between gap-2">
                  <span className="text-[9px] font-black uppercase text-slate-800 shrink-0">
                    STANDING:
                  </span>
                  <span className="font-bold text-slate-950 text-[11px] truncate">
                    {data.status}
                  </span>
                </div>
              </div>

              <div className="h-8" />
            </div>
          </div>
        </div>
      </div>

      {/* CLEAN MOBILE-FRIENDLY CARD CONTROLS */}
      <div className="w-full max-w-[356px] mx-auto grid grid-cols-2 gap-2 p-2.5 bg-card rounded-2xl border border-border shadow-xs">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setIsFlipped((f) => !f)}
          leftIcon={<RotateCw className="h-4 w-4 text-primary" />}
          className="w-full"
        >
          {isFlipped ? 'Front Side' : 'Flip Card'}
        </Button>

        <Button
          variant="primary"
          size="sm"
          onClick={() => setShowQRModal(true)}
          leftIcon={<QrCode className="h-4 w-4" />}
          className="w-full"
        >
          Full QR Pass
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={handleCopyId}
          leftIcon={<Copy className="h-3.5 w-3.5" />}
          className="w-full"
        >
          Copy ID
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={handlePrint}
          leftIcon={<Printer className="h-3.5 w-3.5" />}
          className="w-full"
        >
          Print / PDF
        </Button>
      </div>

      {/* QR VERIFICATION PASS MODAL */}
      <Modal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        title="Official EduScholar QR Pass"
        description="Present this QR code for QCYDO and partner school verification."
        maxWidth="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowQRModal(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handlePrint}
              leftIcon={<Printer className="h-4 w-4" />}
            >
              Print / Save PDF
            </Button>
          </>
        }
      >
        <div className="space-y-5 text-center">
          <div className="flex justify-center">
            <Badge variant="success" size="md">
              <ShieldCheck className="h-3.5 w-3.5" /> {data.status || 'Official QCYDO Record'}
            </Badge>
          </div>

          <div className="flex flex-col items-center justify-center p-5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-border space-y-3">
            <div className="p-3.5 bg-white rounded-2xl shadow-md border-2 border-[#a07b3b]/60">
              <QRCodeSVG value={qrPayload} size={184} level="H" includeMargin={true} />
            </div>
            <div className="space-y-0.5">
              <p className="font-mono text-xs font-bold text-foreground">
                ID: {data.studentId}
              </p>
              <p className="text-[11px] text-muted-foreground max-w-xs">
                Scan to verify scholarship standing via the official Quezon City Youth Development Office registry.
              </p>
            </div>
          </div>

          <div className="text-left bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-border space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-2">
              <span className="text-muted-foreground">Scholar Name</span>
              <span className="font-bold text-foreground text-right">{data.fullName}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-2">
              <span className="text-muted-foreground">Institution</span>
              <span className="font-semibold text-foreground text-right">{data.school}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-2">
              <span className="text-muted-foreground">Program Track</span>
              <span className="font-semibold text-primary text-right">{data.programName}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Valid Term</span>
              <span className="font-semibold text-foreground text-right">
                {data.currentTerm || data.validUntil || 'AY 2026-2027'}
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default EduScholarDigitalIDCard;
