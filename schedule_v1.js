(() => {
  const STORE_KEY = "eva_tkb_schedules_v1";
  let initialized = false;
  let state = defaultState();

  const SUBJECT_GROUPS = [
    { group: "Tieu hoc", items: ["Tieng Viet", "Toan", "Tu nhien xa hoi", "Dao duc", "Lich su va Dia ly", "Khoa hoc", "Tin hoc", "Cong nghe", "Ngoai ngu", "Am nhac", "My thuat", "The duc", "Hoat dong trai nghiem"] },
    { group: "THCS", items: ["Ngu van", "Toan", "Tieng Anh", "Khoa hoc tu nhien", "Vat ly", "Hoa hoc", "Sinh hoc", "Lich su", "Dia ly", "GDCD", "Tin hoc", "Cong nghe", "Am nhac", "My thuat", "The duc", "Hoat dong trai nghiem"] },
    { group: "THPT", items: ["Ngu van", "Toan", "Tieng Anh", "Vat ly", "Hoa hoc", "Sinh hoc", "Lich su", "Dia ly", "GDKTPL", "Tin hoc", "Cong nghe", "QPAN", "The duc", "Am nhac", "My thuat", "Hoat dong trai nghiem"] },
  ];

  function defaultState() {
    return {
      teachers: [],
      classes: [],
      generated: null,
      aiPrefs: { mode: "balanced", avoidPeriod5: false, compact: false },
      selectedSavedId: null,
    };
  }

  function id(prefix = "id") {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function getSaved() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); } catch { return []; }
  }
  function setSaved(items) { localStorage.setItem(STORE_KEY, JSON.stringify(items)); }

  function el(id) { return document.getElementById(id); }

  function ensureScheduleUIInitialized() {
    if (initialized) return;
    if (!el("page-schedule")) return;
    initialized = true;

    injectScheduleTypographyStyle();
    populateSubjectSelect();
    wireTopTabs();
    wireBuilderActions();
    appendAiLog("bot", "Hướng dẫn: Thêm giáo viên -> Thêm lớp -> Kéo giáo viên vào lớp -> Nhập số tiết -> Tạo tự động.");
    switchTkbTab("list");
  }
  window.ensureScheduleUIInitialized = ensureScheduleUIInitialized;

  function injectScheduleTypographyStyle() {
    if (document.getElementById("eva-schedule-v1-style")) return;
    const style = document.createElement("style");
    style.id = "eva-schedule-v1-style";
    style.textContent = `
      #page-schedule, #page-schedule * {
        font-family: 'Be Vietnam Pro','Inter','Segoe UI',system-ui,sans-serif;
      }
      #page-schedule .modal-btn {
        letter-spacing: 0;
      }
      #page-schedule i.fas,
      #page-schedule i.fa,
      #page-schedule i.far,
      #page-schedule i.fab {
        font-family: "Font Awesome 6 Free", "Font Awesome 6 Brands" !important;
        font-weight: 900 !important;
      }
      #page-schedule input, #page-schedule select, #page-schedule textarea {
        font-size: 14px;
        line-height: 1.45;
      }
      #page-schedule table td, #page-schedule table th {
        line-height: 1.35;
      }
    `;
    document.head.appendChild(style);
  }

  function populateSubjectSelect() {
    const select = el("tkb-teacher-subject");
    const other = el("tkb-subject-other");
    if (!select) return;
    select.innerHTML =
      '<option value="">-- Chon mon --</option>' +
      SUBJECT_GROUPS.map((g) => `<optgroup label="${esc(g.group)}">${g.items.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}</optgroup>`).join("") +
      '<option value="__other__">Khac...</option>';
    select.onchange = () => {
      const on = select.value === "__other__";
      if (other) other.style.display = on ? "block" : "none";
      if (!on && other) other.value = "";
    };
  }

  function wireTopTabs() {
    const listBtn = el("tkb-tab-list");
    const createBtn = el("tkb-tab-create");
    if (listBtn) listBtn.onclick = () => switchTkbTab("list");
    if (createBtn) createBtn.onclick = () => switchTkbTab("create");
    window.switchTkbTab = switchTkbTab;
  }

  function switchTkbTab(mode) {
    const list = mode === "list";
    el("tkb-tab-list")?.classList.toggle("active", list);
    el("tkb-tab-create")?.classList.toggle("active", !list);
    if (el("tkb-list-view")) el("tkb-list-view").style.display = list ? "block" : "none";
    if (el("tkb-create-view")) el("tkb-create-view").style.display = list ? "none" : "block";
    renderSchedulePage();
  }

  function wireBuilderActions() {
    el("tkb-add-teacher")?.addEventListener("click", addTeacher);
    el("tkb-add-class")?.addEventListener("click", addClass);
    el("tkb-reset-builder")?.addEventListener("click", resetBuilder);
    el("tkb-generate")?.addEventListener("click", () => {
      const r = generateScheduleWithValidation();
      if (!r) return;
      state.generated = r;
      renderSchedulePreview();
      appendAiLog("bot", `Đã tạo TKB (${r.stats.placed}/${r.stats.totalLessons} tiết).`);
    });
    el("tkb-save")?.addEventListener("click", saveCurrentSchedule);
    el("tkb-ai-send")?.addEventListener("click", handleAiInput);
    el("tkb-ai-input")?.addEventListener("keydown", (e) => { if (e.key === "Enter") handleAiInput(); });
    el("tkb-ai-btn-balance")?.addEventListener("click", () => runLocalAI("dan deu tiet"));
    el("tkb-ai-btn-compact")?.addEventListener("click", () => runLocalAI("giam tiet trong"));
    el("tkb-ai-btn-avoid5")?.addEventListener("click", () => runLocalAI("tranh tiet 5"));
  }

  function addTeacher() {
    const name = (el("tkb-teacher-name")?.value || "").trim();
    let subject = (el("tkb-teacher-subject")?.value || "").trim();
    if (subject === "__other__") subject = (el("tkb-subject-other")?.value || "").trim();
    if (!name || !subject) return alert("Nhập tên giáo viên và môn dạy.");
    state.teachers.push({ id: id("teacher"), name, subject });
    el("tkb-teacher-name").value = "";
    if (el("tkb-teacher-subject")) el("tkb-teacher-subject").value = "";
    if (el("tkb-subject-other")) { el("tkb-subject-other").value = ""; el("tkb-subject-other").style.display = "none"; }
    state.generated = null;
    renderScheduleBuilder();
  }

  function addClass() {
    const name = (el("tkb-class-name")?.value || "").trim();
    if (!name) return alert("Nhập tên lớp.");
    if (state.classes.some((c) => c.name.toLowerCase() === name.toLowerCase())) return alert("Lớp đã tồn tại.");
    state.classes.push({ id: id("class"), name, mode: "morning", assignments: [] });
    el("tkb-class-name").value = "";
    state.generated = null;
    renderScheduleBuilder();
  }

  function resetBuilder() {
    if (!confirm("Làm mới dữ liệu TKB đang tạo?")) return;
    state = defaultState();
    if (el("tkb-name-input")) el("tkb-name-input").value = "";
    renderSchedulePage();
  }

  function renderSchedulePage() {
    renderScheduleListView();
    renderScheduleBuilder();
  }
  window.renderSchedulePage = renderSchedulePage;

  function renderScheduleListView() {
    const host = el("tkb-list-cards");
    if (!host) return;
    const items = getSaved();
    if (!items.length) {
      host.innerHTML = '<div style="grid-column:1/-1;color:#9ca3af;border:1px dashed #374151;border-radius:12px;padding:18px;text-align:center;">Chưa có TKB nào. Bấm <b>+ Tạo mới</b> để bắt đầu.</div>';
      return;
    }
    host.innerHTML = items.map((it) => `
      <div style="background:#111318;border:1px solid #2b2f39;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;">
        <div style="color:#fff;font-weight:700;">${esc(it.name || "TKB EVA")}</div>
        <div style="color:#9ca3af;font-size:0.8rem;">${new Date(it.createdAt || Date.now()).toLocaleString()}</div>
        <div style="color:#cbd5e1;font-size:0.88rem; line-height:1.45;">${(it.classes || []).length} lớp | ${(it.teachers || []).length} giáo viên</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="modal-btn" style="background:#2563eb;" onclick="loadSavedTkbToBuilder('${it.id}')">Mở</button>
          <button type="button" class="modal-btn" style="background:#374151;" onclick="duplicateSavedTkb('${it.id}')">Nhân bản</button>
          <button type="button" class="modal-btn" style="background:#7f1d1d;" onclick="deleteSavedTkb('${it.id}')">Xóa</button>
        </div>
      </div>`).join("");
  }

  function renderScheduleBuilder() {
    const teacherPool = el("tkb-teacher-pool");
    const classCards = el("tkb-class-cards");
    if (!teacherPool || !classCards) return;

    teacherPool.innerHTML = state.teachers.length ? state.teachers.map((t) => `
      <div draggable="true" class="tkb-teacher-chip" data-teacher-id="${t.id}" style="display:inline-flex;align-items:center;gap:6px;background:#1f2937;border:1px solid #374151;color:#fff;border-radius:999px;padding:8px 10px;cursor:grab;">
        <span style="font-weight:700;">${esc(t.name)}</span>
        <span style="color:#93c5fd;font-size:0.8rem;">${esc(t.subject)}</span>
        <button type="button" style="border:none;background:none;color:#fca5a5;cursor:pointer;" onclick="removeTkbTeacher('${t.id}')">x</button>
      </div>`).join("") : '<div style="color:#9ca3af;font-size:0.88rem; line-height:1.45;">Chưa có giáo viên.</div>';

    classCards.innerHTML = state.classes.length ? state.classes.map((cls) => `
      <div style="border:1px solid #2b2f39;border-radius:12px;padding:10px;background:#171a21;" data-class-card="${cls.id}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
          <div style="font-weight:700;color:#fff;">${esc(cls.name)}</div>
          <div style="display:flex;gap:6px;align-items:center;">
            <select data-class-mode="${cls.id}" style="background:#22242b;color:#fff;border:1px solid #3b3f4a;border-radius:8px;padding:6px;font-size:0.8rem;">
              <option value="morning" ${cls.mode==="morning"?"selected":""}>Sáng</option>
              <option value="afternoon" ${cls.mode==="afternoon"?"selected":""}>Chiều</option>
              <option value="both" ${cls.mode==="both"?"selected":""}>Sáng/Chiều</option>
            </select>
            <button type="button" class="modal-btn" style="background:#7f1d1d;padding:4px 8px;font-size:0.75rem;" onclick="removeTkbClass('${cls.id}')">Xóa lớp</button>
          </div>
        </div>
        <div data-class-drop="${cls.id}" style="margin-top:8px;border:1px dashed #475569;border-radius:10px;padding:8px;min-height:42px;color:#9ca3af;font-size:0.8rem;">Kéo thẻ giáo viên vào đây để gán giáo viên + môn cho lớp.</div>
        <div data-class-assignments="${cls.id}" style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">${renderAssignmentRows(cls)}</div>
      </div>`).join("") : '<div style="color:#9ca3af;font-size:0.88rem; line-height:1.45;">Chưa có lớp.</div>';

    teacherPool.querySelectorAll(".tkb-teacher-chip").forEach((chip) => {
      chip.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", chip.dataset.teacherId || "");
      });
    });
    classCards.querySelectorAll("[data-class-drop]").forEach((zone) => {
      zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.style.borderColor = "#60a5fa"; });
      zone.addEventListener("dragleave", () => { zone.style.borderColor = "#475569"; });
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.style.borderColor = "#475569";
        const teacherId = e.dataTransfer.getData("text/plain");
        assignTeacherToClass(zone.dataset.classDrop, teacherId);
      });
    });
    classCards.querySelectorAll("[data-class-mode]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const cls = state.classes.find((c) => c.id === sel.dataset.classMode);
        if (!cls) return;
        cls.mode = sel.value;
        state.generated = null;
        renderSchedulePreview();
      });
    });
    classCards.querySelectorAll("[data-asg-periods]").forEach((inp) => {
      inp.addEventListener("change", () => setAsgField(inp.dataset.classId, inp.dataset.asgId, "periods", Math.max(1, Number(inp.value || 1))));
    });
    classCards.querySelectorAll("[data-asg-lock]").forEach((cb) => {
      cb.addEventListener("change", () => setAsgField(cb.dataset.classId, cb.dataset.asgId, "locked", !!cb.checked));
    });

    renderSchedulePreview();
  }

  function renderAssignmentRows(cls) {
    if (!cls.assignments.length) return '<div style="color:#94a3b8;font-size:0.78rem;">Chưa gán giáo viên-môn cho lớp này.</div>';
    return cls.assignments.map((a) => `
      <div style="display:grid;grid-template-columns:1fr auto auto auto;gap:8px;align-items:center;background:#111318;border:1px solid #2b2f39;border-radius:10px;padding:8px;">
        <div><div style="color:#fff;font-weight:600;font-size:0.84rem;">${esc(a.subject)} - ${esc(a.teacherName)}</div></div>
        <label style="display:flex;align-items:center;gap:6px;color:#ddd;font-size:0.78rem;">Tiết/tuần
          <input type="number" min="1" max="20" value="${Number(a.periods || 1)}" data-asg-periods data-class-id="${cls.id}" data-asg-id="${a.id}" style="width:54px;background:#22242b;color:#fff;border:1px solid #3b3f4a;border-radius:8px;padding:4px 6px;">
        </label>
        <label style="display:flex;align-items:center;gap:4px;color:#ddd;font-size:0.75rem;"><input type="checkbox" ${a.locked ? "checked" : ""} data-asg-lock data-class-id="${cls.id}" data-asg-id="${a.id}">Khóa</label>
        <button type="button" class="modal-btn" style="background:#374151;padding:4px 8px;font-size:0.75rem;" onclick="removeTkbAssignment('${cls.id}','${a.id}')">Xóa</button>
      </div>`).join("");
  }

  function assignTeacherToClass(classId, teacherId) {
    const cls = state.classes.find((c) => c.id === classId);
    const t = state.teachers.find((x) => x.id === teacherId);
    if (!cls || !t) return;
    if (cls.assignments.some((a) => a.teacherId === t.id && a.subject === t.subject)) return;
    cls.assignments.push({ id: id("asg"), teacherId: t.id, teacherName: t.name, subject: t.subject, periods: 1, locked: false });
    state.generated = null;
    renderScheduleBuilder();
  }

  function setAsgField(classId, asgId, field, value) {
    const cls = state.classes.find((c) => c.id === classId);
    const asg = cls?.assignments.find((a) => a.id === asgId);
    if (!asg) return;
    asg[field] = value;
    state.generated = null;
    renderSchedulePreview();
  }

  function removeTkbTeacher(teacherId) {
    state.teachers = state.teachers.filter((t) => t.id !== teacherId);
    state.classes.forEach((c) => c.assignments = c.assignments.filter((a) => a.teacherId !== teacherId));
    state.generated = null;
    renderScheduleBuilder();
  }
  function removeTkbClass(classId) {
    state.classes = state.classes.filter((c) => c.id !== classId);
    state.generated = null;
    renderScheduleBuilder();
  }
  function removeTkbAssignment(classId, asgId) {
    const cls = state.classes.find((c) => c.id === classId);
    if (!cls) return;
    cls.assignments = cls.assignments.filter((a) => a.id !== asgId);
    state.generated = null;
    renderScheduleBuilder();
  }
  window.removeTkbTeacher = removeTkbTeacher;
  window.removeTkbClass = removeTkbClass;
  window.removeTkbAssignment = removeTkbAssignment;

  function validateBuilder() {
    const errs = [];
    if (!state.teachers.length) errs.push("Chưa có giáo viên.");
    if (!state.classes.length) errs.push("Chưa có lớp.");
    state.classes.forEach((c) => {
      if (!c.assignments.length) errs.push(`Lớp ${c.name} chưa được gán môn/giáo viên.`);
      c.assignments.forEach((a) => { if (!(Number(a.periods) > 0)) errs.push(`${c.name} - ${a.subject} chưa có số tiết hợp lệ.`); });
    });
    const host = el("tkb-builder-warnings");
    if (host) host.innerHTML = errs.map((x) => `<div>- ${esc(x)}</div>`).join("");
    return errs;
  }

  function generateScheduleWithValidation() {
    if (validateBuilder().length) return null;
    return generateSchedule(state, {
      sixDays: !!el("tkb-days-6")?.checked,
      avoidPeriod5: !!el("tkb-avoid-period5")?.checked || !!state.aiPrefs.avoidPeriod5,
      compact: !!state.aiPrefs.compact,
      mode: state.aiPrefs.mode || "balanced",
    });
  }

  function availablePeriods(mode) {
    if (mode === "afternoon") return [6,7,8,9,10];
    if (mode === "both") return [1,2,3,4,5,6,7,8,9,10];
    return [1,2,3,4,5];
  }

  function generateSchedule(s, prefs) {
    const days = prefs.sixDays ? ["T2","T3","T4","T5","T6","T7"] : ["T2","T3","T4","T5","T6"];
    const classTables = {};
    const teacherBusy = new Set();
    const warnings = [];
    let totalLessons = 0;
    let placed = 0;

    s.classes.forEach((c) => {
      classTables[c.id] = { classId: c.id, className: c.name, mode: c.mode, grid: {} };
      days.forEach((d) => { classTables[c.id].grid[d] = {}; });
    });

    const tasks = [];
    s.classes.forEach((c) => c.assignments.forEach((a) => {
      for (let i = 0; i < Number(a.periods || 0); i++) {
        totalLessons++;
        tasks.push({ classId: c.id, className: c.name, teacherId: a.teacherId, teacherName: a.teacherName, subject: a.subject, locked: !!a.locked, seq: i });
      }
    }));

    tasks.sort((a, b) => {
      if (a.locked !== b.locked) return Number(b.locked) - Number(a.locked);
      if (prefs.compact) return a.className.localeCompare(b.className);
      return a.subject.localeCompare(b.subject);
    });

    const daySubjectCount = new Map();
    const keyDS = (cid, d, sub) => `${cid}|${d}|${sub}`;
    const keyT = (tid, d, p) => `${tid}|${d}|${p}`;

    for (const t of tasks) {
      const cls = s.classes.find((c) => c.id === t.classId);
      const allowed = availablePeriods(cls.mode);
      let candidates = [];
      for (const d of days) {
        for (const p of allowed) {
          if (classTables[t.classId].grid[d][p]) continue;
          if (teacherBusy.has(keyT(t.teacherId, d, p))) continue;
          let score = Math.random() * 0.02;
          if (prefs.avoidPeriod5 && p === 5) score -= 3;
          const sameSubDay = daySubjectCount.get(keyDS(t.classId, d, t.subject)) || 0;
          if (prefs.compact) {
            score += Object.keys(classTables[t.classId].grid[d]).length * 0.5;
            if (classTables[t.classId].grid[d][p - 1]) score += 1.2;
            if (classTables[t.classId].grid[d][p + 1]) score += 1.2;
          } else {
            score -= sameSubDay * 2.5;
            score -= Object.keys(classTables[t.classId].grid[d]).length * 0.2;
          }
          if (/Toan|Ngu van|Tieng Anh/i.test(t.subject) && p <= 2) score += 0.5;
          candidates.push({ d, p, score });
        }
      }
      candidates.sort((a, b) => b.score - a.score);
      const pick = candidates[0];
      if (!pick) { warnings.push(`Không xếp được ${t.subject} - ${t.className} (${t.teacherName})`); continue; }
      classTables[t.classId].grid[pick.d][pick.p] = { subject: t.subject, teacherName: t.teacherName, teacherId: t.teacherId };
      teacherBusy.add(keyT(t.teacherId, pick.d, pick.p));
      daySubjectCount.set(keyDS(t.classId, pick.d, t.subject), (daySubjectCount.get(keyDS(t.classId, pick.d, t.subject)) || 0) + 1);
      placed++;
    }

    return { days, classTables, warnings, prefs, stats: { totalLessons, placed } };
  }

  function renderSchedulePreview() {
    const host = el("tkb-preview-area");
    const meta = el("tkb-preview-meta");
    if (!host) return;
    if (!state.generated) {
      host.innerHTML = '<div style="color:#9ca3af;border:1px dashed #374151;border-radius:10px;padding:16px;">Chua tao TKB. Sau khi gan du lieu, bam <b>Tao tu dong</b>.</div>';
      if (meta) meta.textContent = "";
      return;
    }
    const g = state.generated;
    if (meta) meta.textContent = `${g.stats.placed}/${g.stats.totalLessons} tiet`;
    host.innerHTML = Object.values(g.classTables).map((ct) => renderClassTable(ct, g.days)).join("") +
      (g.warnings.length ? `<div style="margin-top:10px;color:#fca5a5;font-size:0.88rem; line-height:1.45;">${g.warnings.map((w) => `<div>- ${esc(w)}</div>`).join("")}</div>` : "");
  }

  function renderClassTable(ct, days) {
    const periods = [1,2,3,4,5,6,7,8,9,10];
    return `<div style="margin-bottom:12px;border:1px solid #2b2f39;border-radius:12px;overflow:hidden;background:#111318;">
      <div style="display:flex;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid #2b2f39;">
        <div style="color:#fff;font-weight:700;">${esc(ct.className)}</div>
        <div style="color:#9ca3af;font-size:0.78rem;">${ct.mode==="morning"?"Sáng":ct.mode==="afternoon"?"Chiều":"Sáng/Chiều"} | 45p/tiết</div>
      </div>
      <div style="overflow:auto;">
        <table style="width:100%;min-width:720px;border-collapse:collapse;font-size:0.78rem;">
          <thead><tr><th style="padding:8px;border-bottom:1px solid #2b2f39;color:#cbd5e1;">Tiet</th>${days.map((d) => `<th style="padding:8px;border-bottom:1px solid #2b2f39;color:#cbd5e1;">${d}</th>`).join("")}</tr></thead>
          <tbody>${periods.map((p) => `<tr><td style="padding:8px;border-bottom:1px solid #1f2937;color:#93c5fd;text-align:center;font-weight:700;">${p}</td>${days.map((d) => renderCell(ct.grid[d]?.[p], p, ct.mode)).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
    </div>`;
  }

  function renderCell(cell, p, mode) {
    const disabled = (mode === "morning" && p > 5) || (mode === "afternoon" && p < 6);
    if (disabled) return '<td style="padding:6px;border-bottom:1px solid #1f2937;background:#0b0d12;color:#4b5563;text-align:center;">-</td>';
    if (!cell) return '<td style="padding:6px;border-bottom:1px solid #1f2937;background:#0f1117;color:#6b7280;text-align:center;">trống</td>';
    return `<td style="padding:6px;border-bottom:1px solid #1f2937;"><div style="background:#1f2937;border:1px solid #334155;border-radius:8px;padding:6px;"><div style="color:#fff;font-weight:600;">${esc(cell.subject)}</div><div style="color:#93c5fd;font-size:0.74rem;">${esc(cell.teacherName)}</div></div></td>`;
  }

  function appendAiLog(role, msg) {
    const log = el("tkb-ai-log");
    if (!log) return;
    const row = document.createElement("div");
    row.style.marginBottom = "8px";
    row.innerHTML = `<div style="color:${role === "bot" ? "#93c5fd" : "#fff"};font-weight:600;margin-bottom:2px;">${role === "bot" ? "AI" : "Bạn"}</div><div>${esc(msg)}</div>`;
    log.appendChild(row);
    log.scrollTop = log.scrollHeight;
  }

  function handleAiInput() {
    const input = el("tkb-ai-input");
    const q = (input?.value || "").trim();
    if (!q) return;
    if (input) input.value = "";
    appendAiLog("user", q);
    runLocalAI(q);
  }

  function runLocalAI(cmd) {
    const t = String(cmd || "").toLowerCase();
    let changed = false;
    if (t.includes("tranh tiet 5")) {
      state.aiPrefs.avoidPeriod5 = true;
      if (el("tkb-avoid-period5")) el("tkb-avoid-period5").checked = true;
      appendAiLog("bot", "Đã bật ưu tiên tránh tiết 5.");
      changed = true;
    }
    if (t.includes("giam tiet trong") || t.includes("gom")) {
      state.aiPrefs.compact = true;
      state.aiPrefs.mode = "compact";
      appendAiLog("bot", "Se xep lai theo huong giam tiet trong.");
      changed = true;
    }
    if (t.includes("dan deu")) {
      state.aiPrefs.compact = false;
      state.aiPrefs.mode = "balanced";
      appendAiLog("bot", "Sẽ xếp lại theo hướng dàn đều các môn.");
      changed = true;
    }
    if (!changed && !t.includes("xep lai") && !t.includes("toi uu")) {
      appendAiLog("bot", 'AI local hiểu tốt các lệnh: "xep lai", "dan deu", "giam tiet trong", "tranh tiet 5".');
      return;
    }
    const r = generateScheduleWithValidation();
    if (!r) return;
    state.generated = r;
    renderSchedulePreview();
    appendAiLog("bot", `Đã cập nhật TKB (${r.stats.placed}/${r.stats.totalLessons} tiết).`);
  }

  function saveCurrentSchedule() {
    if (!state.generated) return alert("Hãy tạo TKB trước khi lưu.");
    const name = (el("tkb-name-input")?.value || "").trim() || `TKB EVA ${new Date().toLocaleDateString()}`;
    const rec = {
      id: state.selectedSavedId || id("savedtkb"),
      name,
      createdAt: new Date().toISOString(),
      teachers: state.teachers,
      classes: state.classes,
      generated: state.generated,
      aiPrefs: state.aiPrefs,
    };
    const items = getSaved();
    const idx = items.findIndex((x) => x.id === rec.id);
    if (idx >= 0) items[idx] = rec; else items.unshift(rec);
    setSaved(items);
    state.selectedSavedId = rec.id;
    appendAiLog("bot", `Đã lưu TKB vào kho: ${name}`);
    renderScheduleListView();
  }

  function loadSavedTkbToBuilder(idValue) {
    const rec = getSaved().find((x) => x.id === idValue);
    if (!rec) return;
    state = {
      teachers: JSON.parse(JSON.stringify(rec.teachers || [])),
      classes: JSON.parse(JSON.stringify(rec.classes || [])),
      generated: rec.generated || null,
      aiPrefs: { mode: "balanced", avoidPeriod5: false, compact: false, ...(rec.aiPrefs || {}) },
      selectedSavedId: rec.id,
    };
    if (el("tkb-name-input")) el("tkb-name-input").value = rec.name || "";
    window.switchTkbTab?.("create");
    renderScheduleBuilder();
    appendAiLog("bot", `Đã mở TKB: ${rec.name}`);
  }
  function duplicateSavedTkb(idValue) {
    const rec = getSaved().find((x) => x.id === idValue);
    if (!rec) return;
    const copy = { ...rec, id: id("savedtkb"), name: `${rec.name || "TKB"} (ban sao)`, createdAt: new Date().toISOString() };
    const items = getSaved();
    items.unshift(copy);
    setSaved(items);
    renderScheduleListView();
  }
  function deleteSavedTkb(idValue) {
    if (!confirm("Xóa TKB này?")) return;
    setSaved(getSaved().filter((x) => x.id !== idValue));
    renderScheduleListView();
  }
  window.loadSavedTkbToBuilder = loadSavedTkbToBuilder;
  window.duplicateSavedTkb = duplicateSavedTkb;
  window.deleteSavedTkb = deleteSavedTkb;
})();

