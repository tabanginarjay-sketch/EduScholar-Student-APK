import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  GraduationCap,
  Building2,
  UserCheck,
  Printer,
  Award,
  CheckCircle2,
  Calendar,
  Clock,
  BookOpen,
  FileCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/student/ui/PageHeader';
import { LoadingState } from '../../components/student/ui/StateFeedback';
import { StudentProfilesSearchPage } from '../admin/StudentProfilesSearchPage';
import { formatCurrency, formatDate } from '../../utils/cn';
import {
  EduScholarDigitalIDCard,
  type DigitalIDData,
} from '../../components/student/EduScholarDigitalIDCard';
import { getMyScholarRecord, type ScholarRegistryRecord } from '../../api/registry';

export const StudentRegistryPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'system_admin';
  const profile = user?.basicProfile;

  const [scholarRecord, setScholarRecord] = useState<ScholarRegistryRecord | null>(null);
  const [isLoading, setIsLoading] = useState(!isAdmin);

  useEffect(() => {
    if (isAdmin) return;
    let mounted = true;
    setIsLoading(true);
    getMyScholarRecord()
      .then((res) => {
        if (mounted && res.data) {
          setScholarRecord(res.data);
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch live scholar registry record:', err);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isAdmin]);

  // Preserve Admin Master Console untouched
  if (isAdmin) {
    return <StudentProfilesSearchPage />;
  }

  const isVerified = Boolean(
    (scholarRecord as any)?.is_verified_scholar ||
      (scholarRecord?.grant_amount && scholarRecord.grant_amount > 0)
  );

  const studentId =
    scholarRecord?.student_id ||
    profile?.studentId ||
    user?.student_id ||
    user?.studentId ||
    'Pending Assignment';
  const fullName = scholarRecord?.full_name || user?.name || profile?.fullName || 'Student Applicant';
  const email = scholarRecord?.email || profile?.email || user?.email || 'Not provided';
  const schoolName = scholarRecord?.school || user?.department || 'Not specified';
  const programName =
    scholarRecord?.program_name ||
    (isVerified ? 'Quezon City Scholarship Program' : 'No Active Scholarship Grant');
  const department =
    scholarRecord?.department || user?.major || user?.department || 'Not specified';
  const yearLevel = scholarRecord?.year_level || profile?.yearLevel || 'Not specified';
  const gwa =
    scholarRecord?.gwa !== undefined && scholarRecord?.gwa !== null
      ? scholarRecord.gwa
      : user?.gpa ?? profile?.gpa ?? 'N/A';
  const currentTerm = scholarRecord?.current_term || 'AY 2026-2027';
  const scholarshipAge =
    scholarRecord?.scholarship_age ||
    (isVerified ? 'Active Registration' : 'Applicant Record');
  const status =
    scholarRecord?.status ||
    (isVerified ? 'Active Good Standing' : 'Registered Student Applicant');
  const grantAmount = scholarRecord?.grant_amount || 0;
  const barangay = scholarRecord?.barangay || user?.barangay || profile?.barangay || '';
  const address = scholarRecord?.address || user?.address || profile?.address || '';
  const phone = scholarRecord?.phone || user?.phone || profile?.phone || '';

  const digitalIDData: DigitalIDData = {
    studentId,
    fullName,
    email,
    school: schoolName,
    department,
    programName,
    yearLevel,
    gwa,
    status,
    validUntil: currentTerm,
    avatar: scholarRecord?.avatar || user?.avatar,
    barangay: barangay || undefined,
    address: address || undefined,
    phone: phone || undefined,
    emergencyContactName: profile?.emergencyContactName || undefined,
    emergencyContactPhone: profile?.emergencyContactPhone || undefined,
    currentTerm,
    scholarshipAge,
    grantAmount,
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="QCYDO Official Credential"
        title="Digital Scholar ID & Registry"
        description="Official verified enrollment record, scannable QR scholar pass, and scholarship standing under the Quezon City Youth Development Office."
        badge={
          <Badge variant={isVerified ? 'success' : 'info'} size="md">
            <ShieldCheck className="h-3.5 w-3.5" />
            {isVerified ? 'Verified QC Scholar' : 'Applicant Registry'}
          </Badge>
        }
        actions={
          <Button
            variant="outline"
            size="md"
            onClick={() => window.print()}
            leftIcon={<Printer className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Print Registry Record
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState label="Syncing official scholar registry record..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Digital Scholar Pass Card */}
          <div className="lg:col-span-5 xl:col-span-4">
            <EduScholarDigitalIDCard data={digitalIDData} />
          </div>

          {/* Registry Details & Scholarship Standing */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {/* Registrar Verification Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserCheck className="h-5 w-5 text-primary" />
                  Registrar &amp; Identity Details
                </CardTitle>
                <CardDescription>
                  Synced from your live EduScholar account and official QCYDO registry record.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                      Student ID Number
                    </span>
                    <span className="font-bold text-foreground text-sm font-mono block break-all">
                      {studentId}
                    </span>
                  </div>

                  <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                      Registered Email
                    </span>
                    <span className="font-semibold text-foreground block break-all">
                      {email}
                    </span>
                  </div>

                  <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                      Institution / Partner School
                    </span>
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{schoolName}</span>
                    </span>
                  </div>

                  <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                      Course / Department
                    </span>
                    <span className="font-semibold text-foreground block truncate">
                      {department}
                    </span>
                  </div>

                  <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                      Year Level &amp; GWA
                    </span>
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <GraduationCap className="h-3.5 w-3.5 text-primary shrink-0" />
                      {yearLevel} — GWA: {gwa}
                    </span>
                  </div>

                  <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                      QC Residency Barangay
                    </span>
                    <span className="font-semibold text-foreground block">
                      {barangay || 'Quezon City'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Official Scholarship Enrollment & Standing */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="h-5 w-5 text-primary" />
                  Scholarship Enrollment &amp; Standing
                </CardTitle>
                <CardDescription>
                  Current program assignment, grant value, and disbursement status.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div className="p-4 bg-blue-50/60 dark:bg-blue-950/30 rounded-2xl border border-blue-200/80 dark:border-blue-900/60 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5" /> Program Track
                    </span>
                    <h4 className="font-heading font-bold text-foreground text-sm">
                      {programName}
                    </h4>
                    <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold block">
                      {grantAmount > 0
                        ? `Award Value: ${formatCurrency(grantAmount)} / Semester`
                        : 'Pending Grant Assessment'}
                    </span>
                  </div>

                  <div className="p-4 bg-slate-50/80 dark:bg-slate-800/60 rounded-2xl border border-border/70 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" /> Active Term
                    </span>
                    <h4 className="font-heading font-bold text-foreground text-sm">
                      {currentTerm}
                    </h4>
                    <span className="font-mono text-[11px] text-primary font-semibold block truncate">
                      {scholarRecord?.application_code
                        ? `Ref: ${scholarRecord.application_code}`
                        : `ID: ${studentId}`}
                    </span>
                  </div>

                  <div className="p-4 bg-slate-50/80 dark:bg-slate-800/60 rounded-2xl border border-border/70 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> Scholar Tenure
                    </span>
                    <h4 className="font-heading font-bold text-foreground text-sm">
                      {scholarshipAge}
                    </h4>
                    <span className="text-[11px] text-muted-foreground block">
                      {scholarRecord?.submission_date
                        ? `Recorded ${formatDate(scholarRecord.submission_date)}`
                        : `Academic Term: ${currentTerm}`}
                    </span>
                  </div>

                  <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <FileCheck className="h-3.5 w-3.5" /> Official Standing
                    </span>
                    <div className="pt-0.5">
                      <Badge variant={isVerified ? 'success' : 'info'} size="md">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {status}
                      </Badge>
                    </div>
                    <span className="text-[11px] text-muted-foreground block">
                      Disbursement:{' '}
                      <span className="font-semibold text-foreground">
                        {scholarRecord?.disbursement_status || (isVerified ? 'Scheduled' : 'Not Applicable')}
                      </span>
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentRegistryPage;
