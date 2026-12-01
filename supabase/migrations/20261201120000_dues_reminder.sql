-- Dues reminders Loopd sends itself (openspec group-dues, design D5). Run after 20261201100000_group_dues.sql.
-- Safe to run twice. Until it is run, Remind is not offered and every other message is sent as before.
-- Rollback: delete from emba_reach_message where kind='dues_reminder'; then restore the two constraints as
-- 20261115000000_emba_trip.sql has them and drop the column.
set lock_timeout = '5s';
begin;

-- A seventh kind of message: a reminder about one round of dues, to one member who has not paid.
alter table emba_reach_message
 add column if not exists dues_id uuid references group_dues(id) on delete cascade,
 drop constraint if exists emba_reach_message_kind_check,
 add constraint emba_reach_message_kind_check check(kind in ('ask_new','ask_reminder','ask_result','announcement','invite','invite_cancel','dues_reminder')),
 drop constraint if exists emba_reach_message_one_subject,
 add constraint emba_reach_message_one_subject check(num_nonnulls(record_id,ask_id,event_id,dues_id)=1 and (kind='announcement')=(record_id is not null)
  and (kind in ('invite','invite_cancel'))=(event_id is not null) and (event_id is null)=(sequence is null) and (kind='dues_reminder')=(dues_id is not null));
-- One row per member and round. A later reminder uses the row again, so the stop link in the earlier one keeps working.
create unique index if not exists emba_reach_message_dues_once on emba_reach_message(person_id,dues_id) where dues_id is not null;

commit;
reset lock_timeout;
