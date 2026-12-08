import type {
  AnalyticsSummary,
  IssueCategory,
  IssueDTO,
  IssueDetailDTO,
  IssuePriority,
  IssueStatus,
  UserDTO,
} from '../../../shared/types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'LocalFix-Web');

  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};

  if (!res.ok) {
    const errObj = data.error as { code?: string; message?: string } | undefined;
    throw new ApiError(
      res.status,
      errObj?.code ?? 'REQUEST_FAILED',
      errObj?.message ?? `Request failed with status ${res.status}`
    );
  }

  return data as T;
}

export interface ListIssuesParams {
  category?: IssueCategory | '';
  status?: IssueStatus | '';
  priority?: IssuePriority | '';
  ward?: string;
  search?: string;
  sort?: 'upvotes' | 'newest' | 'priority' | 'nearest';
  lat?: number;
  lng?: number;
  page?: number;
  limit?: number;
}

export const api = {
  auth: {
    me: () => request<{ user: UserDTO | null }>('/api/auth/me'),
    login: (body: { email: string; password: string }) =>
      request<{ user: UserDTO }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    register: (body: { name: string; email: string; password: string; ward?: string }) =>
      request<{ user: UserDTO }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  },
  issues: {
    list: (params: ListIssuesParams = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          qs.set(k, String(v));
        }
      });
      const query = qs.toString();
      return request<{ items: IssueDTO[]; total: number; page: number; limit: number }>(
        `/api/issues${query ? `?${query}` : ''}`
      );
    },
    nearby: (lat: number, lng: number, category?: IssueCategory, radius = 120) => {
      const qs = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
        radius: String(radius),
      });
      if (category) qs.set('category', category);
      return request<{ items: IssueDTO[] }>(`/api/issues/nearby?${qs.toString()}`);
    },
    detail: (id: number) => request<{ issue: IssueDetailDTO }>(`/api/issues/${id}`),
    create: (formData: FormData) =>
      request<{ issue: IssueDetailDTO }>('/api/issues', {
        method: 'POST',
        body: formData,
      }),
    toggleUpvote: (id: number) =>
      request<{ issue: IssueDetailDTO; escalated: boolean }>(`/api/issues/${id}/upvote`, {
        method: 'POST',
      }),
    updateStatus: (id: number, formData: FormData) =>
      request<{ issue: IssueDetailDTO }>(`/api/issues/${id}/status`, {
        method: 'PATCH',
        body: formData,
      }),
    resendComplaint: (id: number) =>
      request<{ issue: IssueDetailDTO }>(`/api/issues/${id}/complaint/resend`, {
        method: 'POST',
      }),
  },
  analytics: {
    summary: () => request<{ summary: AnalyticsSummary }>('/api/analytics'),
  },
};
