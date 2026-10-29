-- 일반 직군(공장·병원·물류 등) 허용
-- Supabase SQL Editor에서 실행하세요.

alter table public.calendars
  drop constraint if exists calendars_agency_check;

alter table public.calendars
  add constraint calendars_agency_check
  check (agency in ('police', 'fire', 'general'));

notify pgrst, 'reload schema';
