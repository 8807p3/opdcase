function getOrCreateLogSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(LOG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(LOG_SHEET_NAME);
    sheet.appendRow(LOG_HEADERS);
    sheet.setFrozenRows(1);
    sheet
      .getRange(1, 1, 1, LOG_HEADERS.length)
      .setBackground("#16535a")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  }
  return sheet;
}

function logTokenUsage_(actionLabel, modelName, usageMetadata) {
  try {
    const u = usageMetadata || {};
    const promptTokens = Number(u.promptTokenCount || 0);
    const candidatesTokens = Number(u.candidatesTokenCount || 0);
    const thoughtsTokens = Number(u.thoughtsTokenCount || 0);
    const totalTokens = Number(
      u.totalTokenCount || promptTokens + candidatesTokens + thoughtsTokens
    );

    const price = MODEL_PRICING[modelName] || { input: 1.5, output: 7.5 };
    const costUsd =
      (promptTokens * price.input +
        (candidatesTokens + thoughtsTokens) * price.output) /
      1000000;
    const costTwd = costUsd * USD_TO_TWD;

    const now = new Date();
    const dateStr = Utilities.formatDate(now, "Asia/Taipei", "yyyy-MM-dd");
    const timeStr = Utilities.formatDate(now, "Asia/Taipei", "HH:mm:ss");

    const logSheet = getOrCreateLogSheet_();
    logSheet.appendRow([
      dateStr,
      timeStr,
      actionLabel || "unknown",
      modelName,
      promptTokens,
      candidatesTokens,
      thoughtsTokens,
      totalTokens,
      Number(costUsd.toFixed(6)),
      Number(costTwd.toFixed(4)),
    ]);
  } catch (err) {
    Logger.log("logTokenUsage_ error: " + err);
  }
}

function getOrCreateErrorSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(ERROR_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ERROR_SHEET_NAME);
    sheet.appendRow(ERROR_HEADERS);
    sheet.setFrozenRows(1);
    sheet
      .getRange(1, 1, 1, ERROR_HEADERS.length)
      .setBackground("#991b1b")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  }
  return sheet;
}

function logAiError_(actionLabel, modelName, stage, detail) {
  try {
    const now = new Date();
    const dateStr = Utilities.formatDate(now, "Asia/Taipei", "yyyy-MM-dd");
    const timeStr = Utilities.formatDate(now, "Asia/Taipei", "HH:mm:ss");
    const msg = String(detail || "").slice(0, 500);
    const errSheet = getOrCreateErrorSheet_();
    errSheet.appendRow([
      dateStr,
      timeStr,
      actionLabel || "unknown",
      modelName || "",
      stage || "",
      msg,
    ]);
  } catch (err) {
    Logger.log("logAiError_ error: " + err);
  }
}

function buildThinkingConfig_(modelName, thinkingSetting) {
  const m = String(modelName || "").toLowerCase();
  const level = String(thinkingSetting || "low").toLowerCase().trim();
  if (m.indexOf("flash-lite") !== -1) {
    return null;
  }
  if (m.indexOf("2.5") !== -1) {
    if (level === "off" || level === "none" || level === "0") {
      return { thinkingBudget: 0 };
    }
    if (level === "medium") return { thinkingBudget: 4096 };
    if (level === "high") return { thinkingBudget: 8192 };
    return { thinkingBudget: 1024 };
  }
  // Gemini 3.8 / 4 系列支援 low / medium / high（不支援 off/minimal，自動安全降為 low）
  if (level === "medium" || level === "high") {
    return { thinkingLevel: level };
  }
  return { thinkingLevel: "low" };
}

function isOpenAiModel_(modelName) {
  return /^(gpt-|o\d)/i.test(String(modelName || "").trim());
}

function getOpenAiApiKey_() {
  const props = PropertiesService.getScriptProperties();
  return (
    props.getProperty("OPENAI_API_KEY") ||
    props.getProperty("openAI_APIKEY") ||
    ""
  ).trim();
}

