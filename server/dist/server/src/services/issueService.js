import { CATEGORY_META, computePriorityFromUpvotes, } from '../../../shared/types.js';
import { AppError } from '../middleware/errorHandler.js';
import { boundingBox, haversineDistanceMeters } from '../utils/geo.js';
function mapIssueRow(row) {
    return {
        id: row.id,
        complaintRef: row.complaint_ref,
        title: row.title,
        description: row.description,
        category: row.category,
        status: row.status,
        priority: row.priority,
        latitude: row.latitude,
        longitude: row.longitude,
        address: row.address,
        ward: row.ward,
        photoUrl: row.photo_url,
        photoAlt: row.photo_alt,
        upvoteCount: row.upvote_count,
        hasUpvoted: Boolean(row.has_upvoted),
        department: row.department,
        slaHours: row.sla_hours,
        reporterId: row.reporter_id,
        reporterName: row.reporter_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        resolvedAt: row.resolved_at,
    };
}
export class IssueService {
    db;
    complaintService;
    constructor(db, complaintService) {
        this.db = db;
        this.complaintService = complaintService;
    }
    listIssues(filters, viewerUserId) {
        const conditions = [];
        const params = [];
        if (filters.category) {
            conditions.push('i.category = ?');
            params.push(filters.category);
        }
        if (filters.status) {
            conditions.push('i.status = ?');
            params.push(filters.status);
        }
        if (filters.priority) {
            conditions.push('i.priority = ?');
            params.push(filters.priority);
        }
        if (filters.ward) {
            conditions.push('LOWER(i.ward) LIKE ?');
            params.push(`%${filters.ward.toLowerCase()}%`);
        }
        if (filters.search) {
            conditions.push('(LOWER(i.title) LIKE ? OR LOWER(i.description) LIKE ? OR LOWER(i.address) LIKE ? OR LOWER(i.complaint_ref) LIKE ?)');
            const term = `%${filters.search.toLowerCase()}%`;
            params.push(term, term, term, term);
        }
        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRow = this.db
            .prepare(`SELECT COUNT(*) as total FROM issues i ${whereClause}`)
            .get(...params);
        const viewerId = viewerUserId ?? -1;
        let orderClause = 'i.upvote_count DESC, i.created_at DESC';
        if (filters.sort === 'newest') {
            orderClause = 'i.created_at DESC, i.id DESC';
        }
        else if (filters.sort === 'priority') {
            orderClause =
                "CASE i.priority WHEN 'critical' THEN 3 WHEN 'high' THEN 2 ELSE 1 END DESC, i.upvote_count DESC, i.created_at DESC";
        }
        const offset = (filters.page - 1) * filters.limit;
        // If sorting by nearest with user coordinates, compute exact Haversine distance cleanly
        if (filters.sort === 'nearest' && filters.lat !== undefined && filters.lng !== undefined) {
            const rows = this.db
                .prepare(`SELECT i.*, u.name as reporter_name,
             EXISTS(SELECT 1 FROM upvotes up WHERE up.issue_id = i.id AND up.user_id = ?) as has_upvoted
           FROM issues i
           JOIN users u ON u.id = i.reporter_id
           ${whereClause}`)
                .all(viewerId, ...params);
            const withDistance = rows
                .map((row) => ({
                ...mapIssueRow(row),
                distanceMeters: haversineDistanceMeters(filters.lat, filters.lng, row.latitude, row.longitude),
            }))
                .sort((a, b) => a.distanceMeters - b.distanceMeters);
            return {
                items: withDistance.slice(offset, offset + filters.limit),
                total: countRow.total,
                page: filters.page,
                limit: filters.limit,
            };
        }
        const rows = this.db
            .prepare(`SELECT i.*, u.name as reporter_name,
           EXISTS(SELECT 1 FROM upvotes up WHERE up.issue_id = i.id AND up.user_id = ?) as has_upvoted
         FROM issues i
         JOIN users u ON u.id = i.reporter_id
         ${whereClause}
         ORDER BY ${orderClause}
         LIMIT ? OFFSET ?`)
            .all(viewerId, ...params, filters.limit, offset);
        return {
            items: rows.map(mapIssueRow),
            total: countRow.total,
            page: filters.page,
            limit: filters.limit,
        };
    }
    findNearby(input, viewerUserId) {
        const box = boundingBox(input.lat, input.lng, input.radius);
        const params = [
            viewerUserId ?? -1,
            box.minLat,
            box.maxLat,
            box.minLng,
            box.maxLng,
        ];
        let categoryClause = '';
        if (input.category) {
            categoryClause = 'AND i.category = ?';
            params.push(input.category);
        }
        const rows = this.db
            .prepare(`SELECT i.*, u.name as reporter_name,
           EXISTS(SELECT 1 FROM upvotes up WHERE up.issue_id = i.id AND up.user_id = ?) as has_upvoted
         FROM issues i
         JOIN users u ON u.id = i.reporter_id
         WHERE i.status NOT IN ('resolved', 'rejected')
           AND i.latitude BETWEEN ? AND ?
           AND i.longitude BETWEEN ? AND ?
           ${categoryClause}`)
            .all(...params);
        return rows
            .map((row) => ({
            ...mapIssueRow(row),
            distanceMeters: haversineDistanceMeters(input.lat, input.lng, row.latitude, row.longitude),
        }))
            .filter((item) => item.distanceMeters <= input.radius)
            .sort((a, b) => a.distanceMeters - b.distanceMeters);
    }
    getIssueDetail(issueId, viewerUserId) {
        const row = this.db
            .prepare(`SELECT i.*, u.name as reporter_name,
           EXISTS(SELECT 1 FROM upvotes up WHERE up.issue_id = i.id AND up.user_id = ?) as has_upvoted
         FROM issues i
         JOIN users u ON u.id = i.reporter_id
         WHERE i.id = ?`)
            .get(viewerUserId ?? -1, issueId);
        if (!row) {
            throw new AppError(404, 'ISSUE_NOT_FOUND', 'Neighborhood issue not found.');
        }
        const historyRows = this.db
            .prepare(`SELECT h.id, h.issue_id, h.from_status, h.to_status, h.note,
                u.name as changed_by_name, u.role as changed_by_role,
                h.resolution_photo_url, h.created_at
         FROM status_history h
         JOIN users u ON u.id = h.changed_by_id
         WHERE h.issue_id = ?
         ORDER BY h.id ASC`)
            .all(issueId);
        const history = historyRows.map((h) => ({
            id: h.id,
            issueId: h.issue_id,
            fromStatus: h.from_status,
            toStatus: h.to_status,
            note: h.note,
            changedByName: h.changed_by_name,
            changedByRole: h.changed_by_role,
            resolutionPhotoUrl: h.resolution_photo_url,
            createdAt: h.created_at,
        }));
        const dto = mapIssueRow(row);
        const dossier = this.complaintService.buildFormalDossier({
            id: dto.id,
            complaintRef: dto.complaintRef,
            title: dto.title,
            description: dto.description,
            category: dto.category,
            status: dto.status,
            priority: dto.priority,
            latitude: dto.latitude,
            longitude: dto.longitude,
            address: dto.address,
            ward: dto.ward,
            upvoteCount: dto.upvoteCount,
            reporterName: dto.reporterName,
            createdAt: dto.createdAt,
        });
        return { ...dto, history, dossier };
    }
    async createIssue(input, reporterId) {
        const meta = CATEGORY_META[input.category];
        const year = new Date().getUTCFullYear();
        const tempRef = `LF-PENDING-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const altText = input.photoAlt && input.photoAlt.trim().length > 0
            ? input.photoAlt.trim()
            : `${meta.label} reported at ${input.address}`;
        this.db.exec('BEGIN IMMEDIATE;');
        let issueId;
        try {
            const result = this.db
                .prepare(`INSERT INTO issues
            (complaint_ref, title, description, category, status, priority, latitude, longitude,
             address, ward, photo_url, photo_alt, upvote_count, department, sla_hours, reporter_id)
           VALUES (?, ?, ?, ?, 'submitted', 'normal', ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`)
                .run(tempRef, input.title, input.description, input.category, input.latitude, input.longitude, input.address, input.ward, input.photoUrl, altText, meta.department, meta.slaHours, reporterId);
            issueId = Number(result.lastInsertRowid);
            const complaintRef = `LF-${year}-${String(issueId).padStart(4, '0')}`;
            this.db
                .prepare('UPDATE issues SET complaint_ref = ? WHERE id = ?')
                .run(complaintRef, issueId);
            // Reporter automatically counts as the initial community upvote
            this.db
                .prepare('INSERT INTO upvotes (issue_id, user_id) VALUES (?, ?)')
                .run(issueId, reporterId);
            this.db
                .prepare(`INSERT INTO status_history (issue_id, from_status, to_status, note, changed_by_id)
           VALUES (?, NULL, 'submitted', ?, ?)`)
                .run(issueId, `Issue reported and complaint ${complaintRef} auto-generated for ${meta.department}.`, reporterId);
            this.db.exec('COMMIT;');
        }
        catch (err) {
            this.db.exec('ROLLBACK;');
            throw err;
        }
        const detail = this.getIssueDetail(issueId, reporterId);
        await this.complaintService.dispatchComplaint({
            id: detail.id,
            complaintRef: detail.complaintRef,
            title: detail.title,
            description: detail.description,
            category: detail.category,
            status: detail.status,
            priority: detail.priority,
            latitude: detail.latitude,
            longitude: detail.longitude,
            address: detail.address,
            ward: detail.ward,
            upvoteCount: detail.upvoteCount,
            reporterName: detail.reporterName,
            createdAt: detail.createdAt,
        }, 'initial_submission');
        return this.getIssueDetail(issueId, reporterId);
    }
    async toggleUpvote(issueId, userId) {
        let escalated = false;
        this.db.exec('BEGIN IMMEDIATE;');
        try {
            const issue = this.db
                .prepare('SELECT id, priority, status FROM issues WHERE id = ?')
                .get(issueId);
            if (!issue) {
                throw new AppError(404, 'ISSUE_NOT_FOUND', 'Neighborhood issue not found.');
            }
            const existing = this.db
                .prepare('SELECT 1 as ok FROM upvotes WHERE issue_id = ? AND user_id = ?')
                .get(issueId, userId);
            if (existing) {
                this.db
                    .prepare('DELETE FROM upvotes WHERE issue_id = ? AND user_id = ?')
                    .run(issueId, userId);
            }
            else {
                this.db
                    .prepare('INSERT INTO upvotes (issue_id, user_id) VALUES (?, ?)')
                    .run(issueId, userId);
            }
            const countRow = this.db
                .prepare('SELECT COUNT(*) as cnt FROM upvotes WHERE issue_id = ?')
                .get(issueId);
            const newPriority = computePriorityFromUpvotes(countRow.cnt);
            const priorityRank = { normal: 1, high: 2, critical: 3 };
            if (priorityRank[newPriority] > priorityRank[issue.priority]) {
                escalated = true;
            }
            this.db
                .prepare(`UPDATE issues
           SET upvote_count = ?, priority = ?, updated_at = datetime('now')
           WHERE id = ?`)
                .run(countRow.cnt, newPriority, issueId);
            this.db.exec('COMMIT;');
        }
        catch (err) {
            this.db.exec('ROLLBACK;');
            throw err;
        }
        const detail = this.getIssueDetail(issueId, userId);
        if (escalated) {
            await this.complaintService.dispatchComplaint({
                id: detail.id,
                complaintRef: detail.complaintRef,
                title: detail.title,
                description: detail.description,
                category: detail.category,
                status: detail.status,
                priority: detail.priority,
                latitude: detail.latitude,
                longitude: detail.longitude,
                address: detail.address,
                ward: detail.ward,
                upvoteCount: detail.upvoteCount,
                reporterName: detail.reporterName,
                createdAt: detail.createdAt,
            }, 'priority_escalation');
        }
        return { issue: this.getIssueDetail(issueId, userId), escalated };
    }
    updateStatus(issueId, input, officialId) {
        this.db.exec('BEGIN IMMEDIATE;');
        try {
            const existing = this.db
                .prepare('SELECT id, status FROM issues WHERE id = ?')
                .get(issueId);
            if (!existing) {
                throw new AppError(404, 'ISSUE_NOT_FOUND', 'Neighborhood issue not found.');
            }
            const resolvedAtSql = input.status === 'resolved' ? "datetime('now')" : existing.status === 'resolved' ? 'NULL' : 'resolved_at';
            this.db
                .prepare(`UPDATE issues
           SET status = ?, updated_at = datetime('now'), resolved_at = ${resolvedAtSql}
           WHERE id = ?`)
                .run(input.status, issueId);
            this.db
                .prepare(`INSERT INTO status_history
            (issue_id, from_status, to_status, note, changed_by_id, resolution_photo_url)
           VALUES (?, ?, ?, ?, ?, ?)`)
                .run(issueId, existing.status, input.status, input.note, officialId, input.resolutionPhotoUrl ?? null);
            this.db.exec('COMMIT;');
        }
        catch (err) {
            this.db.exec('ROLLBACK;');
            throw err;
        }
        return this.getIssueDetail(issueId, officialId);
    }
    async resendComplaint(issueId, viewerUserId) {
        const detail = this.getIssueDetail(issueId, viewerUserId);
        await this.complaintService.dispatchComplaint({
            id: detail.id,
            complaintRef: detail.complaintRef,
            title: detail.title,
            description: detail.description,
            category: detail.category,
            status: detail.status,
            priority: detail.priority,
            latitude: detail.latitude,
            longitude: detail.longitude,
            address: detail.address,
            ward: detail.ward,
            upvoteCount: detail.upvoteCount,
            reporterName: detail.reporterName,
            createdAt: detail.createdAt,
        }, 'manual_resend');
        return this.getIssueDetail(issueId, viewerUserId);
    }
}
