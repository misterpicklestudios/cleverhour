-- The best run of Infinite mode, per player and game.
CREATE TABLE endless (
  player_id INTEGER NOT NULL,
  game TEXT NOT NULL,
  points INTEGER NOT NULL,
  rounds INTEGER NOT NULL, -- how many rounds went well
  proof TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, game)
) WITHOUT ROWID;

CREATE TABLE friend_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  owner_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE members (
  group_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, player_id)
) WITHOUT ROWID;
CREATE INDEX members_by_player ON members (player_id);
