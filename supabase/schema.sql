-- 경훈의 서재
-- Supabase SQL Editor에서 한 번 실행합니다. 두 번 실행해도 같은 결과여야 합니다.
-- 권한은 화면이 아니라 이 파일의 RLS와 SECURITY DEFINER 함수가 막습니다.
-- anon 키는 공개되어도 됩니다. service_role 키는 사이트에 넣지 않습니다.

do $$
begin
  if to_regnamespace('auth') is null or to_regnamespace('storage') is null then
    raise exception 'Supabase SQL Editor에서 실행해 주세요. auth/storage 스키마가 없습니다.';
  end if;
end $$;

-- RLS를 켜도 함수 소유자(postgres, superuser)는 행 보안을 우회합니다.
-- 그래서 "이 글을 볼 수 있나" 같은 판단은 security definer 함수에 모았습니다.
-- API 역할 anon / authenticated 는 우회하지 못합니다.

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

create or replace function private.is_dashboard_session()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, auth
as $$
  -- SQL Editor(슈퍼유저, JWT 없음)에서 첫 관리자를 만들 수 있게 합니다.
  -- API 접속의 session_user 는 authenticator 이고 superuser 가 아닙니다.
  select auth.uid() is null
     and coalesce((select rolsuper from pg_roles where rolname = session_user), false)
$$;

revoke all on function private.is_dashboard_session() from public;

-- ---------------------------------------------------------------------------
-- 테이블
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  login_id text not null,
  nickname text not null,
  real_name text not null,
  role text not null default 'pending',
  group_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_check check (role in ('pending', 'rejected', 'member', 'admin')),
  constraint profiles_group_check check (
    (role = 'member' and group_code in ('A', 'B'))
    or (role in ('pending', 'rejected', 'admin') and group_code is null)
  )
);

create unique index if not exists profiles_login_id_idx on public.profiles (login_id);
create unique index if not exists profiles_nickname_lower_idx on public.profiles (lower(nickname));

create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  visibility text not null default 'AB',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint boards_visibility_check check (visibility in ('admin', 'A', 'B', 'AB')),
  constraint boards_name_len check (char_length(btrim(name)) between 1 and 40)
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint categories_name_len check (char_length(btrim(name)) between 1 and 30)
);

create index if not exists categories_board_idx on public.categories (board_id, sort_order);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null default '',
  youtube_url text,
  notice_type text,
  view_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_notice_check check (notice_type is null or notice_type in ('board', 'global')),
  constraint posts_title_len check (char_length(btrim(title)) between 1 and 120),
  constraint posts_body_len check (char_length(body) <= 20000),
  constraint posts_youtube_check check (
    youtube_url is null
    or youtube_url ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$'
  )
);

create index if not exists posts_board_list_idx
  on public.posts (board_id, created_at desc)
  where notice_type is null;
create index if not exists posts_global_notice_idx
  on public.posts (created_at desc)
  where notice_type = 'global';
create index if not exists posts_board_notice_idx
  on public.posts (board_id, created_at desc)
  where notice_type = 'board';
create index if not exists posts_author_idx on public.posts (author_id);

create table if not exists public.post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  storage_path text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists post_images_post_idx on public.post_images (post_id, sort_order);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint comments_body_len check (char_length(btrim(body)) between 1 and 2000)
);

create index if not exists comments_post_idx on public.comments (post_id, created_at);

create table if not exists public.site_settings (
  id integer primary key default 1,
  title text not null default '경훈의 서재',
  welcome_text text not null default '',
  hero_image_path text,
  updated_at timestamptz not null default now(),
  constraint site_settings_singleton check (id = 1)
);

-- 관리자가 고르는 사이트 색 (예: {"bg": "#efe6d6", "comment": "#e3ecf5"})
alter table public.site_settings add column if not exists theme jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- 권한 판단. security definer 라서 RLS 재귀를 피합니다.
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  )
$$;

create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('member', 'admin')
  )
$$;

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'member'
  )
$$;

create or replace function public.my_group()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select group_code from public.profiles where id = auth.uid()
$$;

