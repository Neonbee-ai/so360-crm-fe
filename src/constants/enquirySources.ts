/** StoreFront enquiry sources a CRM list can be filtered by (Pulse 02894917). Values match crm-be ENQUIRY_SOURCE_TYPES. */
export const ENQUIRY_SOURCE_FLAG = 'submodule:crm:enquiry_source_filter';
export const ENQUIRY_RECONCILE_FLAG = 'action:crm:enquiry_reconcile';

export const ENQUIRY_SOURCES: { value: string; label: string }[] = [
  { value: 'storefront_customize_product', label: 'StoreFront - Customize Product' },
  { value: 'storefront_product_help', label: 'StoreFront - Product Help' },
  { value: 'storefront_contact_us', label: 'StoreFront - Contact Us' },
  { value: 'storefront_product_enquiry', label: 'StoreFront - Product enquiry' },
  { value: 'storefront_checkout', label: 'StoreFront - Checkout' },
  { value: 'storefront_newsletter', label: 'StoreFront - Newsletter' },
  { value: 'storefront_back_in_stock', label: 'StoreFront - Back in Stock' },
  { value: 'storefront_review', label: 'StoreFront - Review' },
  { value: 'storefront_quote', label: 'StoreFront - Quote request' },
  { value: 'storefront_prescription', label: 'StoreFront - Prescription' },
];

export const enquirySourceLabel = (value?: string | null): string | null =>
  ENQUIRY_SOURCES.find((s) => s.value === value)?.label ?? null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Source key of an activity: enquiries carry metadata.source_type, checkout notes metadata.source. */
export function activitySourceOf(metadata?: Record<string, any> | null): string | null {
  if (!metadata) return null;
  if (typeof metadata.source_type === 'string') return metadata.source_type;
  if (metadata.source === 'storefront_checkout') return 'storefront_checkout';
  return null;
}

/** Link back to the Forms response that produced an activity (null when ids are missing or malformed). */
export function formResponseHref(metadata?: Record<string, any> | null): string | null {
  const form = metadata?.form_id;
  const sub = metadata?.submission_id;
  if (typeof form !== 'string' || typeof sub !== 'string' || !UUID.test(form) || !UUID.test(sub)) return null;
  return `/forms/responses/${form}?submission=${sub}`;
}

/** Only http(s) URLs may become links (blocks javascript:, data:, etc.). Returns the normalised href or null. */
export function safeHttpUrl(raw?: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/**
 * Submission answers of an enquiry activity as [label, value] rows, in answers_order first
 * (labels not listed follow in object order). Empty when metadata carries no answers.
 */
export function enquiryAnswerRows(metadata?: Record<string, any> | null): [string, string][] {
  const answers = metadata?.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return [];
  const keys = Object.keys(answers);
  const order: string[] = Array.isArray(metadata?.answers_order) ? metadata!.answers_order.filter((k: unknown) => typeof k === 'string') : [];
  const ordered = [...new Set([...order.filter((k) => k in answers), ...keys])];
  return ordered
    .map((k): [string, string] => [k, typeof answers[k] === 'string' ? answers[k] : answers[k] == null ? '' : JSON.stringify(answers[k])])
    .filter(([, v]) => v.trim() !== '');
}
