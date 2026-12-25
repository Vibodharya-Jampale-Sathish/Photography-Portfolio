CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  series TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT '',
  alt TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  sm_width INTEGER NOT NULL,
  key_sm TEXT NOT NULL,
  key_lg TEXT NOT NULL,
  position INTEGER NOT NULL,
  is_cover INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX photos_position ON photos (position);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX login_attempts_ip ON login_attempts (ip, at);
