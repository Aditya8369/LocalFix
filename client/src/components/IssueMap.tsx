import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { CATEGORY_META, STATUS_META, type IssueDTO, type IssueStatus } from '../../../shared/types';

interface IssueMapProps {
  issues: IssueDTO[];
  onSelectIssue: (issueId: number) => void;
  heightClass?: string;
}

const STATUS_COLORS: Record<IssueStatus, string> = {
  submitted: '#475569',
  acknowledged: '#1d4ed8',
  in_progress: '#7e22ce',
  resolved: '#15803d',
  rejected: '#be123c',
};

export function IssueMap({ issues, onSelectIssue, heightClass = 'h-[540px]' }: IssueMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [28.615, 77.209],
      zoom: 14,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    for (const issue of issues) {
      const color = STATUS_COLORS[issue.status];
      const radius = issue.priority === 'critical' ? 11 : issue.priority === 'high' ? 9 : 7;

      const marker = L.circleMarker([issue.latitude, issue.longitude], {
        radius,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      // Build popup DOM safely with textContent (no raw HTML interpolation)
      const wrapper = document.createElement('div');
      wrapper.className = 'min-w-[210px] space-y-1.5 text-xs';

      const refEl = document.createElement('div');
      refEl.className = 'font-mono font-bold text-slate-600';
      refEl.textContent = `${issue.complaintRef} • ${STATUS_META[issue.status].label}`;
      wrapper.appendChild(refEl);

      const titleEl = document.createElement('div');
      titleEl.className = 'text-sm font-bold text-slate-900';
      titleEl.textContent = issue.title;
      wrapper.appendChild(titleEl);

      const metaEl = document.createElement('div');
      metaEl.className = 'text-slate-600';
      metaEl.textContent = `${CATEGORY_META[issue.category].label} • ${issue.upvoteCount} upvotes`;
      wrapper.appendChild(metaEl);

      const addrEl = document.createElement('div');
      addrEl.className = 'text-slate-500';
      addrEl.textContent = issue.address;
      wrapper.appendChild(addrEl);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'mt-1 w-full rounded bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800';
      btn.textContent = 'Open Issue & Complaint';
      btn.addEventListener('click', () => onSelectIssue(issue.id));
      wrapper.appendChild(btn);

      marker.bindPopup(wrapper);
      marker.addTo(group);
      bounds.push([issue.latitude, issue.longitude]);
    }

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 15 });
    }
  }, [issues, onSelectIssue]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <span className="font-semibold">
          Neighborhood Issue Map ({issues.length} pinned)
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-600" aria-hidden="true" /> Submitted
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-700" aria-hidden="true" /> Acknowledged
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-purple-700" aria-hidden="true" /> In Progress
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-green-700" aria-hidden="true" /> Resolved
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full ${heightClass}`}
        role="region"
        aria-label={`Interactive map displaying ${issues.length} geo-tagged neighborhood issues. Use the issue list for full keyboard navigation.`}
      />
    </div>
  );
}
