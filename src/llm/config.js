/**
 * LLM設定管理モジュール
 *
 * APIキーとプロバイダー設定をlocalStorageで保存・読み込みする。
 */

const STORAGE_KEYS = {
  provider: "llm_provider",
  apiKey: "llm_api_key",
  model: "llm_model",
};

/** プロバイダーごとのデフォルト設定 */
const PROVIDER_DEFAULTS = {
  openai: {
    model: "gpt-4o-mini",
    endpoint: "https://api.openai.com/v1/chat/completions",
  },
  anthropic: {
    model: "claude-sonnet-4-20250514",
    endpoint: "https://api.anthropic.com/v1/messages",
    apiVersion: "2023-06-01",
  },
  gemini: {
    model: "gemini-2.0-flash",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
  },
};

/**
 * APIキーの重複ペーストを検出し、前半のみを返す。
 * @param {string} key
 * @returns {string}
 */
function _deduplicateKey(key) {
  if (key.length > 0 && key.length % 2 === 0) {
    const half = key.length / 2;
    if (key.slice(0, half) === key.slice(half)) {
      return key.slice(0, half);
    }
  }
  return key;
}

/**
 * 現在のLLM設定を取得する。
 * @returns {{provider: string, apiKey: string, model: string, endpoint: string, apiVersion?: string}}
 */
function getConfig() {
  const provider = localStorage.getItem(STORAGE_KEYS.provider) || "openai";
  const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.openai;
  const model = localStorage.getItem(STORAGE_KEYS.model) || defaults.model;

  return {
    provider,
    apiKey: _deduplicateKey((localStorage.getItem(STORAGE_KEYS.apiKey) || "").replace(/[^\x20-\x7E]/g, "").trim()),
    model,
    endpoint: defaults.endpoint,
    apiVersion: defaults.apiVersion,
  };
}

/**
 * LLM設定を保存する。
 * @param {object} opts
 * @param {string} [opts.provider] - プロバイダー名（"openai" | "anthropic" | "gemini"）
 * @param {string} [opts.apiKey] - APIキー
 * @param {string} [opts.model] - モデル名
 */
function saveConfig({ provider, apiKey, model } = {}) {
  if (provider != null) {
    if (!PROVIDER_DEFAULTS[provider]) {
      throw new Error(`未対応のプロバイダー: ${provider}`);
    }
    localStorage.setItem(STORAGE_KEYS.provider, provider);
  }
  if (apiKey != null) {
    let sanitized = apiKey.replace(/[^\x20-\x7E]/g, "").trim();
    // 重複ペースト検出: 前半と後半が同一なら前半のみ使用
    if (sanitized.length > 0 && sanitized.length % 2 === 0) {
      const half = sanitized.length / 2;
      if (sanitized.slice(0, half) === sanitized.slice(half)) {
        sanitized = sanitized.slice(0, half);
      }
    }
    localStorage.setItem(STORAGE_KEYS.apiKey, sanitized);
  }
  if (model != null) {
    localStorage.setItem(STORAGE_KEYS.model, model);
  }
}

/**
 * APIキーが設定済みか確認する。
 * @returns {boolean}
 */
function hasApiKey() {
  const key = localStorage.getItem(STORAGE_KEYS.apiKey);
  return key != null && key.trim().length > 0;
}

/**
 * 全てのLLM設定をクリアする。
 */
function clearConfig() {
  for (const key of Object.values(STORAGE_KEYS)) {
    localStorage.removeItem(key);
  }
}

module.exports = {
  PROVIDER_DEFAULTS,
  getConfig,
  saveConfig,
  hasApiKey,
  clearConfig,
};
