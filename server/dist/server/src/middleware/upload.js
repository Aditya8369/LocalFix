import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { AppError } from './errorHandler.js';
/**
 * Validates image binary signatures (magic bytes) to prevent spoofed MIME types or SVG/HTML uploads.
 */
export function detectImageMagicBytes(buffer) {
    if (buffer.length < 12)
        return null;
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return { ext: '.jpg', mime: 'image/jpeg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a) {
        return { ext: '.png', mime: 'image/png' };
    }
    // WebP: RIFF....WEBP
    if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
        return { ext: '.webp', mime: 'image/webp' };
    }
    return null;
}
export function createImageUploadMiddleware(maxBytes) {
    return multer({
        storage: multer.memoryStorage(),
        limits: {
            fileSize: maxBytes,
            files: 1,
        },
        fileFilter: (_req, file, cb) => {
            const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
            if (!allowedMimes.has(file.mimetype)) {
                cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG, and WebP images are allowed.'));
                return;
            }
            cb(null, true);
        },
    });
}
/**
 * Persists a validated image buffer using a randomized UUID filename so user filenames are never trusted.
 */
export function saveValidatedImage(buffer, uploadDir) {
    const detected = detectImageMagicBytes(buffer);
    if (!detected) {
        throw new AppError(400, 'INVALID_IMAGE_CONTENT', 'File contents do not match a valid JPEG, PNG, or WebP image.');
    }
    fs.mkdirSync(uploadDir, { recursive: true });
    const safeFilename = `${crypto.randomUUID()}${detected.ext}`;
    const destination = path.join(uploadDir, safeFilename);
    fs.writeFileSync(destination, buffer);
    return `/uploads/${safeFilename}`;
}
