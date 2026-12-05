-- =====================================================================
-- Brody: subcarpetas en los archivos de cada ramo y chats guardados.
-- Se corre UNA vez en Supabase → SQL Editor, después de 002_archivos_ramos.sql.
--
-- Las carpetas viven en el ramo (se sincronizan con `ramos`); aquí solo se
-- guarda en qué carpeta está cada archivo. null = raíz del ramo.
-- =====================================================================

alter table public.ramo_archivos add column if not exists folder_id text;

create index if not exists ramo_archivos_folder on public.ramo_archivos (uid, subject_id, folder_id);

-- Conversaciones anteriores con Brody (la lista "Chats recientes").
alter table public.perfiles add column if not exists chats jsonb;
