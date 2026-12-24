-- Chạy toàn bộ file này MỘT LẦN trong Supabase: SQL Editor -> New query -> Run

create table decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  language text not null,
  created_at timestamptz not null default now()
);

create table words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deck_id uuid not null references decks (id) on delete cascade, -- xóa bộ thì xóa luôn từ
  term text not null,
  reading text,
  pos text,
  meaning text not null,
  example text,
  created_at timestamptz not null default now()
);

-- Cho người ĐÃ ĐĂNG NHẬP được dùng bảng, khách lạ thì không
grant select, insert, update, delete on decks, words to authenticated;

-- Row Level Security: mỗi người chỉ thấy và sửa được dòng của chính mình
alter table decks enable row level security;
alter table words enable row level security;

create policy "own decks" on decks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own words" on words for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
