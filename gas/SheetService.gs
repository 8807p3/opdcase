function formatCellDate_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, "Asia/Taipei", "yyyy-MM-dd");
  }
  return String(val || "").trim();
}

function formatCellTime_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, "Asia/Taipei", "HH:mm:ss");
  }
  return String(val || "").trim();
}

function roundMin_(ms) {
  if (!ms || ms <= 0) return "";
  return Math.round((ms / 60000) * 10) / 10;
}

function parseQueueOrder_(visitNo) {
  const m = String(visitNo || "").match(/\d+/);
  return m ? Number(m[0]) : 999999;
}

function parseTiming_(rawJson, dateStr, submitTimeStr) {
  if (rawJson) {
    try {
      const parsed = JSON.parse(String(rawJson));
      if (parsed && typeof parsed === "object") {
        return {
          submitMs: Number(parsed.submitMs) || 0,
          intakeDoneMs: Number(parsed.intakeDoneMs) || 0,
          firstConsultMs: Number(parsed.firstConsultMs) || 0,
          segStartMs: Number(parsed.segStartMs) || 0,
          pauseStartMs: Number(parsed.pauseStartMs) || 0,
          finishedMs: Number(parsed.finishedMs) || 0,
          consultMs: Number(parsed.consultMs) || 0,
          pauseMs: Number(parsed.pauseMs) || 0,
          lang: String(parsed.lang || "zh"),
        };
      }
    } catch (e) {}
  }
  let fallbackSubmit = 0;
  if (dateStr && submitTimeStr) {
    const t = submitTimeStr.length === 5 ? `${submitTimeStr}:00` : submitTimeStr;
    const d = new Date(`${dateStr}T${t}+08:00`);
    if (!isNaN(d.getTime())) fallbackSubmit = d.getTime();
  }
  return {
    submitMs: fallbackSubmit,
    intakeDoneMs: 0,
    firstConsultMs: 0,
    segStartMs: 0,
    pauseStartMs: 0,
    finishedMs: 0,
    consultMs: 0,
    pauseMs: 0,
    lang: "zh",
  };
}

function buildRecordsList_(sheet, filterDate) {
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];

  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rowDate = formatCellDate_(r[COL.DATE - 1]);

    if (filterDate !== "all" && rowDate !== filterDate) {
      continue;
    }

    const rowTime = formatCellTime_(r[COL.SUBMIT_TIME - 1]);
    const issuesArr = String(r[COL.ISSUES - 1] || "")
      .split("；")
      .map((s) => s.trim())
      .filter(Boolean);
    const doctorTagsArr = String(r[COL.DOCTOR_TAGS - 1] || "")
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const medRaw = r[COL.MED_DAYS - 1];
    const medDaysStr =
      medRaw === null || medRaw === undefined || String(medRaw).trim() === ""
        ? ""
        : String(medRaw).trim();
    const qOrderRaw = r[COL.QUEUE_ORDER - 1];
    const queueOrder =
      qOrderRaw === null || qOrderRaw === undefined || qOrderRaw === ""
        ? 999999
        : Number(qOrderRaw) || 999999;
    const timing = parseTiming_(r[COL.TIMING_JSON - 1], rowDate, rowTime);

    records.push({
      date: rowDate,
      timestamp: rowTime,
      status: String(r[COL.STATUS - 1] || "待看診"),
      visitType: String(r[COL.VISIT_TYPE - 1] || "複診"),
      queueOrder: queueOrder,
      visitNo: String(r[COL.VISIT_NO - 1] || ""),
      childName: String(r[COL.CHILD_NAME - 1] || ""),
      parent: String(r[COL.PARENT - 1] || ""),
      q1: String(r[COL.Q1 - 1] || ""),
      q2: String(r[COL.Q2 - 1] || ""),
      medDays: medDaysStr,
      recentStatus: String(r[COL.RECENT_STATUS - 1] || ""),
      issues: issuesArr,
      selfHarm: issuesArr.indexOf("傷害自己") !== -1,
      otherDetail: String(r[COL.OTHER_DETAIL - 1] || ""),
      certDetail: String(r[COL.CERT_DETAIL - 1] || ""),
      therapyNote: String(r[COL.THERAPY_NOTE - 1] || ""),
      recommendedTitles: String(r[COL.REC_TITLES - 1] || "")
        .split("；")
        .map((s) => s.trim())
        .filter(Boolean),
      intakeDoneTime: formatCellTime_(r[COL.INTAKE_DONE_TIME - 1]),
      startTime: formatCellTime_(r[COL.START_TIME - 1]),
      endTime: formatCellTime_(r[COL.END_TIME - 1]),
      waitMinutes: r[COL.WAIT_MIN - 1] === "" ? null : Number(r[COL.WAIT_MIN - 1]),
      consultMinutes:
        r[COL.CONSULT_MIN - 1] === "" ? null : Number(r[COL.CONSULT_MIN - 1]),
      pauseMinutes:
        r[COL.PAUSE_MIN - 1] === "" ? null : Number(r[COL.PAUSE_MIN - 1]),
      totalMinutes:
        r[COL.TOTAL_MIN - 1] === "" ? null : Number(r[COL.TOTAL_MIN - 1]),
      doctorTags: doctorTagsArr,
      doctorNote: String(r[COL.DOCTOR_NOTE - 1] || ""),
      timing: timing,
      lang: timing.lang || "zh",
      id: String(r[COL.ID - 1] || ""),
    });
  }

  records.reverse();
  return records;
}

