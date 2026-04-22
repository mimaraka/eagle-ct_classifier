/**
 * LLMキャラクター名マッピングモジュール
 *
 * camie-taggerが出力する英語キャラクター名（Danbooruタグ形式）を、
 * Eagleライブラリ内の日本語フォルダ名にマッピングする。
 */

const { getConfig, hasApiKey } = require("./config");

/** セッションスコープのキャッシュ（英語名→日本語フォルダ名 or null） */
const cache = new Map();

/**
 * システムメッセージを構築する。
 * @returns {string}
 */
function _buildSystemMessage() {
  return [
    "あなたはアニメ・ゲームのキャラクター名の翻訳エキスパートです。",
    "英語のキャラクター名（Danbooruタグ形式、アンダースコア区切り）を、",
    "対応する日本語のフォルダ名に正確にマッピングしてください。",
  ].join("\n");
}

/**
 * ユーザーメッセージを構築する。
 * @param {string[]} engNames - 英語キャラクター名リスト
 * @param {string[]} folderNames - 日本語フォルダ名リスト
 * @returns {string}
 */
function _buildUserMessage(engNames, folderNames) {
  const lines = [
    "以下の英語キャラクター名を、日本語フォルダ名リストの中から対応するものにマッピングしてください。",
    "",
    "【英語キャラクター名】",
    ...engNames.map((n) => `- ${n}`),
    "",
    "【日本語フォルダ名リスト】",
    ...folderNames.map((n) => `- ${n}`),
    "",
    "【ルール】",
    "- 必ず日本語フォルダ名リストに存在する名前のみを使用すること",
    "- 該当するフォルダ名がない場合はnullを指定すること",
    "- JSON形式のみで返答すること（説明文は不要）",
    "",
    "【出力形式】",
    "```json",
    "{",
    '  "英語名1": "日本語フォルダ名" または null,',
    '  "英語名2": "日本語フォルダ名" または null',
    "}",
    "```",
    "",
    "【出力例】",
    "```json",
    "{",
    '  "hatsune_miku": "初音ミク",',
    '  "unknown_character": null',
    "}",
    "```",
  ];
  return lines.join("\n");
}

/**
 * OpenAI APIを呼び出す。
 * @param {string} systemMsg
 * @param {string} userMsg
 * @param {{apiKey: string, model: string, endpoint: string}} config
 * @returns {Promise<string>} レスポンステキスト
 */
async function _callOpenAI(systemMsg, userMsg, config) {
  const res = await fetch(config.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: "system", content: systemMsg },
        { role: "user", content: userMsg },
      ],
      response_format: { type: "json_object" },
      temperature: 0,
    }),
  });

  if (!res.ok) {
    await _handleHttpError(res);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (text == null) {
    throw new Error("APIが空のレスポンスを返しました（コンテンツフィルタリングの可能性があります）");
  }
  return text;
}

/**
 * Anthropic APIを呼び出す。
 * @param {string} systemMsg
 * @param {string} userMsg
 * @param {{apiKey: string, model: string, endpoint: string, apiVersion: string}} config
 * @returns {Promise<string>} レスポンステキスト
 */
async function _callAnthropic(systemMsg, userMsg, config) {
  const res = await fetch(config.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": config.apiVersion,
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: config.model,
      system: systemMsg,
      messages: [{ role: "user", content: userMsg }],
      max_tokens: 4096,
      temperature: 0,
    }),
  });

  if (!res.ok) {
    await _handleHttpError(res);
  }

  const data = await res.json();
  const text = data?.content?.[0]?.text;
  if (text == null) {
    throw new Error("APIが空のレスポンスを返しました（コンテンツフィルタリングの可能性があります）");
  }
  return text;
}

/**
 * Gemini APIを呼び出す。
 * @param {string} systemMsg
 * @param {string} userMsg
 * @param {{apiKey: string, model: string, endpoint: string}} config
 * @returns {Promise<string>} レスポンステキスト
 */
