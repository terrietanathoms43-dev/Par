create table public.saved_parcels (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tracking text not null check (tracking ~ '^PQ-[A-F0-9]{24}$'),
  saved_at timestamptz not null default now(),
  primary key (user_id, tracking)
);
create index saved_parcels_recent on public.saved_parcels (user_id, saved_at desc, tracking);
alter table public.saved_parcels enable row level security;
revoke all on public.saved_parcels from public, anon, authenticated;
grant select, delete on public.saved_parcels to authenticated;
grant insert (tracking) on public.saved_parcels to authenticated;
create policy read_own_parcels on public.saved_parcels for select to authenticated
  using ((select auth.uid()) = user_id);
create policy save_own_parcels on public.saved_parcels for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy forget_own_parcels on public.saved_parcels for delete to authenticated
  using ((select auth.uid()) = user_id);
