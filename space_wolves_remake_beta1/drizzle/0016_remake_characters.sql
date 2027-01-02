-- New rooms use fixed original characters; existing rooms and their saved looks are not rewritten.
ALTER TABLE sw_rooms ADD COLUMN character_mode INTEGER NOT NULL DEFAULT 0 CHECK(character_mode IN (0,1));
ALTER TABLE sw_players ADD COLUMN character_id INTEGER CHECK(character_id BETWEEN 0 AND 14);
CREATE UNIQUE INDEX sw_character_unique ON sw_players(room_code,character_id) WHERE character_id IS NOT NULL;
CREATE TABLE sw_character_catalog (
 id INTEGER PRIMARY KEY CHECK(id BETWEEN 0 AND 14),
 name TEXT NOT NULL, title TEXT NOT NULL, color TEXT NOT NULL UNIQUE,
 outfit TEXT NOT NULL, look TEXT NOT NULL
);
INSERT INTO sw_character_catalog VALUES
 (0,'星海青','經典頭盔','#54c8df','classic','00000000'),
 (1,'珊瑚粉','月兔耳朵','#f78db5','bunny','13151111'),
 (2,'蜂蜜金','小熊頭盔','#f5c462','bear','26242222'),
 (3,'薄荷綠','星貓耳朵','#8ce0b0','cat','31333333'),
 (4,'晨霧紫','星星天線','#b0a2fb','star','44420440'),
 (5,'夕陽橘','星球皇冠','#ff9878','crown','57511051'),
 (6,'冰霜銀','綠芽探險家','#e6eef6','sprout','62002102'),
 (7,'天空藍','彗星護目鏡','#71a7f4','comet','75153213'),
 (8,'赤焰紅','緊急救援套裝','#d23f47','classic','30210331'),
 (9,'深海藍','深空飛行套裝','#244a9b','comet','25101453'),
 (10,'古銅棕','重裝探勘套裝','#98602f','bear','11331342'),
 (11,'森林綠','植生科研套裝','#237d53','sprout','57021121'),
 (12,'星夜紫','星象觀測套裝','#78429f','star','66320413'),
 (13,'石墨黑','星艦防護套裝','#3b4354','classic','74030043'),
 (14,'螢光黃綠','危機維修套裝','#a6be35','cat','43552412');
-- The fixed appearance is authoritative, even if an old client sends a custom look.
CREATE TRIGGER sw_character_apply AFTER UPDATE OF character_id ON sw_players
 WHEN NEW.character_id IS NOT NULL
 BEGIN
 UPDATE sw_players SET
 color=(SELECT color FROM sw_character_catalog WHERE id=NEW.character_id),
 outfit=(SELECT outfit FROM sw_character_catalog WHERE id=NEW.character_id),
 appearance_style=(SELECT look FROM sw_character_catalog WHERE id=NEW.character_id)
 WHERE id=NEW.id;
 END;
-- Runs once per insert, including all bots in an atomic multi-seat fill.
CREATE TRIGGER sw_character_allocate AFTER INSERT ON sw_players
 WHEN (SELECT character_mode FROM sw_rooms WHERE code=NEW.room_code)=1
 BEGIN
 UPDATE sw_players SET character_id=(SELECT c.id FROM sw_character_catalog c
 WHERE NOT EXISTS(SELECT 1 FROM sw_players p WHERE p.room_code=NEW.room_code AND p.character_id=c.id)
 ORDER BY c.id LIMIT 1) WHERE id=NEW.id;
 SELECT CASE WHEN (SELECT character_id FROM sw_players WHERE id=NEW.id) IS NULL
 THEN RAISE(ABORT,'No available original character') END;
 END;
