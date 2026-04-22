/**
 * アイテムカードコンポーネント
 *
 * 推論結果1件分のサムネイル・ステータス・承認操作を表示する。
 * フォルダ割り当てはタグチップ形式で削除・手動追加が可能。
 */

const STATUS_LABELS = {
  matched: "マッチ",
  multi_character: "複数キャラ",
  no_character: "キャラ未検出",
  unmapped: "マッピング失敗",
  inference_error: "推論エラー",
};

/**
 * アイテムカード要素を生成する。
 * @param {object} assignment - AssignmentResult
 * @param {App} app - アプリケーションインスタンス
 * @returns {HTMLElement}
 */
function createItemCard(assignment, app) {
  const { item, status, folders, characterTags, error } = assignment;
  const isApproved = app.state.approvalMap.get(item.id);
  const canToggle = app.canApprove(assignment);

  const card = document.createElement("div");
  card.className = "item-card";
  if (canToggle) {
    card.classList.add(isApproved ? "approved" : "rejected");
  }
  card.dataset.itemId = item.id;

  // サムネイル
  const thumbnailSrc = getThumbnailSrc(item);
  const fallbackSrc = getFileSrc(item);

  // ステータスバッジ
  const badgeLabel = STATUS_LABELS[status] || status;

  // フォルダチップHTML
  let folderChipsHtml = "";
  if (folders && folders.length > 0) {
    folderChipsHtml = folders.map((f, idx) =>
      `<span class="folder-chip" data-folder-idx="${idx}">${escapeHtml(f.folderName)}<button class="folder-chip-remove" data-remove-idx="${idx}" title="削除">\u00d7</button></span>`
    ).join("");
  }

  // ステータスメッセージ（フォルダがない場合）
  let statusMessage = "";
  if ((!folders || folders.length === 0) && status !== "inference_error") {
    if (status === "no_character") {
      statusMessage = `<span style="font-size: 11px; color: var(--color-text-secondary);">キャラクターが検出されませんでした</span>`;
    } else if (status === "unmapped") {
      statusMessage = `<span style="font-size: 11px; color: var(--color-text-secondary);">対応するフォルダが見つかりませんでした</span>`;
    }
  }
  if (status === "inference_error") {
    statusMessage = `<span style="font-size: 11px; color: var(--color-text-secondary);">${escapeHtml(error || "推論中にエラーが発生しました")}</span>`;
  }

  // ＋ボタン表示（inference_error以外）
  const showAddBtn = status !== "inference_error";

  // キャラクタータグ
  let tagsHtml = "";
  if (characterTags && characterTags.length > 0) {
    tagsHtml = characterTags.map((t) =>
      `<span class="item-card-tag">${escapeHtml(t.tag)} (${(t.confidence * 100).toFixed(0)}%)</span>`
    ).join("");
  }

  // ボタン
  let actionsHtml = "";
  if (canToggle) {
    actionsHtml = `
      <button class="btn btn-sm ${isApproved ? "btn-success" : ""}" data-action="approve" title="承認">\u2713</button>
      <button class="btn btn-sm ${!isApproved ? "btn-danger" : ""}" data-action="reject" title="却下">\u2715</button>
    `;
  }

  card.innerHTML = `
    <img class="item-card-thumbnail" src="${escapeAttr(thumbnailSrc)}" data-fallback="${escapeAttr(fallbackSrc)}" loading="lazy" alt="">
    <div class="item-card-body">
      <div class="item-card-name">${escapeHtml(item.name || "名称なし")}</div>
      <div class="item-card-info">
        <span class="badge badge-${escapeAttr(status)}">${escapeHtml(badgeLabel)}</span>
        ${statusMessage ? `<span style="margin-left: 6px;">${statusMessage}</span>` : ""}
      </div>
      <div class="item-card-folders">
        ${folderChipsHtml}
        ${showAddBtn ? `<button class="folder-chip-add" data-action="add-folder" title="フォルダを追加">+</button>` : ""}
      </div>
      <div class="item-card-tags">${tagsHtml}</div>
    </div>
    <div class="item-card-actions">${actionsHtml}</div>
  `;

  // サムネイルフォールバック
  const img = card.querySelector(".item-card-thumbnail");
  img.addEventListener("error", () => {
    const fb = img.dataset.fallback;
    if (fb && img.src !== fb) {
      img.src = fb;
    }
  });

  // サムネイルホバープレビュー
  img.addEventListener("mouseenter", (e) => {
    const fullSrc = getFileSrc(item);
    if (!fullSrc) return;

    const previewSize = parseInt(localStorage.getItem("preview_size"), 10) || 320;

    const preview = document.createElement("img");
    preview.className = "thumbnail-preview";
    preview.src = fullSrc;
    document.body.appendChild(preview);

    // サムネイル位置を基にプレビュー配置
    const rect = img.getBoundingClientRect();
    const margin = 8;
    preview.style.top = Math.max(0, rect.top) + "px";

    // 右側に配置、画面端なら左側にフォールバック
    if (rect.right + margin + previewSize < window.innerWidth) {
      preview.style.left = (rect.right + margin) + "px";
    } else {
      preview.style.left = Math.max(0, rect.left - margin - previewSize) + "px";
    }
  });

  img.addEventListener("mouseleave", () => {
    const existing = document.querySelector(".thumbnail-preview");
    if (existing) existing.remove();
  });

  // フォルダチップ削除
  card.querySelectorAll(".folder-chip-remove").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.dataset.removeIdx, 10);
      assignment.folders.splice(idx, 1);

      // フォルダが全て削除された場合は承認を取り消す
      if (assignment.folders.length === 0) {
        app.state.approvalMap.delete(item.id);
      }

      // カード再構築
      const newCard = createItemCard(assignment, app);
      card.replaceWith(newCard);
      document.dispatchEvent(new CustomEvent("approval-changed"));
    });
  });

  // フォルダ追加ボタン
  const addBtn = card.querySelector("[data-action='add-folder']");
  if (addBtn) {
    addBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      // 既存のドロップダウンを閉じる
      closeFolderDropdown();
      showFolderDropdown(addBtn, assignment, app, card);
    });
  }

  // 承認/却下ボタン
  if (canToggle) {
    card.querySelector("[data-action='approve']").addEventListener("click", () => {
      if (app.state.approvalMap.get(item.id) !== true) {
        app.state.approvalMap.set(item.id, true);
        refreshCard(card, assignment, app);
        document.dispatchEvent(new CustomEvent("approval-changed"));
      }
    });
    card.querySelector("[data-action='reject']").addEventListener("click", () => {
      if (app.state.approvalMap.get(item.id) !== false) {
        app.state.approvalMap.set(item.id, false);
        refreshCard(card, assignment, app);
        document.dispatchEvent(new CustomEvent("approval-changed"));
      }
    });
  }

  return card;
}