function getAnalyticsRecords_(sheet, startDate, endDate) {
  const rows = sheet.getDataRange().getValues();
  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rowDate = formatCellDate_(r[COL.DATE - 1]);
    if (!rowDate) continue;
    if (startDate && rowDate < startDate) continue;
    if (endDate && rowDate > endDate) continue;

    const rowTime = formatCellTime_(r[COL.SUBMIT_TIME - 1]);
    const issuesArr = String(r[COL.ISSUES - 1] || "")
      .split("；")
      .map((s) => s.trim())
      .filter(Boolean);
    const doctorTagsArr = String(r[COL.DOCTOR_TAGS - 1] || "")
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const timing = parseTiming_(r[COL.TIMING_JSON - 1], rowDate, rowTime);

    records.push({
      date: rowDate,
      timestamp: rowTime,
      status: String(r[COL.STATUS - 1] || "待看診"),
      visitType: String(r[COL.VISIT_TYPE - 1] || "複診"),
      visitNo: String(r[COL.VISIT_NO - 1] || ""),
      q1: String(r[COL.Q1 - 1] || ""),
      q2: String(r[COL.Q2 - 1] || ""),
      recentStatus: String(r[COL.RECENT_STATUS - 1] || ""),
      issues: issuesArr,
      selfHarm: issuesArr.indexOf("傷害自己") !== -1,
      hasCert: Boolean(String(r[COL.CERT_DETAIL - 1] || "").trim()),
      recommendedTitles: String(r[COL.REC_TITLES - 1] || "")
        .split("；")
        .map((s) => s.trim())
        .filter(Boolean),
      waitMinutes: r[COL.WAIT_MIN - 1] === "" ? null : Number(r[COL.WAIT_MIN - 1]),
      consultMinutes:
        r[COL.CONSULT_MIN - 1] === "" ? null : Number(r[COL.CONSULT_MIN - 1]),
      pauseMinutes:
        r[COL.PAUSE_MIN - 1] === "" ? null : Number(r[COL.PAUSE_MIN - 1]),
      totalMinutes:
        r[COL.TOTAL_MIN - 1] === "" ? null : Number(r[COL.TOTAL_MIN - 1]),
      doctorTags: doctorTagsArr,
      lang: timing.lang || "zh",
    });
  }
  return records;
}

function getRecordsResponse_(requestedDate) {
  const clinicOpen = isClinicOpen_();
  const firstVisitMode = getFirstVisitMode_();
  const configMap = getConfigMap_();
  const sheet = getOrCreateSheet_();
  const todayStr = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
  const filterDate = requestedDate || todayStr;
  const records = buildRecordsList_(sheet, filterDate);

  return jsonResponse_({
    ok: true,
    date: filterDate,
    clinicOpen: clinicOpen,
    firstVisitMode: firstVisitMode,
    doctorTags: getDoctorTags_(configMap),
    publicConfig: getPublicConfig_(configMap),
    records: records,
  });
}

