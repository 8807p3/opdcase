# 工作紀錄 (WORKLOG)

## 2026-11-25｜兒青門診 看診前調查表 ＆《314風神學院》衛教推薦系統上線

### 完成項目

1. **問卷與衛教推薦前端**（`index.html`、`assets/app.js`、`assets/search.js`、`assets/style.css`）
   - 數位化「兒青門診 看診前調查表」（基本資訊、Q1 看診狀況、Q2 假日服藥與剩餘藥量、近期狀況複選、評估／診斷證明需求）。
   - 內建自傷風險即時提醒（勾選「傷害自己」時顯示 1925 安心專線與立即通知診間人員提醒）。
   - 整合《314風神學院》（`https://goodadhd.blogspot.com/`）**292 篇完整文章**索引（`data/posts.json`，已補抓 `Read more` 截斷內文並過濾過短／非衛教文章）。
   - 
   - 加入停用詞與 IDF 稀有度加權搜尋，並支援「補充說明或延伸提問」對話框（含可點擊文章連結）。
2. **醫師端診間即時看板**（`doctor.html`、`assets/doctor.js`）
   - 密碼保護（`DOCTOR_PIN` 存於試算表 `Config` 分頁並由 GAS 後端驗證），每 15 秒自動更新今日登記名單、支援「標記已看診」、篩選與手動「鎖定看板」。
   - 內建「門診填寫開關」（一鍵切換開放／關閉填寫），非門診時段自動隱藏問卷並保留免費關鍵字搜尋。
   - 看板上方直接顯示「個案填寫網址」與「複製網址」按鈕；點「標記已看診」即時從待看診名單收起卡片；每張卡片支援「切換為 Supportive / Re-educative」即時改寫治療紀錄。
   - 前台送出與追問加入「即時跳動秒數計時」（置於頂端 `正在傳送資料給診間…` 狀態列），運算完成後自動捲動至衛教重點導讀與文章推薦區。
   - 近期用藥狀況選項細分為「忘記吃藥／抗拒服藥／沒按時吃」與「服藥後不適或副作用（如沒胃口、睡不著、不舒服）」，並分流對應搜尋關鍵字。
3. **Google Apps Script 後端與 Gemini AI 導讀**（`gas/Code.gs`、`gas/appsscript.json`）
   - 已透過 `clasp` 綁定並部署至版本 `@17`（首次執行自動建立 `兒青門診登記表` Google 試算表與 `Config` 分頁）。
   - `DOCTOR_PIN` 移至試算表 `Config` 分頁並於 GAS 後端嚴格驗證（`getRecords`、`markDone`、`rewriteTherapyNote`、`setClinicOpen` 全改由 `POST` body 驗證），加入 `LockService` 防止試算表併發競爭，並修正 15 秒輪詢與治療紀錄切換的競態覆寫問題。
   - 加入 `繁體中文 ⇄ Tiếng Việt（越南語）` 雙語切換（`assets/i18n.js`），支援越南語家長填寫與閱讀 AI 越語導讀，同時自動將選項與越語補充翻譯為繁體中文寫入試算表與 `doctor.html`。
   - 整合 `gemini-4-hydrogen`（Gemini 4 最經濟版本）進行適配度判斷（不適合不硬塞）、200～300 字原文導讀、追問補充，並依健保規範產出不含「衛教」字眼、不腦補會談反應的 `Supportive / Re-educative Psychotherapy` 半成品草稿（寫入精簡 15 欄試算表，並於 `doctor.html` 提供一鍵複製）。
4. **GitHub Pages ＆ 自動同步部署**（`8807p3/opdcase`）
   - 已完成 `gh` CLI 認證與 GitHub Pages（`main` 分支）部署。
   - 已設定 `.github/workflows/sync-blog.yml` 每日凌晨自動同步部落格新文章，並啟用 GitHub Actions `write` 權限。

---

### 正式網址與維運資訊

- **家長／個案填寫網址（QR code）**：https://8807p3.github.io/opdcase/
- **醫師端診間看板網址**：https://8807p3.github.io/opdcase/doctor.html
- **GAS Web App 部署**：`AKfycbw6lYZ5FE2wI3M8dv4DIaop8LFl1ywR_f6vWzobddW9egXrM-dblZU4Qk8FKMbcxHxb`（`@21`）
- **日常更新指令**：
  - 前端修改：`git add . && git commit -m "update" && git push`
  - GAS 修改（Windows PowerShell 請用 `clasp.cmd`）：`cd gas; & "$env:APPDATA\npm\clasp.cmd" push -f; & "$env:APPDATA\npm\clasp.cmd" deploy -i AKfycbw6lYZ5FE2wI3M8dv4DIaop8LFl1ywR_f6vWzobddW9egXrM-dblZU4Qk8FKMbcxHxb`

---

## 2026-11-27｜填寫流程、診間病歷摘要與 AI 速度優化

### 完成項目

1. **家長／個案端流程與輸入優化**（`index.html`、`assets/app.js`、`assets/i18n.js`、`assets/search.js`）
   - 「看診號」與「小朋友姓名（或暱稱）」拆為並排兩欄，至少需填寫其中一項，送出時自動合併為 `看診號 姓名` 寫入試算表（純數字診號自動補 `號`）。
   - 新增 `localStorage` 記憶「小朋友姓名」並附「清除記憶」按鈕，方便家長免重複輸入（不記憶看診號）。
   - 將「送出調查表」按鈕移至《314風神學院》即時衛教推薦之前，避免家長分心忘記送出。
2. **醫師端診間病歷一鍵複製**（`doctor.html`、`assets/doctor.js`）
   - 將「陪同家長、假日服藥、剩餘 X 天藥物（未填則略過）、近期狀況、補充問題、證明需求」濃縮為單段病歷格式，右側新增「複製」按鈕直接貼入 HIS 病歷。
3. **AI 推薦命中率與回應速度優化**（`gas/Code.gs`、`assets/app.js`、`assets/search.js`）
   - AI 候選文章池由 3 篇 × 650 字擴增為 **5 篇 × 1200 字**，並於 `SYNONYMS` 補齊妥瑞／抽動、焦慮／強迫、拒學、情緒崩潰、3C／電玩等門診常用同義詞。
   - `gemini-4-hydrogen` 設定 `thinkingConfig.thinkingLevel = "low"`、備援 `gemini-2.5-flash` 設定 `thinkingBudget = 0`，送出回應時間由 ~30 秒降至 ~12 秒（GAS 部署更新至 `@19`）。

---

## 2026-11-28｜初診雙版本分流、醫師／護理共用看板與看診效率計時系統

### 完成項目

1. **試算表 28 欄新版架構與 `Config` 擴充**（`gas/Code.gs`）
   - 自動備份舊版 15 欄工作表（`門診登記_舊版_MMdd_HHmm`），建立 28 欄新版結構：拆出獨立 `就診類型`、`叫號順序`（預留日後排號用）、`看診號`、`姓名`，新增 `初診問完時間`、`開始看診時間`、`結束看診時間`、`等待時間(分)`、`看診時間(分)`（扣除測驗暫離）、`測驗暫離(分)`、`總停留時間(分)`、`診間屬性`、`診間備註`、`計時狀態(系統)`。
   - `Config` 分頁自動補齊 `FIRST_VISIT_CHILD_URL`、`FIRST_VISIT_ADULT_URL`、`DOCTOR_TAGS` 與 `MSG_*` 前台客製提示語（保留既有 `DOCTOR_PIN` 且僅白名單公開至 `?action=status`）。
