// 醫師／護理共用診間即時看板邏輯

(function () {
  const pinGate = document.getElementById("pin-gate");
  const pinInput = document.getElementById("pin-input");
  const pinBtn = document.getElementById("pin-btn");
  const pinError = document.getElementById("pin-error");
  const gateFvCurrent = document.getElementById("gate-fv-current");
  const gateFvBtns = Array.from(document.querySelectorAll(".gate-fv-btn"));
  const dashboard = document.getElementById("dashboard");

  const doctorHeaderDesc = document.getElementById("doctor-header-desc");
  const DEFAULT_DOCTOR_DESC = doctorHeaderDesc ? doctorHeaderDesc.textContent : "";
  const modeNotice = document.getElementById("mode-notice");
  const clinicStatusBadge = document.getElementById("clinic-status-badge");
  const toggleClinicBtn = document.getElementById("toggle-clinic-btn");
  const openAdultClinicBtn = document.getElementById("open-adult-clinic-btn");
  const toggleClinicTypeBtn = document.getElementById("toggle-clinic-type-btn");
  const fvModeBadge = document.getElementById("fv-mode-badge");
  const toggleFvModeBtn = document.getElementById("toggle-fv-mode-btn");
  const patientUrlLink = document.getElementById("patient-url-link");
  const copyUrlBtn = document.getElementById("copy-url-btn");
  const roleBtns = Array.from(document.querySelectorAll(".role-btn"));
  const toggleQuickAddBtn = document.getElementById("toggle-quick-add-btn");
  const quickAddCard = document.getElementById("quick-add-card");
  const qaVisitNo = document.getElementById("qa-visit-no");
  const qaName = document.getElementById("qa-name");
  const qaType = document.getElementById("qa-type");
  const qaStatus = document.getElementById("qa-status");
  const qaNote = document.getElementById("qa-note");
  const qaSubmitBtn = document.getElementById("qa-submit-btn");

  const statActive = document.getElementById("stat-active");
  const statWaiting = document.getElementById("stat-waiting");
  const statFirstPending = document.getElementById("stat-first-pending");
  const statPaused = document.getElementById("stat-paused");
  const statDone = document.getElementById("stat-done");
  const statAvgWait = document.getElementById("stat-avg-wait");
  const statAvgConsult = document.getElementById("stat-avg-consult");

  const recordsList = document.getElementById("records-list");
  const filterSelect = document.getElementById("filter-status");
  const tagFilterSelect = document.getElementById("filter-tag");
  const searchInput = document.getElementById("search-input");
  const clearSearchBtn = document.getElementById("clear-search-btn");
  const refreshBtn = document.getElementById("refresh-btn");
  const notifyToggleBtn = document.getElementById("notify-toggle-btn");
  const toastStack = document.getElementById("toast-stack");
  const lockBtn = document.getElementById("lock-btn");
  const lastUpdated = document.getElementById("last-updated");

  const DEFAULT_TAGS = [
    "初診",
    "調藥",
    "行為/情緒長談",
    "證明/鑑定",
    "危機處置",
    "家庭會談",
  ];
  const pinnedNurseCardIds = new Set();
  const postUrlMap = new Map();

  function normalizeTitleKey(t) {
    return String(t || "").replace(/\s+/g, "").trim();
  }

  function loadPostUrlMap() {
    fetch("./data/posts.json", { cache: "no-cache" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const posts = data && Array.isArray(data.posts) ? data.posts : [];
        posts.forEach((p) => {
          if (p && p.title && p.url) {
            postUrlMap.set(normalizeTitleKey(p.title), p.url);
          }
        });
        if (
          postUrlMap.size > 0 &&
          dashboard &&
          !dashboard.classList.contains("hidden") &&
          typeof renderRecords === "function"
        ) {
          renderRecords();
        }
      })
      .catch(() => {});
  }
  loadPostUrlMap();
  const NOTIFY_STORAGE_KEY = "opd_intake_notify_enabled";
  let intakeNotifyEnabled = localStorage.getItem(NOTIFY_STORAGE_KEY) === "1";
  let hasBaselineSnapshot = false;
  let prevRecordSnapshotMap = new Map();

  const nowDemo = Date.now();
  const DEMO_RECORDS = [
    {
      id: "demo-1",
      timestamp: "09:15:10",
      visitType: "複診",
      queueOrder: 15,
      visitNo: "15號",
      childName: "王小明（示範）",
      parent: "媽媽",
      q1: "要與醫師討論",
      q2: "看狀況",
      medDays: "3",
      recentStatus: "狀況仍不穩定",
      issues: ["容易生氣、講不聽", "與家人爭執多／與手足爭執多"],
      selfHarm: false,
      otherDetail: "最近寫作業拖拉，吃藥後中午食慾比較差，想問是否需要調整劑量。",
      certDetail: "",
      recommendedTitles: ["「我沒空！」，當孩子困在過度專注的當下"],
      therapyNote:
        "治療標題：Re-educative Psychotherapy - 注意力轉移與執行功能因應策略\n相關內容記載：針對個案近期寫作業拖延與情緒煩躁情形，協助家長釐清注意力轉換困難之機轉，並引導建立分段任務與正向回饋等行為因應策略。",
      status: "看診中",
      doctorTags: ["調藥"],
      doctorNote: "",
      waitMinutes: 12.4,
      consultMinutes: null,
      pauseMinutes: null,
      totalMinutes: null,
      timing: {
        submitMs: nowDemo - 900000,
        firstConsultMs: nowDemo - 180000,
        segStartMs: nowDemo - 180000,
        pauseStartMs: 0,
        consultMs: 0,
        pauseMs: 0,
      },
      lang: "zh",
    },
    {
      id: "demo-2",
      timestamp: "09:20:05",
      visitType: "初診(專人問)",
      queueOrder: 18,
      visitNo: "18號",
      childName: "林小華（示範）",
      parent: "",
      q1: "",
      q2: "",
      medDays: "",
      recentStatus: "",
      issues: [],
      selfHarm: false,
      otherDetail: "",
      certDetail: "",
      recommendedTitles: [],
      therapyNote: "",
      status: "初診待問",
      doctorTags: ["初診"],
      doctorNote: "",
      waitMinutes: null,
      consultMinutes: null,
      pauseMinutes: null,
      totalMinutes: null,
      timing: {
        submitMs: nowDemo - 420000,
        segStartMs: 0,
        pauseStartMs: 0,
        consultMs: 0,
        pauseMs: 0,
      },
      lang: "zh",
    },
  ];

  let currentRecords = [];
  let clinicOpen = true;
  let clinicType = "child";
  let firstVisitMode = "self";
  let doctorTags = DEFAULT_TAGS.slice();
  let currentRole = "doctor";
  let sessionPin = "";
  let pinRequired = true;
  let pollTimer = null;
  let tickerTimer = null;
  let eventsBound = false;
  let mutationEpoch = 0;
  let focusedNoteId = "";
  let editingPatientId = "";

  const PIN_STORAGE_KEY = "clinic_doctor_pin";
  const ROLE_STORAGE_KEY = "clinic_dashboard_role";
  const TAG_FILTER_STORAGE_KEY = "clinic_dashboard_tag_filter";
  let selectedTagFilter = localStorage.getItem(TAG_FILTER_STORAGE_KEY) || "";

  function renderTagFilterOptions() {
    if (!tagFilterSelect) return;
    const uniqueTags = Array.from(
      new Set(doctorTags.map((t) => String(t || "").trim()).filter(Boolean))
    );
    if (selectedTagFilter.startsWith("only:") || selectedTagFilter.startsWith("exclude:")) {
      const savedTag = selectedTagFilter.replace(/^(only|exclude):/, "");
      if (savedTag && !uniqueTags.includes(savedTag)) {
        uniqueTags.push(savedTag);
      }
    }
    const onlyOptions = uniqueTags
      .map(
        (t) =>
          `<option value="only:${escapeHtml(t)}">僅看：${escapeHtml(t)}</option>`
      )
      .join("");
    const excludeOptions = uniqueTags
      .map(
        (t) =>
          `<option value="exclude:${escapeHtml(t)}">未標記：${escapeHtml(t)}</option>`
      )
      .join("");

    tagFilterSelect.innerHTML =
      `<option value="">🏷️ 全部標籤</option>` +
      (onlyOptions
        ? `<optgroup label="僅顯示有標記">${onlyOptions}</optgroup>`
        : "") +
      (excludeOptions
        ? `<optgroup label="排除已標記（找尚未處理）">${excludeOptions}</optgroup>`
        : "");
    tagFilterSelect.value = selectedTagFilter;
  }

  function formatVisitNo(raw) {
    const v = String(raw || "").trim();
    if (!v) return "";
    return /^\d+$/.test(v) ? `${v}號` : v;
  }

  function normalizeNameKey(name) {
    return String(name || "")
      .replace(/[\s\u3000]+/g, "")
      .toLowerCase();
  }

  function parseQueueNum(visitNo) {
    const m = String(visitNo || "").match(/\d+/);
    return m ? Number(m[0]) : 999999;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatMmSs(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function renderClinicStatus() {
    const isAdult = clinicType === "adult";
    if (clinicOpen) {
      clinicStatusBadge.className = "badge badge-stable";
      clinicStatusBadge.textContent = isAdult
        ? "🟢 成人診開放填寫中"
        : "🟢 兒青診開放填寫中";
      toggleClinicBtn.textContent = "點擊關閉填寫（下診）";
      if (openAdultClinicBtn) openAdultClinicBtn.classList.add("hidden");
      if (toggleClinicTypeBtn) {
        toggleClinicTypeBtn.classList.remove("hidden");
        toggleClinicTypeBtn.textContent = isAdult
          ? "切換為兒青診"
          : "切換為成人診";
      }
    } else {
      clinicStatusBadge.className = "badge badge-danger";
      clinicStatusBadge.textContent = "🔴 目前已關閉填寫（非門診時間）";
      toggleClinicBtn.textContent = "開兒青診（上診）";
      if (openAdultClinicBtn) {
        openAdultClinicBtn.classList.remove("hidden");
        openAdultClinicBtn.textContent = "開成人診（上診）";
      }
      if (toggleClinicTypeBtn) toggleClinicTypeBtn.classList.add("hidden");
    }
  }

  function renderFirstVisitMode() {
    if (!fvModeBadge || !toggleFvModeBtn) return;
    if (firstVisitMode === "staff") {
      fvModeBadge.className = "badge badge-discuss";
      fvModeBadge.textContent = "👩‍⚕️ 專人詢問";
      toggleFvModeBtn.textContent = "切換為掃碼自填";
    } else {
      fvModeBadge.className = "badge badge-first-visit";
      fvModeBadge.textContent = "📱 掃碼自填";
      toggleFvModeBtn.textContent = "切換為專人詢問";
    }
  }

  function applyRole(role) {
    currentRole = role === "nurse" ? "nurse" : "doctor";
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, currentRole);
    } catch (e) {}
    roleBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.role === currentRole);
    });
    renderRecords();
  }

  function stopTimers() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (tickerTimer) {
      clearInterval(tickerTimer);
      tickerTimer = null;
    }
  }

  let gateSelectedFvMode = "";

  function syncGateFvUi(selectedMode, serverMode) {
    const modeToSelect =
      selectedMode === "staff" || selectedMode === "self" ? selectedMode : "self";
    gateSelectedFvMode = modeToSelect;
    gateFvBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.fv === modeToSelect);
    });
    if (gateFvCurrent && serverMode) {
      gateFvCurrent.textContent =
        serverMode === "staff" ? "目前為 👩‍⚕️ 專人詢問" : "目前為 📱 掃碼自填";
    }
  }

  function lockDashboard(errMsg) {
    stopTimers();
    sessionPin = "";
    try {
      sessionStorage.removeItem(PIN_STORAGE_KEY);
    } catch (e) {}
    dashboard.classList.add("hidden");
    pinGate.classList.remove("hidden");
    pinInput.value = "";
    syncGateFvUi(firstVisitMode, firstVisitMode);
    if (errMsg) {
      pinError.textContent = errMsg;
      pinError.classList.remove("hidden");
    } else {
      pinError.classList.add("hidden");
    }
    pinInput.focus();
  }

  function unlockDashboard() {
    pinError.classList.add("hidden");
    pinGate.classList.add("hidden");
    dashboard.classList.remove("hidden");
    if (lockBtn) {
      lockBtn.classList.toggle("hidden", !pinRequired);
    }
    startDashboard();
  }

  async function doctorPost(payload, timeoutMs = 25000) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timerId = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;
    try {
      const resp = await fetch(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ ...payload, pin: sessionPin }),
        signal: controller ? controller.signal : undefined,
      });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const json = await resp.json();
      if (json.unauthorized) {
        lockDashboard("密碼已變更或驗證失效，請重新輸入。");
        throw new Error("unauthorized");
      }
      return json;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  function buildRecordSnapshot(r) {
    return {
      visitType: String(r.visitType || "").trim(),
      status: String(r.status || "").trim(),
      hasSummary: Boolean(String(r.otherDetail || "").trim()),
    };
  }

  function renderNotifyToggleBtn() {
    if (!notifyToggleBtn) return;
    notifyToggleBtn.textContent = intakeNotifyEnabled
      ? "🔔 初診通知：開"
      : "🔔 初診通知：關";
    notifyToggleBtn.style.background = intakeNotifyEnabled ? "#ecfdf5" : "";
    notifyToggleBtn.style.borderColor = intakeNotifyEnabled ? "#10b981" : "";
    notifyToggleBtn.style.color = intakeNotifyEnabled ? "#065f46" : "";
  }

  function showIntakeToast(title, body) {
    if (!toastStack) return;
    const el = document.createElement("div");
    el.className = "toast-item";
    el.innerHTML = `
      <div>
        <div class="toast-title">${escapeHtml(title)}</div>
        <div class="toast-body">${escapeHtml(body)}</div>
      </div>
      <button type="button" class="toast-close" aria-label="關閉">✕</button>
    `;
    el.querySelector(".toast-close").addEventListener("click", () => el.remove());
    toastStack.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 6500);
  }

  function sendIntakeNotification(title, body, tagKey) {
    if (!intakeNotifyEnabled) return;
    showIntakeToast(title, body);
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        const n = new Notification(title, {
          body: body,
          tag: tagKey || "opd-intake-" + Date.now(),
        });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      } catch (e) {}
    }
  }

  function checkIntakeNotifications(records) {
    const nextMap = new Map();
    records.forEach((r) => {
      if (r && r.id) {
        nextMap.set(r.id, buildRecordSnapshot(r));
      }
    });

    if (!hasBaselineSnapshot) {
      hasBaselineSnapshot = true;
      prevRecordSnapshotMap = nextMap;
      return;
    }

    if (intakeNotifyEnabled) {
      records.forEach((r) => {
        if (!r || !r.id) return;
        const cur = nextMap.get(r.id);
        const prev = prevRecordSnapshotMap.get(r.id);
        if (!cur || cur.status === "已看診") return;

        const who =
          [r.visitNo, r.childName].filter(Boolean).join(" ") || "未填姓名";
        const isFirst = cur.visitType.startsWith("初診");
        if (!isFirst) return;

        const becameDone =
          cur.status === "初診已問完" &&
          (!prev || prev.status !== "初診已問完");
        const gotSummary =
          cur.hasSummary && prev && !prev.hasSummary;
        if (becameDone || gotSummary) {
          const msg = cur.hasSummary
            ? `${cur.visitType}｜已回傳 SMDF 病歷整理`
            : `${cur.visitType}｜初診表單已問完`;
          sendIntakeNotification(
            `✨ 初診問卷完成｜${who}`,
            msg,
            `opd-first-${r.id}-${cur.hasSummary ? "smdf" : "done"}`
          );
        }
      });
    }

    prevRecordSnapshotMap = nextMap;
  }

  function applyServerState(json) {
    if (Array.isArray(json.records)) {
      checkIntakeNotifications(json.records);
      currentRecords = json.records;
    }
    if (typeof json.clinicOpen === "boolean") {
      clinicOpen = json.clinicOpen;
    }
    if (json.clinicType === "adult" || json.clinicType === "child") {
      clinicType = json.clinicType;
    }
    if (
      typeof json.clinicOpen === "boolean" ||
      json.clinicType === "adult" ||
      json.clinicType === "child"
    ) {
      renderClinicStatus();
    }
    if (json.firstVisitMode === "staff" || json.firstVisitMode === "self") {
      firstVisitMode = json.firstVisitMode;
      renderFirstVisitMode();
    }
    if (Array.isArray(json.doctorTags) && json.doctorTags.length > 0) {
      doctorTags = json.doctorTags;
      renderTagFilterOptions();
    }
    if (doctorHeaderDesc && json.publicConfig) {
      const customDesc = (json.publicConfig.MSG_DOCTOR_DESC || "").trim();
      doctorHeaderDesc.textContent = customDesc || DEFAULT_DOCTOR_DESC;
    }
    renderStats();
    renderRecords();
    lastUpdated.textContent =
      "最後更新：" + new Date().toLocaleTimeString("zh-TW", { hour12: false });
  }

  async function verifyAndEnter(pinValue, isSilentAuto) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    pinBtn.disabled = true;
    pinBtn.textContent = "驗證中…";
    pinError.classList.add("hidden");
    try {
      const bodyPayload = { action: "verifyPin", pin: pinValue };
      if (!isSilentAuto && (gateSelectedFvMode === "self" || gateSelectedFvMode === "staff")) {
        bodyPayload.firstVisitMode = gateSelectedFvMode;
      }
      const resp = await fetch(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(bodyPayload),
      });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const json = await resp.json();
      if (json.ok) {
        sessionPin = pinValue;
        pinRequired = json.pinRequired !== false;
        if (json.firstVisitMode === "staff" || json.firstVisitMode === "self") {
          firstVisitMode = json.firstVisitMode;
        }
        try {
          if (pinRequired && pinValue) {
            sessionStorage.setItem(PIN_STORAGE_KEY, pinValue);
          } else {
            sessionStorage.removeItem(PIN_STORAGE_KEY);
          }
        } catch (e) {}
        unlockDashboard();
        return true;
      } else {
        if (isSilentAuto) {
          try {
            sessionStorage.removeItem(PIN_STORAGE_KEY);
          } catch (e) {}
        } else {
          pinError.textContent = json.error || "密碼不正確，請再試一次。";
          pinError.classList.remove("hidden");
          pinInput.select();
        }
        return false;
      }
    } catch (err) {
      if (!isSilentAuto) {
        pinError.textContent = "連線驗證失敗，請檢查網路或 GAS 部署。";
        pinError.classList.remove("hidden");
      }
      return false;
    } finally {
      pinBtn.disabled = false;
      pinBtn.textContent = "進入看板";
    }
  }

  async function initAuth() {
    try {
      const savedRole = localStorage.getItem(ROLE_STORAGE_KEY);
      if (savedRole === "nurse" || savedRole === "doctor") {
        currentRole = savedRole;
      }
    } catch (e) {}
    roleBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.role === currentRole);
    });

    gateFvBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        syncGateFvUi(btn.dataset.fv, null);
      });
    });

    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      pinRequired = false;
      unlockDashboard();
      return;
    }

    pinBtn.addEventListener("click", () => {
      verifyAndEnter(pinInput.value.trim(), false);
    });
    pinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        verifyAndEnter(pinInput.value.trim(), false);
      }
    });

    let savedPin = "";
    try {
      savedPin = sessionStorage.getItem(PIN_STORAGE_KEY) || "";
    } catch (e) {}

    if (savedPin) {
      const entered = await verifyAndEnter(savedPin, true);
      if (entered) return;
    }

    pinBtn.disabled = true;
    pinBtn.textContent = "檢查設定中…";
    try {
      const resp = await fetch(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "checkPinStatus" }),
      });
      const json = await resp.json();
      if (json.ok) {
        if (json.firstVisitMode === "staff" || json.firstVisitMode === "self") {
          firstVisitMode = json.firstVisitMode;
          syncGateFvUi(firstVisitMode, firstVisitMode);
        }
        if (json.pinRequired === false) {
          pinRequired = false;
          unlockDashboard();
          return;
        }
      }
    } catch (err) {
      // Keep PIN gate visible
    } finally {
      pinBtn.disabled = false;
      pinBtn.textContent = "進入看板";
    }
    pinInput.focus();
  }

  async function fetchRecords(isPoll = false) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      modeNotice.classList.remove("hidden");
      modeNotice.innerHTML =
        "<strong>目前為預覽示範模式：</strong>尚未設定 <code>GAS_URL</code>，以下顯示為示範資料。";
      currentRecords = DEMO_RECORDS;
      renderStats();
      renderRecords();
      lastUpdated.textContent = "示範模式";
      return;
    }

    modeNotice.classList.add("hidden");
    const isAutoPoll = isPoll === true;
    if (isAutoPoll && (focusedNoteId || editingPatientId)) return;

    const startEpoch = mutationEpoch;
    try {
      const json = await doctorPost({ action: "getRecords" });
      if (startEpoch !== mutationEpoch) return;
      if (json.ok) {
        applyServerState(json);
      }
    } catch (err) {
      if (err.message === "unauthorized") return;
      modeNotice.classList.remove("hidden");
      modeNotice.textContent = "讀取資料失敗，請檢查網路或 GAS 部署權限。";
    }
  }

  function renderStats() {
    let active = 0;
    let waiting = 0;
    let firstPending = 0;
    let paused = 0;
    let done = 0;
    const waits = [];
    const consults = [];

    currentRecords.forEach((r) => {
      if (r.status === "看診中") active++;
      else if (r.status === "初診待問") firstPending++;
      else if (r.status === "測驗／問卷中") paused++;
      else if (r.status === "已看診") done++;
      else waiting++;

      if (typeof r.waitMinutes === "number" && !isNaN(r.waitMinutes)) {
        waits.push(r.waitMinutes);
      }
      if (typeof r.consultMinutes === "number" && !isNaN(r.consultMinutes)) {
        consults.push(r.consultMinutes);
      }
    });

    if (statActive) statActive.textContent = String(active);
    if (statWaiting) statWaiting.textContent = String(waiting);
    if (statFirstPending) statFirstPending.textContent = String(firstPending);
    if (statPaused) statPaused.textContent = String(paused);
    if (statDone) statDone.textContent = String(done);

    if (statAvgWait) {
      statAvgWait.textContent = waits.length
        ? (waits.reduce((a, b) => a + b, 0) / waits.length).toFixed(1)
        : "-";
    }
    if (statAvgConsult) {
      statAvgConsult.textContent = consults.length
        ? (consults.reduce((a, b) => a + b, 0) / consults.length).toFixed(1)
        : "-";
    }
  }

  function updateLiveTimers() {
    const now = Date.now();
    document.querySelectorAll(".live-timer-pill[data-start]").forEach((el) => {
      const base = Number(el.dataset.base || 0);
      const start = Number(el.dataset.start || 0);
      const kind = el.dataset.kind;
      const elapsed = base + (start ? Math.max(0, now - start) : 0);
      el.textContent =
        kind === "pause"
          ? `📝 測驗計時 ${formatMmSs(elapsed)}`
          : `⏱ 看診中 ${formatMmSs(elapsed)}`;
    });
  }

  function formatHolidayMed(q2) {
    if (q2 === "有") return "假日有服藥";
    if (q2 === "沒有") return "假日沒服藥";
    if (q2 === "看狀況") return "假日看狀況服藥";
    const condMatch = String(q2 || "").match(/^看狀況[（(](.+)[）)]$/);
    if (condMatch) return `假日看狀況服藥（${condMatch[1]}）`;
    if (q2 === "尚未服藥") return "尚未服藥";
    return q2 ? `假日服藥：${q2}` : "";
  }

  function getRocDateStr(dateStr) {
    const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      return `${Number(m[1]) - 1911}${m[2]}${m[3]}`;
    }
    const now = new Date();
    const rocY = now.getFullYear() - 1911;
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${rocY}${mm}${dd}`;
  }

  const HIS_SUMMARY_MAX_BYTES = 500;

  function stripEmojisForHis(str) {
    return String(str || "")
      .replace(
        /[\u{10000}-\u{10FFFF}\u2600-\u27BF\u231A-\u231B\u23E9-\u23FA\u25AA-\u25AB\u25B6\u25C0\u25FB-\u25FE\u2B50\u2B55\uFE00-\uFE0F\u200D\u20E3]/gu,
        ""
      )
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\s+([,，。；：、])/g, "$1")
      .trim();
  }

  function getBig5ByteLength(str) {
    let bytes = 0;
    for (const ch of String(str || "")) {
      bytes += ch.codePointAt(0) <= 0x7f ? 1 : 2;
    }
    return bytes;
  }

  function truncateBig5ByBytes(str, maxBytes, suffix = "…") {
    const text = String(str || "");
    if (maxBytes <= 0) return "";
    if (getBig5ByteLength(text) <= maxBytes) return text;
    const suffixBytes = getBig5ByteLength(suffix);
    if (maxBytes <= suffixBytes) {
      let cut = "";
      let used = 0;
      for (const ch of text) {
        const b = ch.codePointAt(0) <= 0x7f ? 1 : 2;
        if (used + b > maxBytes) break;
        cut += ch;
        used += b;
      }
      return cut;
    }
    const limit = maxBytes - suffixBytes;
    let result = "";
    let used = 0;
    for (const ch of text) {
      const chBytes = ch.codePointAt(0) <= 0x7f ? 1 : 2;
      if (used + chBytes > limit) break;
      result += ch;
      used += chBytes;
    }
    return result + suffix;
  }

  function splitOtherDetail(raw) {
    const text = String(raw || "").trim();
    if (!text) return { original: "", condensed: "" };
    const match = text.match(/(?:^|\n)\[HIS濃縮\]\s*([\s\S]*)$/);
    if (!match) return { original: text, condensed: "" };
    const original = text.slice(0, match.index).trim();
    const condensed = String(match[1] || "").trim();
    return { original, condensed };
  }

  function formatChartSummary(r, maxBytes = 0) {
    const clean = (s) => (maxBytes > 0 ? stripEmojisForHis(s) : String(s || ""));
    const headParts = [];
    if (r.parent) {
      const p = clean(r.parent);
      if (p) {
        if (p === "獨自前來" || p.endsWith("前來")) {
          headParts.push(p);
        } else {
          headParts.push(`${p}陪同`);
        }
      }
    }
    const medText = clean(formatHolidayMed(r.q2));
    if (medText) headParts.push(medText);

    const medDays = clean(String(r.medDays ?? "").trim());
    if (medDays) {
      headParts.push(`剩餘 ${medDays} 天藥物`);
    }

    const rawStatus =
      r.recentStatus === "表現不錯！狀況穩定"
        ? "近期狀況穩定"
        : r.recentStatus === "狀況仍不穩定"
        ? "近期狀況仍不穩定"
        : r.recentStatus || "";
    const baseStatus = clean(rawStatus);
    if (r.issues && r.issues.length > 0) {
      const issueStr = r.issues.map(clean).filter(Boolean).join("、");
      if (baseStatus && issueStr) headParts.push(`${baseStatus}（${issueStr}）`);
      else if (issueStr) headParts.push(issueStr);
      else if (baseStatus) headParts.push(baseStatus);
    } else if (baseStatus) {
      headParts.push(baseStatus);
    }

    const detailParts = splitOtherDetail(r.otherDetail);
    const detailSource = detailParts.condensed || detailParts.original;
    const cleanedDetail = detailSource
      ? clean(
          detailSource
            .replace(/\[(?:對話)?補充\]\s*|\[候診想法\]\s*/g, "")
            .split(/\n+/)
            .map((s) => s.trim().replace(/[。；，]+$/, ""))
            .filter(Boolean)
            .join("；")
        )
      : "";

    const tailParts = [];
    if (r.certDetail) {
      const certItems = clean(r.certDetail)
        .split(/[；;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const paperItems = certItems.filter((s) =>
        /有帶紙本問卷|交問卷|需計分/.test(s)
      );
      const realCertItems = certItems.filter(
        (s) => !/有帶紙本問卷|交問卷|需計分/.test(s)
      );
      if (realCertItems.length) {
        tailParts.push(`評估／診斷證明：${realCertItems.join("；")}`);
      }
      if (paperItems.length) {
        tailParts.push(paperItems.join("；"));
      }
    }

    const rocDate = getRocDateStr(r.date);
    const buildText = (detailStr) => {
      const allParts = [...headParts];
      if (detailStr) allParts.push(detailStr);
      allParts.push(...tailParts);
      return allParts.length ? `${rocDate} ${allParts.join(", ")}` : rocDate;
    };

    const fullText = buildText(cleanedDetail);
    if (!maxBytes || getBig5ByteLength(fullText) <= maxBytes) {
      return fullText;
    }

    // 超出 Big5 上限時優先保留結構化欄位（用藥／近期狀況／證明），僅精簡補充長文
    if (cleanedDetail) {
      const withoutDetail = buildText("");
      const sepBytes = headParts.length || tailParts.length ? 2 : 1; // ", " 或 " "
      const budget = maxBytes - getBig5ByteLength(withoutDetail) - sepBytes;
      if (budget > getBig5ByteLength("…")) {
        const trimmedDetail = truncateBig5ByBytes(cleanedDetail, budget, "…");
        const combined = buildText(trimmedDetail);
        if (getBig5ByteLength(combined) <= maxBytes) {
          return combined;
        }
      }
      if (getBig5ByteLength(withoutDetail) <= maxBytes) {
        return withoutDetail;
      }
    }

    return truncateBig5ByBytes(fullText, maxBytes, "…");
  }

  function formatRecommendedText(r) {
    if (!r.recommendedTitles || r.recommendedTitles.length === 0) return "";
    return `${getRocDateStr(r.date)}-已推薦衛教文章：${r.recommendedTitles.join(
      " ／ "
    )}`;
  }

  function renderRecommendedHtml(r) {
    if (!r.recommendedTitles || r.recommendedTitles.length === 0) return "";
    const linksHtml = r.recommendedTitles
      .map((rawTitle) => {
        const title = String(rawTitle || "").trim();
        const url = postUrlMap.get(normalizeTitleKey(title));
        if (url) {
          return `<a href="${escapeHtml(
            url
          )}" target="_blank" rel="noopener" style="color:#1f6f78;text-decoration:underline;text-underline-offset:2px;">${escapeHtml(
            title
          )}</a>`;
        }
        return escapeHtml(title);
      })
      .join(" ／ ");
    return `${escapeHtml(getRocDateStr(r.date))}-已推薦衛教文章：${linksHtml}`;
  }

  function parseFirstVisitSmdf(raw) {
    const text = String(raw || "").trim();
    if (!text) return null;
    const fields = [];
    text.split(/\n+/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const m = trimmed.match(/^(S|M|D|F|O1|O2)\s*[:：]\s*(.+)$/i);
      if (m) {
        const key = m[1].toUpperCase();
        const content = m[2].trim();
        fields.push({ key, line: `${key}: ${content}`, content });
      } else if (fields.length > 0) {
        fields[fields.length - 1].line += ` ${trimmed}`;
        fields[fields.length - 1].content += ` ${trimmed}`;
      }
    });
    return { full: text, fields };
  }

  function parseDualTherapyNote(raw) {
    const text = String(raw || "").trim();
    if (!text) return null;
    const parts = text
      .split(/\n\s*---\s*\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const supportive =
        parts.find((p) => /^治療標題：Supportive\b/i.test(p)) || parts[0];
      const reEducative =
        parts.find((p) => /^治療標題：Re-educative\b/i.test(p)) || parts[1];
      return { isDual: true, supportive, reEducative };
    }
    return { isDual: false, single: text };
  }

  async function copyWithFeedback(
    btn,
    text,
    defaultLabel,
    fallbackPrompt,
    successLabel = "已複製！"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = successLabel;
      setTimeout(() => (btn.textContent = defaultLabel), 1500);
    } catch (err) {
      prompt(fallbackPrompt, text);
    }
  }

  function getStatusRank(status) {
    switch (status) {
      case "看診中":
        return 0;
      case "測驗完成待看":
        return 1;
      case "初診已問完":
        return 2;
      case "待看診":
        return 3;
      case "初診待問":
        return 4;
      case "測驗／問卷中":
        return 5;
      case "已看診":
        return 6;
      default:
        return 3;
    }
  }

  function sortRecords(list) {
    return list.slice().sort((a, b) => {
      const ra = getStatusRank(a.status);
      const rb = getStatusRank(b.status);
      if (ra !== rb) return ra - rb;
      if (a.status === "已看診" && b.status === "已看診") {
        return (b.timing?.finishedMs || 0) - (a.timing?.finishedMs || 0);
      }
      const qa = Number(a.queueOrder) || 999999;
      const qb = Number(b.queueOrder) || 999999;
      if (qa !== qb) return qa - qb;
      return (a.timing?.submitMs || 0) - (b.timing?.submitMs || 0);
    });
  }

  function buildActionButtonsHtml(r) {
    const idAttr = escapeHtml(r.id);
    const hasConsult = (r.timing?.consultMs || 0) > 0;
    const isNurse = currentRole === "nurse";
    const mkBtn = (nextStatus, label, primary = false, title = "") =>
      `<button type="button" class="btn btn-sm ${
        primary ? "btn-primary" : "btn-quiet"
      } status-btn" style="width:auto;padding:4px 8px;font-size:0.78rem;" data-id="${idAttr}" data-next="${escapeHtml(
        nextStatus
      )}"${title ? ` title="${escapeHtml(title)}"` : ""}>${escapeHtml(
        label
      )}</button>`;
    const delBtn = `<button type="button" class="btn btn-sm btn-quiet delete-btn" style="width:auto;padding:4px 8px;font-size:0.78rem;color:#b91c1c;" data-id="${idAttr}" title="刪除此筆紀錄（不計入統計）" aria-label="刪除">🗑️</button>`;

    const consultLabel = hasConsult ? "▶ 續看" : "▶ 看診";
    const consultTitle = hasConsult ? "繼續看診" : "開始看診";

    if (r.status === "看診中") {
      return (
        mkBtn("已看診", "✓ 結束", true, "結束看診") +
        mkBtn("測驗／問卷中", "⏸ 測驗", false, "暫離去測驗／問卷") +
        delBtn
      );
    }
    if (r.status === "初診待問") {
      return (
        (isNurse
          ? mkBtn("初診已問完", "✅ 問完", true, "初診問完") +
            mkBtn("測驗／問卷中", "📝 測驗", false, "去測驗／問卷") +
            mkBtn("看診中", "▶ 看診", false, "開始看診")
          : mkBtn("看診中", "▶ 看診", true, "開始看診") +
            mkBtn("初診已問完", "✅ 問完", false, "初診問完") +
            mkBtn("測驗／問卷中", "📝 測驗", false, "去測驗／問卷")) + delBtn
      );
    }
    if (r.status === "測驗／問卷中") {
      return (
        (isNurse
          ? mkBtn("測驗完成待看", "✅ 測完", true, "測驗完成待看") +
            mkBtn("看診中", consultLabel, false, consultTitle) +
            mkBtn("已看診", "✓ 結束", false, "直接結束看診")
          : mkBtn("看診中", consultLabel, true, consultTitle) +
            mkBtn("測驗完成待看", "✅ 測完", false, "測驗完成待看") +
            mkBtn("已看診", "✓ 結束", false, "直接結束看診")) + delBtn
      );
    }
    if (r.status === "測驗完成待看") {
      return (
        mkBtn("看診中", consultLabel, true, consultTitle) +
        mkBtn("已看診", "✓ 結束", false, "直接結束看診") +
        delBtn
      );
    }
    if (r.status === "已看診") {
      return mkBtn("待看診", "↩ 恢復", false, "恢復為待看診") + delBtn;
    }
    // 待看診 or 初診已問完
    return (
      (isNurse
        ? mkBtn("測驗／問卷中", "📝 測驗", false, "去測驗／問卷") +
          mkBtn("看診中", "▶ 看診", true, "開始看診") +
          mkBtn("已看診", "✓ 結案", false, "直接標記已看診（純拿藥等）")
        : mkBtn("看診中", "▶ 看診", true, "開始看診") +
          mkBtn("測驗／問卷中", "📝 測驗", false, "去測驗／問卷") +
          mkBtn("已看診", "✓ 結案", false, "直接標記已看診（純拿藥等）")) + delBtn
    );
  }

  function getStatusMeta(r) {
    if (r.status === "看診中") {
      return {
        cardClass: "is-active-consult",
        badgeClass: "badge-active-consult",
        badgeText: "🟢 看診中",
      };
    }
    if (r.status === "測驗／問卷中") {
      return {
        cardClass: "is-paused-test",
        badgeClass: "badge-paused-test",
        badgeText: "📝 去測驗／問卷",
      };
    }
    if (r.status === "測驗完成待看") {
      return {
        cardClass: "is-test-ready",
        badgeClass: "badge-test-ready",
        badgeText: "✅ 測驗完成・等回診",
      };
    }
    if (r.status === "初診待問") {
      return {
        cardClass: "is-first-pending",
        badgeClass: "badge-first-visit",
        badgeText: "🆕 初診待問",
      };
    }
    if (r.status === "初診已問完") {
      return {
        cardClass: "",
        badgeClass: "badge-stable",
        badgeText: "✅ 初診已問完",
      };
    }
    if (r.status === "已看診") {
      return {
        cardClass: "is-done",
        badgeClass: "badge-stable",
        badgeText: "✓ 已看診",
      };
    }
    return {
      cardClass: "",
      badgeClass:
        r.q1 === "要與醫師討論" || r.recentStatus === "狀況仍不穩定"
          ? "badge-discuss"
          : "badge-stable",
      badgeText: (() => {
        const q1 = String(r.q1 || "").trim();
        if (q1 === "狀況穩定，快速拿藥即可" || q1 === "狀況穩定，回診拿藥即可") {
          return "穩定拿藥";
        }
        return q1 || r.recentStatus || "待看診";
      })(),
    };
  }

  async function transitionStatus(id, targetStatus) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    const prevRecords = currentRecords;
    const nowMs = Date.now();
    mutationEpoch++;
    pinnedNurseCardIds.delete(id);

    currentRecords = currentRecords.map((r) => {
      if (targetStatus === "看診中" && r.status === "看診中" && r.id !== id) {
        const seg = r.timing?.segStartMs ? nowMs - r.timing.segStartMs : 0;
        const totalConsult = (r.timing?.consultMs || 0) + seg;
        return {
          ...r,
          status: "已看診",
          consultMinutes: Math.round((totalConsult / 60000) * 10) / 10,
          timing: {
            ...(r.timing || {}),
            segStartMs: 0,
            consultMs: totalConsult,
            finishedMs: nowMs,
          },
        };
      }
      if (r.id !== id) return r;
      const t = { ...(r.timing || {}) };
      if (targetStatus === "初診已問完" || targetStatus === "待看診") {
        if (!t.intakeDoneMs && r.status === "初診待問") {
          t.intakeDoneMs = nowMs;
        }
      }
      if (targetStatus === "看診中") {
        t.segStartMs = nowMs;
        if (!t.firstConsultMs) t.firstConsultMs = nowMs;
      } else if (targetStatus === "測驗／問卷中") {
        if (t.segStartMs) {
          t.consultMs = (t.consultMs || 0) + (nowMs - t.segStartMs);
          t.segStartMs = 0;
        }
        t.pauseStartMs = nowMs;
      } else if (targetStatus === "測驗完成待看") {
        if (t.pauseStartMs) {
          t.pauseMs = (t.pauseMs || 0) + (nowMs - t.pauseStartMs);
          t.pauseStartMs = 0;
        }
      } else if (targetStatus === "已看診") {
        if (t.segStartMs) {
          t.consultMs = (t.consultMs || 0) + (nowMs - t.segStartMs);
          t.segStartMs = 0;
        }
        t.finishedMs = nowMs;
      }
      return { ...r, status: targetStatus, timing: t };
    });
    renderStats();
    renderRecords();

    if (targetStatus === "看診中") {
      const cardEl = Array.from(
        recordsList.querySelectorAll(".patient-card")
      ).find((el) => el.dataset.cardId === String(id));
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    if (!gasUrl) return;

    try {
      const json = await doctorPost({
        action: "transitionStatus",
        id,
        targetStatus,
        autoFinishOther: true,
      });
      if (!json.ok) throw new Error(json.error || "狀態更新失敗");
      mutationEpoch++;
      applyServerState(json);
    } catch (err) {
      currentRecords = prevRecords;
      renderStats();
      renderRecords();
      if (err.message !== "unauthorized") {
        alert("更新狀態失敗：" + err.message);
      }
    }
  }

  async function deleteRecord(id) {
    const rec = currentRecords.find((item) => item.id === id);
    const label = rec
      ? [rec.visitNo, rec.patientName].filter(Boolean).join(" ") ||
        rec.patientId ||
        "此筆個案"
      : "此筆個案";
    if (
      !confirm(
        `確定要刪除「${label}」嗎？\n刪除後會從試算表移除，不會計入任何統計，且無法復原。`
      )
    ) {
      renderRecords();
      return;
    }

    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    const prevRecords = currentRecords;
    mutationEpoch++;
    pinnedNurseCardIds.delete(id);
    currentRecords = currentRecords.filter((r) => r.id !== id);
    renderStats();
    renderRecords();

    if (!gasUrl) return;

    try {
      const json = await doctorPost({
        action: "deleteRecord",
        id,
      });
      if (!json.ok) throw new Error(json.error || "刪除失敗");
      mutationEpoch++;
      applyServerState(json);
    } catch (err) {
      currentRecords = prevRecords;
      renderStats();
      renderRecords();
      if (err.message !== "unauthorized") {
        alert("刪除失敗：" + err.message);
      }
    }
  }

  async function saveDoctorMeta(id, patch) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    mutationEpoch++;
    currentRecords = currentRecords.map((r) => {
      if (r.id !== id) return r;
      const next = { ...r };
      if (Array.isArray(patch.doctorTags)) next.doctorTags = patch.doctorTags;
      if (patch.doctorNote !== undefined) next.doctorNote = patch.doctorNote;
      if (patch.visitNo !== undefined) {
        next.visitNo = patch.visitNo;
        next.queueOrder = parseInt(patch.visitNo, 10) || 999999;
      }
      if (patch.childName !== undefined) next.childName = patch.childName;
      return next;
    });
    renderRecords();
    if (!gasUrl) {
      return;
    }
    try {
      const payload = { action: "updateDoctorMeta", id };
      if (Array.isArray(patch.doctorTags)) payload.doctorTags = patch.doctorTags;
      if (patch.doctorNote !== undefined) payload.doctorNote = patch.doctorNote;
      if (patch.visitNo !== undefined) payload.visitNo = patch.visitNo;
      if (patch.childName !== undefined) payload.childName = patch.childName;
      const json = await doctorPost(payload);
      if (!json.ok) throw new Error(json.error || "儲存失敗");
      mutationEpoch++;
      if (json.merged) {
        fetchRecords(false);
      }
    } catch (err) {
      if (err.message !== "unauthorized") {
        alert("儲存診間資料失敗，請稍後再試");
      }
    }
  }

  function renderRecords() {
    const filter = filterSelect.value;
    const filtered = currentRecords.filter((r) => {
      if (filter === "all") return true;
      if (filter === "active") return r.status !== "已看診";
      if (filter === "med_only") {
        const isFirst = String(r.visitType || "").startsWith("初診");
        const q1Str = String(r.q1 || "");
        const hasIssues =
          r.recentStatus === "狀況仍不穩定" ||
          (Array.isArray(r.issues) && r.issues.length > 0) ||
          Boolean(r.selfHarm);
        const isMedOnly =
          !isFirst &&
          !hasIssues &&
          (q1Str.includes("拿藥") || q1Str.includes("領藥"));
        return r.status !== "已看診" && isMedOnly;
      }
      return r.status === filter;
    });
    const tagFiltered = selectedTagFilter
      ? filtered.filter((r) => {
          const tags = Array.isArray(r.doctorTags) ? r.doctorTags : [];
          if (selectedTagFilter.startsWith("only:")) {
            return tags.includes(selectedTagFilter.slice(5));
          }
          if (selectedTagFilter.startsWith("exclude:")) {
            return !tags.includes(selectedTagFilter.slice(8));
          }
          return true;
        })
      : filtered;
    const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const searched = q
      ? tagFiltered.filter((r) =>
          `${r.visitNo || ""} ${r.childName || ""}`.toLowerCase().includes(q)
        )
      : tagFiltered;
    const list = sortRecords(searched);

    if (list.length === 0) {
      recordsList.innerHTML = `<div class="card" style="text-align:center;color:#64748b;">${
        q
          ? `找不到符合「${escapeHtml(q)}」的看診資料`
          : "目前沒有符合條件的看診登記資料"
      }</div>`;
      return;
    }

    const isDoctor = currentRole === "doctor";

    const activeRecordsAll = currentRecords.filter((x) => x.status !== "已看診");
    const activeQueueNamesMap = new Map();
    const activeNameIdsMap = new Map();
    activeRecordsAll.forEach((x) => {
      const qNum = parseQueueNum(x.visitNo);
      const nKey = normalizeNameKey(x.childName);
      if (qNum < 999999 && nKey) {
        if (!activeQueueNamesMap.has(qNum)) {
          activeQueueNamesMap.set(qNum, new Set());
        }
        activeQueueNamesMap.get(qNum).add(nKey);
      }
      if (nKey) {
        if (!activeNameIdsMap.has(nKey)) {
          activeNameIdsMap.set(nKey, []);
        }
        activeNameIdsMap.get(nKey).push(x.id);
      }
    });

    recordsList.innerHTML = list
      .map((r) => {
        const meta = getStatusMeta(r);
        const isFirst = String(r.visitType || "").startsWith("初診");
        const rQueueNum = parseQueueNum(r.visitNo);
        const rNameKey = normalizeNameKey(r.childName);
        const hasQueueNameConflict =
          r.status !== "已看診" &&
          rQueueNum < 999999 &&
          activeQueueNamesMap.has(rQueueNum) &&
          activeQueueNamesMap.get(rQueueNum).size > 1;
        const sameNamePeerIds =
          r.status !== "已看診" && rNameKey && activeNameIdsMap.has(rNameKey)
            ? activeNameIdsMap.get(rNameKey).filter((id) => id !== r.id)
            : [];
        const mergeTargetOptions =
          editingPatientId === r.id
            ? activeRecordsAll
                .filter((x) => x.id !== r.id)
                .map(
                  (x) =>
                    `<option value="${escapeHtml(x.id)}">${escapeHtml(
                      [x.visitNo, x.childName].filter(Boolean).join(" ") || "未填姓名"
                    )}</option>`
                )
                .join("")
            : "";
        const displayTitle =
          [r.visitNo, r.childName].filter(Boolean).join(" ") || "未填姓名";
        const isVi = r.lang === "vi";
        const hasPaperForm = /有帶紙本問卷|交問卷|需計分/.test(
          r.certDetail || ""
        );
        const checkinTime = (r.timing && r.timing.checkinTime) || "";
        const calledTime = (r.timing && r.timing.calledTime) || "";
        const patientAge = (r.timing && r.timing.age) || "";

        let liveTimerHtml = "";
        if (r.status === "看診中" && r.timing?.segStartMs) {
          liveTimerHtml = `<span class="live-timer-pill" data-kind="consult" data-base="${
            r.timing.consultMs || 0
          }" data-start="${r.timing.segStartMs}">⏱ 看診中 00:00</span>`;
        }

        const timeMetrics = [];
        if (typeof r.waitMinutes === "number") {
          timeMetrics.push(`等待 ${r.waitMinutes} 分`);
        }
        if (typeof r.consultMinutes === "number") {
          timeMetrics.push(`看診 ${r.consultMinutes} 分`);
        } else if ((r.timing?.consultMs || 0) > 0 && r.status !== "看診中") {
          timeMetrics.push(
            `已談 ${Math.round((r.timing.consultMs / 60000) * 10) / 10} 分`
          );
        }
        if (typeof r.pauseMinutes === "number") {
          timeMetrics.push(`測驗 ${r.pauseMinutes} 分`);
        }
        if (typeof r.totalMinutes === "number") {
          timeMetrics.push(`總計 ${r.totalMinutes} 分`);
        }

        const summaryText = isFirst ? "" : formatChartSummary(r);
        const detailParts = isFirst ? { original: "", condensed: "" } : splitOtherDetail(r.otherDetail);
        const hasCondensedRaw = Boolean(detailParts.condensed && detailParts.original);

        const firstSmdf = isFirst ? parseFirstVisitSmdf(r.otherDetail) : null;
        const firstSmdfHtml =
          isFirst && firstSmdf
            ? `<div style="margin-top:8px;padding:8px 12px;background:#f8fafc;border-left:3px solid #1f6f78;border-radius:6px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;flex-wrap:wrap;">
                  <strong style="color:#16535a;font-size:0.86rem;">📋 初診病歷整理</strong>
                  ${
                    isDoctor
                      ? `<button type="button" class="btn btn-quiet btn-sm copy-smdf-btn" data-smdf-id="${escapeHtml(
                          r.id
                        )}" data-smdf-key="ALL" data-default-label="複製全部" style="padding:2px 8px;font-size:0.75rem;">複製全部</button>`
                      : ""
                  }
                </div>
                ${
                  firstSmdf.fields.length > 0
                    ? `<div style="display:grid;gap:6px;">
                        ${firstSmdf.fields
                          .map(
                            (f) =>
                              `<div style="display:flex;align-items:flex-start;gap:8px;">
                                ${
                                  isDoctor
                                    ? `<button type="button" class="btn btn-quiet btn-sm copy-smdf-btn" data-smdf-id="${escapeHtml(
                                        r.id
                                      )}" data-smdf-key="${escapeHtml(
                                        f.key
                                      )}" data-default-label="複製 ${escapeHtml(
                                        f.key
                                      )}" style="width:auto;flex-shrink:0;min-width:56px;padding:2px 7px;font-size:0.74rem;margin-top:2px;">複製 ${escapeHtml(
                                        f.key
                                      )}</button>`
                                    : ""
                                }
                                <div style="flex:1;font-size:0.86rem;color:#334155;line-height:1.55;">${escapeHtml(
                                  isDoctor ? f.content : f.line
                                )}</div>
                              </div>`
                          )
                          .join("")}
                      </div>`
                    : `<div style="white-space:pre-line;font-size:0.86rem;color:#334155;line-height:1.55;">${escapeHtml(
                        firstSmdf.full
                      )}</div>`
                }
              </div>`
            : "";

        const bodyHtml = isFirst
          ? `<div>
              <div style="color:#475569;font-size:0.9rem;">
                <span>報到類型：<strong>${escapeHtml(r.visitType || "初診")}</strong></span>
                ${
                  r.intakeDoneTime
                    ? `<span style="margin-left:10px;">問完時間：${escapeHtml(
                        r.intakeDoneTime
                      )}</span>`
                    : ""
                }
              </div>
              ${firstSmdfHtml}
            </div>`
          : `<div>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                <div style="flex:1;color:${
                  r.issues && r.issues.length > 0 ? "#9a3412" : "#1e293b"
                };">${
                  hasCondensedRaw
                    ? `<span class="badge" style="margin-right:6px;background:#e0f2fe;color:#0369a1;font-size:0.72rem;padding:1px 6px;">AI濃縮</span>`
                    : ""
                }${escapeHtml(summaryText)}</div>
                ${
                  isDoctor
                    ? `<button type="button" class="btn btn-secondary btn-sm copy-summary-btn" data-summary-id="${escapeHtml(
                        r.id
                      )}" style="width:auto;flex-shrink:0;padding:3px 10px;font-size:0.8rem;">複製</button>`
                    : ""
                }
              </div>
              ${
                hasCondensedRaw
                  ? `<div style="margin-top:4px;">
                      <button type="button" class="btn btn-quiet btn-sm toggle-raw-detail-btn" style="padding:1px 8px;font-size:0.74rem;">展開原文</button>
                      <div class="raw-detail-box hidden" style="margin-top:6px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:0.82rem;color:#475569;white-space:pre-line;line-height:1.5;">${escapeHtml(
                        detailParts.original
                      )}</div>
                    </div>`
                  : ""
              }
            </div>`;

        const therapyBoxHtml =
          isDoctor && r.therapyNote
            ? (() => {
                const parsedNote = parseDualTherapyNote(r.therapyNote);
                if (!parsedNote) return "";
                if (parsedNote.isDual) {
                  const renderSubNote = (kind, label, content) => `
                    <div style="padding:6px 10px;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:8px;">
                        <span style="font-size:0.78rem;font-weight:700;color:#16535a;">${label}</span>
                        <button type="button" class="btn btn-quiet btn-sm copy-note-btn" data-note-id="${escapeHtml(
                          r.id
                        )}" data-note-kind="${kind}" data-default-label="複製 ${label}" style="padding:2px 8px;font-size:0.78rem;">複製 ${label}</button>
                      </div>
                      <div style="white-space:pre-line;font-size:0.86rem;color:#334155;line-height:1.5;">${escapeHtml(
                        content
                      )}</div>
                    </div>`;
                  return `<div style="margin-top:8px;padding:8px 12px;background:#f8fafc;border-left:3px solid #1f6f78;border-radius:6px;">
                    <div style="margin-bottom:6px;">
                      <strong style="color:#16535a;font-size:0.86rem;">🧠 心理治療紀錄草稿（雙軌）</strong>
                    </div>
                    <div style="display:grid;gap:8px;">
                      ${renderSubNote("supportive", "Supportive", parsedNote.supportive)}
                      ${renderSubNote("reEducative", "Re-educative", parsedNote.reEducative)}
                    </div>
                  </div>`;
                }
                return `<div style="margin-top:8px;padding:8px 12px;background:#f8fafc;border-left:3px solid #1f6f78;border-radius:6px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:8px;flex-wrap:wrap;">
                    <strong style="color:#16535a;font-size:0.86rem;">🧠 心理治療紀錄草稿</strong>
                    <div style="display:flex;gap:4px;">
                      <button type="button" class="btn btn-quiet btn-sm copy-note-btn" data-note-id="${escapeHtml(
                        r.id
                      )}" data-default-label="複製紀錄" style="padding:2px 8px;font-size:0.78rem;">複製紀錄</button>
                    </div>
                  </div>
                  <div style="white-space:pre-line;font-size:0.88rem;color:#334155;line-height:1.55;">${escapeHtml(
                    parsedNote.single
                  )}</div>
                </div>`;
              })()
            : "";

        const activeTagSet = new Set(r.doctorTags || []);
        const isAlwaysExpanded = isDoctor && r.status === "看診中";
        const isCompactCard = !isAlwaysExpanded;
        const isCardExpanded =
          isCompactCard &&
          (pinnedNurseCardIds.has(r.id) ||
            r.id === focusedNoteId ||
            r.id === editingPatientId);
        const compactActiveTagsHtml =
          isCompactCard && r.doctorTags && r.doctorTags.length > 0
            ? `<span class="compact-active-tags">${r.doctorTags
                .map(
                  (tag) =>
                    `<button type="button" class="tag-chip active" data-tag-id="${escapeHtml(
                      r.id
                    )}" data-tag="${escapeHtml(
                      tag
                    )}" style="padding:1px 7px;font-size:0.74rem;">${escapeHtml(
                      tag
                    )}</button>`
                )
                .join("")}</span>`
            : "";
        const compactPreviewText = isFirst
          ? `報到類型：${r.visitType || "初診"}${
              r.intakeDoneTime ? ` ｜ 問完 ${r.intakeDoneTime}` : ""
            }`
          : summaryText;
        const doctorMetaHtml = `<div class="doctor-meta-box">
            <div class="tag-chips" ${isDoctor ? "" : 'style="margin-bottom:0;"'}>
              ${doctorTags
                .map(
                  (tag) =>
                    `<button type="button" class="tag-chip ${
                      activeTagSet.has(tag) ? "active" : ""
                    }" data-tag-id="${escapeHtml(r.id)}" data-tag="${escapeHtml(
                      tag
                    )}">${escapeHtml(tag)}</button>`
                )
                .join("")}
            </div>
            ${
              isDoctor
                ? `<div class="doctor-note-row">
                <input type="text" class="doctor-note-input" data-dnote-id="${escapeHtml(
                  r.id
                )}" value="${escapeHtml(
                    r.doctorNote || ""
                  )}" placeholder="診間備註（選填，按 Enter 或點儲存寫入試算表）" />
                <button type="button" class="btn btn-secondary btn-sm save-dnote-btn" data-save-dnote-id="${escapeHtml(
                  r.id
                )}" style="width:auto;padding:6px 12px;font-size:0.8rem;">儲存</button>
              </div>`
                : ""
            }
          </div>`;

        return `
        <article class="patient-card ${
          r.selfHarm ? "is-danger" : meta.cardClass
        }${isCompactCard ? " is-compact" : ""}${
          isCardExpanded ? " is-expanded" : ""
        }" data-card-id="${escapeHtml(r.id)}">
          <div class="patient-head">
            <div class="${isCompactCard ? "compact-head-left" : ""}">
              <div>
                ${
                  editingPatientId === r.id
                    ? `<span class="patient-edit-inline">
                        <input type="text" class="patient-edit-input visit-no" data-edit-vno="${escapeHtml(
                          r.id
                        )}" value="${escapeHtml(
                        r.visitNo || ""
                      )}" placeholder="診號" aria-label="看診號" />
                        <input type="text" class="patient-edit-input child-name" data-edit-name="${escapeHtml(
                          r.id
                        )}" value="${escapeHtml(
                        r.childName || ""
                      )}" placeholder="姓名／暱稱" aria-label="姓名" />
                        <button type="button" class="btn btn-primary btn-sm save-patient-edit-btn" data-save-edit-id="${escapeHtml(
                          r.id
                        )}" style="width:auto;padding:3px 9px;font-size:0.78rem;">儲存</button>
                        <button type="button" class="btn btn-quiet btn-sm cancel-patient-edit-btn" data-cancel-edit-id="${escapeHtml(
                          r.id
                        )}" style="width:auto;padding:3px 8px;font-size:0.78rem;">取消</button>
                        ${
                          mergeTargetOptions
                            ? `<select class="merge-target-select" data-merge-src="${escapeHtml(
                                r.id
                              )}" style="width:auto;max-width:140px;padding:3px 6px;font-size:0.78rem;">
                                <option value="">併入其他筆…</option>
                                ${mergeTargetOptions}
                              </select>
                              <button type="button" class="btn btn-secondary btn-sm merge-into-btn" data-merge-src="${escapeHtml(
                                r.id
                              )}" style="width:auto;padding:3px 8px;font-size:0.78rem;">併入</button>`
                            : ""
                        }
                      </span>`
                    : `<span class="patient-name">${escapeHtml(
                        displayTitle
                      )}</span>
                      <button type="button" class="btn btn-quiet btn-sm edit-patient-btn" data-edit-id="${escapeHtml(
                        r.id
                      )}" title="修改看診號／姓名" aria-label="修改看診號或姓名" style="width:auto;padding:1px 6px;font-size:0.78rem;margin-left:2px;">✏️</button>`
                }
                <span style="color:#64748b;font-size:0.86rem;margin-left:8px;">
                  報到 ${escapeHtml((r.timestamp || "").slice(0, 5))}
                </span>
                ${
                  isFirst
                    ? `<span class="badge badge-first-visit" style="margin-left:6px;">初診</span>`
                    : ""
                }
                ${
                  isVi
                    ? `<span class="badge badge-lang-vi" style="margin-left:4px;">🇻🇳 越語</span>`
                    : ""
                }
                ${
                  r.selfHarm
                    ? `<span class="badge badge-danger" style="margin-left:4px;" title="個案勾選傷害自己，請優先關懷">自傷警示</span>`
                    : ""
                }
                ${
                  (() => {
                    const pStr = String(r.parent || "").trim();
                    return pStr && !pStr.includes("獨自") && pStr.endsWith("前來");
                  })()
                    ? `<span class="badge" style="margin-left:4px;background:#fef3c7;color:#92400e;font-weight:600;font-size:0.72rem;padding:2px 7px;" title="僅家屬前來">👤 僅家屬</span>`
                    : ""
                }
                ${
                  patientAge
                    ? `<span class="badge" style="margin-left:4px;background:#f1f5f9;color:#475569;font-weight:600;font-size:0.72rem;padding:2px 6px;" title="自填年齡">${escapeHtml(
                        patientAge
                      )}歲</span>`
                    : ""
                }
                ${
                  checkinTime
                    ? `<span class="badge" style="margin-left:4px;background:#e0f2fe;color:#0369a1;font-weight:600;font-size:0.72rem;padding:2px 7px;" title="健保卡插卡報到時間：${escapeHtml(
                        checkinTime
                      )}">💳 ${escapeHtml(checkinTime.slice(0, 5))}</span>`
                    : ""
                }
                ${
                  calledTime
                    ? `<span class="badge" style="margin-left:4px;${
                        r.status === "已看診"
                          ? "background:#f1f5f9;color:#64748b;border:1px solid #cbd5e1;"
                          : "background:#fef3c7;color:#92400e;border:1px solid #f59e0b;"
                      }font-weight:600;font-size:0.72rem;padding:2px 7px;" title="HIS 叫號時間：${escapeHtml(
                        calledTime
                      )}">📢 ${escapeHtml(calledTime.slice(0, 5))}</span>`
                    : ""
                }
                ${
                  hasPaperForm
                    ? `<span class="badge" style="margin-left:4px;background:#f8f4e8;color:#856404;font-weight:600;font-size:0.72rem;padding:2px 7px;">📋 交問卷</span>`
                    : ""
                }
                ${
                  hasQueueNameConflict
                    ? `<span class="badge badge-danger" style="margin-left:4px;" title="有另一位不同姓名的個案填了相同看診號，請核對">⚠️ 撞號</span>`
                    : ""
                }
                ${
                  sameNamePeerIds.length > 0
                    ? `<button type="button" class="btn btn-secondary btn-sm merge-same-name-btn" data-keep-id="${escapeHtml(
                        r.id
                      )}" data-drop-ids="${escapeHtml(
                        sameNamePeerIds.join(",")
                      )}" style="width:auto;margin-left:6px;padding:2px 8px;font-size:0.74rem;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;" title="將同姓名的重複紀錄合併進此筆">🔗 合併重複(${
                        sameNamePeerIds.length
                      })</button>`
                    : ""
                }
                ${compactActiveTagsHtml}
              </div>
              ${
                isCompactCard && compactPreviewText
                  ? `<div class="compact-preview-line${
                      r.issues && r.issues.length > 0 ? " has-issues" : ""
                    }">${escapeHtml(compactPreviewText)}</div>`
                  : ""
              }
            </div>
            <div class="action-btn-group">
              ${liveTimerHtml}
              <span class="badge ${meta.badgeClass}">${escapeHtml(
          meta.badgeText
        )}</span>
              ${buildActionButtonsHtml(r)}
            </div>
          </div>

          <div class="${
            isCompactCard ? "compact-expand-body" : ""
          }" style="font-size:0.94rem;line-height:1.65;">
            ${bodyHtml}
            ${
              timeMetrics.length > 0
                ? `<div style="margin-top:6px;font-size:0.82rem;color:#0f766e;font-weight:600;">⏱ ${escapeHtml(
                    timeMetrics.join(" ｜ ")
                  )}</div>`
                : ""
            }
            ${
              isDoctor &&
              r.recommendedTitles &&
              r.recommendedTitles.length > 0
                ? `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-top:4px;">
                    <div style="flex:1;color:#64748b;font-size:0.84rem;">${renderRecommendedHtml(
                      r
                    )}</div>
                    <button type="button" class="btn btn-quiet btn-sm copy-recommended-btn" data-rec-id="${escapeHtml(
                      r.id
                    )}" style="width:auto;flex-shrink:0;padding:2px 8px;font-size:0.78rem;">複製</button>
                  </div>`
                : ""
            }
            ${therapyBoxHtml}
            ${doctorMetaHtml}
          </div>
        </article>`;
      })
      .join("");

    updateLiveTimers();

    recordsList.querySelectorAll(".patient-card.is-compact").forEach((card) => {
      const cardId = card.dataset.cardId;
      card.addEventListener("click", (e) => {
        if (e.target.closest("button, a, input, .patient-edit-inline")) return;
        if (pinnedNurseCardIds.has(cardId)) {
          pinnedNurseCardIds.delete(cardId);
          if (focusedNoteId !== cardId) {
            card.classList.remove("is-expanded");
          }
        } else {
          pinnedNurseCardIds.add(cardId);
          card.classList.add("is-expanded");
        }
      });
    });

    recordsList.querySelectorAll(".status-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.disabled = true;
        transitionStatus(btn.dataset.id, btn.dataset.next);
      });
    });

    recordsList.querySelectorAll(".delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.disabled = true;
        deleteRecord(btn.dataset.id);
      });
    });

    recordsList.querySelectorAll(".toggle-raw-detail-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const box = btn.nextElementSibling;
        if (!box) return;
        const isHidden = box.classList.toggle("hidden");
        btn.textContent = isHidden ? "展開原文" : "收合原文";
      });
    });

    recordsList.querySelectorAll(".copy-summary-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = currentRecords.find(
          (item) => item.id === btn.dataset.summaryId
        );
        if (!rec) return;
        const fullText = formatChartSummary(rec);
        const textToCopy = formatChartSummary(rec, HIS_SUMMARY_MAX_BYTES);
        const wasTrimmed = textToCopy !== fullText;
        copyWithFeedback(
          btn,
          textToCopy,
          "複製",
          "請手動複製看診摘要：",
          wasTrimmed ? "已精簡(500B)複製！" : "已複製！"
        );
      });
    });

    recordsList.querySelectorAll(".copy-recommended-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = currentRecords.find(
          (item) => item.id === btn.dataset.recId
        );
        if (!rec) return;
        const text = stripEmojisForHis(formatRecommendedText(rec));
        if (!text) return;
        copyWithFeedback(
          btn,
          text,
          "複製",
          "請手動複製已推薦衛教文章："
        );
      });
    });

    recordsList.querySelectorAll(".tag-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const id = chip.dataset.tagId;
        const tag = chip.dataset.tag;
        const rec = currentRecords.find((item) => item.id === id);
        if (!rec) return;
        const set = new Set(rec.doctorTags || []);
        if (set.has(tag)) set.delete(tag);
        else set.add(tag);
        const nextTags = Array.from(set);
        chip.classList.toggle("active", set.has(tag));
        saveDoctorMeta(id, { doctorTags: nextTags });
      });
    });

    recordsList.querySelectorAll(".doctor-note-input").forEach((inp) => {
      const id = inp.dataset.dnoteId;
      inp.addEventListener("focus", () => {
        focusedNoteId = id;
      });
      inp.addEventListener("blur", () => {
        if (focusedNoteId === id) focusedNoteId = "";
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const saveBtn = recordsList.querySelector(
            `.save-dnote-btn[data-save-dnote-id="${id}"]`
          );
          if (saveBtn) saveBtn.click();
        }
      });
    });

    recordsList.querySelectorAll(".save-dnote-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.saveDnoteId;
        const inp = recordsList.querySelector(
          `.doctor-note-input[data-dnote-id="${id}"]`
        );
        if (!inp) return;
        btn.disabled = true;
        btn.textContent = "儲存中…";
        await saveDoctorMeta(id, { doctorNote: inp.value.trim() });
        btn.disabled = false;
        btn.textContent = "已儲存！";
        setTimeout(() => (btn.textContent = "儲存"), 1200);
      });
    });

    recordsList.querySelectorAll(".copy-smdf-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = currentRecords.find(
          (item) => item.id === btn.dataset.smdfId
        );
        if (!rec || !rec.otherDetail) return;
        const parsed = parseFirstVisitSmdf(rec.otherDetail);
        if (!parsed) return;
        const key = btn.dataset.smdfKey;
        const defaultLabel = btn.dataset.defaultLabel || "複製";
        if (key === "ALL") {
          copyWithFeedback(
            btn,
            stripEmojisForHis(parsed.full),
            defaultLabel,
            "請手動複製初診病歷整理："
          );
          return;
        }
        const field = parsed.fields.find((f) => f.key === key);
        if (!field) return;
        const cleaned = stripEmojisForHis(field.content);
        const textToCopy = truncateBig5ByBytes(cleaned, HIS_SUMMARY_MAX_BYTES);
        const wasTrimmed = textToCopy !== cleaned;
        copyWithFeedback(
          btn,
          textToCopy,
          defaultLabel,
          `請手動複製 ${key} 欄位：`,
          wasTrimmed ? "已精簡(500B)複製！" : "已複製！"
        );
      });
    });

    recordsList.querySelectorAll(".copy-note-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = currentRecords.find(
          (item) => item.id === btn.dataset.noteId
        );
        if (!rec || !rec.therapyNote) return;
        const parsedNote = parseDualTherapyNote(rec.therapyNote);
        if (!parsedNote) return;
        const kind = btn.dataset.noteKind;
        const textToCopy = parsedNote.isDual
          ? kind === "reEducative"
            ? parsedNote.reEducative
            : parsedNote.supportive
          : parsedNote.single;
        const defaultLabel = btn.dataset.defaultLabel || "複製紀錄";
        copyWithFeedback(
          btn,
          stripEmojisForHis(textToCopy),
          defaultLabel,
          "請手動複製心理治療紀錄："
        );
      });
    });

    recordsList.querySelectorAll(".edit-patient-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.editId;
        editingPatientId = id;
        pinnedNurseCardIds.add(id);
        renderRecords();
        const vNoInput = recordsList.querySelector(
          `.patient-edit-input.visit-no[data-edit-vno="${id}"]`
        );
        if (vNoInput) {
          vNoInput.focus();
          vNoInput.select();
        }
      });
    });

    recordsList.querySelectorAll(".cancel-patient-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        editingPatientId = "";
        renderRecords();
      });
    });

    recordsList.querySelectorAll(".save-patient-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.saveEditId;
        const vNoInp = recordsList.querySelector(
          `.patient-edit-input.visit-no[data-edit-vno="${id}"]`
        );
        const nameInp = recordsList.querySelector(
          `.patient-edit-input.child-name[data-edit-name="${id}"]`
        );
        const nextVNo = formatVisitNo(vNoInp ? vNoInp.value : "");
        const nextName = nameInp ? nameInp.value.trim() : "";
        if (!nextVNo && !nextName) {
          alert("看診號與姓名不能同時為空");
          return;
        }
        editingPatientId = "";
        saveDoctorMeta(id, { visitNo: nextVNo, childName: nextName });
      });
    });

    recordsList.querySelectorAll(".merge-same-name-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const keepId = btn.dataset.keepId;
        const dropIds = (btn.dataset.dropIds || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (!keepId || dropIds.length === 0) return;
        if (
          !confirm(
            `確定要將另外 ${dropIds.length} 筆同姓名的重複紀錄合併進這張卡片嗎？（合併後重複列會移除）`
          )
        ) {
          return;
        }
        mergeRecords(keepId, dropIds, btn);
      });
    });

    recordsList.querySelectorAll(".merge-into-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const srcId = btn.dataset.mergeSrc;
        const sel = recordsList.querySelector(
          `.merge-target-select[data-merge-src="${srcId}"]`
        );
        const keepId = sel ? sel.value : "";
        if (!keepId) {
          alert("請先選擇要併入的目標紀錄");
          return;
        }
        if (!confirm("確定將此筆內容併入選定的紀錄並移除此筆嗎？")) return;
        editingPatientId = "";
        mergeRecords(keepId, [srcId], btn);
      });
    });

    recordsList.querySelectorAll(".patient-edit-input").forEach((inp) => {
      inp.addEventListener("keydown", (e) => {
        const id = inp.dataset.editVno || inp.dataset.editName;
        if (e.key === "Enter") {
          e.preventDefault();
          const saveBtn = recordsList.querySelector(
            `.save-patient-edit-btn[data-save-edit-id="${id}"]`
          );
          if (saveBtn) saveBtn.click();
        } else if (e.key === "Escape") {
          e.preventDefault();
          editingPatientId = "";
          renderRecords();
        }
      });
    });
  }

  async function mergeRecords(keepId, dropIds, btnEl) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) return;
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "合併中…";
    }
    mutationEpoch++;
    try {
      const json = await doctorPost(
        { action: "mergeRecords", keepId, dropIds },
        15000
      );
      if (!json.ok) throw new Error(json.error || "合併失敗");
      mutationEpoch++;
      applyServerState(json);
    } catch (err) {
      if (err.message !== "unauthorized") {
        alert("合併紀錄失敗：" + err.message);
      }
      if (btnEl) {
        btnEl.disabled = false;
        renderRecords();
      }
    }
  }

  async function setClinicState(nextOpen, nextType) {
    if (toggleClinicBtn.disabled) return;
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      clinicOpen = nextOpen;
      if (nextType === "adult" || nextType === "child") clinicType = nextType;
      renderClinicStatus();
      return;
    }
    toggleClinicBtn.disabled = true;
    if (openAdultClinicBtn) openAdultClinicBtn.disabled = true;
    if (toggleClinicTypeBtn) toggleClinicTypeBtn.disabled = true;
    toggleClinicBtn.textContent = "切換中…";
    mutationEpoch++;
    try {
      const payload = { action: "setClinicOpen", open: nextOpen };
      if (nextType === "adult" || nextType === "child") {
        payload.clinicType = nextType;
      }
      const json = await doctorPost(payload, 12000);
      if (!json.ok) throw new Error(json.error || "切換失敗");
      mutationEpoch++;
      clinicOpen = Boolean(json.clinicOpen);
      if (json.clinicType === "adult" || json.clinicType === "child") {
        clinicType = json.clinicType;
      }
    } catch (err) {
      if (err.message !== "unauthorized") {
        alert("切換狀態失敗，請稍後再試");
      }
    } finally {
      toggleClinicBtn.disabled = false;
      if (openAdultClinicBtn) openAdultClinicBtn.disabled = false;
      if (toggleClinicTypeBtn) toggleClinicTypeBtn.disabled = false;
      renderClinicStatus();
    }
  }

  function toggleClinicOpen() {
    if (clinicOpen) {
      return setClinicState(false);
    }
    return setClinicState(true, "child");
  }

  async function toggleClinicType() {
    if (!toggleClinicTypeBtn || toggleClinicTypeBtn.disabled) return;
    const nextType = clinicType === "adult" ? "child" : "adult";
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      clinicType = nextType;
      renderClinicStatus();
      return;
    }
    toggleClinicTypeBtn.disabled = true;
    toggleClinicTypeBtn.textContent = "切換中…";
    mutationEpoch++;
    try {
      const json = await doctorPost(
        { action: "setClinicType", clinicType: nextType },
        12000
      );
      if (!json.ok) throw new Error(json.error || "切換失敗");
      mutationEpoch++;
      clinicType = json.clinicType === "adult" ? "adult" : "child";
    } catch (err) {
      if (err.message !== "unauthorized") {
        alert("切換診別失敗，請稍後再試");
      }
    } finally {
      toggleClinicTypeBtn.disabled = false;
      renderClinicStatus();
    }
  }

  async function toggleFirstVisitMode() {
    if (toggleFvModeBtn.disabled) return;
    const nextMode = firstVisitMode === "staff" ? "self" : "staff";
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      firstVisitMode = nextMode;
      renderFirstVisitMode();
      return;
    }
    toggleFvModeBtn.disabled = true;
    toggleFvModeBtn.textContent = "切換中…";
    mutationEpoch++;
    try {
      const json = await doctorPost(
        { action: "setFirstVisitMode", mode: nextMode },
        12000
      );
      if (!json.ok) throw new Error(json.error || "切換失敗");
      mutationEpoch++;
      firstVisitMode = json.firstVisitMode === "staff" ? "staff" : "self";
    } catch (err) {
      if (err.message !== "unauthorized") {
        alert("切換初診模式失敗，請稍後再試");
      }
    } finally {
      toggleFvModeBtn.disabled = false;
      renderFirstVisitMode();
    }
  }

  async function handleQuickAdd() {
    const rawVNo = qaVisitNo ? qaVisitNo.value.trim() : "";
    const formattedVNo = formatVisitNo(rawVNo);
    const name = qaName ? qaName.value.trim() : "";
    if (!formattedVNo && !name) {
      alert("請至少填寫看診號或姓名");
      return;
    }
    const isFirst = qaType ? qaType.value === "first" : true;
    const initStatus = qaStatus ? qaStatus.value : "待看診";
    const note = qaNote ? qaNote.value.trim() : "";

    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      currentRecords.unshift({
        id: "demo-" + Date.now(),
        timestamp: new Date().toTimeString().slice(0, 8),
        visitType: isFirst ? "初診(快速登錄)" : "複診(快速登錄)",
        queueOrder: parseInt(rawVNo, 10) || 999999,
        visitNo: formattedVNo,
        childName: name,
        status: initStatus,
        doctorTags: isFirst ? ["初診"] : [],
        doctorNote: note,
        timing: { submitMs: Date.now(), consultMs: 0, pauseMs: 0 },
      });
      renderStats();
      renderRecords();
      if (qaVisitNo) qaVisitNo.value = "";
      if (qaName) qaName.value = "";
      if (qaNote) qaNote.value = "";
      if (quickAddCard) quickAddCard.classList.add("hidden");
      return;
    }

    qaSubmitBtn.disabled = true;
    qaSubmitBtn.textContent = "登錄中…";
    mutationEpoch++;
    try {
      const json = await doctorPost({
        action: "quickAddPatient",
        visitNo: formattedVNo,
        childName: name,
        isFirstVisit: isFirst,
        initialStatus: initStatus,
        doctorNote: note,
      });
      if (!json.ok) throw new Error(json.error || "登錄失敗");
      mutationEpoch++;
      applyServerState(json);
      if (qaVisitNo) qaVisitNo.value = "";
      if (qaName) qaName.value = "";
      if (qaNote) qaNote.value = "";
      if (quickAddCard) quickAddCard.classList.add("hidden");
    } catch (err) {
      if (err.message !== "unauthorized") {
        alert("快速登錄失敗：" + err.message);
      }
    } finally {
      qaSubmitBtn.disabled = false;
      qaSubmitBtn.textContent = "確認登錄";
    }
  }

  function startDashboard() {
    const patientUrl = new URL("./", window.location.href).href;
    if (patientUrlLink) {
      patientUrlLink.href = patientUrl;
      patientUrlLink.textContent = patientUrl;
    }
    if (!eventsBound) {
      eventsBound = true;
      if (copyUrlBtn) {
        copyUrlBtn.addEventListener("click", () => {
          copyWithFeedback(
            copyUrlBtn,
            patientUrl,
            "複製網址",
            "請手動複製個案填寫網址："
          );
        });
      }
      if (lockBtn) {
        lockBtn.addEventListener("click", () => lockDashboard(""));
      }
      roleBtns.forEach((btn) => {
        btn.addEventListener("click", () => applyRole(btn.dataset.role));
      });
      if (toggleQuickAddBtn && quickAddCard) {
        toggleQuickAddBtn.addEventListener("click", () => {
          quickAddCard.classList.toggle("hidden");
          if (!quickAddCard.classList.contains("hidden") && qaVisitNo) {
            qaVisitNo.focus();
          }
        });
      }
      if (qaType && qaStatus) {
        qaType.addEventListener("change", () => {
          qaStatus.value =
            qaType.value === "first" ? "初診已問完" : "待看診";
        });
      }
      if (qaSubmitBtn) {
        qaSubmitBtn.addEventListener("click", handleQuickAdd);
      }
      if (searchInput) {
        const clearSearch = (keepFocus) => {
          searchInput.value = "";
          if (clearSearchBtn) clearSearchBtn.classList.add("hidden");
          renderRecords();
          if (keepFocus) searchInput.focus();
        };
        searchInput.addEventListener("input", () => {
          if (clearSearchBtn) {
            clearSearchBtn.classList.toggle("hidden", !searchInput.value);
          }
          renderRecords();
        });
        searchInput.addEventListener("keydown", (e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            clearSearch(false);
          }
        });
        if (clearSearchBtn) {
          clearSearchBtn.addEventListener("click", () => clearSearch(true));
        }
      }
    }
    renderClinicStatus();
    renderFirstVisitMode();
    fetchRecords(false);
    stopTimers();
    const interval = window.CLINIC_CONFIG?.POLL_INTERVAL_MS || 15000;
    pollTimer = setInterval(() => fetchRecords(true), interval);
    tickerTimer = setInterval(updateLiveTimers, 1000);
  }

  toggleClinicBtn.addEventListener("click", toggleClinicOpen);
  if (openAdultClinicBtn) {
    openAdultClinicBtn.addEventListener("click", () =>
      setClinicState(true, "adult")
    );
  }
  if (toggleClinicTypeBtn) {
    toggleClinicTypeBtn.addEventListener("click", toggleClinicType);
  }
  if (toggleFvModeBtn) {
    toggleFvModeBtn.addEventListener("click", toggleFirstVisitMode);
  }
  filterSelect.addEventListener("change", renderRecords);
  if (tagFilterSelect) {
    renderTagFilterOptions();
    tagFilterSelect.addEventListener("change", () => {
      selectedTagFilter = tagFilterSelect.value;
      localStorage.setItem(TAG_FILTER_STORAGE_KEY, selectedTagFilter);
      renderRecords();
    });
  }
  refreshBtn.addEventListener("click", () => fetchRecords(false));
  if (notifyToggleBtn) {
    renderNotifyToggleBtn();
    notifyToggleBtn.addEventListener("click", async () => {
      if (!intakeNotifyEnabled) {
        if ("Notification" in window && Notification.permission === "default") {
          try {
            await Notification.requestPermission();
          } catch (e) {}
        }
        intakeNotifyEnabled = true;
        localStorage.setItem(NOTIFY_STORAGE_KEY, "1");
        renderNotifyToggleBtn();
        if ("Notification" in window && Notification.permission === "granted") {
          showIntakeToast(
            "🔔 已開啟初診回傳通知",
            "初診病人完成表單或回傳 SMDF 病歷整理時，將顯示桌面通知與畫面提示。"
          );
        } else {
          showIntakeToast(
            "🔔 已開啟頁內初診提示",
            "瀏覽器尚未允許桌面通知（僅顯示頁內提示），可於網址列左側開啟通知權限。"
          );
        }
      } else {
        intakeNotifyEnabled = false;
        localStorage.setItem(NOTIFY_STORAGE_KEY, "0");
        renderNotifyToggleBtn();
      }
    });
  }

  initAuth();
})();
