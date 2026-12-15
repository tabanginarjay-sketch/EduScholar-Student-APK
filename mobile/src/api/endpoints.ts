import api from './client';
import type {
  StudentUser,
  ScholarshipProgram,
  ExternalOpportunity,
  BursaryItem,
  WorkStudyJob,
  StudentApplication,
  AppNotification,
  AnnouncementItem,
  CalendarEventItem,
  ConversationThread,
  ChatMessageItem,
  SupportTicketItem,
  ScholarRegistryRecord,
  StudentDashboardSummary,
} from '../types';

// Health
export const checkServerHealth = () => api.get<{ status: string; system?: string; version?: string }>('/health');

// Auth (real Express 5 JWT + 6-digit OTP)
export const loginRequest = (email: string, password: string) =>
  api.post<{
    requireOtp?: boolean;
    requirePasswordReset?: boolean;
    mustResetPassword?: boolean;
    reason?: string;
    token?: string;
    user?: StudentUser;
    message?: string;
  }>('/auth/login', { email, password });

export const verifyLoginOtp = (email: string, otp: string) =>
  api.post<{ token: string; user: StudentUser; message?: string }>('/auth/verify-otp', {
    email,
    otp,
  });

export const resendOtp = (email: string, purpose = 'login') =>
  api.post<{ success: boolean; message?: string }>('/auth/resend-otp', { email, purpose });

export const registerStudent = (name: string, email: string, password: string) =>
  api.post<{ success: boolean; message?: string; email: string }>('/auth/register', {
    name,
    email,
    password,
    role: 'student',
  });

export const forgotPassword = (email: string) =>
  api.post<{ success: boolean; message?: string }>('/auth/forgot-password', { email });

export const updateLegacyPassword = (email: string, currentPassword: string, newPassword: string) =>
  api.post<{ success: boolean; message?: string; token?: string; user?: StudentUser }>(
    '/auth/update-legacy-password',
    { email, currentPassword, newPassword }
  );

export const setupMpin = (mpin: string) =>
  api.post<{ success: boolean; mpinEnabled: boolean; deviceToken: string; email: string; message?: string }>(
    '/auth/mpin/setup',
    { mpin }
  );

export const disableMpin = () =>
  api.delete<{ success: boolean; mpinEnabled: boolean; message?: string }>('/auth/mpin');

export const loginWithMpin = (payload: { email: string; mpin: string; deviceToken: string }) =>
  api.post<{ success: boolean; token: string; user: StudentUser; message?: string }>(
    '/auth/mpin/login',
    payload
  );

export const getCurrentUser = () => api.get<{ user: StudentUser }>('/auth/me');

export const updateStudentProfile = (payload: Partial<StudentUser>) =>
  api.put<{ message: string; user: StudentUser }>('/auth/profile', payload);

// Scholar ID QR Quick Login (secure challenge-response + biometric devices)
export interface QrChallengeResponse {
  success: boolean;
  challengeId: string;
  nonce: string;
  expiresAt: string;
  expiresInSeconds: number;
  verificationMethod: 'biometric_device' | 'email_otp';
  trustedDeviceName?: string | null;
  maskedName: string;
  maskedEmail: string;
  message: string;
}

export interface TrustedDeviceRecord {
  device_id: string;
  device_name: string;
  platform: string;
  biometric_type?: string;
  last_used_at?: string | null;
  created_at: string;
}

export const createQrLoginChallenge = (qrPayload: string, deviceId?: string | null) =>
  api.post<QrChallengeResponse>('/auth/qr-login/challenge', { qrPayload, deviceId });

export const verifyQrDeviceChallenge = (payload: {
  challengeId: string;
  deviceId: string;
  signature: string;
}) =>
  api.post<{ success: boolean; token: string; user: StudentUser; message?: string }>(
    '/auth/qr-login/verify-device',
    payload
  );

export const verifyQrOtpChallenge = (payload: { challengeId: string; otp: string }) =>
  api.post<{
    success: boolean;
    token: string;
    user: StudentUser;
    canEnrollDevice?: boolean;
    message?: string;
  }>('/auth/qr-login/verify-otp', payload);

export const resendQrLoginOtp = (challengeId: string) =>
  api.post<{ success: boolean; message?: string }>('/auth/qr-login/resend-otp', { challengeId });

export const getTrustedDevices = () =>
  api.get<{ success: boolean; devices: TrustedDeviceRecord[] }>('/auth/qr-login/devices');

export const registerTrustedDevice = (payload: {
  deviceId: string;
  deviceName: string;
  platform: string;
  publicKeyHex: string;
  biometricType?: string;
}) =>
  api.post<{ success: boolean; message: string; device: TrustedDeviceRecord }>(
    '/auth/qr-login/devices',
    payload
  );