async function _callGemini(systemMsg, userMsg, config) {
  const url = `${config.endpoint}/models/${config.model}:generateContent?key=${config.apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemMsg }] },
      contents: [{ role: "user", parts: [{ text: userMsg }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
  });

  if (!res.ok) {
    await _handleHttpError(res);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (text == null) {
    throw new Error("APIが空のレスポンスを返しました（コンテンツフィルタリングの可能性があります）");
  }
  return text;
}

/**
 * HTTPエラーを処理する。
 * @param {Response} res
 * @throws {Error}
 */
async function _handleHttpError(res) {
  const body = await res.text().catch(() => "");

  if (res.status === 401) {
    throw new Error("APIキーが無効です。設定を確認してください。");
  }
  if (res.status === 429) {
    throw new Error("レート制限に達しました。しばらく待ってから再試行してください。");
  }

  throw new Error(`API呼び出しに失敗しました (HTTP ${res.status}): ${body}`);
}

/**
 * LLMのレスポンスをパースし、バリデーションする。
 * @param {string} raw - LLMの生レスポンス
 * @param {Map<string, string>} folderNameMap - フォルダ名→フォルダIDのMap
 * @returns {Object<string, string|null>} 英語名→日本語フォルダ名のマッピング
 */
function _parseResponse(raw, folderNameMap) {
  // コードブロックの除去
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    throw new Error(
      `LLMレスポンスのJSONパースに失敗しました: ${e.message}\n生レスポンス: ${raw}`
    );
  }

  // バリデーション: フォルダ名リストに存在しない値はnullに置換
  const result = {};
  for (const [engName, jaName] of Object.entries(parsed)) {
    if (jaName == null) {
      result[engName] = null;
    } else if (folderNameMap.has(jaName)) {
      result[engName] = jaName;
    } else {
      console.warn(
        `[mapper.js] LLMが存在しないフォルダ名を返しました: "${jaName}" (キャラ: ${engName}) → nullに置換`
      );
      result[engName] = null;
    }
  }

  return result;
}

/**
 * LLM APIにリクエストを送信する。
 * @param {string[]} engNames - 英語キャラクター名リスト
 * @param {string[]} folderNames - 日本語フォルダ名リスト
 * @returns {Promise<string>} レスポンステキスト
 */
async function _callLLM(engNames, folderNames) {
  const config = getConfig();
  const systemMsg = _buildSystemMessage();
  const userMsg = _buildUserMessage(engNames, folderNames);

  if (config.provider === "anthropic") {
    return _callAnthropic(systemMsg, userMsg, config);
  }
  if (config.provider === "gemini") {
    return _callGemini(systemMsg, userMsg, config);
  }
  return _callOpenAI(systemMsg, userMsg, config);
}

/**
 * 英語キャラクター名を日本語フォルダにマッピングする。
 *
 * @param {Array<{tag: string, confidence: number}>} characterTags - キャラクタータグ配列
 * @param {Map<string, string>} folderNameMap - フォルダ名→フォルダIDのMap（getFolderMap().nameMap）
 * @returns {Promise<Map<string, {folderName: string, folderId: string}>>}
 *   英語名→{folderName, folderId}のMap（マッピングできなかったものは含まない）
 */
async function mapCharacterNames(characterTags, folderNameMap) {
  if (!characterTags || characterTags.length === 0) {
    return new Map();
  }

  if (!hasApiKey()) {
    throw new Error("APIキーが設定されていません。先にsaveConfig()でAPIキーを設定してください。");
  }

  // ユニークな英語名を抽出
  const allNames = [...new Set(characterTags.map((t) => t.tag))];

  // キャッシュ済みとそうでないものを分離
  const uncachedNames = allNames.filter((name) => !cache.has(name));

  // 未キャッシュの名前をLLMに問い合わせ
  if (uncachedNames.length > 0) {
    const folderNames = [...folderNameMap.keys()];

    const raw = await _callLLM(uncachedNames, folderNames);
    const mapping = _parseResponse(raw, folderNameMap);

    // キャッシュに保存
    for (const engName of uncachedNames) {
      cache.set(engName, mapping[engName] ?? null);
    }
  }

  // 結果Mapを構築
  /** @type {Map<string, {folderName: string, folderId: string}>} */
  const result = new Map();

  for (const engName of allNames) {
    const jaName = cache.get(engName);
    if (jaName != null && folderNameMap.has(jaName)) {
      result.set(engName, {
        folderName: jaName,
        folderId: folderNameMap.get(jaName),
      });
    }
  }

  return result;
}

/**
 * キャッシュをクリアする。
 */
function clearCache() {
  cache.clear();
}

/**
 * キャッシュの内容を取得する（デバッグ用）。
 * @returns {Map<string, string|null>}
 */
function getCache() {
  return new Map(cache);
}

module.exports = {
  mapCharacterNames,
  clearCache,
  getCache,
};
