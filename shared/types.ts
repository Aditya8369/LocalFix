export type IssueCategory = 'pothole' | 'garbage' | 'streetlight' | 'water_leak' | 'other';

export type IssueStatus =
  | 'submitted'
  | 'acknowledged'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export type IssuePriority = 'normal' | 'high' | 'critical';

export type UserRole = 'resident' | 'official';

export interface UserDTO {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  ward?: string | null;
  createdAt: string;
}

export interface StatusHistoryEntry {
  id: number;
  issueId: number;
  fromStatus: IssueStatus | null;
  toStatus: IssueStatus;
  note: string;
  changedByName: string;
  changedByRole: UserRole;
  resolutionPhotoUrl: string | null;
  createdAt: string;
}

export interface ComplaintDispatchEntry {
  id: number;
  issueId: number;
  complaintRef: string;
  department: string;
  triggerType: 'initial_submission' | 'priority_escalation' | 'manual_resend';
  channel: 'municipal_portal_sim' | 'webhook' | 'email_gateway';
  deliveryStatus: 'delivered' | 'simulated' | 'failed';
  payloadSummary: string;
  createdAt: string;
}

export interface MunicipalComplaintDossier {
  complaintRef: string;
  municipalBody: string;
  department: string;
  departmentEmail: string;
  slaHours: number;
  priority: IssuePriority;
  status: IssueStatus;
  subject: string;
  formalLetter: string;
  locationSummary: string;
  coordinates: { lat: number; lng: number };
  upvoteCount: number;
  generatedAt: string;
  dispatches: ComplaintDispatchEntry[];
}

export interface IssueDTO {
  id: number;
  complaintRef: string;
  title: string;
  description: string;
  category: IssueCategory;
  status: IssueStatus;
  priority: IssuePriority;
  latitude: number;
  longitude: number;
  address: string;
  ward: string;
  photoUrl: string | null;
  photoAlt: string;
  upvoteCount: number;
  hasUpvoted: boolean;
  department: string;
  slaHours: number;
  reporterId: number;
  reporterName: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  distanceMeters?: number;
}

export interface IssueDetailDTO extends IssueDTO {
  history: StatusHistoryEntry[];
  dossier: MunicipalComplaintDossier;
}

export interface AnalyticsSummary {
  totalIssues: number;
  openIssues: number;
  resolvedIssues: number;
  resolutionRatePercent: number;
  totalUpvotes: number;
  criticalIssues: number;
  avgResolutionHours: number | null;
  byCategory: Array<{ category: IssueCategory; count: number; resolved: number; upvotes: number }>;
  byStatus: Array<{ status: IssueStatus; count: number }>;
  byWard: Array<{ ward: string; count: number; open: number }>;
}

export const CATEGORY_META: Record<
  IssueCategory,
  { label: string; department: string; email: string; slaHours: number; description: string }
> = {
  pothole: {
    label: 'Pothole / Road Damage',
    department: 'Roads & Public Works Department',
    email: 'roads-works@municipality.local',
    slaHours: 72,
    description: 'Road surface craters, sunken manholes, or damaged asphalt',
  },
  garbage: {
    label: 'Garbage / Illegal Dumping',
    department: 'Sanitation & Solid Waste Management',
    email: 'sanitation@municipality.local',
    slaHours: 24,
    description: 'Overflowing bins, uncollected waste, or illegal roadside dumping',
  },
  streetlight: {
    label: 'Broken Streetlight',
    department: 'Electrical & Street Lighting Division',
    email: 'streetlights@municipality.local',
    slaHours: 48,
    description: 'Non-functional, flickering, or damaged public street lamps',
  },
  water_leak: {
    label: 'Water Leak / Burst Pipe',
    department: 'Water Supply & Sewerage Board',
    email: 'water-board@municipality.local',
    slaHours: 12,
    description: 'Leaking mains, burst supply lines, or continuous street flooding',
  },
  other: {
    label: 'Other Civic Issue',
    department: 'General Civic Grievance Cell',
    email: 'civic-cell@municipality.local',
    slaHours: 96,
    description: 'Broken signage, open drains, or other public infrastructure hazards',
  },
};

export const STATUS_META: Record<
  IssueStatus,
  { label: string; description: string }
> = {
  submitted: {
    label: 'Submitted',
    description: 'Auto-complaint dispatched to municipal department',
  },
  acknowledged: {
    label: 'Acknowledged',
    description: 'Reviewed and accepted by municipal official',
  },
  in_progress: {
    label: 'In Progress',
    description: 'Field crew assigned and repair underway',
  },
  resolved: {
    label: 'Resolved',
    description: 'Issue verified fixed and closed',
  },
  rejected: {
    label: 'Rejected',
    description: 'Closed as duplicate, invalid, or out of jurisdiction',
  },
};

export const PRIORITY_THRESHOLDS = {
  HIGH: 5,
  CRITICAL: 15,
} as const;

export function computePriorityFromUpvotes(upvotes: number): IssuePriority {
  if (upvotes >= PRIORITY_THRESHOLDS.CRITICAL) return 'critical';
  if (upvotes >= PRIORITY_THRESHOLDS.HIGH) return 'high';
  return 'normal';
}
