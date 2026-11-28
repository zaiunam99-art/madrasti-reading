import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const here = fileURLToPath(new URL(".", import.meta.url));
const runtimeSource = readFileSync(resolve(here, "../curriculum-runtime.js"), "utf8");
const match = runtimeSource.match(/  function questionList\(lesson\) \{[\s\S]*?\n  \}/);

assert.ok(match, "questionList helper must exist");

test("keeps valid activity and quiz objects in curriculum order", () => {
  const activity = { type: "number_entry", answer: 4 };
  const quiz = { type: "multiple_choice", answer: "أ" };
  const sandbox = { lesson: { activities: [activity], quiz: [quiz] } };
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [activity, quiz]);
});

test("ignores null, scalar, and array entries instead of treating them as questions", () => {
  const valid = { type: "number_entry", answer: 3 };
  const sandbox = {
    lesson: {
      activities: [null, "text", 7, ["array"], valid],
      quiz: [false, [], { type: "manual" }]
    }
  };
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [valid, { type: "manual" }]);
});

test("handles missing or non-array question collections safely", () => {
  for (const lesson of [{}, { activities: "bad", quiz: null }, null]) {
    const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson });
    assert.deepEqual(JSON.parse(JSON.stringify(result)), []);
  }
});


test("expands picture graph activities into separately answerable subquestions", () => {
  const graph = {
    type: "read_graph",
    data: { "قطط": 3, "طيور": 5 },
    key: 1,
    questions: [
      { q: "أي الحيوانات أكثر؟", answer: "طيور" },
      { q: "كم عدد القطط؟", answer: 3 }
    ]
  };
  const trailingQuiz = { type: "number_entry", answer: 9 };
  const sandbox = { lesson: { activities: [graph], quiz: [trailingQuiz] } };
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", sandbox);
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain.length, 3);
  assert.deepEqual(plain.slice(0, 2).map(item => item.q), ["أي الحيوانات أكثر؟", "كم عدد القطط؟"]);
  assert.deepEqual(plain.slice(0, 2).map(item => item.answer), ["طيور", 3]);
  assert.deepEqual(plain[0].data, graph.data);
  assert.equal(plain[0].key, 1);
  assert.equal(plain[2].type, "number_entry");
});

test("keeps picture graph activities without subquestions as a single open activity", () => {
  const graph = { type: "read_graph", data: { "تفاح": 2 }, questions: [] };
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson: { activities: [graph] } });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [graph]);
});


test("converts structured before/after and previous/next references into scored checks", () => {
  const activities = [
    { type: "before_after", day: "الخميس", before: "الأربعاء", after: "الجمعة" },
    { type: "previous_next", number: 70, previous: 69, next: 71 }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson: { activities } });
  const plain = JSON.parse(JSON.stringify(result));
  assert.deepEqual(plain.map(item => item.answer), ["الأربعاء", "الجمعة", 69, 71]);
  assert.equal(plain.length, 4);
  assert.match(plain[0].q, /يسبق/);
  assert.match(plain[3].q, /التالي/);
});

test("converts near-double answer objects and ascending sequences into evaluable questions", () => {
  const activities = [
    { type: "double_plus_minus_one", n: 5, answers: { less: 9, double: 10, more: 11 } },
    { type: "order_numbers", numbers: [42, 18, 57, 31], ascending: [18, 31, 42, 57] }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson: { activities } });
  const plain = JSON.parse(JSON.stringify(result));
  assert.deepEqual(plain.slice(0, 3).map(item => item.answer), [9, 10, 11]);
  assert.match(plain[0].q, /ضعف العدد/);
  assert.match(plain[2].q, /ضعف العدد/);
  assert.deepEqual(plain[3].answer, [18, 31, 42, 57]);
  assert.match(plain[3].q, /تصاعدياً/);
});


