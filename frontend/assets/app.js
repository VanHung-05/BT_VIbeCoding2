const API_BASE = "";
let topBooksChart = null;
let borrowStatusChart = null;

function getToken() {
  return localStorage.getItem("lm_token");
}

function getUser() {
  const raw = localStorage.getItem("lm_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setAuth(token, user) {
  localStorage.setItem("lm_token", token);
  localStorage.setItem("lm_user", JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem("lm_token");
  localStorage.removeItem("lm_user");
}

function translateError(message) {
  const map = {
    "Invalid username or password": "Sai tên đăng nhập hoặc mật khẩu",
    "Unauthorized": "Chưa đăng nhập hoặc token không hợp lệ",
    "Forbidden": "Không đủ quyền",
    "Missing Authorization header": "Thiếu thông tin xác thực",
    "Invalid or expired token": "Token không hợp lệ hoặc đã hết hạn",
    "Reader already has an active borrow": "Độc giả đang có phiếu mượn chưa trả",
    "Book copy is not available": "Bản sao sách không sẵn sàng",
    "Cannot delete reader with active borrowed books":
      "Không thể xóa độc giả khi còn sách đang mượn",
    "Username already exists": "Tên đăng nhập đã tồn tại",
    "Category not found": "Không tìm thấy chuyên ngành",
    "Category not found": "Không tìm thấy chuyên ngành",
    "Book title not found": "Không tìm thấy đầu sách",
    "Book copy not found": "Không tìm thấy bản sao sách",
    "Cannot delete category because it is referenced by book titles":
      "Không thể xóa chuyên ngành đã có sách thuộc về",
    "Cannot delete category referenced by book titles":
      "Không thể xóa chuyên ngành đang được đầu sách sử dụng",
    "Cannot delete book title with existing copies":
      "Không thể xóa đầu sách vì vẫn còn bản sao",
    "Active borrow not found": "Không tìm thấy phiếu mượn đang hoạt động",
    "Missing or invalid Authorization header": "Thiếu hoặc sai thông tin xác thực",
    "Cannot delete user referenced by borrow records":
      "Không thể xóa người dùng vì đang có phiếu mượn liên quan",
    "User not found": "Không tìm thấy người dùng",
    "Reader not found": "Không tìm thấy độc giả",
    "Cannot delete reader referenced by borrow records":
      "Không thể xóa độc giả vì đang có phiếu mượn liên quan",
    "Book copy not found": "Không tìm thấy bản sao sách",
    "Book title not found": "Không tìm thấy đầu sách",
    "Failed to create book title": "Tạo đầu sách thất bại",
    "Failed to create reader": "Tạo độc giả thất bại",
    "Invalid role": "Vai trò không hợp lệ",
    "Invalid status": "Trạng thái không hợp lệ",
    "Invalid borrow operation": "Thao tác mượn không hợp lệ",
    "quantity must be >= 1": "Số lượng phải lớn hơn hoặc bằng 1",
    "Content-Type must be application/json": "Dữ liệu gửi lên phải là JSON",
    "Unknown fields": "Có trường dữ liệu không hợp lệ",
    "No fields to update": "Không có dữ liệu để cập nhật",
    "Missing required fields": "Thiếu các trường bắt buộc",
    "Invalid token": "Token không hợp lệ",
    "Invalid token signature": "Token không hợp lệ",
    "Token expired": "Token đã hết hạn",
    "Internal server error": "Lỗi hệ thống, vui lòng thử lại",
    "librarian_id does not match authenticated user":
      "Mã thủ thư không khớp với tài khoản đăng nhập",
  };
  return map[message] ?? message;
}

async function api(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = translateError(data?.error?.message || `Request failed: ${res.status}`);
    const details = data?.error?.details;
    const err = new Error(msg);
    err.details = details;
    err.status = res.status;
    throw err;
  }
  return data?.data ?? data;
}

function showMsg(el, msg, isError = true) {
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  el.className = `mt-2 text-sm ${isError ? "text-red-600" : "text-green-700"}`;
}

function hideMsg(el) {
  if (!el) return;
  el.textContent = "";
  el.classList.add("hidden");
}

function showMsgAndFocus(el, msg, isError = true) {
  showMsg(el, msg, isError);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}

function debounce(fn, wait = 250) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function translateStatusVN(status) {
  const map = {
    AVAILABLE: "Có sẵn",
    BORROWED: "Đang mượn",
    BORROWING: "Đang mượn",
    RETURNED: "Đã trả",
  };
  const key = String(status ?? "").trim();
  return map[key] ?? key;
}

function setView(viewName) {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  const empty = document.getElementById("viewEmpty");
  if (viewName) {
    if (empty) empty.classList.add("hidden");
    const target = document.getElementById(`view${capitalize(viewName)}`);
    if (target) target.classList.remove("hidden");
    setActiveNav(viewName);
  } else {
    if (empty) empty.classList.remove("hidden");
    setActiveNav(null);
  }
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function getCurrentPage() {
  return document.body?.getAttribute("data-page") || "";
}

function refreshNavVisibility() {
  const user = getUser();
  const badge = document.getElementById("userBadge");
  const logoutBtn = document.getElementById("logoutBtn");
  const staffNavBtn = document.getElementById("staffNavBtn");
  const sidebarRole = document.getElementById("sidebarRole");
  const librarianViews = new Set([
    "overview",
    "categories",
    "readers",
    "books",
    "copies",
    "borrow",
    "reports",
  ]);
  const adminViews = new Set(["overview", "staff"]);

  if (!badge) return;

  if (!user) {
    badge.textContent = "";
    if (sidebarRole) sidebarRole.textContent = "";
    if (logoutBtn) logoutBtn.classList.add("hidden");
    if (staffNavBtn) staffNavBtn.classList.add("hidden");
    return;
  }
  const roleLabel = user.role === "ADMIN" ? "Quản trị viên" : "Thủ thư";
  badge.textContent = user.username;
  if (sidebarRole) sidebarRole.textContent = roleLabel;
  if (logoutBtn) logoutBtn.classList.remove("hidden");
  if (staffNavBtn) {
    const isAdmin = user.role === "ADMIN";
    staffNavBtn.classList.toggle("hidden", !isAdmin);
    staffNavBtn.style.display = isAdmin ? "" : "none";
  }

  // ADMIN chỉ xem menu quản trị; LIBRARIAN xem menu nghiệp vụ.
  document.querySelectorAll(".navBtn").forEach((btn) => {
    const viewName = btn.getAttribute("data-view");
    if (!viewName) return;
    const shouldShow =
      user.role === "LIBRARIAN" ? librarianViews.has(viewName) : adminViews.has(viewName);
    btn.classList.toggle("hidden", !shouldShow);
    // Ép cứng display để tránh trường hợp CSS cũ/ cache khiến class hidden không áp dụng.
    btn.style.display = shouldShow ? "" : "none";
  });
}

function setActiveNav(viewName) {
  document.querySelectorAll(".navBtn").forEach((btn) => {
    const v = btn.getAttribute("data-view");
    btn.classList.toggle("lm-nav-active", !!viewName && v === viewName);
  });
}

function togglePanel(panelId) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  panel.classList.toggle("hidden");
}

function openPanel(panelId) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderEmptyRow(tbody, colSpan, text) {
  if (!tbody) return;
  const tr = document.createElement("tr");
  tr.innerHTML = `<td class="p-4 text-center text-slate-500" colspan="${colSpan}">${escapeHtml(text)}</td>`;
  tbody.appendChild(tr);
}

function formatDateVN(value) {
  if (!value) return "";
  const s = String(value).trim();
  // yyyy-mm-dd (or yyyy-mm-ddTHH:mm:ss)
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  // already dd/mm/yyyy
  const vnMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (vnMatch) return s;
  // RFC / JS Date string, e.g. "Fri, 20 Mar 2026 00:00:00 GMT"
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = d.getUTCFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return s;
}

function toInputDate(value) {
  if (!value) return "";
  const s = String(value).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const vnMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (vnMatch) return `${vnMatch[3]}-${vnMatch[2]}-${vnMatch[1]}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = d.getUTCFullYear();
    return `${yyyy}-${mm}-${dd}`;
  }
  return s;
}

async function loadCategoriesIntoSelect() {
  const tbody = document.getElementById("categoriesTbody");
  const selBT = document.getElementById("btCategoryId");
  const selBTEdit = document.getElementById("btEditCategoryId");
  const selCopyTitle = document.getElementById("copyBookTitleId");
  const selCopyFilter = document.getElementById("copyFilterTitleId");

  // Categories list for categories page
  const data = await api(`/categories?page=1&page_size=50`);
  if (tbody) {
    tbody.innerHTML = "";
    if (!data.items.length) {
      renderEmptyRow(tbody, 4, "Chưa có chuyên ngành nào");
    }
    data.items.forEach((c) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="p-2">${c.id}</td>
        <td class="p-2">${escapeHtml(c.name)}</td>
        <td class="p-2">${escapeHtml(c.description ?? "")}</td>
        <td class="p-2">${renderActionButtons("edit-cat", "del-cat", c.id)}</td>
      `;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.addEventListener("click", () => deleteCategory(btn.getAttribute("data-del-cat")));
    });
    tbody.querySelectorAll("[data-edit-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modal = document.getElementById("categoriesEditModal");
        if (modal) modal.classList.remove("hidden");
        hideMsg(document.getElementById("catEditMsg"));
        const id = btn.getAttribute("data-edit-cat");
        const row = btn.closest("tr");
        if (!row) return;
        const name = row.children[1]?.textContent ?? "";
        const desc = row.children[2]?.textContent ?? "";
        document.getElementById("catEditId").value = id;
        document.getElementById("catEditName").value = name;
        document.getElementById("catEditDesc").value = desc;
      });
    });
  }

  // For book title creation
  if (selBT) {
    selBT.innerHTML = "";
    selBT.appendChild(new Option("Chọn chuyên ngành", ""));
    data.items.forEach((c) => selBT.appendChild(new Option(`${c.id} - ${c.name}`, c.id)));
  }

  // For copy filter and selection, books depend on titles, so ignore here.
  // selCopyFilter and selCopyTitle are filled by loadBookTitlesIntoCopiesSelect()
  // (kept for simplicity)

  if (selBTEdit) {
    selBTEdit.innerHTML = "";
    selBTEdit.appendChild(new Option("Chọn chuyên ngành", ""));
    data.items.forEach((c) => selBTEdit.appendChild(new Option(`${c.id} - ${c.name}`, c.id)));
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderActionButtons(editAttr, deleteAttr, id) {
  return `
    <div class="flex items-center gap-1">
      <button type="button" class="lm-action-btn lm-action-edit" title="Sửa" aria-label="Sửa" data-${editAttr}="${id}">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M12 20h9"></path>
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"></path>
        </svg>
      </button>
      <button type="button" class="lm-action-btn lm-action-delete" title="Xóa" aria-label="Xóa" data-${deleteAttr}="${id}">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"></path>
          <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6"></path>
          <line x1="10" y1="11" x2="10" y2="17"></line>
          <line x1="14" y1="11" x2="14" y2="17"></line>
        </svg>
      </button>
    </div>
  `;
}

async function loadReaders() {
  const tbody = document.getElementById("readersTbody");
  const msgEl = document.getElementById("readersMsg");
  hideMsg(msgEl);
  const keyword = (document.getElementById("readerSearch")?.value || "").trim().toLowerCase();
  const data = await api(`/readers?page=1&page_size=200`);
  const items = keyword
    ? data.items.filter((r) => {
        const idText = String(r.id ?? "");
        const fullName = String(r.full_name ?? "").toLowerCase();
        const className = String(r.class_name ?? "").toLowerCase();
        const gender = String(r.gender ?? "").toLowerCase();
        return (
          idText.includes(keyword) ||
          fullName.includes(keyword) ||
          className.includes(keyword) ||
          gender.includes(keyword)
        );
      })
    : data.items;
  tbody.innerHTML = "";
  if (!items.length) {
    renderEmptyRow(
      tbody,
      6,
      keyword ? "Không tìm thấy độc giả phù hợp" : "Chưa có độc giả nào"
    );
  }
  items.forEach((r) => {
    const tr = document.createElement("tr");
    tr.dataset.dob = r.date_of_birth ?? "";
    tr.dataset.gender = r.gender ?? "";
    tr.innerHTML = `
      <td class="p-2">${r.id}</td>
      <td class="p-2">${escapeHtml(r.full_name)}</td>
      <td class="p-2">${escapeHtml(r.class_name)}</td>
      <td class="p-2">${formatDateVN(r.date_of_birth)}</td>
      <td class="p-2">${escapeHtml(r.gender ?? "")}</td>
      <td class="p-2">${renderActionButtons("edit-reader", "del-reader", r.id)}</td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-reader]").forEach((btn) => {
    btn.addEventListener("click", () => deleteReader(btn.getAttribute("data-del-reader")));
  });
  tbody.querySelectorAll("[data-edit-reader]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modal = document.getElementById("readersEditModal");
      if (modal) modal.classList.remove("hidden");
      hideMsg(document.getElementById("readerEditMsg"));
      const id = btn.getAttribute("data-edit-reader");
      const row = btn.closest("tr");
      if (!row) return;
      document.getElementById("readerEditId").value = id;
      document.getElementById("readerEditFullName").value = row.children[1]?.textContent ?? "";
      document.getElementById("readerEditClass").value = row.children[2]?.textContent ?? "";
      document.getElementById("readerEditDob").value = toInputDate(row.dataset.dob ?? "");
      document.getElementById("readerEditGender").value = row.dataset.gender ?? "";
    });
  });
}

async function loadBookTitles() {
  const tbody = document.getElementById("bookTitlesTbody");
  const msgEl = document.getElementById("booksMsg");
  hideMsg(msgEl);

  const q = document.getElementById("btSearch").value.trim();
  // Note: backend supports category_id filter; we skip.
  let qs = `page=1&page_size=50`;
  if (q) qs += `&q=${encodeURIComponent(q)}`;

  const data = await api(`/book-titles?${qs}`);
  tbody.innerHTML = "";
  if (!data.items.length) {
    renderEmptyRow(tbody, 5, "Chưa có đầu sách nào");
  }
  data.items.forEach((b) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="p-2">${b.id}</td>
      <td class="p-2">${escapeHtml(b.title)}</td>
      <td class="p-2">${escapeHtml(b.author ?? "")}</td>
      <td class="p-2">${b.category_id ?? ""}</td>
      <td class="p-2">${renderActionButtons("edit-bt", "del-bt", b.id)}</td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("[data-del-bt]").forEach((btn) => {
    btn.addEventListener("click", () => deleteBookTitle(btn.getAttribute("data-del-bt")));
  });

  tbody.querySelectorAll("[data-edit-bt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modal = document.getElementById("booksEditModal");
      if (modal) modal.classList.remove("hidden");
      hideMsg(document.getElementById("btEditMsg"));
      const id = btn.getAttribute("data-edit-bt");
      const row = btn.closest("tr");
      if (!row) return;
      document.getElementById("btEditId").value = id;
      document.getElementById("btEditTitle").value = row.children[1]?.textContent ?? "";
      document.getElementById("btEditAuthor").value = row.children[2]?.textContent ?? "";
      document.getElementById("btEditCategoryId").value = row.children[3]?.textContent ?? "";
      // Optional fields not shown in list table; user can fill them if needed.
      document.getElementById("btEditPublisher").value = "";
      document.getElementById("btEditPages").value = "";
      document.getElementById("btEditSize").value = "";
    });
  });

  // Refresh selects for copies
  await loadBookTitlesIntoCopiesSelect(data.items);
}

async function loadBookTitlesIntoCopiesSelect(prefetchedItems) {
  const selCopyTitle = document.getElementById("copyBookTitleId");
  const selCopyFilter = document.getElementById("copyFilterTitleId");
  if (!selCopyTitle || !selCopyFilter) return;

  const items = prefetchedItems ?? (await api(`/book-titles?page=1&page_size=200`)).items;

  selCopyTitle.innerHTML = "";
  selCopyTitle.appendChild(new Option("Chọn đầu sách", ""));
  items.forEach((b) => selCopyTitle.appendChild(new Option(`${b.id} - ${b.title}`, b.id)));

  // For filter select
  selCopyFilter.innerHTML = `<option value="">Tất cả đầu sách</option>`;
  items.forEach((b) => selCopyFilter.appendChild(new Option(`${b.id} - ${b.title}`, b.id)));
}

async function loadCopies() {
  const tbody = document.getElementById("copiesTbody");
  const msgEl = document.getElementById("copiesMsg");
  const filterEl = document.getElementById("copyFilterTitleId");
  // Có thể được gọi từ trang khác (vd: borrow) để đồng bộ trạng thái,
  // nhưng khi không có UI bản sao thì bỏ qua an toàn.
  if (!tbody || !filterEl) return;
  hideMsg(msgEl);

  const filter = filterEl.value;
  let qs = `page=1&page_size=80`;
  if (filter) qs += `&book_title_id=${encodeURIComponent(filter)}`;

  const [data, titlesData] = await Promise.all([
    api(`/book-copies?${qs}`),
    api(`/book-titles?page=1&page_size=200`),
  ]);
  const titleMap = new Map(
    (titlesData.items ?? []).map((b) => [String(b.id), b.title])
  );
  tbody.innerHTML = "";
  if (!data.items.length) {
    renderEmptyRow(tbody, 5, "Chưa có bản sao nào");
  }
  data.items.forEach((c) => {
    const tr = document.createElement("tr");
    tr.dataset.importDate = c.import_date ?? "";
    tr.dataset.status = c.status ?? "";
    const bookTitleText = titleMap.get(String(c.book_title_id))
      ? `${c.book_title_id} - ${escapeHtml(titleMap.get(String(c.book_title_id)))}`
      : `${c.book_title_id}`;
    tr.innerHTML = `
      <td class="p-2">${c.id}</td>
      <td class="p-2">${bookTitleText}</td>
      <td class="p-2">${translateStatusVN(c.status)}</td>
      <td class="p-2">${formatDateVN(c.import_date)}</td>
      <td class="p-2">${renderActionButtons("edit-copy", "del-copy", c.id)}</td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("[data-edit-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modal = document.getElementById("copiesEditModal");
      if (modal) modal.classList.remove("hidden");
      hideMsg(document.getElementById("copyEditMsg"));
      const id = btn.getAttribute("data-edit-copy");
      const row = btn.closest("tr");
      if (!row) return;
      document.getElementById("copyEditId").value = id;
      document.getElementById("copyEditStatus").value = row.dataset.status || "AVAILABLE";
      document.getElementById("copyEditImportDate").value = toInputDate(row.dataset.importDate ?? "");
    });
  });

  tbody.querySelectorAll("[data-del-copy]").forEach((btn) => {
    btn.addEventListener("click", () => deleteCopy(btn.getAttribute("data-del-copy")));
  });
}

