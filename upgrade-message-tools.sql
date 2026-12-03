begin;
alter table public.ju_direct_messages add column if not exists edited_at timestamptz, add column if not exists deleted_at timestamptz, add column if not exists read_at timestamptz, add column if not exists reactions jsonb not null default '{}'::jsonb;
create or replace function public.ju_message_action_v1(mid bigint, action_name text, value_text text default '') returns void language plpgsql security definer set search_path='' as $$
declare rid uuid; uid uuid:=auth.uid(); m public.ju_direct_messages%rowtype;
begin
 rid:=public.ju_direct_room_v1();
 select * into m from public.ju_direct_messages where id=mid and room_id=rid for update;
 if not found or m.deleted_at is not null then raise exception 'Message unavailable'; end if;
 if action_name='react' then
  if value_text not in ('','❤️','😂','😍','😢','👍','😡') then raise exception 'Invalid reaction'; end if;
  update public.ju_direct_messages set reactions=case when value_text='' then reactions-uid::text else jsonb_set(reactions,array[uid::text],to_jsonb(value_text),true) end where id=mid;
 elsif action_name='edit' and m.sender_id=uid then
  if m.ciphertext like 'data:image/%' or m.ciphertext like 'JU_CALL_V1:%' or value_text like 'data:image/%' or value_text like 'JU_CALL_V1:%' or length(trim(value_text)) not between 1 and 2000 then raise exception 'Invalid edit'; end if;
  update public.ju_direct_messages set ciphertext=trim(value_text),edited_at=now() where id=mid;
 elsif action_name='delete' and m.sender_id=uid then
  update public.ju_direct_messages set ciphertext='',deleted_at=now(),reactions='{}'::jsonb where id=mid;
 else raise exception 'Action not permitted'; end if;
end $$;
create or replace function public.ju_mark_read_v1(mids bigint[]) returns void language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin rid:=public.ju_direct_room_v1();
 update public.ju_direct_messages set read_at=now() where room_id=rid and id=any(mids) and sender_id<>auth.uid() and read_at is null and deleted_at is null;
end $$;
revoke all on function public.ju_message_action_v1(bigint,text,text), public.ju_mark_read_v1(bigint[]) from public,anon;
grant execute on function public.ju_message_action_v1(bigint,text,text), public.ju_mark_read_v1(bigint[]) to authenticated;
commit;
