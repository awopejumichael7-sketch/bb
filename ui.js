export function showToast(message, type = "ok") {
  let wrap = document.getElementById("toastWrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "toastWrap"; wrap.className = "toast-wrap";
    document.body.appendChild(wrap);
  }
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.textContent = message;
  wrap.appendChild(t);
  setTimeout(() => t.remove(), 4200);
}

export function wireInstallPrompt(btn) {
  if (!btn) return;
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btn.classList.remove("hidden");
  });
  btn.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    btn.classList.add("hidden");
  });
  window.addEventListener("appinstalled", () => btn.classList.add("hidden"));
}

export function openModal(id) { document.getElementById(id).classList.add("open"); }
export function closeModal(id) { document.getElementById(id).classList.remove("open"); }

export function toggleSidebar() {
  document.querySelector(".sidebar")?.classList.toggle("open");
}

export function fmtDate(ts) {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (isNaN(d)) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function initTheme() {
  const saved = localStorage.getItem("gwa_theme") || "light";
  document.body.classList.toggle("dark", saved === "dark");
  return saved;
}

export function toggleTheme() {
  const isDark = document.body.classList.toggle("dark");
  localStorage.setItem("gwa_theme", isDark ? "dark" : "light");
  return isDark ? "dark" : "light";
}

/** Builds the standard sidebar nav for a role. */
export function renderSidebar(active, role, links) {
  const el = document.querySelector(".sidebar nav");
  if (!el) return;
  el.innerHTML = links.map(l => `
    <a href="${l.href}" class="${l.key === active ? "active" : ""}" data-key="${l.key}">
      <i class="fa-solid ${l.icon}"></i> ${l.label}
    </a>`).join("");
}
