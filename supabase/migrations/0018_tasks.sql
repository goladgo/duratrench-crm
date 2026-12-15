-- Tasks / follow-ups: replaces the weekly planner on the dashboard.
-- A task is a to-do with an optional due date and an optional link to a branch/firm
-- (location), so "follow up with Ferguson Chico about the quote" can jump straight to it.
-- planned_visits is left in place (old data preserved) but is no longer used by the UI.

create table tasks (
  id uuid primary key default gen_random_uuid(),
  rep_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  due_date date,
  location_id uuid references locations(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index tasks_rep_open_idx on tasks (rep_id, completed_at, due_date);
create index tasks_location_id_idx on tasks (location_id);

alter table tasks enable row level security;

create policy "reps manage own tasks" on tasks
  for all using (rep_id = auth.uid()) with check (rep_id = auth.uid());
