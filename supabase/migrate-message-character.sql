-- 메시지 전달 캐릭터 (보낸 사람 캐릭터 JPEG data URL)
alter table public.calendars
  add column if not exists shared_message_character text;

select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'calendars'
  and column_name = 'shared_message_character';