create or replace function public.can_see_board(b public.boards)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then false
    when public.is_admin() then true
    when not public.is_approved() then false
    when b.visibility = 'A' and public.my_group() = 'A' then true
    when b.visibility = 'B' and public.my_group() = 'B' then true
    when b.visibility = 'AB' and public.my_group() in ('A', 'B') then true
    else false
  end
$$;

create or replace function public.can_see_post(p public.posts)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  b public.boards;
  author_role text;
  author_group text;
  me_role text;
  me_group text;
begin
  if auth.uid() is null then
    return false;
  end if;

  select role, group_code into me_role, me_group
  from public.profiles
  where id = auth.uid();

  if me_role is null or me_role not in ('member', 'admin') then
    return false;
  end if;

  if me_role = 'admin' then
    return true;
  end if;

  select * into b from public.boards where id = p.board_id;
  if not found then
    return false;
  end if;

  if not (
    (b.visibility = 'A' and me_group = 'A')
    or (b.visibility = 'B' and me_group = 'B')
    or (b.visibility = 'AB' and me_group in ('A', 'B'))
  ) then
    return false;
  end if;

  select role, group_code into author_role, author_group
  from public.profiles
  where id = p.author_id;

  if author_role = 'admin' then
    return true;
  end if;

  return author_group is not null and author_group = me_group;
end;
$$;

