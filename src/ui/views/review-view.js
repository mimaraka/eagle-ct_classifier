/**
 * レビュー画面ビュー
 *
 * 推論結果の一覧表示、承認/却下操作、フィルタリング、ソート、分類実行を行う。
 */

const { createItemCard, closeFolderDropdown } = require("../components/item-card");

const STATUS_ORDER = ["matched", "multi_character", "unmapped", "no_character", "inference_error"];

class ReviewView {
  constructor(app) {
    this.app = app;
    this.el = null;
    this.currentFilter = "all";
    this.currentSort = "status";
  }

  render(container) {
    // view-containerにレビュー画面用クラスを付与
    container.classList.add("view-container--review");
    this.el = container;

    const { summary } = this.app.state;

    // ヘッダー部（固定表示）
    const reviewHeader = document.createElement("div");
    reviewHeader.className = "review-header";

    // サマリバー
    const summaryBar = document.createElement("div");
    summaryBar.className = "summary-bar";
    summaryBar.innerHTML = `
      <div class="summary-item">合計: <span class="summary-count">${summary.total}</span></div>
      <div class="summary-item"><span class="badge badge-matched">マッチ</span> <span class="summary-count">${summary.matched}</span></div>
      <div class="summary-item"><span class="badge badge-multi_character">複数キャラ</span> <span class="summary-count">${summary.multiCharacter}</span></div>
      <div class="summary-item"><span class="badge badge-unmapped">未マッピング</span> <span class="summary-count">${summary.unmapped}</span></div>
      <div class="summary-item"><span class="badge badge-no_character">キャラ未検出</span> <span class="summary-count">${summary.noCharacter}</span></div>
      <div class="summary-item"><span class="badge badge-inference_error">エラー</span> <span class="summary-count">${summary.inferenceError}</span></div>
    `;
    reviewHeader.appendChild(summaryBar);

    // ツールバー
    const toolbar = document.createElement("div");
    toolbar.className = "toolbar";
    toolbar.innerHTML = `
      <div class="toolbar-group">
        <select id="sel-filter" style="padding: 6px 8px; border: 1px solid var(--color-border); border-radius: var(--radius); font-size: 13px;">
          <option value="all">すべて表示</option>
          <option value="approvable">マッチ済みのみ</option>
          <option value="problem">問題ありのみ</option>
        </select>
        <select id="sel-sort" style="padding: 6px 8px; border: 1px solid var(--color-border); border-radius: var(--radius); font-size: 13px;">
          <option value="status">ステータス順</option>
          <option value="confidence_desc">確信度 高→低</option>
          <option value="confidence_asc">確信度 低→高</option>
        </select>
      </div>
      <div class="toolbar-group">
        <button class="btn btn-sm" id="btn-approve-all">全て承認</button>
        <button class="btn btn-sm" id="btn-reject-all">全て却下</button>
        <button class="btn btn-sm btn-primary" id="btn-classify">分類実行 (<span id="approve-count">${this.app.getApprovedCount()}</span>件)</button>
      </div>
    `;
    reviewHeader.appendChild(toolbar);

    container.appendChild(reviewHeader);

    // ボディ部（スクロール可能）
    const reviewBody = document.createElement("div");
    reviewBody.className = "review-body";

    // アイテムリスト
    const list = document.createElement("div");
    list.className = "item-list";
    list.id = "item-list";
    reviewBody.appendChild(list);

    // やり直すボタン
    const footer = document.createElement("div");
    footer.style.cssText = "margin-top: 20px; text-align: center;";
    footer.innerHTML = `<button class="btn-link" id="btn-restart">やり直す</button>`;
    reviewBody.appendChild(footer);

    container.appendChild(reviewBody);

    // アイテムカード描画
    this._renderCards();

    // イベントリスナー
    container.querySelector("#sel-filter").addEventListener("change", (e) => {
      this.currentFilter = e.target.value;
      this._renderCards();
    });

    container.querySelector("#sel-sort").addEventListener("change", (e) => {
      this.currentSort = e.target.value;
      this._renderCards();
    });

    container.querySelector("#btn-approve-all").addEventListener("click", () => {
      this.app.approveAll();
      this._renderCards();
      this._updateApproveCount();
    });

    container.querySelector("#btn-reject-all").addEventListener("click", () => {
      this.app.rejectAll();
      this._renderCards();
      this._updateApproveCount();
    });

    container.querySelector("#btn-classify").addEventListener("click", () => {
      this._confirmAndClassify();
    });

    container.querySelector("#btn-restart").addEventListener("click", () => {
      this.app.reset();
    });

    // 承認変更イベントで件数更新
    this._onApprovalChanged = () => this._updateApproveCount();
    document.addEventListener("approval-changed", this._onApprovalChanged);
  }

