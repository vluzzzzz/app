-- =====================================================================
-- Brody · Comunidad: perfiles sociales, mensajes, muro, pautas y brods.
--
-- Cómo correrlo: Supabase → SQL Editor → pegar TODO este archivo → Run.
-- Es seguro correrlo más de una vez (no borra datos).
--
-- Seguridad: todas las tablas tienen RLS activado y SIN políticas, o sea
-- que nadie puede leerlas ni escribirlas desde el navegador. Solo la Edge
-- Function `social` (con la service role key) entra, después de verificar
-- el login de Firebase. Los movimientos de brods pasan solo por las
-- funciones de abajo, que bloquean la fila de la billetera (sin carreras).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Perfil social (columnas nuevas en la tabla que ya existe)
-- ---------------------------------------------------------------------
alter table public.perfiles
  add column if not exists handle text,
  add column if not exists universidad text,
  add column if not exists carrera text,
  add column if not exists semestre int,
  add column if not exists ingreso text,            -- 'YYYY-MM'
  add column if not exists color text,
  add column if not exists bio text,
  add column if not exists semestre_preguntado int;  -- último semestre que se le ofreció subir

create unique index if not exists perfiles_handle_unique on public.perfiles (lower(handle));
create index if not exists perfiles_u_carrera on public.perfiles (universidad, carrera);

-- ---------------------------------------------------------------------
-- 2) Brods: billetera + libro de movimientos
--    promo  = regalados (bienvenida). Se gastan, pero NO se pueden pagar a otra persona.
--    earned = ganados (subir pautas, ventas). Se gastan y se pueden pagar en trades.
--    held   = retenidos en un trade en curso (escrow).
-- ---------------------------------------------------------------------
create table if not exists public.brods_wallets (
  uid text primary key,
  promo int not null default 0 check (promo >= 0),
  earned int not null default 0 check (earned >= 0),
  held int not null default 0 check (held >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.brods_ledger (
  id bigint generated always as identity primary key,
  uid text not null,
  delta int not null,
  bucket text not null check (bucket in ('promo', 'earned', 'held')),
  reason text not null,
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists brods_ledger_uid on public.brods_ledger (uid, created_at desc);

-- ---------------------------------------------------------------------
-- 3) Mensajes (inbox 1 a 1)
-- ---------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  a text not null,
  b text not null,
  last_at timestamptz not null default now(),
  last_text text,
  last_sender text,
  a_read timestamptz not null default now(),
  b_read timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint conversations_pair unique (a, b),
  constraint conversations_order check (a < b)
);
create index if not exists conversations_a on public.conversations (a, last_at desc);
create index if not exists conversations_b on public.conversations (b, last_at desc);

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  seller text not null,
  buyer text,
  file_path text not null,
  file_name text not null,
  file_size int,
  price int not null check (price >= 0 and price <= 500),
  status text not null default 'open'
    check (status in ('open', 'paid', 'released', 'disputed', 'refunded', 'cancelled')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists offers_conversation on public.offers (conversation_id);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender text not null,
  body text check (body is null or char_length(body) <= 2000),
  offer_id uuid references public.offers (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation on public.messages (conversation_id, id);

-- ---------------------------------------------------------------------
-- 4) Muro por universidad + carrera (respuestas = posts con parent_id)
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  author text not null,
  universidad text not null,
  carrera text not null,
  ramo text,
  body text not null check (char_length(body) between 1 and 1500),
  parent_id bigint references public.posts (id) on delete cascade,
  likes int not null default 0,
  replies int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists posts_feed on public.posts (universidad, carrera, id desc) where parent_id is null;
create index if not exists posts_replies on public.posts (parent_id, id);
create index if not exists posts_author on public.posts (author, created_at desc);

create table if not exists public.post_likes (
  post_id bigint not null references public.posts (id) on delete cascade,
  uid text not null,
  primary key (post_id, uid)
);

-- ---------------------------------------------------------------------
-- 5) Pautas (repositorio por universidad y ramo)
-- ---------------------------------------------------------------------
create table if not exists public.pautas (
  id bigint generated always as identity primary key,
  owner text not null,
  universidad text not null,
  carrera text,
  ramo text not null,
  titulo text not null check (char_length(titulo) between 2 and 120),
  tipo text not null default 'otro' check (tipo in ('control', 'prueba', 'examen', 'taller', 'apunte', 'otro')),
  anio int,
  file_path text not null,
  file_size int,
  mime text,
  sha256 text not null,
  duplicate_of bigint references public.pautas (id) on delete set null,
  unlocks int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists pautas_lookup on public.pautas (universidad, ramo);
create index if not exists pautas_sha on public.pautas (sha256);

create table if not exists public.pauta_unlocks (
  uid text not null,
  pauta_id bigint not null references public.pautas (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (uid, pauta_id)
);

-- ---------------------------------------------------------------------
-- 6) Reportes (posts, mensajes, pautas, trades) para moderar a mano
-- ---------------------------------------------------------------------
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  uid text not null,
  kind text not null check (kind in ('post', 'message', 'pauta', 'offer', 'user')),
  ref text not null,
  reason text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 7) Todo cerrado al público (solo la service role entra)
-- ---------------------------------------------------------------------
alter table public.brods_wallets enable row level security;
alter table public.brods_ledger enable row level security;
alter table public.conversations enable row level security;
alter table public.offers enable row level security;
alter table public.messages enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.pautas enable row level security;
alter table public.pauta_unlocks enable row level security;
alter table public.reports enable row level security;

-- ---------------------------------------------------------------------
-- 8) Funciones de brods (todas bloquean la billetera con FOR UPDATE)
-- ---------------------------------------------------------------------

