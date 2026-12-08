import { Router } from 'express';
import type { AppConfig } from '../config.js';
import { type AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { createImageUploadMiddleware, saveValidatedImage } from '../middleware/upload.js';
import type { IssueService } from '../services/issueService.js';
import {
  createIssueSchema,
  listIssuesQuerySchema,
  nearbyQuerySchema,
  updateStatusSchema,
} from '../utils/validation.js';

function parseIssueId(rawId: string): number {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'INVALID_ID', 'Invalid issue identifier.');
  }
  return id;
}

export function createIssuesRouter(
  issueService: IssueService,
  config: AppConfig,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
  mutationLimiter: ReturnType<typeof import('express-rate-limit').rateLimit>
): Router {
  const router = Router();
  const upload = createImageUploadMiddleware(config.maxUploadBytes);

  router.get('/', authMiddleware.optionalAuth, (req: AuthenticatedRequest, res, next) => {
    try {
      const query = listIssuesQuerySchema.parse(req.query);
      const data = issueService.listIssues(query, req.user?.sub);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/nearby', authMiddleware.optionalAuth, (req: AuthenticatedRequest, res, next) => {
    try {
      const query = nearbyQuerySchema.parse(req.query);
      const items = issueService.findNearby(query, req.user?.sub);
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', authMiddleware.optionalAuth, (req: AuthenticatedRequest, res, next) => {
    try {
      const issueId = parseIssueId(String(req.params.id));
      const issue = issueService.getIssueDetail(issueId, req.user?.sub);
      res.json({ issue });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/complaint', authMiddleware.optionalAuth, (req: AuthenticatedRequest, res, next) => {
    try {
      const issueId = parseIssueId(String(req.params.id));
      const detail = issueService.getIssueDetail(issueId, req.user?.sub);
      res.json({ dossier: detail.dossier });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    mutationLimiter,
    authMiddleware.requireAuth,
    upload.single('photo'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = createIssueSchema.parse(req.body);
        let photoUrl: string | null = null;
        if (req.file) {
          photoUrl = saveValidatedImage(req.file.buffer, config.uploadDir);
        }

        const issue = await issueService.createIssue(
          {
            ...parsed,
            photoUrl,
          },
          req.user!.sub
        );
        res.status(201).json({ issue });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:id/upvote',
    mutationLimiter,
    authMiddleware.requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const issueId = parseIssueId(String(req.params.id));
        const result = await issueService.toggleUpvote(issueId, req.user!.sub);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/:id/status',
    mutationLimiter,
    authMiddleware.requireAuth,
    authMiddleware.requireRole('official'),
    upload.single('resolutionPhoto'),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const issueId = parseIssueId(String(req.params.id));
        const parsed = updateStatusSchema.parse(req.body);
        let resolutionPhotoUrl: string | null = null;
        if (req.file) {
          resolutionPhotoUrl = saveValidatedImage(req.file.buffer, config.uploadDir);
        }
        const issue = issueService.updateStatus(
          issueId,
          { ...parsed, resolutionPhotoUrl },
          req.user!.sub
        );
        res.json({ issue });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:id/complaint/resend',
    mutationLimiter,
    authMiddleware.requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const issueId = parseIssueId(String(req.params.id));
        const issue = await issueService.resendComplaint(issueId, req.user!.sub);
        res.json({ issue });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