async function loadReportsTopBooks() {
  const tbody = document.getElementById("topBooksTbody");
  if (!tbody) return;
  const limitEl = document.getElementById("topLimit");
  const limit = Math.max(1, parseInt(limitEl?.value || "10", 10));
  const data = await api(`/top-books?limit=${limit}`);
  tbody.innerHTML = "";
  if (!data.items.length) {
    renderEmptyRow(tbody, 4, "Chưa có dữ liệu");
  }
  data.items.forEach((it, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="p-2">${index + 1}</td>
      <td class="p-2">${it.book_title_id ?? ""}</td>
      <td class="p-2">${escapeHtml(it.title)}</td>
      <td class="p-2">${it.borrow_count}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function loadReportsUnreturned() {
  const tbody = document.getElementById("unreturnedTbody");
  if (!tbody) return;
  const data = await api(`/unreturned?page=1&page_size=50`);
  tbody.innerHTML = "";
  if (!data.items.length) {
    renderEmptyRow(tbody, 4, "Không có sách chưa trả");
  }
  data.items.forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="p-2">${escapeHtml(r.full_name)}</td>
      <td class="p-2">${escapeHtml(r.class_name ?? "")}</td>
      <td class="p-2">${escapeHtml(r.book_title ?? "")}</td>
      <td class="p-2">${formatDateVN(r.borrow_date)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderReportsCharts(topBooksItems, unreturnedItems) {
  if (typeof Chart === "undefined") return;

  const topBooksCanvas = document.getElementById("topBooksChart");
  const statusCanvas = document.getElementById("borrowStatusChart");
  if (!topBooksCanvas || !statusCanvas) return;

  if (topBooksChart) topBooksChart.destroy();
  if (borrowStatusChart) borrowStatusChart.destroy();

  const labels = topBooksItems.slice(0, 8).map((it) => it.title);
  const counts = topBooksItems.slice(0, 8).map((it) => Number(it.borrow_count || 0));

  topBooksChart = new Chart(topBooksCanvas, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Lượt mượn",
          data: counts,
          backgroundColor: "rgba(37, 99, 235, 0.75)",
          borderColor: "rgba(37, 99, 235, 1)",
          borderWidth: 1,
          borderRadius: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
    },
  });

  const unreturnedCount = unreturnedItems.length;
  const returnedCount = Math.max(
    topBooksItems.reduce((sum, it) => sum + Number(it.borrow_count || 0), 0) - unreturnedCount,
    0
  );

  borrowStatusChart = new Chart(statusCanvas, {
    type: "doughnut",
    data: {
      labels: ["Đang mượn", "Đã trả"],
      datasets: [
        {
          data: [unreturnedCount, returnedCount],
          backgroundColor: ["rgba(245, 158, 11, 0.85)", "rgba(34, 197, 94, 0.8)"],
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom" },
      },
      cutout: "62%",
    },
  });
}

async function loadReportsDashboard() {
  const [topData, unreturnedData] = await Promise.all([
    api(`/top-books?limit=50`),
    api(`/unreturned?page=1&page_size=100`),
  ]);

  const topItems = topData.items ?? [];
  const unreturnedItems = unreturnedData.items ?? [];

  const totalBorrowCount = topItems.reduce((sum, it) => sum + Number(it.borrow_count || 0), 0);

  const totalBorrowEl = document.getElementById("reportTotalBorrowCount");
  const topBookEl = document.getElementById("reportTopBookCount");
  const unreturnedEl = document.getElementById("reportUnreturnedCount");
  if (totalBorrowEl) totalBorrowEl.textContent = String(totalBorrowCount);
  if (topBookEl) topBookEl.textContent = String(topItems.length);
  if (unreturnedEl) unreturnedEl.textContent = String(unreturnedItems.length);

  renderReportsCharts(topItems, unreturnedItems);
}

async function loadOverview() {
  const elGreeting = document.getElementById("overviewGreeting");
  const elBooks = document.getElementById("overviewTotalBooks");
  const elCopies = document.getElementById("overviewTotalCopies");
  const elReaders = document.getElementById("overviewTotalReaders");
  const elBorrowing = document.getElementById("overviewTotalBorrowing");

  const user = getUser();
  if (elGreeting && user) {
    const roleLabel = user.role === "ADMIN" ? "Quản trị viên" : "Thủ thư";
    elGreeting.textContent = `Xin chào, ${roleLabel}!`;
  }

  const data = await api(`/stats/overview`);
  if (elBooks) elBooks.textContent = String(data.total_books ?? 0);
  if (elCopies) elCopies.textContent = String(data.total_copies ?? 0);
  if (elReaders) elReaders.textContent = String(data.total_readers ?? 0);
  if (elBorrowing) elBorrowing.textContent = String(data.total_borrowing ?? 0);
}

async function loadBorrowCreateOptions() {
  const readerSel = document.getElementById("borrowReaderId");
  const copySel = document.getElementById("borrowBookCopyId");
  if (!readerSel || !copySel) return;

  const [readersData, copiesData] = await Promise.all([
    api(`/readers?page=1&page_size=50`),
    api(`/book-copies?page=1&page_size=80`),
  ]);

  readerSel.innerHTML = `<option value="">Chọn độc giả</option>`;
  readersData.items.forEach((r) => {
    readerSel.appendChild(new Option(`${r.id} - ${r.full_name}`, String(r.id)));
  });

  copySel.innerHTML = `<option value="">Chọn sách</option>`;
  copiesData.items
    .filter((c) => c.status === "AVAILABLE")
    .forEach((c) => {
      copySel.appendChild(new Option(`Bản sao #${c.id} (đầu sách #${c.book_title_id})`, String(c.id)));
    });
}

async function loadActiveBorrowsForReturn() {
  const sel = document.getElementById("returnBorrowId");
  if (!sel) return;
  const data = await api(`/borrows/active?page=1&page_size=100`);
  sel.innerHTML = `<option value="">Chọn phiếu đang mượn</option>`;
  data.items.forEach((b) => {
    const label = `#${b.id} - ${b.reader_name} - ${b.book_title} (copy ${b.book_copy_id}) - ${formatDateVN(b.borrow_date)}`;
    sel.appendChild(new Option(label, String(b.id)));
  });
}

async function loadBorrowRecords() {
  const tbody = document.getElementById("borrowRecordsTbody");
  if (!tbody) return;
  const data = await api(`/borrows?page=1&page_size=100`);
  tbody.innerHTML = "";
  if (!data.items.length) {
    renderEmptyRow(tbody, 8, "Chưa có phiếu mượn nào");
    return;
  }

  data.items.forEach((b) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="p-2">#${b.id}</td>
      <td class="p-2">${b.book_copy_id ?? ""}</td>
      <td class="p-2">${escapeHtml(b.book_title ?? "")}</td>
      <td class="p-2">${escapeHtml(b.reader_name ?? "")}</td>
      <td class="p-2">${escapeHtml(b.librarian_name ?? "")}</td>
      <td class="p-2">${formatDateVN(b.borrow_date)}</td>
      <td class="p-2">${formatDateVN(b.return_date)}</td>
      <td class="p-2">${translateStatusVN(b.status)}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function login() {
  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginError");
  hideMsg(errEl);
  try {
    const data = await api(`/login`, {
      method: "POST",
      body: { username, password },
    });
    // backend returns { token, user }
    setAuth(data.token, data.user);
    // Nếu trang hiện tại là trang login (không có navSection), điều hướng sang trang app.
    const navSection = document.getElementById("navSection");
    if (!navSection) {
      window.location.href = "/app";
      return;
    }

    refreshNavVisibility();
    const loginSection = document.getElementById("loginSection");
    if (loginSection) loginSection.classList.add("hidden");
    navSection.classList.remove("hidden");

    if (data.user.role === "ADMIN") {
      setView("staff");
      await loadStaff();
    } else {
      setView("categories");
      await loadCategoriesIntoSelect();
      await loadReaders().catch(() => {});
      await loadBookTitles().catch(() => {});
      await loadCopies().catch(() => {});
    }
  } catch (e) {
    showMsg(errEl, e.message || "Đăng nhập thất bại", true);
  }
}

async function deleteCategory(id) {
  const msgEl = document.getElementById("categoriesMsg");
  try {
    hideMsg(msgEl);
    await api(`/categories/${id}`, { method: "DELETE" });
    await loadCategoriesIntoSelect();
    showMsg(msgEl, "Xóa chuyên ngành thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Xóa chuyên ngành thất bại", true);
  }
}

async function updateCategory() {
  const id = parseInt(document.getElementById("catEditId").value, 10);
  const msgEl = document.getElementById("categoriesMsg");
  const editMsgEl = document.getElementById("catEditMsg");
  try {
    hideMsg(msgEl);
    hideMsg(editMsgEl);
    if (!Number.isFinite(id)) throw new Error("Mã chuyên ngành cần cập nhật");

    const name = document.getElementById("catEditName").value.trim();
    const description = document.getElementById("catEditDesc").value.trim();

    const body = {};
    if (name) body.name = name;
    if (description) body.description = description;

    if (Object.keys(body).length === 0)
      throw new Error("Vui lòng nhập ít nhất một trường để cập nhật");

    await api(`/categories/${id}`, { method: "PUT", body });
    const modal = document.getElementById("categoriesEditModal");
    if (modal) modal.classList.add("hidden");
    await loadCategoriesIntoSelect();
    showMsg(msgEl, "Cập nhật chuyên ngành thành công", false);
    showMsg(editMsgEl, "Cập nhật chuyên ngành thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(editMsgEl, e.message || "Thất bại", true);
  }
}

async function deleteReader(id) {
  const msgEl = document.getElementById("readersMsg");
  try {
    hideMsg(msgEl);
    await api(`/readers/${id}`, { method: "DELETE" });
    await loadReaders();
    showMsg(msgEl, "Xóa độc giả thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Xóa độc giả thất bại", true);
  }
}

async function updateReader() {
  const id = parseInt(document.getElementById("readerEditId").value, 10);
  const msgEl = document.getElementById("readersMsg");
  const editMsgEl = document.getElementById("readerEditMsg");
  try {
    hideMsg(msgEl);
    hideMsg(editMsgEl);
    if (!Number.isFinite(id)) throw new Error("Mã độc giả cần cập nhật");

    const full_name = document.getElementById("readerEditFullName").value.trim();
    const class_name = document.getElementById("readerEditClass").value.trim();
    const date_of_birth = document.getElementById("readerEditDob").value.trim();
    const gender = document.getElementById("readerEditGender").value.trim();

    const body = {};
    if (full_name) body.full_name = full_name;
    if (class_name) body.class_name = class_name;
    if (date_of_birth) body.date_of_birth = date_of_birth;
    if (gender) body.gender = gender;

    if (Object.keys(body).length === 0)
      throw new Error("Vui lòng nhập ít nhất một trường để cập nhật");

    await api(`/readers/${id}`, { method: "PUT", body });
    const modal = document.getElementById("readersEditModal");
    if (modal) modal.classList.add("hidden");
    await loadReaders();
    showMsg(msgEl, "Cập nhật độc giả thành công", false);
    showMsg(editMsgEl, "Cập nhật độc giả thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(editMsgEl, e.message || "Thất bại", true);
  }
}

async function deleteBookTitle(id) {
  const msgEl = document.getElementById("booksMsg");
  try {
    hideMsg(msgEl);
    await api(`/book-titles/${id}`, { method: "DELETE" });
    await loadBookTitles();
    showMsgAndFocus(msgEl, "Xóa đầu sách thành công", false);
  } catch (e) {
    showMsgAndFocus(msgEl, e.message || "Xóa đầu sách thất bại", true);
  }
}

async function updateBookTitle() {
  const id = parseInt(document.getElementById("btEditId").value, 10);
  const msgEl = document.getElementById("booksMsg");
  const editMsgEl = document.getElementById("btEditMsg");
  try {
    hideMsg(msgEl);
    hideMsg(editMsgEl);
    if (!Number.isFinite(id)) throw new Error("Mã đầu sách cần cập nhật");

    const title = document.getElementById("btEditTitle").value.trim();
    const publisher = document.getElementById("btEditPublisher").value.trim();
    const pagesRaw = document.getElementById("btEditPages").value.trim();
    const size = document.getElementById("btEditSize").value.trim();
    const author = document.getElementById("btEditAuthor").value.trim();
    const categoryRaw = document.getElementById("btEditCategoryId").value;

    const body = {};
    if (title) body.title = title;
    if (publisher) body.publisher = publisher;
    if (pagesRaw) {
      const pages = parseInt(pagesRaw, 10);
      if (!Number.isFinite(pages)) throw new Error("Số trang phải là số");
      body.pages = pages;
    }
    if (size) body.size = size;
    if (author) body.author = author;
    if (categoryRaw) {
      const category_id = parseInt(categoryRaw, 10);
      if (!Number.isFinite(category_id)) throw new Error("category_id phải là số");
      body.category_id = category_id;
    }

    if (Object.keys(body).length === 0)
      throw new Error("Vui lòng nhập ít nhất một trường để cập nhật");

    await api(`/book-titles/${id}`, { method: "PUT", body });
    const modal = document.getElementById("booksEditModal");
    if (modal) modal.classList.add("hidden");
    await loadBookTitles();
    await loadCategoriesIntoSelect();
    showMsg(msgEl, "Cập nhật đầu sách thành công", false);
    showMsg(editMsgEl, "Cập nhật đầu sách thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(editMsgEl, e.message || "Thất bại", true);
  }
}

async function createCategory() {
  const name = document.getElementById("catName").value.trim();
  const description = document.getElementById("catDesc").value.trim();
  const msgEl = document.getElementById("categoriesMsg");
  const createMsgEl = document.getElementById("catCreateMsg");
  try {
    hideMsg(msgEl);
    hideMsg(createMsgEl);
    await api(`/categories`, { method: "POST", body: { name, description: description || null } });
    document.getElementById("catName").value = "";
    document.getElementById("catDesc").value = "";
    const catCode = document.getElementById("catCode");
    if (catCode) catCode.value = "";
    const modal = document.getElementById("categoriesCreateModal");
    if (modal) modal.classList.add("hidden");
    await loadCategoriesIntoSelect();
    showMsg(msgEl, "Tạo chuyên ngành thành công", false);
    showMsg(createMsgEl, "Tạo chuyên ngành thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(createMsgEl, e.message || "Thất bại", true);
  }
}

async function createReader() {
  const msgEl = document.getElementById("readersMsg");
  const createMsgEl = document.getElementById("readerCreateMsg");
  try {
    hideMsg(msgEl);
    hideMsg(createMsgEl);
    const reader_id = parseInt(document.getElementById("readerId").value, 10);
    const full_name = document.getElementById("readerFullName").value.trim();
    const class_name = document.getElementById("readerClass").value.trim();
    const date_of_birth = document.getElementById("readerDob").value.trim() || null;
    const gender = document.getElementById("readerGender").value.trim() || null;
    if (!Number.isFinite(reader_id)) throw new Error("reader_id is required");
    if (!full_name) throw new Error("full_name is required");
    if (!class_name) throw new Error("class_name is required");

    await api(`/readers`, {
      method: "POST",
      body: {
        id: reader_id,
        full_name,
        class_name,
        date_of_birth,
        gender,
      },
    });
    const modal = document.getElementById("readersCreateModal");
    if (modal) modal.classList.add("hidden");
    document.getElementById("readerId").value = "";
    document.getElementById("readerFullName").value = "";
    document.getElementById("readerClass").value = "";
    document.getElementById("readerDob").value = "";
    document.getElementById("readerGender").value = "";
    await loadReaders();
    showMsg(msgEl, "Tạo độc giả thành công", false);
    showMsg(createMsgEl, "Tạo độc giả thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(createMsgEl, e.message || "Thất bại", true);
  }
}

async function createBookTitle() {
  const msgEl = document.getElementById("booksMsg");
  const createMsgEl = document.getElementById("btCreateMsg");
  try {
    hideMsg(msgEl);
    hideMsg(createMsgEl);
    const title = document.getElementById("btTitle").value.trim();
    const publisher = document.getElementById("btPublisher").value.trim() || null;
    const pages = document.getElementById("btPages").value.trim();
    const size = document.getElementById("btSize").value.trim() || null;
    const author = document.getElementById("btAuthor").value.trim() || null;
    const category_id = document.getElementById("btCategoryId").value;
    if (!title) throw new Error("Tên đầu sách là bắt buộc");
    if (!category_id) throw new Error("Chuyên ngành là bắt buộc");

    await api(`/book-titles`, {
      method: "POST",
      body: {
        title,
        publisher,
        pages: pages ? parseInt(pages, 10) : null,
        size,
        author,
        category_id: parseInt(category_id, 10),
      },
    });
    const modal = document.getElementById("booksCreateModal");
    if (modal) modal.classList.add("hidden");
    const idField = document.getElementById("btBookId");
    if (idField) idField.value = "";
    document.getElementById("btTitle").value = "";
    document.getElementById("btAuthor").value = "";
    document.getElementById("btPublisher").value = "";
    document.getElementById("btPages").value = "";
    document.getElementById("btSize").value = "";
    await loadBookTitles();
    showMsg(msgEl, "Tạo đầu sách thành công", false);
    showMsg(createMsgEl, "Tạo đầu sách thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(createMsgEl, e.message || "Thất bại", true);
  }
}

async function addCopies() {
  const msgEl = document.getElementById("copiesMsg");
  const createMsgEl = document.getElementById("copyCreateMsg");
  try {
    hideMsg(msgEl);
    hideMsg(createMsgEl);
    const book_title_id = parseInt(document.getElementById("copyBookTitleId").value, 10);
    const quantity = parseInt(document.getElementById("copyQuantity").value, 10);
    const status = document.getElementById("copyStatus").value;
    const import_date = document.getElementById("copyImportDate").value.trim() || null;
    if (!Number.isFinite(book_title_id)) throw new Error("book_title_id is required");
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("quantity must be > 0");

    await api(`/book-copies`, {
      method: "POST",
      body: {
        book_title_id,
        quantity,
        status,
        import_date,
      },
    });
    document.getElementById("copyQuantity").value = "1";
    document.getElementById("copyImportDate").value = "";
    const modal = document.getElementById("copiesCreateModal");
    if (modal) modal.classList.add("hidden");
    await loadCopies();
    showMsg(msgEl, "Thêm bản sao thành công", false);
    showMsg(createMsgEl, "Thêm bản sao thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(createMsgEl, e.message || "Thất bại", true);
  }
}

async function deleteCopy(id) {
  const msgEl = document.getElementById("copiesMsg");
  try {
    hideMsg(msgEl);
    await api(`/book-copies/${id}`, { method: "DELETE" });
    await loadCopies();
    showMsg(msgEl, "Xóa bản sao thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Xóa bản sao thất bại", true);
  }
}

async function updateCopy() {
  const id = parseInt(document.getElementById("copyEditId").value, 10);
  const msgEl = document.getElementById("copiesMsg");
  const editMsgEl = document.getElementById("copyEditMsg");
  try {
    hideMsg(msgEl);
    hideMsg(editMsgEl);
    if (!Number.isFinite(id)) throw new Error("Mã bản sao cần cập nhật");

    const status = document.getElementById("copyEditStatus").value;
    const import_date = document.getElementById("copyEditImportDate").value.trim();

    const body = {};
    if (status) body.status = status;
    if (import_date) body.import_date = import_date;

    if (Object.keys(body).length === 0)
      throw new Error("Vui lòng nhập ít nhất một trường để cập nhật");

    await api(`/book-copies/${id}`, { method: "PUT", body });
    const modal = document.getElementById("copiesEditModal");
    if (modal) modal.classList.add("hidden");
    await loadCopies();
    showMsg(msgEl, "Cập nhật bản sao thành công", false);
    showMsg(editMsgEl, "Cập nhật bản sao thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(editMsgEl, e.message || "Thất bại", true);
  }
}

async function borrowBook() {
  const msgEl = document.getElementById("borrowMsg");
  const createMsgEl = document.getElementById("borrowCreateMsg");
  try {
    hideMsg(msgEl);
    hideMsg(createMsgEl);
    const reader_id = parseInt(document.getElementById("borrowReaderId").value, 10);
    const book_copy_id = parseInt(document.getElementById("borrowBookCopyId").value, 10);
    const user = getUser();
    const librarian_id = user?.id;
    if (!Number.isFinite(reader_id) || !Number.isFinite(book_copy_id)) {
      throw new Error("Vui lòng chọn sách và độc giả");
    }
    if (!Number.isFinite(librarian_id)) throw new Error("Không xác định được thủ thư đăng nhập");

    await api(`/borrow`, {
      method: "POST",
      body: { reader_id, book_copy_id, librarian_id },
    });
    const modal = document.getElementById("borrowCreateModal");
    if (modal) modal.classList.add("hidden");
    showMsg(msgEl, "Mượn sách thành công", false);
    showMsg(createMsgEl, "Tạo phiếu mượn thành công", false);
    // refresh copies after borrow
    await loadCopies();
    await loadBorrowCreateOptions().catch(() => {});
    await loadActiveBorrowsForReturn().catch(() => {});
    await loadBorrowRecords().catch(() => {});
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(createMsgEl, e.message || "Thất bại", true);
  }
}

async function returnBook() {
  const msgEl = document.getElementById("returnMsg");
  try {
    hideMsg(msgEl);
    const borrow_id = parseInt(document.getElementById("returnBorrowId").value, 10);
    if (!Number.isFinite(borrow_id)) throw new Error("Vui lòng chọn mã phiếu mượn");
    await api(`/return`, { method: "POST", body: { borrow_id } });
    showMsg(msgEl, "Trả sách thành công", false);
    await loadCopies();
    await loadActiveBorrowsForReturn().catch(() => {});
    await loadBorrowRecords().catch(() => {});
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
  }
}

async function loadStaff() {
  const tbody = document.getElementById("staffTbody");
  const msgEl = document.getElementById("staffMsg");
  hideMsg(msgEl);
  const data = await api(`/users?page=1&page_size=100`);
  tbody.innerHTML = "";
  if (!data.items.length) {
    renderEmptyRow(tbody, 5, "Chưa có người dùng nào");
  }
  data.items.forEach((u) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="p-2">${u.id}</td>
      <td class="p-2">${escapeHtml(u.username)}</td>
      <td class="p-2">${u.role}</td>
      <td class="p-2">${escapeHtml(u.fullName ?? "")}</td>
      <td class="p-2">
        <button class="text-blue-700 hover:underline text-sm mr-2" data-edit-staff="${u.id}">Sửa</button>
        <button class="text-blue-700 hover:underline text-sm" data-del-staff="${u.id}">Xóa</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-staff]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        hideMsg(msgEl);
        const id = btn.getAttribute("data-del-staff");
        await api(`/users/${id}`, { method: "DELETE" });
        await loadStaff();
      } catch (e) {
        showMsg(msgEl, e.message || "Thất bại", true);
        return;
      }
    });
  });

  tbody.querySelectorAll("[data-edit-staff]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modal = document.getElementById("staffEditModal");
      if (modal) modal.classList.remove("hidden");
      const id = btn.getAttribute("data-edit-staff");
      const row = btn.closest("tr");
      if (!row) return;
      document.getElementById("staffEditId").value = id;
      document.getElementById("staffEditUsername").value = row.children[1]?.textContent ?? "";
      // password stays empty on edit
      document.getElementById("staffEditFullName").value = row.children[3]?.textContent ?? "";
      document.getElementById("staffEditRole").value = row.children[2]?.textContent ?? "";
    });
  });
}

async function createStaff() {
  const msgEl = document.getElementById("staffMsg");
  const createMsgEl = document.getElementById("staffCreateMsg");
  try {
    hideMsg(msgEl);
    hideMsg(createMsgEl);
    const username = document.getElementById("staffUsername").value.trim();
    const password = document.getElementById("staffPassword").value;
    const role = document.getElementById("staffRole").value;
    const fullName = document.getElementById("staffFullName").value.trim();
    await api(`/users`, {
      method: "POST",
      body: { username, password, role, fullName },
    });
    const modal = document.getElementById("staffCreateModal");
    if (modal) modal.classList.add("hidden");
    document.getElementById("staffUsername").value = "";
    document.getElementById("staffPassword").value = "";
    document.getElementById("staffRole").value = "ADMIN";
    document.getElementById("staffFullName").value = "";
    await loadStaff();
    showMsg(msgEl, "Tạo nhân viên thành công", false);
    showMsg(createMsgEl, "Tạo người dùng thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(createMsgEl, e.message || "Thất bại", true);
  }
}

async function updateStaff() {
  const id = parseInt(document.getElementById("staffEditId").value, 10);
  const msgEl = document.getElementById("staffMsg");
  const editMsgEl = document.getElementById("staffEditMsg");
  try {
    hideMsg(msgEl);
    hideMsg(editMsgEl);
    if (!Number.isFinite(id)) throw new Error("Mã nhân viên cần cập nhật");

    const username = document.getElementById("staffEditUsername").value.trim();
    const fullName = document.getElementById("staffEditFullName").value.trim();
    const password = document.getElementById("staffEditPassword").value;
    const role = document.getElementById("staffEditRole").value;

    const body = {};
    if (username) body.username = username;
    if (fullName) body.fullName = fullName;
    if (password && password.trim()) body.password = password;
    if (role) body.role = role;

    if (Object.keys(body).length === 0)
      throw new Error("Vui lòng nhập ít nhất một trường để cập nhật");

    await api(`/users/${id}`, { method: "PUT", body });
    const modal = document.getElementById("staffEditModal");
    if (modal) modal.classList.add("hidden");
    await loadStaff();
    showMsg(msgEl, "Cập nhật nhân viên thành công", false);
    showMsg(editMsgEl, "Cập nhật nhân viên thành công", false);
  } catch (e) {
    showMsg(msgEl, e.message || "Thất bại", true);
    showMsg(editMsgEl, e.message || "Thất bại", true);
  }
}

function attachHandlers() {
  const bind = (id, event, handler) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(event, handler);
  };

  bind("loginBtn", "click", login);
  bind("logoutBtn", "click", () => {
    clearAuth();
    window.location.href = "/login";
  });

  bind("refreshCategoriesBtn", "click", loadCategoriesIntoSelect);
  bind("toggleCategoriesFormBtn", "click", () => {
    const modal = document.getElementById("categoriesCreateModal");
    if (modal) modal.classList.remove("hidden");
    hideMsg(document.getElementById("catCreateMsg"));
  });
  bind("closeCategoriesModalBtn", "click", () => {
    const modal = document.getElementById("categoriesCreateModal");
    if (modal) modal.classList.add("hidden");
  });
  const categoriesModal = document.getElementById("categoriesCreateModal");
  if (categoriesModal) {
    categoriesModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        categoriesModal.classList.add("hidden");
      }
    });
  }
  bind("catCreateBtn", "click", createCategory);
  bind("catUpdateBtn", "click", updateCategory);
  bind("closeCategoriesEditModalBtn", "click", () => {
    const modal = document.getElementById("categoriesEditModal");
    if (modal) modal.classList.add("hidden");
  });
  const categoriesEditModal = document.getElementById("categoriesEditModal");
  if (categoriesEditModal) {
    categoriesEditModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        categoriesEditModal.classList.add("hidden");
      }
    });
  }

  bind("refreshReadersBtn", "click", loadReaders);
  const readerSearchInput = document.getElementById("readerSearch");
  if (readerSearchInput) {
    const onTypeSearchReaders = debounce(() => {
      loadReaders().catch(() => {});
    }, 250);
    readerSearchInput.addEventListener("input", onTypeSearchReaders);
  }
  bind("toggleReadersFormBtn", "click", () => {
    const modal = document.getElementById("readersCreateModal");
    if (modal) modal.classList.remove("hidden");
    hideMsg(document.getElementById("readerCreateMsg"));
  });
  bind("closeReadersModalBtn", "click", () => {
    const modal = document.getElementById("readersCreateModal");
    if (modal) modal.classList.add("hidden");
  });
  const readersModal = document.getElementById("readersCreateModal");
  if (readersModal) {
    readersModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        readersModal.classList.add("hidden");
      }
    });
  }
  bind("readerCreateBtn", "click", createReader);
  bind("readerUpdateBtn", "click", updateReader);
  bind("closeReadersEditModalBtn", "click", () => {
    const modal = document.getElementById("readersEditModal");
    if (modal) modal.classList.add("hidden");
  });
  const readersEditModal = document.getElementById("readersEditModal");
  if (readersEditModal) {
    readersEditModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        readersEditModal.classList.add("hidden");
      }
    });
  }

  bind("refreshBookTitlesBtn", "click", loadBookTitles);
  const btSearchInput = document.getElementById("btSearch");
  if (btSearchInput) {
    const onTypeSearchBooks = debounce(() => {
      loadBookTitles().catch(() => {});
    }, 250);
    btSearchInput.addEventListener("input", onTypeSearchBooks);
  }
  bind("toggleBooksFormBtn", "click", () => togglePanel("booksCreateModal"));
  bind("toggleBooksFormBtn", "click", () => hideMsg(document.getElementById("btCreateMsg")));
  bind("closeBooksModalBtn", "click", () => {
    const modal = document.getElementById("booksCreateModal");
    if (modal) modal.classList.add("hidden");
  });
  const booksModal = document.getElementById("booksCreateModal");
  if (booksModal) {
    booksModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        booksModal.classList.add("hidden");
      }
    });
  }
  bind("btCreateBtn", "click", createBookTitle);
  bind("btUpdateBtn", "click", updateBookTitle);
  bind("closeBooksEditModalBtn", "click", () => {
    const modal = document.getElementById("booksEditModal");
    if (modal) modal.classList.add("hidden");
  });
  const booksEditModal = document.getElementById("booksEditModal");
  if (booksEditModal) {
    booksEditModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        booksEditModal.classList.add("hidden");
      }
    });
  }

  bind("refreshCopiesBtn", "click", loadCopies);
  bind("toggleCopiesFormBtn", "click", () => {
    const modal = document.getElementById("copiesCreateModal");
    if (modal) modal.classList.remove("hidden");
    const today = new Date().toISOString().slice(0, 10);
    const importDate = document.getElementById("copyImportDate");
    if (importDate && !importDate.value) importDate.value = today;
    hideMsg(document.getElementById("copyCreateMsg"));
  });
  bind("closeCopiesModalBtn", "click", () => {
    const modal = document.getElementById("copiesCreateModal");
    if (modal) modal.classList.add("hidden");
  });
  const copiesModal = document.getElementById("copiesCreateModal");
  if (copiesModal) {
    copiesModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        copiesModal.classList.add("hidden");
      }
    });
  }
  bind("copyAddBtn", "click", addCopies);
  bind("copyUpdateBtn", "click", updateCopy);
  bind("closeCopiesEditModalBtn", "click", () => {
    const modal = document.getElementById("copiesEditModal");
    if (modal) modal.classList.add("hidden");
  });
  const copiesEditModal = document.getElementById("copiesEditModal");
  if (copiesEditModal) {
    copiesEditModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        copiesEditModal.classList.add("hidden");
      }
    });
  }

  bind("toggleBorrowFormBtn", "click", async () => {
    const modal = document.getElementById("borrowCreateModal");
    if (modal) modal.classList.remove("hidden");
    hideMsg(document.getElementById("borrowCreateMsg"));
    await loadBorrowCreateOptions().catch(() => {});
    await loadActiveBorrowsForReturn().catch(() => {});
  });
  bind("closeBorrowModalBtn", "click", () => {
    const modal = document.getElementById("borrowCreateModal");
    if (modal) modal.classList.add("hidden");
  });
  const borrowModal = document.getElementById("borrowCreateModal");
  if (borrowModal) {
    borrowModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        borrowModal.classList.add("hidden");
      }
    });
  }
  bind("borrowBtn", "click", borrowBook);
  bind("returnBtn", "click", returnBook);

  bind("topBooksBtn", "click", loadReportsTopBooks);
  bind("unreturnedBtn", "click", loadReportsUnreturned);

  bind("refreshStaffBtn", "click", loadStaff);
  bind("toggleStaffFormBtn", "click", () => {
    const modal = document.getElementById("staffCreateModal");
    if (modal) modal.classList.remove("hidden");
    hideMsg(document.getElementById("staffCreateMsg"));
  });
  bind("closeStaffModalBtn", "click", () => {
    const modal = document.getElementById("staffCreateModal");
    if (modal) modal.classList.add("hidden");
  });
  const staffModal = document.getElementById("staffCreateModal");
  if (staffModal) {
    staffModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        staffModal.classList.add("hidden");
      }
    });
  }
  bind("staffCreateBtn", "click", createStaff);
  bind("staffUpdateBtn", "click", updateStaff);
  bind("closeStaffEditModalBtn", "click", () => {
    const modal = document.getElementById("staffEditModal");
    if (modal) modal.classList.add("hidden");
  });
  const staffEditModal = document.getElementById("staffEditModal");
  if (staffEditModal) {
    staffEditModal.addEventListener("click", (e) => {
      if (e.target && e.target.classList.contains("lm-modal-backdrop")) {
        staffEditModal.classList.add("hidden");
      }
    });
  }

}