-- Crea la billetera con los 200 brods de bienvenida (una sola vez por cuenta).
create or replace function public.brods_ensure_wallet(p_uid text)
returns public.brods_wallets
language plpgsql security definer set search_path = public as $$
declare w public.brods_wallets;
begin
  insert into brods_wallets (uid, promo) values (p_uid, 200)
  on conflict (uid) do nothing;
  if found then
    insert into brods_ledger (uid, delta, bucket, reason) values (p_uid, 200, 'promo', 'bienvenida');
  end if;
  select * into w from brods_wallets where uid = p_uid;
  return w;
end $$;

-- Gasta brods: primero los regalados, después los ganados.
create or replace function public.brods_spend(p_uid text, p_amount int, p_reason text, p_ref text)
returns void
language plpgsql security definer set search_path = public as $$
declare w public.brods_wallets; from_promo int; from_earned int;
begin
  if p_amount <= 0 then return; end if;
  perform brods_ensure_wallet(p_uid);
  select * into w from brods_wallets where uid = p_uid for update;
  if w.promo + w.earned < p_amount then
    raise exception 'SALDO_INSUFICIENTE';
  end if;
  from_promo := least(w.promo, p_amount);
  from_earned := p_amount - from_promo;
  update brods_wallets set promo = promo - from_promo, earned = earned - from_earned where uid = p_uid;
  if from_promo > 0 then
    insert into brods_ledger (uid, delta, bucket, reason, ref) values (p_uid, -from_promo, 'promo', p_reason, p_ref);
  end if;
  if from_earned > 0 then
    insert into brods_ledger (uid, delta, bucket, reason, ref) values (p_uid, -from_earned, 'earned', p_reason, p_ref);
  end if;
end $$;

-- Premia con brods ganados.
create or replace function public.brods_award(p_uid text, p_amount int, p_reason text, p_ref text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_amount <= 0 then return; end if;
  perform brods_ensure_wallet(p_uid);
  perform 1 from brods_wallets where uid = p_uid for update;
  update brods_wallets set earned = earned + p_amount where uid = p_uid;
  insert into brods_ledger (uid, delta, bucket, reason, ref) values (p_uid, p_amount, 'earned', p_reason, p_ref);
end $$;

-- ---------------------------------------------------------------------
-- 9) Pautas: registrar (con premio) y desbloquear (con cobro)
--    Original: +20 · Repetida (mismo archivo exacto): +5 · Máximo 10 premios por día.
--    Abrir una pauta ajena: 5 brods, y queda desbloqueada para siempre.
-- ---------------------------------------------------------------------
create or replace function public.pauta_register(
  p_uid text, p_universidad text, p_carrera text, p_ramo text, p_titulo text,
  p_tipo text, p_anio int, p_path text, p_size int, p_mime text, p_sha text
)
returns json
language plpgsql security definer set search_path = public as $$
declare
  orig public.pautas;
  new_id bigint;
  reward int;
  today_count int;
begin
  select * into orig from pautas where sha256 = p_sha and duplicate_of is null order by id limit 1;

  insert into pautas (owner, universidad, carrera, ramo, titulo, tipo, anio, file_path, file_size, mime, sha256, duplicate_of)
  values (p_uid, p_universidad, p_carrera, p_ramo, p_titulo, p_tipo, p_anio,
          coalesce(orig.file_path, p_path), p_size, p_mime, p_sha, orig.id)
  returning id into new_id;

  select count(*) into today_count from brods_ledger
  where uid = p_uid and reason = 'pauta' and created_at > now() - interval '1 day';

  if orig.owner = p_uid then
    reward := 0;                      -- subir dos veces lo mismo no da nada
  elsif today_count >= 10 then
    reward := 0;                      -- tope diario anti-spam
  elsif orig.id is not null then
    reward := 5;
  else
    reward := 20;
  end if;

  if reward > 0 then
    perform brods_award(p_uid, reward, 'pauta', new_id::text);
  end if;

  return json_build_object('id', new_id, 'reward', reward, 'duplicate', orig.id is not null,
                           'reused_path', orig.file_path);
