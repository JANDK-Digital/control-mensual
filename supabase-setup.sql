-- =====================================================================
-- Control Mensual · Preparación de Supabase
-- Pega TODO este archivo en: Supabase → SQL Editor → New query → Run
-- Se puede ejecutar más de una vez sin problema.
-- =====================================================================

-- 1) Tabla: una fila por usuario con todos sus datos
create table if not exists public.datos_usuario (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  datos          jsonb       not null default '{}'::jsonb,
  version        bigint      not null default 1,
  actualizado_en timestamptz not null default now(),
  constraint datos_tamano_maximo check (pg_column_size(datos) < 8000000)
);

-- 2) Seguridad: cada usuario SOLO puede ver y modificar su propia fila
alter table public.datos_usuario enable row level security;

drop policy if exists "ver lo propio"       on public.datos_usuario;
drop policy if exists "crear lo propio"     on public.datos_usuario;
drop policy if exists "actualizar lo propio" on public.datos_usuario;
drop policy if exists "borrar lo propio"    on public.datos_usuario;

create policy "ver lo propio"        on public.datos_usuario for select to authenticated using (auth.uid() = user_id);
create policy "crear lo propio"      on public.datos_usuario for insert to authenticated with check (auth.uid() = user_id);
create policy "actualizar lo propio" on public.datos_usuario for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "borrar lo propio"     on public.datos_usuario for delete to authenticated using (auth.uid() = user_id);

-- Nadie sin sesión iniciada puede tocar la tabla
revoke all on public.datos_usuario from anon;

-- 3) Espacio privado para las fotos de las compras (una carpeta por usuario)
insert into storage.buckets (id, name, public, file_size_limit)
values ('fotos', 'fotos', false, 5242880)
on conflict (id) do nothing;

drop policy if exists "fotos: ver las propias"       on storage.objects;
drop policy if exists "fotos: subir las propias"     on storage.objects;
drop policy if exists "fotos: actualizar las propias" on storage.objects;
drop policy if exists "fotos: borrar las propias"    on storage.objects;

create policy "fotos: ver las propias" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fotos: subir las propias" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fotos: actualizar las propias" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fotos: borrar las propias" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
