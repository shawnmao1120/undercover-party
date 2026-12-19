PARTY WORLD V3.8.0 — 燼堡追獵 V1.0 RC1 整合測試
基準：使用者提供的 undercover-party-main (1)(1).zip
日期：2026-12-19

重要：先在本機或獨立測試分支驗證；本次沒有修改或部署正式 GitHub / Render。
若目前 GitHub 已是本次提供的 V3.8.0 基準，只需解壓 Web_Update.zip，
將解壓後的全部 11 個檔案（保留 ember-keep 子目錄）上傳至原 repository 根目錄。
不要上傳 ZIP 本身；不要用整份 Integration_Test.zip 覆蓋正式站。
如果目前 GitHub 已有後續更新，請先比較四個共用檔案，避免覆蓋更新。
整合完整包可用 Windows Start_PartyWorld.bat 啟動（Python 3 / Node.js 20+），
瀏覽 http://127.0.0.1:8765/；其他系統可在專案根目錄執行 python server.py。
本次四個既有檔案的修改：server.py、static125.py、beta.js、lobby.html。
新增 ember_bridge.py，以及獨立 ember-keep 遊戲。
大廳共 16 款（含潮汐圖騰），其餘既有遊戲原始碼與資產保留。
Ember 支援大廳入口、公開房間列表、房號加入及平台暱稱／頭像匯入。
Ember 的平台跨遊戲好友邀請、成就／戰績未整合；其遊戲內功能獨立。
測試：原 14 款 create/state/close、平台 release_check.py --smoke 皆通過。
雙瀏覽器自動化：桌面與手機 viewport、16 卡片、頭像、建立、公開房間加入、
準備、開始、重新載入及同步、離開回平台皆通過；Ember npm test 通過。
外部 Render、真實 iPhone/Android、不同實體網路多人連線仍須驗收。
