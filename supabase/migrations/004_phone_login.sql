-- Log in with a mobile number and password. Email becomes optional (contact only).
-- The login itself uses an internal address made from the number (92XXXXXXXXXX@phone.xeonnet.site), so no SMS service is needed.
alter table public.members add column phone text;
alter table public.members alter column email drop not null;
create unique index members_phone_idx on public.members (phone) where phone is not null;
