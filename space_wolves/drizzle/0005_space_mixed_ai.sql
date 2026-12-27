ALTER TABLE sw_rooms ADD COLUMN ai_difficulty TEXT NOT NULL DEFAULT 'normal';
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN wolf_count INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN discuss_ms INTEGER NOT NULL DEFAULT 25000;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN vote_ms INTEGER NOT NULL DEFAULT 25000;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN kill_ms INTEGER NOT NULL DEFAULT 25000;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN ai_tick_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN ai_nonce TEXT;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN is_bot INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN ai_goal TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN ai_work_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN ai_suspect TEXT;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN ai_evidence_at INTEGER NOT NULL DEFAULT 0;
