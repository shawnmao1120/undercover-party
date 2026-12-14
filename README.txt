V2.7.1：大廳依選擇遊戲、房間依伺服器回傳遊戲類型顯示獨立規則及新手範例。後端不變。

V2.6.7：頭像選單內顯示24款圖案，移除左側獨立預覽；後端不變。
V2.6.5：統一24款頭像容器及排行榜圖片顯示；保留 V2.6.4 遊戲限制與排版。
V2.6.4：修復遊戲網格；房主管理移入中央設定區；白教堂血案暫停開放（前後端），保留程式。
V2.1：上傳 server.py、index.html、questions.json 至原 GitHub 專案。房間閒置30分鐘清除；私人房需密碼；遊戲中不可離房，等待結算。

V2.2: 即時玩家名單、搜尋、公開房快速加入、站內上線通知。每5秒更新，30秒離線。無永久帳號。

V2.3: 五種主題、電競三欄版面、手機響應式版面、localStorage 主題記憶。後端及題庫沿用 V2.2。

V2.4: 阿瓦隆及遊戲規則。新增 avalon.py，需一併上傳。

V2.5：文字發言、回合紀錄、聊天。僅當前發言者可結束，超時由伺服器切換。聊天記憶體保存；管理員公告及10分鐘禁言需在 Render Environment 設定 CHAT_ADMIN_KEY（自行選擇長隨機密碼）。遊戲期間一般聊天停用；淘汰者可使用專屬頻道。公開等待房可邀請。聊天每2秒輪詢，提示音可能受瀏覽器限制。無內建語音。

V2.5.1：預設10局、休息30秒、投票30秒；伺服器超時棄權、平票限時重投、公平隨機發言、房主離線轉移、積分與稱號。自訂題庫須有足夠不重複題目。成績仍為記憶體暫存。

V2.5.2：投票進度名單、斷線標示、匿名票數及平票原因、超時棄權名單；不新增主動棄票。戰績移至右側，窄螢幕可收合。

V2.6 原創簡化推理測試版：非完整桌遊。尚未實作觀戰、音樂、小地圖、完整棋子移動、成就。

V2.6 擴充測試版：加入抽象警探棋子標記移動、難度線索、觀戰加入後端、地圖定位拖曳小地圖、結算回顧、簡易成就及合成背景音。非原版桌遊完整規則；棋子不受道路鄰接限制。未完成瀏覽器多人驗收、完整提示音及手機獨立版面。建議先測試環境部署。資料仍為記憶體暫存。

V2.6.1: 新增內嵌 SVG 城市裝飾底圖及小地圖底圖；不改變棋盤規則或座標。

V2.6.2 partial: 195 nodes; host cancel/reset/close; active departure cancels round. Reset returns to lobby, not automatic restart. Original map and full rules not implemented.

V2.6.3：原創羊皮紙棋盤（60/120/195），12款內建SVG海龜頭像。道路僅為視覺，不改變原有抽象遊戲規則。

V2.6.6：遊戲封面卡片、分類大廳、記住選擇。白教堂血案仍鎖定。

V2.6.8：大廳右側線上玩家、浮動六欄頭像選單；伺服器未修改。

V2.7.0：海龜湯取代白教堂血案。內建12題，支援自訂題目。

V2.8.0：阿瓦隆規則型電腦玩家，房主可加入或補足5人，最多10人。難度四檔（簡單與其他檔目前有不同策略，普通／困難／專家共用策略）。電腦只使用自身視角，無付費API。誰是臥底及海龜湯暫不支援；無斷線託管。更新所有檔案。

V2.8.1: 阿瓦隆內嵌原創 SVG 角色及城堡插畫、任務圖示、圓桌樣式及淡入動畫。非真人寫實圖。遊戲引擎不變。

V2.8.2：阿瓦隆依伺服器授權的玩家 ID 顯示秘密辨識標記，包含圓桌、排行榜、組隊、投票及刺殺。電腦同樣使用 ID。需更新 index.html、avalon.py、bots.py。

V2.8.3：全寬房間、任務隊伍高亮與本人提醒、任務成員歷史、角色圖鑑及依人數配置預覽。基本模式仍包含派西維爾。更新全部檔案。

V2.8.4：阿瓦隆單畫面、派遣表決歷史及否決盾牌。

V2.8.5: adaptive larger Avalon cards, full-card selection and compact viewport layout.

V2.8.6：八張原創油畫風角色圖內嵌 WebP，點擊放大；派遣及任務盾牌美化。

V2.8.7：藍斯洛特與湖中女神獨立開關。自訂命運牌三張（一張交換、兩張維持），第三至五輪開始前抽取；兩位藍斯洛特不在其他角色的秘密辨識名單。完整模式取代莫德雷德及一名忠臣。湖中女神於第二至四輪結束後、命運牌前查驗；結果僅查驗者可見。

V2.9.0: 新大廳、三款向量封面、60款向量頭像與8款外框。需同時更新 index.html 與 server.py。

