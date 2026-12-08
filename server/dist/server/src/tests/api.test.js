import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/database.js';
import { seedDatabaseIfEmpty } from '../db/seed.js';
// Minimal valid 1x1 PNG buffer (with valid PNG signature)
const VALID_PNG_BUFFER = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex');
describe('LocalFix API Integration & Security', () => {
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
    it('allows public browsing of issues and analytics without authentication', async () => {
        const listRes = await request(app).get('/api/issues');
        expect(listRes.status).toBe(200);
        expect(listRes.body.items.length).toBeGreaterThanOrEqual(6);
        // Default sort is by upvotes descending
        expect(listRes.body.items[0].upvoteCount).toBeGreaterThanOrEqual(listRes.body.items[1].upvoteCount);
        const analyticsRes = await request(app).get('/api/analytics');
        expect(analyticsRes.status).toBe(200);
        expect(analyticsRes.body.summary.totalIssues).toBe(6);
        expect(analyticsRes.body.summary.resolvedIssues).toBe(1);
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
    it('registers a resident, creates a geo-tagged issue with valid PNG, and auto-generates municipal complaint', async () => {
        const agent = request.agent(app);
        const regRes = await agent.post('/api/auth/register').send({
            name: 'Maya Lin',
            email: 'maya@example.com',
            password: 'Password@123',
            ward: 'Ward 5',
        });
        expect(regRes.status).toBe(201);
        expect(regRes.body.user.role).toBe('resident');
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
            .attach('photo', VALID_PNG_BUFFER, { filename: 'leak.png', contentType: 'image/png' });
        expect(createRes.status).toBe(201);
        const issue = createRes.body.issue;
        expect(issue.complaintRef).toMatch(/^LF-\d{4}-\d{4}$/);
        expect(issue.department).toBe('Water Supply & Sewerage Board');
        expect(issue.photoUrl).toMatch(/^\/uploads\/[0-9a-f-]+\.png$/);
        expect(issue.upvoteCount).toBe(1);
        expect(issue.hasUpvoted).toBe(true);
        expect(issue.dossier.formalLetter).toContain(issue.complaintRef);
        expect(issue.dossier.dispatches).toHaveLength(1);
        expect(issue.dossier.dispatches[0].triggerType).toBe('initial_submission');
        // Verify uploaded file exists safely on disk and is served with nosniff
        const fileRes = await request(app).get(issue.photoUrl);
        expect(fileRes.status).toBe(200);
        expect(fileRes.headers['x-content-type-options']).toBe('nosniff');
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
        // Seeded issue #1 is at 28.6139, 77.209 (pothole)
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
        // Issue #6 starts with 3 upvotes (voters r3, r1, r2). Add r4 (elena) and neighbor1 to cross HIGH (5)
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
        // Toggling off decrements upvote count atomically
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
});
