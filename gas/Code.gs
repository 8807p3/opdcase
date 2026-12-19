function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet(e) {
  const clinicOpen = isClinicOpen_();
  const clinicType = getClinicType_();
  const firstVisitMode = getFirstVisitMode_();
  if (e && e.parameter && e.parameter.action === "status") {
    return jsonResponse_({
      ok: true,
      clinicOpen: clinicOpen,
      clinicType: clinicType,
      firstVisitMode: firstVisitMode,
      publicConfig: getPublicConfig_(),
    });
  }

  const authErr = requireDoctorAuth_(e && e.parameter ? e.parameter.pin : "");
  if (authErr) return authErr;

  if (e && e.parameter && e.parameter.action === "usage") {
    const logSheet = getOrCreateLogSheet_();
    const rows = logSheet.getDataRange().getValues();
    const todayStr = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
    const logs = [];
    let totalCalls = 0;
    let totalTokens = 0;
    let totalThinkingTokens = 0;
    let totalUsd = 0;
    let todayCalls = 0;
    let todayUsd = 0;

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const dStr =
        r[0] instanceof Date
          ? Utilities.formatDate(r[0], "Asia/Taipei", "yyyy-MM-dd")
          : String(r[0] || "");
      const tStr =
        r[1] instanceof Date
          ? Utilities.formatDate(r[1], "Asia/Taipei", "HH:mm:ss")
          : String(r[1] || "");
      const inputT = Number(r[4] || 0);
      const outputT = Number(r[5] || 0);
      const thinkT = Number(r[6] || 0);
      const totT = Number(r[7] || 0);
      const usd = Number(r[8] || 0);
      const twd = Number(r[9] || 0);

      totalCalls++;
      totalTokens += totT;
      totalThinkingTokens += thinkT;
      totalUsd += usd;
      if (dStr === todayStr) {
        todayCalls++;
        todayUsd += usd;
      }

      logs.push({
        date: dStr,
        time: tStr,
        action: String(r[2] || ""),
        model: String(r[3] || ""),
        inputTokens: inputT,
        outputTokens: outputT,
        thinkingTokens: thinkT,
        totalTokens: totT,
        costUsd: usd,
        costTwd: twd,
      });
    }

    logs.reverse();
    return jsonResponse_({
      ok: true,
      summary: {
        totalCalls: totalCalls,
        totalTokens: totalTokens,
        totalThinkingTokens: totalThinkingTokens,
        totalUsd: Number(totalUsd.toFixed(4)),
        totalTwd: Number((totalUsd * USD_TO_TWD).toFixed(2)),
        todayCalls: todayCalls,
        todayUsd: Number(todayUsd.toFixed(4)),
        todayTwd: Number((todayUsd * USD_TO_TWD).toFixed(2)),
      },
      logs: logs.slice(0, 200),
    });
  }

  return getRecordsResponse_(e && e.parameter ? e.parameter.date : "");
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");

    if (payload.action === "checkPinStatus") {
      return jsonResponse_({
        ok: true,
        pinRequired: getDoctorPin_() !== "",
        firstVisitMode: getFirstVisitMode_(),
        clinicOpen: isClinicOpen_(),
        clinicType: getClinicType_(),
      });
    }

    if (payload.action === "verifyPin") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      if (
        payload.firstVisitMode === "self" ||
        payload.firstVisitMode === "staff"
      ) {
        PropertiesService.getScriptProperties().setProperty(
          "FIRST_VISIT_MODE",
          payload.firstVisitMode
        );
      }
      return jsonResponse_({
        ok: true,
        pinRequired: getDoctorPin_() !== "",
        firstVisitMode: getFirstVisitMode_(),
      });
    }

    if (payload.action === "getRecords") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      return getRecordsResponse_(payload.date);
    }

    if (payload.action === "getAnalytics") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const sheet = getOrCreateSheet_();
      const startDate = String(payload.startDate || "").trim();
      const endDate = String(payload.endDate || "").trim();
      const records = getAnalyticsRecords_(sheet, startDate, endDate);
      return jsonResponse_({
        ok: true,
        startDate: startDate,
        endDate: endDate,
        records: records,
      });
    }

    if (payload.action === "setClinicOpen") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const nextOpen = Boolean(payload.open);
      const props = PropertiesService.getScriptProperties();
      props.setProperty("CLINIC_OPEN", nextOpen ? "true" : "false");
      if (payload.clinicType === "adult" || payload.clinicType === "child") {
        props.setProperty("CLINIC_TYPE", payload.clinicType);
      }
      return jsonResponse_({
        ok: true,
        clinicOpen: nextOpen,
        clinicType: getClinicType_(),
      });
    }

    if (payload.action === "setClinicType") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const nextType = payload.clinicType === "adult" ? "adult" : "child";
      PropertiesService.getScriptProperties().setProperty(
        "CLINIC_TYPE",
        nextType
      );
      return jsonResponse_({ ok: true, clinicType: nextType });
    }

    if (payload.action === "setFirstVisitMode") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const nextMode = payload.mode === "staff" ? "staff" : "self";
      PropertiesService.getScriptProperties().setProperty(
        "FIRST_VISIT_MODE",
        nextMode
      );
      return jsonResponse_({ ok: true, firstVisitMode: nextMode });
    }

    if (payload.action === "mergeRecords") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const keepId = String(payload.keepId || "");
      const dropIds = Array.isArray(payload.dropIds) ? payload.dropIds : [];
      const res = withSheetLock_(() =>
        mergeRecordsByIds_(getOrCreateSheet_(), keepId, dropIds)
      );
      if (!res.ok) return jsonResponse_(res);
      return getRecordsResponse_(payload.date);
    }

    if (
      payload.action === "transitionStatus" ||
      payload.action === "markDone"
    ) {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const targetId = String(payload.id || "");
      const nextStatus = String(
        payload.targetStatus || payload.status || "已看診"
      );
      const nowMs = Date.now();
      const found = withSheetLock_(() => {
        const sheet = getOrCreateSheet_();
        const rows = sheet.getDataRange().getValues();
        const idx = findRowIndexById_(rows, targetId);
        if (idx === -1) return false;
        applyTransition_(
          sheet,
          rows,
          idx,
          nextStatus,
          nowMs,
          payload.autoFinishOther !== false
        );
        return true;
      });
      if (!found) {
        return jsonResponse_({ ok: false, error: "找不到該筆資料" });
      }
      return getRecordsResponse_(payload.date);
    }

    if (payload.action === "firstVisitFormDone") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const result = withSheetLock_(() => {
        const sheet = getOrCreateSheet_();
        return markFirstVisitFormDone_(
          sheet,
          payload.visitNo,
          payload.childName,
          Date.now(),
          payload.summary
        );
      });
      return jsonResponse_(Object.assign({ ok: true }, result));
    }

    if (payload.action === "deleteRecord") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const targetId = String(payload.id || "");
      const found = withSheetLock_(() => {
        const sheet = getOrCreateSheet_();
        const rows = sheet.getDataRange().getValues();
        const idx = findRowIndexById_(rows, targetId);
        if (idx <= 0) return false;
        sheet.deleteRow(idx + 1);
        return true;
      });
      if (!found) {
        return jsonResponse_({ ok: false, error: "找不到該筆資料" });
      }
      return getRecordsResponse_(payload.date);
    }

    if (payload.action === "updateDoctorMeta") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const targetId = String(payload.id || "");
      const found = withSheetLock_(() => {
        const sheet = getOrCreateSheet_();
        const rows = sheet.getDataRange().getValues();
        const idx = findRowIndexById_(rows, targetId);
        if (idx === -1) return false;
        const updates = {};
        if (Array.isArray(payload.doctorTags)) {
          updates[COL.DOCTOR_TAGS] = payload.doctorTags
            .map((s) => String(s || "").trim())
            .filter(Boolean)
            .join(", ");
        }
        if (payload.doctorNote !== undefined) {
          updates[COL.DOCTOR_NOTE] = String(payload.doctorNote || "");
        }
        let merged = false;
        if (payload.visitNo !== undefined) {
          const vNo = String(payload.visitNo || "").trim();
          updates[COL.VISIT_NO] = vNo;
          updates[COL.QUEUE_ORDER] = parseQueueOrder_(vNo);
        }
        if (payload.childName !== undefined) {
          updates[COL.CHILD_NAME] = String(payload.childName || "").trim();
        }
        if (
          payload.queueOrder !== undefined &&
          payload.queueOrder !== null &&
          !isNaN(Number(payload.queueOrder))
        ) {
          updates[COL.QUEUE_ORDER] = Number(payload.queueOrder);
        }
        writeRowCells_(sheet, idx + 1, updates);
        if (payload.visitNo !== undefined) {
          const refreshedRows = sheet.getDataRange().getValues();
          merged = mergePlaceholderOnVisitNoEdit_(
            sheet,
            refreshedRows,
            idx,
            String(payload.visitNo || "").trim(),
            Date.now()
          );
        }
        return { found: true, merged: merged };
      });
      if (!found || !found.found) {
        return jsonResponse_({ ok: false, error: "找不到該筆資料" });
      }
      return jsonResponse_({
        ok: true,
        id: targetId,
        merged: Boolean(found.merged),
      });
    }

    if (payload.action === "checkinBridge") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const eventType = String(payload.event || "").trim();
      const kseq = parseInt(payload.kseq, 10);
      if (!kseq || kseq <= 0) {
        return jsonResponse_({ ok: false, error: "無效的看診號 kseq" });
      }
      const eventTime = String(payload.time || "").trim();
      const nowMs = Date.now();
      const result = withSheetLock_(() => {
        const sheet = getOrCreateSheet_();
        return handleCheckinBridge_(sheet, eventType, kseq, eventTime, nowMs);
      });
      return jsonResponse_(result);
    }

    if (payload.action === "quickAddPatient") {
      const authErr = requireDoctorAuth_(payload.pin);
      if (authErr) return authErr;
      const nowMs = Date.now();
      const id =
        Utilities.formatDate(new Date(nowMs), "Asia/Taipei", "HHmmss") +
        "-" +
        Math.floor(1000 + Math.random() * 9000);
      const isFirst = payload.isFirstVisit === true;
      const visitType = isFirst ? "初診(快速登錄)" : "複診(快速登錄)";
      const initialStatus = String(
        payload.initialStatus || (isFirst ? "初診已問完" : "待看診")
      );
      const row = buildNewRowArray_({
        nowMs: nowMs,
        id: id,
        status: initialStatus,
        visitType: visitType,
        visitNo: String(payload.visitNo || "").trim(),
        childName: String(payload.childName || "").trim(),
        doctorTags: "",
        doctorNote: String(payload.doctorNote || "").trim(),
        lang: "zh",
      });
      withSheetLock_(() => {
        const sheet = getOrCreateSheet_();
        if (initialStatus === "看診中") {
          const rows = sheet.getDataRange().getValues();
          const todayStr = Utilities.formatDate(
            new Date(nowMs),
            "Asia/Taipei",
            "yyyy-MM-dd"
          );
          for (let i = 1; i < rows.length; i++) {
            const otherDate =
              rows[i][COL.DATE - 1] instanceof Date
                ? Utilities.formatDate(
                    rows[i][COL.DATE - 1],
                    "Asia/Taipei",
                    "yyyy-MM-dd"
                  )
                : String(rows[i][COL.DATE - 1] || "");
            if (
              otherDate === todayStr &&
              String(rows[i][COL.STATUS - 1] || "") === "看診中"
            ) {
              finalizeToDone_(sheet, i, rows[i], nowMs);
            }
          }
        }
        sheet.appendRow(row);
      });
      return getRecordsResponse_(payload.date);
    }

    if (!isClinicOpen_()) {
      return jsonResponse_({
        ok: false,
        closed: true,
        error: "目前為非門診時段，已暫停填寫。",
      });
    }

    if (payload.action === "chat") {
      const targetId = String(payload.id || "");
      const message = String(payload.message || "").trim();
      const lang = String(payload.lang || "zh");
      const clinicType =
        payload.clinicType === "adult" || payload.clinicType === "child"
          ? payload.clinicType
          : getClinicType_();
      const candidates = payload.candidates || [];
      const existingContext = targetId
        ? getFollowUpContext_(getOrCreateSheet_(), targetId)
        : null;
      const chatRes = handleFollowUpChat_(
        message,
        payload.history || [],
        candidates,
        lang,
        existingContext,
        clinicType
      );
      const hasNewArticles =
        chatRes.selectedUrls && chatRes.selectedUrls.length > 0;
      const newTitles = hasNewArticles
        ? candidates
            .filter((c) => chatRes.selectedUrls.indexOf(c.url) !== -1)
            .map((c) => c.title)
        : [];
      const noteForDoctor = chatRes.clinicalNote || "";
      const condensedForDoctor = chatRes.condensedNote || "";
      if (noteForDoctor || condensedForDoctor || hasNewArticles) {
        withSheetLock_(() => {
          const sheet = getOrCreateSheet_();
          updateRowOnFollowUp_(
            sheet,
            targetId,
            noteForDoctor,
            hasNewArticles ? chatRes.therapyNote : "",
            newTitles,
            condensedForDoctor
          );
        });
      }
      return jsonResponse_({
        ok: true,
        reply: chatRes.reply,
        selectedUrls: chatRes.selectedUrls,
      });
    }

    // 預設：新增門診登記（支援初診報到 ＆ 複診問卷）
    const d = payload.data || {};
    const lang = String(payload.lang || "zh");
    const nowMs = Date.now();
    const id =
      Utilities.formatDate(new Date(nowMs), "Asia/Taipei", "HHmmss") +
      "-" +
      Math.floor(1000 + Math.random() * 9000);

    const isFirstVisit = d.visitCategory === "first";
    if (isFirstVisit) {
      const firstVisitMode = getFirstVisitMode_();
      const visitType =
        firstVisitMode === "staff"
          ? "初診(專人問)"
          : d.firstVisitTarget === "adult"
          ? "初診(大人/自填)"
          : "初診(兒青/自填)";
      const rowParams = {
        nowMs: nowMs,
        id: id,
        status: "初診待問",
        visitType: visitType,
        visitNo: String(d.visitNo || "").trim(),
        childName: String(d.childName || "").trim(),
        age: String(d.age || "").trim(),
        doctorTags: "",
        lang: lang,
      };
      const finalId = withSheetLock_(() => {
        const sheet = getOrCreateSheet_();
        const kseq = parseQueueOrder_(rowParams.visitNo);
        if (kseq < 999999 || normalizePersonName_(rowParams.childName)) {
          const rows = sheet.getDataRange().getValues();
          const dateStr = Utilities.formatDate(
            new Date(nowMs),
            "Asia/Taipei",
            "yyyy-MM-dd"
          );
          const sessionSlot = getSessionSlot_(formatHms_(nowMs));
          const existingIdx = findBestMergeTargetRow_(
            rows,
            dateStr,
            kseq,
            sessionSlot,
            rowParams.childName
          );
          if (existingIdx !== -1) {
            return mergeSubmittedRow_(
              sheet,
              existingIdx,
              rows[existingIdx],
              rowParams,
              nowMs
            ).id;
          }
        }
        sheet.appendRow(buildNewRowArray_(rowParams));
        return id;
      });
      return jsonResponse_({
        ok: true,
        id: finalId,
        isFirstVisit: true,
        firstVisitMode: firstVisitMode,
        aiGuide: null,
      });
    }

    const certText = d.needCert
      ? d.certDetail || "需要評估/診斷證明（未填細節）"
      : "";

    // 若狀況穩定純拿藥且無補充問題，不產出心理治療紀錄
    const hasClinicalIssue =
      (d.issues && d.issues.length > 0) ||
      Boolean((d.otherDetail || "").trim()) ||
      d.q1 === "要與醫師討論";

    // 若無自傷風險且有提供候選文章，請 Gemini 判斷適配度並產出導讀
    const clinicType =
      payload.clinicType === "adult" || payload.clinicType === "child"
        ? payload.clinicType
        : getClinicType_();
    let aiGuide = null;
    if (
      !d.selfHarm &&
      (payload.questionText ||
        (payload.candidates && payload.candidates.length > 0))
    ) {
      aiGuide = generateBlogGuide_(
        payload.questionText,
        payload.candidates,
        lang,
        clinicType,
        d.q1 === "要與醫師討論",
        String(d.parent || "").trim()
      );
    }

    const recommendedTitles =
      aiGuide && aiGuide.suitable && aiGuide.selectedUrls.length > 0
        ? (payload.candidates || [])
            .filter((c) => aiGuide.selectedUrls.indexOf(c.url) !== -1)
            .map((c) => c.title)
        : aiGuide && aiGuide.suitable === false
        ? []
        : d.recommendedTitles || [];

    const therapyNote =
      hasClinicalIssue && aiGuide && aiGuide.therapyNote
        ? aiGuide.therapyNote
        : "";

    const rawOtherDetail =
      lang === "vi" &&
      aiGuide &&
      aiGuide.translatedOtherDetail &&
      d.otherDetail
        ? `${d.otherDetail}（翻譯：${aiGuide.translatedOtherDetail}）`
        : d.otherDetail || "";
    const initialCondensed =
      rawOtherDetail.length > 160 && aiGuide && aiGuide.condensedNote
        ? aiGuide.condensedNote
        : "";
    const otherDetailText = mergeOtherDetail_(rawOtherDetail, initialCondensed);

    const medDaysVal =
      d.medDays !== undefined &&
      d.medDays !== null &&
      String(d.medDays).trim() !== ""
        ? String(d.medDays).trim()
        : "";

    const rowParams = {
      nowMs: nowMs,
      id: id,
      status: "待看診",
      visitType: "複診",
      visitNo: String(d.visitNo || "").trim(),
      childName: String(d.childName || "").trim(),
      age: String(d.age || "").trim(),
      parent: d.parent || "",
      q1: d.q1 || "",
      q2: d.q2 || "",
      medDays: medDaysVal,
      recentStatus: d.recentStatus || "",
      issuesText: (d.issues || []).join("；"),
      otherDetail: otherDetailText,
      certText: certText,
      therapyNote: therapyNote,
      recommendedTitlesText: recommendedTitles.join("；"),
      lang: lang,
    };

    const finalId = withSheetLock_(() => {
      const sheet = getOrCreateSheet_();
      const kseq = parseQueueOrder_(rowParams.visitNo);
      if (kseq < 999999 || normalizePersonName_(rowParams.childName)) {
        const rows = sheet.getDataRange().getValues();
        const dateStr = Utilities.formatDate(
          new Date(nowMs),
          "Asia/Taipei",
          "yyyy-MM-dd"
        );
        const sessionSlot = getSessionSlot_(formatHms_(nowMs));
        const existingIdx = findBestMergeTargetRow_(
          rows,
          dateStr,
          kseq,
          sessionSlot,
          rowParams.childName
        );
        if (existingIdx !== -1) {
          return mergeSubmittedRow_(
            sheet,
            existingIdx,
            rows[existingIdx],
            rowParams,
            nowMs
          ).id;
        }
      }
      sheet.appendRow(buildNewRowArray_(rowParams));
      return id;
    });

    return jsonResponse_({ ok: true, id: finalId, aiGuide: aiGuide });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}
