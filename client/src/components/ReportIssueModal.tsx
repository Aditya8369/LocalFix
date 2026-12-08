import exifr from 'exifr';
import { AlertTriangle, Camera, MapPin, Navigation, Upload, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { CATEGORY_META, type IssueCategory, type IssueDTO, type IssueDetailDTO } from '../../../shared/types';
import { ApiError, api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { compressImageIfNeeded } from '../utils/imageResize';
import { AccessibleModal } from './AccessibleModal';
import { LocationPickerMap } from './LocationPickerMap';

interface ReportIssueModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (issue: IssueDetailDTO) => void;
  onUpvoteExisting: (issueId: number) => void;
}

export function ReportIssueModal({
  open,
  onClose,
  onCreated,
  onUpvoteExisting,
}: ReportIssueModalProps) {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IssueCategory>('pothole');
  const [latitude, setLatitude] = useState(28.6145);
  const [longitude, setLongitude] = useState(77.209);
  const [address, setAddress] = useState('');
  const [ward, setWard] = useState(user?.ward || 'Ward 12 - Green Park');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoAlt, setPhotoAlt] = useState('');
  const [exifMessage, setExifMessage] = useState<string | null>(null);
  const [nearbyDuplicates, setNearbyDuplicates] = useState<IssueDTO[]>([]);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check for nearby duplicate open issues whenever coordinates or category change
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api.issues
        .nearby(latitude, longitude, category, 150)
        .then((res) => {
          if (!cancelled) setNearbyDuplicates(res.items);
        })
        .catch(() => {
          if (!cancelled) setNearbyDuplicates([]);
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, latitude, longitude, category]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setExifMessage(null);

    try {
      const gps = await exifr.gps(file);
      if (gps && typeof gps.latitude === 'number' && typeof gps.longitude === 'number') {
        setLatitude(Number(gps.latitude.toFixed(6)));
        setLongitude(Number(gps.longitude.toFixed(6)));
        setExifMessage(
          `GPS coordinates extracted from photo EXIF (${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}).`
        );
      } else {
        setExifMessage('No GPS EXIF found in photo. Use GPS button or click the map to pin.');
      }
    } catch {
      setExifMessage('Could not read EXIF metadata; please verify the pin on the map.');
    }

    const optimizedFile = await compressImageIfNeeded(file);
    setPhotoFile(optimizedFile);
    setPhotoPreview(URL.createObjectURL(optimizedFile));
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setExifMessage('Location updated from your device GPS.');
        setLocating(false);
      },
      () => {
        setError('Unable to read GPS location. Please click directly on the map to pin.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      formData.append('category', category);
      formData.append('latitude', String(latitude));
      formData.append('longitude', String(longitude));
      formData.append('address', address);
      formData.append('ward', ward);
      formData.append('photoAlt', photoAlt);
      if (photoFile) {
        formData.append('photo', photoFile);
      }

      const res = await api.issues.create(formData);
      onCreated(res.issue);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit neighborhood issue.');
    } finally {
      setSubmitting(false);
    }
  }

  const deptMeta = CATEGORY_META[category];

  return (
    <AccessibleModal
      open={open}
      onClose={onClose}
      labelledBy="report-modal-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 id="report-modal-title" className="text-xl font-bold text-slate-900">
              Report a Neighborhood Issue
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              LocalFix will geo-tag your report and auto-generate a formal complaint for{' '}
              <strong>{deptMeta.department}</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report issue dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="issue-category" className="block text-sm font-medium text-slate-800">
                Issue Category
              </label>
              <select
                id="issue-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(CATEGORY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                Auto-routed to {deptMeta.department} (SLA: {deptMeta.slaHours}h)
              </p>
            </div>

            <div>
              <label htmlFor="issue-ward" className="block text-sm font-medium text-slate-800">
                Ward / Neighborhood
              </label>
              <input
                id="issue-ward"
                type="text"
                required
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="e.g., Ward 12 - Green Park"
              />
            </div>
          </div>

          <div>
            <label htmlFor="issue-title" className="block text-sm font-medium text-slate-800">
              Short Title
            </label>
            <input
              id="issue-title"
              type="text"
              required
              minLength={5}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g., Deep pothole near Oak Avenue bus stop"
            />
          </div>

          <div>
            <label htmlFor="issue-description" className="block text-sm font-medium text-slate-800">
              Detailed Description & Safety Impact
            </label>
            <textarea
              id="issue-description"
              required
              rows={3}
              minLength={10}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Describe size, hazard level, and how many commuters/residents are affected..."
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <Camera className="h-4 w-4 text-blue-700" aria-hidden="true" />
                Geo-Tagged Photo Evidence (JPEG, PNG, WebP • Max 5 MB)
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {photoFile ? 'Change Photo' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {exifMessage && (
              <p aria-live="polite" className="mt-2 text-xs font-medium text-blue-800">
                {exifMessage}
              </p>
            )}

            {photoPreview && (
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <img
                  src={photoPreview}
                  alt={photoAlt || 'Preview of uploaded civic issue'}
                  className="h-24 w-32 rounded-lg border border-slate-300 object-cover"
                />
                <div className="flex-1">
                  <label htmlFor="issue-photo-alt" className="block text-xs font-medium text-slate-700">
                    Accessible Photo Description (Alt Text)
                  </label>
                  <input
                    id="issue-photo-alt"
                    type="text"
                    value={photoAlt}
                    onChange={(e) => setPhotoAlt(e.target.value)}
                    placeholder="e.g., Water-filled pothole beside curb drain"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <MapPin className="h-4 w-4 text-blue-700" aria-hidden="true" />
                Pin Exact Location ({latitude.toFixed(5)}, {longitude.toFixed(5)})
              </span>
              <button
                type="button"
                onClick={handleUseGps}
                disabled={locating}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                {locating ? 'Detecting GPS...' : 'Use My GPS'}
              </button>
            </div>

            <LocationPickerMap
              latitude={latitude}
              longitude={longitude}
              onChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
            />

            <div>
              <label htmlFor="issue-address" className="block text-xs font-medium text-slate-700">
                Street Address or Nearest Landmark
              </label>
              <input
                id="issue-address"
                type="text"
                required
                minLength={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="e.g., Opposite 42 Oak Avenue, near Metro Gate 2"
              />
            </div>
          </div>

          {nearbyDuplicates.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="flex-1">
                  <p className="font-bold">
                    Similar open issue{nearbyDuplicates.length > 1 ? 's' : ''} found within 150m!
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900">
                    Upvoting an existing report concentrates community pressure and speeds up escalation instead of splitting votes:
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {nearbyDuplicates.slice(0, 2).map((dup) => (
                      <li
                        key={dup.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs"
                      >
                        <span>
                          <strong>{dup.complaintRef}</strong>: {dup.title} ({dup.distanceMeters}m away • {dup.upvoteCount} upvotes)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onUpvoteExisting(dup.id);
                            onClose();
                          }}
                          className="rounded bg-amber-700 px-2.5 py-1 font-semibold text-white hover:bg-amber-800"
                        >
                          Upvote Instead
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? 'Submitting & Dispatching...' : 'Submit & Auto-Generate Complaint'}
            </button>
          </div>
        </form>
    </AccessibleModal>
  );
}
