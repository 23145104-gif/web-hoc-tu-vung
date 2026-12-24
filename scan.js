// FILE NÀY LO MÀN HÌNH "LỌC TỪ BẰNG AI": dán chữ -> duyệt -> lưu.

const scanScreen = document.querySelector("#scan-screen");
const scanForm = document.querySelector("#scan-form");
const reviewForm = document.querySelector("#review-form");
const reviewList = document.querySelector("#review-list");
const aiKeyInput = document.querySelector("#ai-key");
const aiModelInput = document.querySelector("#ai-model");

const LEVELS = { en: ["A1", "A2", "B1", "B2", "C1"], ja: ["N5", "N4", "N3", "N2", "N1"] };

let scanNumber = 0; // tăng lên mỗi khi mở/thoát, để bỏ qua kết quả về muộn
let pickedFiles = []; // ảnh và PDF đang chờ gửi

const fileInput = document.querySelector("#scan-files");
const fileList = document.querySelector("#file-list");
const MAX_FILES = 5;
const MAX_PDF_BYTES = 10 * 1024 * 1024;

// ---------- Chọn ảnh, PDF ----------

function showFiles() {
  fileList.replaceChildren();
  pickedFiles.forEach((file, index) => {
    const item = createElement("li", file.name || "Ảnh đã dán");
    item.append(createButton("Bỏ", "danger", () => {
      pickedFiles.splice(index, 1);
      showFiles();
    }));
    fileList.append(item);
  });
}

function addFiles(files) {
  for (const file of files) {
    const isPdf = file.type === "application/pdf";
    if (!isPdf && !file.type.startsWith("image/")) alert(`"${file.name}" không phải ảnh hay PDF.`);
    else if (isPdf && file.size > MAX_PDF_BYTES) alert("PDF lớn hơn 10 MB. Hãy tách nhỏ.");
    else if (pickedFiles.length >= MAX_FILES) return alert(`Mỗi lần tối đa ${MAX_FILES} tệp.`);
    else pickedFiles.push(file);
  }
  showFiles();
}

fileInput.addEventListener("change", () => {
  addFiles(fileInput.files);
  fileInput.value = ""; // để chọn tiếp được tệp khác
});

document.addEventListener("paste", (event) => {
  if (scanScreen.hidden || !event.clipboardData.files.length) return; // dán chữ thì để yên
  event.preventDefault();
  addFiles(event.clipboardData.files);
});

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]); // bỏ phần "data:...;base64,"
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Ảnh điện thoại rất to: thu nhỏ còn tối đa 2000px để gửi nhanh hơn mà vẫn đọc được chữ
async function prepareFile(file) {
  if (file.type === "application/pdf") {
    return { mimeType: file.type, data: await toBase64(file) };
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("Trình duyệt không mở được ảnh này. Hãy dùng ảnh JPG hoặc PNG.");
  });
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // ảnh PNG nền trong suốt sẽ thành nền trắng
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return { mimeType: "image/jpeg", data: await toBase64(blob) };
}

// ---------- Cài đặt AI (lưu trên từng thiết bị) ----------

aiKeyInput.value = localStorage.getItem("gemini-key") || "";
aiModelInput.value = localStorage.getItem("gemini-model") || DEFAULT_MODEL;
aiKeyInput.addEventListener("change", () => localStorage.setItem("gemini-key", aiKeyInput.value.trim()));
aiModelInput.addEventListener("change", () => localStorage.setItem("gemini-model", aiModelInput.value.trim()));

// ---------- Mở và thoát ----------

document.querySelector("#scan-button").addEventListener("click", () => {
  scanNumber++;
  wordScreen.hidden = true;
  scanScreen.hidden = false;
  reviewForm.hidden = true;
  scanForm.reset();
  pickedFiles = [];
  showFiles();
  const levels = LEVELS[currentDeck.language];
  scanForm.elements.level.replaceChildren(...levels.map((l) => createElement("option", l)));
  scanForm.elements.level.value = levels[2]; // mặc định mức giữa
  document.querySelector("#ai-settings").open = !aiKeyInput.value;
});

