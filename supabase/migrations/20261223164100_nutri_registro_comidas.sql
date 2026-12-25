-- Registro diario de comidas de la calculadora de nutrición (calculadora-nutri)
create table public.nutri_registro (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fecha date not null,
  hora time not null,
  momento text not null default 'otro'
    check (momento in ('desayuno', 'media mañana', 'comida', 'merienda', 'cena', 'entreno', 'otro')),
  nombre text not null check (char_length(nombre) between 1 and 120),
  ingredientes jsonb not null check (jsonb_typeof(ingredientes) = 'array' and jsonb_array_length(ingredientes) between 1 and 60),
  origen text not null default 'web' check (char_length(origen) <= 40),
  creado timestamptz not null default now()
);
create index nutri_registro_usuario_fecha on public.nutri_registro (user_id, fecha);
comment on table public.nutri_registro is 'Comidas apuntadas por día. ingredientes = [{alimento: id de data/alimentos.json, g: gramos}]';

-- Claves de API para añadir comidas desde otras apps o una IA (solo se guarda el hash SHA-256)
create table public.nutri_claves_api (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null default 'Clave' check (char_length(nombre) between 1 and 60),
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  creado timestamptz not null default now(),
  ultimo_uso timestamptz
);
create index nutri_claves_api_usuario on public.nutri_claves_api (user_id);

alter table public.nutri_registro enable row level security;
alter table public.nutri_claves_api enable row level security;

create policy "registro: ver lo propio" on public.nutri_registro for select to authenticated using ((select auth.uid()) = user_id);
create policy "registro: añadir lo propio" on public.nutri_registro for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "registro: cambiar lo propio" on public.nutri_registro for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "registro: borrar lo propio" on public.nutri_registro for delete to authenticated using ((select auth.uid()) = user_id);

create policy "claves: ver las propias" on public.nutri_claves_api for select to authenticated using ((select auth.uid()) = user_id);
create policy "claves: crear las propias" on public.nutri_claves_api for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "claves: borrar las propias" on public.nutri_claves_api for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.nutri_registro, public.nutri_claves_api from anon;
grant select, insert, update, delete on public.nutri_registro to authenticated;
grant select, insert, delete on public.nutri_claves_api to authenticated;