2. **家長端初診分流與雙版本引導**（`index.html`、`assets/app.js`、`assets/i18n.js`）
   - 新增「複診／初診」分流：選「初診」自動隱藏複診用藥題，並依後台 `firstVisitMode` 顯示「專人詢問報到」或「兒童／青少年版 vs 成人／大人版」線上初診表單連結按鈕（防 iOS Safari / LINE 彈窗攔截），越語介面自動附上「初診表單目前僅有中文版」提示並於看板標記 `🇻🇳 越語`。
   - 支援繁體中文版即時套用試算表 `Config` 的 `MSG_*` 客製提示語。
3. **醫師／護理共用看板與接力計時**（`doctor.html`、`assets/doctor.js`、`assets/style.css`）
   - 頂端新增 **初診模式開關**（`📱 掃碼自填` ⇄ `👩‍⚕️ 專人詢問`）、**看板視角切換**（`🩺 醫師看診` ⇄ `👩‍⚕️ 護理跟診`，記憶於 `localStorage`）與 **＋快速登錄個案**。
   - 完整狀態流：`初診待問` → `初診已問完`／`待看診` → `測驗／問卷中`（僅顯示 `📝 去測驗／問卷` 靜態徽章，背景照樣累計測驗暫離分鐘數）→ `測驗完成待看` → `看診中`（置頂即時計時 `mm:ss`、點下一位自動結案上一位）→ `已看診`。
   - 醫師與護理視角皆可直接點擊 `DOCTOR_TAGS`（支援於 `Config` 自訂 Emoji 標籤如 `⚡優先`、`😡生氣`、`🕊️放鴿子`），醫師視角保留「診間備註 (Free Typing)」；新增頂端即時統計列。
   - 掃碼自填初診改為報到後自動同分頁跳轉初診表單（保留備用連結防呆）；開關按鈕加上 `.btn:disabled` 樣式、「切換中…」狀態與 `AbortController` 超時保護，並於密碼登入畫面直接整合「今日初診模式」選擇開關（通過密碼驗證才寫入後端）。
   - 部署 GAS 至版本 `@21` 並同步更新 `README.md`。

### 待辦／保留事項

- 年齡／學齡選項暫緩（先以現況實際跑診觀察）。
- 試算表已預留 `叫號順序` 欄位，後續若有需要可無痛加上「排下一位」或拖曳排序。

---

## 2026-11-29｜AI Token 用量監控、模型彈性設定與看板提醒自訂

### 完成項目

1. **AI Token 用量與費用紀錄系統**（`usage.html`、`assets/usage.js`、`doctor.html`、`gas/Code.gs`）
   - 於 `gas/Code.gs` 新增 `AI用量紀錄` 分頁，每次呼叫 Gemini API 自動記錄 `Input`、`Output`、`Thinking Tokens`、`Total Tokens` 及預估費用（USD / TWD）。
   - 建立專屬統計頁 `usage.html`（受與看板相同之 `sessionStorage` + GAS 後端密碼保護），從 `doctor.html` 點「📊 AI 用量與費用紀錄」即可進入查看今日／累積費用、Thinking Tokens 佔比與最新 200 筆明細。
2. **動態切換 AI 模型與思考強度**（`gas/Code.gs`）
   - 於試算表 `Config` 分頁新增 `AI_MODEL`（預設改為性價比與速度更佳的 **`gemini-3.8-flash`**，2026 年底前單價 `$0.75 / $3.75`）與 `AI_THINKING`（預設 **`low`**）。
   - 內建 `buildThinkingConfig_()` 防呆轉換器，支援 `off` / `low` / `medium` / `high`，自動對應 3.8/4 系列（`thinkingLevel`）與 2.5 系列（`thinkingBudget`），並保留 `gemini-2.5-flash`（`thinkingBudget: 0`）自動備援。
3. **診間看板團隊提醒自訂**（`doctor.html`、`assets/doctor.js`、`gas/Code.gs`）
   - 於 `Config` 分頁新增 `MSG_DOCTOR_DESC`，可直接在 Google 試算表修改看板上方說明文字（支援換行）提醒醫師與護理團隊。
4. **流程確認**
   - 確認護理／助理直接對「純拿藥」個案點選 `已看診` 時，`Code.gs` 僅結算該筆個案時間，不會中斷或影響診間正在 `看診中` 的醫師計時器。
   - GAS 部署更新至版本 `@24`，前端同步推送至 GitHub Pages（`5dfdaef`）。

---

## 2026-11-30｜`gpt-6-luna` 雙模型支援、GAS 模組拆檔、心理治療紀錄強化與看板視覺降噪

### 完成項目

1. **GAS 後端模組化拆檔**（`gas/Code.gs`、`gas/Config.gs`、`gas/SheetService.gs`、`gas/AiService.gs`）
   - 將原單一龐大的 `Code.gs` 拆分為設定與欄位常數（`Config.gs`）、試算表讀寫與計時結算（`SheetService.gs`）、AI 呼叫與提示詞（`AiService.gs`）及 HTTP 路由主控（`Code.gs`），提升可維護性。
2. **新增 OpenAI `gpt-6-luna` 模型支援**（`gas/AiService.gs`、`gas/Config.gs`）
   - 支援在試算表 `Config` 分頁選擇 `gpt-6-luna`（單價 `$0.10 / $0.50`），實作 `callOpenAiSingle_()` 與 `toOpenAiSchema_()` 轉換 JSON Schema，`AI_THINKING=off` 自動對應為 `none`，若未設定 `OPENAI_API_KEY` 則自動降級備援至 `gemini-2.5-flash`。
3. **強化健保心理治療病歷規範**（`gas/AiService.gs`）
   - 抽離共用 `getTherapyNoteRules_()` 與 `formatTherapyNote_()`，嚴格要求站在「醫師診間心理治療介入」HIS 病歷視角撰寫，禁止引用任何閱讀材料（過濾「文章指出／文中提到／部落格」等字眼）且不虛構會談反應，格式固定為 `治療標題：...` + `相關內容記載：...`（60～120 字）。
4. **醫師端診間看板視覺降噪**（`assets/doctor.js`、`assets/style.css`）
   - 新增 `.btn-quiet` 低干擾按鈕樣式，將次要操作鈕與心理治療紀錄草稿的「切換／複製」鈕改為靜音樣式，並淡化未啟用的 `tag-chip` 標籤與 `.doctor-meta-box` 邊框，減少視覺雜訊（commit `186939b`）。
5. **撰寫診間即時看板操作手冊**（`MANUAL.md`）
   - 建立跟診護理人員與醫師看診雙視角操作手冊，涵蓋開診準備、現場標籤對照（`👉`、`⚡`、`🕊️`、`🌵`）、狀態接力與下診收尾流程。

---

## 2026-12-01｜對話臨床摘要整合（`clinicalNote`）、心理治療紀錄續接與 HIS 複製去標籤

### 完成項目

1. **追問對話臨床摘要整理與過濾**（`gas/AiService.gs`、`gas/Code.gs`、`gas/SheetService.gs`）
   - `handleFollowUpChat_()` 以 `clinicalNote` 取代原 `translatedMessage`，對照先前對話自動補齊主詞整理為 10～40 字繁體中文臨床摘要（並避免重複前文已提過的主詞）；純禮貌／無新臨床資訊回覆（如「好」、「謝謝」）自動略過不寫入，並收斂追問輪數。
   - 移除寫入 `其他狀況補充` 時的 `[對話補充] ` 系統前綴。
2. **對話挑出新文章時整合既有問卷脈絡重跑 `therapyNote`**（`gas/SheetService.gs`、`gas/Code.gs`、`gas/AiService.gs`）
   - 新增 `getFollowUpContext_()`，於 `action === "chat"` 呼 AI 前讀取個案初始勾選問題、先前補充紀錄與既有 `therapyNote`（不佔用寫入鎖），確保對話中跳出新文章重寫治療紀錄時不遺失初始主訴。