end $$;

create or replace function public.pauta_unlock(p_uid text, p_pauta bigint)
returns json
language plpgsql security definer set search_path = public as $$
declare p public.pautas; base_id bigint;
begin
  select * into p from pautas where id = p_pauta and not hidden;
  if not found then raise exception 'NO_EXISTE'; end if;
  base_id := coalesce(p.duplicate_of, p.id);
  if p.owner = p_uid
     or exists (select 1 from pautas where id = base_id and owner = p_uid)
     or exists (select 1 from pauta_unlocks where uid = p_uid and pauta_id in (p.id, base_id)) then
    return json_build_object('charged', 0, 'path', p.file_path);
  end if;
  perform brods_spend(p_uid, 5, 'abrir_pauta', p.id::text);
  insert into pauta_unlocks (uid, pauta_id) values (p_uid, p.id) on conflict do nothing;
  update pautas set unlocks = unlocks + 1 where id = p.id;
  return json_build_object('charged', 5, 'path', p.file_path);
end $$;

-- ---------------------------------------------------------------------
-- 10) Trades por inbox (escrow)
--     El comprador paga SOLO con brods ganados (los de bienvenida no se
--     pueden pasar a otra cuenta: así no sirve crear cuentas falsas para
--     juntar brods). El pago queda retenido; se libera cuando el comprador
--     confirma o solo a las 72 horas. Si reporta, queda congelado.
-- ---------------------------------------------------------------------
create or replace function public.offer_pay(p_uid text, p_offer uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare o public.offers; c public.conversations; w public.brods_wallets;
begin
  select * into o from offers where id = p_offer for update;
  if not found then raise exception 'NO_EXISTE'; end if;
  select * into c from conversations where id = o.conversation_id;
  if p_uid not in (c.a, c.b) or p_uid = o.seller then raise exception 'NO_PERMITIDO'; end if;
  if o.status <> 'open' then raise exception 'YA_NO_DISPONIBLE'; end if;

  if o.price > 0 then
    perform brods_ensure_wallet(p_uid);
    select * into w from brods_wallets where uid = p_uid for update;
    if w.earned < o.price then raise exception 'SALDO_GANADO_INSUFICIENTE'; end if;
    update brods_wallets set earned = earned - o.price, held = held + o.price where uid = p_uid;
    insert into brods_ledger (uid, delta, bucket, reason, ref) values
      (p_uid, -o.price, 'earned', 'trade_pago', o.id::text),
      (p_uid, o.price, 'held', 'trade_retenido', o.id::text);
    update offers set status = 'paid', buyer = p_uid, paid_at = now() where id = o.id;
  else
    update offers set status = 'released', buyer = p_uid, paid_at = now() where id = o.id;
  end if;
  return json_build_object('status', case when o.price > 0 then 'paid' else 'released' end);
end $$;

-- Libera el pago al vendedor (lo usa el comprador al confirmar y el auto-release).
create or replace function public.offer_settle(p_offer uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare o public.offers;
begin
  select * into o from offers where id = p_offer for update;
  if o.status not in ('paid') then return; end if;
  perform 1 from brods_wallets where uid = o.buyer for update;
  update brods_wallets set held = held - o.price where uid = o.buyer;
  insert into brods_ledger (uid, delta, bucket, reason, ref) values (o.buyer, -o.price, 'held', 'trade_liberado', o.id::text);
  perform brods_award(o.seller, o.price, 'trade_venta', o.id::text);
  update offers set status = 'released' where id = o.id;
end $$;

create or replace function public.offer_release(p_uid text, p_offer uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare o public.offers;
begin
  select * into o from offers where id = p_offer;
  if not found or o.buyer is distinct from p_uid then raise exception 'NO_PERMITIDO'; end if;
  if o.status not in ('paid', 'disputed') then raise exception 'YA_NO_DISPONIBLE'; end if;
  update offers set status = 'paid' where id = o.id;
  perform offer_settle(o.id);
end $$;

-- El vendedor devuelve el pago (o cancela si nadie pagó todavía).
create or replace function public.offer_refund(p_uid text, p_offer uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare o public.offers;
begin
  select * into o from offers where id = p_offer for update;
  if not found or o.seller <> p_uid then raise exception 'NO_PERMITIDO'; end if;
  if o.status = 'open' then
    update offers set status = 'cancelled' where id = o.id;
    return;
  end if;
  if o.status not in ('paid', 'disputed') then raise exception 'YA_NO_DISPONIBLE'; end if;
  perform 1 from brods_wallets where uid = o.buyer for update;
  update brods_wallets set held = held - o.price, earned = earned + o.price where uid = o.buyer;
  insert into brods_ledger (uid, delta, bucket, reason, ref) values
    (o.buyer, -o.price, 'held', 'trade_devuelto', o.id::text),
    (o.buyer, o.price, 'earned', 'trade_devuelto', o.id::text);
  update offers set status = 'refunded' where id = o.id;
end $$;

create or replace function public.offer_dispute(p_uid text, p_offer uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare o public.offers;
begin
  select * into o from offers where id = p_offer for update;
  if not found or o.buyer is distinct from p_uid then raise exception 'NO_PERMITIDO'; end if;
  if o.status <> 'paid' then raise exception 'YA_NO_DISPONIBLE'; end if;
  update offers set status = 'disputed' where id = o.id;
  insert into reports (uid, kind, ref, reason) values (p_uid, 'offer', o.id::text, 'trade reportado por el comprador');
end $$;

-- Libera solos los pagos con más de 72 horas sin reclamo (se llama al abrir el chat).
create or replace function public.offer_release_due(p_conversation uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from offers
           where conversation_id = p_conversation and status = 'paid' and paid_at < now() - interval '72 hours'
  loop
    perform offer_settle(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 11) Muro: publicar, responder y "útil"
-- ---------------------------------------------------------------------
create or replace function public.post_create(
  p_uid text, p_universidad text, p_carrera text, p_ramo text, p_body text, p_parent bigint
)
returns bigint
language plpgsql security definer set search_path = public as $$
declare new_id bigint; parent public.posts; today_count int;
begin
  select count(*) into today_count from posts where author = p_uid and created_at > now() - interval '1 day';
  if today_count >= 40 then raise exception 'DEMASIADAS_PUBLICACIONES'; end if;

  if p_parent is not null then
    select * into parent from posts where id = p_parent and parent_id is null and not hidden;
    if not found then raise exception 'NO_EXISTE'; end if;
    insert into posts (author, universidad, carrera, ramo, body, parent_id)
    values (p_uid, parent.universidad, parent.carrera, parent.ramo, p_body, p_parent)
    returning id into new_id;
    update posts set replies = replies + 1 where id = p_parent;
  else
    insert into posts (author, universidad, carrera, ramo, body)
    values (p_uid, p_universidad, p_carrera, nullif(p_ramo, ''), p_body)
    returning id into new_id;
  end if;
  return new_id;
end $$;

create or replace function public.post_toggle_like(p_uid text, p_post bigint)
returns json
language plpgsql security definer set search_path = public as $$
declare liked boolean; n int;
begin
  delete from post_likes where post_id = p_post and uid = p_uid;
  if found then
    liked := false;
    update posts set likes = greatest(0, likes - 1) where id = p_post returning likes into n;
  else
    insert into post_likes (post_id, uid) values (p_post, p_uid);
    liked := true;
    update posts set likes = likes + 1 where id = p_post returning likes into n;
  end if;
  return json_build_object('liked', liked, 'likes', coalesce(n, 0));
end $$;

create or replace function public.post_delete(p_uid text, p_post bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare p public.posts;
begin
  select * into p from posts where id = p_post;
  if not found or p.author <> p_uid then raise exception 'NO_PERMITIDO'; end if;
  if p.parent_id is not null then
    update posts set replies = greatest(0, replies - 1) where id = p.parent_id;
  end if;
  delete from posts where id = p_post;
end $$;

-- ---------------------------------------------------------------------
-- 12) Solo la service role puede llamar estas funciones
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'brods_ensure_wallet(text)',
    'brods_spend(text,int,text,text)',
    'brods_award(text,int,text,text)',
    'pauta_register(text,text,text,text,text,text,int,text,int,text,text)',
    'pauta_unlock(text,bigint)',
    'offer_pay(text,uuid)',
    'offer_settle(uuid)',
    'offer_release(text,uuid)',
    'offer_refund(text,uuid)',
    'offer_dispute(text,uuid)',
    'offer_release_due(uuid)',
    'post_create(text,text,text,text,text,bigint)',
    'post_toggle_like(text,bigint)',
    'post_delete(text,bigint)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon, authenticated', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 13) Bucket privado para los archivos (pautas y archivos del inbox)
--     Máximo 15 MB por archivo; PDF e imágenes.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comunidad', 'comunidad', false, 15728640,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;
