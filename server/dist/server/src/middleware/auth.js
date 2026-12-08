import { verifyJwt } from '../utils/crypto.js';
import { AppError } from './errorHandler.js';
export function createAuthMiddleware(config) {
    function extractToken(req) {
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
    function optionalAuth(req, _res, next) {
        const token = extractToken(req);
        if (token) {
            const payload = verifyJwt(token, config.jwtSecret);
            if (payload) {
                req.user = payload;
            }
        }
        next();
    }
    function requireAuth(req, _res, next) {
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
    function requireRole(...roles) {
        return (req, _res, next) => {
            if (!req.user) {
                return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
            }
            if (!roles.includes(req.user.role)) {
                return next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this municipal action.'));
            }
            next();
        };
    }
    return { optionalAuth, requireAuth, requireRole };
}