3. **醫師端 HIS 病歷複製清理**（`assets/doctor.js`）
   - 複製病歷摘要時自動濾除舊資料可能殘留的 `[對話補充]`／`[補充]` 前綴，並以 GAS 部署更新至版本 **`@30`**。
4. **醫師／護理看板精簡收合與 0 秒樂觀切換**（`doctor.html`、`assets/doctor.js`、`assets/style.css`）
   - 僅保留醫師端 `看診中` 卡片固定展開，其餘預設縮合為單行（保留已點亮標籤），滑鼠停住 150ms 或點擊空白處展開，15 秒輪詢不重置。
   - 狀態切換與標籤點擊改為 0 秒樂觀即時更新（失敗自動回滾）。
5. **獨立門診營運分析專頁**（`analytics.html`、`assets/analytics.js`、`gas/SheetService.gs`、`gas/Code.gs`）
   - 新增 PIN 保護、去識別化的 `getAnalytics` 端點（GAS 部署至 **`@32`**），依報到時間自動切分早／午／夜診，提供效率 KPI（含每診看診人數）、時段分布、問題／標籤／文章排行、長時個案拆解與 CSV 匯出；修正 `Q1` 對應「拿藥」之分流統計。

---

## 2026-12-02｜操作手冊拆版、雙軌心理治療草稿與看板效率優化

### 完成項目

1. **操作手冊精簡拆版**（`MANUAL_NURSE.md`、`MANUAL.md`）
   - 獨立出一頁式《跟診護理／助理 30 秒速查卡》（`MANUAL_NURSE.md`），同步更新 `MANUAL.md` 滑鼠展開操作與「純拿藥（已出單後結案）」說明。
2. **看診中卡片自動捲動 ＆ 雙軌心理治療草稿**（`assets/doctor.js`、`assets/style.css`、`gas/AiService.gs`）
   - 切換為 `看診中` 時平滑捲動置頂；同一次 AI 請求產出 `Supportive` ＋ `Re-educative` 雙草稿並提供獨立複製鈕，已完成 GAS 部署至 **`@33`**。
3. **醫師複製釘選防收合 ＆ 民國年月日格式**（`doctor.html`、`assets/doctor.js`）
   - 點擊 `複製`／`複製紀錄` 時自動釘選展開卡片（且滑鼠移出瀏覽器視窗不觸發 `mouseleave` 收合），方便切往 HIS 系統連續貼上。
   - 主訴摘要與推薦文章皆加上看診民國年月日（`getRocDateStr()`，如 `1151202 ...` 與 `1151202-已推薦衛教文章：...`）。
4. **快速找人、回診拿藥篩選與窄螢幕版面修正**（`doctor.html`、`assets/doctor.js`、`assets/style.css`）
   - 工具列新增看診號／姓名即時搜尋框（與左側下拉等高、`Esc` 清空）及 **`僅顯示：回診拿藥（未結案）`** 篩選選項。
   - 修正 `.patient-head` 窄螢幕下未換行導致看診號被擠成直排與空白過多的問題（`776a795`）。

---

## 2026-12-05｜看板點擊展開與刪除防呆、候診微覺察陪聊上線

### 完成項目

1. **看板改為點擊展開 ＆ 已看診刪除功能**（`assets/doctor.js`、`assets/style.css`、`gas/Code.gs`）
   - 移除精簡卡片的 `mouseenter` / `mouseleave` 懸停展開，改為點擊卡片空白處（或複製／編輯備註）才展開，避免滑鼠經過時畫面跳動干擾。
   - `已看診` 卡片在「恢復待看診」旁新增 `🗑️ 刪除`（含確認視窗與 `LockService` 鎖定），後端新增 `deleteRecord` 直接移除試算表該列，避免測試或誤建資料影響 `analytics.html` 統計（GAS **`@34`**）。
2. **候診微覺察陪聊與對話品質優化**（`gas/AiService.gs`、`gas/Code.gs`、`assets/app.js`、`assets/i18n.js`）
   - `handleFollowUpChat_` 改為自動辨識「家長／照顧者」與「個案本人（青少年）」口吻，病史追問上限縮減為 1 輪後即轉為同理鏡映與低門檻覺察引導，並加入防車軲轆重複句規則、1925 安全護欄與禁夾帶裸網址。
   - 純情緒閒聊免寫入試算表、不搶 `LockService` 鎖；`clinicalNote` 僅保留客觀新事實或核心訴求摘要（純文字無標籤，並避免重複事件主詞與句尾標點）。
   - 前端新增 `recommendedUrls` 去重過濾已推薦文章、`MAX_CHAT_TURNS = 12` 輪上限，並確保每次送出皆提供溫暖開場白（`defaultFollowUp`）。
3. **AI 錯誤試算表自動紀錄 ＆ 備援回覆優化**（`gas/Config.gs`、`gas/AiService.gs`）
   - 新增 `AI錯誤紀錄` 分頁（懶建立，發生 HTTP 錯誤、安全攔截／空回應、缺 Key 或例外時自動寫入），免除翻找 GAS 執行記錄的不便；同步柔化對話 API 失敗時的備援文案，GAS 部署更新至 **`@41`**。

---

## 2026-12-06｜看板冗餘清理、衛教缺口盤點與 Blogger 標題／同義詞優化

### 完成項目

1. **移除看板冗餘釘選程式碼**（`assets/doctor.js`）
   - 因 12-05 已改為點擊展開、無 `mouseleave` 自動收合，清除無用之 `pinCardExpanded()` 及其於「複製看診摘要／心理治療草稿」按鈕的呼叫。
2. **門診 Non-hit 衛教缺口盤點與題材紀錄**（`ARTICLE_LOG.md`）
   - 匯出試算表 99 筆去識別化紀錄（新版 75 筆＋舊版 24 筆）交叉比對 `data/posts.json` 292 篇文章（有推薦 52.5%、無推薦 47.5%）。
   - 建立 `ARTICLE_LOG.md` 彙整 P1／P2 待寫題材（偷竊與物權界線、忘記吃藥日常技巧、妥瑞氏症衛教、自閉症感官過載降溫、鏡像字／學習障礙鑑別、門診證明與連處 Q&A）。
3. **搜尋同義詞擴充 ＆ Blogger 文章標題優化**（`assets/search.js`、Blogger、`sync-blog.yml`）
   - 於 `assets/search.js` 補入「容易生氣、講不聽」（`暴怒`、`易怒`、`暴走`、`失控`、`脾氣`、`衝動`、`情緒調節`）、「聯絡簿／書包／忘記帶回」與「漏吃／忘記吃藥」等高辨識度同義詞（commit `b065833`）。
   - 透過瀏覽器於《314風神學院》Blogger 後台完成 7 篇短標題／偏文學性標題優化（《慍忳》、《都是你的錯》、《心情溫度計》、《每日行為報告卡》、《時間感》、《整理好難》、《有聲繪本整理》），並觸發 `sync-blog.yml` 同步更新 `data/posts.json`。

---

## 2026-12-07｜清理舊版單軌切換碼、精簡候診 Prompt ＆ 前台問卷實務優化

### 完成項目

1. **移除 `rewriteTherapyNote` 遺留程式碼**（`assets/doctor.js`、`gas/Code.gs`、`gas/AiService.gs`）
   - 雙軌心理治療草稿已於 12-02 上線，清除看板 `.switch-note-btn` / `rewritingIds`、後端 `rewriteTherapyNote` 路由及 `rewriteTherapyNote_()` / `getTherapyNoteRules_()`（保留舊版單軌紀錄之純顯示與複製功能）。
