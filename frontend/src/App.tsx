import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { SessionTimeoutWrapper } from './components/auth/SessionTimeoutWrapper';

import { LoginPage } from './pages/auth/LoginPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';

// Public Phase 6 Pages
import { LandingPage } from './pages/public/LandingPage';
import { PublicServicesPortalPage } from './pages/public/PublicServicesPortalPage';
import { EScholarPage } from './pages/public/EScholarPage';
import { ScholarEguidePage } from './pages/public/ScholarEguidePage';
import { ScholarProgAvailablePage } from './pages/public/ScholarProgAvailablePage';
import { ContactPage } from './pages/public/ContactPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';

import { DashboardPage } from './pages/DashboardPage';
import { OpportunitiesPage } from './pages/OpportunitiesPage';
import { ScholarshipsPage } from './pages/ScholarshipsPage';
import { BursariesPage } from './pages/BursariesPage';
import { WorkStudyPage } from './pages/WorkStudyPage';
import { ScholarshipApplyPage } from './pages/ScholarshipApplyPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { DocumentVaultPage } from './pages/DocumentVaultPage';
import { MessagesPage } from './pages/MessagesPage';
import { CalendarPage } from './pages/CalendarPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SupportPage } from './pages/SupportPage';
import { ProfileManagementPage } from './pages/ProfileManagementPage';
import { AdminPartnerSchoolsPage } from './pages/admin/AdminPartnerSchoolsPage';

import { ReportsModulePage } from './pages/admin/ReportsModulePage';
import { StudentProfilesSearchPage } from './pages/admin/StudentProfilesSearchPage';
import { ApplicationReviewQueuePage } from './pages/admin/ApplicationReviewQueuePage';

// Supervisor & Staff Phase 5 Pages
import { StudentEvaluationsPage } from './pages/supervisor/StudentEvaluationsPage';
import { EnrollmentVerificationPage } from './pages/supervisor/EnrollmentVerificationPage';
import { MyAssignedStudentsPage } from './pages/supervisor/MyAssignedStudentsPage';

// New Role-Aware Pages
import { AcademicMonitoringPage } from './pages/school/AcademicMonitoringPage';
import { BudgetPage } from './pages/treasury/BudgetPage';
import { ReconciliationPage } from './pages/treasury/ReconciliationPage';
import { PayrollAuthorizationPage } from './pages/treasury/PayrollAuthorizationPage';

// Student TODO.md Specific Pages
import { BasicFormPage } from './pages/student/BasicFormPage';
import { ApplicationForm } from './pages/student/ApplicationForm';
import { SchoolAidDistributionPage } from './pages/student/SchoolAidDistributionPage';
import { StudentRegistryPage } from './pages/student/StudentRegistryPage';
import { EducationMonitoringReportsPage } from './pages/student/EducationMonitoringReportsPage';

// AI & Interaction Features Pages
import { ScholarshipQuizPage } from './pages/student/ScholarshipQuizPage';
import { SmartRecommendationsPage } from './pages/student/SmartRecommendationsPage';
import { OneClickRenewalPage } from './pages/student/OneClickRenewalPage';
import { SurveysPage } from './pages/student/SurveysPage';
import { BatchVerificationPage } from './pages/school/BatchVerificationPage';

// System Administration Phase 7 Pages
import { UserManagementPage } from './pages/admin/UserManagementPage';
import { SuperAdminPage } from './pages/admin/SuperAdminPage';
import { RolePermissionManagementPage } from './pages/admin/RolePermissionManagementPage';
import { SystemConfigPage } from './pages/admin/SystemConfigPage';
import { MasterStudentDatabasePage } from './pages/admin/MasterStudentDatabasePage';
import { EmployerManagementPage } from './pages/admin/EmployerManagementPage';
import { FundPoolsManagementPage } from './pages/admin/FundPoolsManagementPage';
import { SystemWorkflowsPage } from './pages/admin/SystemWorkflowsPage';
import { ApiIntegrationsPage } from './pages/admin/ApiIntegrationsPage';
import { SystemLogsPage } from './pages/admin/SystemLogsPage';
import { DatabaseManagementPage } from './pages/admin/DatabaseManagementPage';
import { MaintenanceModePage } from './pages/admin/MaintenanceModePage';
import { SecurityManagementPage } from './pages/admin/SecurityManagementPage';

