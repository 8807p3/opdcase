/**
 * 兒青門診 看診前調查表 - Google Apps Script 後端
 *
 * 使用方式：
 * 1. 開啟一個新的 Google 試算表 -> 擴充功能 -> Apps Script
 * 2. 將此檔案內容完整貼上並儲存
 * 3. 點選「部署」->「新增部署作業」-> 類型選「網頁應用程式」
 *    - 執行身分：我
 *    - 誰可以存取：所有人
 * 4. 複製產生的網頁應用程式網址，貼入網站的 assets/config.js -> GAS_URL
 */

const SHEET_NAME = "門診登記";
const LOG_SHEET_NAME = "AI用量紀錄";
const ERROR_SHEET_NAME = "AI錯誤紀錄";
const CONFIG_SHEET_NAME = "Config";
const DEFAULT_DOCTOR_PIN = "58100";
const DEFAULT_DOCTOR_TAGS =
  "初診,調藥,行為/情緒長談,證明/鑑定,危機處置,家庭會談";
const GEMINI_MODEL = "gemini-3.8-flash";
const GEMINI_FALLBACK_MODEL = "gemini-2.5-flash";
const USD_TO_TWD = 32.5;
const MODEL_PRICING = {
  "gemini-4-hydrogen": { input: 1.5, output: 7.5 },
  "gemini-2.5-flash": { input: 0.3, output: 2.5 },
  "gemini-3.8-flash": { input: 0.75, output: 3.75 },
  "gemini-3.5-flash-lite": { input: 0.1, output: 0.4 },
  "gpt-6-luna": { input: 0.1, output: 0.5 },
};
const LOG_HEADERS = [
  "日期",
  "時間",
  "動作",
  "模型",
  "Input Tokens",
  "Output Tokens",
  "Thinking Tokens",
  "Total Tokens",
  "預估費用(USD)",
  "預估費用(TWD)",
];
const ERROR_HEADERS = ["日期", "時間", "動作", "模型", "錯誤階段", "錯誤訊息"];

const HEADERS = [
  "日期",
  "送出時間",
  "看診狀態",
  "就診類型",
  "叫號順序",
  "看診號",
  "姓名",
  "家長",
  "Q1看診狀況",
  "Q2假日服藥",
  "剩餘藥量(天)",
  "近期狀況",
  "勾選問題",
  "其他補充/對話",
  "評估/診斷證明",
  "心理治療紀錄",
  "推薦衛教文章",
  "初診問完時間",
  "開始看診時間",
  "結束看診時間",
  "等待時間(分)",
  "看診時間(分)",
  "測驗暫離(分)",
  "總停留時間(分)",
  "診間屬性",
  "診間備註",
  "計時狀態(系統)",
  "系統ID",
];

const COL = {
  DATE: 1,
  SUBMIT_TIME: 2,
  STATUS: 3,
  VISIT_TYPE: 4,
  QUEUE_ORDER: 5,
  VISIT_NO: 6,
  CHILD_NAME: 7,
  PARENT: 8,
  Q1: 9,
  Q2: 10,
  MED_DAYS: 11,
  RECENT_STATUS: 12,
  ISSUES: 13,
  OTHER_DETAIL: 14,
  CERT_DETAIL: 15,
  THERAPY_NOTE: 16,
  REC_TITLES: 17,
  INTAKE_DONE_TIME: 18,
  START_TIME: 19,
  END_TIME: 20,
  WAIT_MIN: 21,
  CONSULT_MIN: 22,
  PAUSE_MIN: 23,
  TOTAL_MIN: 24,
  DOCTOR_TAGS: 25,
  DOCTOR_NOTE: 26,
  TIMING_JSON: 27,
  ID: 28,
};