  _getFilteredAssignments() {
    const { assignments } = this.app.state;
    switch (this.currentFilter) {
      case "approvable":
        return assignments.filter((a) => this.app.canApprove(a));
      case "problem":
        return assignments.filter((a) => a.status === "no_character" || a.status === "unmapped" || a.status === "inference_error");
      default:
        return assignments;
    }
  }

  /**
   * アイテムの最大確信度を取得する。
   * キャラクター未検出/エラーの場合は-1を返す。
   */
  _getMaxConfidence(assignment) {
    if (!assignment.characterTags || assignment.characterTags.length === 0) {
      return -1;
    }
    return Math.max(...assignment.characterTags.map(t => t.confidence));
  }

  _renderCards() {
    const list = this.el.querySelector("#item-list");
    list.innerHTML = "";

    const filtered = this._getFilteredAssignments();

    let sorted;
    switch (this.currentSort) {
      case "confidence_desc":
        sorted = [...filtered].sort((a, b) => {
          return this._getMaxConfidence(b) - this._getMaxConfidence(a);
        });
        break;
      case "confidence_asc":
        sorted = [...filtered].sort((a, b) => {
          return this._getMaxConfidence(a) - this._getMaxConfidence(b);
        });
        break;
      default: // "status"
        sorted = [...filtered].sort((a, b) => {
          return STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
        });
        break;
    }

    for (const assignment of sorted) {
      const card = createItemCard(assignment, this.app);
      list.appendChild(card);
    }

    if (sorted.length === 0) {
      list.innerHTML = `<div style="text-align: center; padding: 24px; color: var(--color-text-secondary);">該当するアイテムがありません</div>`;
    }
  }

  _updateApproveCount() {
    const countEl = this.el.querySelector("#approve-count");
    if (countEl) {
      countEl.textContent = this.app.getApprovedCount();
    }
  }

  async _confirmAndClassify() {
    const count = this.app.getApprovedCount();
    if (count === 0) {
      await eagle.dialog.showMessageBox({
        type: "info",
        title: "確認",
        message: "承認されたアイテムがありません。",
        buttons: ["OK"],
      });
      return;
    }

    const result = await eagle.dialog.showMessageBox({
      type: "question",
      title: "分類の確認",
      message: `${count}件のアイテムをフォルダに分類します。よろしいですか？`,
      buttons: ["キャンセル", "分類実行"],
    });

    if (result.response === 1) {
      this._showClassifyOverlay();
      await this.app.executeClassification();
    }
  }

  _showClassifyOverlay() {
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.id = "classify-overlay";
    overlay.innerHTML = `
      <div class="overlay-box">
        <p style="margin-bottom: 12px; font-weight: 600;">分類を実行中...</p>
        <div class="progress-bar" style="width: 100%;"><div class="progress-bar-fill" id="classify-progress-fill" style="width: 0%"></div></div>
        <div class="progress-text" id="classify-progress-text" style="margin-top: 8px;"></div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  updateClassifyProgress(completed, total) {
    const fill = document.getElementById("classify-progress-fill");
    const text = document.getElementById("classify-progress-text");
    if (fill) fill.style.width = Math.round((completed / total) * 100) + "%";
    if (text) text.textContent = `${completed} / ${total}`;
  }

  showClassifyError(message) {
    this._removeOverlay();
    if (this.el) {
      const header = this.el.querySelector(".review-header");
      if (header) {
        const errDiv = document.createElement("div");
        errDiv.className = "error-message";
        errDiv.style.margin = "0 0 10px";
        errDiv.textContent = message;
        header.appendChild(errDiv);
      }
    }
  }

  _removeOverlay() {
    const overlay = document.getElementById("classify-overlay");
    if (overlay) overlay.remove();
  }

  /** 画面遷移時にイベントリスナーを解除し、残存プレビュー・ドロップダウンを削除する */
  destroy() {
    if (this._onApprovalChanged) {
      document.removeEventListener("approval-changed", this._onApprovalChanged);
      this._onApprovalChanged = null;
    }
    // レビュー画面用クラスを除去
    if (this.el) {
      this.el.classList.remove("view-container--review");
    }
    // ホバープレビューのクリーンアップ
    const preview = document.querySelector(".thumbnail-preview");
    if (preview) preview.remove();
    // フォルダドロップダウンのクリーンアップ
    closeFolderDropdown();
  }
}

module.exports = ReviewView;
