-- The Super admin dashboard reads and writes through api/admin.ts.
--
-- That function uses the service key, so this file gives that role the rights
-- it needs on the tables the dashboard shows. Row level security is bypassed
-- for the service role, but a missing table grant still refuses a read.
--
-- Run this file once in the Supabase SQL editor. Safe to run again.

grant select on public.app_state to service_role;
grant select on public.plus_subs to service_role;
grant select on public.push_subs to service_role;
grant select on public.app_downloads to service_role;
grant select on public.ozow_payments to service_role;
grant select on public.launch_waitlist to service_role;
-- The shop's tracker waitlist: the admin reads it, no browser can.
grant select on public.waitlist to service_role;
grant select, insert, delete on public.events to service_role;
grant select, insert on public.market_enquiries to service_role;

-- A manual plan month uses the same function the payment notification uses.
grant execute on function public.grant_plus(uuid, int, text, text) to service_role;

-- To end a plan from the dashboard, the delete must be allowed.
grant delete on public.plus_subs to service_role;