2. **調整初次送出問卷與多輪對話 Prompt**（`gas/AiService.gs`、`assets/app.js`、`assets/i18n.js`）
   - 初次送出問卷之 `followUpQuestion` 改為選填（僅在問題過於籠統需釐清時才提問），並移除前端強制塞入 `defaultFollowUp` 開場提問的 fallback。
   - 精簡 `handleFollowUpChat_` Prompt（縮減約 40% 字數並修正台灣慣用語），為策略 B 補上「語氣收斂時溫暖收尾、不硬拋問題」的出口，且於無剩餘可推薦文章時省略雙軌病歷長篇規範；GAS 部署更新至 **`@42`**。
3. **前台問卷實務欄位優化與看板問卷徽章**（`index.html`、`assets/app.js`、`assets/i18n.js`、`assets/doctor.js`）
   - **陪同者改為可複選 ＆ 新增「獨自前來」**：支援父母同時陪同（以 `、` 串接），勾選「獨自前來」自動與其他選項互斥；HIS 一鍵複製若為「獨自前來」不附加「陪同」二字。
   - **Q2「看狀況」補充說明**：選「看狀況」時展開選填文字欄（如看有無活動、考試前），寫入 `看狀況（補充內容）` 並於 HIS 病歷格式化顯示為 `假日看狀況服藥（...）`。
   - **紙本問卷／量表繳交提醒**：於評估／診斷證明上方新增 `📋 本次有帶紙本問卷／量表要繳交（需計分）` 勾選，共寫入 `certDetail`（零 GAS 結構變動），並於 `doctor.html` 卡片收合頭部亮出橘黃色 `📋 交問卷／計分` 徽章。

---

## 2026-12-09｜HIS Big5 500 bytes 複製上限、去 Emoji 過濾、衛教文章複製鈕與全狀態刪除

### 完成項目

1. **已推薦衛教文章一鍵複製**（`assets/doctor.js`、`doctor.html`）
   - 新增 `formatRecommendedText()` 與 `.copy-recommended-btn`（`btn-quiet` 樣式），可一鍵複製 `民國年月日-已推薦衛教文章：...` 並自動濾除 Emoji。
2. **Big5 500 bytes 病歷複製上限與去 Emoji 過濾**（`assets/doctor.js`、`assets/app.js`、`index.html`）
   - 看板畫面保留完整原文閱讀；點擊「複製」看診摘要時改以 Big5 位元組（ASCII 1 byte、中文／全形 2 bytes）計算上限 `500` bytes，優先保留日期、陪同者、用藥、近期狀況與證明欄位，僅精簡補充長文並提示 `已精簡(500B)複製！`。
   - 新增 `stripEmojisForHis()` 過濾看診摘要、衛教文章與心理治療紀錄複製內容中的 Emoji，並移除 `assets/app.js` 寫入試算表時 `有帶紙本問卷需計分` 前方的 `📋 `（保留看板徽章顯示）。
3. **全狀態開放刪除與精簡操作按鈕**（`assets/doctor.js`、`doctor.html`）
   - 解除 `🗑️` 刪除鈕僅限 `已看診` 的限制，所有狀態卡片皆可直接刪除填錯或測試資料；同步精簡各狀態按鈕字數（如 `✓ 結束`、`▶ 看診`、`⏸ 測驗`、`✅ 問完`、`↩ 恢復`）並保留完整 `title` 懸停說明（commit `93855be`、`09893e4`）。
4. **AI 滾動濃縮長文摘要（零試算表欄位變動）**（`gas/AiService.gs`、`gas/SheetService.gs`、`gas/Code.gs`、`assets/doctor.js`、`doctor.html`）
   - 於初次送出問卷（補充超過 160 字）與多輪對話（累積超過 160 字）同一趟 AI 請求中，順便產出 ≤140 字 `condensedNote` 並以 `[HIS濃縮]` 標記共寫於 `其他補充/對話` 欄（維持 28 欄結構不變，並完整保留原文）；GAS 部署更新至 **`@45`**。
   - 看板端 `doctor.js` 預設直接顯示 `AI濃縮` 版並供一鍵複製（保留 500 Big5 bytes 保底），下方附 `展開原文` 小按鈕隨時查閱完整原文。
5. **院方報到機（1.0.3.36）Log Bridge 連動與合併防呆**（`gas/Code.gs`、`gas/SheetService.gs`、`assets/doctor.js`、`bridge/watch-checkin.ps1`、`bridge/啟動報到連動.bat`、`bridge/bridge.config.example.json`）
   - 後端新增 `checkinBridge` 端點（`DOCTOR_PIN` 驗證、不增試算表欄位，維持 28 欄結構將 `checkinTime`／`checkinMs` 共存於 `TIMING_JSON`），接收 `patient_checkin`（插卡報到）與 `patient_called`（護理師叫號）事件。
   - 支援「先插卡後掃 QR」、「先掃 QR 後插卡」、「重複掃碼／送出」及「無診號問卷事後補填看診號（`updateDoctorMeta`）」自動合併同診別時段未結案卡片，並於 `doctor.js` 頭部顯示 `💳 HH:mm` 插卡徽章與合併即時重整。
   - 新增 `revertShortConsultOrFinalize_()`：若進 `看診中` 不到 30 秒即被下一位叫號擠掉，自動退回 `待看診`／`初診待問` 並清除假開始時間，避免過號誤結案；GAS 部署更新至 **`@47`**。
   - 建立護理師端 PowerShell WinForms GUI 腳本 `bridge/watch-checkin.ps1`（`FileShare.ReadWrite | Delete` ＋ `ByteOffset` 尾端續讀、UTF-8／Big5 自動解碼、TLS 1.2、嚴格略過 `IIDNO`、3 秒去重），整合一鍵開啟 `doctor.html`／`index.html`、暫停／恢復、縮至系統匣與關閉確認提醒（`啟動報到連動.bat` 無黑窗啟動）。

---

## 2026-12-10｜初診 Google Form 完成自動連動看板（兒青家屬版／學生版／成人版）

### 完成項目

1. **本系統後端新增 `firstVisitFormDone` 接收端點**（`gas/Code.gs`、`gas/SheetService.gs`）
   - 新增 `action === "firstVisitFormDone"`（需驗證 `DOCTOR_PIN`）與 `markFirstVisitFormDone_()`，比對今日 `初診待問` 的看診號（純數字自動補 `號`）與姓名後，自動切換為 **`初診已問完`** 並寫入 `問完時間`。
   - **完整防呆**：若看板該筆缺看診號或姓名會自動補齊；若今日已有其他狀態紀錄不重複建列；若看板尚無該筆（例如直接掃表單 QR code 跳過 `index.html`），則自動新建一筆 **`初診已問完`**（`初診(表單直填)`）；GAS 部署更新至 **`@49`**（commit `5d5ab12`、`9ed0f81`）。
2. **三份初診 Google Form 綁定 GAS 全數接通與索引修正**（外部表單 GAS 專案）
   - 透過瀏覽器檢視確認 `Config` 之 `FIRST_VISIT_CHILD_URL` 對應 **家屬版 `20260903`**（`1Ck0TEZ7...` / GAS `1aBwNibX...`），另同步整合 **學生教學版 `20261113`**（`1OYkAUmb...` / GAS `1y8YeHjg...`）與 **成人版 `0620`**（`1FGfpTnP...` / GAS `15K3WJ0Y...`）。
   - 三支表單 GAS 皆已加入 `notifyOpdPanelDone()`（在呼叫 OpenAI 前優先通知看板，避免等待 AI 回應延遲），並將原本依固定陣列索引抓姓名／病歷號／診號改為**依題目標題關鍵字比對**（防止選填題漏填導致索引位移與少送題目給 AI）及修正收件者尾端逗號，皆已透過 `clasp push -f` 推送上線。
