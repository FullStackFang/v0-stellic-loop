-- Run by hand on a live database: give up after 5 seconds instead of queueing behind a long transaction.
set lock_timeout='5s';

-- Loopd When: a poll's days may run up to three months (92 days), where they stopped at two weeks. How much one poll
-- can ask is held by the number of its times instead (1,344, the most one answer holds), which the code checks.
-- Safe before or after the code. Rollback: put the old code back, then restore the old check (<=13) once no poll is longer.
alter table when_poll drop constraint when_poll_days;
alter table when_poll add constraint when_poll_days check(end_date>=start_date and end_date-start_date<=91);

reset lock_timeout;
