ALTER TABLE sw_rooms ADD COLUMN sabotage_id TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN sabotage_type TEXT;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN sabotage_state TEXT NOT NULL DEFAULT 'idle';
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN sabotage_deadline INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN sabotage_ready_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN sabotage_mask INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_rooms ADD COLUMN sabotage_result_at INTEGER NOT NULL DEFAULT 0;