3. **院方報到程式（`OPD Nurse`）當天掛號無法報到 Bug 與 Log 機制追查紀錄**（`OPD Nurse/TECH_MEMO.md`、`OPD Nurse/LOG_PARSER_SPEC.md`）
   - 透過 IL 靜態分析確認 `checkinclientv2_5200.exe` 之 `CheckInViewModel.SetPatientList` 複製了 `PatientSourceList` 快照，且未訂閱 `ReceivedNewRegister`（`reloadPatientListData` 亦為空實作、`ReceivedUpdateNewPatient` 無訂閱者），導致當天新掛號病人插卡找不到資料；已記錄現場應急操作（主畫面點 **`重載病患名單`** 或退出重登；舊版於 `Panel_ClincOnOff` 點 **`重新載入`**）與資訊室修補建議。
   - 確認 `5200` 版 `EventLogger` 會透過背景 `Channel` 將事件以 JSON Lines 寫入 `C:\cm\log\CheckV2ClientLog\ClinicHistory\yyyy-MM-dd.json`（含插卡讀取、報到、叫號、排號與例外事件），已補入規格檔。

---

## 2026-12-11｜先插卡後填初診表單自動升級初診模式 ＋ 看板初診完成桌面通知

### 完成項目

1. **修正「先插卡報到、後填初診表單」未顯示初診模式問題**（`gas/SheetService.gs`）
   - 先透過 `clasp clone` 至暫存目錄確認雲端與本機 GAS 版本一致後，修改 `markFirstVisitFormDone_()`：
   - 當 `firstVisitFormDone` 比對到既有列且原為「插卡報到」占位列（或 `visitType` 為空）時，自動將 `visitType` 升級為 `"初診(表單直填)"`；若當時狀態為 `"待看診"`，同步轉換為 `"初診已問完"`（保留原有 `💳` 插卡報到時間），使看板正確呈現 `📋 初診病歷整理` 與 `複製 S / M / D / F`。
   - 已通過 Node 語法檢查並以 `clasp push -f` ＋ `clasp deploy` 更新至正式 Deployment（版本 **`@53`**）。
2. **診間看板新增「初診完成」可選式通知（桌面 Notification ＋ 右下角 Toast，無提示音）**（`doctor.html`、`assets/doctor.js`、`assets/style.css`）
   - 工具列新增 `🔔 初診通知：關／開` 開關（`localStorage` 各自記憶每台電腦偏好，遞增 `style.css?v=26`、`doctor.js?v=42`）。
   - 僅針對 `初診` 個案在狀態轉為 `初診已問完` 或回傳 `SMDF` 病歷整理時，跳出瀏覽器桌面通知（點擊自動聚焦回看板）與頁內 Toast 浮動提示（不影響複診與純插卡紀錄，無提示音）；已於 `f1cf96c` 推送至 `origin/main`。
3. **取消「叫號建卡」，避免未報到空號干擾看診畫面**（`gas/SheetService.gs`）
   - 修改 `patient_called`：當 HIS 叫號的號碼在今日看板尚無資料（未插卡報到、也未填寫問卷）時，直接忽略該次叫號（回傳 `ignored_unregistered_call`），不再憑空建立 `"叫號建卡"` 幽靈卡，也不會將目前 `看診中` 的個案擠掉結案；GAS 部署更新至 **`@54`**。

---

## 2026-12-13｜「要與醫師討論」AI 細節收集深化 ＋ 心理治療主題篩選與留空規則

### 完成項目

1. **深化「要與醫師討論」個案之 AI 看診前細節收集與支持／微覺察引導**（`gas/Code.gs`、`gas/SheetService.gs`、`gas/AiService.gs`、`index.html`、`assets/app.js`、`assets/i18n.js`）
   - `generateBlogGuide_()` 新增 `isDiscuss`（對應 `Q1 === "要與醫師討論"`），取消「已有文章導讀就留空提問」的限制，改依資訊缺口強制提出 1 個核心釐清問題；前端選取「要與醫師討論」時顯示中／越雙語引導提示（`index.html`、`i18n.js?v=24`、`app.js?v=25`）。
   - `getFollowUpContext_()` 補回傳 `q1`，`handleFollowUpChat_()` 針對「要與醫師討論」個案將病史追問放寬至 2～3 輪、`reply` 放寬至 `80～150` 字，每輪兼具「同理負荷 ＋ 微覺察正常化（不說教、不下診斷）＋ 帶覺察的細節詢問」，收尾時以 1～2 句「重點回映」肯定家長觀察並整理進診間對焦方向（GAS 部署至 **`@56`**，commit `7c16b9e`、`2d12dad`）。
2. **心理治療病歷草稿加入主題篩選與純行政／單純調藥留空規則**（`gas/AiService.gs`）
   - 於 `getTherapyNoteCoreRules_()` 加入優先序（情緒調節／衝動暴怒、親子教養負荷、同儕人際／拒學焦慮、服藥阻力與病識感、作息與執行功能），並禁止將純開診斷書／行政申請或純問藥量／單純生理副作用硬湊成治療主標題；純行政或單純生理調藥且無心理治療切入點時，將 `supportiveNote` 與 `reEducativeNote` 留空（`""`），GAS 部署更新至 **`@57`**（commit `c14c2e6`）。





---

## 2026-12-16｜看板標籤過濾器、「僅家屬前來」選項 ＆ Q1 快速拿藥文案調整

### 完成項目

1. **診間看板新增「標籤過濾器（單選／正向與反向排除）」**（`doctor.html`、`assets/doctor.js`）
   - 於 `#filter-status` 旁新增 `#filter-tag`，自動依 `Config` 的 `DOCTOR_TAGS` 產生「僅看：\<標籤\>」與「未標記：\<標籤\>」兩組選項，並以 `localStorage`（`clinic_dashboard_tag_filter`）各自記憶每台電腦偏好，方便助理只看尚未輸入 HIS 的個案、醫師可選只看已輸入或維持全部（`doctor.js?v=44`）。
2. **前台問卷新增「僅家屬前來」選項與看板精簡顯示**（`index.html`、`assets/app.js`、`assets/i18n.js`、`assets/doctor.js`）
   - 於陪同前來下方新增 `僅家屬前來` 勾選（含越語 `Chỉ người nhà đến thay`，並與 `獨自前來` 互斥），送出寫入 `○○前來`（未勾稱謂時寫 `家屬前來`）；HIS 病歷複製直接顯示 `○○前來`（省去多餘字詞），看板卡片頭部顯示 `👤 僅家屬` 徽章（`i18n.js?v=25`、`app.js?v=26`）。
3. **Q1 文案改為「狀況穩定，快速拿藥即可」**（`index.html`、`assets/i18n.js`、`doctor.html`）
   - 將原「狀況穩定，回診拿藥即可」更新為 `狀況穩定，快速拿藥即可`，看板篩選選單同步改為 `僅顯示：快速拿藥（未結案）`。

---

## 2026-12-19｜選填年齡欄位（記憶＋AI 軟性加減權）、快速拿藥收合 ＆ 7 顆精簡複選重整

### 完成項目

1. **新增選填「年齡」欄位與全鏈路整合**（`index.html`、`doctor.html`、`assets/i18n.js`、`assets/search.js`、`assets/app.js`、`assets/doctor.js`、`gas/Code.gs`、`gas/SheetService.gs`、`gas/AiService.gs`）
   - 於基本資訊列 `看診號 → 小朋友姓名 → 年齡（選填）` 新增 `1～120` 歲數字欄（`inputmode="numeric"`，與姓名共用 `localStorage` 記憶並於「清除記憶」一併清除）。
   - `search.js` 新增 `getAgeStage()` 與 `applyAgeAdjustment()` 對 `學前`／`國小`／`青春期`／`成人` 標籤與標題關鍵字進行軟性加／降權（不硬過濾無標籤文章）。
   - 維持 28 欄試算表不變，將 `age` 寫入 `TIMING_JSON`（初診、複診、插卡合併皆保留），並傳入 `generateBlogGuide_()` 與 `handleFollowUpChat_()` 避免錯齡推薦；`doctor.html` 卡片看診號旁顯示灰底小徽章（如 `9歲`）。
   - GAS 部署更新至版本 **`@58`**（commit `abf5ed8`、`bf980e3`）。
