-- Preserve prior room action receipts; allow one atomic fill operation.
ALTER TABLE sw_action_receipts RENAME TO sw_action_receipts_before_fill;
CREATE TABLE sw_action_receipts (
 room_code TEXT NOT NULL REFERENCES sw_rooms(code) ON DELETE CASCADE,
 epoch INTEGER NOT NULL,
 player_id TEXT NOT NULL REFERENCES sw_players(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK (action IN ('addBot','chat','fillBots')),
 fingerprint TEXT NOT NULL,
 PRIMARY KEY (room_code,epoch,player_id,request_id)
);
INSERT INTO sw_action_receipts SELECT * FROM sw_action_receipts_before_fill;
DROP TABLE sw_action_receipts_before_fill;
