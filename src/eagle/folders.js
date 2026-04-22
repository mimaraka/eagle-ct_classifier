/**
 * フォルダ情報取得モジュール
 *
 * Eagleライブラリのフォルダ構造を取得し、
 * フォルダ名→フォルダIDのマッピングを構築する。
 */

/**
 * トップレベルのフォルダ一覧を取得する。
 * @returns {Promise<object[]>} フォルダ配列
 */
async function getAllFolders() {
  const folders = await eagle.folder.getAll();
  return folders;
}

/**
 * フォルダツリーを再帰的にたどり、全階層のフォルダをフラット配列にする。
 * @param {object[]} folders - フォルダ配列（childrenプロパティを持つ）
 * @returns {object[]} 全フォルダのフラット配列
 */
function flattenFolders(folders) {
  const result = [];

  function traverse(folderList) {
    for (const folder of folderList) {
      result.push(folder);
      if (folder.children && folder.children.length > 0) {
        traverse(folder.children);
      }
    }
  }

  traverse(folders);
  return result;
}

/**
 * フラットなフォルダ配列からフォルダ名→フォルダIDのMapを構築する。
 * 同名フォルダが複数ある場合は最初のものを優先し、警告を出力する。
 * @param {object[]} folders - フラットなフォルダ配列
 * @returns {Map<string, string>} フォルダ名→フォルダIDのMap
 */
function buildFolderNameMap(folders) {
  /** @type {Map<string, string>} */
  const nameMap = new Map();

  for (const folder of folders) {
    if (nameMap.has(folder.name)) {
      console.warn(
        `[folders.js] フォルダ名が重複しています: "${folder.name}" (既存ID: ${nameMap.get(folder.name)}, 重複ID: ${folder.id})`
      );
    } else {
      nameMap.set(folder.name, folder.id);
    }
  }

  return nameMap;
}

/**
 * フォルダ情報を一括取得する便利関数。
 * 全フォルダをフラット化し、名前→IDマップも構築して返す。
 * @returns {Promise<{folders: object[], nameMap: Map<string, string>}>}
 */
async function getFolderMap() {
  const topFolders = await getAllFolders();
  const folders = flattenFolders(topFolders);
  const nameMap = buildFolderNameMap(folders);
  return { folders, nameMap };
}

module.exports = {
  getAllFolders,
  flattenFolders,
  buildFolderNameMap,
  getFolderMap,
};
