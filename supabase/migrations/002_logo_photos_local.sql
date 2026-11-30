-- Company logo for branding (small, resized in the app to about 256 px). Stored as a data URI.
alter table public.companies add column logo text
  check (logo is null or (logo like 'data:image/%' and length(logo) <= 300000));

-- Customer photos now stay only on the phone: remove online photo access.
drop policy if exists photos_read on storage.objects;
drop policy if exists photos_insert on storage.objects;
drop policy if exists photos_update on storage.objects;
