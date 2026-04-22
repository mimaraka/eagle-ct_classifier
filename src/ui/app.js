/**
 * アプリケーションコントローラー
 *
 * 状態管理・画面遷移・パイプライン実行を統括する。
 */

const MainView = require("./views/main-view");
const SettingsView = require("./views/settings-view");
const ReviewView = require("./views/review-view");
const CompleteView = require("./views/complete-view");

class App {
  /**
   * @param {object} deps - 外部依存（runPipeline, classifyItems, config系など）
   */
  constructor(deps) {
    this.deps = deps;

    this.state = {
      currentView: "main",
      assignments: [],
      summary: null,
      approvalMap: new Map(),
      classifyResults: null,
      isProcessing: false,
      folderList: [],
      folderNameMap: null,
    };

    this.views = {};
    this.container = null;
    this.viewContainer = null;
  }

  /** DOM構築・ビュー初期化・メイン画面表示 */
  init() {
    this.container = document.getElementById("app");

    // ヘッダー
    const header = document.createElement("div");
    header.id = "header";
    header.innerHTML = `
      <span id="header-title">Eagle Auto Classifier</span>
      <div id="header-actions">
        <button class="btn-icon" id="btn-settings" title="設定">⚙</button>
      </div>
    `;
    this.container.appendChild(header);

    // コンテンツラッパー（view-container + settings-overlay を包む）
    const contentWrapper = document.createElement("div");
    contentWrapper.id = "content-wrapper";
    this.container.appendChild(contentWrapper);

    // ビューコンテナ
    this.viewContainer = document.createElement("div");
    this.viewContainer.id = "view-container";
    contentWrapper.appendChild(this.viewContainer);

    // 設定オーバーレイ
    this.settingsOverlay = document.createElement("div");
    this.settingsOverlay.id = "settings-overlay";
    this.settingsOverlay.innerHTML = `
      <div class="settings-backdrop"></div>
      <div id="settings-panel">
        <div class="settings-panel-header">
          <h3>設定</h3>
          <button class="btn-icon" id="btn-settings-close" title="閉じる">✕</button>
        </div>
        <div class="settings-panel-body"></div>
      </div>
    `;
    contentWrapper.appendChild(this.settingsOverlay);

    // 設定パネル内のコンテナ参照
    this.settingsPanelBody = this.settingsOverlay.querySelector(".settings-panel-body");

    // ビュー生成
    this.views = {
      main: new MainView(this),
      settings: new SettingsView(this),
      review: new ReviewView(this),
      complete: new CompleteView(this),
    };

    // 設定ボタン（トグル）
    document.getElementById("btn-settings").addEventListener("click", () => {
      if (this.state.isProcessing) return;
      this.toggleSettings();
    });

    // 設定パネル：バックドロップクリックで閉じる
    this.settingsOverlay.querySelector(".settings-backdrop").addEventListener("click", () => {
      this.closeSettings();
    });

    // 設定パネル：✕ボタンで閉じる
    this.settingsOverlay.querySelector("#btn-settings-close").addEventListener("click", () => {
      this.closeSettings();
    });

    // Escキーで設定パネルを閉じる
    this._onKeyDown = (e) => {
      if (e.key === "Escape" && this.settingsOverlay.classList.contains("open")) {
        this.closeSettings();
      }
    };
    document.addEventListener("keydown", this._onKeyDown);

    this.navigate("main");
  }

  /** 画面遷移 */
  navigate(viewName) {
    this.closeSettings();

    const currentView = this.views[this.state.currentView];
    if (currentView && typeof currentView.destroy === "function") {
      currentView.destroy();
    }
    this.state.currentView = viewName;
    this.viewContainer.innerHTML = "";
    this.views[viewName].render(this.viewContainer);
  }

  /** 設定パネルをトグル */
  toggleSettings() {
    if (this.settingsOverlay.classList.contains("open")) {
      this.closeSettings();
    } else {
      this.openSettings();
    }
  }

