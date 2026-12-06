/* =========================================================
   Personal Vault - script.js
   Stores personal info in browser localStorage.
   ========================================================= */

const STORAGE_KEY = "personal_vault_items";
const THEME_KEY = "personal_vault_theme";

// State
let items = [];
let currentFilter = "all";
let searchQuery = "";
let editingId = null;
let viewingId = null;

// ---------- DOM refs ----------
const grid           = document.getElementById("itemsGrid");
const emptyState     = document.getElementById("emptyState");
const searchInput    = document.getElementById("searchInput");
const addNewBtn      = document.getElementById("addNewBtn");
const navItems       = document.querySelectorAll(".nav-item");
const statTotal      = document.getElementById("statTotal");
const statUpdated    = document.getElementById("statUpdated");
const statSize       = document.getElementById("statSize");
const exportBtn      = document.getElementById("exportBtn");
const importBtn      = document.getElementById("importBtn");
const importFile     = document.getElementById("importFile");
const toast          = document.getElementById("toast");
const securityNotice = document.getElementById("securityNotice");
const noticeClose    = document.getElementById("noticeClose");
const themeToggle    = document.getElementById("themeToggle");

// Modal refs
const modalOverlay   = document.getElementById("modalOverlay");
const modalTitle     = document.getElementById("modalTitle");
const modalClose     = document.getElementById("modalClose");
const cancelBtn      = document.getElementById("cancelBtn");
const infoForm       = document.getElementById("infoForm");
const itemIdInput    = document.getElementById("itemId");
const itemTitle      = document.getElementById("itemTitle");
const itemCategory   = document.getElementById("itemCategory");
const itemValue      = document.getElementById("itemValue");
const itemNotes      = document.getElementById("itemNotes");

// View modal refs
const viewOverlay    = document.getElementById("viewModalOverlay");
const viewTitle      = document.getElementById("viewTitle");
const viewBody       = document.getElementById("viewBody");
const viewClose      = document.getElementById("viewClose");
const viewEdit       = document.getElementById("viewEdit");
const viewDelete     = document.getElementById("viewDelete");

// ---------- Utility ----------
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatDate(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return diffMin + " min ago";
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr + " hr ago";
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return diffDay + " day" + (diffDay > 1 ? "s" : "") + " ago";
  return d.toLocaleDateString();
}

function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toast.hidden = true; }, 2400);
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------- Persistence ----------
function loadItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    items = raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Failed to load items:", e);
    items = [];
  }
}

function saveItems() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  updateStats();
}