2. **「快速拿藥即可」自動收合近期狀況勾選區**（`index.html`、`assets/i18n.js`、`assets/app.js`）
   - 依據 12/07～12/18 填答分析（「快速拿藥」中有 35.7% 同時勾選不穩定，平均看診 `4.8m` vs 真穩定 `2.3m`），選取 `狀況穩定，快速拿藥即可` 時預設摺疊單選與複選區（保留虛線展開鈕以免漏掉副作用／自傷警示），並將 `其他補充`、`紙本問卷`、`診斷證明` 留於外側供家長報平安或留話（commit `aaeb706`）。
3. **移除重複的「穩定／不穩定」單選並瘦身為 7 顆精簡複選**（`index.html`、`doctor.html`、`assets/i18n.js`、`assets/search.js`、`assets/app.js`、`assets/doctor.js`）
   - 根據 12/07～12/18 主試算表 `其他補充/對話`（114 筆非空文字）分析，新增高頻主訴（分心／作業拖拉、睡眠困擾、調藥／藥效），移除與 Q1 重複的 `recentStatus` 單選改由前端依 `issues.length > 0` 自動推導；最終精簡為 **7 顆選項**：`容易生氣、講不聽`、`人際／家庭衝突（同學或家人）`、`上課分心／寫作業拖拉`、`睡眠困擾（難入睡、惡夢）`、`想討論調藥／藥效問題（如撐不到下午、換藥）`、`服藥不規律或副作用（忘記、抗拒、沒胃口）`、`傷害自己`（`search.js` 保留舊字串相容歷史資料；`i18n.js?v=31`、`search.js?v=25`、`app.js?v=29`）。
   - `doctor.js`（`v=46`）之 `med_only` 篩選排除 `recentStatus === "狀況仍不穩定"`、有勾問題或 `selfHarm` 的個案（commit `76000e0`、`55d920c`、`3625966`、`ded83f2`）。
4. **更新衛教文章缺口盤點**（`ARTICLE_LOG.md`）
   - 交叉比對 12/07～12/18 門診主訴與 `data/posts.json`（292 篇），補入 8 篇站內幾乎 0 篇的高頻／臨床新缺口（下午退藥、身障／鑑輔／WISC Q&A、反胃嘔吐瘦、不肯吞藥、強迫洗手／拔毛、夜驚夢遊惡夢、原廠 vs 學名藥、大小便退化）。
5. **看診重點小卡顯示年齡 ＆ 漸進式增強語音輸入**（`index.html`、`assets/i18n.js`、`assets/app.js`）
   - `renderSummaryCard()` 於初診／複診姓名後加上 `（X歲）`（越語 `(X tuổi)`，`app.js?v=30`）；於 `#other-detail` 與 `#chat-input` 加上 Web Speech API `🎤` 按鈕（自動切換 `zh-TW`/`vi-VN`；不支援或遭擋之 LINE 內建瀏覽器自動隱藏並提示改用手機鍵盤麥克風，`i18n.js?v=32`、`app.js?v=31`；commit `1c7f142`、`5cb5360`）。
6. **追問 `TextFinder` 單列定位、獨自前來視角修正、Prompt 正向重構 ＆ 合併 `COL.PARENT` 覆蓋修正**（`gas/Code.gs`、`gas/SheetService.gs`、`gas/AiService.gs`、`assets/doctor.js`、`assets/app.js`）
   - 新增 `findRowNumberById_()` 將 `getFollowUpContext_()` 與 `updateRowOnFollowUp_()` 改為單列定位讀寫，不再掃描整張表（GAS **`@59`**，commit `4b44fbc`）。
   - `generateBlogGuide_()` 與 `handleFollowUpChat_()` 補傳 `parent`，修正「獨自前來」個案被誤稱為家長／孩子的視角問題，並將兩支函式與 `getTherapyNoteCoreRules_()` 重構為正向角色導向、切分「給讀者看」vs「給醫師看」區塊，保留健保禁詞／1925 安全／醫療邊界 3 條硬護欄（GAS **`@60`** → **`@61`**，commit `b50d927`、`679c648`）。
   - 修正 `mergeSubmittedRow_()` 原先對 `COL.PARENT` 用 `unionDelimitedList_` 導致「僅家屬」與「獨自前來」混併之問題，改以最新填答覆蓋，並補齊看板 `僅家屬` 徽章防呆（`doctor.js?v=47`、`app.js?v=32`，GAS **`@62`**，commit `81711c4`、`3928464`）。

---

## 2026-12-20｜《314風神學院》舊文品質盤點、3 篇標題／8 篇補標籤 ＆ 3 篇高頻缺口增補／重寫

### 完成項目

1. **全站 292 篇文章盤點與清理**（Blogger 後台、`data/posts.json`）
   - 完成 **3 篇標題優化**（`你有病`、`身體的語言`、`網路成癮(下)`）與 **8 篇漏填標籤補齊**（共 10 篇，保留原內文與網址），並同步更新 `data/posts.json`（commit `db08572`）。
   - 修正 Blogger 標籤欄未加尾端逗號漏存問題，10 篇皆於清單頁複查通過。
2. **高頻缺口原地增補與疫情舊文重寫**（Blogger 後台、`data/posts.json`、`ARTICLE_LOG.md`）
   - 原地增補 **`2022/09/adhd.html`**（放學後情緒反彈／下午退藥）與 **`2021/03/adhd.html`**（服藥後沒食慾／反胃噁心／嘔吐／體重變輕），並原地重寫 **`2021/05/blog-post.html`**（放學寫作業時間規劃，取代 2021 疫情停課舊文與截斷連結），保留並驗證全部 **5 張原始插圖**正常顯示且同步更新 `data/posts.json`（commit `c43ed5d`）。
   - 確認暫不做 **身障重新鑑定／鑑輔會／WISC Q&A**（心理師人力不足，不開放 1 個月以前追蹤排程），已註記於 `ARTICLE_LOG.md`。
3. **《ADHD圖解大腦功能缺失》補文 ＆ 3 篇重複舊文轉型「青春期」**（Blogger 後台、`data/posts.json`、`ARTICLE_LOG.md`）
   - `2019/11/adhd_27.html` 採圖文交錯補上圖 `a`～`e` 白話解說（AI 可讀字數 `185 → 767`），保留原 5 張圖與 Nature／延伸閱讀連結（commit `a19d391`）。
   - 將 3 篇重複／偏短舊文轉型為 **`青春期`（國高中）** 專屬版本並保留全部原插圖與參考連結（全站 `青春期` 標籤由 4 篇增至 7 篇）：`2024/12/blog-post_27.html`（半夜滑手機／日夜顛倒）、`2019/08/adhd_97.html`（段考自主讀書計畫）、`2020/04/blog-post.html`（排擠與社群網路霸凌）。
   - 重整 `ARTICLE_LOG.md` 為置頂待辦看板式（P1 剩 4 篇、P2 剩 7 篇；commit `c9aeb72`）。
4. **補齊 8 篇成人向舊文之 `成人` 標籤**（Blogger 後台、`data/posts.json`、`ARTICLE_LOG.md`）
   - 保留原標題、內文、圖片與網址，為 8 篇成人／大學生向文章補貼 `成人` 標籤（全站 `成人` 標籤由 **9 篇 → 17 篇**），已同步 `data/posts.json`。
