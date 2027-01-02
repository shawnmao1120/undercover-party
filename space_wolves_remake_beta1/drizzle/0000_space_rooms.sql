CREATE TABLE sw_rooms (
  code TEXT PRIMARY KEY NOT NULL,
  host_id TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 2 AND 15),
  phase TEXT NOT NULL DEFAULT 'lobby' CHECK (phase IN ('lobby','playing')),
  epoch INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sw_players (
  id TEXT PRIMARY KEY NOT NULL,
  room_code TEXT NOT NULL REFERENCES sw_rooms(code) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 14),
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0,
  x REAL NOT NULL,
  y REAL NOT NULL,
  spawn_x REAL NOT NULL,
  spawn_y REAL NOT NULL,
  face INTEGER NOT NULL DEFAULT 1,
  last_seen INTEGER NOT NULL,
  moved_at INTEGER NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0,
  task_mask INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  UNIQUE(room_code,slot)
);
--> statement-breakpoint
CREATE INDEX sw_players_room_seen ON sw_players (room_code,last_seen);
