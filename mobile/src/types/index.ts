export type UserRole =
  | 'student'
  | 'admin'
  | 'supervisor'
  | 'school_coordinator'
  | 'treasury'
  | 'system_admin';

export interface StudentUser {
  id: string | number;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  student_id?: string;
  studentId?: string;
  application_code?: string;
  reference_id?: string;
  department?: string;
  major?: string;
  gpa?: number | null;
  financialAidYear?: string;
  phone?: string;
  address?: string;
  district?: string;
  barangay?: string;
  city?: string;
  province?: string;
  zipCode?: string;
  mpinEnabled?: boolean;
  status?: string;
}

export interface ScholarshipProgram {
  id: string | number;
  program_code?: string;
  title: string;
  short_title?: string;
  category_title?: string;
  category?: string;
  level?: string;
  summary?: string;
  description?: string;
  eligibility?: string;
  tuition_grant?: string;
  stipend?: string;
  amount: number;
  deadline?: string;
  slots?: number;
  status: string;
  qualifications?: string[];
  required_documents?: Array<string | { label?: string; name?: string; description?: string }>;
}

export interface ExternalOpportunity {
  id: string | number;
  title: string;
  provider_name: string;
  provider_type: string;
  category: string;
  funding_type?: string;
  eligibility_badge?: string;
  deadline?: string;
  external_url?: string;
  description?: string;
  amount?: number;
  status: string;
}

export interface BursaryItem {
  id: string | number;
  title: string;
  type: string;
  amount: number;
  deadline?: string;
  eligibility?: string;
  description?: string;
  requirement_notes?: string;
  status: string;
}

export interface WorkStudyJob {
  id: string | number;
  job_code?: string;
  title: string;
  department: string;
  location?: string;
  hourly_rate: number;
  max_hours_per_week?: number;
  slots_available?: number;
  slots_filled?: number;
  description?: string;
  status: string;
}

export interface StudentApplication {
  id: string | number;
  application_code?: string;
  reference_id?: string;
  program_id?: string;
  program_name?: string;
  scholarshipTitle?: string;
  title?: string;
  type?: string;
  amount?: number;
  status: string;
  submission_date?: string;
  submissionDate?: string;
  disbursement_date?: string;
  progress?: number;
  notes?: string;
  remarks?: string;
  documents_submitted?: any[];
  form_data?: any;
  created_at?: string;
  updated_at?: string;
}

export interface ClientDocumentQuality {
  width: number;
  height: number;
  blurScore: number;
  brightness: number;
  contrastStd: number;
  blankRatio: number;
  aspectRatio: number;
}

export interface DocumentValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  fixHint?: string;
}

export interface DocumentValidationResult {
  accepted: boolean;
  verificationStatus:
    | 'accepted_for_review'
    | 'needs_manual_review'
    | 'needs_resubmission'
    | 'rejected'
    | 'verified';
  statusLabel?: string;
  contentRecognition?: 'Passed' | 'Failed' | 'Uncertain';
  readability?: 'Good' | 'Fair' | 'Unreadable';
  ocrEngine?: string;
  requiredDocument?: string;
  detectedContent?: string;
  detectedDocumentType?: string;
  recognitionConfidence?: number;
  documentMatch?: 'passed' | 'failed' | 'uncertain';
  requirementMatch?: 'passed' | 'failed' | 'uncertain';
  visionProvider?: string;
  detectedCategory: string;
  detectionConfidence: number;
  qualityScore: number;
  identityMatch?: {
    status: 'matched' | 'partial_match' | 'mismatch' | 'not_detected';
    nameMatch: string;
    studentNumberMatch: string;
    feedback?: string;
  } | null;
  academicConsistency?: {
    status: 'consistent' | 'partially_matched' | 'discrepancy' | 'not_applicable';
    schoolMatch: string;
    courseMatch: string;
    crossDocConsistent: boolean;
    notes?: string[];
  } | null;
  fraudRiskLevel?: 'Low Risk' | 'Moderate Risk' | 'High Risk' | 'Unable to Assess';
  riskIndicators?: Array<{ code: string; weight: string; title: string; detail: string }>;
  recommendedAction?: string;
  checks?: Record<string, any> | null;
  issues: DocumentValidationIssue[];
  flags?: {
    pageCount?: number | null;
    dimensions?: { width: number; height: number } | null;
    duplicateOfId?: number | null;
    nameConsistencyChecked?: boolean;
    nameMatched?: boolean | null;
    warnings?: string[];
    issues?: DocumentValidationIssue[];
  };
  userMessage?: string;
}

export interface VaultDocument {
  id: string;
  name: string;
  category: string;
  uploadDate: string;
  status: 'verified' | 'pending' | 'rejected';
  verification_status?: 'accepted_for_review' | 'needs_manual_review' | 'rejected' | 'verified' | null;
  detected_category?: string | null;
  detection_confidence?: number | null;
  quality_score?: number | null;
  ocr_summary?: string | null;
  validation_flags?: DocumentValidationResult['flags'] | null;
  size: string;
  file_data?: string;
  file_path?: string;
  mime_type?: string;
  remarks?: string;
  reviewer_feedback?: string | null;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  resubmission_of_id?: number | null;
  source: 'vault' | 'application';
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  category?: string;
  read: boolean;
  created_at: string;
  sender?: string;
  link?: string;
}

export interface AnnouncementItem {
  id: string | number;
  announcement_code?: string;
  title: string;
  target_group?: string;
  message: string;
  priority?: 'normal' | 'high' | 'urgent';
  sent_by?: string;
  created_at: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  time?: string;
  category: string;
  targetAudience?: string;
  description?: string;
  priority?: string;
}

export interface ConversationThread {
  conversation_id: string;
  participant_id: number;
  participant_name: string;
  participant_role: string;
  avatar: string;
  last_message: string;
  last_message_time: string;
  unread_count: number;
  status?: string;
}

export interface ChatMessageItem {
  id: number | string;
  conversation_id: string;
  sender_id: number | string;
  sender_name: string;
  sender_role: string;
  message: string;
  is_read?: boolean;
  created_at: string;
}

export interface SupportTicketItem {
  id: number | string;
  ticket_code: string;
  subject: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  description: string;
  created_at: string;
}

export interface ScholarRegistryRecord {
  id?: number | string;
  student_id?: string;
  full_name?: string;
  email?: string;
  school?: string;
  program_id?: string;
  program_name?: string;
  current_term?: string;
  scholarship_age?: string;
  gwa?: number;
  units_enrolled?: number;
  status?: string;
  grant_amount?: number;
  disbursement_status?: string;
  phone?: string;
  address?: string;
  barangay?: string;
  district?: string;
  department?: string;
  year_level?: string;
  avatar?: string;
  application_code?: string;
  submission_date?: string;
  is_verified_scholar?: boolean;
}

export interface StudentDashboardSummary {
  applications: { total: number; in_progress: number; awarded: number; waitlisted: number; drafts: number };
  latest: { id: number; title: string; type: string; status: string } | null;
  documents: { verified: number; pending: number; to_fix: number; to_fix_names: string[] };
  payouts: {
    received_this_year: number;
    received_count: number;
    on_hold: number;
    next: { amount: number; status: string; type: string | null; term: string | null } | null;
  };
  workStudy: { week: number; pending: number; total: number };
  unreadNotifications: number;
}