function buildOpenAiReasoningEffort_(thinkingSetting) {
  const level = String(thinkingSetting || "low").trim().toLowerCase();
  if (level === "off" || level === "none" || level === "minimal") return "none";
  if (level === "medium" || level === "high" || level === "xhigh" || level === "max") {
    return level;
  }
  return "low";
}

function toOpenAiSchema_(node) {
  if (!node || typeof node !== "object") return node;
  const out = {};
  if (node.type) {
    out.type = String(node.type).toLowerCase();
  }
  if (node.properties && typeof node.properties === "object") {
    out.properties = {};
    Object.keys(node.properties).forEach((k) => {
      out.properties[k] = toOpenAiSchema_(node.properties[k]);
    });
    out.additionalProperties = false;
  }
  if (node.items) {
    out.items = toOpenAiSchema_(node.items);
  }
  if (Array.isArray(node.required)) {
    out.required = node.required.slice();
  }
  if (Array.isArray(node.enum)) {
    out.enum = node.enum.slice();
  }
  return out;
}

function callOpenAiSingle_(
  modelName,
  prompt,
  responseSchema,
  temperature,
  thinkingSetting,
  actionLabel,
  apiKey
) {
  try {
    const reasoningEffort = buildOpenAiReasoningEffort_(thinkingSetting);
    const payload = {
      model: modelName,
      messages: [{ role: "user", content: prompt }],
      reasoning_effort: reasoningEffort,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "clinic_response",
          strict: true,
          schema: toOpenAiSchema_(responseSchema),
        },
      },
    };
    if (reasoningEffort === "none" && typeof temperature === "number") {
      payload.temperature = temperature;
    }

    const resp = UrlFetchApp.fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "post",
        contentType: "application/json",
        headers: { Authorization: "Bearer " + apiKey },
        muteHttpExceptions: true,
        payload: JSON.stringify(payload),
      }
    );

    if (resp.getResponseCode() !== 200) {
      const errMsg = `HTTP ${resp.getResponseCode()}: ${resp.getContentText()}`;
      Logger.log(`OpenAI ${modelName} ${errMsg}`);
      logAiError_(actionLabel, modelName, "http_error", errMsg);
      return null;
    }

    const body = JSON.parse(resp.getContentText());
    if (body && body.usage) {
      const u = body.usage;
      const reasoningTokens =
        (u.completion_tokens_details &&
          u.completion_tokens_details.reasoning_tokens) ||
        0;
      const outputTokens = Math.max(
        0,
        Number(u.completion_tokens || 0) - Number(reasoningTokens)
      );
      logTokenUsage_(actionLabel, modelName, {
        promptTokenCount: Number(u.prompt_tokens || 0),
        candidatesTokenCount: outputTokens,
        thoughtsTokenCount: Number(reasoningTokens),
        totalTokenCount: Number(u.total_tokens || 0),
      });
    }

    const rawText =
      body &&
      body.choices &&
      body.choices[0] &&
      body.choices[0].message &&
      body.choices[0].message.content;
    if (rawText) {
      return JSON.parse(rawText);
    }
    const finishReason =
      body && body.choices && body.choices[0] && body.choices[0].finish_reason;
    logAiError_(
      actionLabel,
      modelName,
      "empty_response",
      `finish_reason=${finishReason || "unknown"}`
    );
  } catch (err) {
    Logger.log(`OpenAI ${modelName} error: ${err}`);
    logAiError_(actionLabel, modelName, "exception", err);
  }
  return null;
}

