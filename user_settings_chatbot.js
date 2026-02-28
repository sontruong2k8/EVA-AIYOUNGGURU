(() => {
  const SETTINGS_KEY = "eva_chatbot_user_settings_v1";
  const MEMORY_KEY = "eva_chatbot_memory_items_v1";
  const DEFAULTS = {
    toneBase: "thang_than",
    warmth: "normal",
    enthusiasm: "normal",
    headings: "default",
    emoji: "normal",
    customGuidance: "",
    alias: "",
    profession: "",
    about: "",
    memoryEnabled: true,
    historyEnabled: true,
  };

  let uiInitialized = false;
  let draft = null;

  function esc(s) {
    return String(s ?? "").replace(/[&<>\"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function el(id) { return document.getElementById(id); }
  function uid() { return `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`; }
  function loadSettings() {
    try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")) }; }
    catch { return { ...DEFAULTS }; }
  }
  function saveSettings(v) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(v)); }
  function loadMemory() {
    try { return JSON.parse(localStorage.getItem(MEMORY_KEY) || "[]"); } catch { return []; }
  }
  function saveMemory(items) { localStorage.setItem(MEMORY_KEY, JSON.stringify(items)); }

  function injectStyles() {
    if (el("eva-us-style")) return;
    const style = document.createElement("style");
    style.id = "eva-us-style";
    style.textContent = `
      #page-settings, #page-settings * {
        font-family: 'Be Vietnam Pro','Inter','Segoe UI',system-ui,sans-serif;
        letter-spacing: 0;
      }
      #page-settings .page-header-title,
      #page-settings label,
      #page-settings .eva-us-title,
      #page-settings .eva-us-section-title {
        font-weight: 600;
      }
      #page-settings i.fas,
      #page-settings i.fa,
      #page-settings i.far,
      #page-settings i.fab {
        font-family: "Font Awesome 6 Free", "Font Awesome 6 Brands" !important;
        font-weight: 900 !important;
      }
      .eva-us-input {
        width: 100%;
        background: #23252d;
        color: #fff;
        border: 1px solid #3b3f4a;
        border-radius: 10px;
        padding: 11px 12px;
        font-size: 14px;
        line-height: 1.5;
        outline: none;
      }
      .eva-us-input:focus {
        border-color: #6d6df5;
        box-shadow: 0 0 0 2px rgba(109,109,245,.15);
      }
      .eva-us-grid {
        display: grid;
        grid-template-columns: 1fr 240px;
        gap: 10px;
        align-items: center;
      }
      .eva-us-grid > label {
        color: #e5e7eb;
        font-size: 0.95rem;
      }
      .eva-us-toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 0;
        border-top: 1px solid rgba(255,255,255,.04);
      }
      .eva-us-toggle-row:first-child { border-top: none; }
      .eva-us-toggle-title { color: #fff; font-weight: 600; }
      .eva-us-toggle-desc {
        color: #a1a1aa;
        font-size: .84rem;
        line-height: 1.45;
        max-width: 560px;
      }
      .eva-us-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 8px;
        border-radius: 999px;
        border: 1px solid #2a2f39;
        background: #12141a;
        color: #cbd5e1;
        font-size: .75rem;
      }
      @media (max-width: 780px) {
        .eva-us-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  function injectSettingsPageIfMissing() {
    if (el("page-settings")) return;
    const gradingPage = el("page-grading");
    if (!gradingPage || !gradingPage.parentNode) return;

    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <div class="page-container" id="page-settings">
        <div class="page-header">
          <div class="menu-icon" onclick="document.getElementById('sidebar').classList.add('active'); document.getElementById('sidebar-overlay').classList.add('active');">
            <i class="fas fa-bars"></i>
          </div>
          <div class="page-header-title">Tùy chỉnh người dùng (chatbot)</div>
          <div class="header-logo">
            <img src="logo.png" alt="EVA Logo" class="small-logo">
            <span class="header-logo-text">EVA</span>
          </div>
        </div>

        <div class="page-body" style="padding:16px; overflow:auto;">
          <div style="max-width:900px; margin:0 auto; background:#17181d; border:1px solid #2a2f39; border-radius:16px; padding:16px; box-shadow:0 20px 50px rgba(0,0,0,.25);">
            <div class="eva-us-title" style="color:#fff; font-size:1.08rem; margin-bottom:6px;">Phong cách và giọng điệu cơ bản</div>
            <div style="color:#a1a1aa; font-size:0.88rem; margin-bottom:12px; line-height:1.45;">Chỉ áp dụng cho Chatbot EVA. Không ảnh hưởng tạo đề, mindmap, TKB, chấm bài.</div>

            <div style="display:grid; grid-template-columns:1fr 260px; gap:10px; align-items:center; margin-bottom:12px;">
              <label style="color:#e5e7eb;">Phong cách / giọng điệu cơ bản</label>
              <select id="eva-us-tone-base" class="eva-us-input">
                <option value="thang_than">Thẳng thắn</option>
                <option value="chuyen_nghiep">Chuyên nghiệp</option>
                <option value="than_thien">Thân thiện</option>
                <option value="hoc_thuat">Học thuật</option>
              </select>
            </div>

            <div class="eva-us-section-title" style="color:#fff; margin-top:12px; margin-bottom:6px;">Đặc điểm</div>
            <div style="color:#a1a1aa; font-size:0.82rem; margin-bottom:10px; line-height:1.45;">Chọn các tùy chỉnh bổ sung dựa trên phong cách cơ bản của bạn.</div>

            <div class="eva-us-grid">
              <label>Ấm áp</label>
              <select id="eva-us-warmth" class="eva-us-input">
                <option value="low">Giảm</option>
                <option value="normal">Mặc định</option>
                <option value="high">Tăng lên</option>
              </select>

              <label>Nhiệt tình</label>
              <select id="eva-us-enthusiasm" class="eva-us-input">
                <option value="low">Giảm</option>
                <option value="normal">Mặc định</option>
                <option value="high">Tăng lên</option>
              </select>

              <label>Tiêu đề và danh sách</label>
              <select id="eva-us-headings" class="eva-us-input">
                <option value="minimal">Tối giản</option>
                <option value="default">Mặc định</option>
                <option value="rich">Nhiều hơn</option>
              </select>

              <label>Biểu tượng cảm xúc</label>
              <select id="eva-us-emoji" class="eva-us-input">
                <option value="off">Tắt</option>
                <option value="normal">Mặc định</option>
                <option value="high">Tăng lên</option>
              </select>
            </div>

            <div style="margin-top:14px;">
              <label style="display:block; color:#e5e7eb; margin-bottom:6px;">Hướng dẫn tùy chỉnh</label>
              <textarea id="eva-us-custom-guidance" class="eva-us-input" style="min-height:76px; resize:vertical;" placeholder="Tùy chỉnh thêm về hành vi, phong cách và giọng điệu"></textarea>
            </div>

            <div style="margin-top:18px; border-top:1px solid #2a2f39; padding-top:14px;">
              <div class="eva-us-title" style="color:#fff; font-size:1.05rem; margin-bottom:10px;">Thông tin về bạn</div>
              <div style="display:flex; flex-direction:column; gap:10px;">
                <div>
                  <label style="display:block; color:#e5e7eb; margin-bottom:6px;">Biệt danh</label>
                  <input id="eva-us-alias" class="eva-us-input" type="text" placeholder="EVA nên gọi bạn là gì?">
                </div>
                <div>
                  <label style="display:block; color:#e5e7eb; margin-bottom:6px;">Nghề nghiệp</label>
                  <input id="eva-us-profession" class="eva-us-input" type="text" placeholder="VD: Giáo viên Toán, Trợ giảng, Nhân viên văn phòng...">
                </div>
                <div>
                  <label style="display:block; color:#e5e7eb; margin-bottom:6px;">Thêm thông tin về bạn</label>
                  <textarea id="eva-us-about" class="eva-us-input" style="min-height:76px; resize:vertical;" placeholder="Sở thích, mục tiêu học tập, cách bạn muốn EVA hỗ trợ..."></textarea>
                </div>
              </div>
            </div>

            <div style="margin-top:18px; border-top:1px solid #2a2f39; padding-top:14px;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
                <div class="eva-us-title" style="color:#fff; font-size:1.05rem;">Bộ nhớ</div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="eva-us-chip">Chỉ cho chatbot</span>
                  <button id="eva-us-memory-manage" type="button" class="modal-btn" style="background:#374151;">Quản lý</button>
                </div>
              </div>

              <div style="display:flex; flex-direction:column; gap:10px;">
                <div class="eva-us-toggle-row">
                  <div>
                    <div class="eva-us-toggle-title">Tham khảo bộ nhớ đã lưu</div>
                    <div class="eva-us-toggle-desc">Cho phép Chatbot EVA dùng các mục bộ nhớ đã lưu khi phản hồi.</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="eva-us-memory-enabled">
                    <span class="slider"></span>
                  </label>
                </div>

                <div class="eva-us-toggle-row">
                  <div>
                    <div class="eva-us-toggle-title">Tham khảo lịch sử đoạn chat</div>
                    <div class="eva-us-toggle-desc">Nếu tắt, chatbot chỉ dựa vào tin nhắn hiện tại + cài đặt người dùng + bộ nhớ đã lưu.</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="eva-us-history-enabled">
                    <span class="slider"></span>
                  </label>
                </div>
              </div>
            </div>

            <div style="margin-top:18px; border-top:1px solid #2a2f39; padding-top:14px; display:flex; gap:10px; justify-content:flex-end;">
              <button id="eva-us-cancel" type="button" class="modal-btn" style="background:#374151;">Hủy bỏ</button>
              <button id="eva-us-save" type="button" class="modal-btn modal-btn-confirm">Lưu</button>
            </div>
          </div>
        </div>
      </div>

      <div id="eva-us-memory-modal" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,.6); z-index:9999; align-items:center; justify-content:center; padding:18px;">
        <div style="width:min(720px,96vw); max-height:85vh; overflow:hidden; background:#17181d; border:1px solid #2a2f39; border-radius:16px; display:flex; flex-direction:column;">
          <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; border-bottom:1px solid #2a2f39;">
            <div>
              <div style="color:#fff; font-weight:700;">Quản lý bộ nhớ chatbot</div>
              <div style="color:#a1a1aa; font-size:0.8rem;">Chỉ áp dụng cho chatbot EVA</div>
            </div>
            <button type="button" id="eva-us-memory-close" class="modal-btn" style="background:#374151; padding:6px 10px;">Đóng</button>
          </div>
          <div style="padding:12px 14px; display:grid; grid-template-columns:1fr auto; gap:8px; border-bottom:1px solid #2a2f39;">
            <input id="eva-us-memory-input" class="eva-us-input" type="text" placeholder="VD: Tôi là giáo viên Toán THPT, ưu tiên ví dụ ngắn gọn và dễ áp dụng">
            <button type="button" id="eva-us-memory-add" class="modal-btn modal-btn-confirm">Thêm</button>
          </div>
          <div id="eva-us-memory-list" style="padding:12px 14px; overflow:auto; min-height:120px;"></div>
        </div>
      </div>
    `;

    gradingPage.parentNode.insertBefore(wrapper.firstElementChild, gradingPage);
    gradingPage.parentNode.insertBefore(wrapper.lastElementChild, gradingPage);
  }

  function ensureUserSettingsUIInitialized() {
    injectStyles();
    injectSettingsPageIfMissing();
    if (uiInitialized) return;
    uiInitialized = true;
    draft = loadSettings();
    wireUI();
    renderUserSettingsPage();
  }
  window.ensureUserSettingsUIInitialized = ensureUserSettingsUIInitialized;

  function renderUserSettingsPage() {
    injectStyles();
    injectSettingsPageIfMissing();
    draft = draft || loadSettings();
    const values = {
      "eva-us-tone-base": draft.toneBase,
      "eva-us-warmth": draft.warmth,
      "eva-us-enthusiasm": draft.enthusiasm,
      "eva-us-headings": draft.headings,
      "eva-us-emoji": draft.emoji,
      "eva-us-custom-guidance": draft.customGuidance,
      "eva-us-alias": draft.alias,
      "eva-us-profession": draft.profession,
      "eva-us-about": draft.about,
    };
    Object.entries(values).forEach(([id, v]) => { if (el(id)) el(id).value = v ?? ""; });
    if (el("eva-us-memory-enabled")) el("eva-us-memory-enabled").checked = !!draft.memoryEnabled;
    if (el("eva-us-history-enabled")) el("eva-us-history-enabled").checked = !!draft.historyEnabled;
    renderMemoryList();
  }
  window.renderUserSettingsPage = renderUserSettingsPage;

  function wireUI() {
    [
      "eva-us-tone-base", "eva-us-warmth", "eva-us-enthusiasm", "eva-us-headings", "eva-us-emoji",
      "eva-us-custom-guidance", "eva-us-alias", "eva-us-profession", "eva-us-about",
    ].forEach((id) => {
      const n = el(id);
      if (!n) return;
      n.addEventListener("input", syncDraft);
      n.addEventListener("change", syncDraft);
    });

    el("eva-us-memory-enabled")?.addEventListener("change", syncDraft);
    el("eva-us-history-enabled")?.addEventListener("change", syncDraft);

    el("eva-us-save")?.addEventListener("click", () => {
      syncDraft();
      saveSettings(draft);
      toast("Đã lưu tùy chỉnh chatbot.");
    });
    el("eva-us-cancel")?.addEventListener("click", () => {
      draft = loadSettings();
      renderUserSettingsPage();
      toast("Đã hoàn tác về bản đã lưu.");
    });

    el("eva-us-memory-manage")?.addEventListener("click", () => {
      renderMemoryList();
      if (el("eva-us-memory-modal")) el("eva-us-memory-modal").style.display = "flex";
    });
    el("eva-us-memory-close")?.addEventListener("click", () => {
      if (el("eva-us-memory-modal")) el("eva-us-memory-modal").style.display = "none";
    });
    el("eva-us-memory-modal")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "eva-us-memory-modal") el("eva-us-memory-modal").style.display = "none";
    });
    el("eva-us-memory-add")?.addEventListener("click", addMemoryItem);
    el("eva-us-memory-input")?.addEventListener("keydown", (e) => { if (e.key === "Enter") addMemoryItem(); });
  }

  function syncDraft() {
    draft = draft || loadSettings();
    draft.toneBase = el("eva-us-tone-base")?.value || DEFAULTS.toneBase;
    draft.warmth = el("eva-us-warmth")?.value || DEFAULTS.warmth;
    draft.enthusiasm = el("eva-us-enthusiasm")?.value || DEFAULTS.enthusiasm;
    draft.headings = el("eva-us-headings")?.value || DEFAULTS.headings;
    draft.emoji = el("eva-us-emoji")?.value || DEFAULTS.emoji;
    draft.customGuidance = (el("eva-us-custom-guidance")?.value || "").trim();
    draft.alias = (el("eva-us-alias")?.value || "").trim();
    draft.profession = (el("eva-us-profession")?.value || "").trim();
    draft.about = (el("eva-us-about")?.value || "").trim();
    draft.memoryEnabled = !!el("eva-us-memory-enabled")?.checked;
    draft.historyEnabled = !!el("eva-us-history-enabled")?.checked;
  }

  function addMemoryItem() {
    const input = el("eva-us-memory-input");
    const text = (input?.value || "").trim();
    if (!text) return;
    const items = loadMemory();
    items.unshift({ id: uid(), text, updatedAt: new Date().toISOString() });
    saveMemory(items);
    if (input) input.value = "";
    renderMemoryList();
  }

  function renderMemoryList() {
    const host = el("eva-us-memory-list");
    if (!host) return;
    const items = loadMemory();
    if (!items.length) {
      host.innerHTML = '<div style="color:#9ca3af; font-size:.85rem; line-height:1.45;">Chưa có bộ nhớ đã lưu. Thêm một mục để chatbot hiểu bạn hơn.</div>';
      return;
    }
    host.innerHTML = items.map((it) => `
      <div style="display:grid; grid-template-columns:1fr auto; gap:8px; align-items:start; border:1px solid #2a2f39; background:#111318; border-radius:10px; padding:10px; margin-bottom:8px;">
        <div>
          <div style="color:#e5e7eb; font-size:.9rem; line-height:1.45;">${esc(it.text)}</div>
          <div style="color:#6b7280; font-size:.75rem; margin-top:4px;">${new Date(it.updatedAt || Date.now()).toLocaleString()}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" class="modal-btn" style="background:#374151; padding:4px 8px; font-size:.75rem;" onclick="window.evaUserSettingsEditMemory('${it.id}')">Sửa</button>
          <button type="button" class="modal-btn" style="background:#7f1d1d; padding:4px 8px; font-size:.75rem;" onclick="window.evaUserSettingsDeleteMemory('${it.id}')">Xóa</button>
        </div>
      </div>
    `).join("");
  }

  window.evaUserSettingsEditMemory = (id) => {
    const items = loadMemory();
    const target = items.find((x) => x.id === id);
    if (!target) return;
    const next = prompt("Sửa mục bộ nhớ:", target.text);
    if (next == null) return;
    target.text = String(next).trim();
    target.updatedAt = new Date().toISOString();
    saveMemory(items.filter((x) => x.text));
    renderMemoryList();
  };

  window.evaUserSettingsDeleteMemory = (id) => {
    if (!confirm("Xóa mục bộ nhớ này?")) return;
    saveMemory(loadMemory().filter((x) => x.id !== id));
    renderMemoryList();
  };

  function toast(msg) {
    let t = el("eva-us-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "eva-us-toast";
      t.style.cssText = "position:fixed; right:18px; bottom:18px; z-index:10000; background:#111827; color:#fff; border:1px solid #374151; border-radius:10px; padding:10px 12px; box-shadow:0 10px 30px rgba(0,0,0,.35); font-size:.85rem;";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.display = "none"; }, 1800);
  }

  function getSettingsSnapshot() { return loadSettings(); }
  window.getEvaChatbotSettingsSnapshot = getSettingsSnapshot;
  window.getEvaChatbotUseHistory = () => !!getSettingsSnapshot().historyEnabled;

  function buildProfileInstruction(s) {
    const toneMap = {
      thang_than: "thẳng thắn, rõ ràng, trực tiếp",
      chuyen_nghiep: "chuyên nghiệp, lịch sự, có cấu trúc",
      than_thien: "thân thiện, dễ gần, dễ hiểu",
      hoc_thuat: "học thuật, chính xác, cẩn trọng",
    };
    const bits = [];
    bits.push(`Phong cách trả lời ưu tiên: ${toneMap[s.toneBase] || toneMap.thang_than}.`);
    bits.push(`Mức độ ấm áp: ${s.warmth}.`);
    bits.push(`Mức độ nhiệt tình: ${s.enthusiasm}.`);
    bits.push(`Tiêu đề và danh sách: ${s.headings}.`);
    bits.push(`Biểu tượng cảm xúc: ${s.emoji}.`);
    if (s.alias) bits.push(`Hãy xưng hô/nhắc tới người dùng bằng biệt danh: ${s.alias}.`);
    if (s.profession) bits.push(`Nghề nghiệp/bối cảnh người dùng: ${s.profession}.`);
    if (s.about) bits.push(`Thông tin về người dùng: ${s.about}.`);
    if (s.customGuidance) bits.push(`Hướng dẫn tùy chỉnh bổ sung: ${s.customGuidance}`);
    bits.push("Chỉ áp dụng các điều chỉnh này cho chatbot thông thường. Không thay đổi logic xử lý các tính năng khác.");
    return bits.join("\n");
  }

  function buildMemoryInstruction(s) {
    if (!s.memoryEnabled) return "";
    const memories = loadMemory().map((m) => m.text).filter(Boolean).slice(0, 20);
    const profileDerived = [];
    if (s.alias) profileDerived.push(`Biệt danh người dùng: ${s.alias}`);
    if (s.profession) profileDerived.push(`Nghề nghiệp: ${s.profession}`);
    if (s.about) profileDerived.push(`Thông tin thêm: ${s.about}`);
    const all = [...profileDerived, ...memories].filter(Boolean);
    if (!all.length) return "";
    return "Bộ nhớ người dùng (chỉ tham khảo, không bịa thêm):\n- " + all.map((x) => String(x).replace(/\n+/g, " ")).join("\n- ");
  }

  window.getEvaChatbotSystemPrompt = () => {
    const s = getSettingsSnapshot();
    const base = (typeof window.SYSTEM_PROMPT === "string" ? window.SYSTEM_PROMPT : "Bạn là EVA.");
    const profile = buildProfileInstruction(s);
    const memory = buildMemoryInstruction(s);
    return [base, "\n--- CHATBOT PROFILE SETTINGS ---", profile, memory].filter(Boolean).join("\n");
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      injectStyles();
      injectSettingsPageIfMissing();
    });
  } else {
    injectStyles();
    injectSettingsPageIfMissing();
  }
})();
