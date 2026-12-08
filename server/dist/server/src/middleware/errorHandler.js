import multer from 'multer';
import { ZodError } from 'zod';
export class AppError extends Error {
    statusCode;
    code;
    details;
    constructor(statusCode, code, message, details) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
        this.name = 'AppError';
    }
}
export function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            error: {
                code: err.code,
                message: err.message,
                ...(err.details ? { details: err.details } : {}),
            },
        });
        return;
    }
    if (err instanceof ZodError) {
        res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: err.errors[0]?.message ?? 'Invalid request input',
                details: err.errors.map((e) => ({
                    path: e.path.join('.'),
                    message: e.message,
                })),
            },
        });
        return;
    }
    // Handle Multer errors cleanly
    if (err instanceof multer.MulterError) {
        const message = err.code === 'LIMIT_FILE_SIZE'
            ? 'Uploaded image exceeds the 5 MB size limit.'
            : err.message;
        res.status(400).json({
            error: {
                code: 'UPLOAD_ERROR',
                message,
            },
        });
        return;
    }
    if (process.env.NODE_ENV !== 'test') {
        console.error('[LocalFix Error]', err);
    }
    res.status(500).json({
        error: {
            code: 'INTERNAL_ERROR',
            message: 'An unexpected server error occurred.',
        },
    });
}
