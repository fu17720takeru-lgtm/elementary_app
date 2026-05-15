const CSV_FILE = "words.csv";
const STORAGE_STATS = "elementary600_stats_v1";

let words = [];
let currentWord = null;
let answered = false;
let mode = "asc";
let rangeStart = 1;
let rangeEnd = 100;
let session = null;
let sessionSize = 10;
let stats = loadStats();
let wordIndexMode = "english";
let selectedCategory = "all";

const $ = (id) => document.getElementById(id);

const CATEGORY_ORDER = [
  "あいさつ・基本表現", "代名詞・人", "be動詞・助動詞", "基本動詞", "数字・順番", "曜日・月・季節",
  "時間", "学校・教科", "色・形", "食べ物・飲み物", "動物", "体・健康", "家族・人物",
  "家・部屋", "町・場所・国", "乗り物", "スポーツ・遊び", "趣味・活動", "天気・自然", "形容詞"
];

const KANA_ORDER = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん";

const JA_INITIAL = {
  "あいさつ・基本表現": "あ", "代名詞・人": "ひ", "be動詞・助動詞": "き", "基本動詞": "き",
  "数字・順番": "す", "曜日・月・季節": "よ", "時間": "し", "学校・教科": "か",
  "色・形": "い", "食べ物・飲み物": "た", "動物": "と", "体・健康": "か",
  "家族・人物": "か", "家・部屋": "い", "町・場所・国": "ま", "乗り物": "の",
  "スポーツ・遊び": "す", "趣味・活動": "し", "天気・自然": "て", "形容詞": "け"
};

const CONFUSION_WORD_GROUPS = [
  ["what", "who", "where", "when", "why", "how", "which"],
  ["i", "me", "my", "you", "your"],
  ["he", "she", "his", "her", "they", "their", "we", "our"],
  ["am", "are", "is", "was", "were", "be"],
  ["in", "on", "under", "by", "near", "between", "behind"],
  ["go", "come", "get", "take", "make", "have", "do"],
  ["look", "see", "watch", "listen", "hear", "speak", "say"],
  ["big", "small", "long", "short", "tall", "large"],
  ["hot", "warm", "cool", "cold"],
  ["happy", "sad", "angry", "hungry", "thirsty", "tired"],
  ["sunny", "cloudy", "rainy", "snowy", "windy"],
  ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
];


document.addEventListener("DOMContentLoaded", async () => {
  setupEventListeners();
  await loadWordsFromCSV();
  setupRanges();
  renderHomeRanges();
  renderCategoryFilter();
  updateSetupSummary();
  updateStatsUI();
  renderTodayRecommendations();
  renderWordList();
  registerServiceWorker();
});