// ---------- Render ----------
function getFilteredItems() {
  return items
    .filter(it => currentFilter === "all" || it.category === currentFilter)
    .filter(it => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        (it.title || "").toLowerCase().includes(q) ||
        (it.value || "").toLowerCase().includes(q) ||
        (it.notes || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

function renderItems() {
  const filtered = getFilteredItems();

  if (filtered.length === 0) {
    grid.innerHTML = "";
    emptyState.hidden = false;
    if (items.length > 0 && (currentFilter !== "all" || searchQuery)) {
      emptyState.querySelector("h2").textContent = "No matches found";
      emptyState.querySelector("p").textContent = "Try a different category or search term.";
    } else {
      emptyState.querySelector("h2").textContent = "No items yet";
      emptyState.querySelector("p").textContent = 'Click "Add New" to store your first piece of information.';
    }
    return;
  }

  emptyState.hidden = true;

  grid.innerHTML = filtered.map(it => `
    <div class="item-card" data-id="${it.id}">
      <span class="item-cat-badge cat-${it.category}">${capitalize(it.category)}</span>
      <div class="item-title">${escapeHtml(it.title)}</div>
      ${it.value ? `<div class="item-value">${escapeHtml(it.value)}</div>` : ""}
      <div class="item-meta">Updated ${formatDate(it.updatedAt)}</div>
    </div>
  `).join("");

  // Attach click handlers
  grid.querySelectorAll(".item-card").forEach(card => {
    card.addEventListener("click", () => openView(card.dataset.id));
  });
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function updateCounts() {
  const counts = { all: items.length, personal: 0, contact: 0, address: 0, financial: 0, notes: 0, other: 0 };
  items.forEach(it => {
    if (counts[it.category] !== undefined) counts[it.category]++;
  });
  Object.keys(counts).forEach(key => {
    const el = document.getElementById("count-" + key);
    if (el) el.textContent = counts[key];
  });
}

function updateStats() {
  statTotal.textContent = items.length;
  if (items.length === 0) {
    statUpdated.textContent = "—";
  } else {
    const latest = Math.max(...items.map(it => it.updatedAt || 0));
    statUpdated.textContent = formatDate(latest);
  }
  const raw = localStorage.getItem(STORAGE_KEY) || "";
  const bytes = new Blob([raw]).size;
  if (bytes < 1024) statSize.textContent = bytes + " B";
  else statSize.textContent = (bytes / 1024).toFixed(1) + " KB";
}

function render() {
  renderItems();
  updateCounts();
  updateStats();
}

// ---------- Add / Edit modal ----------
function openAddModal() {
  editingId = null;
  modalTitle.textContent = "Add New Information";
  infoForm.reset();
  itemIdInput.value = "";
  itemCategory.value = "personal";
  modalOverlay.hidden = false;
  setTimeout(() => itemTitle.focus(), 50);
}

function openEditModal(id) {
  const it = items.find(x => x.id === id);
  if (!it) return;
  editingId = id;
  modalTitle.textContent = "Edit Information";
  itemIdInput.value = it.id;
  itemTitle.value = it.title || "";
  itemCategory.value = it.category || "personal";
  itemValue.value = it.value || "";
  itemNotes.value = it.notes || "";
  modalOverlay.hidden = false;
  setTimeout(() => itemTitle.focus(), 50);
}

function closeModal() {
  modalOverlay.hidden = true;
  editingId = null;
  infoForm.reset();
}

function handleSubmit(e) {
  e.preventDefault();
  const title = itemTitle.value.trim();
  if (!title) {
    showToast("Title is required");
    return;
  }
  const now = Date.now();
  if (editingId) {
    const it = items.find(x => x.id === editingId);
    if (it) {
      it.title    = title;
      it.category = itemCategory.value;
      it.value    = itemValue.value.trim();
      it.notes    = itemNotes.value.trim();
      it.updatedAt = now;
      showToast("Item updated");
    }
  } else {
    items.push({
      id: uid(),
      title: title,
      category: itemCategory.value,
      value: itemValue.value.trim(),
      notes: itemNotes.value.trim(),
      createdAt: now,
      updatedAt: now
    });
    showToast("Item added");
  }
  saveItems();
  render();
  closeModal();
}

// ---------- View modal ----------
function openView(id) {
  const it = items.find(x => x.id === id);
  if (!it) return;
  viewingId = id;
  viewTitle.textContent = it.title;
  viewBody.innerHTML = `
    <div class="view-field">
      <div class="view-field-label">Category</div>
      <div class="view-field-value">
        <span class="item-cat-badge cat-${it.category}">${capitalize(it.category)}</span>
      </div>
    </div>
    ${it.value ? `
      <div class="view-field">
        <div class="view-field-label">Value</div>
        <div class="view-field-value">${escapeHtml(it.value)}</div>
      </div>` : ""}
    ${it.notes ? `
      <div class="view-field">
        <div class="view-field-label">Notes</div>
        <div class="view-field-value">${escapeHtml(it.notes)}</div>
      </div>` : ""}
    <div class="view-field">
      <div class="view-field-label">Created</div>
      <div class="view-field-value">${new Date(it.createdAt).toLocaleString()}</div>
    </div>
    <div class="view-field">
      <div class="view-field-label">Last Updated</div>
      <div class="view-field-value">${new Date(it.updatedAt).toLocaleString()}</div>
    </div>
  `;
  viewOverlay.hidden = false;
}

function closeView() {
  viewOverlay.hidden = true;
  viewingId = null;
}

function deleteFromView() {
  if (!viewingId) return;
  if (!confirm("Delete this item permanently?")) return;
  items = items.filter(x => x.id !== viewingId);
  saveItems();
  render();
  closeView();
  showToast("Item deleted");
}

function editFromView() {
  if (!viewingId) return;
  const id = viewingId;
  closeView();
  openEditModal(id);
}

// ---------- Export / Import ----------
function exportData() {
  if (items.length === 0) {
    showToast("Nothing to export");
    return;
  }
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "personal-vault-backup-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Backup exported");
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      if (!Array.isArray(imported)) throw new Error("Invalid format");
      if (!confirm("Import will merge " + imported.length + " item(s) with your current data. Continue?")) return;
      imported.forEach(it => {
        if (!it.id) it.id = uid();
        if (!it.createdAt) it.createdAt = Date.now();
        if (!it.updatedAt) it.updatedAt = Date.now();
        if (!it.category) it.category = "other";
      });
      // Merge: skip duplicates by id
      const existingIds = new Set(items.map(x => x.id));
      const newOnes = imported.filter(x => !existingIds.has(x.id));
      items = items.concat(newOnes);
      saveItems();
      render();
      showToast(newOnes.length + " item(s) imported");
    } catch (err) {
      alert("Import failed: " + err.message);
    }
  };
  reader.readAsText(file);
}

// ---------- Event listeners ----------
addNewBtn.addEventListener("click", openAddModal);
modalClose.addEventListener("click", closeModal);
cancelBtn.addEventListener("click", closeModal);
infoForm.addEventListener("submit", handleSubmit);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

viewClose.addEventListener("click", closeView);
viewEdit.addEventListener("click", editFromView);
viewDelete.addEventListener("click", deleteFromView);
viewOverlay.addEventListener("click", (e) => {
  if (e.target === viewOverlay) closeView();
});

navItems.forEach(btn => {
  btn.addEventListener("click", () => {
    navItems.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderItems();
  });
});

searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  renderItems();
});

