import { CATEGORY_META, STATUS_META, } from '../../../shared/types.js';
function isSafeWebhookUrl(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
            return false;
        const host = parsed.hostname.toLowerCase();
        // Block cloud metadata & loopback SSRF targets
        if (host === '169.254.169.254' ||
            host === 'metadata.google.internal' ||
            host.startsWith('127.') ||
            host === 'localhost' ||
            host === '::1' ||
            host.startsWith('10.') ||
            host.startsWith('192.168.')) {
            return false;
        }
        return true;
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
        if (this.config.municipalWebhookUrl && isSafeWebhookUrl(this.config.municipalWebhookUrl)) {
            channel = 'webhook';
            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 3000);
                const response = await fetch(this.config.municipalWebhookUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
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