async function loadWordsFromCSV() {
  try {
    const response = await fetch(`${CSV_FILE}?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error("CSV読み込み失敗");
    const csvText = await response.text();
    words = parseCSV(csvText).sort((a, b) => a.rank - b.rank);
  } catch (error) {
    console.error(error);
    alert("words.csvを読み込めませんでした。Live Serverで開いてください。");
  }
}

function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  if (lines.length <= 1) return [];
  const headers = splitCSVLine(lines[0]).map(h => h.trim());
  const data = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCSVLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => row[h] = cells[idx] || "");

    const rank = Number(row.id || row.rank || i);
    const word = (row.word || "").trim();
    const meaning = (row.meaning || row.mainMeaning || "").trim();
    if (!word || !meaning) continue;

    const csvChoices = [row.choice1, row.choice2, row.choice3, row.choice4]
      .map(value => (value || "").trim())
      .filter(Boolean);

    data.push({
      rank,
      word,
      meaning,
      mainMeaning: (row.mainMeaning || meaning).trim(),
      choices: csvChoices.length === 4 ? csvChoices : [],
      otherMeanings: parseListCell(row.otherMeanings),
      confusionPoint: (row.confusionPoint || "").trim(),
      explanation: (row.explanation || "").trim(),
      example: (row.example || "").trim(),
      source: (row.source || "小学生英単語600").trim(),
      category: (row.category || "単語").trim(),
      partOfSpeech: (row.partOfSpeech || row.pos || guessPartOfSpeech(word, row.category || "")).trim(),
      note: (row.note || "").trim()
    });
  }
  return data;
}

function splitCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const next = line[i + 1];
    if (char === '"' && inQuotes && next === '"') { current += '"'; i++; }
    else if (char === '"') inQuotes = !inQuotes;
    else if (char === "," && !inQuotes) { result.push(current.trim()); current = ""; }
    else current += char;
  }
  result.push(current.trim());
  return result.map(cell => cell.replace(/^"|"$/g, ""));
}

function parseListCell(value) {
  if (!value) return [];
  return String(value).split(/[|｜、,]/).map(item => item.trim()).filter(Boolean);
}

function guessPartOfSpeech(word, category) {
  const w = String(word || "").toLowerCase();
  const pronouns = ["i", "you", "he", "she", "we", "they", "me", "my", "your", "his", "her", "our", "their", "this", "that", "these", "those"];
  const beVerbs = ["am", "are", "is", "was", "were", "be"];
  const questionWords = ["what", "who", "where", "when", "which", "why", "how"];
  const prepositions = ["in", "on", "under", "by", "near", "next to", "between", "behind", "in front of", "at", "to", "from", "for", "with", "about"];
  const conjunctions = ["and", "but", "or", "because", "so"];
  if (pronouns.includes(w)) return "代名詞";
  if (beVerbs.includes(w)) return "be動詞";
  if (questionWords.includes(w)) return "疑問詞";
  if (prepositions.includes(w)) return "前置詞";
  if (conjunctions.includes(w)) return "接続詞";
  if (category === "基本動詞") return "動詞";
  if (category === "形容詞" || category === "色・形") return "形容詞";
  if (category === "数字・順番") return "数詞";
  if (category === "あいさつ・基本表現") return "表現";
  return "名詞";
}

function getPartOfSpeech(wordData) {
  return wordData?.partOfSpeech || guessPartOfSpeech(wordData?.word, wordData?.category);
}

function setupEventListeners() {
  $("home-setup-btn").addEventListener("click", () => showScreen("setup"));
  if ($("home-review-wrong-btn")) $("home-review-wrong-btn").addEventListener("click", () => startWrongReview());
  $("start-quiz-btn").addEventListener("click", () => startSession(sessionSize));
  $("quit-quiz-btn").addEventListener("click", () => { session = null; showScreen("setup"); });

  $("retry-session-btn").addEventListener("click", () => startSession(session?.requestedTotal || sessionSize));
  $("back-setup-btn").addEventListener("click", () => showScreen("setup"));
  $("back-home-btn").addEventListener("click", () => showScreen("home"));

  document.querySelectorAll(".mode-btn").forEach(button => {
    button.addEventListener("click", () => {
      setActiveMode(button.dataset.mode);
      updateSetupSummary();
    });
  });

  document.querySelectorAll(".size-btn").forEach(button => {
    button.addEventListener("click", () => {
      sessionSize = Number(button.dataset.size) || 10;
      updateSizeButtons();
      updateSetupSummary();
    });
  });

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.addEventListener("click", () => showScreen(button.dataset.screen));
  });

  document.querySelectorAll(".index-tab").forEach(button => {
    button.addEventListener("click", () => {
      wordIndexMode = button.dataset.index;
      document.querySelectorAll(".index-tab").forEach(tab => tab.classList.toggle("active", tab === button));
      renderCategoryFilter();
      renderWordList();
    });
  });

  $("next-btn").addEventListener("click", () => {
    if (!answered) return;
    if (session && session.asked >= session.total) return finishSession();
    makeQuestion();
  });

  $("skip-btn").addEventListener("click", () => {
    if (!currentWord || answered) return;
    markAnswer(false, null);
  });

  $("reset-btn").addEventListener("click", () => {
    if (!confirm("学習記録をリセットしますか？")) return;
    stats = createInitialStats();
    saveStats();
    updateStatsUI();
    renderTodayRecommendations();
  });
}

function setActiveMode(nextMode) {
  mode = nextMode === "random" ? "random" : "asc";
  document.querySelectorAll(".mode-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.mode === mode));
}

function updateSizeButtons() {
  document.querySelectorAll(".size-btn").forEach(btn => btn.classList.toggle("active", Number(btn.dataset.size) === sessionSize));
}

function showScreen(name) {
  const app = $("app");
  if (app) app.classList.toggle("quiz-active", name === "quiz");
  document.querySelectorAll(".nav-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.screen === name));
  document.querySelectorAll(".screen").forEach(screen => screen.classList.remove("active"));
  $(`screen-${name}`).classList.add("active");
  if (name === "setup") {
    setupRanges();
    updateSetupSummary();
  }
  if (name === "words") {
    renderCategoryFilter();
    renderWordList();
  }
  if (name === "home") {
    renderTodayRecommendations();
  }
  updateStatsUI();
}

function setupRanges() {
  const container = $("range-buttons");
  if (!container) return;
  container.innerHTML = "";
  const max = words.length || 600;

  for (let start = 1; start <= max; start += 100) {
    const end = Math.min(start + 99, max);
    const btn = document.createElement("button");
    btn.className = "range-btn" + (start === rangeStart && end === rangeEnd ? " active" : "");
    btn.textContent = `${start}〜${end}`;
    btn.addEventListener("click", () => selectRange(start, end));
    container.appendChild(btn);
  }
}

function renderHomeRanges() {
  const container = $("home-range-cards");
  if (!container) return;
  container.innerHTML = "";
  const max = words.length || 600;
  for (let start = 1; start <= max; start += 100) {
    const end = Math.min(start + 99, max);
    const count = getRangePool(start, end).length;
    const btn = document.createElement("button");
    btn.className = "level-card";
    btn.innerHTML = `<b>${start}〜${end}語</b><span>${count}語から10問・50問・100問を選んで練習</span>`;
    btn.addEventListener("click", () => {
      selectRange(start, end);
      showScreen("setup");
    });
    container.appendChild(btn);
  }
}

function selectRange(start, end) {
  rangeStart = start;
  rangeEnd = end;
  session = null;
  document.querySelectorAll("#range-buttons .range-btn").forEach(button => {
    button.classList.toggle("active", button.textContent === `${start}〜${end}`);
  });
  updateSetupSummary();
}

function getRangePool(start = rangeStart, end = rangeEnd) {
  return words.filter(w => w.rank >= start && w.rank <= end).sort((a, b) => a.rank - b.rank);
}

function getPool() {
  const pool = getRangePool();
  if (pool.length >= 4) return pool;
  return words;
}

function pickQuestion() {
  if (session) {
    const available = session.pool.filter(w => !session.used.includes(w.rank));
    return available.length ? available[0] : null;
  }
  const pool = getPool();
  if (pool.length < 4) return null;
  return mode === "random" ? pool[Math.floor(Math.random() * pool.length)] : pool[0];
}

function makeQuestion() {
  answered = false;
  $("result").classList.remove("show");
  $("result").innerHTML = "";
  $("choices").innerHTML = "";
  currentWord = pickQuestion();

  if (!currentWord) {
    $("word").textContent = "データなし";
    $("choices").innerHTML = `<p class="empty-message">選択した範囲に単語がありません。</p>`;
    return;
  }

  $("rank").textContent = `No.${currentWord.rank}`;
  $("word").textContent = currentWord.word;
  if ($("part-of-speech")) $("part-of-speech").textContent = `品詞：${getPartOfSpeech(currentWord)}`;
  fitWordToOneLine();
  $("session-progress").textContent = session ? `${session.asked + 1}/${session.total}` : "";

  const choices = getChoices(currentWord);
  ["A", "B", "C", "D"].forEach((label, index) => {
    const choiceText = choices[index];
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.dataset.meaning = choiceText;
    btn.innerHTML = `<span class="choice-label">${label}</span><span>${escapeHTML(choiceText)}</span>`;
    btn.addEventListener("click", () => markAnswer(choiceText === getCorrectMeaning(currentWord), btn));
    $("choices").appendChild(btn);
  });
  updateStatsUI();
}

function fitWordToOneLine() {
  const el = $("word");
  if (!el) return;
  el.style.fontSize = "";
  const maxSize = Number(getComputedStyle(el).fontSize.replace("px", "")) || 60;
  let size = maxSize;
  const minSize = 28;
  requestAnimationFrame(() => {
    while (el.scrollWidth > el.clientWidth && size > minSize) {
      size -= 2;
      el.style.fontSize = `${size}px`;
    }
  });
}

function getCorrectMeaning(wordData) {
  return wordData.mainMeaning || wordData.meaning;
}

function getChoices(wordData) {
  const correct = getCorrectMeaning(wordData);
  if (Array.isArray(wordData.choices) && wordData.choices.length === 4) {
    const cleaned = uniqueTexts(wordData.choices);
    if (cleaned.includes(correct) && cleaned.length === 4) return shuffle(cleaned);
  }
  const wrongChoices = getSmartWrongChoices(wordData);
  return shuffle(uniqueTexts([correct, ...wrongChoices]).slice(0, 4));
}

function getSmartWrongChoices(correctWord) {
  const correct = getCorrectMeaning(correctWord);
  const seen = new Set([correct, correctWord.meaning]);
  const wrong = [];
  const addFromPool = (pool) => {
    for (const item of pool) {
      const meaning = getCorrectMeaning(item);
      if (!meaning || seen.has(meaning) || item.rank === correctWord.rank) continue;
      seen.add(meaning);
      wrong.push(meaning);
      if (wrong.length === 3) return true;
    }
    return false;
  };

  const confusionPool = getConfusionPool(correctWord);
  if (addFromPool(confusionPool)) return wrong;

  const sameCategoryAndPos = words
    .filter(w => w.rank !== correctWord.rank && w.category === correctWord.category && getPartOfSpeech(w) === getPartOfSpeech(correctWord))
    .sort((a, b) => Math.abs(a.rank - correctWord.rank) - Math.abs(b.rank - correctWord.rank));
  if (addFromPool(sameCategoryAndPos)) return wrong;

  const sameCategory = words
    .filter(w => w.rank !== correctWord.rank && w.category === correctWord.category)
    .sort((a, b) => Math.abs(a.rank - correctWord.rank) - Math.abs(b.rank - correctWord.rank));
  if (addFromPool(sameCategory)) return wrong;

  const samePartOfSpeech = words
    .filter(w => w.rank !== correctWord.rank && getPartOfSpeech(w) === getPartOfSpeech(correctWord))
    .sort((a, b) => Math.abs(a.rank - correctWord.rank) - Math.abs(b.rank - correctWord.rank));
  if (addFromPool(samePartOfSpeech)) return wrong;

  const nearWords = words
    .filter(w => w.rank !== correctWord.rank)
    .sort((a, b) => Math.abs(a.rank - correctWord.rank) - Math.abs(b.rank - correctWord.rank));
  addFromPool(nearWords);
  return wrong;
}

function getConfusionPool(correctWord) {
  const key = String(correctWord.word || "").toLowerCase();
  const group = CONFUSION_WORD_GROUPS.find(items => items.includes(key));
  if (!group) return [];
  return group
    .filter(item => item !== key)
    .map(item => words.find(w => String(w.word).toLowerCase() === item))
    .filter(Boolean);
}

function markAnswer(isCorrect, clickedButton) {
  if (answered || !currentWord) return;
  answered = true;
  const selectedAnswer = clickedButton ? clickedButton.dataset.meaning : "未回答";
  const rankKey = String(currentWord.rank);
  const category = currentWord.category || "単語";
  const todayKey = getTodayKey();

  stats.total++;
  stats.today++;
  if (!stats.history[rankKey]) {
    stats.history[rankKey] = {
      total: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      word: currentWord.word,
      meaning: getCorrectMeaning(currentWord),
      category,
      partOfSpeech: getPartOfSpeech(currentWord),
      lastResult: null,
      lastAnsweredAt: ""
    };
  }
  const record = stats.history[rankKey];
  record.total++;
  record.word = currentWord.word;
  record.meaning = getCorrectMeaning(currentWord);
  record.category = category;
  record.partOfSpeech = getPartOfSpeech(currentWord);
  record.lastResult = isCorrect ? "correct" : "wrong";
  record.lastAnsweredAt = new Date().toISOString();

  if (!stats.categoryStats[category]) stats.categoryStats[category] = { total: 0, correct: 0, wrong: 0 };
  stats.categoryStats[category].total++;

  if (!stats.dailyStats[todayKey]) stats.dailyStats[todayKey] = { total: 0, correct: 0 };
  stats.dailyStats[todayKey].total++;

  document.querySelectorAll(".choice-btn").forEach(btn => {
    btn.disabled = true;
    if (btn.dataset.meaning === getCorrectMeaning(currentWord)) btn.classList.add("correct");
  });

  if (isCorrect) {
    stats.correct++;
    record.correct++;
    record.streak = (record.streak || 0) + 1;
    stats.categoryStats[category].correct++;
    stats.dailyStats[todayKey].correct++;
    if (record.streak >= 3) {
      stats.wrongRanks = stats.wrongRanks.filter(rank => Number(rank) !== currentWord.rank);
    }
    showResult(true);
  } else {
    record.wrong++;
    record.streak = 0;
    stats.categoryStats[category].wrong++;
    if (clickedButton) clickedButton.classList.add("wrong");
    if (!stats.wrongRanks.map(Number).includes(currentWord.rank)) stats.wrongRanks.push(currentWord.rank);
    showResult(false);
  }

  if (session) {
    session.asked++;
    session.used.push(currentWord.rank);
    if (isCorrect) session.correct++;
    else session.wrongs.push(currentWord);
    session.answers.push({
      rank: currentWord.rank,
      word: currentWord.word,
      correctMeaning: getCorrectMeaning(currentWord),
      selectedAnswer,
      category,
      partOfSpeech: getPartOfSpeech(currentWord),
      isCorrect
    });
    $("next-btn").textContent = session.asked >= session.total ? "結果を見る" : "次へ";
  } else {
    $("next-btn").textContent = "次へ";
  }

  saveStats();
  updateStatsUI();
  renderTodayRecommendations();
}

function showResult(isCorrect) {
  const correct = getCorrectMeaning(currentWord);
  const title = isCorrect ? "正解！" : "不正解";
  const parts = [`<div><strong>${title}</strong>「${escapeHTML(currentWord.word)}」は「${escapeHTML(correct)}」。</div>`];
  parts.push(`<div class="mini-explain"><strong>品詞</strong><br>${escapeHTML(getPartOfSpeech(currentWord))}</div>`);
  if (currentWord.category) parts.push(`<div class="mini-explain"><strong>カテゴリ</strong><br>${escapeHTML(currentWord.category)}</div>`);
  if (currentWord.explanation) parts.push(`<div class="mini-explain"><strong>覚え方</strong><br>${escapeHTML(currentWord.explanation)}</div>`);
  $("result").innerHTML = parts.join("");
  $("result").classList.add("show");
}

function startSession(total = sessionSize, options = {}) {
  const requestedTotal = [10, 50, 100].includes(Number(total)) ? Number(total) : 10;
  sessionSize = requestedTotal;
  updateSizeButtons();

  const basePool = Array.isArray(options.poolOverride) ? options.poolOverride : getRangePool();
  const sortedPool = [...basePool].sort((a, b) => a.rank - b.rank);
  const orderedPool = mode === "random" && !options.keepOrder ? shuffle(sortedPool) : sortedPool;
  const finalTotal = Math.min(requestedTotal, orderedPool.length);

  if (orderedPool.length < 4) {
    alert("問題を作るには単語が4語以上必要です。");
    return;
  }

  session = {
    mode: options.reviewMode ? "wrong" : mode,
    requestedTotal,
    total: finalTotal,
    asked: 0,
    correct: 0,
    wrongs: [],
    answers: [],
    used: [],
    pool: orderedPool.slice(0, finalTotal),
    label: options.label || null
  };

  showScreen("quiz");
  $("next-btn").textContent = "次へ";
  makeQuestion();
}

function startWrongReview() {
  const pool = getWrongReviewPool();
  if (pool.length < 4) {
    alert("復習できる間違い単語がまだ4語未満です。まずは通常問題を解いてみよう。");
    return;
  }
  startSession(sessionSize, { poolOverride: pool, reviewMode: true, label: "間違えた単語の復習" });
}

function getWrongReviewPool() {
  const wrongSet = new Set((stats.wrongRanks || []).map(Number));
  return words.filter(w => wrongSet.has(w.rank)).sort((a, b) => {
    const aw = stats.history[String(a.rank)]?.wrong || 0;
    const bw = stats.history[String(b.rank)]?.wrong || 0;
    if (aw !== bw) return bw - aw;
    return a.rank - b.rank;
  });
}

function finishSession() {
  $("session-result-label").textContent = session.label ? `${session.label}：${session.total}問結果` : `${session.total}問チャレンジ結果`;
  $("session-score").textContent = `${session.correct}/${session.total}`;
  const rate = session.total === 0 ? 0 : session.correct / session.total;
  $("session-message").textContent = rate >= 0.8 ? "かなり良い！この調子。" : rate >= 0.5 ? "あと少し。間違えた単語を復習しよう。" : "まずは小学生の基礎語からもう一回やろう。";
  const box = $("session-wrongs");
  box.innerHTML = "";

  if (!session.answers || session.answers.length === 0) {
    box.innerHTML = `<div class="word-row"><div class="word-main"><b>記録なし</b><span>解いた問題がありません。</span></div></div>`;
  } else {
    session.answers.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "word-row review-row";
      const mark = item.isCorrect ? "○" : "×";
      const markClass = item.isCorrect ? "correct" : "wrong";
      const selectedLine = item.isCorrect
        ? `答え：${escapeHTML(item.correctMeaning)}`
        : `正解：${escapeHTML(item.correctMeaning)} / 選択：${escapeHTML(item.selectedAnswer)}`;
      row.innerHTML = `
        <div class="review-mark ${markClass}">${mark}</div>
        <div class="word-main">
          <b>${index + 1}. ${escapeHTML(item.word)}</b>
          <span>${selectedLine}</span>
          <span>品詞：${escapeHTML(item.partOfSpeech)} / No.${item.rank} / ${escapeHTML(item.category)}</span>
        </div>`;
      box.appendChild(row);
    });
  }
  showScreen("result");
}

function renderCategoryFilter() {
  const container = $("category-filter");
  if (!container) return;
  container.innerHTML = "";

  if (wordIndexMode !== "category") {
    container.classList.remove("show");
    return;
  }

  container.classList.add("show");
  const categories = getCategories();
  const all = document.createElement("button");
  all.className = "category-chip" + (selectedCategory === "all" ? " active" : "");
  all.textContent = "すべて";
  all.addEventListener("click", () => {
    selectedCategory = "all";
    renderCategoryFilter();
    renderWordList();
  });
  container.appendChild(all);

  categories.forEach(category => {
    const btn = document.createElement("button");
    btn.className = "category-chip" + (selectedCategory === category ? " active" : "");
    btn.textContent = category;
    btn.addEventListener("click", () => {
      selectedCategory = category;
      renderCategoryFilter();
      renderWordList();
    });
    container.appendChild(btn);
  });
}

function renderWordList() {
  const container = $("word-list");
  if (!container) return;
  container.innerHTML = "";

  let list = [...words];
  if (wordIndexMode === "category" && selectedCategory !== "all") {
    list = list.filter(item => item.category === selectedCategory);
  }

  list = sortWordList(list);

  if (list.length === 0) {
    container.innerHTML = `<p class="empty-message">単語がありません。</p>`;
    return;
  }

  list.forEach(item => {
    const row = document.createElement("div");
    row.className = "word-row";
    row.innerHTML = `<div class="word-rank">No.${item.rank}</div><div class="word-main"><b>${escapeHTML(item.word)}</b><span>${escapeHTML(getCorrectMeaning(item))} / ${escapeHTML(getPartOfSpeech(item))} / ${escapeHTML(item.category)}</span></div>`;
    container.appendChild(row);
  });
}

function sortWordList(list) {
  if (wordIndexMode === "english") {
    return list.sort((a, b) => a.word.localeCompare(b.word, "en", { sensitivity: "base" }) || a.rank - b.rank);
  }
  if (wordIndexMode === "japanese") {
    return list.sort((a, b) => compareJapanese(a, b));
  }
  return list.sort((a, b) => {
    const ca = categoryRank(a.category);
    const cb = categoryRank(b.category);
    if (ca !== cb) return ca - cb;
    return a.word.localeCompare(b.word, "en", { sensitivity: "base" }) || a.rank - b.rank;
  });
}

function compareJapanese(a, b) {
  const ai = getJapaneseSortKey(a);
  const bi = getJapaneseSortKey(b);
  if (ai !== bi) return ai.localeCompare(bi, "ja");
  return getCorrectMeaning(a).localeCompare(getCorrectMeaning(b), "ja") || a.rank - b.rank;
}

function getJapaneseSortKey(item) {
  const meaning = getCorrectMeaning(item);
  const first = normalizeFirstKana(meaning);
  if (first) return `${String(KANA_ORDER.indexOf(first)).padStart(3, "0")}-${meaning}`;
  const fallback = JA_INITIAL[item.category] || "ん";
  return `${String(KANA_ORDER.indexOf(fallback)).padStart(3, "0")}-${meaning}`;
}

function normalizeFirstKana(text) {
  if (!text) return "";
  const cleaned = String(text).replace(/^[〜~・、。\s「」『』（）()]+/, "");
  const ch = cleaned[0];
  if (!ch) return "";
  return ch.replace(/[ァ-ン]/, s => String.fromCharCode(s.charCodeAt(0) - 0x60));
}

function getCategories() {
  const set = new Set(words.map(w => w.category).filter(Boolean));
  return [...set].sort((a, b) => categoryRank(a) - categoryRank(b) || a.localeCompare(b, "ja"));
}

function categoryRank(category) {
  const index = CATEGORY_ORDER.indexOf(category);
  return index === -1 ? 999 : index;
}

function updateStatsUI() {
  const acc = stats.total === 0 ? "0%" : `${Math.round((stats.correct / stats.total) * 100)}%`;
  const studyDays = Object.keys(stats.dailyStats || {}).filter(key => stats.dailyStats[key]?.total > 0).length;
  if ($("home-loaded-count")) $("home-loaded-count").textContent = words.length;
  if ($("home-today-count")) $("home-today-count").textContent = stats.today;
  if ($("home-correct-count")) $("home-correct-count").textContent = stats.correct;
  if ($("home-accuracy")) $("home-accuracy").textContent = acc;
  if ($("record-total")) $("record-total").textContent = stats.total;
  if ($("record-correct")) $("record-correct").textContent = stats.correct;
  if ($("record-accuracy")) $("record-accuracy").textContent = acc;
  if ($("record-wrong")) $("record-wrong").textContent = stats.wrongRanks.length;
  if ($("record-days")) $("record-days").textContent = studyDays;
  renderWeakCategories();
  renderWeakWords();
}

function renderWeakCategories() {
  const box = $("record-weak-categories");
  if (!box) return;
  const rows = Object.entries(stats.categoryStats || {})
    .map(([category, value]) => {
      const total = value.total || 0;
      const wrong = value.wrong || 0;
      const rate = total === 0 ? 0 : wrong / total;
      return { category, total, wrong, rate };
    })
    .filter(item => item.total > 0)
    .sort((a, b) => b.wrong - a.wrong || b.rate - a.rate)
    .slice(0, 3);
  if (rows.length === 0) {
    box.textContent = "まだ記録がありません。";
    return;
  }
  box.innerHTML = rows.map(item => `<div class="record-chip"><b>${escapeHTML(item.category)}</b><span>ミス ${item.wrong}回 / ${item.total}問</span></div>`).join("");
}

function renderWeakWords() {
  const box = $("record-weak-words");
  if (!box) return;
  const rows = Object.entries(stats.history || {})
    .map(([rank, value]) => ({ rank: Number(rank), ...value }))
    .filter(item => (item.wrong || 0) > 0)
    .sort((a, b) => (b.wrong || 0) - (a.wrong || 0) || a.rank - b.rank)
    .slice(0, 5);
  if (rows.length === 0) {
    box.textContent = "まだ記録がありません。";
    return;
  }
  box.innerHTML = rows.map(item => `<div class="record-chip"><b>No.${item.rank} ${escapeHTML(item.word || "")}</b><span>${escapeHTML(item.meaning || "")} / ミス ${item.wrong || 0}回</span></div>`).join("");
}

function renderTodayRecommendations() {
  const box = $("today-recommendations");
  if (!box) return;
  const wrongCount = (stats.wrongRanks || []).length;
  const currentRangeLabel = `${rangeStart}〜${rangeEnd}`;
  const recommendations = [
    {
      title: `${currentRangeLabel}語を10問`,
      desc: "まずは短く復習。毎日続けやすい量です。",
      button: "始める",
      action: () => { sessionSize = 10; updateSizeButtons(); startSession(10); }
    },
    {
      title: wrongCount >= 4 ? `間違えた単語を復習（${wrongCount}語）` : "間違えた単語をためる",
      desc: wrongCount >= 4 ? "苦手な単語だけを優先して出します。" : "通常問題を解くと、間違えた単語がここに出ます。",
      button: wrongCount >= 4 ? "復習する" : "通常問題へ",
      action: () => wrongCount >= 4 ? startWrongReview() : showScreen("setup")
    },
    {
      title: "100語チャレンジ",
      desc: "時間がある日に、選んだ範囲をまとめて確認します。",
      button: "挑戦する",
      action: () => { sessionSize = 100; updateSizeButtons(); startSession(100); }
    }
  ];
  box.innerHTML = "";
  recommendations.forEach(item => {
    const card = document.createElement("div");
    card.className = "recommendation-item";
    card.innerHTML = `<div><b>${escapeHTML(item.title)}</b><span>${escapeHTML(item.desc)}</span></div><button class="mini-btn">${escapeHTML(item.button)}</button>`;
    card.querySelector("button").addEventListener("click", item.action);
    box.appendChild(card);
  });
}

function updateSetupSummary() {
  const pool = getRangePool();
  const modeName = mode === "random" ? "ランダム" : "昇順";
  if ($("setup-level-title")) $("setup-level-title").textContent = `小学生英単語 ${rangeStart}〜${rangeEnd}`;
  if ($("setup-level-desc")) {
    $("setup-level-desc").textContent = `${rangeStart}〜${rangeEnd}語から、${modeName}で${sessionSize}問出します。対象は${pool.length}語です。`;
  }
}

function uniqueTexts(list) {
  const result = [];
  const seen = new Set();
  list.forEach(item => {
    const text = String(item || "").trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    result.push(text);
  });
  return result;
}

function createInitialStats() {
  return { total: 0, correct: 0, today: 0, todayDate: getTodayKey(), wrongRanks: [], history: {}, categoryStats: {}, dailyStats: {} };
}

function loadStats() {
  let loaded;
  try { loaded = JSON.parse(localStorage.getItem(STORAGE_STATS)) || createInitialStats(); } catch { loaded = createInitialStats(); }
  loaded.wrongRanks = Array.isArray(loaded.wrongRanks) ? loaded.wrongRanks : [];
  loaded.history = loaded.history && typeof loaded.history === "object" ? loaded.history : {};
  loaded.categoryStats = loaded.categoryStats && typeof loaded.categoryStats === "object" ? loaded.categoryStats : {};
  loaded.dailyStats = loaded.dailyStats && typeof loaded.dailyStats === "object" ? loaded.dailyStats : {};
  if (loaded.todayDate !== getTodayKey()) { loaded.today = 0; loaded.todayDate = getTodayKey(); }
  return loaded;
}

function saveStats() {
  stats.todayDate = getTodayKey();
  localStorage.setItem(STORAGE_STATS, JSON.stringify(stats));
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function shuffle(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function escapeHTML(text) {
  return String(text)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function registerServiceWorker() {
  if (location.protocol === "file:") return;
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("service-worker.js").catch(console.warn);
}
