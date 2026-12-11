-- 당직·오후·일근·휴가·교육 근무유형
-- 기존 주/야/심/비/휴/자원 행은 그대로 둡니다.
-- Supabase SQL Editor에서 실행하세요.

alter table public.shifts
  drop constraint if exists shifts_shift_type_check;

alter table public.shifts
  add constraint shifts_shift_type_check
  check (
    shift_type in (
      'day',
      'night',
      'overnight',
      'rest',
      'off',
      'day_support',
      'night_support',
      'duty',
      'evening',
      'office',
      'leave',
      'training'
    )
  );

notify pgrst, 'reload schema';
