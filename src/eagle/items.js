/**
 * 未分類アイテム取得モジュール
 *
 * Eagleライブラリから未分類アイテムを取得し、
 * 画像ファイルのみにフィルタリングする。
 */

/** 対応する画像拡張子 */
const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "bmp",
  "webp",
  "svg",
  "ico",
  "tiff",
  "tif",
  "avif",
]);

/**
 * 拡張子が画像ファイルかどうかを判定する。
 * @param {string} ext - 拡張子（ドットなし）
 * @returns {boolean}
 */
function isImageFile(ext) {
  if (!ext) return false;
  return IMAGE_EXTENSIONS.has(ext.toLowerCase());
}

/**
 * 未分類アイテムをすべて取得する。
 * @returns {Promise<object[]>} 未分類アイテムの配列
 */
async function getUnfiledItems() {
  const items = await eagle.item.get({ isUnfiled: true });
  return items;
}

/**
 * アイテム配列から画像ファイルのみを抽出する。
 * @param {object[]} items - Eagleアイテムの配列
 * @returns {object[]} 画像アイテムのみの配列
 */
function filterImageItems(items) {
  return items.filter((item) => isImageFile(item.ext));
}

/**
 * 未分類の画像アイテムのみを取得する便利関数。
 * @returns {Promise<object[]>} 未分類画像アイテムの配列
 */
async function getUnfiledImageItems() {
  const items = await getUnfiledItems();
  return filterImageItems(items);
}

module.exports = {
  IMAGE_EXTENSIONS,
  isImageFile,
  getUnfiledItems,
  filterImageItems,
  getUnfiledImageItems,
};
