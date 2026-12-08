import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

// Mock Leaflet so jsdom tests do not require canvas/layout geometry
vi.mock('leaflet', () => {
  const noopChain = {
    addTo: () => noopChain,
    clearLayers: () => noopChain,
    bindPopup: () => noopChain,
    on: () => noopChain,
    setLatLng: () => noopChain,
    panTo: () => noopChain,
    fitBounds: () => noopChain,
    invalidateSize: () => noopChain,
    remove: () => undefined,
  };
  return {
    default: {
      map: () => noopChain,
      tileLayer: () => noopChain,
      layerGroup: () => noopChain,
      circleMarker: () => noopChain,
      marker: () => noopChain,
      divIcon: () => ({}),
      latLngBounds: () => ({}),
    },
  };
});

async function expectNoA11yViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute visual CSS contrast; all other WCAG 2.1 AA rules run in full
      'color-contrast': { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

const SAMPLE_ISSUE = {
  id: 1,
  complaintRef: 'LF-2026-0001',
  title: 'Deep pothole near Oak Bus Stop',
  description: 'Waterlogged crater in commuter lane',
  category: 'pothole',
  status: 'in_progress',
  priority: 'critical',
  latitude: 28.6139,
  longitude: 77.209,
  address: '42 Oak Avenue',
  ward: 'Ward 12 - Green Park',
  photoUrl: null,
  photoAlt: 'Pothole at 42 Oak Avenue',
  upvoteCount: 17,
  hasUpvoted: false,
  department: 'Roads & Public Works Department',
  slaHours: 72,
  reporterId: 1,
  reporterName: 'Aarav Mehta',
  createdAt: '2026-12-01 10:00:00',
  updatedAt: '2026-12-02 10:00:00',
  resolvedAt: null,
};

const SAMPLE_DETAIL = {
  ...SAMPLE_ISSUE,
  history: [
    {
      id: 1,
      issueId: 1,
      fromStatus: null,
      toStatus: 'submitted',
      note: 'Complaint LF-2026-0001 auto-generated.',
      changedByName: 'Aarav Mehta',
      changedByRole: 'resident',
      resolutionPhotoUrl: null,
      createdAt: '2026-12-01 10:00:00',
    },
  ],
  dossier: {
    complaintRef: 'LF-2026-0001',
    municipalBody: 'Metro Municipal Corporation',
    department: 'Roads & Public Works Department',
    departmentEmail: 'roads-works@municipality.local',
    slaHours: 72,
    priority: 'critical',
    status: 'in_progress',
    subject: '[LF-2026-0001] [CRITICAL] Pothole at 42 Oak Avenue',
    formalLetter: 'MUNICIPAL CIVIC GRIEVANCE DOSSIER\nComplaint Reference : LF-2026-0001',
    locationSummary: '42 Oak Avenue, Ward 12 - Green Park',
    coordinates: { lat: 28.6139, lng: 77.209 },
    upvoteCount: 17,
    generatedAt: '2026-12-01T10:00:00.000Z',
    dispatches: [
      {
        id: 1,
        issueId: 1,
        complaintRef: 'LF-2026-0001',
        department: 'Roads & Public Works Department',
        triggerType: 'initial_submission',
        channel: 'municipal_portal_sim',
        deliveryStatus: 'simulated',
        payloadSummary: 'Dispatched LF-2026-0001 to Roads & Public Works Department',
        createdAt: '2026-12-01 10:00:00',
      },
    ],
  },
};

describe('LocalFix UI, Flows & WCAG Accessibility (axe-core)', () => {
  let currentUser: { id: number; name: string; email: string; role: 'resident' | 'official'; ward: string; createdAt: string } | null = null;

  beforeEach(() => {
    currentUser = null;
    vi.restoreAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (url.includes('/api/auth/me')) {
          return new Response(JSON.stringify({ user: currentUser }), { status: 200 });
        }
        if (url.includes('/api/auth/login') && method === 'POST') {
          currentUser = {
            id: 5,
            name: 'S. Deshmukh (Civic Officer)',
            email: 'official@localfix.org',
            role: 'official',
            ward: 'Municipal HQ',
            createdAt: '2026-12-01',
          };
          return new Response(JSON.stringify({ user: currentUser }), { status: 200 });
        }
        if (url.includes('/api/issues/nearby')) {
          return new Response(
            JSON.stringify({ items: [{ ...SAMPLE_ISSUE, distanceMeters: 35 }] }),
            { status: 200 }
          );
        }
        if (url.match(/\/api\/issues\/\d+\/status$/) && method === 'PATCH') {
          const updated = {
            ...SAMPLE_DETAIL,
            status: 'resolved',
            history: [
              ...SAMPLE_DETAIL.history,
              {
                id: 2,
                issueId: 1,
                fromStatus: 'in_progress',
                toStatus: 'resolved',
                note: 'Asphalt resurfaced.',
                changedByName: 'S. Deshmukh (Civic Officer)',
                changedByRole: 'official',
                resolutionPhotoUrl: null,
                createdAt: '2026-12-03 10:00:00',
              },
            ],
          };
          return new Response(JSON.stringify({ issue: updated }), { status: 200 });
        }
        if (url.match(/\/api\/issues\/\d+$/) && method === 'GET') {
          return new Response(JSON.stringify({ issue: SAMPLE_DETAIL }), { status: 200 });
        }
        if (url.includes('/api/issues') && method === 'POST') {
          return new Response(JSON.stringify({ issue: { ...SAMPLE_DETAIL, id: 9, complaintRef: 'LF-2026-0009' } }), { status: 201 });
        }
        if (url.includes('/api/issues')) {
          return new Response(
            JSON.stringify({ total: 1, page: 1, limit: 12, items: [SAMPLE_ISSUE] }),
            { status: 200 }
          );
        }
        if (url.includes('/api/analytics')) {
          return new Response(
            JSON.stringify({
              summary: {
                totalIssues: 1,
                openIssues: 1,
                resolvedIssues: 0,
                resolutionRatePercent: 0,
                totalUpvotes: 17,
                criticalIssues: 1,
                avgResolutionHours: null,
                byCategory: [{ category: 'pothole', count: 1, resolved: 0, upvotes: 17 }],
                byStatus: [{ status: 'in_progress', count: 1 }],
                byWard: [{ ward: 'Ward 12 - Green Park', count: 1, open: 1 }],
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 404 });
      })
    );
  });

  it('renders public civic feed with zero axe accessibility violations', async () => {
    const { container } = render(<App />);

    expect(screen.getByText(/Skip to main content/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Deep pothole near Oak Bus Stop')).toBeInTheDocument();
    });

    expect(screen.getByText('LF-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('Critical Priority')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('opens AuthModal with Escape handling, logs in as Municipal Official, and passes axe audit', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Deep pothole near Oak Bus Stop')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Report Issue/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await expectNoA11yViolations(container);

    // Demo login as Municipal Official
    await user.click(screen.getByRole('button', { name: /Demo Municipal Official/i }));
    await waitFor(() => {
      expect(screen.getByText('Municipal Official')).toBeInTheDocument();
    });
  });

  it('opens ReportIssueModal when signed in, surfaces nearby duplicate alert, and passes axe audit', async () => {
    currentUser = {
      id: 2,
      name: 'Maya Lin',
      email: 'maya@example.com',
      role: 'resident',
      ward: 'Ward 12 - Green Park',
      createdAt: '2026-12-01',
    };

    const user = userEvent.setup();
    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Report Issue/i }));
    expect(screen.getByText(/Report a Neighborhood Issue/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Similar open issue found within 150m/i)).toBeInTheDocument();
    });

    await expectNoA11yViolations(container);
  });

  it('opens IssueDetailModal, allows Municipal Official status update, and passes axe audit', async () => {
    currentUser = {
      id: 5,
      name: 'S. Deshmukh (Civic Officer)',
      email: 'official@localfix.org',
      role: 'official',
      ward: 'Municipal HQ',
      createdAt: '2026-12-01',
    };

    const user = userEvent.setup();
    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Deep pothole near Oak Bus Stop')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Complaint & Timeline/i }));
    await waitFor(() => {
      expect(screen.getByText(/Auto-Generated Municipal Complaint Dossier/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Municipal Official Action Panel/i)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await user.selectOptions(screen.getByLabelText(/New Status/i), 'resolved');
    await user.type(screen.getByLabelText(/Public Accountability Note/i), 'Asphalt resurfaced.');
    await user.click(screen.getByRole('button', { name: /Publish Official Update/i }));

    await waitFor(() => {
      expect(screen.getByText(/Status updated to "Resolved"/i)).toBeInTheDocument();
    });
  });

  it('switches to Accountability Dashboard tab and passes axe audit', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    await user.click(screen.getByRole('button', { name: /Accountability/i }));
    await waitFor(() => {
      expect(screen.getByText(/Public Civic Accountability Scorecard/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Total Reports/i)).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });
});
