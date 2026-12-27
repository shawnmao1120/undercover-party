# V1.0.9 本機測試結果（非真人）

- 最終 npm test：21 組 JavaScript 測試全部通過（含原 19 組及新增 2 組）。
- Python bridge：5/5 通過；3 房 45 個模擬 HTTP 客戶端、225 次同步本機 p95 80ms。另有 15 席 60 次同步、持久化回執與重啟。
- 額外跨版測試：以實際 V1.0.8 Worker 建立、開啟 4 席對局，執行 V1.0.9 migration 後以原憑證同步，座位／角色／epoch 保留，未知開局時間為 0。
- 新增多人權威測試：4/7/10/12/15 席設定實際開始、角色數、非房主拒絕、開局冷卻、匿名統計、舊時間未知、返回重置。
- 新增 AI：4–15 席全部 preset 值、實際冷卻、經典及舊縮放相容、優先分流、介面選項及匿名摘要。

## 固定種子 AI 模擬
正常難度、每種設定 10 局（4、7、10、12、15 各兩局，seed 11、29）。真人席位由 AI 自動操作，進行最多 720 虛擬秒。這不是統計上可靠的真人勝率。

|設定|船員勝|狼人勝|未完|局長中位數(秒)|首次暗殺中位數(秒)|暗殺合計|
|---|---:|---:|---:|---:|---:|---:|
|原依人數調整|4|6|0|152.5|20.5|38|
|探索友善|8|2|0|181.5|19.5|35|

探索友善在這批樣本呈現船員優勢，四人局仍是狼人勝（每模式僅兩局）；首次暗殺沒有必然延後。應維持選用，不宣稱達到五五波。實際真人與手機、Render 網路待測。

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
  }
]
```