function callGeminiSingle_(
  modelName,
  thinkingConfig,
  prompt,
  responseSchema,
  temperature,
  actionLabel,
  apiKey
) {
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const genConfig = {
      temperature: temperature,
      responseMimeType: "application/json",
      responseSchema: responseSchema,
    };
    if (thinkingConfig) {
      genConfig.thinkingConfig = thinkingConfig;
    }
    const resp = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json",
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: genConfig,
      }),
    });

    if (resp.getResponseCode() !== 200) {
      const errMsg = `HTTP ${resp.getResponseCode()}: ${resp.getContentText()}`;
      Logger.log(`Gemini ${modelName} ${errMsg}`);
      logAiError_(actionLabel, modelName, "http_error", errMsg);
      return null;
    }
    const body = JSON.parse(resp.getContentText());
    if (body && body.usageMetadata) {
      logTokenUsage_(actionLabel, modelName, body.usageMetadata);
    }
    const parts =
      body &&
      body.candidates &&
      body.candidates[0] &&
      body.candidates[0].content &&
      body.candidates[0].content.parts;
    const textPart = Array.isArray(parts)
      ? parts.find((p) => !p.thought && p.text) || parts[0]
      : null;
    const rawText = textPart && textPart.text;
    if (rawText) {
      return JSON.parse(rawText);
    }
    const finishReason =
      body && body.candidates && body.candidates[0] && body.candidates[0].finishReason;
    const blockReason =
      body && body.promptFeedback && body.promptFeedback.blockReason;
    logAiError_(
      actionLabel,
      modelName,
      "empty_response",
      `finishReason=${finishReason || "unknown"}, blockReason=${blockReason || "none"}`
    );
  } catch (err) {
    Logger.log(`Gemini ${modelName} error: ${err}`);
    logAiError_(actionLabel, modelName, "exception", err);
  }
  return null;
}

function callGeminiJson_(prompt, responseSchema, temperature, actionLabel) {
  const configMap = getConfigMap_();
  const primaryModel = String(configMap.AI_MODEL || GEMINI_MODEL).trim();
  const thinkingSetting = configMap.AI_THINKING || "low";
  const geminiKey = PropertiesService.getScriptProperties().getProperty(
    "GEMINI_API_KEY"
  );

  if (isOpenAiModel_(primaryModel)) {
    const openAiKey = getOpenAiApiKey_();
    if (openAiKey) {
      const openAiResult = callOpenAiSingle_(
        primaryModel,
        prompt,
        responseSchema,
        temperature,
        thinkingSetting,
        actionLabel,
        openAiKey
      );
      if (openAiResult) return openAiResult;
    } else {
      const msg = `AI_MODEL=${primaryModel} 但未設定 OPENAI_API_KEY，改用 ${GEMINI_FALLBACK_MODEL}`;
      Logger.log(msg);
      logAiError_(actionLabel, primaryModel, "missing_api_key", msg);
    }
    if (!geminiKey) {
      logAiError_(actionLabel, GEMINI_FALLBACK_MODEL, "missing_api_key", "未設定 GEMINI_API_KEY");
      return null;
    }
    return callGeminiSingle_(
      GEMINI_FALLBACK_MODEL,
      { thinkingBudget: 0 },
      prompt,
      responseSchema,
      temperature,
      actionLabel,
      geminiKey
    );
  }

  if (!geminiKey) {
    logAiError_(actionLabel, primaryModel, "missing_api_key", "未設定 GEMINI_API_KEY");
    return null;
  }

  const primaryResult = callGeminiSingle_(
    primaryModel,
    buildThinkingConfig_(primaryModel, thinkingSetting),
    prompt,
    responseSchema,
    temperature,
    actionLabel,
    geminiKey
  );
  if (primaryResult) return primaryResult;

  if (primaryModel !== GEMINI_FALLBACK_MODEL) {
    return callGeminiSingle_(
      GEMINI_FALLBACK_MODEL,
      { thinkingBudget: 0 },
      prompt,
      responseSchema,
      temperature,
      actionLabel,
      geminiKey
    );
  }
  return null;
}