create or replace function public.nickname_available(nick text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select char_length(btrim(coalesce(nick, ''))) between 2 and 12
     and not exists (
       select 1 from public.profiles
       where lower(nickname) = lower(btrim(nick))
         and id is distinct from auth.uid()
     )
$$;

create or replace function public.increment_post_view(target uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.posts;
  n integer;
begin
  if auth.uid() is null then
    raise exception '글을 볼 수 없습니다';
  end if;

  select * into p from public.posts where id = target;
  if not found or not public.can_see_post(p) then
    raise exception '글을 볼 수 없습니다';
  end if;

  perform set_config('app.view_increment', 'on', true);
  update public.posts
  set view_count = view_count + 1
  where id = target
  returning view_count into n;
  return n;
end;
$$;

create or replace function public.json_object_size(meta jsonb)
returns bigint
language plpgsql
immutable
as $$
declare
  raw text;
begin
  raw := coalesce(meta->>'size', meta->>'contentLength', '0');
  if raw ~ '^[0-9]+$' then
    return raw::bigint;
  end if;
  return 0;
end;
$$;

create or replace function public.admin_usage()
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  db_bytes bigint;
  storage_bytes bigint;
begin
  if not public.is_admin() then
    raise exception '관리자만 조회할 수 있습니다';
  end if;

  select pg_database_size(current_database()) into db_bytes;
  select coalesce(sum(public.json_object_size(metadata)), 0)
  into storage_bytes
  from storage.objects
  where bucket_id in ('post-images', 'site-public');

  return jsonb_build_object(
    'database_bytes', db_bytes,
    'database_limit', 524288000,
    'storage_bytes', storage_bytes,
    'storage_limit', 1073741824
  );
end;
$$;

create or replace function public.remove_member(target uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_role text;
begin
  if not public.is_admin() then
    raise exception '관리자만 회원을 삭제할 수 있습니다';
  end if;
  if target is null or target = auth.uid() then
    raise exception '자기 자신은 삭제할 수 없습니다';
  end if;

  select role into target_role from public.profiles where id = target;
  if target_role is null then
    raise exception '회원을 찾을 수 없습니다';
  end if;
  if target_role = 'admin' then
    raise exception '다른 관리자 계정은 삭제할 수 없습니다';
  end if;

  delete from auth.users where id = target;
end;
$$;

create or replace function public.can_read_post_image(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  folder text;
  post_uuid uuid;
  p public.posts;
begin
  if auth.uid() is null then
    return false;
  end if;
  folder := (storage.foldername(object_name))[1];
  if folder is null or folder = '' then
    return false;
  end if;
  begin
    post_uuid := folder::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  select * into p from public.posts where id = post_uuid;
  if not found then
    return false;
  end if;
  return public.can_see_post(p);
end;
$$;

create or replace function public.can_write_post_image(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  folder text;
  post_uuid uuid;
  p public.posts;
begin
  if auth.uid() is null or not public.is_approved() then
    return false;
  end if;
  folder := (storage.foldername(object_name))[1];
  if folder is null or folder = '' then
    return false;
  end if;
  begin
    post_uuid := folder::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  select * into p from public.posts where id = post_uuid;
  if not found then
    return false;
  end if;
  if public.is_admin() then
    return true;
  end if;
  return p.author_id = auth.uid() and public.can_see_post(p);
end;
$$;

-- ---------------------------------------------------------------------------
-- 트리거
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nick text;
  rname text;
begin
  nick := btrim(coalesce(new.raw_user_meta_data->>'nickname', ''));
  rname := btrim(coalesce(new.raw_user_meta_data->>'real_name', ''));
  if char_length(nick) < 2 or char_length(nick) > 12 then
    raise exception '닉네임은 2~12자여야 합니다';
  end if;
  if nick ~ '[[:cntrl:]]' or nick ~ '[<>]' then
    raise exception '닉네임에 사용할 수 없는 문자가 있습니다';
  end if;
  if char_length(rname) < 1 or char_length(rname) > 30 then
    raise exception '이름은 1~30자여야 합니다';
  end if;

  begin
    insert into public.profiles (id, login_id, nickname, real_name, role)
    values (new.id, lower(new.email), nick, rname, 'pending');
  exception
    when unique_violation then
      raise exception '이미 사용 중인 닉네임입니다';
  end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.prevent_login_id_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    raise exception '로그인 아이디는 변경할 수 없습니다';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_login_id_change on auth.users;
create trigger prevent_login_id_change
  before update of email on auth.users
  for each row execute function public.prevent_login_id_change();

create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.login_id is distinct from old.login_id then
    raise exception '로그인 아이디는 변경할 수 없습니다';
  end if;
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception '변경할 수 없는 항목입니다';
  end if;

  new.nickname := btrim(coalesce(new.nickname, ''));
  new.real_name := btrim(coalesce(new.real_name, ''));
  if char_length(new.nickname) < 2 or char_length(new.nickname) > 12 then
    raise exception '닉네임은 2~12자여야 합니다';
  end if;
  if new.nickname ~ '[[:cntrl:]]' or new.nickname ~ '[<>]' then
    raise exception '닉네임에 사용할 수 없는 문자가 있습니다';
  end if;
  if char_length(new.real_name) < 1 or char_length(new.real_name) > 30 then
    raise exception '이름은 1~30자여야 합니다';
  end if;
  if new.role not in ('pending', 'rejected', 'member', 'admin') then
    raise exception '등급이 올바르지 않습니다';
  end if;
  if new.role <> 'member' then
    new.group_code := null;
  elsif new.group_code not in ('A', 'B') then
    raise exception '회원은 A 또는 B 그룹이어야 합니다';
  end if;

  new.updated_at := now();

  if private.is_dashboard_session() then
    return new;
  end if;

  if public.is_admin() then
    if old.id = auth.uid() and new.role is distinct from 'admin' then
      raise exception '자신의 관리자 권한은 내릴 수 없습니다';
    end if;
    return new;
  end if;

  if old.id is distinct from auth.uid() then
    raise exception '권한이 없습니다';
  end if;
  if new.role is distinct from old.role
     or new.group_code is distinct from old.group_code
     or new.real_name is distinct from old.real_name
  then
    raise exception '변경할 수 없는 항목입니다';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile();

create or replace function public.protect_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.title := btrim(coalesce(new.title, ''));
  if char_length(new.title) < 1 or char_length(new.title) > 120 then
    raise exception '제목은 1~120자여야 합니다';
  end if;
  if new.body is null then
    new.body := '';
  end if;
  if char_length(new.body) > 20000 then
    raise exception '본문이 너무 깁니다';
  end if;
  if new.youtube_url is not null then
    new.youtube_url := btrim(new.youtube_url);
    if new.youtube_url = '' then
      new.youtube_url := null;
    elsif new.youtube_url !~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$' then
      raise exception '유튜브 주소가 올바르지 않습니다';
    end if;
  end if;
  if new.notice_type is not null and new.notice_type not in ('board', 'global') then
    raise exception '공지 종류가 올바르지 않습니다';
  end if;
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id and c.board_id = new.board_id
  ) then
    raise exception '분류가 이 게시판의 것이 아닙니다';
  end if;

  if tg_op = 'INSERT' then
    new.view_count := 0;
  elsif tg_op = 'UPDATE' then
    if new.view_count is distinct from old.view_count
       and current_setting('app.view_increment', true) is distinct from 'on' then
      raise exception '조회수는 직접 바꿀 수 없습니다';
    end if;
    if new.author_id is distinct from old.author_id
       or new.created_at is distinct from old.created_at
       or new.id is distinct from old.id
    then
      raise exception '변경할 수 없는 항목입니다';
    end if;
  end if;

  new.updated_at := now();

  if private.is_dashboard_session() then
    return new;
  end if;

  if tg_op = 'INSERT' and new.author_id is distinct from auth.uid() then
    raise exception '글은 본인 이름으로만 작성할 수 있습니다';
  end if;

  if not public.is_admin() and tg_op = 'INSERT' and new.notice_type is not null then
    raise exception '공지는 관리자만 등록할 수 있습니다';
  end if;
  if not public.is_admin() and tg_op = 'UPDATE'
     and new.notice_type is distinct from old.notice_type then
    raise exception '공지는 관리자만 변경할 수 있습니다';
  end if;

  return new;
end;
$$;

drop trigger if exists posts_protect on public.posts;
create trigger posts_protect
  before insert or update on public.posts
  for each row execute function public.protect_post();

create or replace function public.cleanup_post_storage()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  delete from storage.objects
  where bucket_id = 'post-images'
    and name like old.id::text || '/%';
  return old;
end;
$$;

drop trigger if exists posts_cleanup on public.posts;
create trigger posts_cleanup
  before delete on public.posts
  for each row execute function public.cleanup_post_storage();

create or replace function public.protect_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.body := btrim(coalesce(new.body, ''));
  if char_length(new.body) < 1 or char_length(new.body) > 2000 then
    raise exception '댓글은 1~2000자여야 합니다';
  end if;

  if tg_op = 'UPDATE' then
    if new.author_id is distinct from old.author_id
       or new.post_id is distinct from old.post_id
       or new.created_at is distinct from old.created_at
       or new.id is distinct from old.id
    then
      raise exception '변경할 수 없는 항목입니다';
    end if;
  end if;

  new.updated_at := now();

  if private.is_dashboard_session() then
    return new;
  end if;

  if not public.is_approved() then
    raise exception '승인된 회원만 댓글을 쓸 수 있습니다';
  end if;
  if tg_op = 'INSERT' and new.author_id is distinct from auth.uid() then
    raise exception '댓글은 본인 이름으로만 작성할 수 있습니다';
  end if;
  if not exists (
    select 1 from public.posts p
    where p.id = new.post_id and public.can_see_post(p)
  ) then
    raise exception '이 글에 댓글을 쓸 수 없습니다';
  end if;
  return new;
end;
$$;

drop trigger if exists comments_protect on public.comments;
create trigger comments_protect
  before insert or update on public.comments
  for each row execute function public.protect_comment();

create or replace function public.limit_post_images()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.post_images where post_id = new.post_id) >= 8 then
    raise exception '이미지는 글당 8장까지입니다';
  end if;
  return new;
end;
$$;

drop trigger if exists post_images_limit on public.post_images;
create trigger post_images_limit
  before insert on public.post_images
  for each row execute function public.limit_post_images();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists site_settings_touch on public.site_settings;
create trigger site_settings_touch
  before update on public.site_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.categories enable row level security;
alter table public.posts enable row level security;
alter table public.post_images enable row level security;
alter table public.comments enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or (
      public.is_member()
      and (
        role = 'admin'
        or (role = 'member' and group_code is not distinct from public.my_group())
      )
    )
  );

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (public.is_admin() or (id = auth.uid() and public.is_approved()))
  with check (public.is_admin() or (id = auth.uid() and public.is_approved()));

drop policy if exists boards_select on public.boards;
create policy boards_select on public.boards
  for select to authenticated
  using (public.can_see_board(boards));

drop policy if exists boards_insert on public.boards;
create policy boards_insert on public.boards
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists boards_update on public.boards;
create policy boards_update on public.boards
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists boards_delete on public.boards;
create policy boards_delete on public.boards
  for delete to authenticated
  using (public.is_admin());

drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories
  for select to authenticated
  using (
    exists (
      select 1 from public.boards b
      where b.id = categories.board_id
        and public.can_see_board(b)
    )
  );

drop policy if exists categories_insert on public.categories;
create policy categories_insert on public.categories
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists categories_update on public.categories;
create policy categories_update on public.categories
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists categories_delete on public.categories;
create policy categories_delete on public.categories
  for delete to authenticated
  using (public.is_admin());

drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts
  for select to authenticated
  using (public.can_see_post(posts));

drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_approved()
    and exists (
      select 1 from public.boards b
      where b.id = board_id
        and public.can_see_board(b)
    )
    and (public.is_admin() or notice_type is null)
  );

drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts
  for update to authenticated
  using (
    public.is_admin()
    or (author_id = auth.uid() and public.can_see_post(posts))
  )
  with check (
    public.is_admin()
    or (
      author_id = auth.uid()
      and notice_type is null
      and public.can_see_post(posts)
    )
  );

drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts
  for delete to authenticated
  using (
    public.is_admin()
    or (author_id = auth.uid() and public.is_approved())
  );

drop policy if exists post_images_select on public.post_images;
create policy post_images_select on public.post_images
  for select to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = post_images.post_id
        and public.can_see_post(p)
    )
  );

