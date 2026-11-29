// AI Token 用量與費用紀錄頁邏輯

(function () {
  const PIN_STORAGE_KEY = "clinic_doctor_pin";

  const pinGate = document.getElementById("pin-gate");
  const pinInput = document.getElementById("pin-input");
  const pinBtn = document.getElementById("pin-btn");
  const pinError = document.getElementById("pin-error");
  const usageMain = document.getElementById("usage-main");
  const usageNotice = document.getElementById("usage-notice");
  const statsGrid = document.getElementById("stats-grid");
  const usageTbody = document.getElementById("usage-tbody");
  const refreshBtn = document.getElementById("refresh-usage-btn");

  let currentPin = "";

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showPinGate(errMsg) {
    usageMain.classList.add("hidden");
    pinGate.classList.remove("hidden");
    if (errMsg) {
      pinError.textContent = errMsg;
      pinError.classList.remove("hidden");
    } else {
      pinError.classList.add("hidden");
    }
    pinInput.focus();
  }

  function renderUsageData(json) {
    const s = json.summary || {};
    const thinkRatio =
      s.totalTokens > 0
        ? Math.round((s.totalThinkingTokens / s.totalTokens) * 100)
        : 0;

    statsGrid.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">今日預估費用</div>
        <div class="stat-value">NT$ ${(s.todayTwd || 0).toFixed(2)}</div>
        <div class="stat-sub">USD $${(s.todayUsd || 0).toFixed(4)}（今日 ${s.todayCalls || 0} 次呼叫）</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">累積總費用（預估）</div>
        <div class="stat-value">NT$ ${(s.totalTwd || 0).toFixed(2)}</div>
        <div class="stat-sub">USD $${(s.totalUsd || 0).toFixed(4)}（共 ${s.totalCalls || 0} 次呼叫）</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">累積 Total Tokens</div>
        <div class="stat-value">${(s.totalTokens || 0).toLocaleString()}</div>
        <div class="stat-sub">含 Thinking Tokens：${(s.totalThinkingTokens || 0).toLocaleString()}（佔 ${thinkRatio}%）</div>
      </div>
    `;

    const logs = json.logs || [];
    if (logs.length === 0) {
      usageTbody.innerHTML =
        '<tr><td colspan="9" style="text-align:center;color:#64748b;">尚無 AI 呼叫紀錄（自本次更新後開始記錄）。</td></tr>';
      return;
    }

    usageTbody.innerHTML = logs
      .map(
        (item) => `
      <tr>
        <td>${escapeHtml(item.date)} ${escapeHtml(item.time)}</td>
        <td>${escapeHtml(item.action)}</td>
        <td><code>${escapeHtml(item.model)}</code></td>
        <td class="num">${item.inputTokens.toLocaleString()}</td>
        <td class="num">${item.outputTokens.toLocaleString()}</td>
        <td class="num">${item.thinkingTokens.toLocaleString()}</td>
        <td class="num"><strong>${item.totalTokens.toLocaleString()}</strong></td>
        <td class="num">$${item.costUsd.toFixed(5)}</td>
        <td class="num">NT$ ${item.costTwd.toFixed(2)}</td>
      </tr>
    `
      )
      .join("");
  }

  async function loadUsage(pinValue, isSilentAuto = false) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      pinGate.classList.add("hidden");
      usageMain.classList.remove("hidden");
      usageNotice.classList.remove("hidden");
      usageNotice.textContent = "尚未設定 GAS_URL，無法讀取紀錄。";
      return;
    }

    currentPin = (pinValue || "").trim();
    if (!isSilentAuto) {
      pinBtn.disabled = true;
      pinBtn.textContent = "驗證中…";
    }
    usageNotice.classList.add("hidden");

    try {
      const resp = await fetch(
        `${gasUrl}?action=usage&pin=${encodeURIComponent(currentPin)}&t=${Date.now()}`
      );
      const json = await resp.json();
      if (json.unauthorized) {
        try {
          sessionStorage.removeItem(PIN_STORAGE_KEY);
        } catch (e) {}
        showPinGate(isSilentAuto ? "" : json.error || "密碼不正確，請再試一次。");
        return;
      }
      if (!json.ok) throw new Error(json.error || "讀取失敗");

      try {
        if (currentPin) sessionStorage.setItem(PIN_STORAGE_KEY, currentPin);
      } catch (e) {}
      pinGate.classList.add("hidden");
      usageMain.classList.remove("hidden");
      renderUsageData(json);
    } catch (err) {
      pinGate.classList.add("hidden");
      usageMain.classList.remove("hidden");
      usageNotice.classList.remove("hidden");
      usageNotice.textContent = "讀取用量紀錄失敗，請稍後再試。";
      usageTbody.innerHTML = "";
    } finally {
      pinBtn.disabled = false;
      pinBtn.textContent = "進入查看";
    }
  }

  function initAuth() {
    let savedPin = "";
    try {
      savedPin = sessionStorage.getItem(PIN_STORAGE_KEY) || "";
    } catch (e) {}

    if (savedPin) {
      loadUsage(savedPin, true);
    } else {
      showPinGate("");
    }

    const submitPin = () => loadUsage(pinInput.value, false);
    pinBtn.addEventListener("click", submitPin);
    pinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submitPin();
    });
  }

  refreshBtn.addEventListener("click", () => loadUsage(currentPin, true));
  initAuth();
})();
