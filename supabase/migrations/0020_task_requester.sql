-- Quote-request tasks: remember who asked, what for, and where the email is, so the CRM can
-- match the requester to a contact and tie the finished quote back to the task.

alter table tasks
  add column requester_name text,
  add column requester_email text,
  add column requester_phone text,
  add column requester_company text,
  add column project_name text,
  add column email_link text,
  add column contact_id uuid references contacts(id) on delete set null,
  add column project_id uuid references projects(id) on delete set null;

create index tasks_contact_id_idx on tasks (contact_id);
create index tasks_project_id_idx on tasks (project_id);
