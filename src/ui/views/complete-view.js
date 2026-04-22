/**
 * 完了画面ビュー
 *
 * 分類結果（成功/失敗件数）を表示し、メイン画面への復帰を提供する。
 */

class CompleteView {
  constructor(app) {
    this.app = app;
  }

  render(container) {
    const results = this.app.state.classifyResults;
    if (!results) return;

    const { successCount, failCount } = results;
    const total = successCount + failCount;
    const icon = failCount === 0 ? "✓" : "!";

    const el = document.createElement("div");
    el.className = "center-content";

    let failureHtml = "";
    if (failCount > 0) {
      const failItems = results.results
        .filter((r) => !r.success)
        .map((r) => {
          const assignment = this.app.state.assignments.find((a) => a.item.id === r.itemId);
          const name = assignment ? escapeHtml(assignment.item.name || r.itemId) : r.itemId;
          return `<div class="failure-list-item"><strong>${name}</strong>: ${escapeHtml(r.error || "不明なエラー")}</div>`;
        })
        .join("");

      failureHtml = `
        <div class="failure-list">
          <p style="font-size: 13px; font-weight: 600; margin-bottom: 8px;">失敗した項目:</p>
          ${failItems}
        </div>
      `;
    }

    el.innerHTML = `
      <div class="result-icon" style="color: ${failCount === 0 ? "var(--color-success)" : "var(--color-warning)"}">${icon}</div>
      <h2>分類が完了しました</h2>
      <div class="result-stats">
        <div class="result-stat">
          <div class="result-stat-number" style="color: var(--color-success)">${successCount}</div>
          <div class="result-stat-label">成功</div>
        </div>
        <div class="result-stat">
          <div class="result-stat-number" style="color: ${failCount > 0 ? "var(--color-danger)" : "var(--color-text-secondary)"}">${failCount}</div>
          <div class="result-stat-label">失敗</div>
        </div>
      </div>
      ${failureHtml}
      <button class="btn btn-primary" id="btn-close" style="margin-top: 12px;">閉じる</button>
    `;

    container.appendChild(el);

    // 通知
    eagle.notification.show({
      title: "分類完了",
      body: `${successCount}/${total}件を分類しました`,
    });

    // オーバーレイ除去
    const overlay = document.getElementById("classify-overlay");
    if (overlay) overlay.remove();

    el.querySelector("#btn-close").addEventListener("click", () => {
      this.app.reset();
    });
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

module.exports = CompleteView;