/** フォルダ追加ドロップダウンを表示する */
function showFolderDropdown(anchorEl, assignment, app, card) {
  const dropdown = document.createElement("div");
  dropdown.className = "folder-dropdown";

  // 検索入力
  const searchInput = document.createElement("input");
  searchInput.className = "folder-dropdown-search";
  searchInput.type = "text";
  searchInput.placeholder = "フォルダ名を検索...";
  dropdown.appendChild(searchInput);

  // リストコンテナ
  const listContainer = document.createElement("div");
  listContainer.className = "folder-dropdown-list";
  dropdown.appendChild(listContainer);

  // 既に割り当て済みフォルダIDのSet
  const assignedIds = new Set((assignment.folders || []).map(f => f.folderId));

  // フォルダリストの描画
  function renderList(query) {
    listContainer.innerHTML = "";

    const folderList = app.state.folderList || [];
    let filtered = folderList.filter(f => !assignedIds.has(f.id));

    if (query) {
      const q = query.toLowerCase();
      filtered = filtered.filter(f => f.name.toLowerCase().includes(q));
    }

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "folder-dropdown-empty";
      empty.textContent = query ? "該当するフォルダがありません" : "追加可能なフォルダがありません";
      listContainer.appendChild(empty);
      return;
    }

    const displayLimit = 50;
    const toShow = filtered.slice(0, displayLimit);

    for (const folder of toShow) {
      const item = document.createElement("div");
      item.className = "folder-dropdown-item";
      item.textContent = folder.name;
      item.addEventListener("click", () => {
        // フォルダを追加
        if (!assignment.folders) assignment.folders = [];
        assignment.folders.push({ folderId: folder.id, folderName: folder.name });

        // 非承認状態なら自動で承認にする
        if (!app.state.approvalMap.has(assignment.item.id) || app.state.approvalMap.get(assignment.item.id) !== true) {
          app.state.approvalMap.set(assignment.item.id, true);
        }

        closeFolderDropdown();

        // カード再構築
        const newCard = createItemCard(assignment, app);
        card.replaceWith(newCard);
        document.dispatchEvent(new CustomEvent("approval-changed"));
      });
      listContainer.appendChild(item);
    }

    if (filtered.length > displayLimit) {
      const more = document.createElement("div");
      more.className = "folder-dropdown-empty";
      more.textContent = `他 ${filtered.length - displayLimit} 件 — 検索で絞り込んでください`;
      listContainer.appendChild(more);
    }
  }

  renderList("");

  searchInput.addEventListener("input", () => {
    renderList(searchInput.value.trim());
  });

  // 位置決め
  document.body.appendChild(dropdown);
  const rect = anchorEl.getBoundingClientRect();
  let top = rect.bottom + 4;
  let left = rect.left;

  // 画面下端を超える場合は上に表示
  if (top + 250 > window.innerHeight) {
    top = Math.max(0, rect.top - 250);
  }
  // 画面右端を超える場合は左にずらす
  if (left + 220 > window.innerWidth) {
    left = Math.max(0, window.innerWidth - 224);
  }

  dropdown.style.top = top + "px";
  dropdown.style.left = left + "px";

  // 検索欄にフォーカス
  setTimeout(() => searchInput.focus(), 0);

  // 外側クリックで閉じる
  function onClickOutside(e) {
    if (!dropdown.contains(e.target) && e.target !== anchorEl) {
      closeFolderDropdown();
    }
  }
  setTimeout(() => document.addEventListener("click", onClickOutside), 0);

  // ドロップダウンにクリーンアップ関数を保存
  dropdown._cleanup = () => {
    document.removeEventListener("click", onClickOutside);
  };
}

