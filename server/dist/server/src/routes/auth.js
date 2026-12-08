import { Router } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import { loginSchema, registerSchema } from '../utils/validation.js';
export function createAuthRouter(authService, config, authMiddleware, authLimiter) {
    const router = Router();
    function setSessionCookie(res, token) {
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
        }
        catch (err) {
            next(err);
        }
    });
    router.post('/login', authLimiter, (req, res, next) => {
        try {
            const parsed = loginSchema.parse(req.body);
            const { user, token } = authService.login(parsed);
            setSessionCookie(res, token);
            res.json({ user });
        }
        catch (err) {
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
    router.get('/me', authMiddleware.optionalAuth, (req, res, next) => {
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
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
