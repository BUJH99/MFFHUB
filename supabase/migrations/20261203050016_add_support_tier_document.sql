insert into public.collab_documents(id, kind, title, mode, rotation_id)
values ('tier-support', 'tier', 'Support 티어리스트', 'support', null)
on conflict (id) do nothing;