V2.9.1：三款內嵌 WebP 封面，新增 localbots.py（必須一併部署）。臥底描述庫目前僅六個詞語有專屬提示，其餘使用通用描述。海龜湯主持採關鍵字判斷，可能誤判；推理電腦使用通用問題，非完整推理 AI。四難度尚未完整差異化。海龜湯自訂題仍由真人主持。保留原有遊戲引擎。

V3.0.0 preview: 5 new local board games (human on same device or basic bot), original WebP covers, lobby layout and leave cleanup, 1928 unique word pairs and 349 additional clue entries. Not a full release: no online chess rooms/spectators, no full chess special rules (castling/en passant/underpromotion), no full Xiangqi repetition or Gomoku forbidden moves, Go area scoring without dead-stone agreement, no replay/theme/audio. Difficulty levels 1–3 use similar heuristics. Browser DOM smoke test with mocked network passed board initialization and Gomoku win; live browser HTTP blocked by environment. Deploy all files together, including chess.js and clues.json. Existing server start command unchanged.

V3.0.1：修正棋盤寬度與列高，手機自適應，圍棋以外隱藏尺寸選單。仍為預覽版，其他功能限制不變。

V3.0.2: 棋盤 CSS 材質、SVG 西洋棋、五種主題、落子及翻棋動畫、合成音效、最後一手。原有規則限制不變。

V3.0.3-alpha1: 真人連線開發預覽。基本伺服器棋規、房號加入、觀戰、悔棋和棋申請。尚未完成計時、重連寬限、完整特殊規則、瀏覽器連線驗證及動畫。請勿取代正式站。

V3.0.3 Alpha 2: server clocks, 60-second disconnect adjudication, online status and move animation. HTTP and rule smoke tests only.

Alpha 3: chess lobby lists, ready, public invitations, room chat, swap and rematch. Browser localhost blocked; HTTP test unavailable; module tests only. Private invitations require manual password.

V3.0.3 Alpha 4（部分規則更新，非正式版）
新增本機與伺服器西洋棋王車易位、吃過路兵；象棋三次重複局面暫判和棋（非正式長將長捉規則）。拒絕無歷史悔棋及非布林同意；線上非當前玩家不能送出落子。尚未完成禁手、死子確認、升變選擇、完整和棋規則、連線整合複測。執行 python test_alpha4.py 可重現基本伺服器規則測試。

Alpha 4.1 partial: chess insufficient material on local/server; Reversi skip/end regression tests. Other requested rules pending.

Alpha 4.2: 西洋棋自選升變、75回合自動和棋初步實作。其餘特殊規則未完成；未驗證瀏覽器及75回合案例。

Alpha 4.3: room list stable across unchanged polling; join feedback, nickname focus, chess script cache bust, no-store headers. Mobile device testing pending.

Alpha 4.4: chess lobby hides gallery, scrolls to room controls, explicit return button.

Alpha 4.5: 五款棋類共用雙方準備卡、準備進度及開局按鈕狀態。

Alpha 4.6: five chess room readiness cards, waiting board hidden, version/cache update. Browser rendering tested with simulated room states, not live multiplayer.

Alpha 4.7: 對戰雙側玩家卡、獨立計時、回合高亮、低時間提醒、走棋紀錄及申請確認。瀏覽器測試採模擬房間。

Alpha 4.8: compact viewport board, fullscreen, online result overlay, skip/review/rematch. Browser tests use simulated room data.

Alpha 4.8.1：修正棋類專屬大廳左側首頁按鈕，返回八款遊戲封面；若有房間連線先確認離房。

Alpha 4.8.2：大廳封面縮小，個人中心置頂，編輯視窗。棋類戰績僅本頁工作階段已取得的房間資料，非永久帳號戰績。

V3.1.1 排位競技測試版
新增 ranked.py、test_ranked.py，請更新全部檔案。啟動方式仍為 python server.py。
SQLite 預設 ranked.sqlite3；Render 免費服務的本機檔案不保證跨部署保存。正式使用須設定 RANK_DB 為持久磁碟上的完整路徑，例如 /var/data/ranked.sqlite3，並定期備份。未配置前不要當作永久正式排位。
排位帳號獨立於休閒暱稱，密碼至少8字，伺服器雜湊儲存。五款獨立積分，銅銀金白金各100，鑽石200，璀璨無上限。勝25、敗20、逃離35、和0，三連勝+5、五連勝起+10。每日同一對手最多3場計分配對，不能指定好友或悔棋。配對固定10分鐘，圍棋9路。排位結束返回大廳重新配對。此為基礎防刷分，不能防止多帳號作弊。尚未完成正式跨裝置驗收、帳號復原、完整防暴力登入及全站徽章同步。

V3.1.1: 60款本地圖示合成頭像，保留原ID及8款外框。素材使用 Noto Color Emoji (Apache 2.0)，搭配漸層及陰影。

V3.1.2: 修正排位視窗 HTML 結束標籤。