export const revokeTrustedDevice = (deviceId: string) =>
  api.delete<{ success: boolean; message: string }>(
    `/auth/qr-login/devices/${encodeURIComponent(deviceId)}`
  );

// FIDO2 / WebAuthn Passkeys (Android Fingerprint / Face Unlock, iOS Face ID / Touch ID, Windows Hello)
export interface PasskeyRecord {
  id: number;
  credential_id: string;
  device_name: string;
  device_type: 'singleDevice' | 'multiDevice' | string;
  backed_up: boolean;
  last_used_at?: string | null;
  created_at: string;
}

export const getPasskeyRegisterOptions = () =>
  api.post<{ success: boolean; challengeId: string; options: any }>('/auth/passkey/register/options');

export const verifyPasskeyRegistration = (payload: {
  challengeId: string;
  credential: any;
  deviceName?: string;
}) =>
  api.post<{ success: boolean; message: string; passkey: PasskeyRecord }>(
    '/auth/passkey/register/verify',
    payload
  );

export const getPasskeyLoginOptions = (email?: string) =>
  api.post<{ success: boolean; challengeId: string; options: any }>(
    '/auth/passkey/login/options',
    email ? { email } : {}
  );

export const verifyPasskeyLogin = (payload: { challengeId: string; credential: any }) =>
  api.post<{ success: boolean; token: string; user: StudentUser; message?: string }>(
    '/auth/passkey/login/verify',
    payload
  );

export const getMyPasskeys = () =>
  api.get<{ success: boolean; passkeys: PasskeyRecord[] }>('/auth/passkey/list');

export const revokeMyPasskey = (passkeyId: number) =>
  api.delete<{ success: boolean; message: string }>(`/auth/passkey/${passkeyId}`);

// Applications
export const getMyApplications = () => api.get<StudentApplication[]>('/applications');

export const getMyDashboard = () => api.get<StudentDashboardSummary>('/my-dashboard');

export const createApplication = (payload: Record<string, any>) =>
  api.post<StudentApplication>('/applications', payload);

export const resubmitApplicationDocument = (
  appId: string | number,
  payload: { documentId: string; name: string; size?: string; fileData?: string; category?: string }
) =>
  api.post<{ success: boolean; message: string; newStatus?: string }>(
    `/applications/${appId}/resubmit-document`,
    payload
  );

export interface ApplicationHistoryEvent {
  id: number;
  actor_role: string;
  action: string;
  previous_state?: string | null;
  new_state?: string | null;
  entity_type: string;
  entity_id: string;
  rationale?: string | null;
  timestamp: string;
}

export interface ApplicationHistoryResponse {
  success: boolean;
  totalRecords: number;
  applications: StudentApplication[];
  renewals: StudentApplication[];
  allRecords: StudentApplication[];
  timeline: ApplicationHistoryEvent[];
  registryRecord?: ScholarRegistryRecord | null;
}

export const getApplicationHistory = () =>
  api.get<ApplicationHistoryResponse>('/applications/history');

export const submitScholarshipRenewal = (payload: {
  targetTerm: string;
  currentGwa: number;
  unitsEnrolled?: number;
  school?: string;
  course?: string;
  phone?: string;
  barangay?: string;
  confirmed: boolean;
  documentsSubmitted: Array<{
    name: string;
    category: string;
    size: string;
    mimeType: string;
    fileData: string;
  }>;
}) =>
  api.post<{ success: boolean; message: string; application: StudentApplication }>(
    '/applications/renewal',
    payload
  );

// Programs & Financial Aid
export const getScholarships = () => api.get<ScholarshipProgram[]>('/scholarships');
export const getOpportunities = () => api.get<ExternalOpportunity[]>('/opportunities');
export const getBursaries = () => api.get<BursaryItem[]>('/bursaries');
export const getWorkStudyJobs = () => api.get<{ success?: boolean; data?: WorkStudyJob[] } | WorkStudyJob[]>('/work-study/jobs');
export const getPortalSettings = () => api.get<{ success?: boolean; data?: { isOpen: boolean; closedMessage?: string; academicYear?: string; term?: string } }>('/portal-settings');

