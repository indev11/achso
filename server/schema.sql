-- One row per sync key. `id` is a hash of the key, `blob` is the progress locked on the device: the server cannot read it.
CREATE TABLE IF NOT EXISTS sync (
  id TEXT PRIMARY KEY,
  rev INTEGER NOT NULL,
  blob TEXT NOT NULL,
  updated INTEGER NOT NULL
);
-- Bug reports and ideas from the in-app form (also posted to Discord).
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  contact TEXT,
  version TEXT,
  platform TEXT,
  created INTEGER NOT NULL
);
-- A tiny rate limit for the feedback form: reports an hour per (hashed) address.
CREATE TABLE IF NOT EXISTS limits (
  bucket TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);