test("promotes stored make-number and fact-family answer sets into answerable questions", () => {
  const activities = [
    { type: "make_number", target: 6, answers: ["1+5", "2+4", "3+3"] },
    { type: "fact_family", numbers: [1, 4, 5], facts: ["1+4=5", "4+1=5", "5-1=4", "5-4=1"] }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson: { activities } });
  const plain = JSON.parse(JSON.stringify(result));
  assert.deepEqual(plain[0].answer, activities[0].answers);
  assert.deepEqual(plain[1].answer, activities[1].facts);
});


test("uses the stored fraction shade count as an explicit scoring key", () => {
  const activity = { type: "shade_fraction", fraction: "1/4", parts: 4, shade: 1 };
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson: { activities: [activity] } });
  const plain = JSON.parse(JSON.stringify(result));
  assert.deepEqual(plain, [{ ...activity, answer: 1 }]);
  assert.equal(plain[0].answer, activity.shade);
});


test("derives clock face times from structured fields and Arabic-digit prompts", () => {
  const helper = runtimeSource.match(/  function clockTimeParts\(item\) \{[\s\S]*?\n  \}/);
  assert.ok(helper, "clockTimeParts helper must exist");
  const wholeHour = runInNewContext(helper[0] + "\nclockTimeParts(item);", { item: { type: "read_clock", hour: 5, minute: 0 } });
  assert.deepEqual(JSON.parse(JSON.stringify(wholeHour)), { hour: 5, minute: 0 });
  const halfHour = runInNewContext(helper[0] + "\nclockTimeParts(item);", { item: { type: "clock_reading", prompt: "يشير عقرب الساعات إلى ٤ وعقرب الدقائق إلى ٦. ما الوقت؟", answer: "4:30" } });
  assert.deepEqual(JSON.parse(JSON.stringify(halfHour)), { hour: 4, minute: 30 });
  const invalid = runInNewContext(helper[0] + "\nclockTimeParts(item);", { item: { hour: 14, minute: 75 } });
  assert.equal(invalid, null);
});


test("creates answer keys only from valid fraction, clock, and solid-pair references", () => {
  const activities = [
    { type: "shade_fraction", fraction: "1/2", parts: 2, shade: 1 },
    { type: "set_clock", hour: 8, minute: 0 },
    { type: "match_solid_object", pairs: [["قمع", "مخروط"], ["علبة", "مكعب"]] },
    { type: "shade_fraction", fraction: "1/2", parts: 2, shade: 4 },
    { type: "set_clock", hour: 14, minute: 0 }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson: { activities } });
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain[0].answer, 1);
  assert.equal(plain[1].answer, "8:00");
  assert.deepEqual(plain[2].answer, ["مخروط", "مكعب"]);
  assert.equal(plain[3].answer, undefined);
  assert.equal(plain[4].answer, undefined);
});


test("provides meaningful Arabic prompts for clock and practical geometry activities", () => {
  const helper = runtimeSource.match(/  function questionPrompt\(item\) \{[\s\S]*?\n  \}/);
  assert.ok(helper, "questionPrompt helper must exist");
  const readClock = runInNewContext(helper[0] + "\nquestionPrompt(item);", { item: { type: "read_clock" } });
  const matching = runInNewContext(helper[0] + "\nquestionPrompt(item);", { item: { type: "match_solid_object" } });
  const measure = runInNewContext(helper[0] + "\nquestionPrompt(item);", { item: { type: "measure_nonstandard" } });
  assert.match(readClock, /اقرأ الوقت/);
  assert.match(matching, /صِل كل شيء/);
  assert.match(measure, /قِس طول الشيء/);
});


test("converts number-word pairs into the existing interactive matching contract", () => {
  const activities = [{
    type: "match_number_words",
    pairs: [["20", "عشرون"], ["40", "أربعون"], ["80", "ثمانون"]]
  }];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", { lesson: { activities } });
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain.length, 1);
  assert.equal(plain[0].type, "match_solid_object");
  assert.equal(plain[0].q, "صِل كل عدد بالكلمة التي تمثله.");
  assert.deepEqual(plain[0].answer, ["عشرون", "أربعون", "ثمانون"]);
  assert.deepEqual(plain[0].pairs, activities[0].pairs);
});

