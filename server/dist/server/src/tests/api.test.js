import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/database.js';
import { seedDatabaseIfEmpty } from '../db/seed.js';
import { isPublicIpAddress, isSafeWebhookUrl } from '../services/complaintService.js';
// Minimal valid 1x1 PNG buffer (with valid PNG signature)
const VALID_PNG_BUFFER = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex');
function buildPngWithTextMetadata(secretText) {
    const ihdrEnd = 8 + 4 + 4 + 13 + 4; // signature + IHDR chunk
    const prefix = VALID_PNG_BUFFER.subarray(0, ihdrEnd);
    const rest = VALID_PNG_BUFFER.subarray(ihdrEnd);
    const payload = Buffer.from(`Author\0${secretText}`, 'utf8');
    const textChunk = Buffer.alloc(12 + payload.length);
    textChunk.writeUInt32BE(payload.length, 0);
    textChunk.write('tEXt', 4, 'ascii');
    payload.copy(textChunk, 8);
    textChunk.writeUInt32BE(0x12345678, 8 + payload.length); // dummy CRC sufficient for chunk framing test
    return Buffer.concat([prefix, textChunk, rest]);
}
function buildJpegWithExifSecret(secretText) {
    const soi = Buffer.from([0xff, 0xd8]);
    const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]); // APP0 len=6
    const exifPayload = Buffer.from(`Exif\0\0${secretText}`, 'utf8');
    const app1Header = Buffer.alloc(4);
    app1Header[0] = 0xff;
    app1Header[1] = 0xe1;
    app1Header.writeUInt16BE(2 + exifPayload.length, 2);
    const sosAndData = Buffer.from([0xff, 0xda, 0x00, 0x04, 0x00, 0x00, 0xff, 0xd9]);
    return Buffer.concat([soi, app0, app1Header, exifPayload, sosAndData]);
}
describe('LocalFix API Integration, Security & Geo Tests', () => {
    let db;
    let uploadDir;
    let app;
    beforeEach(() => {
        uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'localfix-test-uploads-'));
        db = openDatabase(':memory:');
        seedDatabaseIfEmpty(db);
        const config = loadConfig({
            nodeEnv: 'test',
            dbPath: ':memory:',
            uploadDir,
            cookieSecure: false,
            municipalWebhookUrl: '',
        });
        app = createApp(db, config).app;
    });
    afterEach(() => {
        db.close();
        fs.rmSync(uploadDir, { recursive: true, force: true });
    });
    it('allows public browsing of issues and analytics with security headers', async () => {
        const listRes = await request(app).get('/api/issues');
        expect(listRes.status).toBe(200);
        expect(listRes.headers['content-security-policy']).toContain("default-src 'self'");
        expect(listRes.body.items.length).toBeGreaterThanOrEqual(6);
        expect(listRes.body.items[0].upvoteCount).toBeGreaterThanOrEqual(listRes.body.items[1].upvoteCount);
        const analyticsRes = await request(app).get('/api/analytics');
        expect(analyticsRes.status).toBe(200);
        expect(analyticsRes.body.summary.totalIssues).toBe(6);
        expect(analyticsRes.body.summary.resolvedIssues).toBe(1);
    });
    it('supports filtering, search, pagination, and nearest-distance sorting', async () => {
        const pageRes = await request(app).get('/api/issues').query({ limit: 2, page: 2 });
        expect(pageRes.status).toBe(200);
        expect(pageRes.body.items).toHaveLength(2);
        expect(pageRes.body.total).toBe(6);
        const catRes = await request(app).get('/api/issues').query({ category: 'water_leak' });
        expect(catRes.status).toBe(200);
        expect(catRes.body.items).toHaveLength(1);
        expect(catRes.body.items[0].category).toBe('water_leak');
        const nearestRes = await request(app)
            .get('/api/issues')
            .query({ sort: 'nearest', lat: 28.6105, lng: 77.2048 });
        expect(nearestRes.status).toBe(200);
        expect(nearestRes.body.items[0].distanceMeters).toBeLessThanOrEqual(5);
        expect(nearestRes.body.items[0].distanceMeters).toBeLessThanOrEqual(nearestRes.body.items[1].distanceMeters);
    });
    it('rejects unauthenticated issue creation and upvoting', async () => {
        const createRes = await request(app).post('/api/issues').send({
            title: 'Unauth pothole',
            description: 'Should fail without login',
            category: 'pothole',
            latitude: 28.61,
            longitude: 77.21,
            address: '1 Main St',
            ward: 'Ward 1',
        });
        expect(createRes.status).toBe(401);
        const upvoteRes = await request(app).post('/api/issues/1/upvote');
        expect(upvoteRes.status).toBe(401);
    });
    it('rejects duplicate email registration, bad login, and invalid issue IDs', async () => {
        const dupRes = await request(app).post('/api/auth/register').send({
            name: 'Duplicate',
            email: 'resident@localfix.org',
            password: 'Password@123',
        });
        expect(dupRes.status).toBe(409);
        expect(dupRes.body.error.code).toBe('EMAIL_EXISTS');
        const badLogin = await request(app).post('/api/auth/login').send({
            email: 'resident@localfix.org',
            password: 'WrongPassword!',
        });
        expect(badLogin.status).toBe(401);
        const badId = await request(app).get('/api/issues/not-a-number');
        expect(badId.status).toBe(400);
    });
    it('registers a resident, strips PNG metadata, and auto-generates municipal complaint', async () => {
        const agent = request.agent(app);
        const regRes = await agent.post('/api/auth/register').send({
            name: 'Maya Lin',
            email: 'maya@example.com',
            password: 'Password@123',
            ward: 'Ward 5',
        });
        expect(regRes.status).toBe(201);
        expect(regRes.body.user.role).toBe('resident');
        const pngWithSecret = buildPngWithTextMetadata('SECRET_DEVICE_OWNER_XYZ');
        const createRes = await agent
            .post('/api/issues')
            .field('title', 'Burst water main flooding Elm Street')
            .field('description', 'Water has been leaking heavily from the sidewalk valve for 3 hours.')
            .field('category', 'water_leak')
            .field('latitude', '28.6205')
            .field('longitude', '77.2110')
            .field('address', '88 Elm Street')
            .field('ward', 'Ward 5')
            .field('photoAlt', 'Water pooling on Elm Street')
            .attach('photo', pngWithSecret, { filename: 'leak.png', contentType: 'image/png' });
        expect(createRes.status).toBe(201);
        const issue = createRes.body.issue;
        expect(issue.complaintRef).toMatch(/^LF-\d{4}-\d{4}$/);
        expect(issue.department).toBe('Water Supply & Sewerage Board');
        expect(issue.photoUrl).toMatch(/^\/uploads\/[0-9a-f-]+\.png$/);
        expect(issue.dossier.formalLetter).toContain(issue.complaintRef);
        expect(issue.dossier.dispatches).toHaveLength(1);
        const savedFilename = path.basename(issue.photoUrl);
        const storedBytes = fs.readFileSync(path.join(uploadDir, savedFilename));
        expect(storedBytes.toString('utf8')).not.toContain('SECRET_DEVICE_OWNER_XYZ');
        const fileRes = await request(app).get(issue.photoUrl);
        expect(fileRes.status).toBe(200);
        expect(fileRes.headers['x-content-type-options']).toBe('nosniff');
        // Test manual re-dispatch
        const resendRes = await agent.post(`/api/issues/${issue.id}/complaint/resend`);
        expect(resendRes.status).toBe(200);
        expect(resendRes.body.issue.dossier.dispatches).toHaveLength(2);
        expect(resendRes.body.issue.dossier.dispatches[0].triggerType).toBe('manual_resend');
    });
    it('strips EXIF APP1 metadata from uploaded JPEG photos', async () => {
        const agent = request.agent(app);
        await agent.post('/api/auth/login').send({
            email: 'resident@localfix.org',
            password: 'Resident@123',
        });
        const jpegWithExif = buildJpegWithExifSecret('IPHONE_SERIAL_998877');
        const createRes = await agent
            .post('/api/issues')
            .field('title', 'Broken lamp post outside library')
            .field('description', 'Lamp post has zero illumination and exposed base wiring.')
            .field('category', 'streetlight')
            .field('latitude', '28.6180')
            .field('longitude', '77.2120')
            .field('address', '12 Library Lane')
            .field('ward', 'Ward 3')
            .attach('photo', jpegWithExif, { filename: 'lamp.jpg', contentType: 'image/jpeg' });
        expect(createRes.status).toBe(201);
        const savedFilename = path.basename(createRes.body.issue.photoUrl);
        const storedBytes = fs.readFileSync(path.join(uploadDir, savedFilename));
        expect(storedBytes[0]).toBe(0xff);
        expect(storedBytes[1]).toBe(0xd8);
        expect(storedBytes.toString('utf8')).not.toContain('IPHONE_SERIAL_998877');
    });
    it('rejects spoofed image uploads (SVG/HTML disguised as PNG)', async () => {
        const agent = request.agent(app);
        await agent.post('/api/auth/login').send({
            email: 'resident@localfix.org',
            password: 'Resident@123',
        });
        const fakePng = Buffer.from('<svg onload="alert(1)"></svg>', 'utf8');
        const res = await agent
            .post('/api/issues')
            .field('title', 'XSS test upload')
            .field('description', 'Attempting to upload SVG disguised as PNG')
            .field('category', 'garbage')
            .field('latitude', '28.62')
            .field('longitude', '77.21')
            .field('address', '10 Test Road')
            .field('ward', 'Ward 1')
            .attach('photo', fakePng, { filename: 'evil.png', contentType: 'image/png' });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('INVALID_IMAGE_CONTENT');
    });
    it('detects nearby duplicate open issues within radius', async () => {
        const nearbyRes = await request(app).get('/api/issues/nearby').query({
            lat: 28.6141,
            lng: 77.2091,
            radius: 150,
            category: 'pothole',
        });
        expect(nearbyRes.status).toBe(200);
        expect(nearbyRes.body.items.length).toBeGreaterThanOrEqual(1);
        expect(nearbyRes.body.items[0].distanceMeters).toBeLessThan(150);
    });
    it('toggles upvotes atomically and auto-escalates priority + dispatches notice at threshold', async () => {
        const agent = request.agent(app);
        for (const email of ['elena@localfix.org', 'neighbor1@localfix.org']) {
            await agent.post('/api/auth/login').send({ email, password: 'Resident@123' });
            const res = await agent.post('/api/issues/6/upvote');
            expect(res.status).toBe(200);
        }
        const detailRes = await request(app).get('/api/issues/6');
        expect(detailRes.status).toBe(200);
        expect(detailRes.body.issue.upvoteCount).toBe(5);
        expect(detailRes.body.issue.priority).toBe('high');
        const escalationDispatches = detailRes.body.issue.dossier.dispatches.filter((d) => d.triggerType === 'priority_escalation');
        expect(escalationDispatches.length).toBe(1);
        const toggleOffRes = await agent.post('/api/issues/6/upvote');
        expect(toggleOffRes.status).toBe(200);
        expect(toggleOffRes.body.issue.upvoteCount).toBe(4);
        expect(toggleOffRes.body.issue.priority).toBe('normal');
    });
    it('enforces RBAC: prevents residents from updating status, allows municipal officials with audit log', async () => {
        const residentAgent = request.agent(app);
        await residentAgent.post('/api/auth/login').send({
            email: 'resident@localfix.org',
            password: 'Resident@123',
        });
        const forbiddenRes = await residentAgent.patch('/api/issues/3/status').send({
            status: 'acknowledged',
            note: 'Resident trying to approve',
        });
        expect(forbiddenRes.status).toBe(403);
        const officialAgent = request.agent(app);
        await officialAgent.post('/api/auth/login').send({
            email: 'official@localfix.org',
            password: 'Official@123',
        });
        const updateRes = await officialAgent.patch('/api/issues/3/status').send({
            status: 'resolved',
            note: 'Replaced all 3 LED fixtures and tested dusk-to-dawn relay.',
        });
        expect(updateRes.status).toBe(200);
        expect(updateRes.body.issue.status).toBe('resolved');
        expect(updateRes.body.issue.resolvedAt).toBeTruthy();
        const lastHistory = updateRes.body.issue.history.at(-1);
        expect(lastHistory.toStatus).toBe('resolved');
        expect(lastHistory.changedByRole).toBe('official');
    });
    it('blocks private, loopback, link-local, and internal webhook URLs (SSRF defense)', () => {
        expect(isPublicIpAddress('127.0.0.1')).toBe(false);
        expect(isPublicIpAddress('10.20.30.40')).toBe(false);
        expect(isPublicIpAddress('172.16.0.1')).toBe(false);
        expect(isPublicIpAddress('172.31.255.254')).toBe(false);
        expect(isPublicIpAddress('192.168.1.10')).toBe(false);
        expect(isPublicIpAddress('169.254.169.254')).toBe(false);
        expect(isPublicIpAddress('::1')).toBe(false);
        expect(isPublicIpAddress('fe80::1')).toBe(false);
        expect(isPublicIpAddress('::ffff:127.0.0.1')).toBe(false);
        expect(isPublicIpAddress('93.184.216.34')).toBe(true);
        expect(isSafeWebhookUrl('http://localhost:8080/hook')).toBe(false);
        expect(isSafeWebhookUrl('http://172.16.0.10/hook')).toBe(false);
        expect(isSafeWebhookUrl('http://metadata.google.internal/computeMetadata')).toBe(false);
        expect(isSafeWebhookUrl('ftp://hooks.example.com/file')).toBe(false);
        expect(isSafeWebhookUrl('https://civic-webhook.example.org/ingest')).toBe(true);
    });
});
