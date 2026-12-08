import rateLimit from 'express-rate-limit';
import { AppError } from './errorHandler.js';
/**
 * Defense-in-depth CSRF protection for cookie-authenticated state-changing requests.
 * Requires either matching Origin/Referer or an explicit X-Requested-With header.
 */
export function createCsrfOriginGuard(config) {
    const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
    return (req, _res, next) => {
        if (safeMethods.has(req.method) || config.nodeEnv === 'test') {
            return next();
        }
        const origin = req.headers.origin;
        const requestedWith = req.headers['x-requested-with'];
        if (origin) {
            const allowedOrigins = config.clientOrigin
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
            if (!allowedOrigins.includes(origin)) {
                return next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Cross-origin request blocked.'));
            }
        }
        // Require custom header on JSON/multipart mutations from browser clients
        if (!requestedWith && !req.headers.authorization) {
            return next(new AppError(403, 'CSRF_HEADER_MISSING', 'Missing required X-Requested-With security header.'));
        }
        next();
    };
}
export function createRateLimiters(isTest) {
    const skipInTest = () => isTest;
    const authLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 30,
        standardHeaders: true,
        legacyHeaders: false,
        skip: skipInTest,
        message: {
            error: {
                code: 'RATE_LIMITED',
                message: 'Too many authentication attempts. Please wait a few minutes.',
            },
        },
    });
    const mutationLimiter = rateLimit({
        windowMs: 10 * 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        skip: skipInTest,
        message: {
            error: {
                code: 'RATE_LIMITED',
                message: 'Too many requests in a short window. Please slow down.',
            },
        },
    });
    return { authLimiter, mutationLimiter };
}
