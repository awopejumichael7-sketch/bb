import { requireRole, logout } from "./auth.js";
import { dsList, dsAdd, dsUpdate, dsGet } from "./datastore.js";
import { showToast, initTheme, toggleTheme, renderSidebar, toggleSidebar, fmtDate } from "./ui.js";

const sess = requireRole("student");
if (sess) {
  document.getElementById("whoami").textContent = sess.name || "Student";
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("menuBtn").addEventListener("click", toggleSidebar);
  document.getElementById("themeBtn").addEventListener("click", toggleTheme);
  initTheme();

  const offlineBadge = document.getElementById("offlineBadge");
  const setNet = () => offlineBadge.classList.toggle("hidden", navigator.onLine);
  window.addEventListener("online", () => { setNet(); syncOfflineQueue(); });
  window.addEventListener("offline", setNet);
  setNet();

  const LINKS = [
    { key: "courses", label: "My Courses", icon: "fa-layer-group", href: "#courses" },
    { key: "library", label: "eBook Library", icon: "fa-book-open", href: "#library" },
    { key: "media", label: "Audio & Video", icon: "fa-play", href: "#media" },
    { key: "live", label: "Live Class", icon: "fa-video", href: "#live" },
    { key: "questions", label: "Ask a Question", icon: "fa-circle-question", href: "#questions" },
    { key: "exams", label: "Exams", icon: "fa-file-pen", href: "#exams" },
    { key: "results", label: "My Results", icon: "fa-chart-simple", href: "#results" },
    { key: "feedback", label: "Feedback", icon: "fa-comments", href: "#feedback" },
    { key: "notifications", label: "Notifications", icon: "fa-bell", href: "#notifications" },
  ];

  const root = document.getElementById("viewRoot");
  const myCourseIds = sess.courseIds || [];

  async function myCourses() {
    return (await dsList("courses")).filter((c) => myCourseIds.includes(c.id));
  }

  async function route() {
    const key = (location.hash || "#courses").slice(1);
    renderSidebar(key, "student", LINKS);
    root.innerHTML = `<div class="skeleton" style="height:200px;"></div>`;
    const views = { courses: viewCourses, library: viewLibrary, media: viewMedia, live: viewLive, questions: viewQuestions, exams: viewExams, results: viewResults, feedback: viewFeedback, notifications: viewNotifications };
    (views[key] || viewCourses)();
  }
  window.addEventListener("hashchange", route);
  route();

  /* ---------------- COURSES ---------------- */
  async function viewCourses() {
    const courses = await myCourses();
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">My Courses</h2>
      <div class="grid grid-3">${courses.map((c) => `<div class="card" style="padding:18px;">
        <span class="badge">Enrolled</span><h3 style="margin:8px 0 6px;">${c.title}</h3><p class="muted">${c.description || ""}</p>
        <a class="btn btn-navy btn-sm" href="#library">Open eBook</a></div>`).join("") || `<p class="muted">You are not enrolled in any course yet.</p>`}</div>`;
  }

  /* ---------------- LIBRARY (ebook / handbook / syllabus) ---------------- */
  async function viewLibrary() {
    const courses = await myCourses();
    const ebooks = (await dsList("ebooks")).filter((e) => myCourseIds.includes(e.courseId));
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">eBook Library</h2>
      <div class="grid grid-3">${ebooks.map((e) => {
        const c = courses.find((x) => x.id === e.courseId);
        return `<div class="card" style="padding:18px;"><i class="fa-solid fa-book" style="color:var(--gold-500); font-size:1.4rem;"></i>
          <h3 style="margin:10px 0 4px;">${e.title}</h3><p class="muted" style="font-size:.85rem;">${c?.title || ""}</p>
          <a class="btn btn-gold btn-sm" href="reader.html?id=${e.id}"><i class="fa-solid fa-book-open"></i> Read</a></div>`;
      }).join("") || `<p class="muted">No ebooks available yet.</p>`}</div>
      <h3 class="font-display" style="margin:28px 0 12px;">Handbook &amp; Syllabus</h3>
      <div class="grid grid-2" id="hsGrid"></div>`;
    const hs = document.getElementById("hsGrid");
    for (const c of courses) {
      const hb = await dsGet("handbooks", c.id);
      const syl = await dsGet("syllabus", c.id);
      hs.insertAdjacentHTML("beforeend", `<div class="card" style="padding:18px;">
        <strong>${c.title}</strong>
        <p class="muted" style="font-size:.85rem; margin:8px 0;">${hb?.content ? hb.content.slice(0, 160) + "…" : "No handbook uploaded yet."}</p>
        ${syl?.weeklyTopics ? `<details><summary class="muted" style="cursor:pointer; font-size:.82rem;">View syllabus (${syl.weeklyTopics.length} weeks)</summary>
          <ul style="font-size:.82rem;">${syl.weeklyTopics.map((t) => `<li>${t}</li>`).join("")}</ul></details>` : ""}
      </div>`);
    }
  }

  /* ---------------- MEDIA (stream-only) ---------------- */
  async function viewMedia() {
    const audio = (await dsList("audio")).filter((a) => myCourseIds.includes(a.courseId));
    const videos = (await dsList("videos")).filter((v) => myCourseIds.includes(v.courseId));
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Audio &amp; Video Teaching</h2>
      <h3>Audio</h3><div class="stack gap-12" style="margin-bottom:24px;">
      ${audio.map((a) => `<div class="card" style="padding:14px;"><strong>${a.title}</strong>
        ${a.storagePath?.startsWith("blob:") || a.blobUrl ? `<audio controls controlsList="nodownload" oncontextmenu="return false" src="${a.blobUrl || ""}" style="width:100%; margin-top:8px;"></audio>` :
          `<p class="muted" style="font-size:.8rem;">Streaming source will populate automatically once this recording finishes syncing to Firebase Storage. Downloading is disabled for all students.</p>`}
      </div>`).join("") || `<p class="muted">No audio teachings yet.</p>`}</div>
      <h3>Video</h3><div class="stack gap-12">
      ${videos.map((v) => `<div class="card" style="padding:14px;"><strong>${v.title}</strong>
        <p class="muted" style="font-size:.8rem;">Stream-only playback (right-click and download disabled).</p></div>`).join("") || `<p class="muted">No videos yet.</p>`}</div>`;
    root.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /* ---------------- LIVE CLASS ---------------- */
  async function viewLive() {
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Live Class</h2>
      <div class="card" style="padding:24px; max-width:640px;">
        <div style="aspect-ratio:16/9; background:#000; border-radius:12px; display:flex; align-items:center; justify-content:center; color:#8E9AB4;">
          Waiting for your teacher to start the session…
        </div>
        <button class="btn btn-gold btn-sm" id="joinBtn" style="margin-top:16px;"><i class="fa-solid fa-right-to-bracket"></i> Join Class</button>
        <p class="muted" style="font-size:.8rem; margin-top:10px;">Joining marks your attendance automatically — course, date, time, device and browser are recorded and sync when you're back online.</p>
      </div>`;
    document.getElementById("joinBtn").onclick = async () => {
      const courseId = myCourseIds[0];
      if (!courseId) return showToast("You are not enrolled in a course yet.", "err");
      const record = {
        studentId: sess.uid, courseId, device: navigator.platform || "unknown",
        browser: navigator.userAgent.split(") ")[0].split("(")[1] || navigator.appName, durationSec: 0, synced: navigator.onLine
      };
      if (navigator.onLine) {
        await dsAdd("attendance", record);
        showToast("Attendance recorded.");
      } else {
        queueOffline("attendance", record);
        showToast("You're offline — attendance queued and will sync automatically.", "err");
      }
    };
  }

  /* ---------------- Q&A ---------------- */
  async function viewQuestions() {
    const courses = await myCourses();
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Ask a Question</h2>
      <div class="card" style="padding:20px; max-width:560px; margin-bottom:20px;">
        <div class="field"><label>Course</label><select class="input" id="qCourse">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select></div>
        <div class="field"><label>Your question</label><textarea class="input" id="qText" rows="3"></textarea></div>
        <button class="btn btn-gold btn-sm" id="qSend">Submit Question</button>
      </div>
      <div class="stack gap-12" id="qList"></div>`;
    document.getElementById("qSend").onclick = async () => {
      const text = document.getElementById("qText").value.trim();
      if (!text) return showToast("Please enter your question.", "err");
      await dsAdd("questions", { courseId: document.getElementById("qCourse").value, studentId: sess.uid, text, answers: [] });
      document.getElementById("qText").value = ""; showToast("Question submitted."); loadMine();
    };
    loadMine();
    async function loadMine() {
      const mine = (await dsList("questions")).filter((q) => q.studentId === sess.uid);
      document.getElementById("qList").innerHTML = mine.slice().reverse().map((q) => `<div class="card" style="padding:16px;">
        <p>${q.text}</p><div class="muted" style="font-size:.8rem;">${(q.answers || []).length ? (q.answers.length + " answer(s)") : "Awaiting a teacher's answer"}</div>
        ${(q.answers || []).map((a) => `<div class="muted" style="padding-left:10px; border-left:2px solid var(--gold-400); margin-top:6px;">${a.text}</div>`).join("")}
      </div>`).join("") || `<p class="muted">You haven't asked anything yet.</p>`;
    }
  }

  /* ---------------- EXAMS ---------------- */
  async function viewExams() {
    const courses = await myCourses();
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Exams</h2><div class="grid grid-3" id="examGrid"></div>`;
    const grid = document.getElementById("examGrid");
    for (const c of courses) {
      const qs = (await dsList("examQuestions")).filter((q) => q.courseId === c.id && q.lang === "en");
      grid.insertAdjacentHTML("beforeend", `<div class="card" style="padding:18px;"><strong>${c.title}</strong>
        <p class="muted" style="font-size:.85rem;">${qs.length} question(s) available</p>
        <button class="btn btn-navy btn-sm" ${qs.length ? "" : "disabled"} data-start="${c.id}">Start Exam</button></div>`);
    }
    grid.querySelectorAll("[data-start]").forEach((b) => b.onclick = () => startExam(b.dataset.start));
  }

  async function startExam(courseId) {
    const qs = (await dsList("examQuestions")).filter((q) => q.courseId === courseId && q.lang === "en" && q.type === "objective");
    if (!qs.length) return showToast("No objective questions configured for this course yet.", "err");
    const shuffled = [...qs].sort(() => Math.random() - 0.5);
    let idx = 0, score = 0, exiting = false, timeLeft = 60 * shuffled.length;
    const wrap = document.createElement("div");
    wrap.className = "glass";
    wrap.style.cssText = "position:fixed; inset:0; z-index:500; padding:40px; overflow-y:auto; background:var(--navy-950);";
    document.body.appendChild(wrap);
    document.body.style.overflow = "hidden";
    document.addEventListener("contextmenu", blockCtx);
    document.addEventListener("keydown", blockKeys);
    document.addEventListener("copy", blockCopy);
    document.addEventListener("fullscreenchange", onFsChange);
    try { await wrap.requestFullscreen?.(); } catch {}

    render();
    const timer = setInterval(() => {
      timeLeft--; const t = wrap.querySelector("#examTimer");
      if (t) t.textContent = `${Math.floor(timeLeft / 60)}:${(timeLeft % 60).toString().padStart(2, "0")}`;
      if (timeLeft <= 0) finish();
    }, 1000);

    function render() {
      const q = shuffled[idx];
      const opts = [...(q.options || [])].sort(() => Math.random() - 0.5);
      wrap.innerHTML = `
        <div class="container" style="max-width:640px; color:#fff;">
          <div class="row between" style="margin-bottom:20px;">
            <span class="badge">Question ${idx + 1} of ${shuffled.length}</span>
            <span id="examTimer" class="badge" style="background:rgba(178,58,58,.2); color:#ffb3b3; border-color:rgba(178,58,58,.5);">--:--</span>
          </div>
          <h3 style="user-select:none;">${q.question}</h3>
          <div class="stack gap-12" style="margin:20px 0;">
            ${opts.map((o) => `<button class="btn btn-outline" style="justify-content:flex-start;" data-opt="${o}">${o}</button>`).join("")}
          </div>
        </div>`;
      wrap.querySelectorAll("[data-opt]").forEach((b) => b.onclick = () => {
        if (b.dataset.opt.trim().toLowerCase().startsWith(q.answer?.trim().toLowerCase()) || b.dataset.opt === q.answer) score++;
        idx++;
        if (idx >= shuffled.length) finish(); else render();
      });
    }

    function blockCtx(e) { e.preventDefault(); }
    function blockCopy(e) { e.preventDefault(); }
    function blockKeys(e) {
      if (e.key === "F12" || (e.ctrlKey && ["c", "u", "s", "p"].includes(e.key.toLowerCase())) || (e.ctrlKey && e.shiftKey && e.key === "I")) e.preventDefault();
    }
    let fsExits = 0;
    function onFsChange() {
      if (!document.fullscreenElement && !exiting) {
        fsExits++;
        showToast(`Fullscreen exited (${fsExits}/2) — the exam auto-submits if this happens again.`, "err");
        if (fsExits >= 2) finish();
      }
    }

    async function finish() {
      exiting = true;
      clearInterval(timer);
      document.removeEventListener("contextmenu", blockCtx);
      document.removeEventListener("keydown", blockKeys);
      document.removeEventListener("copy", blockCopy);
      document.removeEventListener("fullscreenchange", onFsChange);
      if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch {} }
      document.body.style.overflow = "";
      const pct = Math.round((score / shuffled.length) * 100);
      await dsAdd("results", { studentId: sess.uid, courseId, score: pct, breakdown: `${score}/${shuffled.length}` });
      wrap.remove();
      showToast(`Exam submitted — score ${pct}%.`);
      viewResults();
      location.hash = "#results";
    }
  }

  /* ---------------- RESULTS ---------------- */
  async function viewResults() {
    const results = (await dsList("results")).filter((r) => r.studentId === sess.uid);
    const courses = await dsList("courses");
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">My Results</h2>
      <div class="grid grid-3">${results.map((r) => `<div class="stat-card"><div class="num">${r.score}%</div>
        <div class="muted">${courses.find((c) => c.id === r.courseId)?.title || "Course"}</div>
        <div class="muted" style="font-size:.75rem;">${r.breakdown} · ${fmtDate(r.createdAt)}</div></div>`).join("") || `<p class="muted">No results yet.</p>`}</div>`;
  }

  /* ---------------- FEEDBACK ---------------- */
  async function viewFeedback() {
    const courses = await myCourses();
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Feedback</h2>
      <div class="card" style="padding:20px; max-width:520px;">
        <div class="field"><label>Course</label><select class="input" id="fCourse">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select></div>
        <div class="field"><label>Rating</label><select class="input" id="fRating"><option value="5">★★★★★</option><option value="4">★★★★☆</option><option value="3">★★★☆☆</option><option value="2">★★☆☆☆</option><option value="1">★☆☆☆☆</option></select></div>
        <div class="field"><label>Comments / suggestions</label><textarea class="input" id="fComment" rows="3"></textarea></div>
        <button class="btn btn-gold btn-sm" id="fSend">Submit Feedback</button>
      </div>`;
    document.getElementById("fSend").onclick = async () => {
      await dsAdd("feedback", { courseId: document.getElementById("fCourse").value, studentId: sess.uid, rating: Number(document.getElementById("fRating").value), comment: document.getElementById("fComment").value.trim(), type: "course" });
      showToast("Thank you for your feedback!");
      document.getElementById("fComment").value = "";
    };
  }

  /* ---------------- NOTIFICATIONS ---------------- */
  async function viewNotifications() {
    const list = (await dsList("notifications")).filter((n) => n.toRole === "all" || n.toRole === "student");
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Notifications</h2>
      <div class="stack gap-12">${list.slice().reverse().map((n) => `<div class="card" style="padding:16px;">
        <strong>${n.title}</strong><p class="muted" style="margin:6px 0 0;">${n.body || ""}</p>
        <div class="muted" style="font-size:.75rem; margin-top:6px;">${fmtDate(n.createdAt)}</div></div>`).join("") || `<p class="muted">No notifications yet.</p>`}</div>`;
  }

  /* ---------------- OFFLINE QUEUE ---------------- */
  function queueOffline(col, data) {
    const key = "gwa_offline_queue";
    const q = JSON.parse(localStorage.getItem(key) || "[]");
    q.push({ col, data, ts: Date.now() });
    localStorage.setItem(key, JSON.stringify(q));
  }
  async function syncOfflineQueue() {
    const key = "gwa_offline_queue";
    const q = JSON.parse(localStorage.getItem(key) || "[]");
    if (!q.length) return;
    for (const item of q) await dsAdd(item.col, { ...item.data, synced: true });
    localStorage.removeItem(key);
    showToast(`Synced ${q.length} offline record(s).`);
  }
  syncOfflineQueue();
}
