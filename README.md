# LocalFix — Neighborhood Issue Reporter & Municipal Accountability Platform

LocalFix empowers residents to report geo-tagged civic issues (potholes, uncollected garbage, broken streetlights, water leaks, and public hazards), upvote problems affecting their street, and hold municipal authorities accountable through auto-generated formal complaints and transparent public status timelines.

## Why LocalFix?

Civic complaints are often scattered across disconnected helplines and portals with no public visibility into status or community impact. LocalFix unifies:

1. **Geo-Tagged Photo Reporting**: Upload JPEG/PNG/WebP photos with automatic EXIF GPS coordinate extraction, device GPS detection, or interactive OpenStreetMap pin placement.
2. **Nearby Duplicate Prevention**: Automatically detects open issues of the same category within 150 meters so residents can upvote existing reports rather than fragmenting community voice.
3. **Community Upvoting & Auto-Escalation**: Residents upvote issues affecting them most. Crossing upvote thresholds (`5+` = High, `15+` = Critical) automatically escalates priority and dispatches an escalation notice.
4. **Auto-Generated Municipal Complaint Dossiers**: Every submission generates a unique tracking reference (`LF-YYYY-XXXX`), routes it to the responsible municipal department with target SLA hours, formats an official complaint letter (printable / downloadable / PDF-ready), and logs automated dispatches (via simulated municipal gateway or configurable webhook).
5. **Public Status Timeline & Accountability Scorecard**: Every status transition (`Submitted` → `Acknowledged` → `In Progress` → `Resolved` / `Rejected`) is publicly audited with official notes, resolution photos, and ward/category analytics.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Leaflet (OpenStreetMap), `exifr` (EXIF GPS extraction), Lucide Icons
- **Backend**: Node.js (`node:sqlite` built-in SQLite in WAL mode, `node:crypto` scrypt & HS256 JWT), Express 4, Zod, Helmet, Multer, Express Rate Limit
- **Testing**: Vitest, Supertest, Testing Library (`@testing-library/react`, `@testing-library/jest-dom`)

---

## Project Structure

```text
LocalFix/
├── shared/                   # Shared TypeScript types, category routing, SLA & priority rules
├── server/                   # Express + TypeScript + SQLite REST API
│   └── src/
│       ├── db/               # SQLite schema, indexes, and realistic civic seed data
│       ├── middleware/       # JWT cookie auth, RBAC, CSRF origin guard, magic-byte upload validator
│       ├── routes/           # /api/auth, /api/issues, /api/analytics
│       ├── services/         # Auth, Issue, Analytics, and Municipal Complaint Dispatcher
│       ├── utils/            # scrypt/JWT crypto, Haversine geo queries, Zod schemas
│       └── tests/            # Integration & security tests (Vitest + Supertest)
├── client/                   # React + Vite + Tailwind + Leaflet SPA
│   └── src/
│       ├── api/              # Typed fetch client with cookie credentials & CSRF header
│       ├── context/          # AuthContext
│       ├── components/       # Feed, Map, LocationPicker, ReportModal, Dossier, Analytics
│       └── tests/            # Component & accessibility tests
├── .env.example
└── package.json
```

---

## Getting Started

### Prerequisites

- **Node.js v22.5+ / v25+** (uses built-in `node:sqlite`)
- **npm 10+**

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment (Optional for Local Dev)

Copy `.env.example` to `.env` if you want to customize ports, secrets, or municipal webhook targets:

```bash
cp .env.example .env
```

Key environment variables:
- `PORT` (default `4000`)
- `CLIENT_ORIGIN` (default `http://localhost:5173`)
- `JWT_SECRET` (required to be >= 32 characters when `NODE_ENV=production`)
- `MUNICIPAL_WEBHOOK_URL` (optional HTTP/HTTPS webhook endpoint for live municipal complaint delivery; defaults to built-in simulated municipal portal dispatcher when unset)

### 3. Run in Development

Starts both the Express API (`http://localhost:4000`) and Vite React app (`http://localhost:5173`), automatically creating and seeding the SQLite database if empty:

```bash
npm run dev
```

### 4. Demo Accounts (Seeded Automatically in Development)

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Resident** | `resident@localfix.org` | `Resident@123` | Report issues, upvote, view/print complaint dossiers |
| **Municipal Official** | `official@localfix.org` | `Official@123` | All resident actions + update issue status, post official notes & resolution photos |

Public visitors can browse the feed, interactive map, complaint dossiers, and accountability dashboard without signing in.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run API and Web client concurrently with hot reload |
| `npm run build` | Type-check and build both server and client for production |
| `npm run test` | Run backend API/security tests and frontend UI tests |
| `npm run typecheck` | Run TypeScript compiler checks across server and client |
| `npm run seed` | Manually initialize and seed the SQLite database if empty |
| `npm start` | Start the compiled production server |

---

## Security & Accessibility Highlights

- **Security**:
  - `scrypt` password hashing with per-user 16-byte salt and `timingSafeEqual` verification.
  - `HttpOnly`, `SameSite=Lax` JWT session cookies + `X-Requested-With` & `Origin` CSRF guard.
  - Strict image upload validation checking both MIME type and binary magic bytes (JPEG/PNG/WebP only; SVG/HTML disguised uploads are rejected) with randomized UUID filenames and `X-Content-Type-Options: nosniff`.
  - Parameterized SQLite queries (`node:sqlite`), Zod validation, `helmet` headers, SSRF URL filtering on webhooks, and route-level rate limiting.
- **Accessibility (WCAG 2.1 AA)**:
  - Skip-to-main-content link, semantic landmarks (`header`, `nav`, `main`, `aside`, `article`), keyboard-accessible dialogs (`Escape` to close), `aria-live` status announcements, `aria-pressed` toggles, descriptive image `alt` text input, and icon+text badges (never color-only).
