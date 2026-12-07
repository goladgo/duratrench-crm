-- Project location, filled by "Import quote from ODIS" (the quote PDF carries City and State).
-- Free text so a full street address can be typed here later.

alter table projects
  add column if not exists address text;
