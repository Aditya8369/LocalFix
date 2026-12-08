import { Router } from 'express';
import type { AppConfig } from '../config.js';
import { type AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthService } from '../services/authService.js';
import { loginSchema, registerSchema } from '../utils/validation.js';

export function createAuthRouter(
  authService: AuthService,
  config: AppConfig,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
  authLimiter: ReturnType<typeof import('express-rate-limit').rateLimit>
): Router {
  const router = Router();

  function setSessionCookie(res: import('express').Response, token: string): void {
    res.cookie(config.cookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: config.jwtExpiresInSeconds * 1000,
      path: '/',
    });
  }

  router.post('/register', authLimiter, (req, res, next) => {
    try {
      const parsed = registerSchema.parse(req.body);
      const { user, token } = authService.register(parsed);
      setSessionCookie(res, token);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', authLimiter, (req, res, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const { user, token } = authService.login(parsed);
      setSessionCookie(res, token);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(config.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: '/',
    });
    res.json({ ok: true });
  });

  router.get('/me', authMiddleware.optionalAuth, (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.user) {
        res.json({ user: null });
        return;
      }
      const user = authService.getById(req.user.sub);
      if (!user) {
        throw new AppError(401, 'INVALID_SESSION', 'Account no longer exists.');
      }
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