function findRowIndexById_(rows, targetId) {
  if (!targetId) return -1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][COL.ID - 1]) === targetId) return i;
  }
  return -1;
}

function writeRowCells_(sheet, rowNum, colValueMap) {
  Object.keys(colValueMap).forEach((colKey) => {
    sheet.getRange(rowNum, Number(colKey)).setValue(colValueMap[colKey]);
  });
}

function finalizeToDone_(sheet, rowIdx0, rowArr, nowMs) {
  const rowDate =
    rowArr[COL.DATE - 1] instanceof Date
      ? Utilities.formatDate(rowArr[COL.DATE - 1], "Asia/Taipei", "yyyy-MM-dd")
      : String(rowArr[COL.DATE - 1] || "");
  const submitTimeStr = formatCellTime_(rowArr[COL.SUBMIT_TIME - 1]);
  const timing = parseTiming_(
    rowArr[COL.TIMING_JSON - 1],
    rowDate,
    submitTimeStr
  );
  if (timing.segStartMs) {
    timing.consultMs += Math.max(0, nowMs - timing.segStartMs);
    timing.segStartMs = 0;
  }
  if (timing.pauseStartMs) {
    timing.pauseMs += Math.max(0, nowMs - timing.pauseStartMs);
    timing.pauseStartMs = 0;
  }
  timing.finishedMs = nowMs;
  const totalMs = timing.submitMs ? Math.max(0, nowMs - timing.submitMs) : 0;

  const updates = {};
  updates[COL.STATUS] = "已看診";
  updates[COL.END_TIME] = formatHms_(nowMs);
  updates[COL.CONSULT_MIN] = roundMin_(timing.consultMs);
  updates[COL.PAUSE_MIN] = roundMin_(timing.pauseMs);
  updates[COL.TOTAL_MIN] = roundMin_(totalMs);
  updates[COL.TIMING_JSON] = JSON.stringify(timing);
  writeRowCells_(sheet, rowIdx0 + 1, updates);
}

