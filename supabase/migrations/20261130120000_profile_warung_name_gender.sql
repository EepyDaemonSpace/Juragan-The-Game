-- Player profile: the warung's name and the owner's gender (Pak / Bu Juragan).
-- Both are chosen on first play, for guests and signed-in players alike, and
-- can be edited later. Nullable: rows from before this migration have neither
-- until the player sets them (the game also keeps them in its local save).
--
-- Adding nullable columns is a metadata-only change. The CHECK constraints
-- scan existing rows once; profiles is small, so that is quick. On a large
-- table, add them NOT VALID and VALIDATE CONSTRAINT separately.

alter table public.profiles
  add column warung_name text,
  add column gender text;

-- Same rules as the game (src/game/tycoon/profile.ts): 2–24 characters after trimming.
alter table public.profiles
  add constraint profiles_warung_name_length
  check (warung_name is null or char_length(btrim(warung_name)) between 2 and 24);

alter table public.profiles
  add constraint profiles_gender_valid
  check (gender is null or gender in ('pria', 'wanita'));

-- No new policies: the existing "profiles_update_own" policy already limits
-- updates to the player's own row.
