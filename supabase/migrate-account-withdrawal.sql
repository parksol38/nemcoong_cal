-- 계정 탈퇴(근무표 나가기·달력 삭제)용 DELETE 권한
-- Supabase SQL Editor에서 이 파일 전체를 실행하세요.

drop policy if exists "devices_delete" on public.calendar_devices;
create policy "devices_delete" on public.calendar_devices
  for delete using (true);

drop policy if exists "calendars_delete" on public.calendars;
create policy "calendars_delete" on public.calendars
  for delete using (true);

notify pgrst, 'reload schema';