const CONFIG_DEFAULTS = [
  [
    "DOCTOR_PIN",
    DEFAULT_DOCTOR_PIN,
    "醫師／護理看板存取密碼（留空則不設密碼，修改後即時生效）",
  ],
  [
    "FIRST_VISIT_CHILD_URL",
    "",
    "初診線上表單網址（兒童青少年版）",
  ],
  [
    "FIRST_VISIT_ADULT_URL",
    "",
    "初診線上表單網址（大人版）",
  ],
  [
    "DOCTOR_TAGS",
    DEFAULT_DOCTOR_TAGS,
    "診間屬性標籤（以半形逗號分隔，看板即時同步）",
  ],
  [
    "MSG_HEADER_DESC",
    "",
    "問卷上方說明文字（留空則使用系統預設）",
  ],
  [
    "MSG_CLOSED_BANNER",
    "",
    "非門診時段暫停填寫提示（留空則使用系統預設）",
  ],
  [
    "MSG_FIRST_VISIT_SELF",
    "",
    "初診「掃碼自填」模式提示語（留空則使用系統預設）",
  ],
  [
    "MSG_FIRST_VISIT_STAFF",
    "",
    "初診「專人詢問」模式提示語（留空則使用系統預設）",
  ],
  [
    "MSG_FIRST_VISIT_DONE",
    "",
    "初診報到完成提示語（留空則使用系統預設）",
  ],
  [
    "MSG_FOLLOWUP_SENT",
    "",
    "複診送出成功頂端提示語（留空則使用系統預設）",
  ],
  [
    "MSG_DOCTOR_DESC",
    "",
    "診間看板上方說明／團隊提醒文字（留空則使用系統預設）",
  ],
  [
    "AI_MODEL",
    GEMINI_MODEL,
    "AI 模型（可填 gemini-3.8-flash / gpt-6-luna / gemini-4-hydrogen / gemini-2.5-flash / gemini-3.5-flash-lite）",
  ],
  [
    "AI_THINKING",
    "low",
    "思考強度（可填 off / low / medium / high；3.8/4 系列最低為 low，gpt-6-luna 填 off 即 none）",
  ],
];

const PUBLIC_CONFIG_KEYS = [
  "FIRST_VISIT_CHILD_URL",
  "FIRST_VISIT_ADULT_URL",
  "MSG_HEADER_DESC",
  "MSG_CLOSED_BANNER",
  "MSG_FIRST_VISIT_SELF",
  "MSG_FIRST_VISIT_STAFF",
  "MSG_FIRST_VISIT_DONE",
  "MSG_FOLLOWUP_SENT",
  "MSG_DOCTOR_DESC",
];

function formatSheetHeader_(sheet) {
  sheet.appendRow(HEADERS);
  sheet.setFrozenRows(1);
  const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
  headerRange
    .setBackground("#1f6f78")
    .setFontColor("#ffffff")
    .setFontWeight("bold");
  sheet.getRange("B:B").setNumberFormat("@");
  sheet.getRange("F:F").setNumberFormat("@");
  sheet.getRange("R:T").setNumberFormat("@");
  sheet.getRange("AA:AB").setNumberFormat("@");
  sheet.getRange("N:Q").setWrap(true);
  sheet.getRange("Y:Z").setWrap(true);
}

function getSpreadsheet_() {
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    const props = PropertiesService.getScriptProperties();
    let ssId = props.getProperty("SPREADSHEET_ID");
    if (ssId) {
      ss = SpreadsheetApp.openById(ssId);
    } else {
      ss = SpreadsheetApp.create("兒青門診登記表");
      props.setProperty("SPREADSHEET_ID", ss.getId());
    }
  }
  return ss;
}

