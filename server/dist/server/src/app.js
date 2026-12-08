import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import helmet from 'helmet';
import path from 'node:path';
import { createAuthMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createCsrfOriginGuard, createRateLimiters } from './middleware/security.js';
import { createAnalyticsRouter } from './routes/analytics.js';
import { createAuthRouter } from './routes/auth.js';
import { createIssuesRouter } from './routes/issues.js';
import { AnalyticsService } from './services/analyticsService.js';
import { AuthService } from './services/authService.js';
import { ComplaintService } from './services/complaintService.js';
import { IssueService } from './services/issueService.js';
export function createApp(db, config) {
    const app = express();
    fs.mkdirSync(config.uploadDir, { recursive: true });
    app.use(helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                frameAncestors: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
            },
        },
    }));
    app.use(compression());
    const allowedOrigins = config.clientOrigin
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    app.use(cors({
        origin(origin, callback) {
            if (!origin || allowedOrigins.includes(origin)) {
                callback(null, true);
                return;
            }
            callback(new Error('Not allowed by CORS'));
        },
        credentials: true,
    }));
    app.use(cookieParser());
    app.use(express.json({ limit: '1mb' }));
    app.use(createCsrfOriginGuard(config));
    // Serve validated uploaded images safely with nosniff
    app.use('/uploads', express.static(path.resolve(config.uploadDir), {
        fallthrough: false,
        setHeaders: (res) => {
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', 'public, max-age=86400');
        },
    }));
    const authMiddleware = createAuthMiddleware(config);
    const { authLimiter, mutationLimiter } = createRateLimiters(config.nodeEnv === 'test');
    const authService = new AuthService(db, config);
    const complaintService = new ComplaintService(db, config);
    const issueService = new IssueService(db, complaintService);
    const analyticsService = new AnalyticsService(db);
    app.get('/api/health', (_req, res) => {
        res.json({ status: 'ok', service: 'localfix-api' });
    });
    app.use('/api/auth', createAuthRouter(authService, config, authMiddleware, authLimiter));
    app.use('/api/issues', createIssuesRouter(issueService, config, authMiddleware, mutationLimiter));
    app.use('/api/analytics', createAnalyticsRouter(analyticsService));
    app.use('/api', (_req, res) => {
        res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'API endpoint not found.' },
        });
    });
    // Serve built React frontend in production when present
    const clientDistDir = path.resolve(config.uploadDir, '..', '..', 'client', 'dist');
    if (config.nodeEnv === 'production' && fs.existsSync(clientDistDir)) {
        app.use(express.static(clientDistDir));
        app.get('*', (_req, res) => {
            res.sendFile(path.join(clientDistDir, 'index.html'));
        });
    }
    app.use(errorHandler);
    return { app, services: { authService, complaintService, issueService, analyticsService } };
}
