-- Reset the 2027 budget from the current 2026 budget lines.
--
-- Alternative to Budget → 2027 → "Set up 2027 from 2026" in the app.
-- The app does not run this file. Nothing here has been executed.
-- The page copies lines in one upsert before it removes leftovers and month
-- checks. This script does the whole reset in a single transaction.
--
-- What a successful run does:
--   * Deletes 2027 rows from budget_lines and budget_month_status.
--   * Copies every 2026 line, including custom lines: same line_key,
--     monthly_budget, hidden, is_custom, label, and section.
--   * Sets Jan–Dec actuals to 0. Does not copy 2026 actuals.
--   * Does not copy month checks, so 2027 starts with none ticked.
--   * Inserts one budget_audit row for the setup.
--   * Does not change 2026, budget_line_visibility, or any other year.
--
-- What it does not do: no schema changes, no RLS, policies, grants, or
-- changes to set_user_password / verify_user_login.
--
-- Refuses to run if 2026 has no budget lines, so an empty source cannot
-- wipe 2027. Expects the hidden / is_custom / label / section columns
-- already present on budget_lines.
--
-- Preview the source first (read-only; safe to run on its own):
--   select line_key, monthly_budget, hidden, is_custom, label, section
--   from budget_lines
--   where year = 2026
--   order by line_key;

begin;

do $$
declare
  source_count integer;
begin
  select count(*) into source_count from budget_lines where year = 2026;
  if source_count = 0 then
    raise exception 'Refusing to reset 2027: 2026 has no budget_lines';
  end if;
end $$;

delete from budget_month_status where year = 2027;

delete from budget_lines where year = 2027;

insert into budget_lines (year, line_key, monthly_budget, actuals, hidden, is_custom, label, section)
select
  2027,
  line_key,
  monthly_budget,
  jsonb_build_object(
    'Jan', 0, 'Feb', 0, 'Mar', 0, 'Apr', 0,
    'May', 0, 'Jun', 0, 'Jul', 0, 'Aug', 0,
    'Sep', 0, 'Oct', 0, 'Nov', 0, 'Dec', 0
  ),
  coalesce(hidden, false),
  coalesce(is_custom, false),
  label,
  section
from budget_lines
where year = 2026;

insert into budget_audit (line_key, year, field, old_value, new_value, user_name)
select
  '__year__',
  2027,
  'year_setup',
  '2026',
  count(*)::text || ' lines copied from 2026, actuals blank, month checks cleared',
  'sql/2027-reset-from-2026.sql'
from budget_lines
where year = 2027;

commit;