function getOrCreateConfigSheet_(ss) {
  let configSheet = ss.getSheetByName(CONFIG_SHEET_NAME);
  if (!configSheet) {
    configSheet = ss.insertSheet(CONFIG_SHEET_NAME);
    configSheet.appendRow(["參數名稱", "參數值", "說明"]);
    configSheet.setFrozenRows(1);
    configSheet
      .getRange(1, 1, 1, 3)
      .setBackground("#1f6f78")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
    configSheet.getRange("B:B").setNumberFormat("@");
    CONFIG_DEFAULTS.forEach((row) => configSheet.appendRow(row));
    configSheet.setColumnWidth(1, 210);
    configSheet.setColumnWidth(2, 320);
    configSheet.setColumnWidth(3, 460);
    return configSheet;
  }

  // 自動補齊新版缺少的設定列，不覆蓋既有設定值
  const rows = configSheet.getDataRange().getValues();
  const existingKeys = {};
  for (let i = 1; i < rows.length; i++) {
    const k = String(rows[i][0] || "").trim();
    if (k) existingKeys[k] = true;
  }
  const missing = CONFIG_DEFAULTS.filter((row) => !existingKeys[row[0]]);
  if (missing.length > 0) {
    configSheet.getRange("B:B").setNumberFormat("@");
    missing.forEach((row) => configSheet.appendRow(row));
  }
  return configSheet;
}

function getConfigMap_() {
  const ss = getSpreadsheet_();
  const configSheet = getOrCreateConfigSheet_(ss);
  const rows = configSheet.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || "").trim();
    if (!key) continue;
    const rawVal = rows[i][1];
    map[key] = rawVal === null || rawVal === undefined ? "" : String(rawVal).trim();
  }
  return map;
}

function getPublicConfig_(configMap) {
  const map = configMap || getConfigMap_();
  const out = {};
  PUBLIC_CONFIG_KEYS.forEach((k) => {
    out[k] = map[k] || "";
  });
  return out;
}

function getDoctorTags_(configMap) {
  const map = configMap || getConfigMap_();
  const raw = map.DOCTOR_TAGS || DEFAULT_DOCTOR_TAGS;
  return raw
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function getOrCreateSheet_() {
  const ss = getSpreadsheet_();
  getOrCreateConfigSheet_(ss);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (sheet && sheet.getLastRow() > 0) {
    const colCount = sheet.getLastColumn();
    const lastHeader = String(sheet.getRange(1, colCount).getValue() || "");
    const firstHeader = String(sheet.getRange(1, 1).getValue() || "");
    if (
      firstHeader === "ID" ||
      colCount !== HEADERS.length ||
      lastHeader !== "系統ID"
    ) {
      // 舊版欄位格式自動備份，建立新版 28 欄格式
      const baseBackup =
        "門診登記_舊版_" +
        Utilities.formatDate(new Date(), "Asia/Taipei", "MMdd_HHmm");
      let backupName = baseBackup;
      let seq = 2;
      while (ss.getSheetByName(backupName)) {
        backupName = `${baseBackup}_${seq++}`;
      }
      sheet.setName(backupName);
      sheet = null;
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    formatSheetHeader_(sheet);
  } else if (sheet.getLastRow() === 0) {
    formatSheetHeader_(sheet);
  }
  return sheet;
}

function getDoctorPin_() {
  const map = getConfigMap_();
  return map.DOCTOR_PIN !== undefined ? map.DOCTOR_PIN : "";
}

function verifyDoctorPin_(providedPin) {
  const expected = getDoctorPin_();
  if (!expected) return true;
  if (String(providedPin || "").trim() === expected) return true;
  Utilities.sleep(300);
  return false;
}

function requireDoctorAuth_(providedPin) {
  if (!verifyDoctorPin_(providedPin)) {
    return jsonResponse_({
      ok: false,
      unauthorized: true,
      error: "密碼不正確或未授權存取",
    });
  }
  return null;
}

function withSheetLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function isClinicOpen_() {
  const val = PropertiesService.getScriptProperties().getProperty("CLINIC_OPEN");
  return val !== "false";
}

function getClinicType_() {
  const val = PropertiesService.getScriptProperties().getProperty("CLINIC_TYPE");
  return val === "adult" ? "adult" : "child";
}

function getFirstVisitMode_() {
  const val = PropertiesService.getScriptProperties().getProperty(
    "FIRST_VISIT_MODE"
  );
  return val === "staff" ? "staff" : "self";
}

function formatHms_(ms) {
  return Utilities.formatDate(new Date(ms), "Asia/Taipei", "HH:mm:ss");
}