test("converts valid place-value references and rejects inconsistent digit keys", () => {
  const valid = { type: "place_value", number: 42, expected: { tens: 4, ones: 2 } };
  const invalid = { type: "place_value", number: 42, expected: { tens: 3, ones: 2 } };
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", {
    lesson: { activities: [valid, invalid] }
  });
  const plain = JSON.parse(JSON.stringify(result));
  assert.deepEqual(plain[0].answer, [4, 2]);
  assert.equal(plain[1].answer, undefined);
});

test("matches real grade-one number-word and place-value curriculum records", () => {
  const data = JSON.parse(readFileSync(resolve(here,
    "../curriculum/grade-1/math-2025-2026/lessons/chapter-08-lessons-01-07.json"), "utf8"));
  const numberLesson = data.lessons.find(item => item.title === "قراءة وكتابة العشرات الكاملة حتى 90");
  const numberWords = numberLesson.activities.find(item => item.type === "match_number_words");
  const placeLesson = data.lessons.find(item => item.title === "الأعداد حتى 99: الآحاد والعشرات");
  const placeValue = placeLesson.activities.find(item => item.type === "place_value");
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", {
    lesson: { activities: [numberWords, placeValue] }
  });
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain[0].type, "match_solid_object");
  assert.deepEqual(plain[0].answer, ["عشرون", "أربعون", "ثمانون"]);
  assert.deepEqual(plain[1].answer, [4, 2]);
});

test("provides specific prompts for place-value and number-composition activities", () => {
  const helperStart = runtimeSource.indexOf("  function questionPrompt(item) {");
  const helperEnd = runtimeSource.indexOf("\n  function ", helperStart + 1);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, "questionPrompt helper must exist");
  const helper = runtimeSource.slice(helperStart, helperEnd);
  const placeValue = runInNewContext(helper + "\nquestionPrompt(item);", {
    item: { type: "place_value", number: 42 }
  });
  const compose = runInNewContext(helper + "\nquestionPrompt(item);", {
    item: { type: "compose_number", tens: 5, ones: 3 }
  });
  assert.match(placeValue, /42/);
  assert.match(placeValue, /العشرات/);
  assert.match(compose, /5 عشرات و3 آحاد/);
});

test("promotes only mathematically consistent expected values into scored arithmetic checks", () => {
  const activities = [
    { type: "remove_objects", start: 6, remove: 2, expected: 4 },
    { type: "count_back", start: 6, steps: 2, expected: 4 },
    { type: "count_forward", start: 9, steps: 3, expected: 12 },
    { type: "number_line_add", start: 5, steps: 4, expected: 9 },
    { type: "number_line_subtract", start: 13, steps: 4, expected: 9 },
    { type: "make_ten_add", a: 9, b: 4, expected: 13 },
    { type: "two_digit_add", a: 43, b: 26, expected: 69 },
    { type: "two_digit_subtract", a: 58, b: 23, expected: 35 },
    { type: "count_back", start: 6, steps: 2, expected: 5 }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", {
    lesson: { activities }
  });
  const plain = JSON.parse(JSON.stringify(result));
  assert.deepEqual(plain.slice(0, 8).map(item => item.answer), [4, 4, 12, 9, 9, 13, 69, 35]);
  assert.equal(plain[8].answer, undefined);
});

test("provides specific prompts for patterns, skip-counting, comparison, and two-digit operations", () => {
  const helperStart = runtimeSource.indexOf("  function questionPrompt(item) {");
  const helperEnd = runtimeSource.indexOf("\n  function ", helperStart + 1);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, "questionPrompt helper must exist");
  const helper = runtimeSource.slice(helperStart, helperEnd);
  const prompt = item => runInNewContext(helper + "\nquestionPrompt(item);", { item });
  assert.match(prompt({ type: "complete_pattern", sequence: [10, 20, null, 40] }), /10، 20، ؟، 40/);
  assert.match(prompt({ type: "skip_count", start: 20, step: 2, count: 5, direction: "forward" }), /بمقدار 2/);
  assert.match(prompt({ type: "compare_numbers", a: 36, b: 42 }), /36 و42/);
  assert.match(prompt({ type: "two_digit_add", a: 43, b: 26 }), /43 و26/);
});


