import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const path = new URL("../curriculum/grade-2/math-2025-2026/chapters-index.json", import.meta.url);
const index = JSON.parse(readFileSync(path, "utf8"));
const runtime = readFileSync(new URL("../curriculum-runtime.js", import.meta.url), "utf8");
const grade1Reading = JSON.parse(readFileSync(new URL("../curriculum/grade-1/reading-2025-2026/units-index.json", import.meta.url), "utf8"));
const grade1Math = JSON.parse(readFileSync(new URL("../curriculum/grade-1/math-2025-2026/chapters-index.json", import.meta.url), "utf8"));
const coverageHelper = runtime.match(/  function classifyLessonIndex\(units, isReading\) \{[\s\S]*?\n  \}/);
assert.ok(coverageHelper, "classifyLessonIndex helper must exist");

test("grade 2 mathematics outline has ten ordered chapters and 58 indexed lessons", () => {
  assert.equal(index.grade, 2);
  assert.equal(index.subject, "الرياضيات");
  assert.equal(index.chapters.length, 10);
  assert.deepEqual(index.chapters.map(chapter => chapter.number), [1,2,3,4,5,6,7,8,9,10]);
  assert.equal(index.chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0), 58);
});

test("every indexed lesson has a title and an increasing source page", () => {
  let previousPage = 0;
  for (const chapter of index.chapters) {
    assert.ok(Array.isArray(chapter.lessons) && chapter.lessons.length > 0);
    assert.equal(chapter.status, "outline_verified_lesson_content_not_created");
    for (const lesson of chapter.lessons) {
      assert.ok(lesson.title.trim());
      assert.ok(Number.isInteger(lesson.page) && lesson.page > previousPage);
      previousPage = lesson.page;
    }
  }
});

test("the index clearly distinguishes source verification from authored lesson content", () => {
  assert.match(index.source.verification, /لم يُنزّل الملف/);
  assert.ok(index.notes.some(note => note.includes("لم تُنشأ ملفات دروس")));
});

test("runtime accepts Arabic and numeric primary grades one through six", () => {
  assert.match(runtime, /الأول\|الاول\|اول\|الثاني\|الثانى\|الثالث\|الرابع\|الخامس\|السادس\|\[1-6\]/);
  assert.match(runtime, /"grade-" \+ number/);
  assert.match(runtime, /Number\.isInteger\(number\) && number >= 1 && number <= 6/);
});

test("runtime resolves each grade beneath the shared curriculum root", () => {
  assert.match(runtime, /const ROOT = "\/curriculum"/);
  assert.match(runtime, /ROOT \+ "\/" \+ gradeKey/);
  assert.match(runtime, /classifyLessonIndex\(units, isReading\)/);
  assert.match(runtime, /data\.outlineOnly \|\| data\.incompleteIndex/);
  assert.match(runtime, /فهرس فقط، وليس دروساً تفاعلية مكتملة/);
});

test("grade 2 is correctly identified as an outline-only index", () => {
  const result = runInNewContext(coverageHelper[0] + "\nclassifyLessonIndex(units, false);", { units: index.chapters });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { outlineOnly: true, incompleteIndex: false });
});

test("grade 1 reading and mathematics indexes are not mistaken for outlines", () => {
  const reading = runInNewContext(coverageHelper[0] + "\nclassifyLessonIndex(units, true);", { units: grade1Reading.units });
  const math = runInNewContext(coverageHelper[0] + "\nclassifyLessonIndex(units, false);", { units: grade1Math.chapters });
  assert.deepEqual(JSON.parse(JSON.stringify(reading)), { outlineOnly: false, incompleteIndex: false });
  assert.deepEqual(JSON.parse(JSON.stringify(math)), { outlineOnly: false, incompleteIndex: false });
});

test("partially linked indexes are blocked rather than silently hiding chapters", () => {
  const units = [
    { lessons: [{ title: "درس مرتبط" }], lessonFiles: ["lesson-a.json"] },
    { lessons: [{ title: "درس غير مرتبط" }], lessonFiles: [] }
  ];
  const result = runInNewContext(coverageHelper[0] + "\nclassifyLessonIndex(units, false);", { units });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { outlineOnly: false, incompleteIndex: true });
});
