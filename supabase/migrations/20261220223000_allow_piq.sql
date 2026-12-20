-- Keep existing bookmarks and reject mistyped PIQ check characters.
create or replace function public.parcel_number_ok(code text)
returns boolean language sql immutable strict set search_path = '' as $$
  select code ~ '^PQ-[A-F0-9]{24}$' or (
    code ~ '^PIQ[2-9A-HJ-NP-Z]{11}$' and
    (select sum((2*i-1)*(strpos('23456789ABCDEFGHJKLMNPQRSTUVWXYZ',substr(code,i+3,1))-1)) % 32
       from generate_series(1,10) as x(i))
    = strpos('23456789ABCDEFGHJKLMNPQRSTUVWXYZ',right(code,1))-1
  );
$$;
alter table public.saved_parcels drop constraint if exists saved_parcels_tracking_check,
  add constraint saved_parcels_tracking_check check (public.parcel_number_ok(tracking));
