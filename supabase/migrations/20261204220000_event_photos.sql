-- Event pictures for the extension's side panel (extension 0.3.0).
-- photo_url: the event's own picture. For a Luma, Posh or Eventbrite event Loopd reads it from the event's page (its
-- og:image); for a CampusGroups event the extension sends the banner a logged-in student's page shows, only for an
-- event open to everyone, and only a picture served by campusgroups.com. photo_at: when Loopd last looked, so a page
-- with no picture is not fetched again every hour.
alter table campus_listing add column if not exists photo_url text;
alter table campus_listing add column if not exists photo_at timestamptz;
