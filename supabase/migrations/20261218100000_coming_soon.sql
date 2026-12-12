-- Coming soon (public/demo/mockups-coming-soon.html, approved 2026-12-11): one list of features for the whole app, with
-- two faces. People see the lines marked Next, Building or Just shipped at /c/soon and press "I want this"; the admin
-- sees every line, the private ones too, and moves each between the four states. Additive and safe to run twice.
-- Rollback: drop table soon_want; drop table soon_feature;
set lock_timeout = '5s';
create table if not exists soon_feature (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  line text not null default '' check (char_length(line) <= 140),
  state text not null default 'private' check (state in ('private', 'soon', 'building', 'shipped')),
  link text check (link is null or link ~ '^/[A-Za-z0-9/_-]*$'),
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);
create table if not exists soon_want (
  feature_id uuid not null references soon_feature(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  wanted_at timestamptz not null default now(),
  primary key (feature_id, person_id)
);
alter table soon_feature enable row level security;
alter table soon_want enable row level security;
revoke all on soon_feature, soon_want from public, anon, authenticated;

-- The list as it stood on 2026-12-11 (docs/coming-soon.md). Everything starts private except what is plainly safe to
-- show; the admin moves the rest. Running this twice adds nothing.
insert into soon_feature(name, line, state, link) values
  ('Loopd Pay', 'Anyone can give to a group, once or every month.', 'shipped', null),
  ('Apple Pay and Google Pay', 'Give to a group with one tap, no card number.', 'soon', null),
  ('Wants', 'Say what you want to do. A day and a place can come later.', 'soon', null),
  ('Asks on WhatsApp', 'Answer your group from the chat you already use.', 'soon', null),
  ('Group pictures', 'A drawn picture for your group, on its page and in the bar.', 'soon', null),
  ('Move a group by dragging', 'Put a class inside a team, or take it out.', 'soon', null),
  ('Monthly gifts: later months', 'Add the four event kinds to the Stripe webhook after the push.', 'private', null),
  ('Giving page: the Money card''s buttons', 'Press Hide, Refund and Stop on the Money page, signed in.', 'private', null),
  ('Real money on Loopd Pay', 'A live Stripe account and its keys. Sandbox until then.', 'private', null),
  ('Dues: Venmo on a phone', 'Check the Venmo link opens the app with the amount and note filled in.', 'private', null),
  ('Dues: official clubs', 'Ask Campus Activities how official clubs may take money.', 'private', null),
  ('Group booking (climbing)', 'Run the migration, make the climbing outing, walk it with two phones.', 'private', null),
  ('Plans with conditions', 'Two accounts: post with conditions, join, answer until it is on. Three switches.', 'private', null),
  ('I''m in / Maybe / Can''t on a deal', 'Walk Granny Annie''s with two browsers; email keys; tick who showed up.', 'private', null),
  ('A plan with an open time', 'Post "run @southpoint tomorrow", mark a time from a second account.', 'private', null),
  ('Campus tags', 'Read the calls not yet confirmed; check "@jogging @collegetown" live.', 'private', null),
  ('Event links and feeds', 'Check the real form and page; choose the first feeds for the EMBA cohort.', 'private', null),
  ('On you', 'Walk it as a plain member. The snapping row of whole tickets is not finished.', 'private', null),
  ('Tools shelf', 'A Tools link in the group''s bar; connect a real Discord channel and Google Sheet.', 'private', null),
  ('Organizer home', 'A yes, with the cost for the pilot groups, before it is switched on.', 'private', null),
  ('Claiming a club', 'On the live site: a real claim by a listed officer, and one sent for review.', 'private', null),
  ('Rename, archive, collapse', 'Collapse survives a reload; rename, archive and restore; a member sees none of it.', 'private', null),
  ('Assistants on a team', 'Two different real assistants on one team; run the team deliverable.', 'private', null),
  ('Trips', 'Three demos; invites checked in Google, Apple and Outlook calendars.', 'private', null),
  ('Class directory: remove me', 'A contact is deleted after a link sent to that address is pressed.', 'private', null),
  ('Class directory: privacy wording', 'One paragraph for the Privacy page.', 'private', null),
  ('Use my directory photo', 'In the avatar picker. Mockup first.', 'private', null),
  ('Door QR for a deal', 'Mockup first.', 'private', null),
  ('Loopd card on event sites', 'A real Chrome walk; confirm what is sent; publish to the store when wanted.', 'private', null),
  ('Reading Luma and other services', 'Needs Cornell''s OK on reading signed-in pages.', 'private', null),
  ('Own animal as a draft', 'Draw, draw again, keep. Needs a Vercel Blob store.', 'private', null),
  ('Start from an animal', 'Draw one on localhost as an Ink+ account and judge it.', 'private', null),
  ('Save your picture', 'Check each shape as a real file: round crop, lock screen, sticker.', 'private', null),
  ('Ink and Ink+ across the app', 'Look as free, Ink and Ink+ at every place a plan shows.', 'private', null),
  ('Seats', 'A yes on localhost, and whether Seats still says "In the works".', 'private', null),
  ('One loader everywhere', 'Slow-network check; the older pages still have buttons without it.', 'private', null),
  ('Venue AI report', 'Choose the five venues and approve each batch.', 'private', null)
on conflict (name) do nothing;
