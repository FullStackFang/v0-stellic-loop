-- Loopd When: a poll's days picked one by one, as When2meet does, so a poll can skip days. Null for a poll that is
-- every day from start_date to end_date (weekends as its `weekends` says), which is every poll made before this.
-- start_date and end_date stay the first and last picked day.
alter table when_poll add column if not exists days date[];