function hydrateLoggedInUI() {
  const user = getUser();
  const page = getCurrentPage();
  if (page === "login") {
    if (user) window.location.href = "/app";
    return;
  }

  if (!user) {
    window.location.href = "/login";
    return;
  }

  refreshNavVisibility();
  setActiveNav(page);
  updateBorrowLibrarianId();

  // Guard: ADMIN không được ở các trang nghiệp vụ thủ thư.
  const adminOnlyAllowedPages = new Set(["overview", "staff"]);
  if (user.role === "ADMIN" && !adminOnlyAllowedPages.has(page)) {
    window.location.href = "/app/overview";
    return;
  }

  if (page === "overview") {
    loadOverview().catch(() => {});
  } else if (page === "categories") {
    loadCategoriesIntoSelect().catch(() => {});
  } else if (page === "readers") {
    loadReaders().catch(() => {});
  } else if (page === "books") {
    loadCategoriesIntoSelect().catch(() => {});
    loadBookTitles().catch(() => {});
  } else if (page === "copies") {
    loadBookTitlesIntoCopiesSelect().catch(() => {});
    loadCopies().catch(() => {});
  } else if (page === "borrow") {
    // Borrow page is action-based; no initial API list yet.
    loadActiveBorrowsForReturn().catch(() => {});
    loadBorrowRecords().catch(() => {});
  } else if (page === "reports") {
    loadReportsTopBooks().catch(() => {});
    loadReportsUnreturned().catch(() => {});
    loadReportsDashboard().catch(() => {});
  } else if (page === "staff") {
    if (user.role !== "ADMIN") {
      window.location.href = "/app/overview";
      return;
    }
    loadStaff().catch(() => {});
  }
}

function updateBorrowLibrarianId() {
  const user = getUser();
  if (!user) return;
  const el = document.getElementById("borrowLibrarianId");
  if (el) el.value = String(user.id);
}

// Boot
attachHandlers();
hydrateLoggedInUI();
updateBorrowLibrarianId();

