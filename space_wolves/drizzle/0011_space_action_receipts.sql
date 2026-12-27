-- Bounded by the current room/round; receipts never expose action payloads.
CREATE TABLE sw_action_receipts (
 room_code TEXT NOT NULL REFERENCES sw_rooms(code) ON DELETE CASCADE,
 epoch INTEGER NOT NULL,
 player_id TEXT NOT NULL REFERENCES sw_players(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK (action IN ('addBot','chat')),
 fingerprint TEXT NOT NULL,
 PRIMARY KEY (room_code,epoch,player_id,request_id)
);
