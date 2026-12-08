import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../../../shared/types.js';
import type { AppConfig } from '../config.js';
import { verifyJwt, type JwtPayload } from '../utils/crypto.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

export function createAuthMiddleware(config: AppConfig) {
  function extractToken(req: Request): string | null {
    const cookieToken = req.cookies?.[config.cookieName];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      return cookieToken;
    }
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    return null;
  }

  function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
    const token = extractToken(req);
    if (token) {
      const payload = verifyJwt(token, config.jwtSecret);
      if (payload) {
        req.user = payload;
      }
    }
    next();
  }

  function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required. Please sign in.'));
    }
    const payload = verifyJwt(token, config.jwtSecret);
    if (!payload) {
      return next(new AppError(401, 'INVALID_SESSION', 'Your session has expired. Please sign in again.'));
    }
    req.user = payload;
    next();
  }

  function requireRole(...roles: UserRole[]) {
    return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
      if (!req.user) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      }
      if (!roles.includes(req.user.role)) {
        return next(
          new AppError(
            403,
            'FORBIDDEN',
            'You do not have permission to perform this municipal action.'
          )
        );
      }
      next();
    };
  }

  return { optionalAuth, requireAuth, requireRole };
}
