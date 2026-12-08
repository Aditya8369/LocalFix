import dns from 'node:dns/promises';
import net from 'node:net';
import { CATEGORY_META, STATUS_META, } from '../../../shared/types.js';
/**
 * Checks whether an IPv4 or IPv6 address belongs to a public routable range (SSRF defense).
 */
export function isPublicIpAddress(ip) {
    const normalized = ip.toLowerCase();
    if (normalized.startsWith('::ffff:')) {
        return isPublicIpAddress(normalized.slice(7));
    }
    const version = net.isIP(normalized);
    if (version === 4) {
        const parts = normalized.split('.').map(Number);
        if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
            return false;
        }
        const [a, b] = parts;
        if (a === 0 || a === 10 || a === 127)
            return false;
        if (a === 169 && b === 254)
            return false; // Link-local / cloud metadata
        if (a === 172 && b >= 16 && b <= 31)
            return false; // RFC1918
        if (a === 192 && b === 168)
            return false; // RFC1918
        if (a === 100 && b >= 64 && b <= 127)
            return false; // CGNAT
        if (a >= 224)
            return false; // Multicast / reserved
        return true;
    }
    if (version === 6) {
        if (normalized === '::' || normalized === '::1')
            return false;
        if (normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) {
            return false; // Link-local / ULA
        }
        return true;
    }
    return false;
}
export function isSafeWebhookUrl(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
            return false;
        const host = parsed.hostname.toLowerCase();
        if (host === 'localhost' ||
            host.endsWith('.local') ||
            host.endsWith('.internal') ||
            host === 'metadata.google.internal') {
            return false;
        }
        if (net.isIP(host) !== 0) {
            return isPublicIpAddress(host);
        }
        return true;
    }
    catch {
        return false;
    }
}
async function verifySafeWebhookTarget(rawUrl) {
    if (!isSafeWebhookUrl(rawUrl))
        return false;
    try {
        const parsed = new URL(rawUrl);
        if (net.isIP(parsed.hostname) !== 0) {
            return isPublicIpAddress(parsed.hostname);
        }
        const resolved = await dns.lookup(parsed.hostname, { all: true });
        return resolved.length > 0 && resolved.every((entry) => isPublicIpAddress(entry.address));
    }
    catch {
        return false;
    }
}
export class ComplaintService {
    db;
    config;
    constructor(db, config) {
        this.db = db;
        this.config = config;
    }
    buildFormalDossier(issue) {
        const meta = CATEGORY_META[issue.category];
        const statusLabel = STATUS_META[issue.status].label;
        const priorityUpper = issue.priority.toUpperCase();
        const subject = `[${issue.complaintRef}] [${priorityUpper}] ${meta.label} at ${issue.address} (${issue.ward})`;
        const formalLetter = [
            `MUNICIPAL CIVIC GRIEVANCE DOSSIER`,
            `==================================================`,
            `Complaint Reference : ${issue.complaintRef}`,
            `Municipal Authority : ${this.config.municipalName}`,
            `Routed Department   : ${meta.department} (${meta.email})`,
            `Issue Category      : ${meta.label}`,
            `Current Status      : ${statusLabel}`,
            `Priority Level      : ${priorityUpper} (${issue.upvoteCount} resident upvote${issue.upvoteCount === 1 ? '' : 's'})`,
            `Target SLA          : ${meta.slaHours} hours from acknowledgement`,
            `Reported On         : ${issue.createdAt} UTC`,
            `Reported By         : ${issue.reporterName}`,
            ``,
            `LOCATION DETAILS`,
            `--------------------------------------------------`,
            `Street / Landmark   : ${issue.address}`,
            `Ward / Neighborhood : ${issue.ward}`,
            `GPS Coordinates     : ${issue.latitude.toFixed(6)}, ${issue.longitude.toFixed(6)}`,
            `Map Verification    : https://www.openstreetmap.org/?mlat=${issue.latitude.toFixed(6)}&mlon=${issue.longitude.toFixed(6)}#map=18/${issue.latitude.toFixed(6)}/${issue.longitude.toFixed(6)}`,
            ``,
            `ISSUE DESCRIPTION`,
            `--------------------------------------------------`,
            `${issue.title}`,
            ``,
            `${issue.description}`,
            ``,
            `ACTION REQUESTED`,
            `--------------------------------------------------`,
            `To the Officer-in-Charge, ${meta.department}:`,
            `Residents in ${issue.ward} have documented and verified this civic hazard via LocalFix.`,
            `Please acknowledge receipt under reference ${issue.complaintRef}, inspect the geo-tagged site,`,
            `and update repair progress so neighborhood residents have transparent status visibility.`,
        ].join('\n');
        return {
            complaintRef: issue.complaintRef,
            municipalBody: this.config.municipalName,
            department: meta.department,
            departmentEmail: meta.email,
            slaHours: meta.slaHours,
            priority: issue.priority,
            status: issue.status,
            subject,
            formalLetter,
            locationSummary: `${issue.address}, ${issue.ward}`,
            coordinates: { lat: issue.latitude, lng: issue.longitude },
            upvoteCount: issue.upvoteCount,
            generatedAt: new Date().toISOString(),
            dispatches: this.listDispatches(issue.id),
        };
    }
    listDispatches(issueId) {
        const rows = this.db
            .prepare(`SELECT id, issue_id, complaint_ref, department, trigger_type, channel, delivery_status, payload_summary, created_at
         FROM complaint_dispatches
         WHERE issue_id = ?
         ORDER BY id DESC`)
            .all(issueId);
        return rows.map((row) => ({
            id: row.id,
            issueId: row.issue_id,
            complaintRef: row.complaint_ref,
            department: row.department,
            triggerType: row.trigger_type,
            channel: row.channel,
            deliveryStatus: row.delivery_status,
            payloadSummary: row.payload_summary,
            createdAt: row.created_at,
        }));
    }
    async dispatchComplaint(issue, triggerType) {
        const meta = CATEGORY_META[issue.category];
        const dossier = this.buildFormalDossier(issue);
        let channel = 'municipal_portal_sim';
        let deliveryStatus = 'simulated';
        let summary = `${triggerType === 'priority_escalation' ? 'Escalated to ' + issue.priority.toUpperCase() + ': ' : ''}Dispatched ${dossier.complaintRef} to ${meta.department} (${meta.email}) [${issue.upvoteCount} upvotes]`;
        if (this.config.municipalWebhookUrl && (await verifySafeWebhookTarget(this.config.municipalWebhookUrl))) {
            channel = 'webhook';
            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 3000);
                const response = await fetch(this.config.municipalWebhookUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    redirect: 'error',
                    body: JSON.stringify({
                        complaintRef: dossier.complaintRef,
                        subject: dossier.subject,
                        department: meta.department,
                        departmentEmail: meta.email,
                        priority: issue.priority,
                        upvoteCount: issue.upvoteCount,
                        coordinates: dossier.coordinates,
                        address: issue.address,
                        ward: issue.ward,
                        triggerType,
                    }),
                    signal: controller.signal,
                });
                clearTimeout(timer);
                deliveryStatus = response.ok ? 'delivered' : 'failed';
                summary = `Webhook ${response.status} to ${meta.department} (${triggerType})`;
            }
            catch {
                deliveryStatus = 'failed';
                summary = `Webhook delivery failed; fallback dossier logged for ${meta.department}`;
            }
        }
        const result = this.db
            .prepare(`INSERT INTO complaint_dispatches
          (issue_id, complaint_ref, department, trigger_type, channel, delivery_status, payload_summary)
         VALUES (?, ?, ?, ?, ?, ?, ?)`)
            .run(issue.id, issue.complaintRef, meta.department, triggerType, channel, deliveryStatus, summary);
        const inserted = this.db
            .prepare(`SELECT id, issue_id, complaint_ref, department, trigger_type, channel, delivery_status, payload_summary, created_at
         FROM complaint_dispatches WHERE id = ?`)
            .get(Number(result.lastInsertRowid));
        return {
            id: inserted.id,
            issueId: inserted.issue_id,
            complaintRef: inserted.complaint_ref,
            department: inserted.department,
            triggerType: inserted.trigger_type,
            channel: inserted.channel,
            deliveryStatus: inserted.delivery_status,
            payloadSummary: inserted.payload_summary,
            createdAt: inserted.created_at,
        };
    }
}
