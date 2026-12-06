import api from './axios';
import type { VaultDocument } from '../types';

export const getMyDocuments = () => {
  return api.get<VaultDocument[]>('/documents');
};

export interface CreateDocumentPayload {
  name: string;
  category: string;
  size?: string;
  expiryDate?: string;
}

export const createDocument = (payload: CreateDocumentPayload) => {
  return api.post<VaultDocument>('/documents', payload);
};

export const deleteDocument = (id: string) => {
  return api.delete(`/documents/${id}`);
};

export interface StaffVaultDocument {
  id: number;
  user_id: number;
  application_id?: number | null;
  name: string;
  category: string;
  upload_date?: string;
  status: 'verified' | 'pending' | 'rejected';
  verification_status?: 'accepted_for_review' | 'needs_manual_review' | 'rejected' | 'verified' | null;
  detected_category?: string | null;
  detection_confidence?: number | null;
  quality_score?: number | null;
  ocr_summary?: string | null;
  validation_flags?: {
    pageCount?: number | null;
    duplicateOfId?: number | null;
    nameConsistencyChecked?: boolean;
    nameMatched?: boolean | null;
    extractedFields?: {
      schoolName?: string | null;
      course?: string | null;
      academicYear?: string | null;
      semester?: string | null;
      documentReferenceNumber?: string | null;
      documentDate?: string | null;
      hasDateOfBirth?: boolean;
      missingFields?: string[];
    };
    identityMatch?: {
      status?: string;
      nameMatch?: string;
      studentNumberMatch?: string;
      feedback?: string;
    };
    academicConsistency?: {
      status?: string;
      schoolMatch?: string;
      courseMatch?: string;
      crossDocConsistent?: boolean;
      notes?: string[];
    };
    fraudRiskLevel?: string;
    riskIndicators?: Array<{ code: string; weight: string; title: string; detail: string }>;
    forensics?: {
      editorSoftware?: string | null;
      modifiedAfterCreation?: boolean;
      distinctFontCount?: number | null;
      digitalSignature?: {
        present: boolean;
        subFilter?: string | null;
        chainValidated: boolean;
        note?: string;
      };
    };
    qrVerification?: {
      found: boolean;
      url?: string | null;
      referenceCode?: string | null;
      issuerDomain?: string | null;
      issuerDomainVerified?: boolean;
      status?: string;
      note?: string;
    };
    issues?: Array<{
      code: string;
      severity: 'error' | 'warning';
      message: string;
      fixHint?: string;
    }>;
  } | null;
  reviewer_feedback?: string | null;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  resubmission_of_id?: number | null;
  size?: string;
}

export const getDocumentsForApplicant = (params: {
  userId?: number | string;
  applicationId?: number | string;
}) => {
  return api.get<StaffVaultDocument[]>('/documents', {
    params: {
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.applicationId ? { applicationId: params.applicationId } : {}),
      summary: '1',
    },
  });
};

export const reviewDocumentFeedback = (
  id: number | string,
  payload: {
    status: 'verified' | 'pending' | 'rejected' | 'needs_clarification' | 'resubmission_requested';
    reviewerFeedback?: string;
  }
) => {
  return api.patch<{ success: boolean; document: StaffVaultDocument }>(
    `/documents/${id}/feedback`,
    payload
  );
};

export const getDocumentHistory = (id: number | string) => {
  return api.get<{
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
  }>(`/documents/${id}/history`);
};

