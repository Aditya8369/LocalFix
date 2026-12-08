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
function stripJpegMetadata(buffer) {
    // Preserve SOI (FF D8), drop APP1..APP15 (EXIF/XMP/ICC/IPTC) and COM (FF FE), keep APP0 (JFIF) & scan data
    const chunks = [buffer.subarray(0, 2)];
    let offset = 2;
    while (offset + 1 < buffer.length) {
        if (buffer[offset] !== 0xff) {
            return buffer;
        }
        // Skip padding 0xFF bytes
        while (offset < buffer.length && buffer[offset] === 0xff) {
            offset++;
        }
        if (offset >= buffer.length)
            break;
        const marker = buffer[offset];
        offset++;
        // EOI (D9) or standalone markers (00, D0..D7, 01)
        if (marker === 0xd9) {
            chunks.push(Buffer.from([0xff, 0xd9]));
            break;
        }
        // SOS (DA): remainder up to EOF is entropy-coded scan + EOI
        if (marker === 0xda) {
            chunks.push(buffer.subarray(offset - 2));
            break;
        }
        if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
            chunks.push(Buffer.from([0xff, marker]));
            continue;
        }
        if (offset + 2 > buffer.length)
            break;
        const segmentLength = buffer.readUInt16BE(offset);
        if (segmentLength < 2 || offset + segmentLength > buffer.length) {
            return buffer;
        }
        const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
        if (!isMetadataSegment) {
            chunks.push(buffer.subarray(offset - 2, offset + segmentLength));
        }
        offset += segmentLength;
    }
    return Buffer.concat(chunks);
}
function stripPngMetadata(buffer) {
    const STRIP_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
    const chunks = [buffer.subarray(0, 8)];
    let offset = 8;
    while (offset + 12 <= buffer.length) {
        const length = buffer.readUInt32BE(offset);
        const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
        const totalChunkSize = 12 + length;
        if (offset + totalChunkSize > buffer.length) {
            return buffer;
        }
        if (!STRIP_CHUNKS.has(type)) {
            chunks.push(buffer.subarray(offset, offset + totalChunkSize));
        }
        offset += totalChunkSize;
        if (type === 'IEND')
            break;
    }
    return Buffer.concat(chunks);
}
function stripWebpMetadata(buffer) {
    const STRIP_CHUNKS = new Set(['EXIF', 'XMP ']);
    const chunks = [];
    let offset = 12;
    while (offset + 8 <= buffer.length) {
        const fourCC = buffer.subarray(offset, offset + 4).toString('ascii');
        const chunkSize = buffer.readUInt32LE(offset + 4);
        const paddedSize = chunkSize + (chunkSize % 2);
        const totalSize = 8 + paddedSize;
        if (offset + totalSize > buffer.length) {
            return buffer;
        }
        if (!STRIP_CHUNKS.has(fourCC)) {
            chunks.push(buffer.subarray(offset, offset + totalSize));
        }
        offset += totalSize;
    }
    const body = Buffer.concat(chunks);
    const header = Buffer.alloc(12);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(4 + body.length, 4);
    header.write('WEBP', 8, 'ascii');
    return Buffer.concat([header, body]);
}
/**
 * Strips EXIF/XMP/text metadata from validated images so device identifiers & personal tags are never stored on disk.
 */
export function stripImageMetadata(buffer, type) {
    if (type.mime === 'image/jpeg')
        return stripJpegMetadata(buffer);
    if (type.mime === 'image/png')
        return stripPngMetadata(buffer);
    return stripWebpMetadata(buffer);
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
 * Validates magic bytes, strips EXIF/metadata, and persists the image using a randomized UUID filename.
 */
export function saveValidatedImage(buffer, uploadDir) {
    const detected = detectImageMagicBytes(buffer);
    if (!detected) {
        throw new AppError(400, 'INVALID_IMAGE_CONTENT', 'File contents do not match a valid JPEG, PNG, or WebP image.');
    }
    const sanitized = stripImageMetadata(buffer, detected);
    fs.mkdirSync(uploadDir, { recursive: true });
    const safeFilename = `${crypto.randomUUID()}${detected.ext}`;
    const destination = path.join(uploadDir, safeFilename);
    fs.writeFileSync(destination, sanitized);
    return `/uploads/${safeFilename}`;
}
