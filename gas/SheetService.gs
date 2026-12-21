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
          checkinMs: Number(parsed.checkinMs) || 0,
          checkinTime: String(parsed.checkinTime || ""),
          calledMs: Number(parsed.calledMs) || 0,
          calledTime: String(parsed.calledTime || ""),
          age: String(parsed.age || "").trim(),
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
    checkinMs: 0,
    checkinTime: "",
    calledMs: 0,
    calledTime: "",
    age: "",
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
  const clinicType = getClinicType_();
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
    clinicType: clinicType,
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
      finishOtherConsultingRows_(sheet, rows, rowDate, rowIdx0, nowMs);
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

function findRowNumberById_(sheet, targetId) {
  const idStr = String(targetId || "").trim();
  if (!idStr) return -1;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const match = sheet
    .getRange(2, COL.ID, lastRow - 1, 1)
    .createTextFinder(idStr)
    .matchEntireCell(true)
    .findNext();
  return match ? match.getRow() : -1;
}

function getFollowUpContext_(sheet, targetId) {
  const rowNum = findRowNumberById_(sheet, targetId);
  if (rowNum === -1) {
    return { age: "", parent: "", q1: "", issues: "", otherDetail: "", hasCondensed: false, therapyNote: "" };
  }
  const r = sheet.getRange(rowNum, 1, 1, HEADERS.length).getValues()[0];
  const parsedDetail = splitOtherDetail_(r[COL.OTHER_DETAIL - 1]);
  const rowDate = formatCellDate_(r[COL.DATE - 1]);
  const rowTime = formatCellTime_(r[COL.SUBMIT_TIME - 1]);
  const timing = parseTiming_(r[COL.TIMING_JSON - 1], rowDate, rowTime);
  return {
    age: String(timing.age || "").trim(),
    parent: String(r[COL.PARENT - 1] || "").trim(),
    q1: String(r[COL.Q1 - 1] || "").trim(),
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
  const rowNum = findRowNumberById_(sheet, targetId);
  if (rowNum === -1) return;
  const rowArr = sheet.getRange(rowNum, 1, 1, HEADERS.length).getValues()[0];

  if (noteText || newCondensedNote) {
    const parsedDetail = splitOtherDetail_(rowArr[COL.OTHER_DETAIL - 1]);
    const nextOriginal = noteText
      ? parsedDetail.original
        ? `${parsedDetail.original}\n${noteText}`
        : noteText
      : parsedDetail.original;
    const nextCondensed = newCondensedNote || parsedDetail.condensed;
    const updated = mergeOtherDetail_(nextOriginal, nextCondensed);
    sheet.getRange(rowNum, COL.OTHER_DETAIL).setValue(updated);
  }
  if (newTherapyNote) {
    sheet.getRange(rowNum, COL.THERAPY_NOTE).setValue(newTherapyNote);
  }
  if (newTitles && newTitles.length > 0) {
    const existingTitles = String(rowArr[COL.REC_TITLES - 1] || "")
      .split("；")
      .map((s) => s.trim())
      .filter(Boolean);
    newTitles.forEach((t) => {
      if (existingTitles.indexOf(t) === -1) existingTitles.push(t);
    });
    sheet.getRange(rowNum, COL.REC_TITLES).setValue(existingTitles.join("；"));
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
    checkinMs: Number(params.checkinMs) || 0,
    checkinTime: String(params.checkinTime || ""),
    calledMs: Number(params.calledMs) || 0,
    calledTime: String(params.calledTime || ""),
    age: String(params.age || "").trim(),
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

function generateRecordId_(nowMs) {
  return (
    Utilities.formatDate(new Date(nowMs), "Asia/Taipei", "HHmmss") +
    "-" +
    Math.floor(1000 + Math.random() * 9000)
  );
}

function getSessionSlot_(timeStr) {
  const m = String(timeStr || "").match(/^(\d{1,2}):/);
  if (!m) return "";
  const h = Number(m[1]);
  if (h < 13) return "AM";
  if (h < 18) return "PM";
  return "NIGHT";
}

function isBridgePlaceholder_(visitType) {
  return visitType === "插卡報到" || visitType === "叫號建卡";
}

function normalizePersonName_(name) {
  return String(name || "")
    .replace(/[\s\u3000]+/g, "")
    .toLowerCase();
}

function isNameConflict_(nameA, nameB) {
  const a = normalizePersonName_(nameA);
  const b = normalizePersonName_(nameB);
  return Boolean(a && b && a !== b);
}

function findActiveRowByQueueOrder_(
  rows,
  dateStr,
  kseq,
  sessionSlot,
  onlyPlaceholder,
  excludeIdx0,
  candidateName
) {
  if (!kseq || kseq >= 999999) return -1;
  for (let i = rows.length - 1; i >= 1; i--) {
    if (excludeIdx0 !== undefined && i === excludeIdx0) continue;
    const r = rows[i];
    if (formatCellDate_(r[COL.DATE - 1]) !== dateStr) continue;
    const status = String(r[COL.STATUS - 1] || "");
    if (status === "已看診") continue;
    const qOrder = Number(r[COL.QUEUE_ORDER - 1]) || 999999;
    if (qOrder !== kseq) continue;
    const vType = String(r[COL.VISIT_TYPE - 1] || "");
    if (onlyPlaceholder && !isBridgePlaceholder_(vType)) continue;
    if (candidateName && isNameConflict_(r[COL.CHILD_NAME - 1], candidateName)) {
      continue;
    }
    if (sessionSlot) {
      const rowSlot = getSessionSlot_(formatCellTime_(r[COL.SUBMIT_TIME - 1]));
      if (rowSlot && rowSlot !== sessionSlot) continue;
    }
    return i;
  }
  return -1;
}

function findActiveRowByName_(rows, dateStr, candidateName, sessionSlot, kseq) {
  const norm = normalizePersonName_(candidateName);
  if (!norm) return -1;
  for (let i = rows.length - 1; i >= 1; i--) {
    const r = rows[i];
    if (formatCellDate_(r[COL.DATE - 1]) !== dateStr) continue;
    const status = String(r[COL.STATUS - 1] || "");
    if (status === "已看診") continue;
    if (normalizePersonName_(r[COL.CHILD_NAME - 1]) !== norm) continue;
    const rowQOrder = Number(r[COL.QUEUE_ORDER - 1]) || 999999;
    if (kseq < 999999 && rowQOrder < 999999 && rowQOrder !== kseq) continue;
    if (sessionSlot) {
      const rowSlot = getSessionSlot_(formatCellTime_(r[COL.SUBMIT_TIME - 1]));
      if (rowSlot && rowSlot !== sessionSlot) continue;
    }
    return i;
  }
  return -1;
}

function findBestMergeTargetRow_(rows, dateStr, kseq, sessionSlot, candidateName) {
  const byQueue = findActiveRowByQueueOrder_(
    rows,
    dateStr,
    kseq,
    sessionSlot,
    false,
    undefined,
    candidateName
  );
  if (byQueue !== -1) return byQueue;
  return findActiveRowByName_(rows, dateStr, candidateName, sessionSlot, kseq);
}

function revertShortConsultOrFinalize_(sheet, rowIdx0, rowArr, nowMs) {
  const rowDate = formatCellDate_(rowArr[COL.DATE - 1]);
  const submitTimeStr = formatCellTime_(rowArr[COL.SUBMIT_TIME - 1]);
  const timing = parseTiming_(rowArr[COL.TIMING_JSON - 1], rowDate, submitTimeStr);
  const segElapsed = timing.segStartMs ? Math.max(0, nowMs - timing.segStartMs) : 0;
  const totalConsultMs = (timing.consultMs || 0) + segElapsed;

  // 若剛叫號不到 30 秒（且未曾暫停測驗）就被下一號擠掉，視為叫不到人／過號，自動退回待看診
  if (totalConsultMs < 30000 && !timing.pauseMs) {
    const visitType = String(rowArr[COL.VISIT_TYPE - 1] || "");
    const revertStatus =
      visitType.indexOf("初診") === 0 && !timing.intakeDoneMs
        ? "初診待問"
        : "待看診";
    timing.firstConsultMs = 0;
    timing.segStartMs = 0;
    timing.finishedMs = 0;
    timing.consultMs = 0;
    const updates = {};
    updates[COL.STATUS] = revertStatus;
    updates[COL.START_TIME] = "";
    updates[COL.END_TIME] = "";
    updates[COL.WAIT_MIN] = "";
    updates[COL.CONSULT_MIN] = "";
    updates[COL.TOTAL_MIN] = "";
    updates[COL.TIMING_JSON] = JSON.stringify(timing);
    writeRowCells_(sheet, rowIdx0 + 1, updates);
    return;
  }

  finalizeToDone_(sheet, rowIdx0, rowArr, nowMs);
}

function finishOtherConsultingRows_(sheet, rows, dateStr, excludeIdx0, nowMs) {
  for (let i = 1; i < rows.length; i++) {
    if (i === excludeIdx0) continue;
    if (
      formatCellDate_(rows[i][COL.DATE - 1]) === dateStr &&
      String(rows[i][COL.STATUS - 1] || "") === "看診中"
    ) {
      revertShortConsultOrFinalize_(sheet, i, rows[i], nowMs);
    }
  }
}

function unionDelimitedList_(existingStr, newStr, sep) {
  const arr = String(existingStr || "")
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
  String(newStr || "")
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((item) => {
      if (arr.indexOf(item) === -1) arr.push(item);
    });
  return arr.join(sep);
}

function mergeSubmittedRow_(sheet, rowIdx0, rowArr, params, nowMs) {
  const rowNum = rowIdx0 + 1;
  const existingType = String(rowArr[COL.VISIT_TYPE - 1] || "");
  const existingStatus = String(rowArr[COL.STATUS - 1] || "待看診");
  const isPlaceholder = isBridgePlaceholder_(existingType);
  const rowDate = formatCellDate_(rowArr[COL.DATE - 1]);
  const submitTimeStr = formatCellTime_(rowArr[COL.SUBMIT_TIME - 1]);
  const timing = parseTiming_(rowArr[COL.TIMING_JSON - 1], rowDate, submitTimeStr);
  timing.lang = params.lang || timing.lang || "zh";
  if (params.age) timing.age = String(params.age).trim();

  const updates = {};
  updates[COL.TIMING_JSON] = JSON.stringify(timing);

  if (isPlaceholder) {
    updates[COL.VISIT_TYPE] = params.visitType || "複診";
    if (params.visitNo) {
      updates[COL.VISIT_NO] = params.visitNo;
      updates[COL.QUEUE_ORDER] = parseQueueOrder_(params.visitNo);
    }
    if (params.childName) updates[COL.CHILD_NAME] = params.childName;
    if (params.parent) updates[COL.PARENT] = params.parent;
    if (params.q1) updates[COL.Q1] = params.q1;
    if (params.q2) updates[COL.Q2] = params.q2;
    if (params.medDays !== "") updates[COL.MED_DAYS] = params.medDays;
    if (params.recentStatus) updates[COL.RECENT_STATUS] = params.recentStatus;
    if (params.issuesText) updates[COL.ISSUES] = params.issuesText;
    if (params.otherDetail) updates[COL.OTHER_DETAIL] = params.otherDetail;
    if (params.certText) updates[COL.CERT_DETAIL] = params.certText;
    if (params.therapyNote) updates[COL.THERAPY_NOTE] = params.therapyNote;
    if (params.recommendedTitlesText) {
      updates[COL.REC_TITLES] = params.recommendedTitlesText;
    }
    if (existingStatus === "待看診" && params.status && params.status !== "待看診") {
      updates[COL.STATUS] = params.status;
    }
  } else {
    // 已有問卷（重複掃碼／重複送出）：保留原本狀態與時間，僅補齊或疊加新內容
    const existingQOrder = Number(rowArr[COL.QUEUE_ORDER - 1]) || 999999;
    if (
      params.visitNo &&
      (existingQOrder >= 999999 || !String(rowArr[COL.VISIT_NO - 1] || "").trim())
    ) {
      updates[COL.VISIT_NO] = params.visitNo;
      updates[COL.QUEUE_ORDER] = parseQueueOrder_(params.visitNo);
    }
    if (params.childName && !rowArr[COL.CHILD_NAME - 1]) {
      updates[COL.CHILD_NAME] = params.childName;
    }
    if (params.parent) {
      updates[COL.PARENT] = params.parent;
    }
    if (params.q1) updates[COL.Q1] = params.q1;
    if (params.q2) updates[COL.Q2] = params.q2;
    if (params.medDays !== "") updates[COL.MED_DAYS] = params.medDays;
    if (params.recentStatus) updates[COL.RECENT_STATUS] = params.recentStatus;
    if (params.issuesText) {
      updates[COL.ISSUES] = unionDelimitedList_(
        rowArr[COL.ISSUES - 1],
        params.issuesText,
        "；"
      );
    }
    if (params.otherDetail) {
      const prevParsed = splitOtherDetail_(rowArr[COL.OTHER_DETAIL - 1]);
      const nextParsed = splitOtherDetail_(params.otherDetail);
      let nextOriginal = prevParsed.original;
      if (nextParsed.original && prevParsed.original !== nextParsed.original) {
        nextOriginal = prevParsed.original
          ? `${prevParsed.original}\n${nextParsed.original}`
          : nextParsed.original;
      }
      const nextCondensed = nextParsed.condensed || prevParsed.condensed;
      updates[COL.OTHER_DETAIL] = mergeOtherDetail_(nextOriginal, nextCondensed);
    }
    if (params.certText) updates[COL.CERT_DETAIL] = params.certText;
    if (params.therapyNote) updates[COL.THERAPY_NOTE] = params.therapyNote;
    if (params.recommendedTitlesText) {
      updates[COL.REC_TITLES] = unionDelimitedList_(
        rowArr[COL.REC_TITLES - 1],
        params.recommendedTitlesText,
        "；"
      );
    }
  }

  writeRowCells_(sheet, rowNum, updates);
  return { id: String(rowArr[COL.ID - 1] || ""), merged: true };
}

function mergeRecordsByIds_(sheet, keepId, dropIds) {
  const rows = sheet.getDataRange().getValues();
  const keepIdx0 = findRowIndexById_(rows, keepId);
  if (keepIdx0 === -1) return { ok: false, error: "找不到要保留的紀錄" };

  const keepRow = rows[keepIdx0].slice();
  const dropIndices = [];
  (dropIds || []).forEach((dId) => {
    const idStr = String(dId || "");
    if (!idStr || idStr === keepId) return;
    const idx0 = findRowIndexById_(rows, idStr);
    if (idx0 !== -1 && dropIndices.indexOf(idx0) === -1) {
      dropIndices.push(idx0);
    }
  });
  if (dropIndices.length === 0) {
    return { ok: false, error: "找不到可合併的重複紀錄" };
  }

  dropIndices.forEach((idx0) => {
    const src = rows[idx0];
    const keepQOrder = Number(keepRow[COL.QUEUE_ORDER - 1]) || 999999;
    const srcQOrder = Number(src[COL.QUEUE_ORDER - 1]) || 999999;
    if (keepQOrder >= 999999 && srcQOrder < 999999) {
      keepRow[COL.VISIT_NO - 1] = src[COL.VISIT_NO - 1];
      keepRow[COL.QUEUE_ORDER - 1] = src[COL.QUEUE_ORDER - 1];
    }
    if (!String(keepRow[COL.CHILD_NAME - 1] || "").trim() && src[COL.CHILD_NAME - 1]) {
      keepRow[COL.CHILD_NAME - 1] = src[COL.CHILD_NAME - 1];
    }
    keepRow[COL.PARENT - 1] = unionDelimitedList_(
      keepRow[COL.PARENT - 1],
      src[COL.PARENT - 1],
      "、"
    );
    if (!keepRow[COL.Q1 - 1] && src[COL.Q1 - 1]) keepRow[COL.Q1 - 1] = src[COL.Q1 - 1];
    if (!keepRow[COL.Q2 - 1] && src[COL.Q2 - 1]) keepRow[COL.Q2 - 1] = src[COL.Q2 - 1];
    if (keepRow[COL.MED_DAYS - 1] === "" && src[COL.MED_DAYS - 1] !== "") {
      keepRow[COL.MED_DAYS - 1] = src[COL.MED_DAYS - 1];
    }
    if (src[COL.RECENT_STATUS - 1] && String(src[COL.RECENT_STATUS - 1]).indexOf("不穩定") !== -1) {
      keepRow[COL.RECENT_STATUS - 1] = src[COL.RECENT_STATUS - 1];
    }
    keepRow[COL.ISSUES - 1] = unionDelimitedList_(
      keepRow[COL.ISSUES - 1],
      src[COL.ISSUES - 1],
      "；"
    );
    const keepOther = splitOtherDetail_(keepRow[COL.OTHER_DETAIL - 1]);
    const srcOther = splitOtherDetail_(src[COL.OTHER_DETAIL - 1]);
    let mergedOriginal = keepOther.original;
    if (srcOther.original && keepOther.original !== srcOther.original) {
      mergedOriginal = keepOther.original
        ? `${keepOther.original}\n${srcOther.original}`
        : srcOther.original;
    }
    keepRow[COL.OTHER_DETAIL - 1] = mergeOtherDetail_(
      mergedOriginal,
      srcOther.condensed || keepOther.condensed
    );
    keepRow[COL.CERT_DETAIL - 1] = unionDelimitedList_(
      keepRow[COL.CERT_DETAIL - 1],
      src[COL.CERT_DETAIL - 1],
      "；"
    );
    if (!keepRow[COL.THERAPY_NOTE - 1] && src[COL.THERAPY_NOTE - 1]) {
      keepRow[COL.THERAPY_NOTE - 1] = src[COL.THERAPY_NOTE - 1];
    }
    keepRow[COL.REC_TITLES - 1] = unionDelimitedList_(
      keepRow[COL.REC_TITLES - 1],
      src[COL.REC_TITLES - 1],
      "；"
    );
    keepRow[COL.DOCTOR_TAGS - 1] = unionDelimitedList_(
      keepRow[COL.DOCTOR_TAGS - 1],
      src[COL.DOCTOR_TAGS - 1],
      "、"
    );
  });

  const updates = {};
  [
    COL.VISIT_NO,
    COL.QUEUE_ORDER,
    COL.CHILD_NAME,
    COL.PARENT,
    COL.Q1,
    COL.Q2,
    COL.MED_DAYS,
    COL.RECENT_STATUS,
    COL.ISSUES,
    COL.OTHER_DETAIL,
    COL.CERT_DETAIL,
    COL.THERAPY_NOTE,
    COL.REC_TITLES,
    COL.DOCTOR_TAGS,
  ].forEach((colNum) => {
    updates[colNum] = keepRow[colNum - 1];
  });
  writeRowCells_(sheet, keepIdx0 + 1, updates);

  // 由下往上刪除重複列，避免列號位移
  dropIndices
    .slice()
    .sort((a, b) => b - a)
    .forEach((idx0) => {
      sheet.deleteRow(idx0 + 1);
    });

  return { ok: true, keepId: keepId, mergedCount: dropIndices.length };
}

function handleCheckinBridge_(sheet, eventType, kseq, eventTime, nowMs) {
  const rows = sheet.getDataRange().getValues();
  const dateStr = Utilities.formatDate(new Date(nowMs), "Asia/Taipei", "yyyy-MM-dd");
  const timeStr = eventTime || formatHms_(nowMs);
  const sessionSlot = getSessionSlot_(timeStr);
  const idx = findActiveRowByQueueOrder_(rows, dateStr, kseq, sessionSlot, false);

  if (eventType === "patient_checkin") {
    if (idx !== -1) {
      const r = rows[idx];
      const timing = parseTiming_(
        r[COL.TIMING_JSON - 1],
        formatCellDate_(r[COL.DATE - 1]),
        formatCellTime_(r[COL.SUBMIT_TIME - 1])
      );
      if (!timing.checkinTime) {
        timing.checkinTime = timeStr;
        timing.checkinMs = nowMs;
        sheet.getRange(idx + 1, COL.TIMING_JSON).setValue(JSON.stringify(timing));
      }
      return { ok: true, id: String(r[COL.ID - 1] || ""), action: "updated_checkin" };
    }

    const id = generateRecordId_(nowMs);
    const row = buildNewRowArray_({
      nowMs: nowMs,
      id: id,
      status: "待看診",
      visitType: "插卡報到",
      visitNo: `${kseq}號`,
      checkinMs: nowMs,
      checkinTime: timeStr,
      lang: "zh",
    });
    sheet.appendRow(row);
    return { ok: true, id: id, action: "created_checkin" };
  }

  if (eventType === "patient_called") {
    if (idx !== -1) {
      const r = rows[idx];
      const timing = parseTiming_(
        r[COL.TIMING_JSON - 1],
        formatCellDate_(r[COL.DATE - 1]),
        formatCellTime_(r[COL.SUBMIT_TIME - 1])
      );
      timing.calledTime = timeStr;
      timing.calledMs = nowMs;
      sheet.getRange(idx + 1, COL.TIMING_JSON).setValue(JSON.stringify(timing));
      return { ok: true, id: String(r[COL.ID - 1] || ""), action: "marked_called" };
    }

    // 僅針對看板上已存在的個案標記叫號時間，不改變看診狀態、不打斷目前看診
    return { ok: true, id: "", action: "ignored_unregistered_call" };
  }

  return { ok: false, error: "不支援的 bridge 事件：" + eventType };
}

function mergePlaceholderOnVisitNoEdit_(sheet, rows, targetIdx0, newVisitNo, nowMs) {
  const newQueueOrder = parseQueueOrder_(newVisitNo);
  if (newQueueOrder >= 999999) return false;
  const targetRow = rows[targetIdx0];
  const dateStr = formatCellDate_(targetRow[COL.DATE - 1]);
  const targetTime = formatCellTime_(targetRow[COL.SUBMIT_TIME - 1]);
  const sessionSlot = getSessionSlot_(targetTime);

  const phIdx0 = findActiveRowByQueueOrder_(
    rows,
    dateStr,
    newQueueOrder,
    sessionSlot,
    true,
    targetIdx0
  );
  if (phIdx0 === -1) return false;

  const phRow = rows[phIdx0];
  const targetTiming = parseTiming_(
    targetRow[COL.TIMING_JSON - 1],
    dateStr,
    targetTime
  );
  const phTiming = parseTiming_(
    phRow[COL.TIMING_JSON - 1],
    formatCellDate_(phRow[COL.DATE - 1]),
    formatCellTime_(phRow[COL.SUBMIT_TIME - 1])
  );

  if (phTiming.checkinTime && !targetTiming.checkinTime) {
    targetTiming.checkinTime = phTiming.checkinTime;
    targetTiming.checkinMs = phTiming.checkinMs;
  }
  if (phTiming.calledMs && phTiming.calledMs > (targetTiming.calledMs || 0)) {
    targetTiming.calledTime = phTiming.calledTime;
    targetTiming.calledMs = phTiming.calledMs;
  }
  if (phTiming.submitMs && (!targetTiming.submitMs || phTiming.submitMs < targetTiming.submitMs)) {
    targetTiming.submitMs = phTiming.submitMs;
  }

  const updates = {};
  const phStatus = String(phRow[COL.STATUS - 1] || "");
  const targetStatus = String(targetRow[COL.STATUS - 1] || "");
  if (
    phStatus === "看診中" &&
    (targetStatus === "待看診" || targetStatus === "初診待問")
  ) {
    targetTiming.firstConsultMs = phTiming.firstConsultMs || nowMs;
    targetTiming.segStartMs = phTiming.segStartMs || nowMs;
    updates[COL.STATUS] = "看診中";
    updates[COL.START_TIME] =
      formatCellTime_(phRow[COL.START_TIME - 1]) || formatHms_(nowMs);
    if (targetTiming.submitMs) {
      updates[COL.WAIT_MIN] = roundMin_(
        Math.max(0, targetTiming.firstConsultMs - targetTiming.submitMs)
      );
    }
  }
  updates[COL.TIMING_JSON] = JSON.stringify(targetTiming);
  writeRowCells_(sheet, targetIdx0 + 1, updates);
  sheet.deleteRow(phIdx0 + 1);
  return true;
}

function markFirstVisitFormDone_(sheet, visitNo, childName, nowMs, summaryText) {
  const rows = sheet.getDataRange().getValues();
  const todayStr = Utilities.formatDate(
    new Date(nowMs),
    "Asia/Taipei",
    "yyyy-MM-dd"
  );
  const rawVisitNo = String(visitNo || "").trim();
  const normalizedVisitNo = /^\d+$/.test(rawVisitNo)
    ? `${rawVisitNo}號`
    : rawVisitNo;
  const targetOrder = parseQueueOrder_(normalizedVisitNo);
  const targetName = String(childName || "").trim();
  if (targetOrder >= 999999 && !targetName) {
    return { matched: false, reason: "缺少看診號與姓名" };
  }

  let matchedPendingIdx = -1;
  let fallbackPendingIdx = -1;
  let existingOtherIdx = -1;

  for (let i = rows.length - 1; i >= 1; i--) {
    const rowDate = formatCellDate_(rows[i][COL.DATE - 1]);
    if (rowDate !== todayStr) continue;
    const status = String(rows[i][COL.STATUS - 1] || "").trim();
    const rowOrder = parseQueueOrder_(rows[i][COL.VISIT_NO - 1]);
    const rowName = String(rows[i][COL.CHILD_NAME - 1] || "").trim();
    const orderMatch = targetOrder < 999999 && rowOrder === targetOrder;
    const nameMatch = Boolean(targetName && rowName && rowName === targetName);

    if (status === "初診待問") {
      if (orderMatch && nameMatch) {
        matchedPendingIdx = i;
        break;
      }
      if ((orderMatch || nameMatch) && fallbackPendingIdx === -1) {
        fallbackPendingIdx = i;
      }
    } else if (existingOtherIdx === -1 && (orderMatch || nameMatch)) {
      existingOtherIdx = i;
    }
  }

  const rawSummary = String(summaryText || "").trim();
  const cleanSummary =
    rawSummary && !/^AI整理請求失敗/.test(rawSummary) ? rawSummary : "";

  const shouldUpgradeToFirstVisit = (vType) =>
    !vType || vType === "插卡報到" || vType === "複診";

  const fillMissingIdentity = (rowIdx0, upgradeVisitType) => {
    const patch = {};
    const curVisitNo = String(rows[rowIdx0][COL.VISIT_NO - 1] || "").trim();
    const curName = String(rows[rowIdx0][COL.CHILD_NAME - 1] || "").trim();
    const curVisitType = String(rows[rowIdx0][COL.VISIT_TYPE - 1] || "").trim();
    if (!curVisitNo && normalizedVisitNo) {
      patch[COL.VISIT_NO] = normalizedVisitNo;
      patch[COL.QUEUE_ORDER] = targetOrder;
    }
    if (!curName && targetName) {
      patch[COL.CHILD_NAME] = targetName;
    }
    if (upgradeVisitType && shouldUpgradeToFirstVisit(curVisitType)) {
      patch[COL.VISIT_TYPE] = "初診(表單直填)";
    }
    if (cleanSummary) {
      const curOther = String(rows[rowIdx0][COL.OTHER_DETAIL - 1] || "").trim();
      const prevTailMatch = curOther.match(/(\n---\n\[原填寫補充\][\s\S]*)$/);
      if (prevTailMatch) {
        patch[COL.OTHER_DETAIL] = `${cleanSummary}${prevTailMatch[1]}`;
      } else if (curOther && !/^\s*S\s*[:：]/m.test(curOther)) {
        patch[COL.OTHER_DETAIL] = `${cleanSummary}\n---\n[原填寫補充] ${curOther}`;
      } else {
        patch[COL.OTHER_DETAIL] = cleanSummary;
      }
    }
    if (Object.keys(patch).length > 0) {
      writeRowCells_(sheet, rowIdx0 + 1, patch);
    }
  };

  const finalIdx =
    matchedPendingIdx !== -1 ? matchedPendingIdx : fallbackPendingIdx;
  if (finalIdx !== -1) {
    applyTransition_(sheet, rows, finalIdx, "初診已問完", nowMs, false);
    fillMissingIdentity(finalIdx, true);
    return {
      matched: true,
      id: String(rows[finalIdx][COL.ID - 1] || ""),
    };
  }

  if (existingOtherIdx !== -1) {
    const existingStatus = String(
      rows[existingOtherIdx][COL.STATUS - 1] || ""
    ).trim();
    const existingVisitType = String(
      rows[existingOtherIdx][COL.VISIT_TYPE - 1] || ""
    ).trim();
    const canUpgradeType = shouldUpgradeToFirstVisit(existingVisitType);
    const shouldTransitionDone = existingStatus === "待看診" && canUpgradeType;
    if (shouldTransitionDone) {
      applyTransition_(sheet, rows, existingOtherIdx, "初診已問完", nowMs, false);
    }
    fillMissingIdentity(existingOtherIdx, true);
    return {
      matched: true,
      alreadyHandled: !shouldTransitionDone,
      id: String(rows[existingOtherIdx][COL.ID - 1] || ""),
    };
  }

  const newId = generateRecordId_(nowMs);
  const newRow = buildNewRowArray_({
    nowMs: nowMs,
    id: newId,
    status: "初診已問完",
    visitType: "初診(表單直填)",
    visitNo: normalizedVisitNo,
    childName: targetName,
    otherDetail: cleanSummary,
    lang: "zh",
  });
  sheet.appendRow(newRow);
  return {
    matched: false,
    created: true,
    id: newId,
  };
}

