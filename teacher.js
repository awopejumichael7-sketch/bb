import { requireRole, logout } from "./auth.js";
import { dsList, dsAdd, dsUpdate, dsWatch } from "./datastore.js";
import { showToast, initTheme, toggleTheme, renderSidebar, toggleSidebar, fmtDate, openModal, closeModal } from "./ui.js";

const sess = requireRole("teacher");
if (sess) {
  document.getElementById("whoami").textContent = sess.name || "Teacher";
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("menuBtn").addEventListener("click", toggleSidebar);
  document.getElementById("themeBtn").addEventListener("click", toggleTheme);
  initTheme();

  const LINKS = [
    { key: "overview", label: "Overview", icon: "fa-gauge-high", href: "#overview" },
    { key: "content", label: "Upload Content", icon: "fa-cloud-arrow-up", href: "#content" },
    { key: "studio", label: "Recording Studio", icon: "fa-microphone-lines", href: "#studio" },
    { key: "live", label: "Live Camera", icon: "fa-video", href: "#live" },
    { key: "questions", label: "Q&amp;A", icon: "fa-circle-question", href: "#questions" },
    { key: "attendance", label: "Attendance", icon: "fa-clipboard-check", href: "#attendance" },
    { key: "feedback", label: "Feedback", icon: "fa-comments", href: "#feedback" },
  ];

  const root = document.getElementById("viewRoot");
  const myCourseIds = sess.courseIds || [];

  async function myCourses() {
    return (await dsList("courses")).filter((c) => myCourseIds.includes(c.id));
  }

  async function route() {
    const key = (location.hash || "#overview").slice(1);
    renderSidebar(key, "teacher", LINKS);
    root.innerHTML = `<div class="skeleton" style="height:200px;"></div>`;
    const views = { overview: viewOverview, content: viewContent, studio: viewStudio, live: viewLive, questions: viewQuestions, attendance: viewAttendance, feedback: viewFeedback };
    (views[key] || viewOverview)();
  }
  window.addEventListener("hashchange", route);
  route();

  /* ---------------- OVERVIEW ---------------- */
  async function viewOverview() {
    const courses = await myCourses();
    const students = await dsList("students");
    root.innerHTML = `
      <h2 class="font-display" style="margin-bottom:16px;">My Courses</h2>
      <div class="grid grid-3">${courses.map((c) => {
        const n = students.filter((s) => (s.courseIds || []).includes(c.id)).length;
        return `<div class="card" style="padding:18px;"><span class="badge">Course</span>
          <h3 style="margin:8px 0 6px;">${c.title}</h3><p class="muted">${c.description || ""}</p>
          <div class="muted" style="font-size:.82rem;"><i class="fa-solid fa-user-graduate"></i> ${n} students enrolled</div></div>`;
      }).join("") || `<p class="muted">No course assigned yet — contact the Administrator.</p>`}</div>`;
  }

  /* ---------------- CONTENT UPLOAD ---------------- */
  async function viewContent() {
    const courses = await myCourses();
    root.innerHTML = `
      <h2 class="font-display" style="margin-bottom:16px;">Upload Course Content</h2>
      <div class="card" style="padding:20px;">
        <div class="grid grid-3">
          <div class="field"><label>Course</label><select class="input" id="upCourse">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select></div>
          <div class="field"><label>Type</label><select class="input" id="upType">
            <option value="ebooks">eBook</option><option value="handbooks">Handbook</option><option value="syllabus">Syllabus</option>
            <option value="assignments">Assignment</option><option value="lessonNotes">Lesson notes</option>
          </select></div>
          <div class="field"><label>Title</label><input class="input" id="upTitle" /></div>
        </div>
        <div class="field"><label>File</label><input class="input" id="upFile" type="file" /></div>
        <button class="btn btn-gold btn-sm" id="upBtn"><i class="fa-solid fa-cloud-arrow-up"></i> Upload</button>
      </div>`;
    document.getElementById("upBtn").onclick = async () => {
      const title = document.getElementById("upTitle").value.trim();
      if (!title) return showToast("Enter a title.", "err");
      await dsAdd(document.getElementById("upType").value, {
        courseId: document.getElementById("upCourse").value, title,
        fileName: document.getElementById("upFile").files[0]?.name || null, uploadedBy: sess.uid
      });
      showToast("Content uploaded.");
    };
  }

  /* ---------------- RECORDING STUDIO (real MediaRecorder) ---------------- */
  async function viewStudio() {
    const courses = await myCourses();
    root.innerHTML = `
      <h2 class="font-display" style="margin-bottom:16px;">Audio Recording Studio</h2>
      <div class="card" style="padding:24px; max-width:560px;">
        <div class="field"><label>Course</label><select class="input" id="stCourse">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select></div>
        <div class="field"><label>Title</label><input class="input" id="stTitle" placeholder="e.g. Week 3 — The Exodus" /></div>
        <div class="row gap-12" style="margin:18px 0;">
          <button class="btn btn-navy" id="recStart"><i class="fa-solid fa-circle" style="color:#e33"></i> Start Recording</button>
          <button class="btn btn-ghost" id="recPause" disabled><i class="fa-solid fa-pause"></i> Pause</button>
          <button class="btn btn-ghost" id="recResume" disabled hidden><i class="fa-solid fa-play"></i> Resume</button>
          <button class="btn btn-danger" id="recStop" disabled><i class="fa-solid fa-stop"></i> Stop &amp; Save</button>
        </div>
        <div id="recTimer" class="muted" style="font-family:monospace; font-size:1.1rem;">00:00</div>
        <audio id="recPreview" controls class="hidden" style="width:100%; margin-top:14px;"></audio>
      </div>`;

    let mediaRecorder, chunks = [], stream, seconds = 0, timerInt;
    const $ = (id) => document.getElementById(id);

    $("recStart").onclick = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        return showToast("Microphone permission is required to record.", "err");
      }
      chunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        $("recPreview").src = url; $("recPreview").classList.remove("hidden");
        const title = $("stTitle").value.trim() || "Untitled recording";
        await dsAdd("audio", {
          courseId: $("stCourse").value, teacherId: sess.uid, title,
          duration: seconds, storagePath: `(local blob, ${Math.round(blob.size / 1024)} KB — uploads to Firebase Storage in production)`
        });
        showToast("Recording saved to course library.");
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorder.start();
      seconds = 0; clearInterval(timerInt);
      timerInt = setInterval(() => { seconds++; $("recTimer").textContent = fmtTimer(seconds); }, 1000);
      $("recStart").disabled = true; $("recPause").disabled = false; $("recStop").disabled = false;
    };
    $("recPause").onclick = () => {
      mediaRecorder.pause(); clearInterval(timerInt);
      $("recPause").hidden = true; $("recResume").hidden = false; $("recResume").disabled = false;
    };
    $("recResume").onclick = () => {
      mediaRecorder.resume();
      timerInt = setInterval(() => { seconds++; $("recTimer").textContent = fmtTimer(seconds); }, 1000);
      $("recResume").hidden = true; $("recPause").hidden = false;
    };
    $("recStop").onclick = () => {
      mediaRecorder.stop(); clearInterval(timerInt);
      $("recStart").disabled = false; $("recPause").disabled = true; $("recStop").disabled = true;
      $("recPause").hidden = false; $("recResume").hidden = true;
    };
  }

  /* ---------------- LIVE CAMERA ---------------- */
  async function viewLive() {
    root.innerHTML = `
      <h2 class="font-display" style="margin-bottom:16px;">Live Camera</h2>
      <div class="card" style="padding:24px; max-width:640px;">
        <video id="liveVideo" autoplay muted playsinline style="width:100%; border-radius:12px; background:#000; aspect-ratio:16/9;"></video>
        <div class="row gap-12" style="margin-top:16px; flex-wrap:wrap;">
          <button class="btn btn-navy" id="camOn"><i class="fa-solid fa-video"></i> Camera On</button>
          <button class="btn btn-ghost" id="camOff"><i class="fa-solid fa-video-slash"></i> Camera Off</button>
          <button class="btn btn-navy" id="micOn"><i class="fa-solid fa-microphone"></i> Mic On</button>
          <button class="btn btn-ghost" id="micOff"><i class="fa-solid fa-microphone-slash"></i> Mic Off</button>
          <button class="btn btn-outline" id="shareScreen" style="color:var(--navy-700); border-color:rgba(11,31,58,.2);"><i class="fa-solid fa-desktop"></i> Share Screen</button>
        </div>
        <p class="muted" style="font-size:.8rem; margin-top:14px;">
          This starts your local camera/microphone preview using WebRTC's <code>getUserMedia</code>.
          Broadcasting the stream to enrolled students requires a signaling server / SFU
          (e.g. a Cloud Function + a service such as LiveKit or mediasoup) — see README for the
          recommended free-tier setup. Student-side playback is stream-only; downloading is disabled
          on their player (see Student → Live Class).
        </p>
      </div>`;
    const video = document.getElementById("liveVideo");
    let localStream;
    document.getElementById("camOn").onclick = async () => {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: localStream ? localStream.getAudioTracks().length > 0 : false });
        video.srcObject = localStream;
      } catch { showToast("Camera permission denied.", "err"); }
    };
    document.getElementById("camOff").onclick = () => { localStream?.getVideoTracks().forEach((t) => t.stop()); };
    document.getElementById("micOn").onclick = async () => {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStream.getAudioTracks().forEach((t) => localStream?.addTrack(t));
        showToast("Microphone enabled.");
      } catch { showToast("Microphone permission denied.", "err"); }
    };
    document.getElementById("micOff").onclick = () => { localStream?.getAudioTracks().forEach((t) => t.stop()); };
    document.getElementById("shareScreen").onclick = async () => {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        video.srcObject = screenStream;
      } catch { showToast("Screen share cancelled.", "err"); }
    };
  }

  /* ---------------- Q&A ---------------- */
  async function viewQuestions() {
    const courses = await myCourses();
    const ids = courses.map((c) => c.id);
    const qs = (await dsList("questions")).filter((q) => ids.includes(q.courseId));
    const students = await dsList("students");
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Student Questions</h2>
      <div class="stack gap-12" id="qList"></div>`;
    const list = document.getElementById("qList");
    if (!qs.length) list.innerHTML = `<p class="muted">No questions from your students yet.</p>`;
    qs.forEach((q) => {
      const card = document.createElement("div");
      card.className = "card"; card.style.padding = "16px";
      card.innerHTML = `<div class="muted" style="font-size:.8rem;">${students.find((s) => s.id === q.studentId)?.name || "Student"} · ${fmtDate(q.createdAt)}</div>
        <p>${q.text}</p>
        <div class="stack gap-8" style="margin:8px 0;">${(q.answers || []).map((a) => `<div class="muted" style="padding-left:10px; border-left:2px solid var(--gold-400);">${a.text}</div>`).join("")}</div>
        <div class="row gap-8"><input class="input" placeholder="Write an answer…" data-ans="${q.id}" /><button class="btn btn-navy btn-sm" data-send="${q.id}">Answer</button></div>`;
      list.appendChild(card);
    });
    list.querySelectorAll("[data-send]").forEach((b) => b.onclick = async () => {
      const input = list.querySelector(`[data-ans="${b.dataset.send}"]`);
      if (!input.value.trim()) return;
      const q = qs.find((x) => x.id === b.dataset.send);
      const answers = [...(q.answers || []), { teacherId: sess.uid, text: input.value.trim(), createdAt: Date.now() }];
      await dsUpdate("questions", q.id, { answers });
      showToast("Answer posted."); viewQuestions();
    });
  }

  /* ---------------- ATTENDANCE ---------------- */
  async function viewAttendance() {
    const courses = await myCourses();
    const ids = courses.map((c) => c.id);
    const att = (await dsList("attendance")).filter((a) => ids.includes(a.courseId));
    const students = await dsList("students");
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Attendance</h2>
      <div class="card" style="overflow-x:auto;"><table class="data"><thead><tr><th>Student</th><th>Course</th><th>Date</th><th>Duration</th></tr></thead>
      <tbody>${att.map((a) => `<tr><td>${students.find((s) => s.id === a.studentId)?.name || "—"}</td><td>${courses.find((c) => c.id === a.courseId)?.title || "—"}</td>
        <td>${fmtDate(a.createdAt)}</td><td>${a.durationSec ? Math.round(a.durationSec / 60) + " min" : "—"}</td></tr>`).join("")
        || `<tr><td colspan="4" class="muted">No attendance recorded yet.</td></tr>`}</tbody></table></div>`;
  }

  /* ---------------- FEEDBACK ---------------- */
  async function viewFeedback() {
    const courses = await myCourses();
    const ids = courses.map((c) => c.id);
    const fb = (await dsList("feedback")).filter((f) => ids.includes(f.courseId));
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Feedback</h2>
      <div class="grid grid-3">${fb.map((f) => `<div class="card" style="padding:16px;"><span>${"★".repeat(f.rating || 0)}${"☆".repeat(5 - (f.rating || 0))}</span>
        <p>${f.comment || ""}</p></div>`).join("") || `<p class="muted">No feedback yet.</p>`}</div>`;
  }

  function fmtTimer(s) {
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  }
}
