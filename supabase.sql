-- Перед запуском замени UUID ниже на User UID владельца из Authentication → Users.
create table public.aero_orders (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  sender text not null check (char_length(btrim(sender)) between 1 and 100),
  task text not null check (char_length(btrim(task)) between 1 and 3000),
  contact text not null check (char_length(btrim(contact)) between 1 and 200)
);

alter table public.aero_orders enable row level security;
revoke all on public.aero_orders from anon, authenticated;
grant insert (sender, task, contact) on public.aero_orders to anon, authenticated;
grant select on public.aero_orders to authenticated;

create policy "Visitors can submit requests"
on public.aero_orders for insert to anon, authenticated with check (true);

create policy "Only the owner can read requests"
on public.aero_orders for select to authenticated
using ((select auth.uid()) = '00000000-0000-0000-0000-000000000000'::uuid);
