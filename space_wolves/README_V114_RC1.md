# V1.0.14 RC1｜測試服候選版
- 以已驗收的 Alpha 1 等待室座位格及多人 AI 顯示修正版為基準；RC1 不新增玩法，不修改其他遊戲，也未部署正式服。
- 真 SQLite 回歸：`node tests/lobby-alpha1.mjs`、`node tests/rc1-acceptance.mjs`（space_wolves 目錄）；完整雙人對局、移動同步、準備、暗殺冷卻、勝敗、回房、AI 去重、容量權限、斷線重連、房主轉移、清房。
- 測試服 API 實測：公開房建立與加入、私人密碼、AI 去重、多真人與 AI 開局、AI 座標更新、測試房清理。首次 live 開局因 API 測試間隔過長未滿足就緒條件；維持心跳後通過。真人跨裝置及長局、實際手機畫面仍待驗收。
- 正式版遷移本機驗證：以 V1.0.13 引擎建立的既有房及玩家憑證，可在套用 0013 additive migration 後續連，不重建資料庫。
- 正式服整合必須以當時正式服最新提交為基底，只合併自測試服 807f464d608953f0c85c314d71563f4fb0eaa728 之後的 Space Wolves 差異；不得整包覆蓋。已以正式服 cb9c5026758177a12fa3aef496b4fadc4fa7b50a 試合併大廳，舊卡片及其他遊戲 metadata 保持不變。
- 正式服現有太空狼人殺封面 `/pwmedia376/ddba3d7713f7fdc748f234d2cf6838e71fe6c101fcbbc035dfe9003128c9ab8c.webp` 已驗證 HTTP 200、WebP 及 SHA-256。正式服新增註冊的遊戲資料必須使用這個現有 art，objectPosition 保留 50% 40%；原封面資產不替換。若正式服封面另有更新，以屆時最新資產為準。