exportBtn.addEventListener("click", exportData);
importBtn.addEventListener("click", () => importFile.click());
importFile.addEventListener("change", (e) => {
  if (e.target.files[0]) importData(e.target.files[0]);
  e.target.value = ""; // allow re-importing same file
});

noticeClose.addEventListener("click", () => {
  securityNotice.style.display = "none";
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!modalOverlay.hidden) closeModal();
    if (!viewOverlay.hidden) closeView();
  }
});

// ---------- Seed sample data on first run ----------
function seedSampleIfEmpty() {
  if (items.length === 0) {
    const now = Date.now();
    items = [
      {
        id: uid(),
        title: "Passport Number",
        category: "personal",
        value: "A1234567B",
        notes: "Expires 2031-08-15",
        createdAt: now,
        updatedAt: now
      },
      {
        id: uid(),
        title: "Personal Email",
        category: "contact",
        value: "jane.doe@example.com",
        notes: "",
        createdAt: now,
        updatedAt: now
      },
      {
        id: uid(),
        title: "Home Address",
        category: "address",
        value: "42 Maple Street, Springfield",
        notes: "Delivery preference: leave at door",
        createdAt: now,
        updatedAt: now
      }
    ];
    saveItems();
  }
}

// ---------- Theme ----------
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  applyTheme(next);
  showToast(next === "dark" ? "Dark mode" : "Light mode");
}

themeToggle.addEventListener("click", toggleTheme);

// Sync theme if system preference changes and user hasn't picked manually
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!localStorage.getItem(THEME_KEY)) {
    document.documentElement.setAttribute("data-theme", e.matches ? "dark" : "light");
  }
});

// ---------- Init ----------
loadItems();
seedSampleIfEmpty();
render()