function generateBlogGuide_(
  questionText,
  candidates,
  lang,
  clinicType,
  isDiscuss,
  parentStr
) {
  if (!questionText && (!candidates || candidates.length === 0)) {
    return null;
  }

  const isVi = lang === "vi";
  const isAdult = clinicType === "adult";
  const isSelf = String(parentStr || "").trim() === "獨自前來";
  const readerLabel = isSelf
    ? "你（個案本人）"
    : isAdult
    ? "個案／家屬"
    : "家長";
  const articlesBlock = (candidates || [])
    .slice(0, 5)
    .map(
      (c, idx) =>
        `【文章 ${idx + 1}】\n標題：${c.title}\n連結：${c.url}\n內容：${c.text}`
    )
    .join("\n\n");

  const prompt = [
    isSelf
      ? "你是精神科門診的衛教導讀編輯，正在直接協助「獨自前來看診的個案本人」閱讀林醫師部落格《314風神學院》的文章。請用尊重、平實、平輩的語氣直接稱呼對方「你」，嚴禁把對方當成家長或稱呼「孩子」；即使原文是給家長看的，也要自然轉譯成對本人實用的理解角度。"
      : isAdult
      ? "你是成人精神科門診的衛教導讀編輯，正在協助候診的個案或陪同家屬閱讀林醫師部落格《314風神學院》的文章。"
      : "你是兒童青少年精神科門診的衛教導讀編輯，正在協助候診的家長閱讀林醫師部落格《314風神學院》的文章。",
    isVi
      ? `【語言要求】${readerLabel}使用越南語（Tiếng Việt），請將 summary 與 followUpQuestion 全部用自然溫暖的「越南語」撰寫；但 supportiveNote、reEducativeNote 與 translatedOtherDetail 必須使用「繁體中文」給醫師看。`
      : `【語言要求】${readerLabel}使用繁體中文，summary、followUpQuestion、supportiveNote 與 reEducativeNote 皆使用繁體中文。`,
    `請根據「${readerLabel}的問題與狀況」以及「候選文章內容」，嚴格遵守以下規則：`,
    `1. 先判斷候選文章是否真的能回答${readerLabel}的問題。若只是擦邊球、明顯錯齡（例如學前兒童推到高中／成人文章，或高中生推到幼兒園文章）、不相關，或詢問高度個別化的調藥/劑量問題，請將 suitable 設為 false，不要硬塞文章。若提供「年齡」，導讀與心理治療草稿也請對齊該發展階段。`,
    isVi
      ? "2. 若 suitable 為 true，請『只根據提供的文章內容』用越南語撰寫一段 200～300 字的導讀，語氣溫暖好讀，禁止自行編造原文以外的醫療建議或劑量指示。結尾請固定加上：「Xem thêm thông tin tại liên kết bên dưới:」"
      : "2. 若 suitable 為 true，請『只根據提供的文章內容』撰寫一段 200～300 字的繁體中文導讀，語氣溫暖好讀，禁止自行編造原文以外的醫療建議或劑量指示。結尾請固定加上：「更多資訊請點選下面連結：」",
    "3. selectedUrls 請填入最相關的 1～2 篇文章連結（必須完全符合上方提供的連結）。",
    isDiscuss
      ? `4. followUpQuestion（本個案勾選了「要與醫師討論」，請務必幫醫師收集細節）：請針對目前資訊缺口提出「唯一 1 個」最核心、好回答的釐清問題（嚴禁因為已有文章導讀就留空，嚴禁一題塞多個問號）。優先順序：(1) 若未說明想討論什麼或寫得籠統，問「這次最想和醫師討論或解決哪一件事？」(2) 若勾選副作用或忘記／抗拒吃藥卻無細節，問「大概服藥後多久出現不適，或主要是忘記還是抗拒吃藥？」(3) 若勾選情緒／行為／人際問題卻無背景，問「這陣子大概持續多久了，主要發生在學校還是家裡？」(4) 唯有在時間、情境與訴求都已寫得非常完整時才可留空字串 ""。`
      : `4. followUpQuestion（選填）：只有在「${readerLabel}的問題寫得比較籠統（例如『最近不太好』、『情緒不好』）且需要幫醫師釐清重點」時，才提出「唯一 1 個」最核心、好回答的釐清問題（嚴禁一題塞多個問號）；若只是單純穩定回診／拿藥、問題已明確、或已有適合文章導讀，請直接留空字串 ""，不要硬擠問題。`,
    "5. 請同時在 supportiveNote 與 reEducativeNote 各自產生一段符合台灣精神科門診病歷記載規範的心理治療紀錄草稿（必須用繁體中文；若純粹僅有行政證明／單純生理調藥需求而無心理治療切入點，兩者請皆留空字串 \"\"），",
    getDualTherapyNoteRules_(),
    isVi
      ? `6. 若${readerLabel}的問題中含有越南語文字，請在 translatedOtherDetail 提供精確的繁體中文翻譯；若無則留空字串。`
      : "6. translatedOtherDetail 請留空字串。",
    `7. condensedNote（選填）：僅當【${readerLabel}的問題與狀況】中的「其他狀況補充」超過約 160 字時，請將補充敘述濃縮為 140 字以內的繁體中文重點（保留關鍵症狀、用藥疑問與核心訴求，禁止腦補、禁止 Emoji、禁止重複日期或『看診／拿藥』等欄位）；若未超過 160 字請留空字串 ""。`,
    "",
    `【${readerLabel}的問題與狀況】\n${questionText || "（無）"}`,
    "",
    articlesBlock ? `【候選文章】\n${articlesBlock}` : "【候選文章】\n（無）",
  ].join("\n");

  const parsed = callGeminiJson_(
    prompt,
    {
      type: "OBJECT",
      properties: {
        suitable: { type: "BOOLEAN" },
        summary: { type: "STRING" },
        followUpQuestion: { type: "STRING" },
        supportiveNote: { type: "STRING" },
        reEducativeNote: { type: "STRING" },
        translatedOtherDetail: { type: "STRING" },
        condensedNote: { type: "STRING" },
        selectedUrls: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
      },
      required: [
        "suitable",
        "summary",
        "followUpQuestion",
        "supportiveNote",
        "reEducativeNote",
        "translatedOtherDetail",
        "condensedNote",
        "selectedUrls",
      ],
    },
    0.2,
    "門診送出導讀"
  );

  if (!parsed) return null;
  return {
    suitable: Boolean(parsed.suitable),
    summary: String(parsed.summary || "").trim(),
    followUpQuestion: String(parsed.followUpQuestion || "").trim(),
    therapyNote: combineTherapyNotes_(
      parsed.supportiveNote,
      parsed.reEducativeNote
    ),
    translatedOtherDetail: String(parsed.translatedOtherDetail || "").trim(),
    condensedNote: String(parsed.condensedNote || "").trim(),
    selectedUrls: Array.isArray(parsed.selectedUrls)
      ? parsed.selectedUrls
      : [],
  };
}

