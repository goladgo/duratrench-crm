-- Lets an automated email scan create tasks idempotently: one task per source email
-- per rep, so repeated scans (morning + noon) can't create duplicates.

alter table tasks add column source_email_id text;
create unique index tasks_rep_source_email_idx on tasks (rep_id, source_email_id) where source_email_id is not null;
