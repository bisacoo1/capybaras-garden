-- Keep only the newest 20 backups per account so backup rows cannot grow without limit.

create or replace function public.prune_player_save_backups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.player_save_backups
  where user_id = new.user_id
    and id not in (
      select b.id
      from public.player_save_backups b
      where b.user_id = new.user_id
      order by b.id desc
      limit 20
    );
  return null;
end;
$$;

drop trigger if exists prune_player_save_backups on public.player_save_backups;
create trigger prune_player_save_backups
after insert on public.player_save_backups
for each row execute function public.prune_player_save_backups();