function handleFollowUpChat_(
  message,
  history,
  candidates,
  lang,
  existingContext,
  clinicType
) {
  const isVi = lang === "vi";
  const isAdult = clinicType === "adult";
  if (!message) {
    return {
      reply: isVi
        ? "Đã ghi nhận thông tin bổ sung cho bác sĩ. Khi vào khám bác sĩ sẽ trao đổi trực tiếp với bạn."
        : "已幫您把這段補充記錄下來，等一下進診間時醫師會親自為您說明與討論。",
      clinicalNote: "",
      condensedNote: "",
      therapyNote: "",
      selectedUrls: [],
    };
  }

  const articlesBlock = (candidates || [])
    .slice(0, 5)
    .map(
      (c, idx) =>
        `【文章 ${idx + 1}】\n標題：${c.title}\n連結：${c.url}\n內容：${c.text}`
    )
    .join("\n\n");

  const historyBlock = (history || [])
    .slice(-6)
    .map(
      (h) =>
        `${h.role === "user" ? (isAdult ? "來診者" : "家長") : "小幫手"}：${h.text}`
    )
    .join("\n");

  const ctx = existingContext || {};
  const isSelf = String(ctx.parent || "").trim() === "獨自前來";
  const isDiscuss = ctx.q1 === "要與醫師討論";
  const existingParts = [];
  if (ctx.age) existingParts.push(`年齡：${ctx.age}歲`);
  if (ctx.parent) existingParts.push(`陪同狀況：${ctx.parent}`);
  if (ctx.q1) existingParts.push(`Q1看診狀況：${ctx.q1}`);
  if (ctx.issues) existingParts.push(`初始勾選問題：${ctx.issues}`);
  if (ctx.otherDetail) existingParts.push(`先前補充紀錄：\n${ctx.otherDetail}`);
  if (ctx.therapyNote) {
    existingParts.push(`目前已有心理治療紀錄草稿：\n${ctx.therapyNote}`);
  }
  const existingBlock = existingParts.join("\n\n");

  const prompt = [
    isAdult
      ? "你是精神科門診的候診小幫手，正在與候診中的成人個案或陪同家屬對話。"
      : "你是兒童青少年精神科門診的候診小幫手，正在與候診中的人對話。",
    isVi
      ? "【語言要求】對方使用越南語（Tiếng Việt），reply 請用自然溫暖的「越南語」回覆；supportiveNote、reEducativeNote 與 clinicalNote 必須使用「繁體中文」給醫師看。"
      : "【語言要求】請使用繁體中文回覆。",
    "",
    "【對象辨識】",
    isSelf
      ? "- 本個案勾選「獨自前來」，對方就是個案本人。請直接以尊重、平實、平輩的語氣稱呼「你」，嚴禁把對方當成家長或稱呼「孩子」，也不要說教或幫父母站隊。"
      : isAdult
      ? "- 依對話自動判斷對象為「成人個案本人」或「陪同家屬」：語氣尊重平穩、同理困擾與負荷、不說教。"
      : "- 依對話自動判斷對象為「家長」或「兒少本人」：對家長同理負荷、不指責；對兒少站在平輩角度、不說教也不幫父母站隊。",
    "",
    "【對話策略（reply 80～150 字，自然溫暖如手機聊天）】",
    "- 不重複跳針：勿每輪都說「我會記下來給醫師」，勿重複相同安慰語或換句話逼問已答過／答「不知道」的問題。",
    isDiscuss
      ? "- A 補充病情（要與醫師討論個案）：每輪請兼具「支持＋微覺察＋收集細節」：① 先真誠同理照顧負荷並用 1 句不說教的視角轉換／正常化（如看見行為背後的精力耗盡、挫折或藥效波動，而非故意作對，但嚴禁下診斷）；② 視目前缺口追問「唯一 1 個」帶覺察且好回答的細節（最多 2～3 輪病史即止），優先補齊：何時開始／持續多久、發生情境與前因（如「衝突前通常發生了什麼，孩子當下較像累了、卡住還是焦慮？」）、與服藥／漏藥的關聯、今天最想優先解決的目標；③ 若重點已齊全或對方語氣想結束，用 1～2 句「重點回映」肯定家長的觀察、把剛才線索整理成進診間可與醫師對焦的方向後溫暖收尾。"
      : "- A 補充病情：先簡短同理辛苦並適度正常化／肯定觀察，再確認已記錄；先前對話已問過 1 次病史即止，勿連續盤問細節。",
    "- B 抒發／閒聊：先簡短鏡映感受，點到為止不分析；僅在對方仍在傾訴時順勢輕問 1 個具體生活小問題，若對方語氣已收斂（道謝／簡短附和／無其他事）則溫暖收尾、不要再硬拋問題。",
    articlesBlock
      ? "- C 推薦文章：僅在對方主動提問或聊出新困擾且下方文章高度切合時，於 selectedUrls 填 1 篇連結；簡短回覆或純抒發時 selectedUrls 必須為 []。reply 內嚴禁出現任何網址。"
      : "- C 本輪無可參考文章，selectedUrls 必須為 []，reply 內嚴禁出現任何網址。",
    "- D 安全護欄：若出現自傷、想消失、絕望或受暴訊號，立即停止反問，溫和提醒撥打 1925 安心專線並通知現場診間人員。",
    "- 邊界：嚴禁挖掘深層創傷、下診斷或給調藥建議。",
    "",
    "【clinicalNote 診間摘要規則】",
    "- 僅記錄「新出現的客觀事實、臨床疑問或整理出的核心需求」（10～35 字繁中，無中括號標籤、句尾不加句號）。",
    "- 若先前紀錄已提過該事件，只寫新增細節或擔心，勿重複事件名稱；純禮貌回應（好、謝謝）或無新資訊之閒聊請留空字串 \"\"。",
    "",
    "【condensedNote 滾動濃縮規則】",
    `- ${
      ctx.hasCondensed || String(ctx.otherDetail || "").length > 130
        ? "先前補充紀錄加上本輪新資訊已偏長，請務必整合【先前補充紀錄】與本輪新出現的 clinicalNote，產出 140 字以內的繁體中文滾動濃縮重點（保留關鍵症狀、用藥疑問與家長核心訴求，禁止腦補與 Emoji）；若本輪無新資訊且先前已有濃縮可留空字串 \"\"。"
        : "若【先前補充紀錄】加上本輪新出現的 clinicalNote 總長度超過 160 字，請整合全部內容產出 140 字以內的繁體中文滾動濃縮重點（保留關鍵症狀、用藥疑問與家長核心訴求，禁止腦補與 Emoji）；若總長度未超過 160 字請留空字串 \"\"。"
    }`,
    "",
    ...(articlesBlock
      ? [
          "【supportiveNote 與 reEducativeNote 病歷草稿規則】",
          "- 僅當 selectedUrls 非空時，整合【個案先前問卷與既有紀錄】與新文章重點各自產出完整繁中紀錄；若 selectedUrls 為空，兩者皆留空字串 \"\"。",
          getDualTherapyNoteRules_(),
          "",
        ]
      : [
          "【病歷草稿】本輪無可推薦文章，supportiveNote 與 reEducativeNote 請皆留空字串 \"\"。",
          "",
        ]),
    existingBlock ? `【個案先前問卷與既有紀錄】\n${existingBlock}\n` : "",
    historyBlock ? `【先前對話】\n${historyBlock}\n` : "",
    `【對方最新訊息】\n${message}\n`,
    articlesBlock ? `【可參考的《314風神學院》文章（未曾推薦過）】\n${articlesBlock}` : "",
  ]
    .filter((line) => line !== "")
    .join("\n");

  const parsed = callGeminiJson_(
    prompt,
    {
      type: "OBJECT",
      properties: {
        reply: { type: "STRING" },
        clinicalNote: { type: "STRING" },
        condensedNote: { type: "STRING" },
        supportiveNote: { type: "STRING" },
        reEducativeNote: { type: "STRING" },
        selectedUrls: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
      },
      required: [
        "reply",
        "clinicalNote",
        "condensedNote",
        "supportiveNote",
        "reEducativeNote",
        "selectedUrls",
      ],
    },
    0.25,
    "對話追問"
  );

  if (!parsed) {
    const isTrivial =
      /^(好|好的|好喔|謝謝|感謝|了解|知道了|沒問題|ok|okay)[！!。.\s]*$/i.test(
        message
      );
    return {
      reply: isVi
        ? "Vất vả cho bạn rồi, hãy nghỉ ngơi một chút nhé. Tôi đã ghi lại thông tin này để bạn trao đổi trực tiếp với bác sĩ khi vào khám."
        : "辛苦了，先讓自己喘口氣。這段狀況已經先幫您記下來，等一下進診間時可以直接和醫師聊聊。",
      clinicalNote: isTrivial ? "" : message,
      condensedNote: "",
      therapyNote: "",
      selectedUrls: [],
    };
  }

  const cleanReply = String(parsed.reply || "")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[：:]\s*$/, "")
    .trim();

  return {
    reply: cleanReply,
    clinicalNote: String(parsed.clinicalNote || "").trim(),
    condensedNote: String(parsed.condensedNote || "").trim(),
    therapyNote: combineTherapyNotes_(
      parsed.supportiveNote,
      parsed.reEducativeNote
    ),
    selectedUrls: Array.isArray(parsed.selectedUrls)
      ? parsed.selectedUrls
      : [],
  };
}

