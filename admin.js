import { requireRole, logout } from "./auth.js";
import {
  dsList, dsSet, dsAdd, dsUpdate, dsDelete, dsWatch, generateHumanId, generatePasscode
} from "./datastore.js";
import { showToast, initTheme, toggleTheme, renderSidebar, toggleSidebar, fmtDate, openModal, closeModal } from "./ui.js";

const sess = requireRole("admin");
if (sess) {
  document.getElementById("whoami").textContent = sess.name || sess.email || "Administrator";
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("menuBtn").addEventListener("click", toggleSidebar);
  document.getElementById("themeBtn").addEventListener("click", toggleTheme);
  initTheme();

  const LINKS = [
    { key: "dashboard", label: "Dashboard", icon: "fa-gauge-high", href: "#dashboard" },
    { key: "teachers", label: "Teachers", icon: "fa-chalkboard-user", href: "#teachers" },
    { key: "students", label: "Students", icon: "fa-user-graduate", href: "#students" },
    { key: "courses", label: "Courses", icon: "fa-layer-group", href: "#courses" },
    { key: "content", label: "Content Library", icon: "fa-book-open", href: "#content" },
    { key: "exams", label: "Exam Questions", icon: "fa-file-circle-question", href: "#exams" },
    { key: "attendance", label: "Attendance", icon: "fa-clipboard-check", href: "#attendance" },
    { key: "feedback", label: "Feedback", icon: "fa-comments", href: "#feedback" },
    { key: "questions", label: "Student Questions", icon: "fa-circle-question", href: "#questions" },
    { key: "certificates", label: "Certificates", icon: "fa-award", href: "#certificates" },
    { key: "announcements", label: "Announcements", icon: "fa-bullhorn", href: "#announcements" },
    { key: "logs", label: "Activity Logs", icon: "fa-list-check", href: "#logs" },
    { key: "settings", label: "Settings", icon: "fa-gear", href: "#settings" },
  ];

  const root = document.getElementById("viewRoot");

  async function route() {
    const key = (location.hash || "#dashboard").slice(1);
    renderSidebar(key, "admin", LINKS);
    root.innerHTML = `<div class="skeleton" style="height:200px;"></div>`;
    const views = {
      dashboard: viewDashboard, teachers: viewTeachers, students: viewStudents,
      courses: viewCourses, content: viewContent, exams: viewExams,
      attendance: viewAttendance, feedback: viewFeedback, questions: viewQuestions,
      certificates: viewCertificates, announcements: viewAnnouncements,
      logs: viewLogs, settings: viewSettings
    };
    (views[key] || viewDashboard)();
  }
  window.addEventListener("hashchange", route);
  route();

  async function logActivity(action, meta = {}) {
    await dsAdd("activityLogs", { uid: sess.uid, action, meta });
  }

  /* ---------------- DASHBOARD ---------------- */
  async function viewDashboard() {
    const [students, teachers, courses, attendance, results, feedback] = await Promise.all([
      dsList("students"), dsList("teachers"), dsList("courses"), dsList("attendance"), dsList("results"), dsList("feedback")
    ]);
    const avgRating = feedback.length ? (feedback.reduce((s, f) => s + (f.rating || 0), 0) / feedback.length).toFixed(1) : "—";
    root.innerHTML = `
      <h2 class="font-display" style="margin-bottom:18px;">College Overview</h2>
      <div class="grid grid-4" style="margin-bottom:28px;">
        ${stat("Students", students.length, "fa-user-graduate")}
        ${stat("Teachers", teachers.length, "fa-chalkboard-user")}
        ${stat("Courses", courses.length, "fa-layer-group")}
        ${stat("Attendance records", attendance.length, "fa-clipboard-check")}
        ${stat("Exam results", results.length, "fa-file-circle-check")}
        ${stat("Avg. feedback rating", avgRating + " / 5", "fa-star")}
      </div>
      <div class="grid grid-2">
        <div class="card" style="padding:20px;">
          <h3 style="margin-top:0;">Enrollment by course</h3>
          <div id="courseBars" class="stack gap-8"></div>
        </div>
        <div class="card" style="padding:20px;">
          <h3 style="margin-top:0;">Recent activity</h3>
          <div id="recentLogs" class="stack gap-8 muted"></div>
        </div>
      </div>
    `;
    const bars = document.getElementById("courseBars");
    courses.forEach((c) => {
      const n = students.filter((s) => (s.courseIds || []).includes(c.id)).length;
      const pct = students.length ? Math.round((n / students.length) * 100) : 0;
      bars.insertAdjacentHTML("beforeend", `
        <div>
          <div class="row between" style="font-size:.82rem; margin-bottom:4px;"><span>${c.title}</span><span>${n} students</span></div>
          <div style="background:rgba(11,31,58,.08); border-radius:8px; height:8px;"><div style="width:${pct}%; background:var(--gold-500); height:8px; border-radius:8px;"></div></div>
        </div>`);
    });
    const logs = await dsList("activityLogs");
    const recent = document.getElementById("recentLogs");
    if (!logs.length) recent.innerHTML = "No activity yet.";
    logs.slice(-8).reverse().forEach((l) => {
      recent.insertAdjacentHTML("beforeend", `<div>• ${l.action} <span style="opacity:.6">— ${fmtDate(l.createdAt)}</span></div>`);
    });
  }
  function stat(label, num, icon) {
    return `<div class="stat-card"><i class="fa-solid ${icon}" style="color:var(--gold-500)"></i>
      <div class="num">${num}</div><div class="muted">${label}</div></div>`;
  }

  /* ---------------- TEACHERS ---------------- */
  async function viewTeachers() {
    const [teachers, courses] = await Promise.all([dsList("teachers"), dsList("courses")]);
    root.innerHTML = `
      <div class="row between" style="margin-bottom:16px;">
        <h2 class="font-display">Teachers</h2>
        <button class="btn btn-gold btn-sm" id="addTeacherBtn"><i class="fa-solid fa-plus"></i> Create Teacher</button>
      </div>
      <div class="card" style="overflow-x:auto;">
        <table class="data"><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Passcode</th><th>Course</th><th>Status</th><th></th></tr></thead>
        <tbody id="tRows"></tbody></table>
      </div>`;
    const rows = document.getElementById("tRows");
    rows.innerHTML = teachers.map((t) => {
      const course = courses.find((c) => c.id === (t.courseIds || [])[0]);
      return `<tr>
        <td>${t.teacherId}</td><td>${t.name}</td><td>${t.email}</td>
        <td><code>${t.passcode}</code></td><td>${course?.title || "—"}</td>
        <td><span class="badge ${t.active === false ? "danger" : "success"}">${t.active === false ? "Inactive" : "Active"}</span></td>
        <td class="row gap-8">
          <button class="btn btn-ghost btn-sm" data-reset="${t.id}"><i class="fa-solid fa-key"></i></button>
          <button class="btn btn-ghost btn-sm" data-toggle="${t.id}"><i class="fa-solid fa-power-off"></i></button>
          <button class="btn btn-ghost btn-sm" data-del="${t.id}"><i class="fa-solid fa-trash" style="color:var(--danger)"></i></button>
        </td></tr>`;
    }).join("") || `<tr><td colspan="7" class="muted">No teachers yet.</td></tr>`;

    rows.querySelectorAll("[data-reset]").forEach((b) => b.onclick = async () => {
      const passcode = generatePasscode();
      await dsUpdate("teachers", b.dataset.reset, { passcode });
      showToast("Passcode reset."); logActivity("Reset teacher passcode", { id: b.dataset.reset }); viewTeachers();
    });
    rows.querySelectorAll("[data-toggle]").forEach((b) => b.onclick = async () => {
      const t = teachers.find((x) => x.id === b.dataset.toggle);
      await dsUpdate("teachers", t.id, { active: t.active === false });
      logActivity(t.active === false ? "Activated teacher" : "Deactivated teacher", { id: t.id }); viewTeachers();
    });
    rows.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("Delete this teacher permanently?")) return;
      await dsDelete("teachers", b.dataset.del);
      logActivity("Deleted teacher", { id: b.dataset.del }); viewTeachers();
    });

    document.getElementById("addTeacherBtn").onclick = () => {
      showModal("Create Teacher", `
        <div class="field"><label>Full name</label><input class="input" id="mName" required /></div>
        <div class="field"><label>Email</label><input class="input" id="mEmail" type="email" required /></div>
        <div class="field"><label>Assign course</label>
          <select class="input" id="mCourse">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select>
        </div>
        <button class="btn btn-gold" id="mSubmit" style="width:100%;">Create &amp; Generate ID/Passcode</button>
      `);
      document.getElementById("mSubmit").onclick = async () => {
        const name = document.getElementById("mName").value.trim();
        const email = document.getElementById("mEmail").value.trim();
        const courseId = document.getElementById("mCourse").value;
        if (!name || !email) return showToast("Please fill all fields.", "err");
        const teacherId = await generateHumanId("TCH", "teachers");
        const passcode = generatePasscode();
        const tid = "t_" + Date.now();
        await dsSet("teachers", tid, { uid: tid, teacherId, name, email, passcode, courseIds: [courseId], active: true });
        logActivity("Created teacher", { name });
        closeModal("modalRoot"); showToast(`Teacher created — ID ${teacherId}`); viewTeachers();
      };
    };
  }

  /* ---------------- STUDENTS ---------------- */
  async function viewStudents() {
    const [students, courses] = await Promise.all([dsList("students"), dsList("courses")]);
    root.innerHTML = `
      <div class="row between" style="margin-bottom:16px;">
        <h2 class="font-display">Students</h2>
        <button class="btn btn-gold btn-sm" id="addStudentBtn"><i class="fa-solid fa-plus"></i> Create Student</button>
      </div>
      <div class="card" style="overflow-x:auto;">
        <table class="data"><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Passcode</th><th>Courses</th><th>Status</th><th></th></tr></thead>
        <tbody id="sRows"></tbody></table>
      </div>`;
    const rows = document.getElementById("sRows");
    rows.innerHTML = students.map((s) => `<tr>
        <td>${s.studentId}</td><td>${s.name}</td><td>${s.email}</td>
        <td><code>${s.passcode}</code></td><td>${(s.courseIds || []).length}</td>
        <td><span class="badge ${s.active === false ? "danger" : "success"}">${s.active === false ? "Inactive" : "Active"}</span></td>
        <td class="row gap-8">
          <button class="btn btn-ghost btn-sm" data-reset="${s.id}"><i class="fa-solid fa-key"></i></button>
          <button class="btn btn-ghost btn-sm" data-toggle="${s.id}"><i class="fa-solid fa-power-off"></i></button>
          <button class="btn btn-ghost btn-sm" data-del="${s.id}"><i class="fa-solid fa-trash" style="color:var(--danger)"></i></button>
        </td></tr>`).join("") || `<tr><td colspan="7" class="muted">No students yet.</td></tr>`;

    rows.querySelectorAll("[data-reset]").forEach((b) => b.onclick = async () => {
      await dsUpdate("students", b.dataset.reset, { passcode: generatePasscode() });
      showToast("Passcode reset."); viewStudents();
    });
    rows.querySelectorAll("[data-toggle]").forEach((b) => b.onclick = async () => {
      const s = students.find((x) => x.id === b.dataset.toggle);
      await dsUpdate("students", s.id, { active: s.active === false });
      viewStudents();
    });
    rows.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("Delete this student permanently?")) return;
      await dsDelete("students", b.dataset.del); viewStudents();
    });

    document.getElementById("addStudentBtn").onclick = () => {
      showModal("Create Student", `
        <div class="field"><label>Full name</label><input class="input" id="mName" required /></div>
        <div class="field"><label>Email</label><input class="input" id="mEmail" type="email" required /></div>
        <div class="field"><label>Enroll in courses</label>
          <select class="input" id="mCourses" multiple size="6">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select>
        </div>
        <button class="btn btn-gold" id="mSubmit" style="width:100%;">Create &amp; Generate ID/Passcode</button>
      `);
      document.getElementById("mSubmit").onclick = async () => {
        const name = document.getElementById("mName").value.trim();
        const email = document.getElementById("mEmail").value.trim();
        const courseIds = Array.from(document.getElementById("mCourses").selectedOptions).map((o) => o.value);
        if (!name || !email) return showToast("Please fill all fields.", "err");
        const studentId = await generateHumanId("STU", "students");
        const passcode = generatePasscode();
        const sid = "s_" + Date.now();
        await dsSet("students", sid, { uid: sid, studentId, name, email, passcode, courseIds, active: true });
        logActivity("Created student", { name });
        closeModal("modalRoot"); showToast(`Student created — ID ${studentId}`); viewStudents();
      };
    };
  }

  /* ---------------- COURSES ---------------- */
  async function viewCourses() {
    const [courses, teachers] = await Promise.all([dsList("courses"), dsList("teachers")]);
    root.innerHTML = `
      <h2 class="font-display" style="margin-bottom:16px;">Courses</h2>
      <div class="grid grid-3">
        ${courses.map((c) => {
          const t = teachers.find((x) => x.id === c.teacherId);
          return `<div class="card" style="padding:18px;">
            <div class="badge" style="margin-bottom:8px;">Course</div>
            <h3 style="margin:0 0 6px;">${c.title}</h3>
            <p class="muted" style="min-height:40px;">${c.description || ""}</p>
            <div class="muted" style="font-size:.8rem;"><i class="fa-solid fa-chalkboard-user"></i> ${t?.name || "Unassigned"}</div>
          </div>`;
        }).join("")}
      </div>`;
  }

  /* ---------------- CONTENT LIBRARY ---------------- */
  async function viewContent() {
    const courses = await dsList("courses");
    root.innerHTML = `
      <div class="row between" style="margin-bottom:16px;">
        <h2 class="font-display">Content Library</h2>
      </div>
      <div class="card" style="padding:20px; margin-bottom:20px;">
        <h3 style="margin-top:0;">Upload content</h3>
        <div class="grid grid-3">
          <div class="field"><label>Course</label>
            <select class="input" id="upCourse">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select>
          </div>
          <div class="field"><label>Type</label>
            <select class="input" id="upType">
              <option value="ebooks">eBook</option><option value="audio">Audio teaching</option>
              <option value="videos">Video</option><option value="assignments">Assignment</option>
              <option value="handbooks">Handbook</option><option value="syllabus">Syllabus</option>
            </select>
          </div>
          <div class="field"><label>Title</label><input class="input" id="upTitle" /></div>
        </div>
        <div class="field"><label>File</label><input class="input" id="upFile" type="file" /></div>
        <button class="btn btn-gold btn-sm" id="upBtn"><i class="fa-solid fa-cloud-arrow-up"></i> Upload to Firebase Storage</button>
        <p class="muted" style="font-size:.78rem; margin-top:8px;">In demo mode the file name and metadata are stored; connect a live Firebase project (see README) to enable real Storage uploads with progress and streaming URLs.</p>
      </div>
      <div class="card" style="padding:0; overflow-x:auto;">
        <table class="data"><thead><tr><th>Type</th><th>Title</th><th>Course</th><th>Uploaded</th><th></th></tr></thead><tbody id="cRows"></tbody></table>
      </div>`;

    document.getElementById("upBtn").onclick = async () => {
      const type = document.getElementById("upType").value;
      const courseId = document.getElementById("upCourse").value;
      const title = document.getElementById("upTitle").value.trim();
      const file = document.getElementById("upFile").files[0];
      if (!title) return showToast("Please enter a title.", "err");
      await dsAdd(type, { courseId, title, fileName: file?.name || null, uploadedBy: sess.uid });
      logActivity(`Uploaded ${type}`, { title });
      showToast("Uploaded."); loadContentRows();
    };
    loadContentRows();

    async function loadContentRows() {
      const types = ["ebooks", "audio", "videos", "assignments", "handbooks", "syllabus"];
      const all = (await Promise.all(types.map((t) => dsList(t).then((arr) => arr.map((a) => ({ ...a, _type: t })))))).flat();
      const tbody = document.getElementById("cRows");
      tbody.innerHTML = all.map((a) => {
        const c = courses.find((x) => x.id === a.courseId);
        return `<tr><td>${a._type}</td><td>${a.title || a.fileName || "—"}</td><td>${c?.title || "—"}</td><td>${fmtDate(a.createdAt)}</td>
          <td><button class="btn btn-ghost btn-sm" data-del="${a._type}:${a.id}"><i class="fa-solid fa-trash" style="color:var(--danger)"></i></button></td></tr>`;
      }).join("") || `<tr><td colspan="5" class="muted">No content uploaded yet.</td></tr>`;
      tbody.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
        const [type, id] = b.dataset.del.split(":");
        await dsDelete(type, id); loadContentRows();
      });
    }
  }

  /* ---------------- EXAM QUESTIONS ---------------- */
  async function viewExams() {
    const courses = await dsList("courses");
    root.innerHTML = `
      <h2 class="font-display" style="margin-bottom:16px;">Exam Questions</h2>
      <div class="card" style="padding:20px; margin-bottom:20px;">
        <div class="grid grid-4">
          <div class="field"><label>Course</label><select class="input" id="eCourse">${courses.map((c) => `<option value="${c.id}">${c.title}</option>`).join("")}</select></div>
          <div class="field"><label>Language</label><select class="input" id="eLang"><option value="en">English</option><option value="yo">Yoruba</option></select></div>
          <div class="field"><label>Type</label><select class="input" id="eType"><option value="objective">Objective</option><option value="theory">Theory</option></select></div>
          <div class="field"><label>Marks</label><input class="input" id="eMarks" type="number" value="1" /></div>
        </div>
        <div class="field"><label>Question</label><textarea class="input" id="eQuestion" rows="2"></textarea></div>
        <div class="field"><label>Options (objective only, comma-separated)</label><input class="input" id="eOptions" placeholder="A. ..., B. ..., C. ..., D. ..." /></div>
        <div class="field"><label>Correct answer</label><input class="input" id="eAnswer" placeholder="e.g. B or full theory rubric" /></div>
        <button class="btn btn-gold btn-sm" id="eAdd"><i class="fa-solid fa-plus"></i> Add Question</button>
      </div>
      <div class="card" style="overflow-x:auto;"><table class="data"><thead><tr><th>Course</th><th>Lang</th><th>Type</th><th>Question</th><th></th></tr></thead><tbody id="eRows"></tbody></table></div>`;
    document.getElementById("eAdd").onclick = async () => {
      const q = document.getElementById("eQuestion").value.trim();
      if (!q) return showToast("Enter a question.", "err");
      await dsAdd("examQuestions", {
        courseId: document.getElementById("eCourse").value, lang: document.getElementById("eLang").value,
        type: document.getElementById("eType").value, marks: Number(document.getElementById("eMarks").value) || 1,
        question: q, options: document.getElementById("eOptions").value.split(",").map((s) => s.trim()).filter(Boolean),
        answer: document.getElementById("eAnswer").value.trim()
      });
      document.getElementById("eQuestion").value = "";
      showToast("Question added."); loadEx();
    };
    loadEx();
    async function loadEx() {
      const [qs, cs] = await Promise.all([dsList("examQuestions"), dsList("courses")]);
      document.getElementById("eRows").innerHTML = qs.map((q) => `<tr>
        <td>${cs.find((c) => c.id === q.courseId)?.title || "—"}</td><td>${q.lang}</td><td>${q.type}</td><td>${q.question}</td>
        <td><button class="btn btn-ghost btn-sm" data-del="${q.id}"><i class="fa-solid fa-trash" style="color:var(--danger)"></i></button></td></tr>`).join("")
        || `<tr><td colspan="5" class="muted">No exam questions yet.</td></tr>`;
      document.querySelectorAll("#eRows [data-del]").forEach((b) => b.onclick = async () => { await dsDelete("examQuestions", b.dataset.del); loadEx(); });
    }
  }

  /* ---------------- ATTENDANCE ---------------- */
  async function viewAttendance() {
    const [att, students, courses] = await Promise.all([dsList("attendance"), dsList("students"), dsList("courses")]);
    root.innerHTML = `
      <div class="row between" style="margin-bottom:16px;"><h2 class="font-display">Attendance</h2>
        <div class="row gap-8"><button class="btn btn-ghost btn-sm" id="expCsv"><i class="fa-solid fa-file-csv"></i> Export CSV</button>
        <button class="btn btn-ghost btn-sm" id="expPrint"><i class="fa-solid fa-print"></i> Print / PDF</button></div>
      </div>
      <div class="card" style="overflow-x:auto;"><table class="data"><thead><tr><th>Student</th><th>Course</th><th>Date</th><th>Duration</th><th>Device</th><th>Synced</th></tr></thead>
      <tbody>${att.map((a) => `<tr><td>${students.find((s) => s.id === a.studentId)?.name || a.studentId}</td>
        <td>${courses.find((c) => c.id === a.courseId)?.title || "—"}</td><td>${fmtDate(a.createdAt)}</td>
        <td>${a.durationSec ? Math.round(a.durationSec / 60) + " min" : "—"}</td><td>${a.device || "—"}</td>
        <td><span class="badge ${a.synced === false ? "danger" : "success"}">${a.synced === false ? "Pending" : "Synced"}</span></td></tr>`).join("")
        || `<tr><td colspan="6" class="muted">No attendance recorded yet.</td></tr>`}</tbody></table></div>`;
    document.getElementById("expCsv").onclick = () => exportCsv("attendance", att);
    document.getElementById("expPrint").onclick = () => window.print();
  }

  /* ---------------- FEEDBACK ---------------- */
  async function viewFeedback() {
    const [fb, courses] = await Promise.all([dsList("feedback"), dsList("courses")]);
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Feedback</h2>
      <div class="grid grid-3">${fb.map((f) => `<div class="card" style="padding:16px;">
        <div class="row between"><span class="badge">${courses.find((c) => c.id === f.courseId)?.title || "General"}</span>
        <span>${"★".repeat(f.rating || 0)}${"☆".repeat(5 - (f.rating || 0))}</span></div>
        <p style="margin:10px 0 0;">${f.comment || ""}</p></div>`).join("") || `<p class="muted">No feedback submitted yet.</p>`}</div>`;
  }

  /* ---------------- QUESTIONS ---------------- */
  async function viewQuestions() {
    const [qs, courses, students] = await Promise.all([dsList("questions"), dsList("courses"), dsList("students")]);
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Student Questions</h2>
      <div class="stack gap-12">${qs.map((q) => `<div class="card" style="padding:16px;">
        <div class="row between muted" style="font-size:.8rem;"><span>${courses.find((c) => c.id === q.courseId)?.title || "—"} · ${students.find((s) => s.id === q.studentId)?.name || "Student"}</span><span>${fmtDate(q.createdAt)}</span></div>
        <p>${q.text}</p>
        <div class="muted" style="font-size:.82rem;">${(q.answers || []).length} answer(s)</div></div>`).join("") || `<p class="muted">No questions yet.</p>`}</div>`;
  }

  /* ---------------- CERTIFICATES ---------------- */
  async function viewCertificates() {
    const [certs, students, courses] = await Promise.all([dsList("certificates"), dsList("students"), dsList("courses")]);
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Certificates</h2>
      <p class="muted" style="margin-bottom:16px;">Certificates are auto-generated (PDF + QR verification code) once a student's final grade is recorded for a course. Full PDF/QR generation requires the <code>pdf-lib</code> and a QR library — see README.</p>
      <div class="card" style="overflow-x:auto;"><table class="data"><thead><tr><th>Student</th><th>Course</th><th>Grade</th><th>Issued</th></tr></thead>
      <tbody>${certs.map((c) => `<tr><td>${students.find((s) => s.id === c.studentId)?.name || "—"}</td><td>${courses.find((x) => x.id === c.courseId)?.title || "—"}</td><td>${c.grade}</td><td>${fmtDate(c.issuedAt)}</td></tr>`).join("")
        || `<tr><td colspan="4" class="muted">No certificates issued yet.</td></tr>`}</tbody></table></div>`;
  }

  /* ---------------- ANNOUNCEMENTS ---------------- */
  async function viewAnnouncements() {
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Announcements</h2>
      <div class="card" style="padding:20px; margin-bottom:20px;">
        <div class="field"><label>Title</label><input class="input" id="anTitle" /></div>
        <div class="field"><label>Message</label><textarea class="input" id="anBody" rows="3"></textarea></div>
        <button class="btn btn-gold btn-sm" id="anSend"><i class="fa-solid fa-bullhorn"></i> Publish &amp; Notify All</button>
      </div>
      <div class="stack gap-12" id="anList"></div>`;
    document.getElementById("anSend").onclick = async () => {
      const title = document.getElementById("anTitle").value.trim();
      const body = document.getElementById("anBody").value.trim();
      if (!title) return showToast("Enter a title.", "err");
      await dsAdd("notifications", { title, body, type: "announcement", toRole: "all", read: false });
      document.getElementById("anTitle").value = ""; document.getElementById("anBody").value = "";
      showToast("Announcement published."); loadAn();
    };
    loadAn();
    async function loadAn() {
      const list = (await dsList("notifications")).filter((n) => n.type === "announcement");
      document.getElementById("anList").innerHTML = list.slice().reverse().map((n) => `<div class="card" style="padding:16px;">
        <strong>${n.title}</strong><p class="muted" style="margin:6px 0 0;">${n.body || ""}</p>
        <div class="muted" style="font-size:.75rem; margin-top:6px;">${fmtDate(n.createdAt)}</div></div>`).join("") || `<p class="muted">No announcements yet.</p>`;
    }
  }

  /* ---------------- LOGS ---------------- */
  async function viewLogs() {
    const logs = (await dsList("activityLogs")).slice().reverse();
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Activity Logs</h2>
      <div class="card" style="overflow-x:auto;"><table class="data"><thead><tr><th>Action</th><th>When</th></tr></thead>
      <tbody>${logs.map((l) => `<tr><td>${l.action}</td><td>${fmtDate(l.createdAt)}</td></tr>`).join("") || `<tr><td colspan="2" class="muted">No activity yet.</td></tr>`}</tbody></table></div>`;
  }

  /* ---------------- SETTINGS ---------------- */
  async function viewSettings() {
    root.innerHTML = `<h2 class="font-display" style="margin-bottom:16px;">Settings</h2>
      <div class="card" style="padding:20px; max-width:480px;">
        <div class="field"><label>College name</label><input class="input" id="stName" value="CAC Good Works Assembly Believers Bible College" /></div>
        <div class="field"><label>Theme</label><select class="input" id="stTheme"><option>Light</option><option>Dark</option><option>Auto</option></select></div>
        <div class="field"><label>Default language</label><select class="input" id="stLang"><option>English</option><option>Yoruba</option></select></div>
        <button class="btn btn-gold btn-sm" id="stSave">Save Settings</button>
      </div>`;
    document.getElementById("stSave").onclick = async () => {
      await dsSet("settings", "global", { collegeName: document.getElementById("stName").value, theme: document.getElementById("stTheme").value, lang: document.getElementById("stLang").value });
      showToast("Settings saved.");
    };
  }

  function showModal(title, bodyHtml) {
    document.getElementById("modalBody").innerHTML = `<div class="row between" style="margin-bottom:14px;"><h3 style="margin:0;">${title}</h3>
      <button class="btn btn-ghost btn-sm" onclick="document.getElementById('modalRoot').classList.remove('open')"><i class="fa-solid fa-xmark"></i></button></div>${bodyHtml}`;
    openModal("modalRoot");
  }
  window.closeModal = closeModal;

  function exportCsv(name, rows) {
    if (!rows.length) return showToast("Nothing to export.", "err");
    const keys = Object.keys(rows[0]);
    const csv = [keys.join(","), ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? "")).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `${name}.csv`; a.click();
  }
}
