/**
 * メインパイプラインモジュール
 *
 * 未分類アイテムの取得→推論→マッピング→分類提案の構築を行う
 * オーケストレーター。自動分類は行わず、提案結果を返す。
 */

const CamieTagger = require("./inference/tagger");
const { resolveTaggerPaths } = CamieTagger;
const { getUnfiledImageItems } = require("./eagle/items");
const { getFolderMap } = require("./eagle/folders");
const { mapCharacterNames } = require("./llm/mapper");

/** @type {CamieTagger|null} モジュールレベルのtaggerインスタンス */
let taggerInstance = null;

/**
 * CamieTaggerを初期化する（冪等）。
 * 既に初期化済みの場合はそのままreadyInfoを返す。
 * @param {object} [options] - CamieTaggerコンストラクタオプション
 * @returns {Promise<object>} readyシグナルの内容
 */
async function initializeTagger(options = {}) {
  if (taggerInstance && taggerInstance.isReady) {
    return taggerInstance.readyInfo;
  }
  if (!taggerInstance) {
    const resolvedOptions = {
      ...resolveTaggerPaths(options.repoPath),
      ...options,
    };
    delete resolvedOptions.repoPath;
    taggerInstance = new CamieTagger(resolvedOptions);
  }
  return taggerInstance.initialize();
}

/**
 * CamieTaggerを終了する。
 * @returns {Promise<void>}
 */
async function shutdownTagger() {
  if (taggerInstance) {
    await taggerInstance.shutdown();
    taggerInstance = null;
  }
}

/**
 * 現在のCamieTaggerインスタンスを取得する。
 * @returns {CamieTagger|null}
 */
function getTagger() {
  return taggerInstance;
}

/**
 * 未分類画像アイテムを取得する。
 * @returns {Promise<object[]>}
 */
async function fetchItems() {
  return getUnfiledImageItems();
}

/**
 * フォルダ情報を取得する。
 * @returns {Promise<{folders: object[], nameMap: Map<string, string>}>}
 */
async function fetchFolders() {
  return getFolderMap();
}

/**
 * バッチ推論を実行する。
 * @param {object[]} items - Eagleアイテム配列
 * @param {object} [options]
 * @param {function} [options.onProgress] - (completed, total, result) => void
 * @param {number} [options.threshold]
 * @param {number} [options.topK]
 * @returns {Promise<Array<{item: object, path: string, tags?: object, inference_time_ms?: number, error?: string}>>}
 */
async function runInference(items, options = {}) {
  if (!taggerInstance || !taggerInstance.isReady) {
    throw new Error("taggerが初期化されていません。先にinitializeTagger()を呼んでください。");
  }

  const paths = items.map((item) => item.filePath);
  const results = await taggerInstance.inferBatch(paths, {
    threshold: options.threshold,
    topK: options.topK,
    onProgress: options.onProgress,
  });

  // 推論結果にitemオブジェクトを紐付け
  return results.map((result, i) => ({
    item: items[i],
    ...result,
  }));
}

/**
 * 全推論結果からユニークなキャラクタータグを収集する。
 * @param {Array<{tags?: object}>} inferenceResults
 * @returns {Array<{tag: string, confidence: number}>}
 */
function collectUniqueCharacterTags(inferenceResults) {
  /** @type {Map<string, number>} tag→最高confidence */
  const tagMap = new Map();

  for (const result of inferenceResults) {
    if (!result.tags || !result.tags.character) continue;
    for (const entry of result.tags.character) {
      const existing = tagMap.get(entry.tag);
      if (existing == null || entry.confidence > existing) {
        tagMap.set(entry.tag, entry.confidence);
      }
    }
  }

  return [...tagMap.entries()].map(([tag, confidence]) => ({ tag, confidence }));
}

/**
 * LLMマッピングを実行する。
 * キャラクタータグが空の場合はLLM呼び出しをスキップする。
 * @param {Array<{tag: string, confidence: number}>} characterTags
 * @param {Map<string, string>} nameMap - フォルダ名→フォルダIDのMap
 * @returns {Promise<Map<string, {folderName: string, folderId: string}>>}
 */
async function runMapping(characterTags, nameMap) {
  if (!characterTags || characterTags.length === 0) {
    return new Map();
  }
  return mapCharacterNames(characterTags, nameMap);
}

/**
 * 推論結果とマッピング結果から分類提案を構築する（純粋関数）。
 * @param {Array<{item: object, tags?: object, inference_time_ms?: number, error?: string}>} inferenceResults
 * @param {Map<string, {folderName: string, folderId: string}>} characterNameMap
 * @returns {Array<AssignmentResult>}
 */