5. **補齊 5 篇學前向舊文之 `學前` 標籤**（Blogger 後台、`data/posts.json`、`ARTICLE_LOG.md`）
   - 保留原標題、內文、圖片與網址，為 5 篇學前／幼兒園向文章（含 `1～6` 系列缺標的第 5、6 篇）補貼 `學前` 標籤（全站 `學前` 標籤由 **10 篇 → 15 篇**），已同步 `data/posts.json`。
6. **前台問卷標題還原與手機版基本資訊對齊修正**（`index.html`、`assets/i18n.js`、`assets/style.css`）
   - 還原 `lblParent` 標題為 `同來的家長（可複選）`（成人版 `陪同前來（可複選）`、越語 `Người đi cùng (có thể chọn nhiều)`），保留已釐清之 `optSelf`／`optPatientAbsent` 選項文案（`i18n.js?v=38`，commit `c138cd3`）。
   - 新增 `.identity-grid` 取代 inline flex，修正手機版（`≤520px`）`清除記憶` 折行撐高標籤導致輸入框上下錯位、`看診號` placeholder 截斷及 `年齡` 單獨拉滿整排的問題（`style.css?v=27`，commit `21a819b`）。
7. **《314風神學院》去 AI 味修文計畫與 35 篇文章原地清理**（`ARTICLE_STYLE_PLAN.md`、Blogger 後台）
   - 掃描全站 292 篇確認 2025–2026 指標暴衝為早年 3.5～4.5 倍，建立 [ARTICLE_STYLE_PLAN.md](ARTICLE_STYLE_PLAN.md)（emoji 不強求，鎖定破折號、`不是…而是…`、混搭隱喻、對稱模板與公式雞湯）。
   - 於 Blogger 後台完成全部 **19 篇內容文**（第一批 5 篇、第二批 11 篇、第三批 3 篇）原地修改，全數 **破折號歸零**。
   - 進一步掃描高亢／排比／「祕訣、魔法、關鍵」標題，完成 **6 篇降溫＋比喻收斂**（`0418`、`1111`、`0203`、`2026/09/blog-post.html`、`0321`、`0530`）及 **3 個「關鍵」標題調整**（`1028`、`cico`、`blog-post_10`）。
   - 追加掃描「每節硬發明新名詞／引號品牌詞」與雞湯結語口頭禪，完成 **5 篇拆名詞與去打架比喻**（`0707`、`0526`、`0120`、`1126`、`0217`）、**2 篇收尾清理**（`0819`、`0902`；確認全站 0 篇含 `最大的溫柔`／`擁抱天賦`／`行動指南：`），以及目錄索引頁 `2023/09/adhd.html` **8 處連結顯示文字同步**（保留全部 24/24 `href`）。
8. **`FAQ` 標籤與總入口去蕪存菁**（Blogger 後台）
   - 移除 `2024/02/blog-post.html`（《如何幫助孩子提升學習專注力與自我控制》）之 `FAQ` 標籤。
   - 重整 `2021/11/blog-post_13.html`（《常見問題整理》）為 **6 大主題門診總入口 ＋ 文末 1 行年齡標籤快捷**（共 41 連結、補入 2022–2026 主力文 14 篇、移除重複舊年齡分區與非剛需舊連結；原 2 張圖與 `FAQ` 標籤完整保留，破折號 0）。
   - 小幅增補 `2021/09/mph.html`（《MPH 長效藥物（專思達、利長能、思有得）三種比較》）：修正 4 處筆誤並統一「專思達」、補入 3 秒比較表（含「能否打開／咬碎」服用注意）與起效／退藥紀錄提醒、串連 `2022/09/adhd.html` 與 `2021/03/adhd.html`（保留 4 張原圖與原連結、標籤 `藥物`/`FAQ`）。
   - 輕量修正 `2025/09/adhd-odd.html`（《ADHD ODD 準則對策》）：文首補 1 句定位說明、修 4 處筆誤／舊標題並同步 4 處含破折號的舊連結標題（保留 99/99 `href`、標籤 `FAQ`、破折號 0）。
   - 於 `assets/search.js`（`v=26`）新增 `HUB_URLS` 軟降權（`score *= 0.65`），涵蓋 `2021/11/blog-post_13.html`、`2023/09/adhd.html`、`2025/09/adhd-odd.html`，避免純目錄／索引頁搶走 AI 推薦名額（仍可透過直接關鍵字搜到）。原圖片、署名、連結、網址與標籤皆完整保留（待 `sync-blog.yml` 同步更新 `data/posts.json`）。

---

## 2026-12-21｜叫號解耦、初診誤選複診修正、追問摘要重構 ＆ 看板推薦文章可點擊

### 完成項目

1. **衛教文章草稿進度**（`ARTICLE_LOG.md`）
   - 新增 ICNU/INCUP 任務啟動文章點子（`a3b6915`），並標記 P1 忘記吃藥文章（`8052cae`）與 P2 學習障礙文章（`b16a445`）完成草稿與潤飾。
2. **HIS 叫號事件（`patient_called`）與 `看診中` 狀態完全解耦**（`gas/SheetService.gs`、`assets/doctor.js`、`doctor.html`）
   - `parseTiming_`、`buildNewRowArray_` 與 `mergePlaceholderOnVisitNoEdit_` 新增 `calledMs` / `calledTime`（共存於 `TIMING_JSON`，維持 28 欄結構不變）。
   - 護理師按叫號不再強制結束上一位或提早進入 `看診中`，僅在未結案卡片頭部 `💳 HH:mm` 旁顯示橘黃色 `📢 HH:mm` 徽章；實際開始看診改由看板手動點 `▶ 看診` 控制（GAS **`@63`**，commit `be0f852`）。
3. **補回 `parseTiming_` 遺漏之 `age` 欄位**（`gas/SheetService.gs`）
   - 避免個案後續插卡、叫號或切換狀態重寫 `TIMING_JSON` 時遺失自填年齡（GAS **`@64`**，commit `38e1533`）。
4. **修正「誤選複診後補填初診表單」未升級初診與覆蓋補充問題**（`gas/SheetService.gs`）
   - `markFirstVisitFormDone_()` 新增 `shouldUpgradeToFirstVisit`（涵蓋 `""`、`插卡報到`、`複診`），收到初診 Google Form 回傳時自動升級 `就診類型` 為 `初診(表單直填)`；若原狀態仍在 `待看診` 同步轉為 `初診已問完`。
   - 若原 `OTHER_DETAIL` 已有非 SMDF 的家長補充文字，保留於 `\n---\n[原填寫補充] ...` 後方不洗掉（GAS **`@65`**，commit `cef5eaf`）。
5. **HIS 看診摘要拆開「紙本問卷需計分」與「評估／診斷證明」**（`assets/doctor.js`、`doctor.html`）
   - `formatChartSummary()` 於顯示層自動分離 `有帶紙本問卷需計分` 與證明內容（新舊紀錄皆適用），避免出現 `評估／診斷證明：有帶紙本問卷需計分；要給老師參考`（`doctor.js?v=49`，commit `a7ace12`）。
6. **`clinicalNote` / `condensedNote` Prompt 正向重構為「增量 vs 完整快照」**（`gas/AiService.gs`）
   - 解決多輪追問在 160 字內重複出現「家長補充／指出／待釐清」同義句連發問題：`clinicalNote` 改為接在既有紀錄後的新線索短語，`condensedNote` 在既有 `otherDetail` ＋ 本輪有新線索時即融合成 1 句 140 字內病歷摘要（GAS **`@66`**，commit `6b5390d`）。
7. **診間看板已推薦衛教文章改為可點擊新分頁連結**（`assets/doctor.js`、`doctor.html`）
   - 背景載入 `./data/posts.json` 建立 `postUrlMap`，點擊文章標題直接開新分頁前往部落格文章；右側 `複製` 按鈕維持純文字無網址（`doctor.js?v=50`，commit `e109dba`）。






---