drop policy if exists post_images_insert on public.post_images;
create policy post_images_insert on public.post_images
  for insert to authenticated
  with check (
    public.is_approved()
    and exists (
      select 1 from public.posts p
      where p.id = post_id
        and public.can_see_post(p)
        and (p.author_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists post_images_delete on public.post_images;
create policy post_images_delete on public.post_images
  for delete to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.posts p
      where p.id = post_images.post_id
        and p.author_id = auth.uid()
    )
  );

drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments
  for select to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and public.can_see_post(p)
    )
  );

drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_approved()
    and exists (
      select 1 from public.posts p
      where p.id = post_id
        and public.can_see_post(p)
    )
  );

drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments
  for update to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.is_approved()))
  with check (
    public.is_admin()
    or (
      author_id = auth.uid()
      and public.is_approved()
      and exists (
        select 1 from public.posts p
        where p.id = post_id
          and public.can_see_post(p)
      )
    )
  );

drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments
  for delete to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.is_approved()));

drop policy if exists site_settings_select on public.site_settings;
create policy site_settings_select on public.site_settings
  for select to anon, authenticated
  using (true);

drop policy if exists site_settings_update on public.site_settings;
create policy site_settings_update on public.site_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 권한. 새 함수는 기본적으로 public 이 실행할 수 있으므로 먼저 걷어냅니다.
-- ---------------------------------------------------------------------------

revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.is_approved() from public, anon, authenticated;
revoke all on function public.is_member() from public, anon, authenticated;
revoke all on function public.my_group() from public, anon, authenticated;
revoke all on function public.can_see_board(public.boards) from public, anon, authenticated;
revoke all on function public.can_see_post(public.posts) from public, anon, authenticated;
revoke all on function public.nickname_available(text) from public, anon, authenticated;
revoke all on function public.increment_post_view(uuid) from public, anon, authenticated;
revoke all on function public.json_object_size(jsonb) from public, anon, authenticated;
revoke all on function public.admin_usage() from public, anon, authenticated;
revoke all on function public.remove_member(uuid) from public, anon, authenticated;
revoke all on function public.can_read_post_image(text) from public, anon, authenticated;
revoke all on function public.can_write_post_image(text) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.prevent_login_id_change() from public, anon, authenticated;
revoke all on function public.protect_profile() from public, anon, authenticated;
revoke all on function public.protect_post() from public, anon, authenticated;
revoke all on function public.cleanup_post_storage() from public, anon, authenticated;
revoke all on function public.protect_comment() from public, anon, authenticated;
revoke all on function public.limit_post_images() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_approved() to authenticated;
grant execute on function public.is_member() to authenticated;
grant execute on function public.my_group() to authenticated;
grant execute on function public.can_see_board(public.boards) to authenticated;
grant execute on function public.can_see_post(public.posts) to authenticated;
grant execute on function public.can_read_post_image(text) to authenticated;
grant execute on function public.can_write_post_image(text) to authenticated;
grant execute on function public.nickname_available(text) to anon, authenticated;
grant execute on function public.increment_post_view(uuid) to authenticated;
grant execute on function public.admin_usage() to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;

