/**
 * メイン画面ビュー
 *
 * 分類開始ボタン・進捗表示・エラー表示を担当する。
 */

const PHASE_LABELS = {
  fetch_items: "未分類アイテムを取得中",
  fetch_folders: "フォルダ情報を取得中",
  init_tagger: "camie-taggerを初期化中",
  inference: "推論を実行中",
  llm_mapping: "キャラクター名をマッピング中",
  build_assignments: "分類提案を構築中",
};

class MainView {
  constructor(app) {
    this.app = app;
    this.el = null;
  }

  render(container) {
    const el = document.createElement("div");
    el.className = "center-content";

    el.innerHTML = `
      <h2>Eagle Auto Classifier</h2>
      <p>未分類の2Dイラストを自動でキャラクターフォルダに分類します。camie-taggerによる推論とLLMによるキャラクター名マッピングを使用します。</p>
      <button class="btn btn-primary" id="btn-start" style="font-size: 15px; padding: 12px 32px;">分類開始</button>
      <div id="progress-area" style="width: 100%; max-width: 400px; display: none;">
        <div class="progress-container">
          <div class="progress-bar"><div class="progress-bar-fill" id="progress-fill" style="width: 0%"></div></div>
          <div class="progress-text" id="progress-text"></div>
        </div>
      </div>
      <div id="error-area"></div>
      <div id="noitems-area" style="display: none;">
        <p>未分類の画像アイテムがありません。</p>
      </div>
    `;

    container.appendChild(el);
    this.el = el;

    el.querySelector("#btn-start").addEventListener("click", () => {
      this._showProcessing();
      this.app.startPipeline();
    });
  }

  _showProcessing() {
    if (!this.el) return;
    this.el.querySelector("#btn-start").style.display = "none";
    this.el.querySelector("#progress-area").style.display = "block";
    this.el.querySelector("#error-area").innerHTML = "";
    this.el.querySelector("#noitems-area").style.display = "none";
  }

  /** 進捗コールバック */
  updateProgress(event) {
    if (!this.el) return;
    const fill = this.el.querySelector("#progress-fill");
    const text = this.el.querySelector("#progress-text");
    if (!fill || !text) return;

    const label = PHASE_LABELS[event.phase] || event.message;

    if (event.total && event.total > 0) {
      const pct = Math.round((event.completed / event.total) * 100);
      fill.style.width = pct + "%";
      text.textContent = `${label} (${event.completed}/${event.total})`;
    } else {
      // 不定フェーズ: 緩やかに進む
      const phaseOrder = Object.keys(PHASE_LABELS);
      const idx = phaseOrder.indexOf(event.phase);
      if (idx >= 0) {
        const basePct = Math.round(((idx + 0.5) / phaseOrder.length) * 100);
        fill.style.width = Math.min(basePct, 95) + "%";
      }
      text.textContent = label;
    }
  }

  /** エラー表示 */
  showError(message) {
    if (!this.el) return;
    this.el.querySelector("#progress-area").style.display = "none";
    this.el.querySelector("#btn-start").style.display = "inline-flex";
    this.el.querySelector("#btn-start").textContent = "再試行";
    this.el.querySelector("#error-area").innerHTML = `<div class="error-message">${escapeHtml(message)}</div>`;
  }

  /** アイテムなし表示 */
  showNoItems() {
    if (!this.el) return;
    this.el.querySelector("#progress-area").style.display = "none";
    this.el.querySelector("#btn-start").style.display = "none";
    this.el.querySelector("#noitems-area").style.display = "block";
  }
}

/** XSS対策用エスケープ */
function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

module.exports = MainView;