test("does not score before/after converters when a reference value is null", () => {
  const activities = [
    { type: "before_after", day: "الخميس", before: null, after: "الجمعة" },
    { type: "previous_next", number: 70, previous: 69, next: null }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", {
    lesson: { activities }
  });
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain.length, 2);
  assert.equal(plain[0].answer, undefined);
  assert.equal(plain[1].answer, undefined);
});


test("uses explicit nonnegative expected values for count-and-combine activities", () => {
  const activities = [
    { type: "count_and_combine", prompt: "ضع 2 من المكعبات، ثم أضف 1. كم أصبح لديك؟", expected: 3 },
    { type: "count_and_combine", prompt: "نشاط ببيانات غير صالحة.", expected: -1 }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", {
    lesson: { activities }
  });
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain[0].answer, 3);
  assert.equal(plain[1].answer, undefined);
});


test("converts visual quantities and picture-graph source data only when valid", () => {
  const activities = [
    { type: "visual_representation", quantity: 7 },
    { type: "build_picture_graph", data: { "تفاح": 3, "موز": 2 }, key: 1 },
    { type: "visual_representation", quantity: 40 },
    { type: "build_picture_graph", data: { "تفاح": 3, "موز": 2 }, key: 2 },
    { type: "build_picture_graph", data: { "تفاح": 31 }, key: 1 }
  ];
  const result = runInNewContext(match[0] + "\nquestionList(lesson);", {
    lesson: { activities }
  });
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain[0].answer, 7);
  assert.deepEqual(plain[1].answer, [3, 2]);
  assert.equal(plain[2].answer, undefined);
  assert.equal(plain[3].answer, undefined);
  assert.equal(plain[4].answer, undefined);
});

test("uses specific instructions for quantity representation and picture graphs", () => {
  const helperStart = runtimeSource.indexOf("  function questionPrompt(item) {");
  const helperEnd = runtimeSource.indexOf("\n  function ", helperStart + 1);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const helper = runtimeSource.slice(helperStart, helperEnd);
  const visual = runInNewContext(helper + "\nquestionPrompt(item);", {
    item: { type: "visual_representation", quantity: 7 }
  });
  const graph = runInNewContext(helper + "\nquestionPrompt(item);", {
    item: { type: "build_picture_graph" }
  });
  assert.match(visual, /7/);
  assert.match(visual, /أشياء منفصلة/);
  assert.match(graph, /مخطط صور/);
});


test("parses valid fraction keys with Arabic digits and rejects malformed fractions", () => {
  const start = runtimeSource.indexOf("  function fractionParts(item) {");
  const end = runtimeSource.indexOf("\n  function ", start + 1);
  assert.ok(start >= 0 && end > start, "fractionParts helper must exist");
  const helper = runtimeSource.slice(start, end);
  const valid = runInNewContext(helper + "\nfractionParts(item);", {
    item: { answer: "1/2" }
  });
  const arabic = runInNewContext(helper + "\nfractionParts(item);", {
    item: { answer: "١/٤" }
  });
  const invalid = runInNewContext(helper + "\nfractionParts(item);", {
    item: { answer: "1/0" }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(valid)), { numerator: 1, denominator: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(arabic)), { numerator: 1, denominator: 4 });
  assert.equal(invalid, null);
});

test("renders dedicated fraction and labeled place-value interfaces", () => {
  assert.ok(runtimeSource.includes('q.type === "identify_fraction"'));
  assert.ok(runtimeSource.includes('q.type === "place_value"'));
  assert.match(runtimeSource, /رقم العشرات/);
  assert.match(runtimeSource, /رقم الآحاد/);
});
