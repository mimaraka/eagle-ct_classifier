/**
 * 設定画面ビュー
 *
 * LLMプロバイダー・APIキー・モデル名・推論閾値の設定を行う。
 */

class SettingsView {
  constructor(app) {
    this.app = app;
  }

  render(container) {
    const { getConfig, getTaggerConfig, PROVIDER_DEFAULTS } = this.app.deps;
    const config = getConfig();
    const taggerConfig = getTaggerConfig();
    const threshold = parseFloat(localStorage.getItem("tagger_threshold")) || 0.35;
    const previewSize = parseInt(localStorage.getItem("preview_size"), 10) || 320;

    const el = document.createElement("div");
    el.className = "settings-section";

    el.innerHTML = `
      <h3>LLM設定</h3>
      <div class="form-group">
        <label for="sel-provider">プロバイダー</label>
        <select id="sel-provider">
          <option value="openai" ${config.provider === "openai" ? "selected" : ""}>OpenAI</option>
          <option value="anthropic" ${config.provider === "anthropic" ? "selected" : ""}>Anthropic</option>
          <option value="gemini" ${config.provider === "gemini" ? "selected" : ""}>Gemini</option>
        </select>
      </div>
      <div class="form-group">
        <label for="inp-apikey">APIキー</label>
        <div class="password-wrapper">
          <input type="password" id="inp-apikey" value="${this._escapeAttr(config.apiKey)}" placeholder="APIキーを入力">
          <button class="password-toggle" id="btn-toggle-pw" type="button">👁</button>
        </div>
      </div>
      <div class="form-group">
        <label for="inp-model">モデル名</label>
        <input type="text" id="inp-model" value="${this._escapeAttr(config.model)}" placeholder="モデル名を入力">
      </div>
      <h3 style="margin-top: 24px;">推論設定</h3>
      <div class="form-group">
        <label>タグ検出閾値</label>
        <div class="threshold-display">
          <input type="range" id="inp-threshold" min="0.1" max="0.9" step="0.01" value="${threshold}">
          <span class="threshold-value" id="threshold-val">${threshold.toFixed(2)}</span>
        </div>
      </div>
      <div class="form-group">
        <label for="inp-camie-repo">camie-tagger リポジトリパス</label>
        <input type="text" id="inp-camie-repo" value="${this._escapeAttr(taggerConfig.repoPath)}" placeholder="未指定時は内蔵 camie-tagger-v2 を使用">
      </div>
      <h3 style="margin-top: 24px;">表示設定</h3>
      <div class="form-group">
        <label>プレビューサイズ</label>
        <div class="threshold-display">
          <input type="range" id="inp-preview-size" min="200" max="600" step="10" value="${previewSize}">
          <span class="threshold-value" id="preview-size-val">${previewSize}px</span>
        </div>
      </div>
      <div class="settings-actions">
        <button class="btn btn-primary" id="btn-save">保存</button>
        <button class="btn btn-danger" id="btn-clear">設定をクリア</button>
      </div>
    `;

    container.appendChild(el);

    // プロバイダー変更時にモデル自動入力
    const selProvider = el.querySelector("#sel-provider");
    const inpModel = el.querySelector("#inp-model");
    selProvider.addEventListener("change", () => {
      const defaults = PROVIDER_DEFAULTS[selProvider.value];
      if (defaults) {
        inpModel.value = defaults.model;
      }
    });

    // パスワード表示切替
    const inpApiKey = el.querySelector("#inp-apikey");
    el.querySelector("#btn-toggle-pw").addEventListener("click", () => {
      inpApiKey.type = inpApiKey.type === "password" ? "text" : "password";
    });

    // 閾値スライダー
    const inpThreshold = el.querySelector("#inp-threshold");
    const thresholdVal = el.querySelector("#threshold-val");
    inpThreshold.addEventListener("input", () => {
      thresholdVal.textContent = parseFloat(inpThreshold.value).toFixed(2);
    });

    // プレビューサイズスライダー
    const inpPreviewSize = el.querySelector("#inp-preview-size");
    const previewSizeVal = el.querySelector("#preview-size-val");
    inpPreviewSize.addEventListener("input", () => {
      previewSizeVal.textContent = inpPreviewSize.value + "px";
    });

    // 保存
    el.querySelector("#btn-save").addEventListener("click", () => {
      const { saveConfig, saveTaggerConfig } = this.app.deps;
      const inpCamieRepo = el.querySelector("#inp-camie-repo");
      saveConfig({
        provider: selProvider.value,
        apiKey: inpApiKey.value,
        model: inpModel.value,
      });
      saveTaggerConfig({
        repoPath: inpCamieRepo.value,
      });
      localStorage.setItem("tagger_threshold", inpThreshold.value);
      localStorage.setItem("preview_size", inpPreviewSize.value);
      document.documentElement.style.setProperty('--preview-size', inpPreviewSize.value + 'px');
      eagle.notification.show({ title: "設定を保存しました" });
    });

    // クリア
    el.querySelector("#btn-clear").addEventListener("click", async () => {
      const result = await eagle.dialog.showMessageBox({
        type: "warning",
        title: "確認",
        message: "保存済みの設定をすべてクリアしますか？",
        buttons: ["キャンセル", "クリア"],
      });
      if (result.response === 1) {
        const { clearConfig, clearTaggerConfig } = this.app.deps;
        clearConfig();
        clearTaggerConfig();
        localStorage.removeItem("tagger_threshold");
        localStorage.removeItem("preview_size");
        document.documentElement.style.setProperty('--preview-size', '320px');
        this.app.openSettings();
      }
    });
  }

  _escapeAttr(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
}

module.exports = SettingsView;
