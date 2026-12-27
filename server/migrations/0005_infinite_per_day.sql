-- The best run of every day, so Infinite mode also has boards for today and this week.
CREATE TABLE runs (
  player_id INTEGER NOT NULL,
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  points INTEGER NOT NULL,
  rounds INTEGER NOT NULL, -- how many rounds went well
  proof TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, game, day)
) WITHOUT ROWID;
CREATE INDEX runs_by_day ON runs (game, day, player_id, points);
INSERT INTO runs SELECT player_id, game, date(received_at / 1000, 'unixepoch'), points, rounds, proof, received_at FROM endless;
DROP TABLE endless;
