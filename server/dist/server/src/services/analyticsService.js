export class AnalyticsService {
    db;
    constructor(db) {
        this.db = db;
    }
    getSummary() {
        const totals = this.db
            .prepare(`SELECT
           COUNT(*) as total_issues,
           SUM(CASE WHEN status NOT IN ('resolved', 'rejected') THEN 1 ELSE 0 END) as open_issues,
           SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved_issues,
           COALESCE(SUM(upvote_count), 0) as total_upvotes,
           SUM(CASE WHEN priority = 'critical' AND status NOT IN ('resolved', 'rejected') THEN 1 ELSE 0 END) as critical_issues,
           AVG(CASE WHEN resolved_at IS NOT NULL THEN (julianday(resolved_at) - julianday(created_at)) * 24.0 END) as avg_resolution_hours
         FROM issues`)
            .get();
        const byCategoryRows = this.db
            .prepare(`SELECT
           category,
           COUNT(*) as count,
           SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
           COALESCE(SUM(upvote_count), 0) as upvotes
         FROM issues
         GROUP BY category
         ORDER BY count DESC`)
            .all();
        const byStatusRows = this.db
            .prepare(`SELECT status, COUNT(*) as count
         FROM issues
         GROUP BY status`)
            .all();
        const byWardRows = this.db
            .prepare(`SELECT
           ward,
           COUNT(*) as count,
           SUM(CASE WHEN status NOT IN ('resolved', 'rejected') THEN 1 ELSE 0 END) as open
         FROM issues
         GROUP BY ward
         ORDER BY open DESC, count DESC
         LIMIT 8`)
            .all();
        const total = totals.total_issues || 0;
        const resolved = totals.resolved_issues || 0;
        return {
            totalIssues: total,
            openIssues: totals.open_issues || 0,
            resolvedIssues: resolved,
            resolutionRatePercent: total > 0 ? Math.round((resolved / total) * 100) : 0,
            totalUpvotes: totals.total_upvotes || 0,
            criticalIssues: totals.critical_issues || 0,
            avgResolutionHours: totals.avg_resolution_hours !== null ? Math.round(totals.avg_resolution_hours * 10) / 10 : null,
            byCategory: byCategoryRows,
            byStatus: byStatusRows,
            byWard: byWardRows,
        };
    }
}