grant usage on schema public to anon, authenticated;

revoke all on table public.profiles from anon, authenticated, public;
revoke all on table public.boards from anon, authenticated, public;
revoke all on table public.categories from anon, authenticated, public;
revoke all on table public.posts from anon, authenticated, public;
revoke all on table public.post_images from anon, authenticated, public;
revoke all on table public.comments from anon, authenticated, public;
revoke all on table public.site_settings from anon, authenticated, public;

grant select on table public.profiles to authenticated;
grant update (nickname, real_name, role, group_code, updated_at) on table public.profiles to authenticated;

grant select, insert, update, delete on table public.boards to authenticated;
grant select, insert, update, delete on table public.categories to authenticated;

grant select, delete on table public.posts to authenticated;
grant insert (
  board_id, category_id, author_id, title, body, youtube_url, notice_type
) on table public.posts to authenticated;
grant update (
  board_id, category_id, title, body, youtube_url, notice_type, updated_at
) on table public.posts to authenticated;

grant select, insert, delete on table public.post_images to authenticated;
grant update (sort_order) on table public.post_images to authenticated;

grant select, insert, update, delete on table public.comments to authenticated;

grant select on table public.site_settings to anon, authenticated;
grant update (title, welcome_text, hero_image_path, updated_at) on table public.site_settings to authenticated;
grant update (theme) on table public.site_settings to authenticated;

-- ---------------------------------------------------------------------------
-- 저장소. 글 사진은 비공개, 대문 사진만 공개.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('post-images', 'post-images', false)
on conflict (id) do update set public = excluded.public;

insert into storage.buckets (id, name, public)
values ('site-public', 'site-public', true)
on conflict (id) do update set public = excluded.public;

do $$
begin
  update storage.buckets
  set file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  where id = 'post-images';
  update storage.buckets
  set file_size_limit = 3145728,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  where id = 'site-public';
exception
  when undefined_column then
    raise notice 'bucket limit columns skipped: %', sqlerrm;
end $$;

-- storage.objects already has RLS enabled by Supabase (and postgres is not its owner).

drop policy if exists kh_post_images_select on storage.objects;
create policy kh_post_images_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'post-images'
    and public.can_read_post_image(name)
  );

drop policy if exists kh_post_images_insert on storage.objects;
create policy kh_post_images_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'post-images'
    and public.can_write_post_image(name)
  );

drop policy if exists kh_post_images_update on storage.objects;
create policy kh_post_images_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'post-images'
    and public.can_write_post_image(name)
  )
  with check (
    bucket_id = 'post-images'
    and public.can_write_post_image(name)
  );

drop policy if exists kh_post_images_delete on storage.objects;
create policy kh_post_images_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'post-images'
    and public.can_write_post_image(name)
  );

drop policy if exists kh_site_public_select on storage.objects;
create policy kh_site_public_select on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'site-public');

drop policy if exists kh_site_public_insert on storage.objects;
create policy kh_site_public_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-public' and public.is_admin());

drop policy if exists kh_site_public_update on storage.objects;
create policy kh_site_public_update on storage.objects
  for update to authenticated
  using (bucket_id = 'site-public' and public.is_admin())
  with check (bucket_id = 'site-public' and public.is_admin());

drop policy if exists kh_site_public_delete on storage.objects;
create policy kh_site_public_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-public' and public.is_admin());

do $$
begin
  grant usage on schema storage to anon, authenticated;
  grant select on table storage.objects to anon, authenticated;
  grant insert, update, delete on table storage.objects to authenticated;
  grant select on table storage.buckets to anon, authenticated;
exception
  when insufficient_privilege then
    raise notice 'storage grant skipped: %', sqlerrm;
