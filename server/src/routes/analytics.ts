import { Router } from 'express';
import type { AnalyticsService } from '../services/analyticsService.js';

export function createAnalyticsRouter(analyticsService: AnalyticsService): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const summary = analyticsService.getSummary();
    res.json({ summary });
  });

  return router;
}