/** フォルダドロップダウンを閉じる */
function closeFolderDropdown() {
  const existing = document.querySelector(".folder-dropdown");
  if (existing) {
    if (existing._cleanup) existing._cleanup();
    existing.remove();
  }
}

/** カードの承認状態をDOMで反映 */
function refreshCard(card, assignment, app) {
  const isApproved = app.state.approvalMap.get(assignment.item.id);
  card.classList.toggle("approved", isApproved === true);
  card.classList.toggle("rejected", isApproved === false);

  const approveBtn = card.querySelector("[data-action='approve']");
  const rejectBtn = card.querySelector("[data-action='reject']");
  if (approveBtn) {
    approveBtn.className = `btn btn-sm ${isApproved ? "btn-success" : ""}`;
  }
  if (rejectBtn) {
    rejectBtn.className = `btn btn-sm ${!isApproved ? "btn-danger" : ""}`;
  }
}

function getThumbnailSrc(item) {
  if (item.noThumbnail) {
    return getFileSrc(item);
  }
  // Eagle thumbnailはitem.thumbnailで取得（file:///形式）
  if (item.thumbnailURL) return item.thumbnailURL;
  if (item.thumbnail) return "file:///" + item.thumbnail.replace(/\\/g, "/");
  return getFileSrc(item);
}

function getFileSrc(item) {
  if (item.fileURL) return item.fileURL;
  if (item.filePath) return "file:///" + item.filePath.replace(/\\/g, "/");
  return "";
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

module.exports = { createItemCard, closeFolderDropdown };
