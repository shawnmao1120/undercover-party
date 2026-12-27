ALTER TABLE sw_rooms ADD COLUMN match_size INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN winner TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN win_reason TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN ended_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_discuss_until INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_vote_until INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_resolved INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_outcome TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_ejected TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN meeting_tally TEXT;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN emergency_used INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN ejected INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE sw_votes (
 room_code TEXT NOT NULL REFERENCES sw_rooms(code) ON DELETE CASCADE,
 epoch INTEGER NOT NULL,
 meeting_id TEXT NOT NULL,
 voter_id TEXT NOT NULL,
 target_id TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 PRIMARY KEY (room_code,epoch,meeting_id,voter_id)
);
--> statement-breakpoint
CREATE TABLE sw_chat (
 id TEXT PRIMARY KEY NOT NULL,
 room_code TEXT NOT NULL REFERENCES sw_rooms(code) ON DELETE CASCADE,
 epoch INTEGER NOT NULL,
 meeting_id TEXT NOT NULL,
 sender_id TEXT NOT NULL,
 name TEXT NOT NULL,
 text TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sw_chat_meeting ON sw_chat(room_code,epoch,meeting_id,created_at);
