-- More than one starred plan per campus (founder, 2026-12-11: "the star post should be able to do more than one").
-- campus_star was keyed by campus alone, so a campus held one star; it is now keyed by campus and plan. The starred
-- plans all sit at the top of Best for you and People, each with a star. Keeps every star already set. Safe to run
-- twice. Rollback (keeps the newest star per campus):
--   delete from campus_star s using campus_star t where s.campus_id=t.campus_id and s.starred_at<t.starred_at;
--   alter table campus_star drop constraint campus_star_pkey, add primary key (campus_id);
set lock_timeout = '5s';
do $$
begin
  if (select count(*) from pg_index i join pg_class c on c.oid=i.indrelid
      where c.relname='campus_star' and i.indisprimary and array_length(i.indkey::int2[],1)=1) > 0 then
    alter table campus_star drop constraint campus_star_pkey;
    alter table campus_star add primary key (campus_id, listing_id);
  end if;
end $$;
