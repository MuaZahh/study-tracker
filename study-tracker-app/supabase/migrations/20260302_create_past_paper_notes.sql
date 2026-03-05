-- Past paper notes table (one note per paper)
create table past_paper_notes (
  id uuid primary key default gen_random_uuid(),
  past_paper_id uuid not null references past_papers(id) on delete cascade,
  title text not null default '',
  body text not null default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- One note per paper
create unique index idx_past_paper_notes_paper on past_paper_notes(past_paper_id);

-- RLS: users can only access notes for their own subjects' papers
alter table past_paper_notes enable row level security;

create policy "Users can view their own paper notes"
  on past_paper_notes for select
  using (past_paper_id in (
    select pp.id from past_papers pp
    join subjects s on s.id = pp.subject_id
    where s.user_id = auth.uid()
  ));

create policy "Users can insert their own paper notes"
  on past_paper_notes for insert
  with check (past_paper_id in (
    select pp.id from past_papers pp
    join subjects s on s.id = pp.subject_id
    where s.user_id = auth.uid()
  ));

create policy "Users can update their own paper notes"
  on past_paper_notes for update
  using (past_paper_id in (
    select pp.id from past_papers pp
    join subjects s on s.id = pp.subject_id
    where s.user_id = auth.uid()
  ));

create policy "Users can delete their own paper notes"
  on past_paper_notes for delete
  using (past_paper_id in (
    select pp.id from past_papers pp
    join subjects s on s.id = pp.subject_id
    where s.user_id = auth.uid()
  ));
