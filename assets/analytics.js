// 門診營運與臨床分析頁邏輯

(function () {
  const PIN_STORAGE_KEY = "clinic_doctor_pin";

  const pinGate = document.getElementById("pin-gate");
  const pinInput = document.getElementById("pin-input");
  const pinBtn = document.getElementById("pin-btn");
  const pinError = document.getElementById("pin-error");
  const analyticsMain = document.getElementById("analytics-main");
  const analyticsNotice = document.getElementById("analytics-notice");

  const rangeBtns = Array.from(document.querySelectorAll(".range-btn"));
  const startDateInput = document.getElementById("start-date");
  const endDateInput = document.getElementById("end-date");
  const sessionFilter = document.getElementById("session-filter");
  const visitFilter = document.getElementById("visit-filter");
  const refreshBtn = document.getElementById("refresh-btn");
  const exportCsvBtn = document.getElementById("export-csv-btn");

  const kpiGrid = document.getElementById("kpi-grid");
  const sessionTbody = document.getElementById("session-tbody");
  const hourlyChart = document.getElementById("hourly-chart");
  const issuesChart = document.getElementById("issues-chart");
  const statusMix = document.getElementById("status-mix");
  const tagsSummary = document.getElementById("tags-summary");
  const articlesChart = document.getElementById("articles-chart");
  const longTbody = document.getElementById("long-tbody");

  let currentPin = "";
  let rawRecords = [];
  let dailySessionMap = new Map();

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDateYmd(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function setRangePreset(preset) {
    const now = new Date();
    const today = formatDateYmd(now);
    rangeBtns.forEach((b) =>
      b.classList.toggle("active", b.dataset.range === preset)
    );
    if (preset === "today") {
      startDateInput.value = today;
      endDateInput.value = today;
    } else if (preset === "7d") {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      startDateInput.value = formatDateYmd(s);
      endDateInput.value = today;
    } else if (preset === "30d") {
      const s = new Date(now);
      s.setDate(s.getDate() - 29);
      startDateInput.value = formatDateYmd(s);
      endDateInput.value = today;
    } else {
      startDateInput.value = "";
      endDateInput.value = "";
    }
  }

  function parseMinutes(timeStr) {
    const m = String(timeStr || "").match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function classifyMinutes(mins) {
    if (mins === null || mins === undefined || isNaN(mins)) return "未定";
    if (mins < 12 * 60 + 30) return "早診";
    if (mins < 17 * 60 + 30) return "午診";
    return "夜診";
  }

  function rebuildDailySessionMap(records) {
    const byDate = new Map();
    (records || []).forEach((r) => {
      const mins = parseMinutes(r.timestamp);
      if (mins === null || !r.date) return;
      if (!byDate.has(r.date)) byDate.set(r.date, []);
      byDate.get(r.date).push(mins);
    });
    dailySessionMap = new Map();
    byDate.forEach((arr, date) => {
      arr.sort((a, b) => a - b);
      const mid = Math.floor(arr.length / 2);
      const med =
        arr.length % 2 === 0 ? (arr[mid - 1] + arr[mid]) / 2 : arr[mid];
      dailySessionMap.set(date, classifyMinutes(med));
    });
  }

  function getSessionName(r) {
    if (r && typeof r === "object") {
      if (r.date && dailySessionMap.has(r.date)) {
        return dailySessionMap.get(r.date);
      }
      return classifyMinutes(parseMinutes(r.timestamp));
    }
    return classifyMinutes(parseMinutes(r));
  }

  function calcStats(nums) {
    const arr = nums
      .filter((n) => typeof n === "number" && !isNaN(n))
      .slice()
      .sort((a, b) => a - b);
    if (!arr.length) return { count: 0, avg: null, med: null, max: null };
    const sum = arr.reduce((a, b) => a + b, 0);
    const mid = Math.floor(arr.length / 2);
    const med =
      arr.length % 2 === 0 ? (arr[mid - 1] + arr[mid]) / 2 : arr[mid];
    return {
      count: arr.length,
      avg: Math.round((sum / arr.length) * 10) / 10,
      med: Math.round(med * 10) / 10,
      max: Math.round(arr[arr.length - 1] * 10) / 10,
    };
  }

  function fmtNum(val, suffix = "") {
    return val === null || val === undefined ? "-" : `${val}${suffix}`;
  }

  function getFilteredRecords() {
    const sess = sessionFilter.value;
    const vtype = visitFilter.value;
    return rawRecords.filter((r) => {
      if (sess !== "all" && getSessionName(r) !== sess) return false;
      const isFirst = String(r.visitType || "").startsWith("初診");
      if (vtype === "初診" && !isFirst) return false;
      if (vtype === "複診" && isFirst) return false;
      return true;
    });
  }

  function renderHbars(container, items, totalForPct, warnMode = false) {
    if (!items.length) {
      container.innerHTML =
        '<div style="color:#64748b;font-size:0.86rem;">此區間尚無資料</div>';
      return;
    }
    const maxVal = Math.max(...items.map((it) => it.val), 1);
    container.innerHTML = items
      .map((it) => {
        const w = Math.max(2, Math.round((it.val / maxVal) * 100));
        const pct =
          totalForPct > 0 ? ` (${Math.round((it.val / totalForPct) * 100)}%)` : "";
        return `<div class="hbar-row">
          <div class="hbar-label" title="${escapeHtml(it.label)}">${escapeHtml(
          it.label
        )}</div>
          <div class="hbar-track"><div class="hbar-fill${
            warnMode ? " warn" : ""
          }" style="width:${w}%;"></div></div>
          <div class="hbar-val">${escapeHtml(it.display || `${it.val}${pct}`)}</div>
        </div>`;
      })
      .join("");
  }

  function renderAll() {
    const list = getFilteredRecords();
    const total = list.length;
    const firstList = list.filter((r) =>
      String(r.visitType || "").startsWith("初診")
    );
    const followList = list.filter(
      (r) => !String(r.visitType || "").startsWith("初診")
    );
    const viCount = list.filter((r) => r.lang === "vi").length;
    const selfHarmCount = list.filter((r) => r.selfHarm).length;
    const certCount = list.filter((r) => r.hasCert).length;
    const isMedOnly = (q1) => {
      const s = String(q1 || "");
      return s.includes("拿藥") || s.includes("領藥");
    };
    const medOnlyCount = followList.filter((r) => isMedOnly(r.q1)).length;
    const notStartedCount = followList.filter(
      (r) => r.q1 === "尚未開始服藥"
    ).length;
    const discussCount = followList.filter(
      (r) => r.q1 && !isMedOnly(r.q1) && r.q1 !== "尚未開始服藥"
    ).length;

    const waitSt = calcStats(list.map((r) => r.waitMinutes));
    const consultSt = calcStats(list.map((r) => r.consultMinutes));
    const consultFirstSt = calcStats(firstList.map((r) => r.consultMinutes));
    const consultFollowSt = calcStats(followList.map((r) => r.consultMinutes));
    const pauseSt = calcStats(
      list.map((r) => r.pauseMinutes).filter((n) => typeof n === "number" && n > 0)
    );
    const totalSt = calcStats(list.map((r) => r.totalMinutes));

    const totalSessionKeys = new Set(
      list.map((r) => `${r.date}_${getSessionName(r)}`)
    );
    const totalSessions = totalSessionKeys.size;
    const avgPerSession =
      totalSessions > 0 ? Math.round((total / totalSessions) * 10) / 10 : 0;

    kpiGrid.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">總看診人次</div>
        <div class="stat-value">${total}</div>
        <div class="stat-sub">共 ${totalSessions} 診 · 平均 ${avgPerSession} 人/診<br>複診 ${followList.length} ｜ 初診 ${firstList.length}${
      viCount ? ` ｜ 🇻🇳 ${viCount}` : ""
    }</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">等待時間（分）</div>
        <div class="stat-value">${fmtNum(waitSt.avg)}</div>
        <div class="stat-sub">中位 ${fmtNum(waitSt.med)} ｜ 最久 ${fmtNum(
      waitSt.max
    )}（n=${waitSt.count}）</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">看診時間（分）</div>
        <div class="stat-value">${fmtNum(consultSt.avg)}</div>
        <div class="stat-sub">中位 ${fmtNum(consultSt.med)} ｜ 最久 ${fmtNum(
      consultSt.max
    )}<br>初診 ${fmtNum(consultFirstSt.avg)} ｜ 複診 ${fmtNum(
      consultFollowSt.avg
    )}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">測驗暫離（分）</div>
        <div class="stat-value">${fmtNum(pauseSt.avg)}</div>
        <div class="stat-sub">有測驗 ${pauseSt.count} 人 ｜ 最久 ${fmtNum(
      pauseSt.max
    )}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">總停留時間（分）</div>
        <div class="stat-value">${fmtNum(totalSt.avg)}</div>
        <div class="stat-sub">最久 ${fmtNum(totalSt.max)}（n=${
      totalSt.count
    }）</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">分流與風險</div>
        <div class="stat-value" style="font-size:1.15rem;">討論 ${discussCount} / 拿藥 ${medOnlyCount}</div>
        <div class="stat-sub">${
          notStartedCount ? `未服藥 ${notStartedCount} ｜ ` : ""
        }⚠️ 自傷 ${selfHarmCount} 人 ｜ 📄 證明 ${certCount} 人</div>
      </div>
    `;

    // 早午夜診對比
    const sessions = ["早診", "午診", "夜診"];
    sessionTbody.innerHTML = sessions
      .map((sName) => {
        const sub = list.filter((r) => getSessionName(r) === sName);
        const sessCount = new Set(sub.map((r) => r.date)).size;
        const perSess =
          sessCount > 0 ? Math.round((sub.length / sessCount) * 10) / 10 : "-";
        const fCount = sub.filter((r) =>
          String(r.visitType || "").startsWith("初診")
        ).length;
        const w = calcStats(sub.map((r) => r.waitMinutes));
        const c = calcStats(sub.map((r) => r.consultMinutes));
        return `<tr>
          <td><strong>${sName}</strong></td>
          <td class="num">${sessCount}</td>
          <td class="num">${sub.length} (${fCount})</td>
          <td class="num"><strong>${perSess}</strong></td>
          <td class="num">${fmtNum(w.avg)}</td>
          <td class="num">${fmtNum(w.max)}</td>
          <td class="num">${fmtNum(c.avg)}</td>
          <td class="num">${fmtNum(c.max)}</td>
        </tr>`;
      })
      .join("");

    // 各報到時段
    const hourMap = new Map();
    list.forEach((r) => {
      const m = String(r.timestamp || "").match(/^(\d{1,2}):/);
      if (!m) return;
      const h = m[1].padStart(2, "0") + ":00";
      if (!hourMap.has(h)) hourMap.set(h, { count: 0, waits: [] });
      const entry = hourMap.get(h);
      entry.count++;
      if (typeof r.waitMinutes === "number" && !isNaN(r.waitMinutes)) {
        entry.waits.push(r.waitMinutes);
      }
    });
    const hourItems = Array.from(hourMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([h, d]) => {
        const wAvg = d.waits.length
          ? Math.round(
              (d.waits.reduce((x, y) => x + y, 0) / d.waits.length) * 10
            ) / 10
          : null;
        return {
          label: h,
          val: d.count,
          display: `${d.count}人${wAvg !== null ? ` · 等${wAvg}分` : ""}`,
        };
      });
    renderHbars(hourlyChart, hourItems, 0, true);

    // 勾選問題排行
    const issueCounts = new Map();
    list.forEach((r) => {
      (r.issues || []).forEach((iss) => {
        issueCounts.set(iss, (issueCounts.get(iss) || 0) + 1);
      });
    });
    const issueItems = Array.from(issueCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([label, val]) => ({ label, val }));
    renderHbars(issuesChart, issueItems, followList.length || total);

    const stableCnt = followList.filter(
      (r) => r.recentStatus === "表現不錯！狀況穩定"
    ).length;
    const unstableCnt = followList.filter(
      (r) => r.recentStatus === "狀況仍不穩定"
    ).length;
    statusMix.innerHTML = `近期狀況（複診）：穩定 <strong>${stableCnt}</strong> 人 ｜ 仍不穩 <strong>${unstableCnt}</strong> 人`;

    // 診間標籤統計
    const tagCounts = new Map();
    list.forEach((r) => {
      (r.doctorTags || []).forEach((tg) => {
        tagCounts.set(tg, (tagCounts.get(tg) || 0) + 1);
      });
    });
    const tagHtml = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(
        ([tg, cnt]) =>
          `<span class="badge" style="background:#f1f5f9;color:#1e293b;margin:0 6px 6px 0;">${escapeHtml(
            tg
          )} <strong>${cnt}</strong></span>`
      )
      .join("");
    tagsSummary.innerHTML =
      tagHtml || '<span style="color:#64748b;">此區間尚無診間標籤紀錄</span>';

    // 推薦文章 Top 10
    const artCounts = new Map();
    list.forEach((r) => {
      (r.recommendedTitles || []).forEach((t) => {
        artCounts.set(t, (artCounts.get(t) || 0) + 1);
      });
    });
    const artItems = Array.from(artCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([label, val]) => ({ label, val, display: `${val} 次` }));
    renderHbars(articlesChart, artItems, 0);

    // 長時個案 Top 20
    const longRows = list
      .filter(
        (r) =>
          typeof r.totalMinutes === "number" ||
          typeof r.waitMinutes === "number" ||
          typeof r.consultMinutes === "number"
      )
      .slice()
      .sort(
        (a, b) =>
          (b.totalMinutes ?? b.waitMinutes ?? 0) -
          (a.totalMinutes ?? a.waitMinutes ?? 0)
      )
      .slice(0, 20);

    longTbody.innerHTML = longRows.length
      ? longRows
          .map(
            (r) => `<tr>
            <td>${escapeHtml(r.date)}</td>
            <td>${escapeHtml((r.timestamp || "").slice(0, 5))}</td>
            <td>${escapeHtml(getSessionName(r))}</td>
            <td>${escapeHtml(r.visitNo || "-")}</td>
            <td>${escapeHtml(r.visitType || "-")}</td>
            <td>${escapeHtml((r.doctorTags || []).join(" ")) || "-"}</td>
            <td class="num">${fmtNum(r.waitMinutes)}</td>
            <td class="num">${fmtNum(r.consultMinutes)}</td>
            <td class="num">${fmtNum(r.pauseMinutes)}</td>
            <td class="num"><strong>${fmtNum(r.totalMinutes)}</strong></td>
          </tr>`
          )
          .join("")
      : '<tr><td colspan="10" style="text-align:center;color:#64748b;">此區間尚無已結算時間紀錄</td></tr>';
  }

  function exportCsv() {
    const list = getFilteredRecords();
    if (!list.length) {
      alert("目前篩選條件沒有可匯出的資料");
      return;
    }
    const headers = [
      "日期",
      "報到時間",
      "診別",
      "就診類型",
      "狀態",
      "Q1看診狀況",
      "近期狀況",
      "勾選問題",
      "診間標籤",
      "等待(分)",
      "看診(分)",
      "測驗(分)",
      "總停留(分)",
      "語言",
    ];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [headers.map(esc).join(",")];
    list.forEach((r) => {
      lines.push(
        [
          r.date,
          (r.timestamp || "").slice(0, 5),
          getSessionName(r),
          r.visitType,
          r.status,
          r.q1,
          r.recentStatus,
          (r.issues || []).join("；"),
          (r.doctorTags || []).join(" "),
          r.waitMinutes ?? "",
          r.consultMinutes ?? "",
          r.pauseMinutes ?? "",
          r.totalMinutes ?? "",
          r.lang,
        ]
          .map(esc)
          .join(",")
      );
    });
    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `clinic-analytics-${startDateInput.value || "all"}-${
      endDateInput.value || "all"
    }.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function showPinGate(errMsg) {
    analyticsMain.classList.add("hidden");
    pinGate.classList.remove("hidden");
    if (errMsg) {
      pinError.textContent = errMsg;
      pinError.classList.remove("hidden");
    } else {
      pinError.classList.add("hidden");
    }
    pinInput.focus();
  }

  async function fetchAnalytics(pin, isSilentAuto = false) {
    const gasUrl = (window.CLINIC_CONFIG?.GAS_URL || "").trim();
    if (!gasUrl) {
      pinGate.classList.add("hidden");
      analyticsMain.classList.remove("hidden");
      analyticsNotice.textContent = "目前為離線模式（未設定 GAS_URL），無法讀取試算表資料。";
      analyticsNotice.classList.remove("hidden");
      rawRecords = [];
      rebuildDailySessionMap(rawRecords);
      renderAll();
      return;
    }

    if (!isSilentAuto && pinGate && !pinGate.classList.contains("hidden")) {
      pinBtn.disabled = true;
      pinBtn.textContent = "驗證中…";
      pinError.classList.add("hidden");
    }
    refreshBtn.disabled = true;
    refreshBtn.textContent = "載入中…";
    try {
      const resp = await fetch(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "getAnalytics",
          pin: pin,
          startDate: startDateInput.value || "",
          endDate: endDateInput.value || "",
        }),
      });
      const json = await resp.json();
      if (json.unauthorized) {
        try {
          sessionStorage.removeItem(PIN_STORAGE_KEY);
        } catch (e) {}
        currentPin = "";
        showPinGate(isSilentAuto ? "" : json.error || "密碼不正確，請重新輸入。");
        return;
      }
      if (!json.ok) {
        throw new Error(json.error || "讀取失敗");
      }
      currentPin = pin;
      try {
        if (pin) sessionStorage.setItem(PIN_STORAGE_KEY, pin);
      } catch (e) {}
      pinGate.classList.add("hidden");
      analyticsMain.classList.remove("hidden");
      analyticsNotice.classList.add("hidden");
      rawRecords = json.records || [];
      rebuildDailySessionMap(rawRecords);
      renderAll();
    } catch (err) {
      if (analyticsMain.classList.contains("hidden")) {
        showPinGate(`連線失敗：${err.message || err}`);
      } else {
        analyticsNotice.textContent = `載入失敗：${err.message || err}`;
        analyticsNotice.classList.remove("hidden");
      }
    } finally {
      pinBtn.disabled = false;
      pinBtn.textContent = "進入分析頁";
      refreshBtn.disabled = false;
      refreshBtn.textContent = "↻ 重新載入";
    }
  }

  rangeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setRangePreset(btn.dataset.range);
      fetchAnalytics(currentPin);
    });
  });

  startDateInput.addEventListener("change", () => {
    rangeBtns.forEach((b) => b.classList.remove("active"));
    fetchAnalytics(currentPin);
  });
  endDateInput.addEventListener("change", () => {
    rangeBtns.forEach((b) => b.classList.remove("active"));
    fetchAnalytics(currentPin);
  });
  sessionFilter.addEventListener("change", renderAll);
  visitFilter.addEventListener("change", renderAll);
  refreshBtn.addEventListener("click", () => fetchAnalytics(currentPin));
  exportCsvBtn.addEventListener("click", exportCsv);

  pinBtn.addEventListener("click", () => fetchAnalytics(pinInput.value.trim()));
  pinInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      fetchAnalytics(pinInput.value.trim());
    }
  });

  setRangePreset("7d");
  let savedPin = "";
  try {
    savedPin = sessionStorage.getItem(PIN_STORAGE_KEY) || "";
  } catch (e) {}
  if (savedPin) {
    fetchAnalytics(savedPin, true);
  } else {
    showPinGate("");
  }
})();
