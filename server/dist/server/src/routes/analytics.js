import { Router } from 'express';
export function createAnalyticsRouter(analyticsService) {
    const router = Router();
    router.get('/', (_req, res) => {
        const summary = analyticsService.getSummary();
        res.json({ summary });
    });
    return router;
}
