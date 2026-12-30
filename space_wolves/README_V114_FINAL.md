# 太空狼人殺 V1.0.14 Final｜正式服整合候選版（未部署）

- 正式服基底：`cb9c5026758177a12fa3aef496b4fadc4fa7b50a`；已驗收測試服 RC1：`4c6a02cbafb30d7bfddc5e0262d454a235236ff9`。候選分支 `spacewolves-v114-final-integration`，不得直接覆蓋正式服 main 或部署前未複核的其他改動。
- 保留原玩法、等待室方格及多人 AI 移動修正；前端標示 V1.0.14 Final、API 回報 1.0.14。更新遊戲專屬 JS 快取版本及 package 版本。
- 三方合併大廳（零衝突），只新增太空狼人殺房間的分流。正式服原有遊戲的 data/keys 定義、深海尋寶卡片與入口，及其他遊戲房間資料合併行為均已回歸檢查。
- 封面與原正式服相同：`/pwmedia376/ddba3d7713f7fdc748f234d2cf6838e71fe6c101fcbbc035dfe9003128c9ab8c.webp`，objectPosition 保持 50% 40%。新版註冊卡片直接使用此原圖；不修改/新增/覆蓋封面圖片檔案。
- 既有資料遷移 0013 為遊戲專屬新增 metadata 表及 avatar 欄位，不重建/清空資料庫。使用舊 V1.0.13 引擎建立的獨立 SQLite 測試資料庫已驗證房號、玩家名稱、ID、憑證可於遷移後保留。沒有存取或修改正式服玩家資料。
- 本機驗收（Node 24）：`node tests/lobby-alpha1.mjs`、`node tests/rc1-acceptance.mjs`（space_wolves 內）；完整雙玩家回合、勝敗、私房、AI 去重、容量、重連、房主轉移和回房均通過。另檢查大廳 inline JS、network.js、bundle、Python bridge 語法，並確認 bundle 內資源和獨立檔案一致。
- RC1 已在隔離測試服執行多人開局及 AI 座標同步實測。Final 尚未於正式服執行；真人跨裝置、手機實際 UI 與長時間對局仍待正式驗收。
- 發布前：重新比對當時正式服 main，確認新封面及其他遊戲原始碼仍維持；確認既有資料保存與備份，僅在使用者明確授權後合併並部署。不得因本地 SQLite 測試而宣稱 Render 正式部署必定保留所有資料。
