import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const parentDir = path.resolve(__dirname, '..');
const serverRoot = fs.existsSync(path.join(parentDir, 'package.json'))
  ? parentDir
  : path.resolve(__dirname, '..', '..', '..');

dotenv.config({ path: path.resolve(serverRoot, '..', '.env') });

export interface AppConfig {
  port: number;
  nodeEnv: string;
  clientOrigin: string;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  cookieName: string;
  cookieSecure: boolean;
  dbPath: string;
  uploadDir: string;
  municipalWebhookUrl: string;
  municipalEmailTo: string;
  municipalName: string;
  maxUploadBytes: number;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const rawSecret = process.env.JWT_SECRET ?? 'localfix-dev-secret-change-in-production-min-32-chars';

  if (nodeEnv === 'production' && rawSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }

  const dbPathEnv = process.env.DB_PATH ?? './data/localfix.db';
  const uploadDirEnv = process.env.UPLOAD_DIR ?? './uploads';

  return {
    port: Number(process.env.PORT ?? 4000),
    nodeEnv,
    clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    jwtSecret: rawSecret,
    jwtExpiresInSeconds: 60 * 60 * 24 * 7, // 7 days
    cookieName: 'localfix_session',
    cookieSecure: process.env.COOKIE_SECURE === 'true' || nodeEnv === 'production',
    dbPath: dbPathEnv === ':memory:' ? ':memory:' : path.resolve(serverRoot, dbPathEnv),
    uploadDir: path.resolve(serverRoot, uploadDirEnv),
    municipalWebhookUrl: (process.env.MUNICIPAL_WEBHOOK_URL ?? '').trim(),
    municipalEmailTo: process.env.MUNICIPAL_EMAIL_TO ?? 'complaints@municipality.local',
    municipalName: process.env.MUNICIPAL_NAME ?? 'Metro Municipal Corporation',
    maxUploadBytes: 5 * 1024 * 1024, // 5 MB
    ...overrides,
  };
}