function getTherapyNoteCoreRules_() {
  return [
    "- 主題篩選（極重要）：若有複數主訴，請擇 1～2 個最具心理治療介入價值的核心議題聚焦撰寫（優先順序：情緒調節／衝動暴怒、親子互動／教養負荷、同儕人際／拒學與學校適應焦慮、服藥抗拒背後的心理阻力與病識感建立、作息與執行功能適應技巧），勿寫成流水帳。",
    "- 避開硬湊：勿將「純開立診斷書／評估證明／行政申請」或「純詢問藥物劑量／單純生理副作用／藥量不足」直接當作治療主標題；除非背後伴隨明顯教養焦慮或服藥心理阻力，才轉由疾病適應／教養支持切入。若個案純粹僅有行政或單純生理調藥需求、無心理治療切入點，supportiveNote 與 reEducativeNote 請皆留空字串 \"\"。",
    "- 視角：完全站在「醫師於診間進行心理治療介入」的 HIS 病歷視角撰寫，將臨床觀念直接轉化為心理治療技術用語（如：情緒承接與同理、認知再架構、行為因應策略訓練、親師協作與作息結構化引導、病識感建立）。",
    "- 嚴禁引用任何閱讀材料！絕對不可出現「衛教」、「文章」、「文中」、「看文章」、「部落格」、「資料指出」、「資料顯示」、「網站」、「連結」等字眼（健保審查會將衛教視為一般診察而不予給付）。",
    "- 嚴禁虛構尚未發生的診間對話或個案反應，只依據家長已知主訴與臨床治療切入點撰寫。",
    "- 寫法對比：不可寫「文章指出返校宜由家長與學校合作」；應改寫為「引導家長採漸進式作息調整與視覺化日程建立可預期感，並討論親師與輔導室協作原則」。",
  ];
}

