// FILE NÀY CHỈ LO VIỆC LƯU VÀ ĐỌC DỮ LIỆU (trên Supabase).

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Supabase trả về { data, error }. Có lỗi thì ném ra để app.js báo cho người dùng.
function check({ data, error }) {
  if (error) throw error;
  return data;
}

const store = {
  async isLoggedIn() {
    return Boolean(check(await db.auth.getSession()).session);
  },

  async login(email, password) {
    check(await db.auth.signInWithPassword({ email, password }));
  },

  async logout() {
    check(await db.auth.signOut({ scope: "local" })); // chỉ đăng xuất máy này
  },

  async getDecks() {
    // words(count): đếm luôn số từ trong mỗi bộ
    const rows = check(await db.from("decks").select("*, words(count)").order("created_at"));
    return rows.map((d) => ({ ...d, wordCount: d.words[0].count }));
  },

  async addDeck(deck) {
    check(await db.from("decks").insert(deck));
  },

  async deleteDeck(deckId) {
    check(await db.from("decks").delete().eq("id", deckId));
  },

  async getWords(deckId) {
    return check(await db.from("words").select("*").eq("deck_id", deckId).order("created_at"));
  },

  // Từ có id thì là sửa, chưa có id thì là thêm mới
  async saveWord({ id, deckId, ...fields }) {
    const row = { ...fields, deck_id: deckId };
    const table = db.from("words");
    check(await (id ? table.update(row).eq("id", id) : table.insert(row)));
  },

  // Thêm nhiều từ trong một lần gọi
  async addWords(deckId, words) {
    check(await db.from("words").insert(words.map((w) => ({ ...w, deck_id: deckId }))));
  },

  async deleteWord(wordId) {
    check(await db.from("words").delete().eq("id", wordId));
  },
};
