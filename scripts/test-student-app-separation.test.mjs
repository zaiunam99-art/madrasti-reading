import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const alias = readFileSync(new URL("../student.html", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
const worker = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const rt = readFileSync(new URL("../curriculum-runtime.js", import.meta.url), "utf8");

test("the root entry is the single unified student-first application", () => {
  assert.match(app, /<title>مدرستي \| التعلّم<\/title>/);
  assert.match(app, /href="\/manifest\.webmanifest"/);
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.id, "/index.html");
  assert.equal(manifest.lang, "ar");
  assert.equal(manifest.dir, "rtl");
  assert.equal(manifest.icons[0].src, "/student-icon.svg");
  assert.match(app, /id="studentGate"/);
  assert.match(app, /id="childView"/);
  assert.match(app, /id="lessonView"/);
});

test("student entry hides guardian controls while preserving legacy recovery data", () => {
  assert.match(app, /id="openGuardian"[^>]*hidden/);
  assert.match(app, /id="guardianPanel"[^>]*hidden/);
  assert.match(app, /#openGuardian,#guardianPanel\{display:none!important\}/);
  assert.match(app, /madrastiGuardianPinHashV1/);
  assert.match(app, /madrasti-unified-backup/);
  assert.match(app, /madrastiStudentProfilesV1/);
  assert.match(app, /madrastiStudentProgressV1/);
  assert.match(app, /madrastiFamilyDemoV2/);
  assert.match(app, /madrastiCompletedLessonsV1/);
});

test("legacy student URL forwards to the unified root application", () => {
  assert.match(alias, /location\.replace\("\/"\)/);
});

test("offline shell caches the unified application and curriculum resources", () => {
  assert.match(worker, /"\/index\.html"/);
  assert.match(worker, /"\/student-icon\.svg"/);
  assert.match(worker, /madrasti-shell-v15/);
  assert.match(worker, /caches\.match\("\/index\.html"\)/);
  assert.match(worker, /"\/curriculum\/grade-1\/reading-2025-2026\/lessons\/unit-01-my-family\.json"/);
  assert.match(worker, /"\/curriculum\/grade-1\/math-2025-2026\/lessons\/chapter-09-lessons-01-04\.json"/);
});

test("the student learning engine remains integrated", () => {
  assert.match(app, /curriculum-runtime\.js/);
  assert.match(app, /function importStudentProfile/);
  assert.match(app, /function exportStudentProgress/);
  assert.match(app, /function startStudent/);
});


test("a student can create a local profile without guardian setup", () => {
  assert.match(app, /id="studentQuickStart"/);
  assert.match(app, /id="quickStudentName"/);
  assert.match(app, /id="quickStudentGrade"/);
  assert.match(app, /id="quickStudentGender"/);
  assert.match(app, /id="quickStudentVoice"/);
  assert.match(app, /name="quickStudentSubject"/);
  assert.match(app, /function createStudentProfile\(event\)/);
  assert.match(app, /dailyCount:3/);
  assert.match(app, /document\.getElementById\("studentQuickStart"\)\.addEventListener\("submit", createStudentProfile\)/);
  assert.match(app, /يُحفظ ملفك وتقدمك على هذا الجهاز فقط/);
  assert.match(app, /المحتوى التفاعلي المتاح حالياً هو القراءة والرياضيات للصف الأول/);
  assert.doesNotMatch(app, /يمكن لولي الأمر إنشاء ملفك/);
});


test("student interface uses a playful game-like visual identity", () => {
  for (const className of [".game-hero", ".game-stats", ".game-stat", ".quest-card", ".lesson-path", ".path-dot"]) {
    assert.ok(app.includes(className), className);
  }
  assert.ok(app.includes("linear-gradient(120deg,#6755d5,#8b67df 58%,#ed83ae)"));
  assert.match(app, /prefers-reduced-motion:reduce/);
  assert.match(rt, /نجوم إنجاز/);
  assert.match(rt, /هيا نلعب!/);
  assert.match(rt, /ابدأ المغامرة/);
  assert.match(rt, /مهمة اليوم/);
});


test("lesson view includes an accessible question progress meter and celebration styling", () => {
  assert.match(app, /id="questionProgressLabel"/);
  assert.match(app, /question-progress-track/);
  assert.ok(app.includes(".celebration"));
  assert.match(rt, /السؤال /);
  assert.match(rt, /notice celebration/);
});

test("mascot reacts warmly to correct and incorrect answers", () => {
  assert.ok(rt.includes("function setTeacherMood(mood, message)"));
  assert.ok(rt.includes('setTeacherMood("happy"'));
  assert.ok(rt.includes('setTeacherMood("encourage"'));
  assert.ok(app.includes("teacher-cheer"));
  assert.ok(app.includes("teacher-nod"));
  assert.ok(app.includes(".mood-happy"));
  assert.ok(app.includes(".mood-encourage"));
});
