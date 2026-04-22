/**
 * camie-tagger設定管理モジュール
 *
 * camie-tagger リポジトリパスを localStorage で保存・読み込みする。
 */

const STORAGE_KEYS = {
  repoPath: "camie_tagger_repo_path",
};

/**
 * camie-tagger 設定を取得する。
 * @returns {{repoPath: string}}
 */
function getTaggerConfig() {
  return {
    repoPath: (localStorage.getItem(STORAGE_KEYS.repoPath) || "").trim(),
  };
}

/**
 * camie-tagger 設定を保存する。
 * @param {object} [opts]
 * @param {string} [opts.repoPath]
 */
function saveTaggerConfig({ repoPath } = {}) {
  if (repoPath != null) {
    localStorage.setItem(STORAGE_KEYS.repoPath, repoPath.trim());
  }
}

/**
 * camie-tagger 設定をクリアする。
 */
function clearTaggerConfig() {
  for (const key of Object.values(STORAGE_KEYS)) {
    localStorage.removeItem(key);
  }
}

module.exports = {
  getTaggerConfig,
  saveTaggerConfig,
  clearTaggerConfig,
};
