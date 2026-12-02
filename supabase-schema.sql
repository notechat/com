-- Run this whole file once in Supabase Dashboard > SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20),
  created_at timestamptz not null default now()
);
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  salt text not null,
  verifier text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id,user_id),
  unique(user_id,room_id)
);
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  iv text not null,
  ciphertext text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_room_created_idx on public.messages(room_id,created_at);

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles readable by signed in users" on public.profiles;
create policy "profiles readable by signed in users" on public.profiles for select to authenticated using (true);
drop policy if exists "users insert own profile" on public.profiles;
create policy "users insert own profile" on public.profiles for insert to authenticated with check (id=auth.uid());
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());

drop policy if exists "members read own memberships" on public.room_members;
create policy "members read own memberships" on public.room_members for select to authenticated using (user_id=auth.uid());
drop policy if exists "members read rooms they belong to" on public.rooms;
create policy "members read rooms they belong to" on public.rooms for select to authenticated using (exists(select 1 from public.room_members m where m.room_id=id and m.user_id=auth.uid()));
drop policy if exists "room members read messages" on public.messages;
create policy "room members read messages" on public.messages for select to authenticated using (exists(select 1 from public.room_members m where m.room_id=messages.room_id and m.user_id=auth.uid()));
drop policy if exists "room members send messages" on public.messages;
create policy "room members send messages" on public.messages for insert to authenticated with check (sender_id=auth.uid() and exists(select 1 from public.room_members m where m.room_id=messages.room_id and m.user_id=auth.uid()));

create or replace function public.get_room_salt(p_room_code text)
returns text language sql security definer set search_path=public as $$
  select salt from public.rooms where room_code=lower(regexp_replace(p_room_code,'[^a-zA-Z0-9_-]','','g')) limit 1;
$$;
grant execute on function public.get_room_salt(text) to authenticated;

create or replace function public.enter_room(p_room_code text,p_salt text,p_verifier text)
returns uuid language plpgsql security definer set search_path=public as $$
declare r public.rooms%rowtype; rid uuid; member_count integer; code_clean text;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  code_clean:=lower(regexp_replace(p_room_code,'[^a-zA-Z0-9_-]','','g'));
  if length(code_clean)<4 then raise exception 'Room name needs at least 4 characters.'; end if;
  perform pg_advisory_xact_lock(hashtext(code_clean));
  select * into r from public.rooms where room_code=code_clean;
  if not found then
    insert into public.rooms(room_code,salt,verifier,created_by) values(code_clean,p_salt,p_verifier,auth.uid()) returning id into rid;
  else
    if r.verifier<>p_verifier then raise exception 'That secret word does not match this room.'; end if;
    rid:=r.id;
  end if;
  if exists(select 1 from public.room_members where room_id=rid and user_id=auth.uid()) then return rid; end if;
  select count(*) into member_count from public.room_members where room_id=rid;
  if member_count>=2 then raise exception 'This room already has two members.'; end if;
  insert into public.room_members(room_id,user_id) values(rid,auth.uid());
  return rid;
end; $$;
grant execute on function public.enter_room(text,text,text) to authenticated;

-- Enable realtime updates for messages.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
