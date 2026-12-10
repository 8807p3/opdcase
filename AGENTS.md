# 開發與跨機協作規範（AGENTS.md）

本文件為 `OPD_patient_pannel`（兒青門診 看診前調查表 ＆ 診間即時看板）之跨機協作與開發準則。每次在新電腦開新對話時，請先遵守以下規範。

---

## 1. 跨機防呆鐵則（避免覆蓋網頁端或遠端修改）

1. **開工前必先同步**：
   - 前端與主專案：先執行 `git pull` 確認與 GitHub `main` 一致（避免 OneDrive 尚未同步完即編輯）。
   - 任何 GAS 專案（含主 GAS 與外部表單 GAS）：**修改或推送前，必須先從雲端 `clasp.cmd pull` 或重新 `clasp.cmd clone` 至暫存資料夾確認最新版本**，嚴禁直接拿本機舊檔 `clasp.cmd push -f` 覆蓋網頁編輯器內容。
2. **收工 SOP**：
   - 修改 JS 後執行 `node --check <檔案>` 確認無語法錯誤。
   - 若修改 `assets/doctor.js` 或 `assets/app.js`，記得同步遞增 `doctor.html` / `index.html` 的 `?v=` 快取版本號。
   - 提交並推送至 GitHub（`git add ... && git commit && git push`），重大或當日收尾異動補記於 `WORKLOG.md`。

---

## 2. GAS 專案對照表與部署方式（Windows 請用 `clasp.cmd`）

### A. 主系統後端（位於本專案 `gas/`）
- **Deployment ID**：`AKfycbw6lYZ5FE2wI3M8dv4DIaop8LFl1ywR_f6vWzobddW9egXrM-dblZU4Qk8FKMbcxHxb`
- **推送與部署指令**：
  ```powershell
  cd gas; clasp.cmd push -f; if ($?) { clasp.cmd deploy -i AKfycbw6lYZ5FE2wI3M8dv4DIaop8LFl1ywR_f6vWzobddW9egXrM-dblZU4Qk8FKMbcxHxb -d "說明" }
  ```
- **試算表結構保護**：`Config.gs` 固定為 **28 欄**（末欄為 `系統ID`），**不可隨意增減欄位數**，否則會觸發 `門診登記_舊版_` 自動備份換表；新功能優先共用既有欄位或 `TIMING_JSON` / 標記（如 `[HIS濃縮]`）。

### B. 四份初診 Google Form 綁定 GAS（獨立雲端專案）
> ⚠️ **資安紅線**：這 4 份 GAS **不可放進公開的 `OPD_patient_pannel` GitHub Repo**（含推送通知 API Key 等資訊）。修改時請 clone 至系統暫存目錄（`scratch`）或本機私人資料夾，改完 `clasp.cmd push -f` 即可（表單 `onFormSubmit` 觸發器直接跑最新儲存版，不需 `deploy`）。

| 版本 | Script ID | 實際啟用檔案 | 備註 |
| :--- | :--- | :--- | :--- |
| **家屬自填版（20260903）** | `1aBwNibXAju7-CbwEENyQKEyWBtjMTB3xXU2cOQFSPlvZh10m-Nhkgykb` | `程式碼.js` | 對應 `FIRST_VISIT_CHILD_URL` |
| **學生教學版（20261113）** | `1y8YeHjgA8iSFGID9lWZ41-fLd5GfJJA_RJzSoWtzKb0UKt4N8m7_L1pX` | `程式碼.js` | 含 ADHD / 自閉 / MSE |
| **成人初診版（0620）** | `15K3WJ0Y_31KVgJAhEwqpTWxauMA9SHMAbKVXm9H_p846O9Qovce9rylE` | `程式碼.js` | 對應 `FIRST_VISIT_ADULT_URL` |
| **專業版初診表單** | `1DDmOPmnorVm8_KkmTWcQon0J4L4JyA0ypaMa4LuypMwfSN45flwtZ9Sj` | `202611226版.js` | 注意主流程在 `202611226版.js` |

- **共通設計**：四份皆以題目標題關鍵字擷取姓名／病歷號／診號（避免選填題漏填造成索引位移），並採「兩段式回傳」至本系統 `firstVisitFormDone`（先即時標記 `初診已問完`，AI 產出 SMDF 後再補送 `summary`）。

---

## 3. 資安與金鑰管理

- **嚴禁明碼寫入 API Key**：OpenAI / Gemini Key 一律存放於 GAS「專案設定 → 指令碼屬性」（如 `openAI_APIKEY`、`GEMINI_API_KEY`、`OPENAI_API_KEY`、`OPD_DOCTOR_PIN`）。
- 嚴禁將含有個資、真實病患資料或私人憑證的檔案提交至公開 GitHub Repo。

---

## 4. HIS 相容與看板慣例

- **Big5 500 bytes 上限**：診間看板複製摘要與個別 SMDF 欄位時，須經過 `stripEmojisForHis()` 去 Emoji 並以 Big5（ASCII 1 byte、中文／全形 2 bytes）截斷於 `500` bytes 內；看板畫面保留完整原文閱讀。
- **SMDF 個別欄位複製**：`複製 S` / `複製 M` / `複製 D` / `複製 F` / `複製 O1` / `複製 O2` 置於各行前方，複製內容不含 `S: ` 等前綴（`複製全部` 保留完整標籤）。
- **初診表單 GAS 連動**：`firstVisitFormDone` 比對今日看診號／姓名，缺漏自動補齊、看板無該筆則自動新建 `初診已問完（初診(表單直填)）`。