function applyTransition_(sheet, rows, rowIdx0, targetStatus, nowMs, autoFinishOther) {
  const rowArr = rows[rowIdx0];
  const rowDate =
    rowArr[COL.DATE - 1] instanceof Date
      ? Utilities.formatDate(rowArr[COL.DATE - 1], "Asia/Taipei", "yyyy-MM-dd")
      : String(rowArr[COL.DATE - 1] || "");
  const submitTimeStr = formatCellTime_(rowArr[COL.SUBMIT_TIME - 1]);
  const timing = parseTiming_(
    rowArr[COL.TIMING_JSON - 1],
    rowDate,
    submitTimeStr
  );
  const updates = {};

  if (targetStatus === "初診已問完") {
    if (!timing.intakeDoneMs) {
      timing.intakeDoneMs = nowMs;
      updates[COL.INTAKE_DONE_TIME] = formatHms_(nowMs);
    }
    updates[COL.STATUS] = "初診已問完";
  } else if (targetStatus === "看診中") {
    if (autoFinishOther !== false) {
      for (let i = 1; i < rows.length; i++) {
        if (i === rowIdx0) continue;
        const otherDate =
          rows[i][COL.DATE - 1] instanceof Date
            ? Utilities.formatDate(
                rows[i][COL.DATE - 1],
                "Asia/Taipei",
                "yyyy-MM-dd"
              )
            : String(rows[i][COL.DATE - 1] || "");
        if (
          otherDate === rowDate &&
          String(rows[i][COL.STATUS - 1] || "") === "看診中"
        ) {
          finalizeToDone_(sheet, i, rows[i], nowMs);
        }
      }
    }
    if (timing.pauseStartMs) {
      timing.pauseMs += Math.max(0, nowMs - timing.pauseStartMs);
      timing.pauseStartMs = 0;
      updates[COL.PAUSE_MIN] = roundMin_(timing.pauseMs);
    }
    if (!timing.firstConsultMs) {
      timing.firstConsultMs = nowMs;
      updates[COL.START_TIME] = formatHms_(nowMs);
      if (timing.submitMs) {
        updates[COL.WAIT_MIN] = roundMin_(
          Math.max(0, nowMs - timing.submitMs)
        );
      }
    }
    timing.segStartMs = nowMs;
    timing.finishedMs = 0;
    updates[COL.END_TIME] = "";
    updates[COL.TOTAL_MIN] = "";
    updates[COL.STATUS] = "看診中";
  } else if (targetStatus === "測驗／問卷中") {
    if (timing.segStartMs) {
      timing.consultMs += Math.max(0, nowMs - timing.segStartMs);
      timing.segStartMs = 0;
      updates[COL.CONSULT_MIN] = roundMin_(timing.consultMs);
    }
    if (!timing.pauseStartMs) {
      timing.pauseStartMs = nowMs;
    }
    updates[COL.STATUS] = "測驗／問卷中";
  } else if (targetStatus === "測驗完成待看") {
    if (timing.pauseStartMs) {
      timing.pauseMs += Math.max(0, nowMs - timing.pauseStartMs);
      timing.pauseStartMs = 0;
      updates[COL.PAUSE_MIN] = roundMin_(timing.pauseMs);
    }
    updates[COL.STATUS] = "測驗完成待看";
  } else if (targetStatus === "已看診") {
    finalizeToDone_(sheet, rowIdx0, rowArr, nowMs);
    return;
  } else {
    // 恢復待看診／初診待問
    if (timing.segStartMs) {
      timing.consultMs += Math.max(0, nowMs - timing.segStartMs);
      timing.segStartMs = 0;
      updates[COL.CONSULT_MIN] = roundMin_(timing.consultMs);
    }
    if (timing.pauseStartMs) {
      timing.pauseMs += Math.max(0, nowMs - timing.pauseStartMs);
      timing.pauseStartMs = 0;
      updates[COL.PAUSE_MIN] = roundMin_(timing.pauseMs);
    }
    timing.finishedMs = 0;
    updates[COL.END_TIME] = "";
    updates[COL.TOTAL_MIN] = "";
    const visitType = String(rowArr[COL.VISIT_TYPE - 1] || "");
    const fallbackStatus =
      visitType.indexOf("初診") === 0 && !timing.intakeDoneMs
        ? "初診待問"
        : "待看診";
    updates[COL.STATUS] =
      targetStatus === "初診待問" ? "初診待問" : fallbackStatus;
  }

  updates[COL.TIMING_JSON] = JSON.stringify(timing);
  writeRowCells_(sheet, rowIdx0 + 1, updates);
}

function splitOtherDetail_(raw) {
  const text = String(raw || "").trim();
  if (!text) return { original: "", condensed: "" };
  const match = text.match(/(?:^|\n)\[HIS濃縮\]\s*([\s\S]*)$/);
  if (!match) return { original: text, condensed: "" };
  const original = text.slice(0, match.index).trim();
  const condensed = String(match[1] || "").trim();
  return { original, condensed };
}

function mergeOtherDetail_(original, condensed) {
  const orig = String(original || "").trim();
  const cond = String(condensed || "")
    .replace(/\[HIS濃縮\]\s*/g, "")
    .trim();
  if (!cond) return orig;
  return orig ? `${orig}\n[HIS濃縮] ${cond}` : `[HIS濃縮] ${cond}`;
}

function getFollowUpContext_(sheet, targetId) {
  const rows = sheet.getDataRange().getValues();
  const idx = findRowIndexById_(rows, targetId);
  if (idx === -1) {
    return { issues: "", otherDetail: "", hasCondensed: false, therapyNote: "" };
  }
  const r = rows[idx];
  const parsedDetail = splitOtherDetail_(r[COL.OTHER_DETAIL - 1]);
  return {
    issues: String(r[COL.ISSUES - 1] || "").trim(),
    otherDetail: parsedDetail.original,
    hasCondensed: Boolean(parsedDetail.condensed),
    therapyNote: String(r[COL.THERAPY_NOTE - 1] || "").trim(),
  };
}

