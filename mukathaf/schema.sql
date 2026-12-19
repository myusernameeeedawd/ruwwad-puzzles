-- جداول رواد المسار المكثف. الجداول مقفولة تمامًا عن المفتاح العام،
-- والوصول فقط عبر دوال تتحقق من مفتاح الخادم (بصمته هنا، والمفتاح نفسه في Vercel).
create table if not exists rwd_students (id text primary key, name text not null, ord int not null default 0, pv int not null default 0, created_at timestamptz default now());
create table if not exists rwd_meta (k text primary key, v jsonb);
create table if not exists rwd_cells (sid text not null references rwd_students(id) on delete cascade, w int not null, f text not null, v jsonb, updated_at timestamptz default now(), primary key (sid, w, f));
alter table rwd_students enable row level security;
alter table rwd_meta enable row level security;
alter table rwd_cells enable row level security;
revoke all on rwd_students, rwd_meta, rwd_cells from anon, authenticated;
create extension if not exists pgcrypto with schema extensions;
create or replace function rwd_ok(k text) returns boolean language sql stable security definer set search_path = public, extensions as $$ select encode(extensions.digest(coalesce(k, ''), 'sha256'), 'hex') = '6b7b33da492d160bb6f2404999a78131b34c30f09de2f33139ff2ba8496194b1' $$;
create or replace function rwd_read(k text) returns jsonb language plpgsql security definer set search_path = public as $$
begin if not rwd_ok(k) then raise exception 'denied'; end if;
return jsonb_build_object(
 'students', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'ord', ord, 'pv', pv) order by ord) from rwd_students), '[]'::jsonb),
 'meta', coalesce((select jsonb_agg(jsonb_build_object('k', m.k, 'v', m.v)) from rwd_meta m), '[]'::jsonb),
 'cells', coalesce((select jsonb_agg(jsonb_build_object('sid', sid, 'w', w, 'f', f, 'v', v)) from rwd_cells), '[]'::jsonb)); end $$;
create or replace function rwd_students_add(k text, rows jsonb) returns void language plpgsql security definer set search_path = public as $$
begin if not rwd_ok(k) then raise exception 'denied'; end if;
insert into rwd_students (id, name, ord) select r->>'id', r->>'name', (r->>'ord')::int from jsonb_array_elements(rows) r; end $$;
create or replace function rwd_student_set(k text, sid text, nm text, npv int) returns void language plpgsql security definer set search_path = public as $$
begin if not rwd_ok(k) then raise exception 'denied'; end if;
update rwd_students set name = coalesce(nm, name), pv = coalesce(npv, pv) where id = sid; end $$;
create or replace function rwd_student_del(k text, sid text) returns void language plpgsql security definer set search_path = public as $$
begin if not rwd_ok(k) then raise exception 'denied'; end if; delete from rwd_students where id = sid; end $$;
create or replace function rwd_meta_set(k text, mk text, mv jsonb) returns void language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin if not rwd_ok(k) then raise exception 'denied'; end if;
insert into rwd_meta (k, v) values (mk, mv) on conflict (k) do update set v = excluded.v; end $$;
create or replace function rwd_cells_set(k text, rows jsonb) returns void language plpgsql security definer set search_path = public as $$
begin if not rwd_ok(k) then raise exception 'denied'; end if;
insert into rwd_cells (sid, w, f, v, updated_at) select r->>'sid', (r->>'w')::int, r->>'f', r->'v', now() from jsonb_array_elements(rows) r
on conflict (sid, w, f) do update set v = excluded.v, updated_at = now(); end $$;
revoke all on function rwd_ok(text) from public, anon, authenticated;
grant execute on function rwd_read(text), rwd_students_add(text, jsonb), rwd_student_set(text, text, text, int), rwd_student_del(text, text), rwd_meta_set(text, text, jsonb), rwd_cells_set(text, jsonb) to anon;