## 2026-12-22｜叫號徽章保留顯示、一日一診配對／統計修正 ＆ AHK 狀態回報擴充

### 完成項目

1. **修正初診送出解構遺漏 `age` 導致無法跳轉問題**（commit `9a42d3d`）
   - 補齊 `submitFirstVisit` 的 `age` 解構，解除初診送出後的跳轉阻塞。
2. **已看診卡片保留淡灰 `📢 HH:mm` 叫號徽章**（`assets/doctor.js`、`doctor.html`）
   - 移除 `calledTime && r.status !== "已看診"` 隱藏限制：未結案維持橘黃色 `📢 HH:mm`，`已看診` 改以淡灰底框顯示，保留追溯性且不干擾視線（`doctor.js?v=51`，commit `fbc9ff7`）。
3. **移除 GAS `sessionSlot` 硬切限制，並將 `analytics.html` 改為一日一診中位數判定**（`gas/SheetService.gs`、`assets/analytics.js`、`analytics.html`）
   - `findActiveRowByQueueOrder_` 與 `findActiveRowByName_` 移除 `sessionSlot` 過濾（保留函式簽章不變），解決跨 12:30 / 13:00 / 17:30 / 18:00 拖診時漏標 `📢` 與插卡重複建卡問題（先 `clasp pull` 確認與雲端一致，GAS 部署更新至 **`@67`**）。
   - `assets/analytics.js` 新增 `rebuildDailySessionMap()`，改以當日所有報到時間的中位數判定整天診別（`< 12:30` 早診、`< 17:30` 午診、`≥ 17:30` 夜診），避免午診延至 19:30 被拆成兩診（`analytics.js?v=4`，commit `8b83067`）。
4. **擴充 `OpdPanel_Lib.ahk` 狀態回報、修正 `SOAPWideAI.ahk` 燈號 bug 並新增說明文件**（`OpdPanel_Lib.ahk`、`SOAPWideAI.ahk`、`OPD_PANEL_LIB.md`）
   - `OpdPanel_Lib.ahk`（維持 Big5 / CP950 編碼）：補上 `data.id` / `data.status`、新增 `OpdHttpPostJson()`（無 BOM UTF-8 bytes）、`OpdJsonEscape()`、`OpdSetStatus()`、`OpdStartConsult()`、`OpdMarkDone()`，並修正第 15 行註解漏掉 `;` 的問題。
   - `SOAPWideAI.ahk`（維持 Big5 / CP950 編碼）：於 `Button抓資料:` 開頭將 `PsychEduLamp` 歸零為灰燈，避免查無資料或提前 `Return` 時殘留上一位綠燈。
   - 新增 [OPD_PANEL_LIB.md](OPD_PANEL_LIB.md) 說明函式庫介面、編碼規範與 `SOAPWideAI.ahk` 按鈕串接範例。


---

## 2026-12-26｜院方識別與「引導」用詞統一、看板收折設定、初診表單預填 ＆ 記者會備料

### 完成項目

1. **前台與看板視覺收斂 ＆ 手機版破版修正**（`index.html`、`doctor.html`、`assets/style.css`、`assets/i18n.js`、`analytics.html`、`usage.html`）
   - 頂欄補上院方識別 `奇美醫療財團法人奇美醫院｜精神醫學部`，移除前台繁中／越語／成人版共 18 處殘留之 `《314風神學院》` 與 `調查表`（統一為 `看診前引導`／`衛教文章`／`送出`）。
   - `assets/style.css`（`?v=30`）新增 `.header-eyebrow`、`html/body` 橫向溢出保護、`.identity-grid > * { min-width: 0; }` 及 `.badge { white-space: nowrap; }`。
   - `doctor.html` 將低頻設定（初診模式、切換／開成人診、個案填寫網址、AI 用量、門診分析）收進原生 `<details>` 的 **`系統設定 ▾`** 摺疊選單，並保留所有原按鈕 ID（`40ada61`）。
   - `assets/doctor.js`（`?v=53`）將看板 `badgeText` 之 `狀況穩定，快速拿藥即可`（含舊版 `回診拿藥`）顯示縮短為 **`穩定拿藥`**、`⚠️ 自傷風險` → **`自傷警示`**、`⚠️ 同診號不同姓名` → **`⚠️ 撞號`**（試算表原值不變，`e264e20`、`de8eb9e`）。
   - 統一對齊 `index.html` / `doctor.html` / `analytics.html` / `usage.html` 之 `style.css?v=30`、`config.js?v=24`、`i18n.js?v=40`。
2. **初診 Google 表單自動預填姓名與看診號**（`assets/app.js`、`index.html`）
   - 確認兒童／青少年與成人兩份初診 Google Form 共用相同 `entry` ID（姓名 `entry.2055595166`、看診號 `entry.1238801548`）。
   - `submitFirstVisit()` 跳轉時自動帶入 `usp=pp_url` 與姓名／看診號（備用按鈕同步），免改 GAS 與試算表（`app.js?v=34`，`b69580c`）。
3. **記者會資料與離線展示版（皆加入 `.gitignore`，不上公開 Repo）**
   - 清理試算表 30 列非門診／測試資料並完成去識別化統計，整理內部筆記 `PRESS_LOG.md`、對外共同審閱版 `press_assets/記者會討論共同版.md`、資訊圖卡 `03_top5_infographic.png`、2 張構圖示意圖與 100% 離線展示版 `press_assets/demo_board.html`。


---

## 2026-12-31｜《314風神學院》全站 297 篇標題健檢與第一批 17 篇原地去 AI 味修正

### 完成項目

1. **全站 297 篇標題句型掃描與盤點**（`data/posts.json`、`ARTICLE_STYLE_PLAN.md`）
   - 量化比較 2025 前（215 篇）vs 2025–2026（82 篇）：引號強調詞 `「…」` 由 `2% → 27%`（×13.5）、冒號兩段式 `：` 由 `19% → 43%`（×2.3）、雞湯詞（溫柔／找回／接住）由 `0% → 6%`。
   - 建立完整 34 篇待改清單於 [ARTICLE_STYLE_PLAN.md](ARTICLE_STYLE_PLAN.md)（5 篇 Bug／錯漏字、12 篇 2026 AI 味、11 篇 2025 撞格式、6 篇 2019–2024）。
2. **透過瀏覽器完成 Blogger 第一批 17／17 篇標題修改並複查通過**（只改標題，不動內文／網址／標籤／圖片）
   - **標題 Bug／錯漏字（5/5）**：`網路與遊戲成癮（下）：同理與陪伴`、`不能輸的孩子，怎麼教`、`團體後效（Group contingencies）`、`中醫可以治療 ADHD 嗎？`、`如何不要成為全家的提醒裝置`。
   - **2026 最顯眼 AI 味（12/12）**：已全數改平改短（清單見 `ARTICLE_STYLE_PLAN.md`）。
   - **第二批（2025 撞格式 11/11 ＋ 2019–2024 6/6）**：全數 **34／34 篇**完成修改並於 Blogger 清單頁複查通過（保留核心臨床詞與年齡詞，零失敗）。
3. **搜尋命中率影響檢視**（`assets/search.js`）
   - 確認標題權重為 `+7～+10`（內文 `+1.5～+3`、標籤 `+6`），並兼負年齡加降權（`幼兒園/大班/學前`、`國中/高中/青春期`、`成人`）。
   - 第一批 16 篇核心關鍵字完整保留；僅 `孩子偷拿錢或別人的東西` 移除 `手機/衝動/物權`（仍存於內文與標籤）。

### 待辦／下一步
- [x] 完成全部 34 篇（Bug 5 ＋ 2026 12 ＋ 2025 11 ＋ 2019–2024 6）標題修改。
- [x] 觸發 `sync-blog.yml` 同步更新 `data/posts.json`。