document.querySelector("#scan-exit").addEventListener("click", () => {
  scanNumber++;
  scanScreen.hidden = true;
  openDeck(currentDeck);
});

// ---------- Gọi AI ----------

onSubmit(scanForm, async () => {
  const key = aiKeyInput.value.trim();
  const text = scanForm.elements.text.value.trim();
  if (!key) {
    document.querySelector("#ai-settings").open = true;
    return alert("Hãy dán Gemini API key vào ô Cài đặt AI trước.");
  }
  if (!text && !pickedFiles.length) return alert("Hãy chọn ảnh, PDF hoặc dán văn bản.");

  const myScan = ++scanNumber;
  const button = scanForm.querySelector('[type="submit"]');
  button.textContent = "Đang lọc từ...";
  reviewForm.hidden = true;
  try {
    const files = await Promise.all(pickedFiles.map(prepareFile));
    const found = await extractWords({
      text,
      files,
      language: currentDeck.language,
      level: scanForm.elements.level.value,
      kind: scanForm.elements.kind.value,
      key,
      model: aiModelInput.value.trim() || DEFAULT_MODEL,
      onStatus: (model) => (button.textContent = `Đang lọc từ (${model})...`),
    });
    const existing = await store.getWords(currentDeck.id);
    if (myScan !== scanNumber) return; // người dùng đã thoát ra
    if (!found.length) return alert("Không tìm được từ nào phù hợp.");
    showReview(found, new Set(existing.map((w) => normalize(w.term))));
  } finally {
    button.textContent = "Lọc từ";
  }
});

// ---------- Duyệt và sửa ----------

const POS_LIST = ["", "danh từ", "động từ", "tính từ", "trạng từ", "cụm từ", "thành ngữ"];
const PLACEHOLDERS = { term: "Từ", reading: "Cách đọc", meaning: "Nghĩa", example: "Câu ví dụ" };

function showReview(words, existingTerms) {
  reviewList.replaceChildren();
  for (const word of words) {
    const duplicate = existingTerms.has(normalize(word.term));
    const item = createElement("li");

    const check = createElement("input");
    check.type = "checkbox";
    check.checked = !duplicate; // từ đã có thì bỏ tick sẵn
    const label = createElement("label", "", "check");
    label.append(check, createElement("span", duplicate ? "Đã có trong bộ" : "Giữ từ này"));
    item.append(label);

    for (const field of ["term", "reading", "pos", "meaning", "example"]) {
      let input;
      if (field === "pos") {
        input = createElement("select");
        for (const pos of POS_LIST) {
          const option = createElement("option", pos || "(không rõ)");
          option.value = pos;
          input.append(option);
        }
        input.value = POS_LIST.includes(word.pos) ? word.pos : "";
      } else {
        input = createElement("input");
        input.value = word[field];
        input.placeholder = PLACEHOLDERS[field];
      }
      input.name = field;
      input.setAttribute("aria-label", PLACEHOLDERS[field] || "Loại từ");
      item.append(input);
    }
    reviewList.append(item);
  }
  reviewForm.hidden = false;
}

onSubmit(reviewForm, async () => {
  const words = [];
  for (const item of reviewList.children) {
    if (!item.querySelector('[type="checkbox"]').checked) continue;
    const word = {};
    for (const field of ["term", "reading", "pos", "meaning", "example"]) {
      word[field] = item.querySelector(`[name="${field}"]`).value.trim();
    }
    if (!word.term || !word.meaning) return alert("Từ được tick phải có đủ từ và nghĩa.");
    words.push(word);
  }
  if (!words.length) return alert("Bạn chưa tick từ nào.");

  await store.addWords(currentDeck.id, words);
  scanNumber++;
  scanScreen.hidden = true;
  await openDeck(currentDeck);
});
