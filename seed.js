import { dsList, dsSet, generatePasscode, DEMO_MODE } from "./datastore.js";

const COURSE_TITLES = [
  "Old Testament Survey",
  "New Testament Survey",
  "Systematic Theology I",
  "Homiletics & Preaching",
  "Church History",
  "Christian Leadership & Pastoral Care",
  "Biblical Hebrew Foundations",
  "Biblical Greek Foundations",
  "Evangelism & Missions",
  "Christian Ethics & Apologetics"
];

export async function seedDemoData() {
  if (!DEMO_MODE) return;
  const courses = await dsList("courses");
  if (courses.length) return; // already seeded

  await dsSet("admins", "admin_demo", {
    uid: "admin_demo", name: "Rev. Dr. Samuel Adeyemi", email: "admin@gwabiblecollege.org",
    password: "Admin@123", role: "admin", createdAt: Date.now()
  });

  const teacherIds = [];
  for (let i = 0; i < COURSE_TITLES.length; i++) {
    const tId = `T${(i + 1).toString().padStart(3, "0")}`;
    const passcode = generatePasscode();
    await dsSet("teachers", tId, {
      uid: tId, teacherId: `GWA-TCH-2026-${(i + 1).toString().padStart(4, "0")}`,
      name: `Teacher ${i + 1} — ${COURSE_TITLES[i].split(" ")[0]}`,
      email: `teacher${i + 1}@gwabiblecollege.org`,
      passcode, courseIds: [`C${i + 1}`], active: true, createdAt: Date.now()
    });
    teacherIds.push(tId);
  }

  for (let i = 0; i < COURSE_TITLES.length; i++) {
    const cId = `C${i + 1}`;
    await dsSet("courses", cId, {
      title: COURSE_TITLES[i],
      description: `A foundational course covering ${COURSE_TITLES[i].toLowerCase()} for ministry preparation.`,
      teacherId: teacherIds[i], createdAt: Date.now()
    });
    await dsSet("syllabus", cId, {
      courseId: cId,
      objectives: ["Understand core concepts", "Apply principles in ministry context", "Complete assessed coursework"],
      weeklyTopics: Array.from({ length: 8 }, (_, w) => `Week ${w + 1}: Topic ${w + 1} of ${COURSE_TITLES[i]}`),
    });
    await dsSet("handbooks", cId, {
      courseId: cId,
      content: `Handbook for ${COURSE_TITLES[i]}: attendance policy, grading scale (A-F), academic integrity, and contact information for the course teacher.`
    });
    await dsSet("ebooks", `EB${i + 1}`, {
      courseId: cId, title: `${COURSE_TITLES[i]} — Core Text`,
      content: sampleChapters(COURSE_TITLES[i]), format: "text", createdAt: Date.now()
    });
  }

  const studentId = "S001";
  const passcode = generatePasscode();
  await dsSet("students", studentId, {
    uid: studentId, studentId: "GWA-STU-2026-0001", name: "Demo Student",
    email: "student@gwabiblecollege.org", passcode,
    courseIds: COURSE_TITLES.map((_, i) => `C${i + 1}`), active: true, createdAt: Date.now()
  });

  console.info("[GWA] Demo data seeded. Student passcode:", passcode);
}

function sampleChapters(title) {
  return [
    { heading: "Chapter 1 — Introduction", body: `This chapter introduces the key themes of ${title}. It sets the historical and theological context students will build on throughout the course, and outlines the learning journey ahead.` },
    { heading: "Chapter 2 — Foundations", body: `Building on the introduction, this chapter lays out the foundational concepts of ${title}, with attention to primary sources and their significance for ministry practice today.` },
    { heading: "Chapter 3 — Application", body: `The final chapter turns to practical application, guiding students to connect the material in ${title} to real pastoral and community settings.` }
  ];
}
