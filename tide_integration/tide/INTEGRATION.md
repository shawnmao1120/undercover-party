# 潮汐圖騰 V1.1 Final 整合說明

這是獨立發布包。正式大廳、帳號服務和其他遊戲都沒有改動。

## 本機檢查

安裝 Node.js 20 或更新版，解壓後執行 `node start_lobby.js`。開啟 http://127.0.0.1:3091/ ，以一般及無痕視窗測試兩位玩家。用完按 Ctrl+C。單獨雙擊 index.html 可進入單機練習。

## Node HTTP 測試站接入

1. 把整個套件放在網站靜態目錄以外。獨立啟動 `node server.js`。預設 PORT 為 3090，TIDE_DATA_DIR 指向遊戲專用的可寫目錄。不要讓網站直接提供此目錄下載。
2. 同主機的測試站可在原本的請求處理器前面調用 mount-tide.js。先讓模組取得原始請求串流，再執行其他路由或 JSON 解析。只有已匹配的請求會返回 true。下方的 handleExistingRequest 代表既有處理器。preview.js 提供可執行的接入範例。
3. 對外使用同一來源，設定 TIDE_PORT 指向遊戲服務的 PORT。此版用單一遊戲程序維持房間狀態，多程序不共用記憶體。平台若使用容器或多台主機，需另行配置網路及持久儲存。

```js
const mountTide = require('./Tide_Totems_V1.1_Final/mount-tide.js')
function handleRequest(req, res) {
  if (mountTide(req, res)) return
  handleExistingRequest(req, res)
}
```

## 平台按鈕與資料

| 功能 | 同來源路徑或欄位 |
|---|---|
| 遊戲主畫面 | /party-world/tide/?preview=1 |
| 開房設定 | /party-world/tide/?preview=1&create=1 |
| 公開房間 | /party-world/tide/?preview=1&table= 加上 hub 清單中的 id |
| 邀請入座 | /party-world/tide/?preview=1&room= 加上六碼房號 |
| 返回大廳 | / |
| 大廳狀態與公開桌 | GET /party-world/tide/hub |
| 既有相容介面 | GET /party-world/tide/status 與 /party-world/tide/rooms |
| 遊戲通訊 | POST /party-world/tide/api |
| 頭像 | GET /party-world/tide/faces/0.webp 至 119.webp |

清單先讀取 hub。保留 ETag 供下次 If-None-Match 使用，收到 304 就保留已有清單。若資料已遺失，請不帶標籤重新查詢。邀請制房間不會列在清單內。公開桌的 id 與私人接手碼不同。

同來源可讀取 localStorage 的 partyName 及 partyAvatar。測試大廳會優先使用 sessionStorage 的 tide:preview:profile，內容為 name 和 avatar。頭像格式如 a21f5。暱稱 1 至 5 字。這些欄位只提供顯示資料，沒有正式帳號登入功能。

## 驗收與撤回

執行 node test-release.js、node test-release.js --load、node test-release.js --soak 與 node test-duration.js。詳情見 VALIDATION.txt。切換版本前先讓對局結束並保存資料目錄副本。要撤回測試接入，移除入口與 mountTide 呼叫，關閉此遊戲程序即可。不需要改動其他遊戲的路徑。

完整的備份與回退流程見 ROLLBACK.md。範例使用資料夾名稱 Tide_Totems_V1.1_Final，請依解壓位置調整引用路徑。校驗清單用來檢查檔案是否缺漏或變動，清單本身不在核對範圍。