// Document Vault
export const getMyDocuments = (options?: { summary?: boolean; signal?: AbortSignal }) => {
  if (!options) return api.get<any[]>('/documents');
  return api.get<any[]>('/documents', {
    ...(options.summary ? { params: { summary: '1' } } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
};

export const getDocumentById = (id: string | number, signal?: AbortSignal) =>
  api.get<any>(`/documents/${encodeURIComponent(String(id))}`, signal ? { signal } : undefined);

export const uploadVaultDocument = (payload: {
  name: string;
  category: string;
  size?: string;
  fileData?: string;
  mimeType?: string;
  applicationId?: string;
  clientQuality?: import('../types').ClientDocumentQuality | null;
}) => api.post<any>('/documents', payload);

export const resubmitVaultDocument = (
  id: string | number,
  payload: {
    name: string;
    category?: string;
    size: string;
    fileData: string;
    mimeType: string;
    clientQuality?: import('../types').ClientDocumentQuality | null;
  }
) =>
  api.post<{
    success: boolean;
    message: string;
    document: any;
    replacedDocumentId: number;
    validation?: import('../types').DocumentValidationResult | null;
  }>(`/documents/${id}/resubmit`, payload);

export const getDocumentHistory = (id: string | number) =>
  api.get<{
    documentId: number;
    verificationStatus: string;
    history: Array<{
      id: number;
      actor_id: string;
      actor_role: string;
      action: string;
      previous_state?: string;
      new_state?: string;
      rationale?: string;
      timestamp: string;
    }>;
  }>(`/documents/${encodeURIComponent(String(id))}/history`);

export const updateVaultDocumentCategory = (id: string | number, category: string) =>
  api.patch<{ success: boolean; document: any }>(
    `/documents/${encodeURIComponent(String(id))}/category`,
    { category }
  );

export const deleteVaultDocument = (id: string) => api.delete(`/documents/${id}`);

// Digital Scholar ID & Registry
export const getMyScholarRecord = () => api.get<ScholarRegistryRecord>('/registry/me');

// Notifications & Native Push Preferences
export interface PushStatusResponse {
  fcmConfigured: boolean;
  provider: string;
  activeDevices: number;
  preferences: {
    push_enabled: boolean;
    scholarship_updates: boolean;
    application_updates: boolean;
    document_reminders: boolean;
    announcements: boolean;
    support_messages: boolean;
    sound_enabled: boolean;
    vibration_enabled: boolean;
  };
}

export const getMyNotifications = () =>
  api.get<{ notifications: AppNotification[]; unreadCount?: number }>('/notifications');
export const markNotificationRead = (id: string) => api.patch(`/notifications/${id}/read`);
export const markAllNotificationsRead = () => api.patch('/notifications/read-all');
export const getPushStatus = () => api.get<PushStatusResponse>('/notifications/push/status');
export const registerPushToken = (payload: {
  token: string;
  platform?: 'android' | 'ios' | 'web';
  deviceId?: string;
  deviceName?: string;
}) => api.post<{ success: boolean; fcmConfigured: boolean; activeDevices: number }>('/notifications/push/register', payload);
export const unregisterPushToken = (token?: string) =>
  api.delete<{ success: boolean; deactivated: number }>('/notifications/push/token', {
    data: token ? { token } : {},
  });
export const getNotificationPreferences = () =>
  api.get<{ success: boolean; fcmConfigured: boolean; preferences: PushStatusResponse['preferences'] }>(
    '/notifications/preferences'
  );
export const updateNotificationPreferences = (
  payload: Partial<PushStatusResponse['preferences']>
) =>
  api.put<{ success: boolean; fcmConfigured: boolean; preferences: PushStatusResponse['preferences'] }>(
    '/notifications/preferences',
    payload
  );

// Communication, Announcements & Support
export const getAnnouncements = () =>
  api.get<{ success?: boolean; data: AnnouncementItem[] }>('/communication/announcements');
export const getConversations = () =>
  api.get<{ success?: boolean; data: ConversationThread[] }>('/communication/conversations');
export const getConversationMessages = (conversationId: string) =>
  api.get<{ success?: boolean; data: ChatMessageItem[] }>(`/communication/messages/${conversationId}`);
export const sendChatMessage = (payload: {
  conversation_id: string;
  message: string;
  recipient_id?: number;
}) => api.post<{ success?: boolean; data: ChatMessageItem }>('/communication/messages', payload);

export const getSupportTickets = () =>
  api.get<{ success?: boolean; data: SupportTicketItem[] }>('/tickets');
export const createSupportTicket = (payload: {
  subject: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High';
  description: string;
  applicant_name?: string;
  applicant_email?: string;
}) => api.post<{ success?: boolean; data: SupportTicketItem }>('/tickets', payload);

// Calendar
export const getCalendarEvents = () =>
  api.get<{ success?: boolean; data: CalendarEventItem[] }>('/calendar/events');

// Ask GovServe Live Student Assistant
export interface AssistantActionLink {
  label: string;
  route: string;
}

export interface AssistantWelcomeResponse {
  greeting: string;
  suggestions: string[];
  hasLiveAi?: boolean;
  unreadCount?: number;
  missingDocsCount?: number;
}

export interface AssistantAskResponse {
  reply: string;
  actions: AssistantActionLink[];
  suggestions: string[];
  mode: 'gemini-live' | 'live-govserve';
  timestamp: string;
}

export const getAssistantWelcome = (route?: string) =>
  api.get<AssistantWelcomeResponse>(
    '/assistant/welcome',
    route ? { params: { route } } : undefined
  );

export const askGovServeAssistant = (payload: {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  currentRoute?: string;
}) => api.post<AssistantAskResponse>('/assistant/ask', payload);

// ============================================================================
// Stage 4: Real GCash & Maya Payout Wallet Linking & Status API
// ============================================================================

export type WalletProviderId = 'gcash' | 'maya';

export type WalletVerificationStatus =
  | 'verified'
  | 'pending'
  | 'identity_mismatch'
  | 'unlinked'
  | 'change_pending_review';

export interface WalletProviderCapability {
  provider: WalletProviderId;
  displayName: 'GCash' | 'Maya';
  description: string;
  environment: 'sandbox' | 'production';
  integrationMethod: string;
  oauthConfigured: boolean;
  payoutConfigured: boolean;
  fallbackAvailable: boolean;
  missingCredentials: string[];
}

export interface StudentPayoutWalletRecord {
  id: number;
  studentId: number;
  applicationId: number | null;
  provider: WalletProviderId;
  providerName: 'GCash' | 'Maya';
  linkingMethod: 'provider_oauth' | 'manual_fallback';
  verificationStatus: WalletVerificationStatus;
  walletMobileMasked: string | null;
  accountHolderMasked: string | null;
  identityMatchDetails?: Record<string, any>;
  consentGrantedAt?: string | null;
  verifiedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentPayoutRecord {
  transaction_reference: string;
  application_id: number;
  provider: WalletProviderId;
  amount: number;
  currency: string;
  status:
    | 'Pending Approval'
    | 'Awaiting Processing'
    | 'Processing'
    | 'Successful'
    | 'Failed'
    | 'Reversed'
    | 'Requires Reconciliation';
  provider_transaction_reference: string | null;
  initiated_at: string;
  completed_at: string | null;
  failure_reason: string | null;
}

export interface MyWalletStatusResponse {
  wallets: StudentPayoutWalletRecord[];
  primaryWallet: StudentPayoutWalletRecord | null;
  activePayoutLock: {
    locked: boolean;
    transactionReference?: string;
    status?: string;
    provider?: WalletProviderId;
    amount?: number;
    message?: string;
  };
  payouts: StudentPayoutRecord[];
}

export const getWalletProviders = () =>
  api.get<{ providers: WalletProviderCapability[]; privacyNotice: string }>('/wallets/providers');

export const getMyWalletStatus = (applicationId?: number | string) =>
  api.get<MyWalletStatusResponse>(
    '/wallets/me',
    applicationId ? { params: { applicationId } } : undefined
  );

export const startWalletLink = (payload: {
  provider: WalletProviderId;
  applicationId?: number | string;
  redirectUri?: string;
}) =>
  api.post<{
    sessionId: string;
    provider: WalletProviderId;
    environment: 'sandbox' | 'production';
    authorizationUrl: string;
    state: string;
    expiresAt: string;
  }>('/wallets/link/start', payload);

export const completeWalletLinkCallback = (payload: {
  provider: WalletProviderId;
  state: string;
  code?: string;
  error?: string;
  redirectUri?: string;
}) =>
  api.post<{ status: 'linked'; wallet: StudentPayoutWalletRecord }>(
    '/wallets/link/callback',
    payload
  );

export const cancelWalletLink = (provider?: WalletProviderId) =>
  api.post<{ cancelled: boolean }>('/wallets/link/cancel', provider ? { provider } : {});

export const submitFallbackWallet = (payload: {
  provider: WalletProviderId;
  accountHolderName: string;
  mobileNumber: string;
  applicationId?: number | string;
}) =>
  api.post<{
    verificationStatus: 'pending';
    message: string;
    wallet: StudentPayoutWalletRecord;
  }>('/wallets/fallback/submit', payload);

export const unlinkStudentWallet = (walletId: number) =>
  api.post<{ unlinked?: boolean; wallet?: StudentPayoutWalletRecord; message?: string }>(
    `/wallets/${walletId}/unlink`
  );
