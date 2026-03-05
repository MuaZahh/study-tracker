-- Study timer sessions table
create table study_timer_sessions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete cascade,
  name text not null default '',
  duration_seconds integer not null,
  mode text not null check (mode in ('stopwatch', 'countdown')),
  started_at timestamptz not null,
  created_at timestamptz default now()
);

-- Index for fast lookups by subject
create index idx_study_timer_sessions_subject_id on study_timer_sessions(subject_id);

-- RLS: users can only access timer sessions for their own subjects
alter table study_timer_sessions enable row level security;

create policy "Users can view their own timer sessions"
  on study_timer_sessions for select
  using (subject_id in (select id from subjects where user_id = auth.uid()));

create policy "Users can insert their own timer sessions"
  on study_timer_sessions for insert
  with check (subject_id in (select id from subjects where user_id = auth.uid()));

create policy "Users can delete their own timer sessions"
  on study_timer_sessions for delete
  using (subject_id in (select id from subjects where user_id = auth.uid()));
