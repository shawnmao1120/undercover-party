# V1.0.10 本機測試結果（非真人）

- npm test：23 組 JavaScript 測試全部通過（21 組既有 + 2 組新增），其中含 V1.0.9 20 場模擬、既有各版本測試及本次 45 場三方案對照。
- Python bridge：5/5 通過；3 房 45 個模擬 HTTP 客戶端、225 次同步本機 p95 134 ms，15 席 60 次同步 p95 64 ms，持久化回執與引擎重啟。
- 新增多人權威測試：4/7/10/12/15 席試驗 preset 實際開始、角色數、非房主拒絕、15 秒開場、實際暗殺冷卻、結算統計、返回重置。
- 新增 AI：全部 12 種席位 preset，實際暗殺冷卻，主觀回饋白名單，不填時不附加、同局保留／新局清除、匿名資料。
- 客戶端 VM 測試實際 frontend JS 與 Worker 同步、房主按鈕、非房主不顯示、剪貼簿允許/拒絕、頁面休眠恢復及不接受任意文字。
- 嘗試以本機 Chromium 做 1280×800 及 390×844 的實際 DOM 排版測試，但環境缺少 Chromium 執行檔，未能執行；實機檢視待補。

## 固定種子 AI 模擬比較
正常難度，4、7、10、12、15 人各 3 場（seed 11、29、57），每種配置 15 場、合計 45 場。真人席位由 AI 控制，最多 720 虛擬秒，所有局完成。

|配置|船員勝|狼人勝|未完|局長中位數(秒)|首次暗殺中位數(秒)|暗殺合計|
|---|---:|---:|---:|---:|---:|---:|
|原依人數調整|8|7|0|157|19|58|
|探索友善|13|2|0|195|19|47|
|實戰試驗|9|6|0|205|18|53|

實戰試驗船員 60%、狼人 40%，較探索友善的 86.7% 船員勝率接近 50%，但原設定 53.3%/46.7% 更接近；不代表真人結果。試驗模式 7 人三局均狼人勝，10 與 15 人三局皆船員勝；樣本過小，不宜定為預設，應按席位補測。首次暗殺不必然延後。

