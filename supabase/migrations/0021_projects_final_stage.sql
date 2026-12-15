-- Open projects the rep believes are in the final stage and likely to close soon.
-- Shown in a "Final Stage" section on /projects, used for forecasting.
alter table projects add column final_stage boolean not null default false;