  /** 設定パネルを開く */
  openSettings() {
    this.settingsPanelBody.innerHTML = "";
    this.views.settings.render(this.settingsPanelBody);
    this.settingsOverlay.classList.add("open");
  }

  /** 設定パネルを閉じる */
  closeSettings() {
    if (!this.settingsOverlay.classList.contains("open")) return;
    this.settingsOverlay.classList.remove("open");
    this.settingsPanelBody.innerHTML = "";
  }

  /** パイプライン実行 */
  async startPipeline() {
    const { runPipeline, hasApiKey, getTaggerConfig } = this.deps;

    if (!hasApiKey()) {
      this.openSettings();
      return;
    }

    this.state.isProcessing = true;
    const threshold = parseFloat(localStorage.getItem("tagger_threshold")) || 0.35;
    const { repoPath } = getTaggerConfig();

    try {
      const { assignments, summary, folderList, folderNameMap } = await runPipeline({
        threshold,
        taggerOptions: {
          repoPath,
        },
        onProgress: (event) => {
          this.views.main.updateProgress(event);
        },
      });

      this.state.assignments = assignments;
      this.state.summary = summary;
      this.state.folderList = folderList || [];
      this.state.folderNameMap = folderNameMap || null;
      this._initApprovalMap(assignments);

      if (assignments.length === 0) {
        this.views.main.showNoItems();
        return;
      }

      this.navigate("review");
    } catch (err) {
      this.views.main.showError(err.message);
    } finally {
      this.state.isProcessing = false;
    }
  }

  /** 承認マップ初期化 */
  _initApprovalMap(assignments) {
    this.state.approvalMap = new Map();
    for (const a of assignments) {
      if (a.folders && a.folders.length > 0) {
        this.state.approvalMap.set(a.item.id, true);
      }
    }
  }

  /** 承認可能かどうか */
  canApprove(assignment) {
    return assignment.folders && assignment.folders.length > 0;
  }

  /** 承認トグル */
  toggleApproval(itemId) {
    const current = this.state.approvalMap.get(itemId);
    if (current === true) {
      this.state.approvalMap.set(itemId, false);
    } else if (current === false) {
      this.state.approvalMap.set(itemId, true);
    }
  }

  /** 全て承認 */
  approveAll() {
    for (const a of this.state.assignments) {
      if (this.canApprove(a)) {
        this.state.approvalMap.set(a.item.id, true);
      }
    }
  }

  /** 全て却下 */
  rejectAll() {
    for (const a of this.state.assignments) {
      if (this.canApprove(a)) {
        this.state.approvalMap.set(a.item.id, false);
      }
    }
  }

  /** 承認済み件数取得 */
  getApprovedCount() {
    let count = 0;
    for (const v of this.state.approvalMap.values()) {
      if (v) count++;
    }
    return count;
  }

  /** 分類実行 */
  async executeClassification() {
    const { classifyItems } = this.deps;
    const approved = this.state.assignments.filter(
      (a) => this.state.approvalMap.get(a.item.id) === true
    );

    const toClassify = approved.map((a) => ({ item: a.item, folderIds: a.folders.map(f => f.folderId) }));
    this.state.isProcessing = true;

    try {
      const results = await classifyItems(toClassify, {
        onProgress: (completed, total) => {
          this.views.review.updateClassifyProgress(completed, total);
        },
      });
      this.state.classifyResults = results;
      this.navigate("complete");
    } catch (err) {
      this.views.review.showClassifyError(err.message);
    } finally {
      this.state.isProcessing = false;
    }
  }

  /** 状態リセットしてメイン画面に戻る */
  reset() {
    this.state.assignments = [];
    this.state.summary = null;
    this.state.approvalMap = new Map();
    this.state.classifyResults = null;
    this.state.folderList = [];
    this.state.folderNameMap = null;
    this.navigate("main");
  }
}

module.exports = App;
