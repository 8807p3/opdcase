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

function generateBlogGuide_(questionText, candidates, lang) {
  if (!questionText && (!candidates || candidates.length === 0)) {
    return null;
  }

  const isVi = lang === "vi";
  const articlesBlock = (candidates || [])
    .slice(0, 5)
    .map(
      (c, idx) =>
        `【文章 ${idx + 1}】\n標題：${c.title}\n連結：${c.url}\n內容：${c.text}`
    )
    .join("\n\n");

  const prompt = [
    "你是兒童青少年精神科門診的衛教導讀編輯，正在協助候診的家長閱讀林醫師部落格《314風神學院》的文章。",
    isVi
      ? "【語言要求】家長使用越南語（Tiếng Việt），請將 summary 與 followUpQuestion 全部用自然溫暖的「越南語」撰寫；但 supportiveNote、reEducativeNote 與 translatedOtherDetail 必須使用「繁體中文」給醫師看。"
      : "【語言要求】家長使用繁體中文，summary、followUpQuestion、supportiveNote 與 reEducativeNote 皆使用繁體中文。",
    "請根據「家長的問題與狀況」以及「候選文章內容」，嚴格遵守以下規則：",
    "1. 先判斷候選文章是否真的能回答家長的問題。若只是擦邊球、不相關，或家長問的是高度個別化的調藥/劑量問題，請將 suitable 設為 false，不要硬塞文章。",
    isVi
      ? "2. 若 suitable 為 true，請『只根據提供的文章內容』用越南語撰寫一段 200～300 字的導讀，語氣溫暖好讀，禁止自行編造原文以外的醫療建議或劑量指示。結尾請固定加上：「Xem thêm thông tin tại liên kết bên dưới:」"
      : "2. 若 suitable 為 true，請『只根據提供的文章內容』撰寫一段 200～300 字的繁體中文導讀，語氣溫暖好讀，禁止自行編造原文以外的醫療建議或劑量指示。結尾請固定加上：「更多資訊請點選下面連結：」",
    "3. selectedUrls 請填入最相關的 1～2 篇文章連結（必須完全符合上方提供的連結）。",
    "4. followUpQuestion **不可留空**：若家長的問題寫得比較籠統（例如「最近不太好」、「情緒不好」）或沒有適合的文章，請提出「唯一 1 個」最核心、好回答的釐清問題（嚴禁一題塞多個問號，例如只問最常發生的情境）；若問題已算明確且有適合文章，請改寫成「1 句溫暖、低門檻的候診狀態關心起手式」（例如關心這週照顧/生活累不累、心理電量還好嗎，或最想先跟醫師討論哪一件事），邀請對方自由接話。",
    "5. 請同時在 supportiveNote 與 reEducativeNote 各自產生一段符合台灣精神科門診病歷記載規範的心理治療紀錄草稿（必須用繁體中文），",
    getDualTherapyNoteRules_(),
    isVi
      ? "6. 若家長的問題中含有越南語文字，請在 translatedOtherDetail 提供精確的繁體中文翻譯；若無則留空字串。"
      : "6. translatedOtherDetail 請留空字串。",
    "",
    `【家長的問題與狀況】\n${questionText || "（無）"}`,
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
  existingContext
) {
  const isVi = lang === "vi";
  if (!message) {
    return {
      reply: isVi
        ? "Đã ghi nhận thông tin bổ sung cho bác sĩ. Khi vào khám bác sĩ sẽ trao đổi trực tiếp với bạn."
        : "已幫您把這段補充記錄下來，等一下進診間時醫師會親自為您說明與討論。",
      clinicalNote: "",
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
    .map((h) => `${h.role === "user" ? "家長" : "小幫手"}：${h.text}`)
    .join("\n");

  const ctx = existingContext || {};
  const existingParts = [];
  if (ctx.issues) existingParts.push(`初始勾選問題：${ctx.issues}`);
  if (ctx.otherDetail) existingParts.push(`先前補充紀錄：\n${ctx.otherDetail}`);
  if (ctx.therapyNote) {
    existingParts.push(`目前已有心理治療紀錄草稿：\n${ctx.therapyNote}`);
  }
  const existingBlock = existingParts.join("\n\n");

  const prompt = [
    "你是兒童青少年精神科門診的候診小幫手，正在與候診中的人對話。",
    isVi
      ? "【語言要求】對方使用越南語（Tiếng Việt），reply 請用自然溫暖的「越南語」回覆；supportiveNote、reEducativeNote 與 clinicalNote 必須使用「繁體中文」給醫師看。"
      : "【語言要求】請使用繁體中文回覆。",
    "",
    "【對象辨識（極重要）】",
    "- 打字者可能是「家長／照顧者」，也可能是「來看診的兒童／青少年本人」。請從【先前對話】與【最新訊息】的用詞自動辨識視角：",
    "  * 若是家長：同理照顧與等待的疲憊，不說教、不指責。",
    "  * 若是個案本人（學生／青少年）：保持中立、像懂他煩躁的平輩朋友，絕對不可站隊幫父母說話或說教。",
    "",
    "【對話策略（reply 控制在 60～130 字，自然好讀、像手機聊天）】",
    "- **嚴禁車軲轆重複**：對照【先前對話】，不要每輪都說「我會記下來／整理給醫師」，也不要重複自己剛說過的安慰語（如連兩輪說「真的很耗心力」）或換句話問同一個問題；若對方已經回答「不知道／叫我來看看」，請換個角度給予喘息空間或輕問具體生活小事，勿重複逼問「最希望醫師幫什麼」。",
    "A. 回答先前釐清追問或補充病情細節 → 先簡短確認已記錄給醫師，接著**必須先同理這段時間的辛苦或負荷**（不要只像做筆錄說「收到，已記下」），再順勢轉進 B 的輕量覺察提問（例如問對方自己撐得累不累、或進診間最想先解決哪一塊）。**嚴禁連續追問病史（如問完頻率又接著問持續多久）；只要先前對話已問過 1 次病史，就不可再盤問客觀細節。**",
    "B. 候診抒發情緒、疲憊、迷惘或閒聊 → 先簡短『鏡映（Mirroring）』對方的感受與處境（讓對方感覺被看見），再用低門檻、不說教的方式給 1 個好回答的小提問（例如：心理電量剩幾 %、最近最耗電的事、或『如果進診間只能先讓醫師知道一件事，最想說哪一句？』），幫對方整理狀態。嚴禁挖掘深層創傷、禁止下診斷或給調藥建議。",
    "C. 文章推薦與網址規則 → **只有在對方主動提問，或明確聊出尚未討論過的新困擾且下方文章高度切合時**，才於 `selectedUrls` 填入 1 篇最貼切的連結並依文章簡短回答；若對方只是在簡短回答追問（如「好幾個月了」「四五次」）或純粹抒發，**`selectedUrls` 必須留空陣列 `[]`**，絕對不要硬塞文章。此外，**`reply` 文字中嚴禁出現任何 `http://`、`https://` 網址或 Markdown 連結**（系統會自動將 `selectedUrls` 顯示在下方）。",
    "D. 【安全護欄】若偵測到自傷、想消失、極度絕望或受暴危機訊號，立刻停止任何覺察反問，以穩定溫暖語氣提醒撥打 1925 安心專線並請立即通知現場診間人員。",
    "",
    "另外（clinicalNote 診間紀錄摘要規則，極重要）：",
    "- 若有新的客觀臨床事實、提問重點，或對方在覺察對話中整理出的「感受／核心擔心／想跟醫師討論的需求」，整理成簡潔的繁體中文摘要（約 10～35 字），**不加任何中括號標籤（如 `[候診想法]`）**，句尾**不要加句號「。」**。",
    "- **嚴禁重複前文事件主詞**：若【個案先前問卷與既有紀錄】已提過同一事件（例如「威脅同學及偷拿物品」），後續只補寫「新增的感受、疑問或細節」（例如「對此感到疲憊，不知如何與孩子溝通」、「疑慮藥物是否足夠，盼討論行為支持與親師合作」），**絕對不要再把事件名稱重寫一次**。",
    "- 若最新訊息僅為禮貌回應（好、謝謝、OK）、純情緒閒聊而尚未形成新臨床事實或明確帶進診間的想法，clinicalNote 必須留空字串 \"\"（避免雜訊寫入病歷）。",
    "",
    "另外（supportiveNote 與 reEducativeNote 病歷草稿規則）：",
    "- 若本輪有從下方文章中挑選並附上連結（selectedUrls 非空），請整合【個案先前問卷與既有紀錄】及本輪對話／新文章重點，同時在 supportiveNote 與 reEducativeNote 各自產出一份更新後的完整心理治療紀錄（繁體中文），切勿遺失原有主訴脈絡。",
    getDualTherapyNoteRules_(),
    "- 若本輪沒有附上新文章（selectedUrls 為空），supportiveNote 與 reEducativeNote 請皆留空字串 \"\"。",
    "",
    existingBlock ? `【個案先前問卷與既有紀錄】\n${existingBlock}\n` : "",
    historyBlock ? `【先前對話】\n${historyBlock}\n` : "",
    `【對方最新訊息】\n${message}\n`,
    articlesBlock ? `【可參考的《314風神學院》文章（未曾推薦過）】\n${articlesBlock}` : "",
  ].join("\n");

  const parsed = callGeminiJson_(
    prompt,
    {
      type: "OBJECT",
      properties: {
        reply: { type: "STRING" },
        clinicalNote: { type: "STRING" },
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
    "- 視角：完全站在「醫師於診間進行心理治療介入」的 HIS 病歷視角撰寫，將臨床觀念直接轉化為心理治療技術用語（如：情緒承接與同理、認知再架構、行為因應策略訓練、親師協作與作息結構化引導、病識感建立）。",
    "- 嚴禁引用任何閱讀材料！絕對不可出現「衛教」、「文章」、「文中」、「看文章」、「部落格」、「資料指出」、「資料顯示」、「網站」、「連結」等字眼（健保審查會將衛教視為一般診察而不予給付）。",
    "- 嚴禁虛構尚未發生的診間對話或個案反應，只依據家長已知主訴與臨床治療切入點撰寫。",
    "- 寫法對比：不可寫「文章指出返校宜由家長與學校合作」；應改寫為「引導家長採漸進式作息調整與視覺化日程建立可預期感，並討論親師與輔導室協作原則」。",
  ];
}

function getTherapyNoteRules_(typeLabel) {
  return [
    "【心理治療病歷撰寫規範（極重要）】",
    ...getTherapyNoteCoreRules_(),
    "- 格式嚴格為：",
    `治療標題：${typeLabel} - <具體主題>`,
    "相關內容記載：<約 60～120 字>",
  ].join("\n");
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

function rewriteTherapyNote_(targetType, currentNote, contextText) {
  const isSupportive = targetType === "Supportive";
  const typeLabel = isSupportive
    ? "Supportive Psychotherapy"
    : "Re-educative Psychotherapy";
  const styleGuide = isSupportive
    ? "重點放在：情緒承接與同理、減輕症狀與教養壓力負荷、維繫治療聯盟與疾病適應支持。"
    : "重點放在：病識感建立、認知再架構、具體行為修正與環境／執行功能適應技巧引導。";

  const prompt = [
    `請將以下兒童青少年精神科心理治療紀錄草稿改寫為「${typeLabel}」格式（繁體中文）。`,
    styleGuide,
    getTherapyNoteRules_(typeLabel),
    "",
    `【原紀錄】\n${currentNote || "（無）"}`,
    `【個案補充背景】\n${contextText || "（無）"}`,
  ].join("\n");

  const parsed = callGeminiJson_(
    prompt,
    {
      type: "OBJECT",
      properties: {
        therapyNote: { type: "STRING" },
      },
      required: ["therapyNote"],
    },
    0.2,
    "切換治療紀錄"
  );

  return parsed && parsed.therapyNote
    ? formatTherapyNote_(parsed.therapyNote)
    : "";
}

