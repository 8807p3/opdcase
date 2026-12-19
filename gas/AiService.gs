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
  const readerDesc = isSelf
    ? "獨自前來看診的個案本人。請全程直接稱呼「你」，以平輩、尊重、平實的語氣對話，並將參考內容轉成對本人實用的角度。"
    : isAdult
    ? "成人精神科門診的個案或陪同家屬。請以尊重、平穩、溫暖的語氣對話。"
    : "兒童青少年精神科門診的家長。請以同理、不指責、好讀溫暖的語氣對話。";
  const readerShort = isSelf ? "你" : isAdult ? "對方" : "家長";
  const endLine = isVi
    ? "Xem thêm thông tin tại liên kết bên dưới:"
    : "更多資訊請點選下面連結：";
  const langLine = isVi
    ? "summary 與 followUpQuestion 用自然溫暖的「越南語」；supportiveNote、reEducativeNote、condensedNote 與 translatedOtherDetail 用「繁體中文」。"
    : "所有輸出欄位皆用「繁體中文」。";

  const articlesBlock = (candidates || [])
    .slice(0, 5)
    .map(
      (c, idx) =>
        `【文章 ${idx + 1}】\n標題：${c.title}\n連結：${c.url}\n內容：${c.text}`
    )
    .join("\n\n");

  const prompt = [
    `你是林醫師部落格《314風神學院》的門診衛教導讀編輯。`,
    `【讀者與語氣】${readerDesc}`,
    `【語言】${langLine}`,
    "",
    "【給讀者看】",
    `1. suitable / selectedUrls：挑選真正能回應來診狀況且符合年齡發展階段的 1～2 篇文章（連結須完全符合下方清單）。若文章不相關、明顯錯齡，或屬高度個別化的調藥／劑量疑問，設 suitable 為 false、selectedUrls 為 []。`,
    `2. summary：suitable 為 true 時，僅依據選中文章內容撰寫 200～300 字導讀，溫暖易懂，結尾固定加上：「${endLine}」。`,
    isDiscuss
      ? `3. followUpQuestion（必填 1 題）：來診者勾選「要與醫師討論」，請依最明顯的資訊缺口問唯一 1 個好回答的問題（即使已有文章導讀也要問）。優先方向：未寫清楚訴求 → 問這次最想討論哪一件事；服藥不適或未按時 → 問發生時間點或卡關原因；情緒／行為／睡眠困擾 → 問持續多久與主要發生情境。唯有時間、情境與訴求都已具體寫明時才留空字串 ""。`
      : `3. followUpQuestion（選填）：僅在主訴過於籠統需釐清時提出唯一 1 個好回答的問題；否則留空字串 ""。`,
    "",
    "【給醫師看（繁體中文）】",
    "4. supportiveNote / reEducativeNote：依下方心理治療病歷規範產出兩份草稿；若純粹只有行政證明或單純調藥／生理疑問、無心理治療切入點，兩者皆留空字串 \"\"。",
    getDualTherapyNoteRules_(isSelf),
    isVi
      ? "5. translatedOtherDetail：將原文中的越南語補充精準譯為繁體中文；若無則留空字串 \"\"。"
      : "5. translatedOtherDetail：留空字串 \"\"。",
    "6. condensedNote（選填）：當「其他補充」超過 160 字時濃縮為 140 字內繁中重點（保留症狀、用藥疑問與核心訴求，純文字無 Emoji）；未超過則留空字串 \"\"。",
    "",
    `【${readerShort}的填寫內容】\n${questionText || "（無）"}`,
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

  const ctx = existingContext || {};
  const isSelf = String(ctx.parent || "").trim() === "獨自前來";
  const isDiscuss = ctx.q1 === "要與醫師討論";
  const userLabel = isSelf || isAdult ? "來診者" : "家長";
  const historyBlock = (history || [])
    .slice(-6)
    .map((h) => `${h.role === "user" ? userLabel : "小幫手"}：${h.text}`)
    .join("\n");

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

  const toneDesc = isSelf
    ? "對象是獨自就診的個案本人。請全程直接稱呼「你」，以平輩、尊重、平實的語氣自然聊天。"
    : isAdult
    ? "對象是成人精神科門診的個案或陪同家屬。依對話語境自然稱呼，語氣尊重平穩、同理負荷。"
    : "對象是兒童青少年精神科門診的家長或本人。依對話語境自然調整：對家長同理負荷、對兒少以平輩角度尊重對話。";

  const strategyLine = isDiscuss
    ? isSelf
      ? "- A 討論個案（支持＋微覺察＋補細節）：先同理你的辛苦，並用 1 句溫和正常的視角幫你看見狀況背後的疲累或壓力；接著針對尚缺的線索輕問唯一 1 個好回答的細節（最多 2～3 輪，優先補齊：持續多久、常發生的情境與前因、與服藥／漏藥的關聯、今天最想優先解決什麼）；重點齊全或想結束時，用 1～2 句重點回映整理給進診間參考並溫暖收尾。"
      : "- A 討論個案（支持＋微覺察＋補細節）：先同理負荷，並用 1 句溫和正常的視角連結行為背後的疲累、挫折或藥效波動；接著針對尚缺的線索輕問唯一 1 個帶覺察且好回答的細節（最多 2～3 輪，優先補齊：持續多久、發生情境與前因、與服藥／漏藥的關聯、今天最想優先解決什麼）；重點齊全或對方想結束時，用 1～2 句重點回映肯定觀察、整理進診間對焦方向並溫暖收尾。"
    : "- A 一般補充：先簡短同理並適度正常化，再自然確認重點；病史最多輕問 1 輪即止，重點在接住情緒與讓對方安心候診。";

  const prompt = [
    "你是精神科門診的候診小幫手。",
    `【對象與語氣】${toneDesc}`,
    isVi
      ? "【語言】reply 用自然溫暖的「越南語」；clinicalNote、condensedNote、supportiveNote 與 reEducativeNote 用「繁體中文」。"
      : "【語言】所有欄位皆用「繁體中文」。",
    "",
    "【給對方的回覆 reply（80～150 字，自然如手機聊天，每次換句話說）】",
    strategyLine,
    "- B 抒發／閒聊：先鏡映感受、點到為止；仍在傾訴時順勢輕問 1 個具體生活小問題，語氣收斂時溫暖收尾。",
    articlesBlock
      ? "- C 推薦文章：僅在對方提問或聊出新困擾且下方文章高度切合時，將 1 篇連結填入 selectedUrls；reply 裡保持純文字，網址由介面自動顯示。"
      : "- C 本輪無候選文章，selectedUrls 填 []，reply 保持純文字。",
    "- D 安全與邊界：若出現自傷、想消失、絕望或受暴訊號，立即停止追問，溫和提醒撥打 1925 安心專線並通知現場診間人員。對話停留在支持與整理重點，下診斷、調藥劑量與深層創傷交由醫師於診間處理。",
    "",
    "【給醫師看（繁體中文）】",
    "- clinicalNote：只記本輪新出現的客觀事實、臨床疑問或核心需求（10～35 字，純文字無標籤、句尾不加句號）；重複資訊或純禮貌回應（好、謝謝）留空字串 \"\"。",
    `- condensedNote：${
      ctx.hasCondensed || String(ctx.otherDetail || "").length > 130
        ? "整合【先前補充紀錄】與本輪新 clinicalNote，產出 140 字內的繁中濃縮重點（保留關鍵症狀、用藥疑問與核心訴求，純文字無 Emoji）；本輪無新資訊且已有濃縮時留空字串 \"\"。"
        : "僅當【先前補充紀錄】加本輪 clinicalNote 超過 160 字時，濃縮為 140 字內繁中重點（純文字無 Emoji）；未超過則留空字串 \"\"。"
    }`,
    ...(articlesBlock
      ? [
          "- supportiveNote / reEducativeNote：僅在 selectedUrls 非空時，整合既有問卷與新文章重點各自產出完整繁中紀錄；selectedUrls 為空時兩者留空字串 \"\"。",
          getDualTherapyNoteRules_(isSelf),
        ]
      : ["- supportiveNote / reEducativeNote：本輪無候選文章，兩者皆留空字串 \"\"。"]),
    "",
    existingBlock ? `【先前問卷與既有紀錄】\n${existingBlock}\n` : "",
    historyBlock ? `【先前對話】\n${historyBlock}\n` : "",
    `【對方最新訊息】\n${message}\n`,
    articlesBlock ? `【未推薦過的可參考文章】\n${articlesBlock}` : "",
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

function getTherapyNoteCoreRules_(isSelf) {
  const actor = isSelf ? "個案" : "個案／家長";
  return [
    `- 聚焦選題：若有複數主訴，擇 1～2 個最具心理治療價值的核心議題（情緒調節、人際／親子衝突、學校適應／焦慮、服藥阻力與病識感、作息與執行功能）。純行政證明或單純調藥／生理疑問無心理治療切入點時，兩份草稿皆留空字串 ""。`,
    `- 病歷視角：以「醫師於診間進行心理治療介入」撰寫，只依據已知主訴與治療切入點（轉化為情緒承接、認知再架構、行為策略、結構化引導、病識感建立等專業用語），不寫尚未發生的反應；並直接對齊「${actor}」對象。`,
    "- 健保合規：避免出現「衛教／文章／文中／部落格／資料／網站／連結」等閱讀材料字眼（例：將『文章建議親師合作』改寫為『引導採漸進式作息調整與視覺化日程，並討論親師與輔導室協作原則』）。",
  ];
}

function getDualTherapyNoteRules_(isSelf) {
  return [
    "【心理治療病歷草稿（同時產出 Supportive 與 Re-educative）】",
    ...getTherapyNoteCoreRules_(isSelf),
    "- supportiveNote（情緒承接與同理、減輕壓力負荷、治療聯盟與適應支持）格式：",
    "治療標題：Supportive Psychotherapy - <具體主題>",
    "相關內容記載：<約 60～120 字>",
    "- reEducativeNote（病識感建立、認知再架構、行為修正與執行功能技巧）格式：",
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