function getDualTherapyNoteRules_() {
  return [
    "【心理治療病歷撰寫規範（極重要，需同時產出 Supportive 與 Re-educative 兩份草稿）】",
    ...getTherapyNoteCoreRules_(),
    "- supportiveNote（支持性心理治療）重點：情緒承接與同理、減輕症狀與教養壓力負荷、維繫治療聯盟與疾病適應支持。格式嚴格為：",
    "治療標題：Supportive Psychotherapy - <具體主題>",
    "相關內容記載：<約 60～120 字>",
    "- reEducativeNote（再教育性心理治療）重點：病識感建立、認知再架構、具體行為修正與環境／執行功能適應技巧引導。格式嚴格為：",
    "治療標題：Re-educative Psychotherapy - <具體主題>",
    "相關內容記載：<約 60～120 字>",
  ].join("\n");
}

function combineTherapyNotes_(supportiveRaw, reEducativeRaw) {
  const s = formatTherapyNote_(supportiveRaw);
  const r = formatTherapyNote_(reEducativeRaw);
  if (s && r) return `${s}\n\n---\n\n${r}`;
  return s || r || "";
}

function formatTherapyNote_(text) {
  return String(text || "")
    .trim()
    .replace(/\s*(相關內容記載：)/g, "\n$1")
    .replace(/(?:該|此|本)?(?:文章|文中|部落格|資料)(?:中)?(?:指出|提到|建議|說明|顯示)[，,：:\s]*/g, "");
}

