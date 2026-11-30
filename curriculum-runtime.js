/* Madrasti curriculum runtime — free, static-first, no paid API dependency. */
(() => {
  "use strict";
  const ROOT = "/curriculum";
  const cache = new Map();
  function readCompletedMap() {
    try {
      const raw = localStorage.getItem("madrastiStudentProgressV1");
      if (!raw) return {};
      const value = JSON.parse(raw);
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        console.warn("بنية سجل التقدم المحلي غير صالحة؛ تم تعطيل الكتابة لحماية البيانات.");
        return null;
      }
      return value;
    } catch (error) {
      console.warn("تعذر قراءة سجل التقدم المحلي؛ تم تعطيل الكتابة لحماية البيانات:", error);
      return null;
    }
  }
  function completedLessonIds(progress, childId) {
    const ids = progress && typeof progress === "object" && !Array.isArray(progress)
      ? progress[childId] : null;
    return Array.isArray(ids) ? ids.filter(id => typeof id === "string") : [];
  }
  // Rewards derive from the canonical per-child completion list, so backups and
  // transfers carry them automatically and replaying a lesson never adds stars.
  function rewardSummary(lessonIds) {
    const stars = new Set((Array.isArray(lessonIds) ? lessonIds : [])
      .filter(id => typeof id === "string" && id.length > 0)).size;
    const milestones = [
      { id: "first", threshold: 1, title: "أول نجمة", symbol: "🌟", description: "أكملت أول درس بنجاح" },
      { id: "explorer", threshold: 5, title: "المستكشف الصغير", symbol: "🧭", description: "أكملت خمسة دروس" },
      { id: "champion", threshold: 10, title: "بطل المعرفة", symbol: "🏆", description: "أكملت عشرة دروس" },
      { id: "leader", threshold: 20, title: "قائد الرحلة", symbol: "🚀", description: "أكملت عشرين درساً" }
    ];
    const earned = milestones.filter(item => stars >= item.threshold);
    const next = milestones.find(item => stars < item.threshold) || null;
    return { stars, earned, next };
  }
  function renderRewardJourney(summary) {
    const milestones = [
      { id: "first", threshold: 1, title: "أول نجمة", symbol: "🌟", description: "أكملت أول درس بنجاح" },
      { id: "explorer", threshold: 5, title: "المستكشف الصغير", symbol: "🧭", description: "أكملت خمسة دروس" },
      { id: "champion", threshold: 10, title: "بطل المعرفة", symbol: "🏆", description: "أكملت عشرة دروس" },
      { id: "leader", threshold: 20, title: "قائد الرحلة", symbol: "🚀", description: "أكملت عشرين درساً" }
    ];
    const next = milestones.find(item => summary.stars < item.threshold) || null;
    const previous = [...milestones].reverse().find(item => summary.stars >= item.threshold);
    const progress = next
      ? Math.max(0, Math.min(100, Math.round((summary.stars - (previous?.threshold || 0)) /
          (next.threshold - (previous?.threshold || 0)) * 100)))
      : 100;
    const stations = milestones.map(item => {
      const unlocked = summary.stars >= item.threshold;
      return '<li class="reward-station' + (unlocked ? ' is-unlocked' : '') + '">' +
        '<span class="reward-station-icon" aria-hidden="true">' + (unlocked ? item.symbol : '🔒') + '</span>' +
        '<span class="reward-station-copy"><strong>' + escHtml(item.title) + '</strong>' +
        '<small>' + (unlocked ? 'تم فتح الوسام' : 'عند إكمال ' + item.threshold + ' درساً') + '</small></span>' +
        '<span class="reward-station-state" aria-label="' + (unlocked ? 'مفتوح' : 'مقفل') + '">' +
        (unlocked ? '✓' : item.threshold) + '</span></li>';
    }).join("");
    const nextText = next
      ? 'المحطة التالية: ' + escHtml(next.title) + ' · بقي ' + (next.threshold - summary.stars) + ' درساً'
      : 'وصلت إلى نهاية هذه الرحلة! أنت قائد رائع! 🎉';
    return '<section class="quest-card reward-journey" aria-label="خريطة رحلة النجوم والأوسمة">' +
      '<div class="reward-heading"><strong>🗺️ خريطة مغامرتك</strong><span class="reward-total">⭐ ' + summary.stars + ' نجمة</span></div>' +
      '<p class="reward-intro">كل درس تنجزه يفتح لك محطة جديدة في طريق المعرفة.</p>' +
      '<ol class="reward-route">' + stations + '</ol>' +
      '<div class="reward-progress-label"><span>التقدم نحو المحطة التالية</span><strong>' + progress + '%</strong></div>' +
      '<div class="reward-progress-track" role="progressbar" aria-label="التقدم نحو الوسام التالي" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progress + '">' +
      '<span style="width:' + progress + '%"></span></div>' +
      '<p class="reward-next">' + nextText + '</p></section>';
  }
  function appendCompletedLesson(progress, childId, lessonId) {
    const previous = completedLessonIds(progress, childId);
    return {
      map: { ...(progress && typeof progress === "object" && !Array.isArray(progress) ? progress : {}),
        [childId]: Array.from(new Set([...previous, lessonId])) },
      alreadyCompleted: previous.includes(lessonId)
    };
  }
  const escHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  const normalizeGrade = value => {
    const grade = String(value ?? "").trim()
      .replace(/[٠-٩]/g, digit => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
      .replace(/[۰-۹]/g, digit => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/\s+/g, " ");
    const match = grade.match(/^(?:(?:الصف)\s*)?(الأول|الاول|اول|الثاني|الثانى|الثالث|الرابع|الخامس|السادس|[1-6])(?:\s*(?:الابتدائي|ابتدائي))?$/);
    if (!match) return null;
    const labels = { "الأول":1, "الاول":1, "اول":1, "الثاني":2, "الثانى":2, "الثالث":3, "الرابع":4, "الخامس":5, "السادس":6 };
    const number = labels[match[1]] || Number(match[1]);
    return Number.isInteger(number) && number >= 1 && number <= 6 ? "grade-" + number : null;
  };
  function classifyLessonIndex(units, isReading) {
    const rows = Array.isArray(units)
      ? units.filter(unit => Array.isArray(unit?.lessons) && unit.lessons.length > 0)
      : [];
    const hasFiles = unit => isReading
      ? typeof unit.lessonFile === "string" && unit.lessonFile.trim().length > 0
      : Array.isArray(unit.lessonFiles) && unit.lessonFiles.some(file =>
          typeof file === "string" && file.trim().length > 0);
    const linked = rows.filter(hasFiles).length;
    return {
      outlineOnly: rows.length > 0 && linked === 0,
      incompleteIndex: linked > 0 && linked < rows.length
    };
  }
  async function getJson(path) {
    if (cache.has(path)) return cache.get(path);
    const promise = fetch(path, { headers: { "Accept":"application/json" } })
      .then(response => {
        if (!response.ok) throw new Error("تعذر تحميل " + path + " (" + response.status + ")");
        return response.json();
      });
    cache.set(path, promise);
    try { return await promise; } catch (error) { cache.delete(path); throw error; }
  }
  async function loadSubject(subject, grade) {
    const isReading = ["القراءة", "قراءتي"].includes(String(subject || "").trim());
    const isMath = ["الرياضيات", "رياضيات"].includes(String(subject || "").trim());
    const gradeKey = normalizeGrade(grade);
    if (!gradeKey || (!isReading && !isMath)) {
      return { title:subject, edition:null, units:[], lessons:[], supported:false };
    }
    const base = ROOT + "/" + gradeKey + (isReading ? "/reading-2025-2026/" : "/math-2025-2026/");
    const indexPath = base + (isReading ? "units-index.json" : "chapters-index.json");
    const index = await getJson(indexPath);
    const units = isReading ? index.units : (index.chapters || index.units || []);
    const coverage = classifyLessonIndex(units, isReading);
    if (coverage.outlineOnly || coverage.incompleteIndex) {
      return { title:subject, edition:index.schoolYearLabel || index.edition || "2025-2026",
        units, lessons:[], supported:true, ...coverage };
    }
    const allLessons = [];
    for (const unit of units || []) {
      const files = isReading ? [unit.lessonFile] : (unit.lessonFiles || []);
      for (const file of files.filter(Boolean)) {
        const data = await getJson(base + file);
        const rows = data.lessons || data.sequence || [];
        for (const row of rows) {
          allLessons.push({
            ...row,
            _subject: subject,
            _unitTitle: unit.title || data.unit || data.chapter || "",
            _unitSequence: unit.sequence ?? unit.number ?? 0,
            _edition: data.edition || index.edition || "2025-2026",
            _pages: row.bookPages || row.pages || null,
            _source: file
          });
        }
        const review = data.chapterReview || data.unitReview || data.review;
        const reviewQuestions = review?.assessment || review?.questions || (Array.isArray(review) ? review : []);
        if (Array.isArray(reviewQuestions) && reviewQuestions.length) {
          allLessons.push({
            id: "review-" + (isReading ? "read" : "math") + "-" + (unit.sequence ?? unit.number ?? 0),
            order: 999,
            title: review.title || ("مراجعة " + (unit.title || data.chapter || data.unit || "")),
            objective: "راجع المهارات التي تعلمتها في هذه الوحدة.",
            explanation: ["أجب عن أسئلة المراجعة بهدوء.", "إذا أخطأت، ارجع إلى الدرس المرتبط بالمهارة ثم حاول مرة أخرى."],
            quiz: reviewQuestions,
            _subject: subject,
            _unitTitle: "مراجعة " + (unit.title || data.chapter || data.unit || ""),
            _unitSequence: unit.sequence ?? unit.number ?? 0,
            _edition: data.edition || index.edition || "2025-2026",
            _pages: review.bookPages || review.pages || unit.bookPages || unit.pdfPages || null,
            _source: file,
            _isReview: true
          });
        }
      }
    }
    allLessons.sort((a,b) => (a._unitSequence-b._unitSequence) || ((a.order||0)-(b.order||0)));
    return { title:subject, edition:index.schoolYearLabel || index.edition || "2025-2026",
      units, lessons:allLessons, supported:true, outlineOnly:false };
  }
  function lessonBody(lesson) {
    const scripts = typeof lesson.teacherScript === "string" ? [lesson.teacherScript] :
      (Array.isArray(lesson.teacherScript) ? lesson.teacherScript.map(x => typeof x === "string" ? x : (x?.text || "")) : []);
    const explanations = typeof lesson.explanation === "string" ? [lesson.explanation] :
      (Array.isArray(lesson.explanation) ? lesson.explanation.map(x => typeof x === "string" ? x : (x?.text || "")) : []);
    return (scripts.filter(Boolean).length ? scripts : explanations).map(String).filter(Boolean);
  }
  function lessonExamples(lesson) {
    const rows = Array.isArray(lesson.examples) ? lesson.examples : (lesson.example ? [lesson.example] : []);
    return rows.map(item => {
      if (typeof item === "string") return item;
      if (!item || typeof item !== "object") return "";
      return [item.story, item.word, item.equation, item.question, item.focus ? "نركز على: " + item.focus : "",
        item.answer !== undefined ? "الإجابة: " + item.answer : ""].filter(Boolean).join(" — ");
    }).filter(Boolean);
  }
  function isAlternatingPattern(pattern, minimumItems = 6) {
    return Array.isArray(pattern) && Number.isInteger(minimumItems) &&
      minimumItems >= 4 && pattern.length >= minimumItems &&
      pattern[0] !== pattern[1] &&
      pattern.every((color, index) => color === pattern[index % 2]);
  }
  function questionList(lesson) {
    const quiz = Array.isArray(lesson?.quiz) ? lesson.quiz : [];
    const activities = Array.isArray(lesson?.activities) ? lesson.activities : [];
    return [...activities, ...quiz]
      .filter(item => item && typeof item === "object" && !Array.isArray(item))
      .flatMap(item => {
        if (item.type === "read_graph" && Array.isArray(item.questions) && item.questions.length) {
          return item.questions
            .filter(question => question && typeof question === "object" && !Array.isArray(question))
            .map(question => ({
              ...item,
              ...question,
              type: "read_graph",
              q: question.q || question.prompt || question.question || question.instruction || "أجب عن السؤال المتعلق بمخطط الصور."
            }));
        }
        if (item.type === "shade_fraction" && Number.isInteger(item.parts) && item.parts >= 2 &&
            Number.isInteger(item.shade) && item.shade >= 0 && item.shade <= item.parts) {
          return [{ ...item, answer: item.shade }];
        }
        if (item.type === "set_clock" && Number.isInteger(item.hour) && item.hour >= 1 && item.hour <= 12 &&
            Number.isInteger(item.minute) && item.minute >= 0 && item.minute < 60) {
          return [{ ...item, answer: String(item.hour) + ":" + String(item.minute).padStart(2, "0") }];
        }
        if (item.type === "match_solid_object" && Array.isArray(item.pairs) && item.pairs.length &&
            item.pairs.every(pair => Array.isArray(pair) && pair.length === 2)) {
          return [{ ...item, answer: item.pairs.map(pair => pair[1]) }];
        }
        if (item.type === "match_number_words" && Array.isArray(item.pairs) && item.pairs.length &&
            item.pairs.every(pair => Array.isArray(pair) && pair.length === 2)) {
          return [{
            ...item,
            type: "match_solid_object",
            q: item.q || "صِل كل عدد بالكلمة التي تمثله.",
            answer: item.pairs.map(pair => pair[1])
          }];
        }
        if (item.type === "visual_representation" && Number.isInteger(item.quantity) &&
            item.quantity >= 0 && item.quantity <= 30) {
          return [{ ...item, answer: item.quantity }];
        }
        if (item.type === "build_picture_graph" && item.data && typeof item.data === "object" &&
            !Array.isArray(item.data) && Number.isInteger(item.key) && item.key > 0) {
          const entries = Object.entries(item.data);
          if (entries.length && entries.every(([, amount]) =>
              Number.isInteger(amount) && amount >= 0 && amount % item.key === 0 && amount / item.key <= 30)) {
            return [{ ...item, answer: entries.map(([, amount]) => amount) }];
          }
        }
        if (item.type === "count_and_combine" && Number.isInteger(item.expected) && item.expected >= 0) {
          return [{ ...item, answer: item.expected }];
        }
        const arithmeticExpected = {
          remove_objects: Number.isInteger(item.start) && Number.isInteger(item.remove) && item.remove >= 0 && item.remove <= item.start ? item.start - item.remove : null,
          count_back: Number.isInteger(item.start) && Number.isInteger(item.steps) && item.steps >= 0 && item.steps <= item.start ? item.start - item.steps : null,
          count_forward: Number.isInteger(item.start) && Number.isInteger(item.steps) && item.steps >= 0 ? item.start + item.steps : null,
          number_line_add: Number.isInteger(item.start) && Number.isInteger(item.steps) && item.steps >= 0 ? item.start + item.steps : null,
          number_line_subtract: Number.isInteger(item.start) && Number.isInteger(item.steps) && item.steps >= 0 && item.steps <= item.start ? item.start - item.steps : null,
          make_ten_add: Number.isInteger(item.a) && Number.isInteger(item.b) ? item.a + item.b : null,
          two_digit_add: Number.isInteger(item.a) && Number.isInteger(item.b) && item.a >= 0 && item.a <= 99 && item.b >= 0 && item.b <= 99 ? item.a + item.b : null,
          two_digit_subtract: Number.isInteger(item.a) && Number.isInteger(item.b) && item.a >= item.b && item.a <= 99 && item.b >= 0 ? item.a - item.b : null
        };
        if (Object.hasOwn(arithmeticExpected, item.type) && Number.isInteger(item.expected) &&
            Number.isInteger(arithmeticExpected[item.type]) && arithmeticExpected[item.type] === item.expected) {
          return [{ ...item, answer: item.expected }];
        }
        if (item.type === "place_value" && item.expected && typeof item.expected === "object" &&
            Number.isInteger(item.number) && item.number >= 0 && item.number <= 99 &&
            Number.isInteger(item.expected.tens) && item.expected.tens >= 0 && item.expected.tens <= 9 &&
            Number.isInteger(item.expected.ones) && item.expected.ones >= 0 && item.expected.ones <= 9 &&
            Math.floor(item.number / 10) === item.expected.tens && item.number % 10 === item.expected.ones) {
          return [{ ...item, answer: [item.expected.tens, item.expected.ones] }];
        }
        if (item.type === "make_number" && Array.isArray(item.answers) && item.answers.length) {
          return [{ ...item, answer: item.answers }];
        }
        if (item.type === "fact_family" && Array.isArray(item.facts) && item.facts.length) {
          return [{ ...item, answer: item.facts }];
        }
        if (item.type === "before_after" && item.before != null && item.after != null) {
          return [
            { ...item, q: "ما اليوم الذي يسبق " + String(item.day || "هذا اليوم") + "؟", answer: item.before },
            { ...item, q: "ما اليوم الذي يلي " + String(item.day || "هذا اليوم") + "؟", answer: item.after }
          ];
        }
        if (item.type === "previous_next" && item.previous != null && item.next != null) {
          return [
            { ...item, q: "ما العدد السابق للعدد " + String(item.number) + "؟", answer: item.previous },
            { ...item, q: "ما العدد التالي للعدد " + String(item.number) + "؟", answer: item.next }
          ];
        }
        if (item.type === "double_plus_minus_one" && item.answers && typeof item.answers === "object") {
          return [
            { ...item, q: "ما العدد الأقل بواحد من ضعف العدد " + String(item.n) + "؟", answer: item.answers.less },
            { ...item, q: "ما ضعف العدد " + String(item.n) + "؟", answer: item.answers.double },
            { ...item, q: "ما العدد الأكبر بواحد من ضعف العدد " + String(item.n) + "؟", answer: item.answers.more }
          ].filter(question => question.answer !== undefined && question.answer !== null);
        }
        if (item.type === "order_numbers" && Array.isArray(item.ascending) && item.ascending.length) {
          return [{ ...item, q: "رتّب الأعداد الآتية تصاعدياً: " + (Array.isArray(item.numbers) ? item.numbers.join("، ") : ""), answer: item.ascending }];
        }
        return [item];
      });
  }
  function clockTimeParts(item) {
    if (!item || typeof item !== "object") return null;
    const directHour = Number.isInteger(item.hour) ? item.hour : null;
    const directMinute = Number.isInteger(item.minute) ? item.minute : null;
    if (directHour !== null && directMinute !== null &&
        directHour >= 1 && directHour <= 12 && directMinute >= 0 && directMinute < 60) {
      return { hour: directHour, minute: directMinute };
    }
    const normalizeDigits = value => String(value).replace(/[٠-٩]/g, digit => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
      .replace(/[۰-۹]/g, digit => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit));
    for (const candidate of [item.prompt, item.q, item.answer]) {
      const match = normalizeDigits(candidate ?? "").match(/(?:^|\D)(\d{1,2})\s*:\s*(\d{2})(?:\D|$)/);
      if (!match) continue;
      const hour = Number(match[1]), minute = Number(match[2]);
      if (hour >= 1 && hour <= 12 && minute >= 0 && minute < 60) return { hour, minute };
    }
    return null;
  }
  function masteryRequirement(lesson) {
    const questions = questionList(lesson);
    const evaluableCount = questions.filter(item =>
      Object.prototype.hasOwnProperty.call(item, "answer") && item.answer !== undefined && item.answer !== null
    ).length;
    const mastery = lesson?.mastery && typeof lesson.mastery === "object" ? lesson.mastery : {};
    const configuredRequired = mastery.requiredCorrect;
    const configuredChecks = mastery.totalChecks;
    const requiredCorrect = Number.isInteger(configuredRequired) && configuredRequired >= 0
      ? configuredRequired : (configuredRequired === undefined ? evaluableCount : -1);
    const totalChecks = Number.isInteger(configuredChecks) && configuredChecks >= 0
      ? configuredChecks : (configuredChecks === undefined ? requiredCorrect : -1);
    return { requiredCorrect, totalChecks, evaluableCount,
      valid: evaluableCount > 0 && requiredCorrect >= 0 && totalChecks >= 1 && requiredCorrect <= totalChecks && totalChecks <= evaluableCount };
  }
  function questionPrompt(item) {
    const explicit = item.q || item.prompt || item.question || item.instruction || item.task;
    if (explicit) return String(explicit);
    const value = key => item[key] === undefined || item[key] === null ? "" : String(item[key]);
    switch (item.type) {
      case "make_number": return "كوّن العدد " + value("target") + " بطرق مختلفة، ثم اذكر عمليات الجمع المناسبة.";
      case "remove_objects": return "ابدأ بالعدد " + value("start") + "، ثم أزل " + value("remove") + " أشياء. كم يتبقى؟";
      case "count_back": return "ابدأ من " + value("start") + " وعدّ إلى الخلف " + value("steps") + " خطوات. إلى أي عدد تصل؟";
      case "count_forward": return "ابدأ من " + value("start") + " وعدّ إلى الأمام " + value("steps") + " خطوات.";
      case "number_line_add": return "ابدأ من " + value("start") + " على خط الأعداد، وتقدّم " + value("steps") + " خطوات. ما العدد الذي تصل إليه؟";
      case "number_line_subtract": return "ابدأ من " + value("start") + " على خط الأعداد، وارجع " + value("steps") + " خطوات. ما العدد الذي تصل إليه؟";
      case "fact_family": return "استخدم الأعداد " + (Array.isArray(item.numbers) ? item.numbers.join("، ") : "") + " لتكوين حقائق الجمع والطرح المترابطة.";
      case "double_plus_minus_one": return "للعدد " + value("n") + "، أوجد العدد الأقل بواحد، والضعف، والعدد الأكبر بواحد.";
      case "make_ten_add": return "أوجد ناتج " + value("a") + " + " + value("b") + " باستعمال استراتيجية تكوين العشرة.";
      case "before_after": return "اليوم هو " + value("day") + ". ما اليوم الذي يسبقه وما اليوم الذي يليه؟";
      case "sequence_days": return "رتّب أيام الأسبوع ترتيباً صحيحاً، وابدأ بيوم السبت.";
      case "read_clock": return "اقرأ الوقت الذي تشير إليه عقارب الساعة، ثم اكتب الإجابة.";
      case "clock_reading": return "تدرّب على قراءة الساعة التعليمية، ثم اكتب الوقت الذي تشير إليه.";
      case "match_solid_object": return "صِل كل شيء بالمجسم الهندسي الذي يشبهه.";
      case "match_number_words": return "صِل كل عدد بالكلمة التي تمثله.";
      case "measure_nonstandard": return "قِس طول الشيء باستعمال وحدات متساوية، ثم سجّل عدد الوحدات.";
      case "set_clock": return "استخدم ساعة تعليمية لتمثيل الوقت المطلوب، مع وضع عقربي الساعات والدقائق في موضعيهما.";
      case "shade_fraction": return "قسّم الشكل إلى " + value("parts") + " أجزاء متساوية، ولوّن " + value("shade") + " جزءاً لتمثيل الكسر " + value("fraction") + ".";
      case "identify_fraction": return "انظر إلى الأجزاء الممثلة، ثم حدّد الكسر الذي يعبّر عن الجزء المطلوب.";
      case "place_value": return "للعدد " + value("number") + "، اكتب رقم العشرات ثم رقم الآحاد في الخانتين المخصصتين.";
      case "compose_number": return "كوّن عدداً من " + value("tens") + " عشرات و" + value("ones") + " آحاد، ثم اكتب العدد الناتج.";
      case "two_digit_add": return "أوجد ناتج جمع " + value("a") + " و" + value("b") + "، مع جمع الآحاد والعشرات كلٌّ على حدة.";
      case "two_digit_subtract": return "أوجد ناتج طرح " + value("b") + " من " + value("a") + "، مع طرح الآحاد والعشرات كلٌّ على حدة.";
      case "tens_add": return "اجمع " + value("a") + " و" + value("b") + " من العشرات الكاملة.";
      case "tens_subtract": return "اطرح " + value("b") + " من " + value("a") + " باستعمال العشرات الكاملة.";
      case "compare_numbers": return "قارن بين العددين " + value("a") + " و" + value("b") + "، واكتب علامة المقارنة المناسبة.";
      case "complete_pattern": return "أكمل النمط العددي الآتي، واكتب العدد الناقص: " + (Array.isArray(item.sequence) ? item.sequence.map(value => value === null ? "؟" : value).join("، ") : "");
      case "skip_count": return "ابدأ من " + value("start") + "، وعدّ قفزاً بمقدار " + value("step") + "، " + value("count") + " مرات " + (item.direction === "backward" ? "إلى الخلف" : "إلى الأمام") + ". اكتب الأعداد التي تصل إليها."
      case "make_ten": return "استخدم تكوين العشرة لتسهيل عملية الجمع.";
      case "draw_model": return "مثّل المسألة بالرسم أو باستعمال أشياء محسوسة، ثم اشرح كيف وصلت إلى الإجابة.";
      case "build_picture_graph": case "collect_and_graph": return "نظّم البيانات في مخطط صور، ثم اقرأ النتائج وقارن بينها.";
      case "read_graph": return "اقرأ مخطط الصور، ثم أجب عن الأسئلة المتعلقة بالبيانات.";
      case "visual_representation": return Number.isInteger(item.quantity) ? "مثّل العدد " + value("quantity") + " بأشياء منفصلة، ثم تحقق من عددها." : "مثّل الكمية بالرسم أو بأشياء محسوسة، ثم وضّح ما تلاحظه.";
      case "trace_numeral": return "تتبّع كتابة الرقم بهدوء، ثم اكتبه بنفسك.";
      case "picture_talk": return "تأمّل الصورة، واذكر ما تراه، ثم كوّن جملة تصفها.";
      case "listening": return "استمع جيداً إلى المعلم أو ولي الأمر، ثم أجب عمّا فهمته.";
      case "picture_observation": return "لاحظ تفاصيل الصورة، واذكر الأشياء أو الاختلافات التي تلاحظها.";
      default:
        if (item.expected !== undefined) return "المطلوب: " + value("expected") + ". نفّذ النشاط واشرح طريقتك.";
        if (item.goal !== undefined) return "حاول الوصول إلى الهدف: " + value("goal") + "، ثم اشرح إجابتك.";
        return "نفّذ النشاط مع المعلم أو ولي الأمر، ثم اشرح ما تعلمته.";
    }
  }
  function answerLabel(choice) {
    if (choice && typeof choice === "object") return choice.label ?? choice.value ?? choice.quantity ?? JSON.stringify(choice);
    return String(choice);
  }
  function normalizedAnswer(value) {
    return String(value ?? "")
      .replace(/[٠-٩]/g, digit => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
      .replace(/[۰-۹]/g, digit => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
      .replace(/[\u064B-\u065F\u0670ـ]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }
  function choiceMatches(choice, answer) {
    const values = choice && typeof choice === "object"
      ? [choice.label, choice.value, choice.quantity, choice.id].filter(value => value !== undefined)
      : [choice];
    if (Array.isArray(answer)) return answer.some(item => values.some(value => normalizedAnswer(value) === normalizedAnswer(item)));
    return values.some(value => normalizedAnswer(value) === normalizedAnswer(answer));
  }
  function displayChoice(choice) {
    if (choice && typeof choice === "object") return choice.label ?? choice.value ?? choice.quantity ?? "خيار";
    return String(choice);
  }
  function pagesLabel(pages) {
    if (!Array.isArray(pages) || !pages.length) return "";
    return "صفحات الكتاب: " + (pages.length > 1 ? pages[0] + "–" + pages[1] : pages[0]);
  }
  function makeTeacher() {
    let el = document.getElementById("teacherAvatar");
    if (el) return el;
    const box = document.querySelector("#lessonView .lessonbox");
    if (!box) return null;
    el = document.createElement("div");
    el.id = "teacherAvatar";
    el.className = "teacher";
    el.innerHTML = `<div class="teacher-character" role="img" aria-label="شخصية المعلم التعليمية">
      <svg viewBox="0 0 160 200" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="teacher-shirt" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#69c6a0"/><stop offset="1" stop-color="#247a60"/></linearGradient>
          <linearGradient id="teacher-face" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#ffe1b7"/><stop offset="1" stop-color="#e9ad7d"/></linearGradient>
        </defs>
        <ellipse cx="80" cy="190" rx="42" ry="7" fill="#173e3020"/>
        <path d="M56 143 51 177q-1 8 7 9h13l8-36M91 150l8 36h13q8-1 6-9l-9-39" fill="#355b91"/>
        <path d="M48 181q-7 4-4 10h29q4-8-4-11M98 190h30q4-8-5-11l-17-1Z" fill="#f4c76f" stroke="#b78039" stroke-width="2"/>
        <path d="M43 83q-9 5-12 27l-8 25q-2 8 6 11 7 2 10-6l13-26M117 83q9 5 12 27l8 25q2 8-6 11-7 2-10-6l-13-26" fill="url(#teacher-shirt)" stroke="#1c684f" stroke-width="3" stroke-linejoin="round"/>
        <path class="teacher-clothes" d="M52 78q28-18 56 0l10 65q-38 19-76 0Z" fill="url(#teacher-shirt)" stroke="#1c684f" stroke-width="3"/>
        <path d="M70 73h20v16H70z" fill="#e7ad7e"/>
        <path d="M45 46q0-35 35-35t35 35v20q0 36-35 36T45 66Z" fill="url(#teacher-face)" stroke="#b97b56" stroke-width="2"/>
        <path d="M43 51q-7-40 37-43 43 2 39 42-8-9-15-24-16 16-52 17l-9 8Z" fill="#563b31"/>
        <path d="M58 58q8-7 16 0M88 58q8-7 16 0" fill="none" stroke="#51372e" stroke-width="3" stroke-linecap="round"/>
        <circle cx="67" cy="62" r="3.5" fill="#273b42"/><circle cx="96" cy="62" r="3.5" fill="#273b42"/>
        <path class="teacher-mouth" d="M72 78q8 8 16 0" fill="none" stroke="#9b4d43" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M62 111q18 11 36 0" fill="none" stroke="#f5d27e" stroke-width="4" stroke-linecap="round"/>
        <path d="M69 123h22v20H69z" fill="#f5d27e" stroke="#c79543" stroke-width="2"/>
        <path d="M74 128h12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <path d="M34 120q-8 6-8 15M126 120q8 6 8 15" fill="none" stroke="#f4c76f" stroke-width="5" stroke-linecap="round"/>
      </svg>
    </div><div class="teacher-copy"><strong id="teacherName">المعلّم الصغير</strong><div class="muted" id="teacherMood">أنا هنا لأساعدك على التعلّم 🌟</div></div>`;
    box.insertBefore(el, box.firstChild);
    return el;
  }
  function setTeacherSpeaking(on) {
    const el = makeTeacher();
    if (el) el.classList.toggle("speaking", Boolean(on));
  }
  function setTeacherMood(mood, message) {
    const el = makeTeacher();
    const label = document.getElementById("teacherMood");
    if (el) {
      el.classList.remove("mood-happy", "mood-encourage", "mood-ready");
      el.classList.add("mood-" + (["happy", "encourage", "ready"].includes(mood) ? mood : "ready"));
    }
    if (label && message) label.textContent = message;
  }
  function createSpeechLifecycle() {
    let generation = 0;
    return {
      begin() { return ++generation; },
      cancel() { return ++generation; },
      isCurrent(token) { return token === generation; }
    };
  }
  const speechLifecycle = createSpeechLifecycle();
  function cancelSpeech() {
    speechLifecycle.cancel();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setTeacherSpeaking(false);
  }
  function selectArabicVoice(voices) {
    const arabicVoices = (Array.isArray(voices) ? voices : [])
      .filter(voice => /^ar(?:-|$)/i.test(String(voice.lang || "")) &&
        !/^ar-IQ(?:-|$)/i.test(String(voice.lang || "")));
    return arabicVoices.find(voice => /^ar-SA(?:-|$)/i.test(voice.lang)) ||
      arabicVoices.find(voice => /^ar$/i.test(voice.lang)) ||
      arabicVoices[0] || null;
  }
  function speakQuestion(text) {
    const feedback = document.getElementById("feedback");
    cancelSpeech();
    if (active?.voice === "none") {
      if (feedback) feedback.textContent = "الصوت مكتوم حسب إعدادات ولي الأمر. يمكنك قراءة السؤال.";
      return;
    }
    if (!("speechSynthesis" in window)) {
      if (feedback) feedback.textContent = "الصوت غير متاح في هذا المتصفح. اقرأ السؤال المعروض ثم تابع.";
      return;
    }
    const generation = speechLifecycle.begin();
    utterance = new SpeechSynthesisUtterance(String(text || ""));
    const voices = speechSynthesis.getVoices();
    utterance.voice = selectArabicVoice(voices);
    utterance.lang = utterance.voice?.lang || "ar-SA";
    utterance.rate = active?.voice === "slow" ? 0.72 : 0.88;
    utterance.onstart = () => { if (speechLifecycle.isCurrent(generation)) setTeacherSpeaking(true); };
    utterance.onend = utterance.onerror = () => { if (speechLifecycle.isCurrent(generation)) setTeacherSpeaking(false); };
    speechSynthesis.speak(utterance);
  }
  let current = null, questionIndex = 0, score = 0, assessedCount = 0, answered = new Set(), resolved = new Set(), utterance = null;
  function fractionParts(item) {
    const normalizeDigits = value => String(value ?? "")
      .replace(/[٠-٩]/g, digit => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
      .replace(/[۰-۹]/g, digit => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit));
    const match = normalizeDigits(item?.answer).trim().match(/^(\d+)\s*\/\s*(\d+)$/);
    if (!match) return null;
    const numerator = Number(match[1]);
    const denominator = Number(match[2]);
    if (!Number.isInteger(numerator) || !Number.isInteger(denominator) ||
        denominator < 2 || denominator > 12 || numerator < 1 || numerator > denominator) return null;
    return { numerator, denominator };
  }

  function renderQuestion(autoSpeak = true) {
    cancelSpeech();
    setTeacherMood("ready", "هيا نكتشف الإجابة معاً! ✨");
    const lesson = current;
    const qs = questionList(lesson);
    const q = qs[questionIndex];
    const qTitle = document.getElementById("questionText");
    const answers = document.getElementById("answers");
    const feedback = document.getElementById("feedback");
    const finish = document.getElementById("finishLesson");
    const progressLabel = document.getElementById("questionProgressLabel");
    const progressBar = document.getElementById("questionProgressBar");
    if (progressLabel) progressLabel.textContent = q ? "السؤال " + (questionIndex + 1) + " من " + qs.length : "أكملت أنشطة هذا الدرس";
    if (progressBar) progressBar.style.width = (qs.length ? Math.min(100, questionIndex / qs.length * 100) : 100) + "%";
    answers.innerHTML = "";
    if (!q) {
      const requirement = masteryRequirement(lesson);
      qTitle.textContent = "انتهت أنشطة هذا الدرس";
      answers.innerHTML = '<p class="muted">أحسنت! راجع الشرح والأمثلة، ثم تحقق من إتقان المهارات المطلوبة.</p>';
      const masteryMet = requirement.valid && score >= requirement.requiredCorrect && assessedCount >= requirement.totalChecks;
      finish.disabled = !masteryMet;
      finish.textContent = masteryMet ? "إكمال الدرس ⭐" : "لم يكتمل الإتقان بعد";
      if (!requirement.valid) {
        feedback.textContent = "توجد مشكلة في إعداد تقييم هذا الدرس؛ عدد الأسئلة القابلة للتقييم أقل من متطلبات الإتقان. لن نسجل إكماله قبل مراجعة المحتوى.";
        feedback.style.color = "#a45a22";
      } else if (!masteryMet) {
        feedback.textContent = "تحتاج إلى الإجابة الصحيحة عن " + requirement.requiredCorrect +
          " أسئلة على الأقل، وإكمال " + requirement.totalChecks + " من فحوص الدرس قبل اعتماده.";
        feedback.style.color = "#a45a22";
      } else {
        feedback.textContent = "أحسنت! حققت متطلبات الإتقان لهذا الدرس.";
        feedback.style.color = "var(--g)";
      }
      return;
    }
    const questionText = questionPrompt(q);
    qTitle.textContent = questionText;
    feedback.textContent = "";
    finish.disabled = true;
    if (q.type === "read_clock" || q.type === "clock_reading") {
      const time = clockTimeParts(q);
      if (time) {
        const ns = "http://www.w3.org/2000/svg";
        const face = document.createElementNS(ns, "svg");
        face.setAttribute("viewBox", "0 0 200 200");
        face.setAttribute("width", "min(100%, 240px)");
        face.setAttribute("role", "img");
        face.setAttribute("aria-label", "ساعة تعليمية تعرض " + time.hour + ":" + String(time.minute).padStart(2, "0"));
        face.style.display = "block";
        face.style.margin = "12px auto";
        const circle = document.createElementNS(ns, "circle");
        circle.setAttribute("cx", "100"); circle.setAttribute("cy", "100");
        circle.setAttribute("r", "82"); circle.setAttribute("fill", "#fff8e8");
        circle.setAttribute("stroke", "#58718a"); circle.setAttribute("stroke-width", "4");
        face.appendChild(circle);
        for (let number = 1; number <= 12; number++) {
          const angle = (number * 30 - 90) * Math.PI / 180;
          const label = document.createElementNS(ns, "text");
          label.setAttribute("x", String(100 + Math.cos(angle) * 65));
          label.setAttribute("y", String(105 + Math.sin(angle) * 65));
          label.setAttribute("text-anchor", "middle");
          label.setAttribute("font-size", "15");
          label.setAttribute("font-weight", "700");
          label.setAttribute("fill", "#29445d");
          label.textContent = String(number);
          face.appendChild(label);
        }
        const hand = (length, angle, width, color) => {
          const line = document.createElementNS(ns, "line");
          line.setAttribute("x1", "100"); line.setAttribute("y1", "100");
          line.setAttribute("x2", String(100 + Math.cos(angle) * length));
          line.setAttribute("y2", String(100 + Math.sin(angle) * length));
          line.setAttribute("stroke", color); line.setAttribute("stroke-width", String(width));
          line.setAttribute("stroke-linecap", "round");
          face.appendChild(line);
        };
        const minuteAngle = (time.minute * 6 - 90) * Math.PI / 180;
        const hourAngle = (((time.hour % 12) + time.minute / 60) * 30 - 90) * Math.PI / 180;
        hand(39, hourAngle, 7, "#315b85");
        hand(58, minuteAngle, 4, "#d17b36");
        const pin = document.createElementNS(ns, "circle");
        pin.setAttribute("cx", "100"); pin.setAttribute("cy", "100");
        pin.setAttribute("r", "5"); pin.setAttribute("fill", "#29445d");
        face.appendChild(pin);
        answers.appendChild(face);
      }
    }
    const options = Array.isArray(q.choices) ? q.choices : (Array.isArray(q.options) ? q.options : []);
    const spokenQuestion = [questionText, options.length ? "الخيارات: " + options.map(displayChoice).join("، ") : ""]
      .filter(Boolean).join(". ");
    const listen = document.createElement("button");
    listen.type = "button";
    listen.className = "alt";
    listen.textContent = "🔊 استمع إلى السؤال";
    listen.setAttribute("aria-label", "استمع إلى السؤال والخيارات");
    listen.addEventListener("click", () => speakQuestion(spokenQuestion));
    answers.appendChild(listen);
    finish.textContent = "إكمال الدرس ⭐";
if (q.type === "shade_fraction") {
      const parts = Number.isInteger(q.parts) && q.parts >= 2 ? Math.min(q.parts, 12) : 0;
      const shade = Number.isInteger(q.shade) && q.shade >= 0 ? q.shade : -1;
      const instruction = document.createElement("p");
      instruction.className = "muted";
      instruction.textContent = parts && shade >= 0 && shade <= parts
        ? "اختر " + shade + " من " + parts + " أجزاء متساوية لتمثيل الكسر " + String(q.fraction || "") + "."
        : "تعذر عرض هذا التمثيل؛ بيانات عدد الأجزاء غير صالحة.";
      answers.appendChild(instruction);
      if (parts && shade >= 0 && shade <= parts) {
        const pieces = document.createElement("div");
        pieces.className = "fraction-pieces";
        pieces.style.display = "grid";
        pieces.style.gridTemplateColumns = "repeat(" + Math.min(parts, 4) + ", minmax(48px, 1fr))";
        pieces.style.gap = "8px";
        pieces.style.maxWidth = "360px";
        const selected = new Set();
        const controls = [];
        const count = document.createElement("p");
        count.className = "muted";
        const updateCount = () => { count.textContent = "الأجزاء المختارة: " + selected.size + " من " + parts; };
        for (let index = 0; index < parts; index++) {
          const piece = document.createElement("button");
          piece.type = "button";
          piece.className = "alt";
          piece.textContent = "الجزء " + (index + 1);
          piece.setAttribute("aria-pressed", "false");
          piece.setAttribute("aria-label", "الجزء " + (index + 1) + " غير مظلل");
          piece.style.minHeight = "64px";
          piece.style.border = "2px solid #8b9aad";
          piece.style.background = "#fff";
          piece.addEventListener("click", () => {
            if (selected.has(index)) selected.delete(index);
            else selected.add(index);
            const active = selected.has(index);
            piece.setAttribute("aria-pressed", String(active));
            piece.setAttribute("aria-label", "الجزء " + (index + 1) + (active ? " مظلل" : " غير مظلل"));
            piece.style.background = active ? "#f4c76f" : "#fff";
            piece.style.borderColor = active ? "#b7791f" : "#8b9aad";
            updateCount();
          });
          controls.push(piece);
          pieces.appendChild(piece);
        }
        updateCount();
        const check = document.createElement("button");
        check.type = "button";
        check.textContent = "تحقق من التمثيل";
        check.addEventListener("click", () => {
          submit(selected.size, check);
        });
        answers.append(pieces, count, check);
      } else {
        const next = document.createElement("button");
        next.type = "button";
        next.className = "alt";
        next.textContent = "تجاوز النشاط";
        next.addEventListener("click", () => { questionIndex++; renderQuestion(); });
        answers.appendChild(next);
      }
      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = "مثّل الكسر بتظليل العدد الصحيح من الأجزاء المتساوية.";
      answers.appendChild(note);
    } else if (q.type === "trace_numeral") {
      const numerals = Array.isArray(q.numerals) ? q.numerals.map(String).slice(0, 6) : [];
      const instructions = document.createElement("p");
      instructions.className = "muted";
      instructions.textContent = "اتبع شكل الرقم بإصبعك أو بالفأرة، ثم أعد المحاولة إذا رغبت. هذا تدريب كتابي لا يتعرف إلى جودة الخط آلياً.";
      answers.appendChild(instructions);
      numerals.forEach((numeral, index) => {
        const card = document.createElement("section");
        card.className = "trace-card";
        const heading = document.createElement("h4");
        heading.textContent = "تتبّع العدد " + numeral;
        const canvas = document.createElement("canvas");
        canvas.width = 360;
        canvas.height = 170;
        canvas.style.width = "min(100%, 360px)";
        canvas.style.height = "170px";
        canvas.style.border = "2px dashed #9aa8b8";
        canvas.style.borderRadius = "14px";
        canvas.style.background = "#fff";
        canvas.style.touchAction = "none";
        canvas.tabIndex = 0;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", "مساحة تدريب لتتبّع الرقم " + numeral + "، استخدم إصبعك أو الفأرة للرسم");
        const context = canvas.getContext("2d");
        const drawGuide = () => {
          if (!context) return;
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.save();
          context.globalAlpha = 0.18;
          context.fillStyle = "#52657a";
          context.font = "bold 118px sans-serif";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(numeral, canvas.width / 2, canvas.height / 2 + 2);
          context.restore();
        };
        drawGuide();
        let drawing = false;
        const point = event => {
          const rect = canvas.getBoundingClientRect();
          return {
            x: (event.clientX - rect.left) * canvas.width / rect.width,
            y: (event.clientY - rect.top) * canvas.height / rect.height
          };
        };
        canvas.addEventListener("pointerdown", event => {
          if (!context) return;
          event.preventDefault();
          drawing = true;
          if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
          const p = point(event);
          context.beginPath();
          context.moveTo(p.x, p.y);
        });
        canvas.addEventListener("pointermove", event => {
          if (!drawing || !context) return;
          event.preventDefault();
          const p = point(event);
          context.lineWidth = 7;
          context.lineCap = "round";
          context.lineJoin = "round";
          context.strokeStyle = "#2877c7";
          context.lineTo(p.x, p.y);
          context.stroke();
        });
        const stopDrawing = () => { drawing = false; if (context) context.closePath(); };
        canvas.addEventListener("pointerup", stopDrawing);
        canvas.addEventListener("pointercancel", stopDrawing);
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "alt";
        clear.textContent = "مسح المحاولة";
        clear.addEventListener("click", drawGuide);
        card.append(heading, canvas, clear);
        answers.appendChild(card);
      });
      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = "عند الانتهاء، اعرض كتابتك على المعلم أو ولي الأمر للمراجعة. لن تُحتسب جودة الكتابة ضمن نتيجة الإتقان الآلية.";
      answers.appendChild(note);
      const next = document.createElement("button");
      next.type = "button";
      next.className = "alt";
      next.textContent = questionIndex < qs.length - 1 ? "الانتقال إلى النشاط التالي ←" : "الانتقال إلى نهاية الدرس";
      next.addEventListener("click", () => { questionIndex++; renderQuestion(); });
      answers.appendChild(next);
    } else if (q.type === "create_pattern") {
      const suppliedColors = Array.isArray(q.colors)
        ? Array.from(new Set(q.colors.map(String))).slice(0, 6) : [];
      const colors = suppliedColors.length >= 2
        ? suppliedColors : ["أحمر", "أصفر", "أزرق", "أخضر"];
      const minimumItems = Number.isInteger(q.minimumItems) && q.minimumItems >= 4
        ? Math.min(q.minimumItems, 12) : 6;
      const chosenColors = [];
      const pattern = [];
      const palette = document.createElement("div");
      palette.className = "pattern-palette";
      palette.setAttribute("role", "group");
      palette.setAttribute("aria-label", "اختيار لونين للنمط");
      const preview = document.createElement("div");
      preview.className = "pattern-preview";
      preview.setAttribute("role", "list");
      preview.setAttribute("aria-label", "معاينة النمط الذي أنشأه الطالب");
      preview.setAttribute("aria-live", "polite");
      const status = document.createElement("p");
      status.className = "muted";
      status.textContent = "اختر لونين مختلفين، ثم كوّن نمطاً يتكرر ثلاث مرات.";
      const renderPattern = () => {
        preview.innerHTML = "";
        pattern.forEach((color, index) => {
          const token = document.createElement("span");
          token.textContent = color;
          token.setAttribute("aria-label", "العنصر " + (index + 1) + ": " + color);
          token.className = "pattern-token";
          token.style.display = "inline-block";
          token.style.margin = "4px";
          token.style.padding = "8px 12px";
          token.style.border = "2px solid #7b8aa0";
          token.style.borderRadius = "12px";
          preview.appendChild(token);
        });
        status.textContent = "العناصر المختارة: " + pattern.length + " من " + minimumItems +
          (chosenColors.length ? " · اللونان: " + chosenColors.join(" و") : "");
      };
      colors.forEach((color, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "alt";
        button.textContent = color;
        button.addEventListener("click", () => {
          if (chosenColors.length < 2 && !chosenColors.includes(color)) {
            chosenColors.push(color);
            if (chosenColors.length === 2) {
              palette.querySelectorAll("button").forEach(control => {
                control.disabled = !chosenColors.includes(control.textContent);
              });
              status.textContent = "أحسنت! ابدأ بتكرار اللونين بالتناوب حتى تكوّن " + minimumItems + " عناصر.";
            }
          }
          if (chosenColors.includes(color) && pattern.length < minimumItems) {
            pattern.push(color);
            renderPattern();
          }
        });
        palette.appendChild(button);
      });
      const undo = document.createElement("button");
      undo.type = "button"; undo.className = "alt"; undo.textContent = "التراجع عن آخر لون";
      undo.addEventListener("click", () => { pattern.pop(); renderPattern(); });
      const reset = document.createElement("button");
      reset.type = "button"; reset.className = "alt"; reset.textContent = "إعادة النشاط";
      reset.addEventListener("click", () => {
        chosenColors.length = 0; pattern.length = 0;
        palette.querySelectorAll("button").forEach(control => control.disabled = false);
        renderPattern();
      });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من النمط";
      check.addEventListener("click", () => {
        if (chosenColors.length !== 2 || pattern.length < minimumItems) {
          feedback.textContent = "اختر لونين مختلفين، وأكمل " + minimumItems + " عناصر أولاً.";
          feedback.style.color = "#a45a22";
          return;
        }
        const valid = isAlternatingPattern(pattern, minimumItems);
        if (valid) {
          if (!resolved.has(questionIndex)) {
            resolved.add(questionIndex);
            assessedCount++;
          }
          score++;
          feedback.textContent = "رائع! أنشأت نمطاً صحيحاً يتكرر بانتظام. ⭐";
          feedback.style.color = "var(--g)";
          check.disabled = true;
          undo.disabled = true;
          reset.disabled = true;
          palette.querySelectorAll("button").forEach(control => control.disabled = true);
          const next = document.createElement("button");
          next.type = "button";
          next.className = "alt";
          next.textContent = questionIndex < qs.length - 1 ? "الانتقال إلى النشاط التالي ←" : "الانتقال إلى نهاية الدرس";
          next.addEventListener("click", () => {
            answered.add(questionIndex);
            questionIndex++;
            renderQuestion();
          });
          answers.appendChild(next);
        } else {
          feedback.textContent = "اقتربت من الحل! راجع ترتيب اللونين، واجعل النمط نفسه يتكرر دون تغيير.";
          feedback.style.color = "#a45a22";
        }
      });
      answers.append(palette, preview, status, undo, reset, check);
    }
    const submit = (value, selectedButton) => {
      if (answered.has(questionIndex)) return;
      cancelSpeech();
      let correctAnswer = false;
      if (Array.isArray(q.answer)) {
        if (["make_number", "fact_family"].includes(q.type)) {
          const submitted = Array.isArray(value) ? value.map(normalizedAnswer).sort() : [];
          const expected = q.answer.map(normalizedAnswer).sort();
          correctAnswer = submitted.length === expected.length &&
            submitted.every((item, index) => item === expected[index]);
        } else {
          correctAnswer = Array.isArray(value) && value.length === q.answer.length &&
            value.every((item, i) => normalizedAnswer(item) === normalizedAnswer(q.answer[i]));
        }
      } else {
        correctAnswer = choiceMatches(value, q.answer);
      }
      if (!correctAnswer) {
        if (!resolved.has(questionIndex)) {
          resolved.add(questionIndex);
          assessedCount++;
        }
        feedback.textContent = q.feedbackTryAgain || "لا بأس، يمكنك المحاولة مرة أخرى، أو الانتقال إلى السؤال التالي.";
        feedback.style.color = "#a45a22";
        setTeacherMood("encourage", "لا بأس! أنت تتعلّم مع كل محاولة. جرّب مرة أخرى 🌱");
        if (selectedButton) selectedButton.style.outline = "3px solid #e8b46d";
        // لا نمنع إعادة المحاولة، لكن نتيح متابعة الاختبار دون إجبار الطالب على تكرار السؤال إلى ما لا نهاية.
        if (!answers.querySelector("[data-continue-after-error]")) {
          const continueButton = document.createElement("button");
          continueButton.type = "button";
          continueButton.className = "alt";
          continueButton.dataset.continueAfterError = "true";
          continueButton.textContent = questionIndex < qs.length - 1 ? "متابعة إلى السؤال التالي ←" : "عرض نتيجة الدرس";
          continueButton.addEventListener("click", () => {
            answered.add(questionIndex);
            questionIndex++;
            renderQuestion();
          });
          answers.appendChild(continueButton);
        }
        return;
      }
      answered.add(questionIndex);
      if (!resolved.has(questionIndex)) {
        resolved.add(questionIndex);
        assessedCount++;
      }
      score++;
      feedback.textContent = q.feedbackCorrect || "إجابة صحيحة! أحسنت ⭐";
      feedback.style.color = "var(--g)";
      setTeacherMood("happy", "رائع! إجابة صحيحة، لقد أبدعت! ⭐");
      if (selectedButton) selectedButton.style.outline = "3px solid #43a77e";
      answers.querySelectorAll("button,input,select").forEach(el => el.disabled = true);
      const next = document.createElement("button");
      next.type = "button";
      next.className = "alt";
      next.textContent = questionIndex < qs.length - 1 ? "السؤال التالي ←" : "عرض إكمال الدرس";
      next.addEventListener("click", () => { questionIndex++; renderQuestion(); });
      answers.appendChild(next);
    };
    if (q.type === "trace_numeral" || q.type === "create_pattern" || q.type === "shade_fraction") {
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "measure_nonstandard") {
      let units = 0;
      const count = document.createElement("p");
      count.className = "muted";
      count.setAttribute("aria-live", "polite");
      const blocks = document.createElement("div");
      blocks.style.display = "flex"; blocks.style.flexWrap = "wrap"; blocks.style.gap = "5px";
      const drawUnits = () => {
        count.textContent = "عدد الوحدات المتساوية: " + units;
        blocks.replaceChildren();
        for (let i = 0; i < units; i++) {
          const block = document.createElement("span");
          block.textContent = "■";
          block.setAttribute("aria-label", "وحدة قياس " + (i + 1));
          block.style.fontSize = "30px"; block.style.color = "#438b78";
          blocks.appendChild(block);
        }
      };
      const add = document.createElement("button");
      add.type = "button"; add.className = "alt"; add.textContent = "إضافة وحدة";
      add.addEventListener("click", () => { units = Math.min(30, units + 1); drawUnits(); });
      const remove = document.createElement("button");
      remove.type = "button"; remove.className = "alt"; remove.textContent = "حذف وحدة";
      remove.addEventListener("click", () => { units = Math.max(0, units - 1); drawUnits(); });
      const complete = document.createElement("button");
      complete.type = "button"; complete.textContent = "أنهيت القياس";
      complete.addEventListener("click", () => {
        feedback.textContent = units > 0
          ? "أحسنت! سجّلت طول الشيء باستعمال " + units + " وحدات متساوية. ⭐"
          : "يمكنك إجراء القياس أولاً، ثم تسجيل عدد الوحدات.";
        if (units > 0) {
          feedback.style.color = "var(--g)";
          setTeacherMood("happy", "رائع! لقد استخدمت وحدات قياس متساوية.");
          add.disabled = true; remove.disabled = true; complete.disabled = true;
          const next = document.createElement("button");
          next.type = "button"; next.className = "alt";
          next.textContent = questionIndex < qs.length - 1 ? "الانتقال إلى النشاط التالي ←" : "الانتقال إلى نهاية الدرس";
          next.addEventListener("click", () => { questionIndex++; renderQuestion(); });
          answers.appendChild(next);
        } else {
          feedback.style.color = "#a45a22";
        }
      });
      drawUnits();
      answers.append(count, blocks, add, remove, complete);
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "set_clock" && Number.isInteger(q.hour) && Number.isInteger(q.minute)) {
      let shown = { hour: 12, minute: 0 };
      const faceHost = document.createElement("div");
      const status = document.createElement("p");
      status.className = "muted";
      status.setAttribute("aria-live", "polite");
      const draw = () => {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 200 200");
        svg.setAttribute("width", "min(100%, 240px)");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", "ساعة الضبط: " + shown.hour + ":" + String(shown.minute).padStart(2, "0"));
        svg.style.display = "block"; svg.style.margin = "12px auto";
        const circle = document.createElementNS(ns, "circle");
        circle.setAttribute("cx", "100"); circle.setAttribute("cy", "100");
        circle.setAttribute("r", "82"); circle.setAttribute("fill", "#fff8e8");
        circle.setAttribute("stroke", "#58718a"); circle.setAttribute("stroke-width", "4");
        svg.appendChild(circle);
        for (let n = 1; n <= 12; n++) {
          const angle = (n * 30 - 90) * Math.PI / 180;
          const label = document.createElementNS(ns, "text");
          label.setAttribute("x", String(100 + Math.cos(angle) * 65));
          label.setAttribute("y", String(105 + Math.sin(angle) * 65));
          label.setAttribute("text-anchor", "middle"); label.setAttribute("font-size", "15");
          label.textContent = String(n); svg.appendChild(label);
        }
        const addHand = (length, angle, width, color) => {
          const line = document.createElementNS(ns, "line");
          line.setAttribute("x1", "100"); line.setAttribute("y1", "100");
          line.setAttribute("x2", String(100 + Math.cos(angle) * length));
          line.setAttribute("y2", String(100 + Math.sin(angle) * length));
          line.setAttribute("stroke", color); line.setAttribute("stroke-width", String(width));
          line.setAttribute("stroke-linecap", "round"); svg.appendChild(line);
        };
        addHand(39, (((shown.hour % 12) + shown.minute / 60) * 30 - 90) * Math.PI / 180, 7, "#315b85");
        addHand(58, (shown.minute * 6 - 90) * Math.PI / 180, 4, "#d17b36");
        const pin = document.createElementNS(ns, "circle");
        pin.setAttribute("cx", "100"); pin.setAttribute("cy", "100"); pin.setAttribute("r", "5");
        pin.setAttribute("fill", "#29445d"); svg.appendChild(pin);
        faceHost.replaceChildren(svg);
        status.textContent = "الوقت الذي ضبطته: " + shown.hour + ":" + String(shown.minute).padStart(2, "0");
      };
      const controls = document.createElement("div");
      controls.setAttribute("role", "group");
      controls.setAttribute("aria-label", "أزرار ضبط الساعة");
      const makeControl = (label, action) => {
        const button = document.createElement("button");
        button.type = "button"; button.className = "alt"; button.textContent = label;
        button.addEventListener("click", () => { action(); draw(); });
        controls.appendChild(button);
      };
      makeControl("زيادة الساعة", () => { shown.hour = shown.hour % 12 + 1; });
      makeControl("إنقاص الساعة", () => { shown.hour = (shown.hour + 10) % 12 + 1; });
      makeControl("زيادة الدقائق 5", () => {
        shown.minute = (shown.minute + 5) % 60;
        if (shown.minute === 0) shown.hour = shown.hour % 12 + 1;
      });
      makeControl("إنقاص الدقائق 5", () => {
        shown.minute = (shown.minute + 55) % 60;
        if (shown.minute === 55) shown.hour = (shown.hour + 10) % 12 + 1;
      });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من الساعة";
      check.addEventListener("click", () => submit(String(shown.hour) + ":" + String(shown.minute).padStart(2, "0"), check));
      draw();
      answers.append(faceHost, status, controls, check);
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "identify_fraction" && typeof q.answer === "string") {
      const fraction = fractionParts(q);
      if (fraction) {
        const pieces = document.createElement("div");
        pieces.style.display = "grid";
        pieces.style.gridTemplateColumns = "repeat(" + Math.min(fraction.denominator, 4) + ", minmax(44px, 1fr))";
        pieces.style.gap = "7px";
        pieces.style.maxWidth = "340px";
        pieces.style.margin = "12px auto";
        for (let index = 0; index < fraction.denominator; index++) {
          const piece = document.createElement("span");
          const shaded = index < fraction.numerator;
          piece.textContent = shaded ? "■" : "□";
          piece.setAttribute("aria-label", shaded ? "جزء مظلل" : "جزء غير مظلل");
          piece.style.fontSize = "32px";
          piece.style.textAlign = "center";
          piece.style.padding = "8px";
          piece.style.border = "1px solid var(--line, #cbd5e1)";
          piece.style.borderRadius = "8px";
          piece.style.background = shaded ? "#f4c76f" : "#fff";
          pieces.appendChild(piece);
        }
        const input = document.createElement("input");
        input.type = "text"; input.inputMode = "text";
        input.placeholder = "اكتب الكسر، مثل 1/2";
        input.setAttribute("aria-label", "اكتب الكسر الذي يمثله الشكل");
        const check = document.createElement("button");
        check.type = "button"; check.textContent = "تحقق من الكسر";
        check.addEventListener("click", () => {
          if (!input.value.trim()) { feedback.textContent = "اكتب الكسر أولاً."; return; }
          submit(input.value, check);
        });
        input.addEventListener("keydown", event => { if (event.key === "Enter") check.click(); });
        answers.append(pieces, input, check);
        if (autoSpeak) speakQuestion(spokenQuestion);
        return;
      }
    }
    if (q.type === "place_value" && Array.isArray(q.answer) && q.answer.length === 2) {
      const labels = ["رقم العشرات", "رقم الآحاد"];
      const inputs = q.answer.map((_, index) => {
        const label = document.createElement("label");
        label.style.display = "grid";
        label.style.gap = "6px";
        label.style.maxWidth = "240px";
        const caption = document.createElement("span");
        caption.textContent = labels[index];
        const input = document.createElement("input");
        input.type = "text"; input.inputMode = "numeric";
        input.placeholder = labels[index];
        input.setAttribute("aria-label", labels[index]);
        label.append(caption, input);
        answers.appendChild(label);
        return input;
      });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من القيمة المكانية";
      check.addEventListener("click", () => {
        const values = inputs.map(input => input.value.trim());
        if (values.some(value => !value)) { feedback.textContent = "أكمل خانتي العشرات والآحاد أولاً."; return; }
        submit(values, check);
      });
      answers.appendChild(check);
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "visual_representation" && Number.isInteger(q.answer)) {
      let count = 0;
      const status = document.createElement("p");
      status.className = "muted";
      status.setAttribute("aria-live", "polite");
      const tokens = document.createElement("div");
      tokens.style.display = "flex";
      tokens.style.flexWrap = "wrap";
      tokens.style.gap = "8px";
      const draw = () => {
        status.textContent = "عدد الأشياء التي مثّلتها: " + count + " من " + q.answer;
        tokens.replaceChildren();
        for (let index = 0; index < count; index++) {
          const token = document.createElement("span");
          token.textContent = "●";
          token.setAttribute("aria-label", "عنصر " + (index + 1));
          token.style.fontSize = "28px";
          token.style.color = "#438b78";
          tokens.appendChild(token);
        }
      };
      const controls = document.createElement("div");
      const add = document.createElement("button");
      add.type = "button"; add.className = "alt"; add.textContent = "إضافة عنصر";
      add.addEventListener("click", () => { count = Math.min(30, count + 1); draw(); });
      const remove = document.createElement("button");
      remove.type = "button"; remove.className = "alt"; remove.textContent = "حذف عنصر";
      remove.addEventListener("click", () => { count = Math.max(0, count - 1); draw(); });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من التمثيل";
      check.addEventListener("click", () => submit(count, check));
      controls.append(add, remove);
      draw();
      answers.append(status, tokens, controls, check);
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "build_picture_graph" && Array.isArray(q.answer) &&
        q.data && typeof q.data === "object" && Number.isInteger(q.key) && q.key > 0) {
      const entries = Object.entries(q.data);
      const counts = entries.map(() => 0);
      const rows = document.createElement("div");
      rows.style.display = "grid";
      rows.style.gap = "12px";
      const status = document.createElement("p");
      status.className = "muted";
      status.setAttribute("aria-live", "polite");
      const updateStatus = () => {
        status.textContent = "كل رمز يمثل " + q.key + " من البيانات.";
      };
      entries.forEach(([category], index) => {
        const row = document.createElement("section");
        row.style.border = "1px solid var(--line, #cbd5e1)";
        row.style.borderRadius = "12px";
        row.style.padding = "10px";
        const heading = document.createElement("strong");
        heading.textContent = category;
        const symbols = document.createElement("div");
        symbols.setAttribute("aria-live", "polite");
        const drawSymbols = () => {
          symbols.setAttribute("aria-label", "رموز " + category + ": " + counts[index]);
          symbols.textContent = "● ".repeat(counts[index]);
          symbols.style.fontSize = "24px";
        };
        const controls = document.createElement("div");
        const add = document.createElement("button");
        add.type = "button"; add.className = "alt"; add.textContent = "إضافة رمز";
        add.addEventListener("click", () => {
          counts[index] = Math.min(30, counts[index] + 1);
          drawSymbols();
        });
        const remove = document.createElement("button");
        remove.type = "button"; remove.className = "alt"; remove.textContent = "حذف رمز";
        remove.addEventListener("click", () => {
          counts[index] = Math.max(0, counts[index] - 1);
          drawSymbols();
        });
        controls.append(add, remove);
        drawSymbols();
        row.append(heading, symbols, controls);
        rows.appendChild(row);
      });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من مخطط الصور";
      check.addEventListener("click", () => submit(counts.map(count => count * q.key), check));
      updateStatus();
      answers.append(status, rows, check);
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "identify_shapes" && typeof q.answer === "string") {
      const shapes = [
        { name: "دائرة", symbol: "●" }, { name: "مربع", symbol: "■" },
        { name: "مثلث", symbol: "▲" }, { name: "مستطيل", symbol: "▰" }
      ];
      shapes.forEach(shape => {
        const button = document.createElement("button");
        button.type = "button"; button.className = "alt";
        button.textContent = shape.symbol + "  " + shape.name;
        button.setAttribute("aria-label", shape.name);
        button.addEventListener("click", () => submit(shape.name, button));
        answers.appendChild(button);
      });
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "match_solid_object" && Array.isArray(q.pairs) && q.pairs.length) {
      const selects = [];
      const solids = Array.from(new Set(q.pairs.map(pair => pair[1])));
      q.pairs.forEach((pair, index) => {
        const row = document.createElement("label");
        row.style.display = "grid"; row.style.gap = "6px"; row.style.margin = "8px 0";
        const caption = document.createElement("span");
        caption.textContent = pair[0];
        const select = document.createElement("select");
        select.setAttribute("aria-label", "اختر المجسم الذي يشبه " + pair[0]);
        const placeholder = document.createElement("option");
        placeholder.value = ""; placeholder.textContent = "اختر المجسم";
        select.appendChild(placeholder);
        solids.forEach(solid => {
          const option = document.createElement("option");
          option.value = solid; option.textContent = solid; select.appendChild(option);
        });
        row.append(caption, select); answers.appendChild(row); selects.push(select);
      });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من المطابقة";
      check.addEventListener("click", () => {
        const values = selects.map(select => select.value);
        if (values.some(value => !value)) {
          feedback.textContent = "أكمل المطابقة لجميع الأشياء أولاً.";
          return;
        }
        submit(values, check);
      });
      answers.appendChild(check);
      if (autoSpeak) speakQuestion(spokenQuestion);
      return;
    }
    if (q.type === "read_graph" && q.data && typeof q.data === "object" && !Array.isArray(q.data)) {
      const table = document.createElement("table");
      table.className = "activity-data-table";
      table.style.width = "100%";
      table.style.borderCollapse = "collapse";
      table.style.margin = "12px 0";
      const caption = document.createElement("caption");
      caption.textContent = "بيانات مخطط الصور";
      table.appendChild(caption);
      const head = document.createElement("tr");
      ["الفئة", "العدد"].forEach(label => {
        const cell = document.createElement("th");
        cell.scope = "col";
        cell.textContent = label;
        cell.style.padding = "10px";
        cell.style.border = "1px solid var(--line, #cbd5e1)";
        cell.style.background = "var(--soft, #f1f5f9)";
        head.appendChild(cell);
      });
      const thead = document.createElement("thead");
      thead.appendChild(head);
      table.appendChild(thead);
      const body = document.createElement("tbody");
      Object.entries(q.data).forEach(([category, amount]) => {
        const row = document.createElement("tr");
        [category, amount].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = String(value);
          cell.style.padding = "10px";
          cell.style.border = "1px solid var(--line, #cbd5e1)";
          row.appendChild(cell);
        });
        body.appendChild(row);
      });
      table.appendChild(body);
      answers.appendChild(table);
      if (q.key !== undefined && q.key !== null) {
        const keyNote = document.createElement("p");
        keyNote.className = "muted";
        keyNote.textContent = "قيمة الرمز الواحد: " + q.key;
        answers.appendChild(keyNote);
      }
    }
    if (q.type === "sequence_order") {
      const items = Array.isArray(q.items) ? q.items : [];
      const selects = [];
      const pool = document.createElement("div");
      pool.className = "muted";
      pool.textContent = "اختر العناصر بالترتيب الصحيح:";
      answers.appendChild(pool);
      items.forEach((_, index) => {
        const select = document.createElement("select");
        select.setAttribute("aria-label", "الموقع " + (index + 1));
        select.innerHTML = '<option value="">الاختيار ' + (index + 1) + '</option>' +
          items.map((item, itemIndex) => '<option value="' + itemIndex + '">' + escHtml(item) + '</option>').join("");
        select.addEventListener("change", () => {
          const chosen = selects.map(control => control.value).filter(value => value !== "");
          selects.forEach(control => Array.from(control.options).forEach(option => {
            if (!option.value) { option.disabled = false; return; }
            option.disabled = option.value !== control.value && chosen.includes(option.value);
          }));
        });
        selects.push(select); answers.appendChild(select);
      });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من الترتيب";
      check.addEventListener("click", () => {
        const selectedIndexes = selects.map(select => select.value);
        if (selectedIndexes.some(value => value === "")) { feedback.textContent = "أكمل جميع المواقع أولاً."; return; }
        submit(selectedIndexes.map(value => items[Number(value)]));
      });
      answers.appendChild(check);
    } else if (options.length && q.answer !== undefined &&
      (typeof q.answer === "string" || typeof q.answer === "number")) {
      options.forEach((choice) => {
        const button = document.createElement("button");
        button.type = "button"; button.className = "alt";
        button.textContent = displayChoice(choice);
        button.addEventListener("click", () => submit(choice, button));
        answers.appendChild(button);
      });
    } else if (typeof q.answer === "string" || typeof q.answer === "number") {
      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = typeof q.answer === "number" ? "decimal" : "text";
      input.autocomplete = "off";
      input.setAttribute("aria-label", "اكتب إجابتك");
      input.placeholder = "اكتب الإجابة هنا";
      input.style.maxWidth = "260px";
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من الإجابة";
      check.addEventListener("click", () => {
        if (!input.value.trim()) { feedback.textContent = "اكتب إجابتك أولاً."; return; }
        submit(input.value);
      });
      input.addEventListener("keydown", event => { if (event.key === "Enter") check.click(); });
      answers.append(input, check);
    } else if (Array.isArray(q.answer)) {
      const inputs = q.answer.map((_, index) => {
        const input = document.createElement("input");
        input.type = "text";
        input.autocomplete = "off";
        input.placeholder = "الإجابة " + (index + 1);
        input.setAttribute("aria-label", "الإجابة " + (index + 1));
        input.style.maxWidth = "260px";
        answers.appendChild(input);
        return input;
      });
      const check = document.createElement("button");
      check.type = "button"; check.textContent = "تحقق من الإجابات";
      check.addEventListener("click", () => {
        const values = inputs.map(input => input.value.trim());
        if (values.some(value => !value)) { feedback.textContent = "أكمل جميع الإجابات أولاً."; return; }
        submit(values);
      });
      answers.appendChild(check);
    } else {
      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = questionText + " هذا تدريب عملي لا يُقيّم آلياً حالياً. نفّذه مع المعلم أو ولي الأمر، ثم انتقل إلى النشاط التالي. لن يُحتسب ضمن نتيجة الإتقان.";
      answers.appendChild(note);
      const next = document.createElement("button");
      next.type = "button";
      next.className = "alt";
      next.textContent = questionIndex < qs.length - 1 ? "الانتقال إلى النشاط التالي ←" : "الانتقال إلى نهاية الدرس";
      next.addEventListener("click", () => { questionIndex++; renderQuestion(); });
      answers.appendChild(next);
    }
    // ابدأ بقراءة السؤال وخياراته فور ظهوره، إلا عند دمجه مع ترحيب بداية الدرس.
    if (autoSpeak) speakQuestion(spokenQuestion);
  }
  function openLesson(lesson) {
    current = lesson; activeLesson = lesson;
    questionIndex = 0; score = 0; assessedCount = 0; answered = new Set(); resolved = new Set();
    const title = lesson.title || "درس جديد";
    document.getElementById("lessonHeading").textContent = lesson._unitTitle || "درس تفاعلي";
    document.getElementById("lessonMeta").textContent =
      (active?.name || "الطالب") + " · " + (lesson._edition || "2025-2026") +
      (lesson._pages ? " · " + pagesLabel(lesson._pages) : "");
    document.getElementById("lessonSymbol").textContent = lesson.letter || lesson.symbol || "📚";
    document.getElementById("lessonName").textContent = title;
    const desc = lesson.objective || lesson.desc || "";
    const explanation = lessonBody(lesson);
    const examples = lessonExamples(lesson);
    let content = desc;
    if (explanation.length) content += (content ? "\n\n" : "") + explanation.join("\n");
    if (examples.length) content += (content ? "\n\n" : "") + "أمثلة:\n" + examples.join("\n");
    document.getElementById("lessonDesc").textContent = content || "استمع إلى الشرح، ثم أجب عن السؤال.";
    const teacherName = document.getElementById("teacherName");
    const teacherMood = document.getElementById("teacherMood");
    if (teacherName) teacherName.textContent = active?.name ? "مرحباً " + active.name + "!" : "المعلّم الصغير";
    const teacher = makeTeacher();
    if (teacher) teacher.classList.toggle("gender-girl", active?.gender === "girl"), teacher.classList.toggle("gender-boy", active?.gender === "boy");
    if (teacherMood) teacherMood.textContent = "هيا نتعلم معاً 🌟";
    document.getElementById("childView").classList.add("hidden");
    document.getElementById("lessonView").classList.remove("hidden");
    renderQuestion(false);
    const firstQuestion = questionList(lesson)[0];
    const firstOptions = Array.isArray(firstQuestion?.choices) ? firstQuestion.choices :
      (Array.isArray(firstQuestion?.options) ? firstQuestion.options : []);
    const openingParts = [
      active?.name ? "مرحباً " + active.name + "، أنا معلّمك، وسنتعلم اليوم معاً." : "مرحباً بك! أنا معلّمك، وسنتعلم اليوم معاً.",
      title, desc, ...explanation, ...examples,
      firstQuestion ? questionPrompt(firstQuestion) : "",
      firstOptions.length ? "الخيارات: " + firstOptions.map(displayChoice).join("، ") : ""
    ];
    speakQuestion(openingParts.filter(Boolean).join(". "));
  }
  window.MadrastiCurriculum = { loadSubject, lessonBody, questionList, classifyLessonIndex };
  let subjectRequestId = 0;
  window.openSubject = async function(subject) {
    if (!active) return;
    const requestedChildId = active.id;
    const requestId = ++subjectRequestId;
    const area = document.getElementById("studentArea");
    document.getElementById("curriculumLoading")?.remove();
    document.getElementById("subjectLessons")?.remove();
    area.insertAdjacentHTML("beforeend", '<p id="curriculumLoading" class="muted">جارٍ تحميل دروس المنهج…</p>');
    try {
      const data = await loadSubject(subject, active.grade);
      if (requestId !== subjectRequestId || !active || active.id !== requestedChildId) return;
      document.getElementById("curriculumLoading")?.remove();
      if ((data.outlineOnly || data.incompleteIndex) && data.units.length) {
        const outline = document.createElement("section");
        outline.id = "subjectLessons";
        outline.className = "panel";
        const indexNotice = data.incompleteIndex
          ? "الفهرس لا يربط جميع الفصول بملفات دروس تفاعلية؛ لم نعرض محتوى جزئياً حتى لا تفوتك دروس."
          : "هذا فهرس فقط، وليس دروساً تفاعلية مكتملة. ستضاف الأنشطة بعد مراجعة صفحات الكتاب.";
        outline.innerHTML = '<div class="island-banner"><span class="tag">فهرس الكتاب · ' +
          escHtml(data.edition || "2025-2026") + '</span><h3>فصول المنهج</h3>' +
          '<p>عناوين الفصول والدروس وأرقام الصفحات من الفهرس المتاح.</p></div>' +
          '<div class="notice">' + escHtml(indexNotice) + '</div>' +
          '<div class="adventure-stages">' + data.units.map(unit =>
            '<article class="adventure-stage"><div class="tag">الفصل ' + escHtml(unit.number || unit.sequence || "") +
            '</div><h3>' + escHtml(unit.title || "") + '</h3><ol>' +
            (unit.lessons || []).map(lesson => '<li>' + escHtml(lesson.title || "") +
              (lesson.page ? ' <span class="muted">— صفحة ' + escHtml(lesson.page) + '</span>' : '') +
              '</li>').join("") + '</ol></article>').join("") + '</div>';
        area.appendChild(outline);
        return;
      }
      if (!data.supported || !data.lessons.length) {
        area.insertAdjacentHTML("beforeend", '<div class="notice">لم يتم إعداد ملف دروس تفاعلية موثّق لهذه المادة والصف بعد. لن نعرض أسئلة مؤلفة على أنها من الكتاب.</div>');
        return;
      }
      const listId = "subjectLessons";
      document.getElementById(listId)?.remove();
      const progressMap = readCompletedMap();
      const progressUnavailable = progressMap === null;
      const done = new Set(completedLessonIds(progressMap, active.id));
      const dailyCount = Math.max(1, Math.min(10, Number(active.dailyCount) || 1));
      const dailyPlan = data.lessons.map((lesson, index) => ({ lesson, index }))
        .filter(item => !done.has(item.lesson.id)).slice(0, dailyCount);
      const dailyMarkup = dailyPlan.length
        ? '<div class="game-hero quest-card"><span class="tag">🎯 مهمة اليوم</span><h3>هل أنت مستعد لمغامرة جديدة؟</h3><p class="muted">اختر حتى ' + dailyCount + ' دروس جديدة اليوم، واجمع نجوم المعرفة مع كل إنجاز.</p><div class="cards">' +
          dailyPlan.map(item => '<article class="card quest-card"><div class="tag">🗺️ ' + escHtml(item.lesson._unitTitle) + '</div><h3>' + escHtml(item.lesson.title) + '</h3><p class="muted">' + escHtml(item.lesson.objective || "") + '</p><button type="button" data-daily-lesson="' + item.index + '">انطلق! 🚀</button></article>').join("") + '</div></div>'
        : '<div class="game-hero"><span class="tag">🏆 إنجاز رائع</span><h3>لقد أنهيت مهام هذه المادة المتاحة!</h3><p class="muted">يمكنك إعادة أي درس لتثبيت ما تعلمته.</p></div>';
      const wrap = document.createElement("section");
      wrap.id = listId;
      wrap.className = "panel";
      wrap.innerHTML = '<div class="game-hero"><span class="tag">🌈 عالم ' + escHtml(subject) + '</span><h3>كل درس خطوة جديدة في مغامرتك!</h3><p class="muted">أنجزت ' + data.lessons.filter(lesson => done.has(lesson.id)).length + ' من ' + data.lessons.length + ' دروس متاحة في هذه المادة.</p><div class="lesson-path">' + data.lessons.map((lesson, i) => '<span class="path-dot ' + (done.has(lesson.id) ? 'done' : '') + '" title="' + escHtml(lesson.title) + '">' + (done.has(lesson.id) ? '✓' : (i+1)) + '</span>').join('') + '</div></div>' +
        (progressUnavailable ? '<div class="notice">تعذر قراءة سجل التقدم المحفوظ على هذا الجهاز. لم نحذف البيانات، لكننا أوقفنا تسجيل الإنجاز لحمايتها. قد لا تظهر الدروس المكتملة بدقة حتى تتم معالجة سجل التخزين.</div>' : '') +
        dailyMarkup + '<hr style="border:0;border-top:1px solid var(--line);margin:18px 0"><h3>🧩 اختر مغامرتك التالية</h3><div class="cards">' +
        data.lessons.map((lesson, i) => '<article class="card"><div class="tag">' + (done.has(lesson.id) ? '🏅 مرحلة مكتملة' : '⭐ المرحلة ' + (i+1)) + ' · ' + escHtml(lesson._unitTitle) + '</div><h3>' + escHtml(lesson.title) + '</h3><p class="muted">' + escHtml(lesson.objective || "") + '</p><div class="progressrow"><span>' + escHtml(pagesLabel(lesson._pages)) + '</span><strong>' + (done.has(lesson.id) ? "نجمة محفوظة ✓" : "بانتظارك ✨") + '</strong></div><button type="button" class="alt" data-lesson="' + i + '">' + (done.has(lesson.id) ? "العب مرة أخرى ↻" : "ابدأ المغامرة 🚀") + '</button></article>').join("") + '</div>';
      area.appendChild(wrap);
      wrap.querySelectorAll("[data-lesson]").forEach(button => button.addEventListener("click", () => openLesson(data.lessons[Number(button.dataset.lesson)])));
      wrap.querySelectorAll("[data-daily-lesson]").forEach(button => button.addEventListener("click", () => openLesson(data.lessons[Number(button.dataset.dailyLesson)])));
      wrap.scrollIntoView({behavior:"smooth",block:"start"});
    } catch (error) {
      if (requestId !== subjectRequestId || !active || active.id !== requestedChildId) return;
      document.getElementById("curriculumLoading")?.remove();
      area.insertAdjacentHTML("beforeend", '<div class="notice">تعذر تحميل المنهج الآن. تحقق من اتصال الإنترنت ثم أعد المحاولة. (' + escHtml(error.message) + ')</div>');
    }
  };
  window.selectChild = function(id) {
    subjectRequestId++;
    // Switching profiles (or returning from a lesson) must invalidate the old lesson
    // so its completion can never be written to a different child's progress.
    window.stopLessonAudio();
    current = null;
    activeLesson = null;
    document.getElementById("lessonView").classList.add("hidden");
    active = family.find(child => child.id === id) || null;
    const area = document.getElementById("studentArea");
    area.classList.toggle("hidden", !active);
    document.getElementById("noStudent").classList.toggle("hidden", !!active || (family || []).length > 0);
    if (!active) {
      area.innerHTML = "";
      document.getElementById("curriculumLoading")?.remove();
      document.getElementById("subjectLessons")?.remove();
      return;
    }
    const rewards = rewardSummary(completedLessonIds(readCompletedMap(), active.id));
    const completedTotal = rewards.stars;
    const learningLevel = completedTotal >= 10 ? "مستكشف متميز" : completedTotal >= 5 ? "مغامر نشيط" : completedTotal >= 1 ? "متعلم واعد" : "بداية المغامرة";
    const subjectEmoji = subject => ({ "القراءة":"📖", "الرياضيات":"🧩", "العلوم":"🔬", "اللغة الإنجليزية":"🔤" }[subject] || "🎨");
    area.innerHTML = '<div class="game-hero"><div class="row"><div style="font-size:54px" aria-hidden="true">' + escHtml(active.avatar || "🧒") + '</div><div><span class="tag">✨ ' + learningLevel + '</span><h2>أهلاً يا ' + escHtml(active.name || "بطل التعلّم") + '!</h2><p class="muted">' + escHtml(active.grade) + ' · هيا نكتشف شيئاً جديداً اليوم!</p></div></div><div class="game-stats"><span class="game-stat">⭐ ' + completedTotal + ' نجوم إنجاز</span><span class="game-stat">🎯 ' + Number(active.dailyCount || 1) + ' درس يومياً لكل مادة</span></div></div>' + renderRewardJourney(rewards) + '<h3>🗺️ اختر عالمك</h3><div class="cards">' +
      (active.subjects || []).map(subject => '<div class="card subject"><span><span style="font-size:27px" aria-hidden="true">' + subjectEmoji(subject) + '</span> <strong>' + escHtml(subject) + '</strong></span><button class="alt" data-subject="' + escHtml(subject) + '">هيا نلعب! 🎮</button></div>').join("") + '</div><p class="muted">كل درس تنجزه يضيف نجمة إلى سجل رحلتك. يمكنك العودة إلى أي مادة في أي وقت.</p>';
    area.querySelectorAll("[data-subject]").forEach(button => button.addEventListener("click", () => window.openSubject(button.dataset.subject)));
  };
  window.answer = function() {};
  window.finishLesson = function() {
    if (!current || !active) return;
    const qs = questionList(current);
    if (qs.length && questionIndex < qs.length) return;
    const requirement = masteryRequirement(current);
    if (!requirement.valid || score < requirement.requiredCorrect || assessedCount < requirement.totalChecks) {
      const feedback = document.getElementById("feedback");
      if (feedback) feedback.textContent = !requirement.valid
        ? "لم يُعتمد إكمال الدرس: إعداد متطلبات الإتقان في ملف هذا الدرس يحتاج إلى مراجعة."
        : "لم يُعتمد إكمال الدرس بعد؛ أكمل متطلبات الإتقان المحددة ثم حاول مجدداً.";
      return;
    }
    const progressKey = "madrastiStudentProgressV1";
    const childId = active.id;
    let previousProgress;
    try {
      previousProgress = localStorage.getItem(progressKey);
      const progressMap = readCompletedMap();
      if (!progressMap) throw new Error("سجل التقدم المحلي تالف أو غير قابل للقراءة؛ أوقفنا الحفظ حتى لا نفقد بيانات الأبناء.");
      const update = appendCompletedLesson(progressMap, childId, current.id);
      localStorage.setItem(progressKey, JSON.stringify(update.map));
      if (!update.alreadyCompleted) {
        const previousCompleted = Number(active.completed) || 0;
        active.completed = previousCompleted + 1;
        if (typeof save === "function" && !save()) {
          active.completed = previousCompleted;
          try {
            if (previousProgress === null) localStorage.removeItem(progressKey);
            else localStorage.setItem(progressKey, previousProgress);
          } catch (rollbackError) {
            console.warn("تعذر التراجع عن سجل تقدم الدرس بعد فشل حفظ ملف الأسرة:", rollbackError);
          }
          const feedback = document.getElementById("feedback");
          if (feedback) feedback.textContent = "تعذر حفظ ملف الطالب؛ لم يتم اعتماد إكمال الدرس. أعد المحاولة بعد التأكد من مساحة التخزين.";
          return;
        }
      }
    } catch (error) {
      const feedback = document.getElementById("feedback");
      if (feedback) feedback.textContent = "تعذر حفظ تقدمك على هذا الجهاز. لم يتم اعتماد إكمال الدرس؛ حاول مجدداً.";
      console.warn("تعذر حفظ تقدم الدرس:", error);
      return;
    }
    document.getElementById("lessonView").classList.add("hidden");
    document.getElementById("childView").classList.remove("hidden");
    window.selectChild(childId);
    const note = document.createElement("p");
    note.className = "notice celebration";
    const unassessedCount = qs.filter(item =>
      !Object.prototype.hasOwnProperty.call(item, "answer") || item.answer === undefined || item.answer === null
    ).length;
    note.textContent = assessedCount
      ? "أحسنت! نتيجتك: " + score + " من " + assessedCount + " سؤالاً قابلاً للتقييم. " +
        (unassessedCount ? "تذكّر أن هناك " + unassessedCount + " أنشطة عملية تحتاج إلى تنفيذ ومراجعة مع المعلم أو ولي الأمر؛ لم تدخل في نتيجة الإتقان. " : "") +
        "تم حفظ تقدمك على هذا الجهاز."
      : "تم حفظ إنهاء الجزء العملي، لكن هذا الدرس لا يحتوي على أسئلة قابلة للتقييم الآلي.";
    document.getElementById("studentArea").prepend(note);
  };
  window.stopLessonAudio = cancelSpeech;
  window.playLesson = function() {
    if (!current) return;
    cancelSpeech();
    if (active?.voice === "none") { document.getElementById("feedback").textContent = "الصوت مكتوم حسب إعدادات ولي الأمر. يمكنك قراءة الشرح."; return; }
    if (!("speechSynthesis" in window)) {
      document.getElementById("feedback").textContent = "الصوت غير متاح في هذا المتصفح. يمكنك قراءة الشرح المعروض.";
      return;
    }
    const generation = speechLifecycle.begin();
    const parts = [current.title, ...lessonBody(current)];
    if (current.objective) parts.push(current.objective);
    parts.push(...lessonExamples(current));
    utterance = new SpeechSynthesisUtterance(parts.filter(Boolean).join(". "));
    const voices = speechSynthesis.getVoices();
    utterance.voice = selectArabicVoice(voices);
    utterance.lang = utterance.voice?.lang || "ar-SA";
    utterance.rate = active?.voice === "slow" ? 0.72 : 0.88;
    utterance.onstart = () => { if (speechLifecycle.isCurrent(generation)) setTeacherSpeaking(true); };
    utterance.onend = utterance.onerror = () => { if (speechLifecycle.isCurrent(generation)) setTeacherSpeaking(false); };
    speechSynthesis.speak(utterance);
  };
  window.addEventListener("beforeunload", cancelSpeech);
  document.addEventListener("DOMContentLoaded", makeTeacher);
  const style = document.createElement("style");
  style.textContent = ".teacher{display:flex;align-items:center;gap:14px;padding:12px;background:#fff8e8;border:1px solid #f3dfb4;border-radius:18px;margin-bottom:16px}.teacher-face{width:68px;height:68px;border-radius:50%;background:#ffd58c;border:4px solid #fff;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 2px 0 #d7ad67;flex:none}.teacher-eyes{font-size:13px;color:#563c2c}.teacher-mouth{font-size:13px;color:#9d4b38;line-height:1}.teacher.gender-girl .teacher-face{background:#ffd7e5}.teacher.gender-boy .teacher-face{background:#c9e7ff}.teacher.speaking .teacher-mouth{animation:talk .22s infinite alternate}@keyframes talk{from{transform:scaleY(.4)}to{transform:scaleY(1.5)}}.lessonbox #lessonDesc{white-space:pre-line;line-height:2}";
  document.head.appendChild(style);
})();
