-- AI 原理教學平台：學習歷程資料表（PostgreSQL / Supabase）
-- 用法：在 Supabase 專案左側選 SQL Editor → New query，整段貼上後按 Run。可以重複執行。

create table if not exists public.events (
  id          bigint generated always as identity primary key,
  event_id    uuid not null unique,                    -- 學生瀏覽器產生，重送時用來避免重複
  received_at timestamptz not null default now(),      -- 伺服器收到的時間
  client_time timestamptz,                             -- 學生電腦上發生的時間
  code        text not null check (char_length(code) between 1 and 32),   -- 匿名代碼
  module      text not null,
  action      text not null check (char_length(action) between 1 and 64),
  detail      jsonb not null default '{}'::jsonb check (pg_column_size(detail) < 16000)
);

-- 允許的模組（新增模組時改這裡，再重新執行整個檔案）
alter table public.events drop constraint if exists events_module_check;
alter table public.events add constraint events_module_check check (module in ('knn', 'cifar', 'text'));

create index if not exists events_code_idx on public.events (code);
create index if not exists events_module_action_idx on public.events (module, action);

-- 安全規則：網頁用的公開金鑰只能「新增」紀錄，不能讀取、修改或刪除。
-- 老師在 Supabase 後台（Table Editor）以管理者身分查看，不受這個限制。
alter table public.events enable row level security;

drop policy if exists "students can insert events" on public.events;
create policy "students can insert events"
  on public.events for insert
  to anon
  with check (true);

revoke all on public.events from anon;
grant insert on public.events to anon;