// Phase 8 Analytics Page
import { AdvancedAnalyticsPage } from './pages/admin/AdvancedAnalyticsPage';

import { WebSocketProvider } from './context/WebSocketContext';
import { ResponsiveToaster } from './components/common/ResponsiveToaster';
import { CookieConsentBanner } from './components/common/CookieConsentBanner';
import { PrivacyPolicyPage } from './pages/public/PrivacyPolicyPage';
import { TermsConditionsPage } from './pages/public/TermsConditionsPage';
import { RefundPolicyPage } from './pages/public/RefundPolicyPage';
import { CookiePolicyPage } from './pages/public/CookiePolicyPage';
import { SchoolVerificationPage } from './pages/public/SchoolVerificationPage';
import { SessionLockModal } from './components/common/SessionLockModal';
import { NativeAppBridge, NativeEntryGate } from './components/mobile/NativeAppBridge';

export function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <WebSocketProvider>
            <BrowserRouter>
              <NativeAppBridge />
              <SessionLockModal />
              <ResponsiveToaster />
              <CookieConsentBanner />
              <Routes>
          {/* Public Unauthenticated Routes */}
          <Route path="/" element={<NativeEntryGate />} />
          <Route path="/home" element={<NativeEntryGate />} />
          <Route path="/education-scholarship" element={<LandingPage />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/scholar-eguide" element={<ScholarEguidePage />} />
          <Route path="/scholarship-eguide" element={<ScholarEguidePage />} />
          <Route path="/scholar-prog-available" element={<ScholarProgAvailablePage />} />
          <Route path="/campus-aid-hub" element={<PublicServicesPortalPage />} />
          <Route path="/public" element={<PublicServicesPortalPage />} />
          <Route path="/e-scholar" element={<EScholarPage />} />
          <Route path="/escholar" element={<EScholarPage />} />
          <Route path="/e%20scholar" element={<EScholarPage />} />
          <Route path="/eservices/education-scholarship" element={<EScholarPage />} />
          <Route path="/student/application-form" element={<ApplicationForm />} />
          <Route path="/application-form" element={<ApplicationForm />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsConditionsPage />} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />
          <Route path="/cookies" element={<CookiePolicyPage />} />
          <Route path="/verify-school/:token" element={<SchoolVerificationPage />} />
          <Route path="/404" element={<NotFoundPage />} />

          {/* Public Auth Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<RegisterPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ForgotPasswordPage />} />

          <Route path="/renewal" element={<OneClickRenewalPage />} />
          <Route path="/student/renewal" element={<OneClickRenewalPage />} />

          {/* Protected Application Shell */}
          <Route element={<ProtectedRoute />}>
            <Route element={<SessionTimeoutWrapper><AppLayout /></SessionTimeoutWrapper>}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/admin/dashboard" element={<DashboardPage />} />
              <Route path="/admin/home" element={<DashboardPage />} />
              <Route path="/student/dashboard" element={<DashboardPage />} />
              <Route path="/supervisor/dashboard" element={<DashboardPage />} />
              <Route path="/school/dashboard" element={<DashboardPage />} />
              <Route path="/treasury/dashboard" element={<DashboardPage />} />
              <Route path="/system-admin/dashboard" element={<DashboardPage />} />
              <Route path="/basic-form" element={<BasicFormPage />} />
              <Route path="/apply" element={<OpportunitiesPage />} />
              <Route path="/apply/scholarship" element={<ScholarshipApplyPage />} />
              <Route path="/scholarships" element={<ScholarshipsPage />} />
              <Route path="/bursaries" element={<BursariesPage />} />
              <Route path="/bursary" element={<BursariesPage />} />
              <Route path="/work-study" element={<WorkStudyPage />} />
              <Route path="/workstudy" element={<WorkStudyPage />} />
              <Route path="/apply/work-study" element={<WorkStudyPage />} />
              <Route path="/reports" element={<ReportsModulePage />} />
              <Route path="/applications" element={<ApplicationsPage />} />
              <Route path="/applications/certificate" element={<ApplicationsPage />} />
              <Route path="/certificate" element={<ApplicationsPage />} />
              <Route path="/documents" element={<DocumentVaultPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/support" element={<SupportPage />} />
              <Route path="/messages" element={<MessagesPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/student/registry" element={<StudentRegistryPage />} />
              <Route path="/student-registry" element={<StudentRegistryPage />} />
              <Route path="/student/profile" element={<StudentRegistryPage />} />
              <Route path="/profile" element={<ProfileManagementPage />} />
              <Route path="/profile-management" element={<ProfileManagementPage />} />
              <Route path="/settings" element={<ProfileManagementPage />} />
              <Route path="/user/profile" element={<ProfileManagementPage />} />

              {/* Student Interactive Features Routes */}
              <Route path="/quiz" element={<ScholarshipQuizPage />} />
              <Route path="/recommendations" element={<SmartRecommendationsPage />} />
              <Route path="/surveys" element={<SurveysPage />} />

              {/* Partner Schools Database (Admin, Supervisor, System Admin, School Coordinator) */}
              <Route element={<ProtectedRoute allowedRoles={['admin', 'supervisor', 'system_admin', 'school_coordinator']} />}>
                <Route path="/admin/partner-schools" element={<AdminPartnerSchoolsPage />} />
                <Route path="/admin/partners" element={<AdminPartnerSchoolsPage />} />
                <Route path="/school/partner-schools" element={<AdminPartnerSchoolsPage />} />
              </Route>

              {/* Admin, Supervisor & Staff Phase 4 & 8 Routes */}
              <Route element={<ProtectedRoute allowedRoles={['admin', 'supervisor', 'system_admin']} />}>
                <Route path="/admin/review-queue" element={<ApplicationReviewQueuePage />} />
                <Route path="/admin/application-review" element={<ApplicationReviewQueuePage />} />
                <Route path="/admin/review" element={<ApplicationReviewQueuePage />} />
                <Route path="/admin/queue" element={<ApplicationReviewQueuePage />} />
                <Route path="/admin/applications" element={<ApplicationReviewQueuePage />} />
                <Route path="/admin/review-applications" element={<ApplicationReviewQueuePage />} />
                <Route path="/admin/endorsements" element={<BatchVerificationPage />} />
                <Route path="/admin/scholarships" element={<ScholarshipsPage />} />
                <Route path="/admin/school-aid-distribution" element={<SchoolAidDistributionPage />} />
                <Route path="/school-aid-distribution" element={<SchoolAidDistributionPage />} />
                <Route path="/admin/student-registry" element={<StudentRegistryPage />} />
                <Route path="/student-registry" element={<StudentRegistryPage />} />
                <Route path="/admin/education-reports" element={<EducationMonitoringReportsPage />} />
                <Route path="/education-reports" element={<EducationMonitoringReportsPage />} />
                <Route path="/admin/reports" element={<ReportsModulePage />} />
                <Route path="/admin/student-profiles" element={<StudentProfilesSearchPage />} />
                <Route path="/analytics" element={<AdvancedAnalyticsPage />} />
              </Route>

              {/* Supervisor Routes */}
              <Route element={<ProtectedRoute allowedRoles={['supervisor', 'admin', 'system_admin']} />}>
                <Route path="/supervisor/evaluations" element={<StudentEvaluationsPage />} />
                <Route path="/supervisor/enrollment-verification" element={<EnrollmentVerificationPage />} />
                <Route path="/supervisor/enrollment" element={<EnrollmentVerificationPage />} />
                <Route path="/supervisor/assigned-students" element={<MyAssignedStudentsPage />} />
                <Route path="/supervisor/endorsements" element={<BatchVerificationPage />} />
                <Route path="/supervisor/endorsements/*" element={<BatchVerificationPage />} />
                <Route path="/supervisor/batch-verification" element={<BatchVerificationPage />} />
              </Route>

              {/* School Coordinator Routes */}
              <Route element={<ProtectedRoute allowedRoles={['school_coordinator', 'system_admin', 'admin', 'supervisor']} />}>
                <Route path="/school/portal" element={<EnrollmentVerificationPage />} />
                <Route path="/school/enrollment" element={<EnrollmentVerificationPage />} />
                <Route path="/school/batch-verification" element={<BatchVerificationPage />} />
                <Route path="/school/batch-verification/*" element={<BatchVerificationPage />} />
                <Route path="/school/endorsements" element={<BatchVerificationPage />} />
                <Route path="/school/endorsements/*" element={<BatchVerificationPage />} />
                <Route path="/school/endorsement" element={<BatchVerificationPage />} />
                <Route path="/school/endorsement/*" element={<BatchVerificationPage />} />
                <Route path="/school/academic" element={<AcademicMonitoringPage />} />
                <Route path="/school/academic-monitoring" element={<AcademicMonitoringPage />} />
                <Route path="/school/reports" element={<ReportsModulePage />} />
              </Route>

              {/* Treasury Routes */}
              <Route element={<ProtectedRoute allowedRoles={['treasury', 'system_admin', 'admin']} />}>
                <Route path="/treasury/payroll" element={<PayrollAuthorizationPage />} />
                <Route path="/treasury/authorization" element={<PayrollAuthorizationPage />} />
                <Route path="/treasury/budget" element={<BudgetPage />} />
                <Route path="/treasury/reports" element={<ReportsModulePage />} />
                <Route path="/treasury/reconciliation" element={<ReconciliationPage />} />
              </Route>
              
              {/* Phase 7 System Administration Routes */}
              <Route element={<ProtectedRoute allowedRoles={['system_admin', 'admin']} />}>
                <Route path="/admin/super" element={<SuperAdminPage />} />
                <Route path="/admin/super-admin" element={<SuperAdminPage />} />
                <Route path="/admin/users" element={<UserManagementPage />} />
                <Route path="/admin/roles" element={<RolePermissionManagementPage />} />
                <Route path="/admin/roles-permissions" element={<RolePermissionManagementPage />} />
                <Route path="/admin/config" element={<SystemConfigPage />} />
                <Route path="/admin/system-config" element={<SystemConfigPage />} />
                <Route path="/admin/students" element={<MasterStudentDatabasePage />} />
                <Route path="/admin/master-students" element={<MasterStudentDatabasePage />} />
                <Route path="/admin/master-student-db" element={<MasterStudentDatabasePage />} />
                <Route path="/admin/employers" element={<EmployerManagementPage />} />
                <Route path="/admin/funds" element={<FundPoolsManagementPage />} />
                <Route path="/admin/fund-pools" element={<FundPoolsManagementPage />} />
                <Route path="/admin/workflows" element={<SystemWorkflowsPage />} />
                <Route path="/admin/integrations" element={<ApiIntegrationsPage />} />
                <Route path="/admin/api-integrations" element={<ApiIntegrationsPage />} />
                <Route path="/admin/logs" element={<SystemLogsPage />} />
                <Route path="/admin/system-logs" element={<SystemLogsPage />} />
                <Route path="/admin/database" element={<DatabaseManagementPage />} />
                <Route path="/admin/maintenance" element={<MaintenanceModePage />} />
                <Route path="/admin/security" element={<SecurityManagementPage />} />
                <Route path="/admin/backups" element={<DatabaseManagementPage />} />
              </Route>
            </Route>
          </Route>

          {/* Fallback Catch-all Route to 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
          </WebSocketProvider>
        </AuthProvider>
    </LanguageProvider>
  </ThemeProvider>
  );
}

export default App;