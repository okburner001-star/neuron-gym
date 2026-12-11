import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDatabase(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.transaction(() => {
    const version = db.pragma('user_version', { simple: true });
    if (version === 1) return;
    if (version !== 0) throw new Error('Unsupported database schema version');
    db.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL
      ) STRICT;
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX sessions_expiry ON sessions(expires_at);
      CREATE TABLE profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        settings TEXT,
        preferences TEXT
      ) STRICT;
      CREATE TABLE reports (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        date INTEGER NOT NULL,
        body TEXT NOT NULL,
        PRIMARY KEY (user_id, id)
      ) STRICT;
      CREATE INDEX reports_history ON reports(user_id, date DESC, id DESC);
      PRAGMA user_version = 1;
    `);
  })();
  return db;
}

export function records(db) {
  const profile = db.prepare('SELECT settings, preferences FROM profiles WHERE user_id = ?');
  const saveSettings = db.prepare(`
    INSERT INTO profiles(user_id, settings) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET settings = excluded.settings
  `);
  const savePreferences = db.prepare(`
    INSERT INTO profiles(user_id, preferences) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET preferences = excluded.preferences
  `);
  const history = db.prepare('SELECT body FROM reports WHERE user_id = ? ORDER BY date DESC, id DESC');
  const report = db.prepare('SELECT body FROM reports WHERE user_id = ? AND id = ?');
  const insertReport = db.prepare('INSERT OR IGNORE INTO reports(user_id, id, date, body) VALUES (?, ?, ?, ?)');
  const decode = row => row ? JSON.parse(row.body) : null;
  return {
    load(userId) {
      const row = profile.get(userId);
      return {
        settings: JSON.parse(row?.settings ?? 'null'),
        preferences: JSON.parse(row?.preferences ?? 'null'),
        history: history.all(userId).map(decode),
      };
    },
    saveSettings: (id, value) => saveSettings.run(id, JSON.stringify(value)),
    savePreferences: (id, value) => savePreferences.run(id, JSON.stringify(value)),
    report: (userId, id) => decode(report.get(userId, id)),
    saveReport: db.transaction((userId, value) => {
      insertReport.run(userId, value.id, value.date, JSON.stringify(value));
      return decode(report.get(userId, value.id));
    }),
  };
}
