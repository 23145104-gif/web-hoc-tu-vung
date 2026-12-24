// FILE NÀY LO GIAO DIỆN: hiển thị dữ liệu và xử lý khi bấm nút.

// Lấy sẵn các phần tử trên trang
const deckScreen = document.querySelector("#deck-screen");
const wordScreen = document.querySelector("#word-screen");
const deckForm = document.querySelector("#deck-form");
const wordForm = document.querySelector("#word-form");
const deckList = document.querySelector("#deck-list");
const wordList = document.querySelector("#word-list");
const cancelEdit = document.querySelector("#cancel-edit");
const loginForm = document.querySelector("#login-form");

let currentDeck = null;   // bộ từ đang mở
let editingWordId = null; // id của từ đang sửa (null = đang thêm mới)

const LANGUAGE_NAMES = { en: "Tiếng Anh", ja: "Tiếng Nhật" };

// ---------- Hàm phụ ----------

// Tạo một thẻ HTML. Dùng textContent để chữ bạn nhập không bị hiểu thành mã HTML.
function createElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function createButton(text, className, onClick) {
  const button = createElement("button", text, className);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

// Xử lý gửi biểu mẫu: khóa nút trong lúc chờ mạng để không bị lưu 2 lần
function onSubmit(form, action) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); // không cho trang tải lại
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await action();
    } finally {
      button.disabled = false;
    }
  });
}

// Mọi lỗi chưa được xử lý (mất mạng, sai mật khẩu...) đều hiện thông báo
window.addEventListener("unhandledrejection", (event) => {
  alert("Có lỗi: " + event.reason.message);
});

// ---------- Đăng nhập ----------

async function start() {
  if (await store.isLoggedIn()) {
    await showDecks();
  } else {
    loginForm.hidden = false;
    deckScreen.hidden = true;
    wordScreen.hidden = true;
  }
}

onSubmit(loginForm, async () => {
  await store.login(loginForm.elements.email.value.trim(), loginForm.elements.password.value);
  loginForm.reset();
  await start();
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  await store.logout();
  deckList.replaceChildren();
  await start();
});

// ---------- Màn hình bộ từ ----------

async function showDecks() {
  currentDeck = null;
  loginForm.hidden = true;
  deckScreen.hidden = false;
  wordScreen.hidden = true;

  const decks = await store.getDecks();
  deckList.replaceChildren(); // xóa danh sách cũ rồi vẽ lại

  for (const deck of decks) {
    const item = createElement("li");
    item.append(
      createElement("div", deck.name, "term"),
      createElement("p", `${LANGUAGE_NAMES[deck.language]} · ${deck.wordCount} từ`, "muted")
    );

    const row = createElement("div", "", "row");
    row.append(
      createButton("Mở", "", () => openDeck(deck)),
      createButton("Xóa", "danger", async () => {
        if (!confirm(`Xóa bộ "${deck.name}" và ${deck.wordCount} từ bên trong?`)) return;
        await store.deleteDeck(deck.id);
        showDecks();
      })
    );
    item.append(row);
    deckList.append(item);
  }
}

onSubmit(deckForm, async () => {
  const name = deckForm.elements.name.value.trim();
  if (!name) return;
  await store.addDeck({ name, language: deckForm.elements.language.value });
  deckForm.reset();
  await showDecks();
});

// ---------- Màn hình từ vựng ----------

async function openDeck(deck) {
  currentDeck = deck;
  deckScreen.hidden = true;
  wordScreen.hidden = false;
  document.querySelector("#deck-title").textContent = deck.name;
  document.querySelector("#reading-label").textContent =
    deck.language === "ja" ? "Cách đọc (kana)" : "Phiên âm (IPA)";
  resetWordForm();
  await showWords();
}

async function showWords() {
  const words = await store.getWords(currentDeck.id);
  document.querySelector("#word-count").textContent =
    words.length ? `${words.length} từ` : "Bộ này chưa có từ nào.";
  wordList.replaceChildren();

  for (const word of words) {
    const item = createElement("li");
    item.append(createElement("div", word.term, "term"));

    const details = [word.reading, word.pos].filter(Boolean).join(" · ");
    if (details) item.append(createElement("div", details, "muted"));
    item.append(createElement("p", word.meaning));
    if (word.example) item.append(createElement("p", word.example, "muted"));

    const row = createElement("div", "", "row");
    row.append(
      createButton("Sửa", "secondary", () => startEdit(word)),
      createButton("Xóa", "danger", async () => {
        if (!confirm(`Xóa từ "${word.term}"?`)) return;
        await store.deleteWord(word.id);
        if (editingWordId === word.id) resetWordForm();
        showWords();
      })
    );
    item.append(row);
    wordList.append(item);
  }
}

const WORD_FIELDS = ["term", "reading", "pos", "meaning", "example"];

// Đổ dữ liệu của một từ lên biểu mẫu để sửa
function startEdit(word) {
  editingWordId = word.id;
  for (const field of WORD_FIELDS) {
    wordForm.elements[field].value = word[field] || "";
  }
  document.querySelector("#word-form-title").textContent = "Sửa từ";
  document.querySelector("#save-word").textContent = "Lưu thay đổi";
  cancelEdit.hidden = false;
  wordForm.scrollIntoView({ behavior: "smooth" });
}

function resetWordForm() {
  editingWordId = null;
  wordForm.reset();
  document.querySelector("#word-form-title").textContent = "Thêm từ";
  document.querySelector("#save-word").textContent = "Thêm từ";
  cancelEdit.hidden = true;
}

onSubmit(wordForm, async () => {
  const word = { deckId: currentDeck.id };
  for (const field of WORD_FIELDS) {
    word[field] = wordForm.elements[field].value.trim();
  }
  if (!word.term || !word.meaning) return; // chỉ gõ dấu cách thì không lưu
  if (editingWordId) word.id = editingWordId;

  await store.saveWord(word);
  resetWordForm();
  await showWords();
  wordForm.elements.term.focus(); // sẵn sàng gõ từ tiếp theo
});

cancelEdit.addEventListener("click", resetWordForm);
document.querySelector("#back-button").addEventListener("click", showDecks);

// Chạy khi mở trang
start();
