import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type DB = DatabaseSync;

export function openDatabase(dbPath: string): DB {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  initSchema(db);
  return db;
}

export function initSchema(db: DB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'resident' CHECK (role IN ('resident', 'official')),
      ward TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_ref TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('pothole', 'garbage', 'streetlight', 'water_leak', 'other')),
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'acknowledged', 'in_progress', 'resolved', 'rejected')),
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'critical')),
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      address TEXT NOT NULL,
      ward TEXT NOT NULL,
      photo_url TEXT,
      photo_alt TEXT NOT NULL DEFAULT '',
      upvote_count INTEGER NOT NULL DEFAULT 1,
      department TEXT NOT NULL,
      sla_hours INTEGER NOT NULL,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS upvotes (
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (issue_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      from_status TEXT CHECK (from_status IN ('submitted', 'acknowledged', 'in_progress', 'resolved', 'rejected')),
      to_status TEXT NOT NULL CHECK (to_status IN ('submitted', 'acknowledged', 'in_progress', 'resolved', 'rejected')),
      note TEXT NOT NULL,
      changed_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      resolution_photo_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaint_dispatches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      complaint_ref TEXT NOT NULL,
      department TEXT NOT NULL,
      trigger_type TEXT NOT NULL CHECK (trigger_type IN ('initial_submission', 'priority_escalation', 'manual_resend')),
      channel TEXT NOT NULL CHECK (channel IN ('municipal_portal_sim', 'webhook', 'email_gateway')),
      delivery_status TEXT NOT NULL CHECK (delivery_status IN ('delivered', 'simulated', 'failed')),
      payload_summary TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
    CREATE INDEX IF NOT EXISTS idx_issues_category ON issues(category);
    CREATE INDEX IF NOT EXISTS idx_issues_priority ON issues(priority);
    CREATE INDEX IF NOT EXISTS idx_issues_upvotes ON issues(upvote_count DESC);
    CREATE INDEX IF NOT EXISTS idx_issues_geo ON issues(latitude, longitude);
    CREATE INDEX IF NOT EXISTS idx_history_issue ON status_history(issue_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_dispatches_issue ON complaint_dispatches(issue_id, created_at DESC);
  `);
}
