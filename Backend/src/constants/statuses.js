export const SERVICE_REQUEST_STATUS = Object.freeze({
  PENDING: 'pending',
  ASSIGNED: 'assigned',
  IN_PROGRESS: 'in_progress',
  AWAITING_REVIEW: 'awaiting_review',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

export const SERVICE_REQUEST_STATUS_VALUES = Object.values(SERVICE_REQUEST_STATUS);

/**
 * Controlled state machine for ServiceRequest lifecycle.
 */
export const SERVICE_REQUEST_TRANSITIONS = Object.freeze({
  pending: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'pending', 'cancelled'],
  in_progress: ['awaiting_review', 'completed', 'cancelled'],
  awaiting_review: ['completed', 'in_progress', 'cancelled'],
  completed: [],
  cancelled: [],
});

export const PRIORITY_VALUES = ['low', 'medium', 'high', 'urgent'];

export const WARRANTY_STATUS_VALUES = ['in_warranty', 'out_of_warranty', 'extended', 'unknown'];

export const TEMPLATE_STATUS_VALUES = ['draft', 'active', 'archived'];

export const CHECKLIST_INPUT_TYPES = [
  'text',
  'number',
  'boolean',
  'select',
  'radio',
  'multiselect',
  'photo',
  'audio',
  'measurement',
];

export const EVIDENCE_TYPES = ['image', 'audio', 'video', 'document'];

export const EVIDENCE_PROCESSING_STATUS = ['pending', 'processing', 'processed', 'failed'];

export const EVIDENCE_VERIFICATION_STATUS = ['pending', 'verified', 'rejected', 'recapture_required'];

export const EVIDENCE_VERIFICATION_METHOD = ['manual', 'ai_assisted'];

export const OBSERVATION_SOURCE_TYPES = [
  'image_ocr',
  'vision_analysis',
  'audio_transcript',
  'manual_measurement',
  'technician_note',
];

export const OBSERVATION_VERIFICATION_STATUS = ['pending', 'verified', 'flagged', 'rejected'];

export const CONFLICT_TYPES = [
  'value_mismatch',
  'missing_evidence',
  'claim_vs_reading',
  'timestamp_anomaly',
  'duplicate_artifact',
  'other',
];

export const CONFLICT_RESOLUTION_STATUS = ['open', 'in_review', 'resolved', 'dismissed'];

export const REPORT_STATUS = Object.freeze({
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  APPROVED: 'approved',
  REVISION_REQUESTED: 'revision_requested',
});

export const REPORT_STATUS_VALUES = Object.values(REPORT_STATUS);

export const REPORT_TRANSITIONS = Object.freeze({
  draft: ['submitted'],
  submitted: ['under_review', 'approved', 'revision_requested'],
  under_review: ['approved', 'revision_requested'],
  revision_requested: ['submitted', 'draft'],
  approved: [],
});

export const REPORT_FINAL_STATUS_VALUES = [
  'pending',
  'resolved',
  'follow_up_required',
  'unrepairable',
];

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
});

export const PAYMENT_STATUS_VALUES = Object.values(PAYMENT_STATUS);

export const REPORT_PAYMENT_STATUS_VALUES = ['unpaid', 'partial', 'paid', 'refunded'];

export const PAYMENT_METHOD_VALUES = ['cash', 'upi', 'card', 'bank_transfer', 'online'];

export const PAYMENT_TRANSITIONS = Object.freeze({
  pending: ['processing', 'paid', 'failed'],
  processing: ['paid', 'failed'],
  paid: ['refunded'],
  failed: ['pending', 'processing', 'paid'],
  refunded: [],
});

export const REVIEW_DECISION_VALUES = ['approved', 'revision_requested', 'rejected'];

export function isValidTransition(transitionMap, currentStatus, nextStatus) {
  if (currentStatus === nextStatus) return true;
  const allowed = transitionMap[currentStatus] || [];
  return allowed.includes(nextStatus);
}
