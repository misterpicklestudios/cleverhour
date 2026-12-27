CREATE TABLE players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  secret_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE results (
  player_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  game TEXT NOT NULL,
  score INTEGER NOT NULL,
  proof TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, day, game)
) WITHOUT ROWID;
CREATE INDEX results_by_game ON results (day, game, score);
-- Sums over all final days, so the all-time board never has to read old results.
CREATE TABLE totals (
  player_id INTEGER NOT NULL,
  game TEXT NOT NULL, -- a game, or 'all' for the average over the games of a day
  days INTEGER NOT NULL,
  sum REAL NOT NULL,
  PRIMARY KEY (player_id, game)
) WITHOUT ROWID;
CREATE TABLE final_days (day TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE reports (
  player_id INTEGER NOT NULL,
  reporter_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, reporter_id)
) WITHOUT ROWID;
