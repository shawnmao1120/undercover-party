CREATE TABLE sw_lobby_meta (
 code TEXT PRIMARY KEY NOT NULL REFERENCES sw_rooms(code) ON DELETE CASCADE,
 id TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
 password_salt TEXT, password_hash TEXT, avatar TEXT
);
ALTER TABLE sw_players ADD COLUMN platform_avatar TEXT;
