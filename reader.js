import { requireRole } from "./auth.js";
import { dsGet, dsList } from "./datastore.js";
import { showToast, initTheme, toggleTheme } from "./ui.js";

const sess = requireRole("student") || requireRole("teacher");
const params = new URLSearchParams(location.search);
const bookId = params.get("id");
let fontSize = Number(localStorage.getItem("gwa_reader_font") || 18);
let lineHigh = localStorage.getItem("gwa_reader_line") !== "compact";
document.documentElement.style.setProperty("--reader-font-size", fontSize + "px");
document.documentElement.style.setProperty("--reader-line-height", lineHigh ? "1.8" : "1.4");
initTheme();

const bookContent = document.getElementById("bookContent");
const tocList = document.getElementById("tocList");

async function load() {
  const book = await dsGet("ebooks", bookId);
  if (!book) { bookContent.innerHTML = `<p class="muted">This ebook could not be found.</p>`; return; }
  document.getElementById("bookTitle").textContent = book.title;

  const chapters = Array.isArray(book.content) ? book.content : [
    { heading: "Content", body: "This ebook's file has not been converted to readable text yet. Once the administrator or teacher uploads the source file, it will render here with full reader controls." }
  ];

  bookContent.innerHTML = chapters.map((ch, i) => `
    <section id="ch-${i}">
      <h2>${ch.heading}</h2>
      <p data-orig="${escapeAttr(ch.body)}">${ch.body}</p>
    </section>`).join("");

  tocList.innerHTML = chapters.map((ch, i) => `<a href="#ch-${i}" data-i="${i}">${ch.heading}</a>`).join("");

  restoreProgress();
  wireScrollSpy(chapters.length);
  wireHighlighting();
}
load();

function escapeAttr(s) { return (s || "").replace(/"/g, "&quot;"); }

/* ---------------- TOC toggling ---------------- */
document.getElementById("tocBtn").onclick = () => document.getElementById("tocPanel").classList.add("open");
document.getElementById("closeToc").onclick = () => document.getElementById("tocPanel").classList.remove("open");

/* ---------------- Font size / line spacing ---------------- */
document.getElementById("fontPlus").onclick = () => setFont(fontSize + 1);
document.getElementById("fontMinus").onclick = () => setFont(fontSize - 1);
function setFont(v) {
  fontSize = Math.max(14, Math.min(28, v));
  document.documentElement.style.setProperty("--reader-font-size", fontSize + "px");
  localStorage.setItem("gwa_reader_font", fontSize);
}
document.getElementById("lineSpacing").onclick = () => {
  lineHigh = !lineHigh;
  document.documentElement.style.setProperty("--reader-line-height", lineHigh ? "1.8" : "1.4");
  localStorage.setItem("gwa_reader_line", lineHigh ? "roomy" : "compact");
};

/* ---------------- Dark / light ---------------- */
document.getElementById("themeToggle").onclick = () => toggleTheme();

/* ---------------- Bookmarks + auto-save progress ---------------- */
function bmKey() { return `gwa_bookmark_${bookId}_${sess?.uid || "anon"}`; }
function progKey() { return `gwa_progress_${bookId}_${sess?.uid || "anon"}`; }

document.getElementById("bookmarkBtn").onclick = () => {
  const visible = [...document.querySelectorAll("section")].find((s) => {
    const r = s.getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight * 0.6;
  });
  const id = visible?.id || "ch-0";
  localStorage.setItem(bmKey(), id);
  document.getElementById("bookmarkBtn").innerHTML = `<i class="fa-solid fa-bookmark" style="color:var(--gold-500)"></i>`;
  showToast("Bookmarked this page.");
};

function restoreProgress() {
  const saved = localStorage.getItem(progKey());
  if (saved) document.getElementById(saved)?.scrollIntoView();
  if (localStorage.getItem(bmKey())) document.getElementById("bookmarkBtn").innerHTML = `<i class="fa-solid fa-bookmark" style="color:var(--gold-500)"></i>`;
}

function wireScrollSpy(count) {
  const sections = [...document.querySelectorAll("section")];
  const links = [...document.querySelectorAll("#tocList a")];
  const obs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        localStorage.setItem(progKey(), e.target.id);
        links.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === "#" + e.target.id));
      }
    });
  }, { threshold: 0.4 });
  sections.forEach((s) => obs.observe(s));
}

/* ---------------- Highlighting selected text ---------------- */
function wireHighlighting() {
  bookContent.addEventListener("mouseup", () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.toString().trim()) return;
    const range = sel.getRangeAt(0);
    if (!bookContent.contains(range.commonAncestorContainer)) return;
    const mark = document.createElement("mark");
    mark.className = "hl";
    try { range.surroundContents(mark); sel.removeAllRanges(); showToast("Highlighted."); } catch { /* cross-node selection: skip */ }
  });
}

/* ---------------- Search ---------------- */
document.getElementById("searchInput").addEventListener("input", (e) => {
  const term = e.target.value.trim().toLowerCase();
  document.querySelectorAll("#bookContent p").forEach((p) => {
    const orig = p.dataset.orig || p.textContent;
    if (!term) { p.innerHTML = orig; return; }
    const re = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
    p.innerHTML = orig.replace(re, `<mark class="hl">$1</mark>`);
  });
});

/* ---------------- Translation (free MyMemory API, client-side, no key) ---------------- */
document.getElementById("langSelect").addEventListener("change", async (e) => {
  const target = e.target.value;
  const paras = [...document.querySelectorAll("#bookContent p")];
  if (target === "en") { paras.forEach((p) => (p.innerHTML = p.dataset.orig)); return; }
  showToast("Translating…");
  for (const p of paras) {
    const text = p.dataset.orig;
    try {
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${target}`);
      const data = await res.json();
      p.textContent = data?.responseData?.translatedText || text;
    } catch {
      showToast("Translation service unavailable right now — showing original text.", "err");
      break;
    }
  }
});
