-- Every result is worth 0 to 100 points. Same rules as pointsFor in shared/ranking.ts.
ALTER TABLE results ADD COLUMN points INTEGER NOT NULL DEFAULT 0;
UPDATE results SET points = CASE game
  WHEN 'on-this-day' THEN score
  WHEN 'deep-cut' THEN CAST(ROUND(score / 7.0) AS INTEGER)
  WHEN 'five' THEN CASE WHEN score > 0 THEN 40 + score * 10 ELSE 0 END
  WHEN 'solitaire' THEN CASE
    WHEN score <= 52 THEN CAST(ROUND(score * 40 / 52.0) AS INTEGER)
    ELSE MAX(50, 100 - (MAX(0, (10000000 - score) / 10000 - 100) + 1) / 2)
  END
  ELSE 0 END;
DROP TABLE totals;
DROP TABLE final_days;

-- One player can use several devices.
CREATE TABLE sessions (
  secret_hash TEXT PRIMARY KEY,
  player_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX sessions_by_player ON sessions (player_id);
INSERT INTO sessions SELECT secret_hash, id, created_at FROM players;

-- Ways back to a player: a login code, or a Google account. Only scrambled values, never an address or a name.
CREATE TABLE logins (
  provider TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  player_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, subject_hash)
) WITHOUT ROWID;
CREATE UNIQUE INDEX logins_by_player ON logins (player_id, provider);

-- Between coming back from Google and finishing in the app.
CREATE TABLE tickets (
  code_hash TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;