end $$;

insert into public.site_settings (id, title, welcome_text)
values (
  1,
  '경훈의 서재',
  E'안녕하세요.\n회원만 들어갈 수 있는 경훈의 공간입니다.\n가입한 뒤 관리자 승인을 받으면 게시판이 열립니다.'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 방문 통계. 회원별·날짜별(한국 시간) 방문 횟수.
-- ---------------------------------------------------------------------------

create table if not exists public.visit_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  visits integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.visit_log enable row level security;

drop policy if exists visit_log_select on public.visit_log;
create policy visit_log_select on public.visit_log
  for select to authenticated
  using (public.is_admin());

revoke all on table public.visit_log from anon, authenticated, public;
grant select on table public.visit_log to authenticated;

create or replace function public.record_visit()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if auth.uid() is null or not public.is_approved() then
    return;
  end if;
  insert into public.visit_log as v (user_id, day, visits, last_at)
  values (auth.uid(), d, 1, now())
  on conflict (user_id, day)
  do update set visits = v.visits + 1, last_at = now();
end;
$$;

revoke all on function public.record_visit() from public, anon, authenticated;
grant execute on function public.record_visit() to authenticated;

-- 첨부 파일 (post_files)
insert into storage.buckets (id, name, public, file_size_limit) values ('post-files', 'post-files', false, 52428800) on conflict (id) do update set public = false, file_size_limit = 52428800;
create table if not exists public.post_files (id uuid primary key default gen_random_uuid(), post_id uuid not null references public.posts (id) on delete cascade, uploader_id uuid default auth.uid() references public.profiles (id) on delete set null, file_name text not null, size_bytes bigint not null, mime_type text, storage_path text not null, created_at timestamptz not null default now(), expires_at timestamptz, expired boolean not null default false);
create index if not exists post_files_post_idx on public.post_files (post_id, created_at);
alter table public.post_files enable row level security;
create or replace function public.post_files_before_insert() returns trigger language plpgsql security definer set search_path = public as $$ begin if (select count(*) from public.post_files where post_id = new.post_id) >= 5 then raise exception '첨부 파일은 글당 5개까지입니다'; end if; new.uploader_id := coalesce(new.uploader_id, auth.uid()); new.created_at := now(); new.expired := false; new.expires_at := case when new.size_bytes > 10485760 then now() + interval '10 days' else null end; return new; end; $$;
drop trigger if exists post_files_before_insert on public.post_files;
create trigger post_files_before_insert before insert on public.post_files for each row execute function public.post_files_before_insert();
drop policy if exists post_files_select on public.post_files;
create policy post_files_select on public.post_files for select to authenticated using (exists (select 1 from public.posts p where p.id = post_files.post_id and public.can_see_post(p)));
drop policy if exists post_files_insert on public.post_files;
create policy post_files_insert on public.post_files for insert to authenticated with check (public.is_approved() and exists (select 1 from public.posts p where p.id = post_id and public.can_see_post(p) and (p.author_id = auth.uid() or public.is_admin())));
drop policy if exists post_files_delete on public.post_files;
create policy post_files_delete on public.post_files for delete to authenticated using (public.is_admin() or exists (select 1 from public.posts p where p.id = post_files.post_id and p.author_id = auth.uid()));
revoke all on table public.post_files from anon, authenticated, public;
grant select, insert, delete on table public.post_files to authenticated;
drop policy if exists kh_post_files_select on storage.objects;
create policy kh_post_files_select on storage.objects for select to authenticated using (bucket_id = 'post-files' and public.can_read_post_image(name));
drop policy if exists kh_post_files_insert on storage.objects;
create policy kh_post_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'post-files' and public.can_write_post_image(name));
drop policy if exists kh_post_files_delete on storage.objects;
create policy kh_post_files_delete on storage.objects for delete to authenticated using (bucket_id = 'post-files' and public.can_write_post_image(name));
create or replace function public.cleanup_post_storage() returns trigger language plpgsql security definer set search_path = public, storage as $$ begin delete from storage.objects where bucket_id in ('post-images', 'post-files') and name like old.id::text || '/%'; return old; end; $$;

notify pgrst, 'reload schema';