function buildAssignments(inferenceResults, characterNameMap) {
  return inferenceResults.map((result) => {
    const base = {
      item: result.item,
      allTags: result.tags || null,
      inferenceTimeMs: result.inference_time_ms || 0,
    };

    // 推論エラー
    if (result.error) {
      return {
        ...base,
        status: "inference_error",
        folders: [],
        characterTags: [],
        error: result.error,
      };
    }

    // キャラクタータグ抽出
    const characters = (result.tags && result.tags.character) || [];
    const characterTags = characters.map((c) => ({
      tag: c.tag,
      confidence: c.confidence,
    }));

    // キャラクターなし
    if (characters.length === 0) {
      return {
        ...base,
        status: "no_character",
        folders: [],
        characterTags: [],
        error: null,
      };
    }

    // マッピング成功した全キャラクターのフォルダを収集（重複排除）
    const seenIds = new Set();
    const folders = [];
    for (const char of characters) {
      const mapping = characterNameMap.get(char.tag);
      if (mapping && !seenIds.has(mapping.folderId)) {
        seenIds.add(mapping.folderId);
        folders.push({ folderId: mapping.folderId, folderName: mapping.folderName });
      }
    }

    // キャラクター1件
    if (characters.length === 1) {
      return {
        ...base,
        status: folders.length > 0 ? "matched" : "unmapped",
        folders,
        characterTags,
        error: null,
      };
    }

    // キャラクター複数
    if (folders.length > 0) {
      return {
        ...base,
        status: "multi_character",
        folders,
        characterTags,
        error: null,
      };
    }

    // 全キャラクターがマッピング失敗
    return {
      ...base,
      status: "unmapped",
      folders: [],
      characterTags,
      error: null,
    };
  });
}

/**
 * サマリを集計する。
 * @param {Array<AssignmentResult>} assignments
 * @returns {{total: number, matched: number, noCharacter: number, multiCharacter: number, unmapped: number, inferenceError: number}}
 */
function _buildSummary(assignments) {
  const summary = {
    total: assignments.length,
    matched: 0,
    noCharacter: 0,
    multiCharacter: 0,
    unmapped: 0,
    inferenceError: 0,
  };

  for (const a of assignments) {
    switch (a.status) {
      case "matched":
        summary.matched++;
        break;
      case "no_character":
        summary.noCharacter++;
        break;
      case "multi_character":
        summary.multiCharacter++;
        break;
      case "unmapped":
        summary.unmapped++;
        break;
      case "inference_error":
        summary.inferenceError++;
        break;
    }
  }

  return summary;
}

/**
 * パイプラインを一括実行する。
 * @param {object} [options]
 * @param {function} [options.onProgress] - ({phase, message, completed?, total?}) => void
 * @param {number} [options.threshold] - タグ検出閾値
 * @param {number} [options.topK] - 上位タグ数
 * @param {boolean} [options.shutdownTaggerOnComplete=true] - 完了時にtaggerを終了するか
 * @param {object} [options.taggerOptions] - CamieTaggerコンストラクタオプション
 * @returns {Promise<{assignments: Array<AssignmentResult>, summary: object}>}
 */
async function runPipeline(options = {}) {
  const {
    onProgress,
    threshold,
    topK,
    shutdownTaggerOnComplete = true,
    taggerOptions,
  } = options;

  const notify = (phase, message, completed, total) => {
    if (onProgress) {
      const event = { phase, message };
      if (completed != null) event.completed = completed;
      if (total != null) event.total = total;
      onProgress(event);
    }
  };

  try {
    // 1. 未分類アイテム取得
    notify("fetch_items", "未分類アイテムを取得中...");
    const items = await fetchItems();

    if (items.length === 0) {
      return {
        assignments: [],
        summary: _buildSummary([]),
      };
    }

    // 2. フォルダ情報取得
    notify("fetch_folders", "フォルダ情報を取得中...");
    const { folders, nameMap } = await fetchFolders();

    // 3. tagger初期化
    notify("init_tagger", "camie-taggerを初期化中...");
    await initializeTagger(taggerOptions);

    // 4. バッチ推論
    notify("inference", "推論を実行中...", 0, items.length);
    const inferenceResults = await runInference(items, {
      threshold,
      topK,
      onProgress: (completed, total) => {
        notify("inference", `推論中... (${completed}/${total})`, completed, total);
      },
    });

    // 5. ユニークキャラクタータグ収集
    const uniqueTags = collectUniqueCharacterTags(inferenceResults);

    // 6. LLMマッピング
    notify("llm_mapping", "キャラクター名をマッピング中...");
    const characterNameMap = await runMapping(uniqueTags, nameMap);

    // 7. 分類提案構築
    notify("build_assignments", "分類提案を構築中...");
    const assignments = buildAssignments(inferenceResults, characterNameMap);

    // 8. サマリ集計
    const summary = _buildSummary(assignments);

    return { assignments, summary, folderList: folders, folderNameMap: nameMap };
  } finally {
    if (shutdownTaggerOnComplete) {
      await shutdownTagger();
    }
  }
}

module.exports = {
  initializeTagger,
  shutdownTagger,
  getTagger,
  fetchItems,
  fetchFolders,
  runInference,
  runMapping,
  buildAssignments,
  runPipeline,
};
