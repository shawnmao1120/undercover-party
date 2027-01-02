ALTER TABLE sw_players ADD COLUMN ghost_mask INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN kills_done INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sw_players ADD COLUMN reports_done INTEGER NOT NULL DEFAULT 0;
