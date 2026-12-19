export type FeedbackCategory = 'issue' | 'feature' | 'general';

export type FeedbackDeliveryStatus = 'emailed' | 'github' | 'activation_pending' | 'local';

export interface FeedbackEntry {
  id: string;
  category: FeedbackCategory;
  message: string;
  reporterName?: string;
  screenshotDataUrl?: string | null;
  appContext?: string;
  createdAtIso: string;
  deliveryStatus?: FeedbackDeliveryStatus;
  deliveryDetail?: string;
  githubIssueUrl?: string;
}
