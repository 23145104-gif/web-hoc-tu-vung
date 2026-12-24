// FILE NÀY LO PHẦN ÔN TẬP: tạo câu hỏi, chấm điểm, hiện kết quả.

const quizScreen = document.querySelector("#quiz-screen");
const quizSetup = document.querySelector("#quiz-setup");
const quizBox = document.querySelector("#quiz-box");

let quizWords = []; // tất cả từ trong bộ đang ôn
let quiz = null;    // lượt làm bài hiện tại

// Trộn ngẫu nhiên một danh sách (thuật toán Fisher-Yates)
function shuffle(list) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Chuẩn hóa để so sánh: không phân biệt hoa thường, khoảng trắng thừa.
// Vẫn giữ dấu tiếng Việt, vì "ma" và "má" khác nghĩa.
function normalize(text) {
  return (text || "").normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
}

// Kiểu bài quyết định: hỏi cái gì, đáp án là cột nào
const MODES = {
  "choose-meaning": { ask: "term", answer: "meaning", choices: true },
  "choose-term": { ask: "meaning", answer: "term", choices: true },
  "type-term": { ask: "meaning", answer: "term", choices: false },
  "type-meaning": { ask: "term", answer: "meaning", choices: false },
};

// Các đáp án được chấp nhận. Ví dụ nghĩa "học, học tập" thì gõ "học" cũng đúng.
function acceptedAnswers(word, field) {
  const answers = [word[field], ...word[field].split(/[,;\/、，]/)];
  // Tiếng Nhật: gõ cách đọc kana thay cho kanji cũng được
  if (field === "term" && currentDeck.language === "ja" && word.reading) {
    answers.push(word.reading);
  }
  return answers.map(normalize).filter(Boolean);
}

// 1 đáp án đúng + 3 đáp án nhiễu, ưu tiên từ cùng loại
function makeChoices(word, mode) {
  const { ask, answer } = MODES[mode];
  const others = shuffle(quizWords).filter(
    // bỏ những từ cũng trả lời đúng cho câu hỏi này
    (w) => normalize(w[ask]) !== normalize(word[ask])
  );
  others.sort((a, b) => (b.pos === word.pos) - (a.pos === word.pos));

  const choices = [word[answer]];
  for (const other of others) {
    if (choices.length === 4) break;
    if (!choices.some((c) => normalize(c) === normalize(other[answer]))) {
      choices.push(other[answer]);
    }
  }
  return shuffle(choices);
}

// ---------- Mở màn hình ôn tập ----------

document.querySelector("#quiz-button").addEventListener("click", async () => {
  quizWords = await store.getWords(currentDeck.id);
  if (!quizWords.length) return alert("Bộ này chưa có từ nào.");
  wordScreen.hidden = true;
  quizScreen.hidden = false;
  quizSetup.hidden = false;
  quizBox.hidden = true;
});

document.querySelector("#quiz-exit").addEventListener("click", () => {
  quiz = null;
  quizScreen.hidden = true;
  openDeck(currentDeck);
});

quizSetup.addEventListener("submit", (event) => {
  event.preventDefault();
  const mode = quizSetup.elements.mode.value;
  if (MODES[mode].choices) {
    const distinct = new Set(quizWords.map((w) => normalize(w[MODES[mode].answer])));
    if (distinct.size < 4) return alert("Trắc nghiệm cần ít nhất 4 từ khác nhau.");
  }
  startQuiz(mode, quizWords);
});

function startQuiz(mode, words) {
  quiz = { mode, questions: shuffle(words), index: 0, score: 0, wrong: [] };
  quizSetup.hidden = true;
  quizBox.hidden = false;
  showQuestion();
}

// ---------- Làm bài ----------

function showQuestion() {
  const { ask, answer, choices } = MODES[quiz.mode];
  const word = quiz.questions[quiz.index];
  quizBox.replaceChildren(
    createElement("p", `Câu ${quiz.index + 1}/${quiz.questions.length}`, "muted"),
    createElement("p", word[ask], "term")
  );

  if (choices) {
    const list = createElement("div", "", "choices");
    for (const choice of makeChoices(word, quiz.mode)) {
      const button = createButton(choice, "secondary", () => {
        const correct = normalize(choice) === normalize(word[answer]);
        for (const b of list.children) {
          b.disabled = true; // chỉ được chọn 1 lần
          if (b.textContent === word[answer]) b.classList.add("correct");
        }
        if (!correct) button.classList.add("wrong");
        showFeedback(word, correct);
      });
      list.append(button);
    }
    quizBox.append(list);
  } else {
    const form = createElement("form");
    const input = createElement("input");
    input.placeholder = answer === "term" ? "Gõ từ..." : "Gõ nghĩa tiếng Việt...";
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.required = true;
    const button = createElement("button", "Trả lời");
    form.append(input, button);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      input.disabled = true;
      button.disabled = true;
      const correct = acceptedAnswers(word, answer).includes(normalize(input.value));
      showFeedback(word, correct, true);
    });
    quizBox.append(form);
    input.focus();
  }
}

// Báo đúng/sai, hiện đầy đủ thông tin của từ
function showFeedback(word, correct, typed) {
  const feedback = createElement("div", "", "feedback");
  const title = createElement("strong", correct ? "✓ Đúng" : "✗ Chưa đúng", correct ? "good" : "bad");
  const info = [word.term, word.reading, word.meaning].filter(Boolean).join(" · ");
  feedback.append(title, createElement("p", info));
  if (word.example) feedback.append(createElement("p", word.example, "muted"));

  // Điểm chỉ được cộng khi bấm "Tiếp", nên còn kịp sửa nếu máy chấm sai
  const next = (isCorrect) => {
    if (isCorrect) quiz.score++;
    else quiz.wrong.push(word);
    quiz.index++;
    if (quiz.index < quiz.questions.length) showQuestion();
    else showResult();
  };
  const row = createElement("div", "", "row");
  const nextButton = createButton("Tiếp →", "", () => next(correct));
  row.append(nextButton);
  if (typed && !correct) {
    row.append(createButton("Tôi trả lời đúng", "secondary", () => next(true)));
  }
  feedback.append(row);
  quizBox.append(feedback);
  nextButton.focus({ preventScroll: true }); // bấm Enter là sang câu kế
}

function showResult() {
  quizBox.replaceChildren(
    createElement("p", `Bạn đúng ${quiz.score}/${quiz.questions.length} câu`, "term")
  );
  const row = createElement("div", "", "row");
  const { mode, wrong, questions } = quiz;

  if (wrong.length) {
    quizBox.append(createElement("p", "Các từ cần ôn lại:"));
    for (const word of wrong) {
      quizBox.append(createElement("p", `${word.term} — ${word.meaning}`));
    }
    row.append(createButton("Làm lại từ sai", "", () => startQuiz(mode, wrong)));
  }
  row.append(
    createButton("Làm lại tất cả", "secondary", () => startQuiz(mode, quizWords)),
    createButton("Đổi kiểu bài", "secondary", () => {
      quizSetup.hidden = false;
      quizBox.hidden = true;
    })
  );
  quizBox.append(row);
}