function updateRowOnFollowUp_(
  sheet,
  targetId,
  noteText,
  newTherapyNote,
  newTitles,
  newCondensedNote
) {
  const rows = sheet.getDataRange().getValues();
  const idx = findRowIndexById_(rows, targetId);
  if (idx === -1) return;

  if (noteText || newCondensedNote) {
    const parsedDetail = splitOtherDetail_(rows[idx][COL.OTHER_DETAIL - 1]);
    const nextOriginal = noteText
      ? parsedDetail.original
        ? `${parsedDetail.original}\n${noteText}`
        : noteText
      : parsedDetail.original;
    const nextCondensed = newCondensedNote || parsedDetail.condensed;
    const updated = mergeOtherDetail_(nextOriginal, nextCondensed);
    sheet.getRange(idx + 1, COL.OTHER_DETAIL).setValue(updated);
  }
  if (newTherapyNote) {
    sheet.getRange(idx + 1, COL.THERAPY_NOTE).setValue(newTherapyNote);
  }
  if (newTitles && newTitles.length > 0) {
    const existingTitles = String(rows[idx][COL.REC_TITLES - 1] || "")
      .split("；")
      .map((s) => s.trim())
      .filter(Boolean);
    newTitles.forEach((t) => {
      if (existingTitles.indexOf(t) === -1) existingTitles.push(t);
    });
    sheet.getRange(idx + 1, COL.REC_TITLES).setValue(existingTitles.join("；"));
  }
}

function buildNewRowArray_(params) {
  const nowMs = params.nowMs || Date.now();
  const dateStr = Utilities.formatDate(
    new Date(nowMs),
    "Asia/Taipei",
    "yyyy-MM-dd"
  );
  const submitTimeStr = formatHms_(nowMs);
  const initialStatus = params.status || "待看診";
  const timing = {
    submitMs: nowMs,
    intakeDoneMs: initialStatus === "初診已問完" ? nowMs : 0,
    firstConsultMs: initialStatus === "看診中" ? nowMs : 0,
    segStartMs: initialStatus === "看診中" ? nowMs : 0,
    pauseStartMs: 0,
    finishedMs: 0,
    consultMs: 0,
    pauseMs: 0,
    lang: params.lang || "zh",
  };

  const row = new Array(HEADERS.length).fill("");
  row[COL.DATE - 1] = dateStr;
  row[COL.SUBMIT_TIME - 1] = submitTimeStr;
  row[COL.STATUS - 1] = initialStatus;
  row[COL.VISIT_TYPE - 1] = params.visitType || "複診";
  row[COL.QUEUE_ORDER - 1] = parseQueueOrder_(params.visitNo);
  row[COL.VISIT_NO - 1] = params.visitNo || "";
  row[COL.CHILD_NAME - 1] = params.childName || "";
  row[COL.PARENT - 1] = params.parent || "";
  row[COL.Q1 - 1] = params.q1 || "";
  row[COL.Q2 - 1] = params.q2 || "";
  row[COL.MED_DAYS - 1] = params.medDays || "";
  row[COL.RECENT_STATUS - 1] = params.recentStatus || "";
  row[COL.ISSUES - 1] = params.issuesText || "";
  row[COL.OTHER_DETAIL - 1] = params.otherDetail || "";
  row[COL.CERT_DETAIL - 1] = params.certText || "";
  row[COL.THERAPY_NOTE - 1] = params.therapyNote || "";
  row[COL.REC_TITLES - 1] = params.recommendedTitlesText || "";
  row[COL.INTAKE_DONE_TIME - 1] =
    initialStatus === "初診已問完" ? submitTimeStr : "";
  row[COL.START_TIME - 1] = initialStatus === "看診中" ? submitTimeStr : "";
  row[COL.WAIT_MIN - 1] = initialStatus === "看診中" ? 0 : "";
  row[COL.DOCTOR_TAGS - 1] = params.doctorTags || "";
  row[COL.DOCTOR_NOTE - 1] = params.doctorNote || "";
  row[COL.TIMING_JSON - 1] = JSON.stringify(timing);
  row[COL.ID - 1] = params.id;
  return row;
}

