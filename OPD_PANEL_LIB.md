# OpdPanel_Lib.ahk 使用說明

`OpdPanel_Lib.ahk` 是供 AHK v1.1 腳本（如 `SOAPWideAI.ahk`、`SOAPWide.ahk`）共用的 OPD 看板串接函式庫，無 GUI 相依。

> [!IMPORTANT]
> `OpdPanel_Lib.ahk` 與 `SOAPWideAI.ahk` 皆為 **Big5 / CP950** 編碼（無 BOM、CRLF）。編輯時請務必保留 CP950 編碼，避免中文常數與訊息變成亂碼。

---

## 1. 引入與設定

```ahk
#Include %A_ScriptDir%\OpdPanel_Lib.ahk
```

設定讀取自 `Preference.ini` 的 `[OPD_Panel]` 區段（首次缺 `DOCTOR_PIN` 會自動跳出 `InputBox` 並寫入記憶）：

```ini
[OPD_Panel]
GAS_URL=https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec
DOCTOR_PIN=<看板密碼>
```

---

## 2. 函式速查

### 讀取與查詢
| 函式 | 說明 |
| :--- | :--- |
| `OpdGetPatientAllFields(visitNoOrName, preferFirstVisit := "")` | 一次抓今日資料、比對個案並回傳格式化後的完整物件。`preferFirstVisit` 可為 `true`（優先初診）、`false`（優先複診）或省略。 |
| `OpdFetchTodayRecords(gasUrl, pin)` | 呼叫 GAS `getRecords` 取得今日全部紀錄。回傳 `{ ok, records }` 或 `{ ok: false, error }`。 |
| `OpdFindRecordByPatient(records, queryText, preferFirstVisit := "", expectedName := "")` | 以看診號（純數字或 `X號`）或姓名比對最佳紀錄；`expectedName` 相符加權最高，未結案優於已看診。 |

### 狀態回報（寫入看板）
皆呼叫 GAS `transitionStatus` 端點，並透過 `ADODB.Stream` 轉為**無 BOM 的 UTF-8 bytes** 送出，確保 AHK v1.1 ANSI/Big5 中文狀態值不會亂碼。

| 函式 | 說明 |
| :--- | :--- |
| `OpdSetStatus(recordIdOrObj, targetStatus, autoFinishOther := true)` | 更新狀態。`recordIdOrObj` 可傳 `rec.id` 字串，或直接傳 `data` / `data.rec` / `OpdLastRec` 物件。 |
| `OpdStartConsult(recordIdOrObj, autoFinishOther := true)` | 快捷：切換為 `看診中`（預設會自動將上一位 `看診中` 個案結案）。 |
| `OpdMarkDone(recordIdOrObj)` | 快捷：切換為 `已看診`（`autoFinishOther := false`，不影響其他看診中個案）。 |

常用 `targetStatus` 值：
`待看診`、`初診已問完`、`測驗／問卷中`、`測驗完成待看`、`看診中`、`已看診`

### 格式化與工具
| 函式 | 說明 |
| :--- | :--- |
| `OpdFormatFollowupSummary(rec)` | 組裝複診 HIS 病歷摘要（含民國日期、Big5 ≤ 500 bytes 截斷、優先採用 `[HIS濃縮]`）。 |
| `OpdParseSmdf(raw)` | 解析初診 SMDF，回傳 `{ S, M, D, F, O1, O2 }`。 |
| `OpdParseDualTherapyNote(raw)` | 解析雙軌心理治療紀錄，回傳 `{ supportive, reEducative, single }`。 |
| `OpdFormatRecommendedText(rec)` | 組裝 `民國年月日-已推薦衛教文章：...`（無推薦回傳 `""`）。 |
| `OpdProp(obj, key, fallback := "")` | 安全讀取 JSON/COM 物件屬性。 |
| `OpdHttpPostJson(gasUrl, payload)` | 以無 BOM UTF-8 bytes 送出 POST JSON 並解析回傳 JSON。 |
| `OpdJsonEscape(str)` | 跳脫 `\`、`"`、`\r`、`\n`、`\t`。 |
| `OpdTruncateBig5(str, maxBytes)` | 依 Big5 位元組上限安全截斷（不切半個中文字）。 |
| `OpdGetRocDateStr(dateStr)` | 將 `yyyy-MM-dd` 轉為民國年月日（如 `1151222`）。 |

---

## 3. `OpdGetPatientAllFields()` 回傳結構

```ahk
data.ok                   ; true / false
data.error                ; 失敗時之錯誤訊息
data.id                   ; 個案系統 ID（等同 OpdProp(data.rec, "id")）
data.status               ; 目前看板狀態（等同 OpdProp(data.rec, "status")）
data.rec                  ; 原始紀錄物件
data.summary              ; 複診病歷摘要 (Big5 <= 500B)
data.smdf                 ; 初診 SMDF (.S / .M / .D / .F / .O1 / .O2)
data.therapy              ; 心理治療 (.supportive / .reEducative / .single)
data.recommended          ; 已推薦衛教文章 (無推薦為 "")
data.recommendedText      ; 同 data.recommended（別名）
```

> 若僅需心理治療「相關內容記載：」正文：
> ```ahk
> if (RegExMatch(data.therapy.reEducative, "s)相關內容記載：\s*(.*)$", m))
>     contentOnly := Trim(m1)
> ```

---

## 4. `SOAPWideAI.ahk` 串接範例

### 抓資料時重置燈號與暫存物件
`Button抓資料:` 每次開始前清空 `OpdLastQuery` / `OpdLastRec` 並將 `PsychEduLamp` 歸零成灰燈，避免查無資料或提前 `Return` 時殘留上一位的綠燈與 `id`：

```ahk
Button抓資料:
	OpdLastQuery := ""
	OpdLastRec := ""
	Gui, Font, cGray
	GuiControl, Font, PsychEduLamp
	Gui, Font, cBlack
	; ... 抓取與比對成功後 ...
	OpdLastQuery := OpdQueryText
	OpdLastRec := rec
```

### 接「開始看診／看診結束」按鈕（免重抓 API）
因為 `OpdLastRec` 本身就帶有 `id`，可直接傳入，不需要再打一次 `getRecords`：

```ahk
Button開始看診:
	if (!IsObject(OpdLastRec)) {
		MsgBox, 48, 提示, 請先按「抓資料」取得目前個案。
		Return
	}
	res := OpdStartConsult(OpdLastRec)
	if (!res.ok) {
		MsgBox, 48, 看板狀態更新失敗, % res.error
		Return
	}
	; 可選：同步更新本地快取狀態
	; OpdLastRec.status := "看診中"
Return

Button結束看診:
	if (!IsObject(OpdLastRec)) {
		MsgBox, 48, 提示, 請先按「抓資料」取得目前個案。
		Return
	}
	res := OpdMarkDone(OpdLastRec)
	if (!res.ok) {
		MsgBox, 48, 看板狀態更新失敗, % res.error
		Return
	}
Return
```

---

## 5. 注意事項

- 密碼驗證失敗（錯誤訊息含 `密碼`）時，函式會自動清除 `Preference.ini` 的 `DOCTOR_PIN`，下次呼叫會重新詢問。
- `OpdStartConsult` 預設 `autoFinishOther := true`，呼叫時會由 GAS 後端自動把上一位仍處於 `看診中` 的個案結案並計算看診時間；若只想單獨改狀態不影響別人，傳入 `OpdStartConsult(OpdLastRec, false)`。
- 寫入 `OpdPanel_Lib.ahk` 之 JSON 回應仍會回傳最新 `records`，可供未來需要刷新本地清單時使用（`res.records`）。
