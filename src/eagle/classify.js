/**
 * アイテム分類モジュール
 *
 * Eagleアイテムを指定フォルダに割り当てる。
 */

/**
 * 単一アイテムを複数フォルダに割り当てる。
 * @param {object} item - Eagleアイテムオブジェクト
 * @param {string[]} folderIds - 割り当て先フォルダIDの配列
 * @returns {Promise<{itemId: string, success: boolean, error?: string}>}
 */
async function classifyItem(item, folderIds) {
  if (!item) {
    return { itemId: null, success: false, error: "アイテムが指定されていません" };
  }
  if (!folderIds || folderIds.length === 0) {
    return { itemId: item.id, success: false, error: "フォルダIDが指定されていません" };
  }

  try {
    item.folders = folderIds;
    await item.save();
    return { itemId: item.id, success: true };
  } catch (err) {
    return { itemId: item.id, success: false, error: err.message };
  }
}

/**
 * 複数アイテムを一括でフォルダに分類する。
 * Eagle APIの安定性のため順次処理を行う。
 * @param {Array<{item: object, folderIds: string[]}>} assignments - 分類指示の配列
 * @param {object} [options]
 * @param {function} [options.onProgress] - (completed, total, result) => void
 * @returns {Promise<{results: Array<{itemId: string, success: boolean, error?: string}>, successCount: number, failCount: number}>}
 */
async function classifyItems(assignments, options = {}) {
  const results = [];
  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < assignments.length; i++) {
    const { item, folderIds } = assignments[i];
    const result = await classifyItem(item, folderIds);

    if (result.success) {
      successCount++;
    } else {
      failCount++;
    }

    results.push(result);

    if (options.onProgress) {
      options.onProgress(i + 1, assignments.length, result);
    }
  }

  return { results, successCount, failCount };
}

module.exports = {
  classifyItem,
  classifyItems,
};
