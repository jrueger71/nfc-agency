-- ============================================================================
-- NFC — configuración editable del home público
-- ============================================================================
-- La landing lee el jugador principal (hero), la tarjeta flotante y el orden
-- de los destacados desde esta tabla. Los IDs son los mismos que ya expone
-- players_public_landing; no contiene datos personales nuevos.
--
-- Aplicar en Supabase → SQL Editor del proyecto NFC antes de guardar desde
-- /admin/home. Si la tabla no existe, la landing funciona con la selección
-- por defecto de src/lib/landingLayout.js.
-- ============================================================================

begin;

create table if not exists public.landing_settings (
  id smallint primary key default 1 check (id = 1),
  hero_player_id uuid references public.players(id) on delete set null,
  floating_player_id uuid references public.players(id) on delete set null,
  featured_player_ids uuid[] not null default '{}'::uuid[],
  updated_at timestamptz not null default now()
);

alter table public.landing_settings enable row level security;

revoke all on table public.landing_settings from public, anon, authenticated;
grant select on table public.landing_settings to anon, authenticated;
grant insert, update on table public.landing_settings to authenticated;

drop policy if exists landing_settings_public_read on public.landing_settings;
create policy landing_settings_public_read on public.landing_settings
  for select to anon, authenticated
  using (true);

drop policy if exists landing_settings_editor_insert on public.landing_settings;
create policy landing_settings_editor_insert on public.landing_settings
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists landing_settings_editor_update on public.landing_settings;
create policy landing_settings_editor_update on public.landing_settings
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));

commit;

-- ============================================================================
-- VERIFICACIÓN
-- ============================================================================
-- select id, hero_player_id, floating_player_id, featured_player_ids, updated_at
-- from public.landing_settings;
-- -- Debe existir la tabla; la fila id=1 se crea al guardar desde /admin/home.
--
-- select policyname, cmd, roles
-- from pg_policies
-- where schemaname = 'public' and tablename = 'landing_settings'
-- order by policyname;
-- -- Debe mostrar landing_settings_public_read, _editor_insert, _editor_update.
-- ============================================================================
