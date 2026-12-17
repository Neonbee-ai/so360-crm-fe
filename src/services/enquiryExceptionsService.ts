import { crmApiClient } from './crmService';

export interface EnquiryException {
  id: string;
  submission_id: string;
  form_id: string | null;
  form_name: string | null;
  source_type: string | null;
  reason: string;
  email: string | null;
  message_preview: string;
  candidate_ids: string[];
  status: 'open' | 'resolved';
  resolution?: string | null;
  target_id?: string | null;
  created_at: string;
}

export interface EnquiryCandidate {
  id: string;
  company_name: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  status: string | null;
  type: string | null;
}

export const enquiryExceptionsService = {
  list: (status: 'open' | 'resolved' = 'open') =>
    crmApiClient.get<EnquiryException[]>('/enquiry-exceptions', { status }),
  get: (id: string) =>
    crmApiClient.get<EnquiryException & { candidates: EnquiryCandidate[] }>(`/enquiry-exceptions/${id}`),
  attach: (id: string, leadId: string) =>
    crmApiClient.post(`/enquiry-exceptions/${id}/resolve`, { action: 'attach', lead_id: leadId }),
  createNew: (id: string) =>
    crmApiClient.post(`/enquiry-exceptions/${id}/resolve`, { action: 'create_new' }),
};
