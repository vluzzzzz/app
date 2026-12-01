-- =====================================================================
-- Brody: carpeta de archivos de cada ramo (apuntes, guías, pautas propias).
-- Se corre UNA vez en Supabase → SQL Editor, después de 001_comunidad.sql.
--
-- Igual que la comunidad: RLS activo y SIN políticas. Solo la función
-- `social` (con la service role key) lee y escribe. Cada fila es un archivo
-- del usuario `uid` dentro del ramo `subject_id` (el id local del ramo, que
-- se sincroniza igual en celu y PC).
-- =====================================================================

create table if not exists public.ramo_archivos (
  id bigserial primary key,
  uid text not null,
  subject_id text not null,
  name text not null check (char_length(name) between 1 and 160),
  mime text not null,
  size bigint not null check (size > 0),
  path text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists ramo_archivos_uid_subject on public.ramo_archivos (uid, subject_id, created_at desc);

alter table public.ramo_archivos enable row level security;

-- Bucket privado: máximo 25 MB por archivo. PDF, imágenes, Office y texto.
-- El tope por usuario (100 MB) lo controla la función `social`.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ramos', 'ramos', false, 26214400,
        array[
          'application/pdf',
          'image/jpeg', 'image/png', 'image/webp', 'image/heic',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/plain'
        ])
on conflict (id) do nothing;
