ALTER TABLE sw_rooms ADD COLUMN round_nonce TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_until INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_id TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_reporter TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_victim TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_room TEXT;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN role TEXT NOT NULL DEFAULT 'crew';
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN alive INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN kill_ready_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE sw_bodies (
 id TEXT PRIMARY KEY NOT NULL,
 room_code TEXT NOT NULL REFERENCES sw_rooms(code) ON DELETE CASCADE,
 epoch INTEGER NOT NULL,
 victim_id TEXT NOT NULL,
 name TEXT NOT NULL,
 color TEXT NOT NULL,
 x REAL NOT NULL,
 y REAL NOT NULL,
 cabin TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 reported_at INTEGER NOT NULL DEFAULT 0,
 UNIQUE(room_code,epoch,victim_id)
);
--> statement-breakpoint
CREATE INDEX sw_bodies_room_epoch_report ON sw_bodies(room_code,epoch,reported_at);