## 各局原始摘要
```json
[
  {
    "n": 4,
    "seed": 11,
    "tempo": "scaled",
    "wolves": 1,
    "winner": "wolf",
    "seconds": 112,
    "kills": 1,
    "firstKill": 58
  },
  {
    "n": 4,
    "seed": 11,
    "tempo": "explore",
    "wolves": 1,
    "winner": "wolf",
    "seconds": 125,
    "kills": 1,
    "firstKill": 58
  },
  {
    "n": 4,
    "seed": 11,
    "tempo": "trial",
    "wolves": 1,
    "winner": "wolf",
    "seconds": 135,
    "kills": 1,
    "firstKill": 58
  },
  {
    "n": 4,
    "seed": 29,
    "tempo": "scaled",
    "wolves": 1,
    "winner": "wolf",
    "seconds": 46,
    "kills": 1,
    "firstKill": 23
  },
  {
    "n": 4,
    "seed": 29,
    "tempo": "explore",
    "wolves": 1,
    "winner": "wolf",
    "seconds": 59,
    "kills": 1,
    "firstKill": 23
  },
  {
    "n": 4,
    "seed": 29,
    "tempo": "trial",
    "wolves": 1,
    "winner": "wolf",
    "seconds": 69,
    "kills": 1,
    "firstKill": 23
  },
  {
    "n": 4,
    "seed": 57,
    "tempo": "scaled",
    "wolves": 1,
    "winner": "crew",
    "seconds": 93,
    "kills": 1,
    "firstKill": 58
  },
  {
    "n": 4,
    "seed": 57,
    "tempo": "explore",
    "wolves": 1,
    "winner": "crew",
    "seconds": 93,
    "kills": 1,
    "firstKill": 58
  },
  {
    "n": 4,
    "seed": 57,
    "tempo": "trial",
    "wolves": 1,
    "winner": "crew",
    "seconds": 93,
    "kills": 1,
    "firstKill": 58
  },
  {
    "n": 7,
    "seed": 11,
    "tempo": "scaled",
    "wolves": 2,
    "winner": "crew",
    "seconds": 176,
    "kills": 2,
    "firstKill": 19
  },
  {
    "n": 7,
    "seed": 11,
    "tempo": "explore",
    "wolves": 1,
    "winner": "crew",
    "seconds": 149,
    "kills": 3,
    "firstKill": 50
  },
  {
    "n": 7,
    "seed": 11,
    "tempo": "trial",
    "wolves": 2,
    "winner": "wolf",
    "seconds": 209,
    "kills": 3,
    "firstKill": 19
  },
  {
    "n": 7,
    "seed": 29,
    "tempo": "scaled",
    "wolves": 2,
    "winner": "wolf",
    "seconds": 83,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 7,
    "seed": 29,
    "tempo": "explore",
    "wolves": 1,
    "winner": "crew",
    "seconds": 165,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 7,
    "seed": 29,
    "tempo": "trial",
    "wolves": 2,
    "winner": "wolf",
    "seconds": 103,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 7,
    "seed": 57,
    "tempo": "scaled",
    "wolves": 2,
    "winner": "wolf",
    "seconds": 47,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 7,
    "seed": 57,
    "tempo": "explore",
    "wolves": 1,
    "winner": "crew",
    "seconds": 227,
    "kills": 2,
    "firstKill": 15
  },
  {
    "n": 7,
    "seed": 57,
    "tempo": "trial",
    "wolves": 2,
    "winner": "wolf",
    "seconds": 109,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 10,
    "seed": 11,
    "tempo": "scaled",
    "wolves": 2,
    "winner": "crew",
    "seconds": 157,
    "kills": 4,
    "firstKill": 19
  },
  {
    "n": 10,
    "seed": 11,
    "tempo": "explore",
    "wolves": 2,
    "winner": "crew",
    "seconds": 195,
    "kills": 4,
    "firstKill": 19
  },
  {
    "n": 10,
    "seed": 11,
    "tempo": "trial",
    "wolves": 2,
    "winner": "crew",
    "seconds": 195,
    "kills": 4,
    "firstKill": 19
  },
  {
    "n": 10,
    "seed": 29,
    "tempo": "scaled",
    "wolves": 2,
    "winner": "crew",
    "seconds": 148,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 10,
    "seed": 29,
    "tempo": "explore",
    "wolves": 2,
    "winner": "crew",
    "seconds": 168,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 10,
    "seed": 29,
    "tempo": "trial",
    "wolves": 2,
    "winner": "crew",
    "seconds": 167,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 10,
    "seed": 57,
    "tempo": "scaled",
    "wolves": 2,
    "winner": "crew",
    "seconds": 168,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 10,
    "seed": 57,
    "tempo": "explore",
    "wolves": 2,
    "winner": "crew",
    "seconds": 205,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 10,
    "seed": 57,
    "tempo": "trial",
    "wolves": 2,
    "winner": "crew",
    "seconds": 205,
    "kills": 3,
    "firstKill": 15
  },
  {
    "n": 12,
    "seed": 11,
    "tempo": "scaled",
    "wolves": 3,
    "winner": "crew",
    "seconds": 165,
    "kills": 4,
    "firstKill": 15
  },
  {
    "n": 12,
    "seed": 11,
    "tempo": "explore",
    "wolves": 2,
    "winner": "crew",
    "seconds": 348,
    "kills": 5,
    "firstKill": 31
  },
  {
    "n": 12,
    "seed": 11,
    "tempo": "trial",
    "wolves": 3,
    "winner": "crew",
    "seconds": 228,
    "kills": 4,
    "firstKill": 15
  },
  {
    "n": 12,
    "seed": 29,
    "tempo": "scaled",
    "wolves": 3,
    "winner": "wolf",
    "seconds": 184,
    "kills": 6,
    "firstKill": 22
  },
  {
    "n": 12,
    "seed": 29,
    "tempo": "explore",
    "wolves": 2,
    "winner": "crew",
    "seconds": 219,
    "kills": 3,
    "firstKill": 19
  },
  {
    "n": 12,
    "seed": 29,
    "tempo": "trial",
    "wolves": 3,
    "winner": "wolf",
    "seconds": 288,
    "kills": 6,
    "firstKill": 22
  },
  {
    "n": 12,
    "seed": 57,
    "tempo": "scaled",
    "wolves": 3,
    "winner": "crew",
    "seconds": 291,
    "kills": 6,
    "firstKill": 16
  },
  {
    "n": 12,
    "seed": 57,
    "tempo": "explore",
    "wolves": 2,
    "winner": "crew",
    "seconds": 163,
    "kills": 2,
    "firstKill": 16
  },
  {
    "n": 12,
    "seed": 57,
    "tempo": "trial",
    "wolves": 3,
    "winner": "crew",
    "seconds": 315,
    "kills": 5,
    "firstKill": 16
  },
  {
    "n": 15,
    "seed": 11,
    "tempo": "scaled",
    "wolves": 4,
    "winner": "wolf",
    "seconds": 128,
    "kills": 7,
    "firstKill": 30
  },
  {
    "n": 15,
    "seed": 11,
    "tempo": "explore",
    "wolves": 3,
    "winner": "crew",
    "seconds": 292,
    "kills": 8,
    "firstKill": 20
  },
  {
    "n": 15,
    "seed": 11,
    "tempo": "trial",
    "wolves": 3,
    "winner": "crew",
    "seconds": 292,
    "kills": 8,
    "firstKill": 20
  },
  {
    "n": 15,
    "seed": 29,
    "tempo": "scaled",
    "wolves": 4,
    "winner": "wolf",
    "seconds": 161,
    "kills": 7,
    "firstKill": 30
  },
  {
    "n": 15,
    "seed": 29,
    "tempo": "explore",
    "wolves": 3,
    "winner": "crew",
    "seconds": 275,
    "kills": 4,
    "firstKill": 18
  },
  {
    "n": 15,
    "seed": 29,
    "tempo": "trial",
    "wolves": 3,
    "winner": "crew",
    "seconds": 275,
    "kills": 4,
    "firstKill": 18
  },
  {
    "n": 15,
    "seed": 57,
    "tempo": "scaled",
    "wolves": 4,
    "winner": "crew",
    "seconds": 203,
    "kills": 7,
    "firstKill": 30
  },
  {
    "n": 15,
    "seed": 57,
    "tempo": "explore",
    "wolves": 3,
    "winner": "crew",
    "seconds": 312,
    "kills": 4,
    "firstKill": 16
  },
  {
    "n": 15,
    "seed": 57,
    "tempo": "trial",
    "wolves": 3,
    "winner": "crew",
    "seconds": 312,
    "kills": 4,
    "firstKill": 16
  }
]
```
