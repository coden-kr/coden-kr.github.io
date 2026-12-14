# 경훈의 서재 설치 방법

이 문서는 처음 사이트를 올리는 사람을 위한 순서입니다. 코딩을 몰라도, 적힌 그대로 누르면 됩니다. 끝나면 주소는 **https://coden-kr.github.io** 이고, 가입한 사람 중 승인한 회원만 게시판을 봅니다.

돈은 들지 않습니다. GitHub Pages와 Supabase 무료 플랜만 씁니다. 인공지능 서비스도 쓰지 않습니다.

## 이 사이트가 하는 일

- 로그아웃했거나 아직 승인되지 않은 사람은 **대문**과 로그인·가입만 봅니다. 게시판 이름, 글 제목, 썸네일, 글 개수는 보이지 않습니다. 화면에서만이 아니라 데이터베이스가 막습니다.
- 경훈 님만 **관리자**입니다. 회원 승인, 게시판, 글, 댓글, 대문, 용량을 다룹니다.
- 일반 회원은 **A조** 또는 **B조**입니다. A조가 쓴 글은 B조에게 안 보이고, 반대도 같습니다. A·B 게시판에서도 같습니다. 관리자가 쓴 글은 그 게시판을 볼 수 있는 사람에게 보입니다.
- 공지는 목록 맨 위에 고정됩니다. **전체 공지**가 **게시판 공지**보다 위입니다. 일반 글만 페이지가 넘어가고, 공지는 매 페이지 위에 있습니다. 공지도 조 규칙을 지킵니다.
- 영상은 유튜브 주소만 붙입니다. 사진 파일은 비공개 저장소에 올리고, 볼 수 있는 사람에게만 잠시 열리는 주소로 보여 줍니다. 올리기 전에 브라우저가 사진을 줄입니다.
- 대문 사진만 예외로 공개입니다. 로그인하지 않은 사람도 대문을 봐야 하기 때문입니다.

## 미리 알아 둘 말

| 말 | 뜻 |
| --- | --- |
| 저장소 | GitHub에 코드를 넣어 두는 폴더 |
| anon 키 | 사이트에 넣어도 되는 공개 열쇠. 권한은 데이터베이스가 막습니다 |
| service_role 키 | 모든 권한을 가진 비밀 열쇠. **절대 넣지 않습니다** |
| RLS | 데이터베이스가 사람마다 보이는 줄을 가리는 규칙 |

## 0. 준비물

- 인터넷이 되는 컴퓨터
- 경훈 님이 새로 만들 GitHub 계정. 사용자 이름은 반드시 `coden-kr`
- 이메일 하나 (GitHub, Supabase 가입용)
- 이 프로젝트 폴더 전체. `index.html`, `public/config.js`, `supabase/schema.sql`, 이 파일이 들어 있어야 합니다

폴더 안에 `.git`이라는 숨은 폴더가 있으면, 파일을 **새 폴더로 복사**하고 `.git`은 복사하지 마세요. GitHub로 올리는 기록은 새로 만듭니다.

## 1. GitHub 계정 만들기

1. https://github.com/signup 에 갑니다.
2. 사용자 이름을 **coden-kr** 로 만듭니다. 다른 이름이면 주소가 `coden-kr.github.io`가 되지 않습니다.
3. 비밀번호를 정하고 이메일 인증을 마칩니다.

## 2. 저장소 만들기

무료로 사이트를 열려면 저장소는 **공개**여야 합니다. 비공개 저장소의 Pages는 유료입니다.

1. GitHub에 로그인한 뒤 오른쪽 위 **+** → **New repository**.
2. Repository name에 정확히 `coden-kr.github.io` 를 입력합니다. 한 글자도 다르면 안 됩니다.
3. **Public**을 고릅니다.
4. README, gitignore, license는 **추가하지 않습니다.** 빈 저장소여야 합니다.
5. **Create repository**를 누릅니다.

## 3. 코드 올리기

컴퓨터에 Git이 없다면 https://git-scm.com/downloads 에서 설치합니다. 설치할 때 기본값으로 두면 됩니다.

프로젝트 폴더에서 터미널(Windows는 “Git Bash”)을 열고 아래를 한 줄씩 실행합니다. `여기에`는 치지 않습니다.

```bash
git init
git add .
git commit -m "경훈의 서재"
git branch -M main
git remote add origin https://github.com/coden-kr/coden-kr.github.io.git
git push -u origin main
```

GitHub가 로그인 창을 띄우면 `coden-kr` 계정으로 로그인합니다.

브라우저만 쓰고 싶다면 [GitHub Desktop](https://desktop.github.com/)을 설치하고, File → Add local repository로 이 폴더를 연 뒤, Publish repository로 `coden-kr/coden-kr.github.io`에 공개로 올립니다.

## 4. GitHub Pages 켜기

1. 저장소 페이지에서 **Settings** → 왼쪽 **Pages**.
2. Build and deployment의 Source를 **GitHub Actions**로 고릅니다.
3. 위쪽 **Actions** 탭으로 갑니다.
4. “Deploy to GitHub Pages”가 보이면 실행이 끝날 때까지 기다립니다. 처음이면 **I understand my workflows, go ahead and enable them** 같은 버튼을 눌러야 할 수 있습니다.
5. 초록색 체크가 되면 https://coden-kr.github.io 를 엽니다. 1~2분 늦을 수 있습니다.
6. 대문이 보이면 성공입니다. 아직 열쇠를 넣지 않았으므로 “config.js에 주소와 키를 넣어야 한다”는 노란 줄이 있는 것이 정상입니다.

실패하면 Actions에서 빨간 항목을 눌러 로그를 봅니다. 자주 있는 원인은 3단계가 `main`이 아니거나, 저장소 이름이 다른 경우입니다.

## 5. Supabase 프로젝트 만들기

1. https://supabase.com 에서 **Start your project**로 가입합니다. GitHub 계정으로 들어가도 됩니다.
2. **New project**를 누릅니다.
3. 이름은 아무거나 좋습니다. 예: `kyeonghun`.
4. 데이터베이스 비밀번호를 정하고 **메모장에 저장**합니다. 사이트 설정에는 이 비밀번호를 넣지 않습니다. SQL을 다시 열 때 필요할 수 있습니다.
5. Region은 **Northeast Asia (Seoul)** 이 있으면 그것을, 없으면 Tokyo를 고릅니다.
6. 요금은 **Free**인지 확인한 뒤 Create합니다. 프로젝트가 준비될 때까지 1~2분 기다립니다.

## 6. 데이터베이스 규칙 넣기

1. 왼쪽 **SQL Editor** → **New query**.
2. 이 프로젝트의 `supabase/schema.sql` 파일을 메모장으로 열어 **전부 복사**합니다.
3. 쿼리 창에 붙여 넣고 오른쪽 아래 **Run**을 누릅니다.
4. 아래에 Success가 보이면 됩니다. 같은 파일을 실수로 두 번 실행해도 대문 글이 지워지지 않게 만들어 두었습니다.
5. 왼쪽 **Table Editor**에 `profiles`, `boards`, `posts`, `site_settings`가 보이면 성공입니다.

`service_role`로 뭔가 하지 않습니다. 이 파일만 실행하면 됩니다.

## 7. 로그인 설정

1. 왼쪽 **Authentication** → **Sign In / Providers** (또는 Providers) → **Email**.
2. Email 가입은 켜 둔 채로 두고, **Confirm email** 은 **끕니다.** 꺼 두어야 가입 직후 로그인되고, 승인은 우리 사이트의 “대기” 상태가 맡습니다.
3. 비밀번호 최소 길이가 보이면 **8**로 바꿉니다.
4. **Authentication** → **URL Configuration**.
5. Site URL을 `https://coden-kr.github.io` 로 바꿉니다.
6. Redirect URLs에 아래 두 줄을 추가하고 저장합니다.

```text
https://coden-kr.github.io/**
http://localhost:5173/**
```

두 번째 줄은 나중에 내 컴퓨터에서 시험할 때만 쓰입니다. 없어도 공개 사이트는 동작합니다.

## 8. 주소와 키를 config.js에 넣기

1. Supabase **Project Settings** (톱니바퀴) → **API** 또는 **API Keys**.
2. **Project URL**을 복사합니다. `https://`로 시작하고 `.supabase.co`로 끝납니다.
3. **anon public** 키만 복사합니다. `service_role` 이라고 적힌 키는 복사하지 않습니다. 그 키는 규칙을 모두 무시합니다.
4. GitHub 저장소에서 `public/config.js` 파일을 엽니다. 연필 아이콘(Edit)을 누릅니다.
5. 아래처럼 따옴표 안만 바꿉니다. 따옴표와 쉼표는 남깁니다.

```js
window.SITE_CONFIG = {
  url: "https://abcd.supabase.co",
  anonKey: "eyJ로 시작하는 긴 문자열",
};
```

6. **Commit changes**로 `main`에 저장합니다.
7. Actions의 Deploy가 다시 초록색이 되면 사이트를 새로고침합니다. 노란 설정 안내가 사라지면 연결되었습니다.

컴퓨터에서 파일을 고쳐 올리는 방법도 같습니다. `public/config.js`만 고치고 `git add public/config.js`, `git commit`, `git push` 하면 됩니다.

anon 키는 공개 저장소에 올라갑니다. 일부러 그렇게 설계된 키입니다. 글과 사진은 6단계에서 넣은 규칙이 가립니다. **service_role 키는 파일에도, 채팅에도, 시크릿에도 넣지 마세요.**

## 9. 잠들지 않게 시크릿 넣기

무료 Supabase는 약 7일 동안 아무도 접속하지 않으면 프로젝트가 일시정지됩니다. 저장소가 3일마다 한 번 대문을 읽어 깨워 둡니다.

1. GitHub 저장소 **Settings** → **Secrets and variables** → **Actions**.
2. **New repository secret**.
3. Name은 정확히 `SUPABASE_URL`, Value는 Project URL. Add secret.
4. 한 번 더 만들어 Name은 정확히 `SUPABASE_ANON_KEY`, Value는 anon 키.
5. **Actions** → **Supabase keep-alive** → **Run workflow** → Run.
6. 초록색이 되면 시크릿이 맞습니다. 실패하면 이름 철자와 값의 앞뒤 공백을 확인합니다.

이 일정은 `main` 브랜치에 워크플로 파일이 있어야 돌아갑니다. 저장소에 60일쯤 아무 활동이 없으면 GitHub가 예약 실행을 끌 수 있습니다. 그때는 Actions에서 워크플로를 다시 켜면 됩니다.

## 10. 가입하고 관리자 되기

1. https://coden-kr.github.io 에서 **가입하기**.
2. 로그인 아이디, 비밀번호, 닉네임, 이름을 적습니다.
   - 아이디에 `@`가 있으면 이메일로 저장됩니다.
   - `@`가 없으면 영문 아이디입니다. 예를 들어 `kyung`은 안에서 `kyung@members.coden.kr` 이라는 주소가 됩니다. 이 주소로는 메일이 가지 않습니다.
   - 아이디는 나중에 바꿀 수 없습니다. 닉네임은 바꿀 수 있습니다.
3. 가입 직후에는 “승인 대기”만 보입니다. 게시판이 없는 것이 정상입니다.
4. Supabase **SQL Editor**에서 먼저 조회합니다.

```sql
select login_id, nickname, real_name, role
from public.profiles;
```

5. 내 줄의 `login_id`를 보고 아래를 실행합니다. 따옴표 안만 바꿉니다.

```sql
update public.profiles
set role = 'admin',
    group_code = null
where login_id = '여기에_조회된_login_id';
```

영문 아이디로 가입했다면 login_id는 `kyung@members.coden.kr`처럼 `@members.coden.kr`이 붙어 있습니다. 이메일로 가입했다면 그 이메일이 소문자로 들어 있습니다.

6. 사이트를 새로고침합니다. 왼쪽(휴대전화는 메뉴)에 **관리 화면**이 보이면 성공입니다.

`권한이 없습니다`가 나오면 SQL Editor에서 아래를 실행해 `session_user`가 `postgres`인지 확인합니다.

```sql
select session_user, current_user, auth.uid();
```

그래도 안 되면 트리거를 잠시 끄고 다시 켭니다. 이 두 줄은 SQL Editor에서만 실행합니다.

```sql
alter table public.profiles disable trigger profiles_protect;
update public.profiles
set role = 'admin', group_code = null
where login_id = '여기에_조회된_login_id';
alter table public.profiles enable trigger profiles_protect;
```

## 10-1. 색 설정 기능 켜기 (한 번만)

관리 화면 → **대문** 아래에 **색 설정**이 있습니다. 이 기능을 쓰려면 Supabase **SQL Editor**에서 아래를 한 번 실행합니다. 여러 번 실행해도 괜찮습니다. 실행 전에는 저장할 때 "색 설정을 저장하려면 데이터베이스 업데이트가 필요합니다"라고 나오고, 사이트는 기본 색으로 그대로 동작합니다.

```sql
alter table public.site_settings add column if not exists theme jsonb not null default '{}'::jsonb;
grant update (theme) on table public.site_settings to authenticated;
```

## 10-2. 방문 통계 켜기 (한 번만)

관리 화면 → **방문**에서 오늘 방문한 회원 수, 오늘 방문 횟수, 회원별 방문 기록을 봅니다. 쓰려면 Supabase **SQL Editor**에서 `supabase/schema.sql`의 "방문 통계" 부분과 같은 아래 SQL을 한 번 실행합니다. 여러 번 실행해도 괜찮습니다.

```sql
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

notify pgrst, 'reload schema';
```

## 10-3. 파일 첨부 켜기 (한 번만)

30일 변경: 이미 적용된 곳에서 기간만 30일로 바꾸려면 아래 2줄만 실행합니다.

```sql
create or replace function public.post_files_before_insert() returns trigger language plpgsql security definer set search_path = public as $$ begin if (select count(*) from public.post_files where post_id = new.post_id) >= 5 then raise exception '첨부 파일은 글당 5개까지입니다'; end if; new.uploader_id := coalesce(new.uploader_id, auth.uid()); new.created_at := now(); new.expired := false; new.expires_at := case when new.size_bytes > 10485760 then now() + interval '30 days' else null end; return new; end; $$;
update public.post_files set expires_at = created_at + interval '30 days' where expires_at is not null and expired = false;
```

글쓰기에서 파일을 첨부하려면 Supabase **SQL Editor**에 아래를 붙여 넣고 실행합니다. 여러 번 실행해도 괜찮습니다. 10MB가 넘는 파일을 30일 뒤 지우는 작업은 GitHub 저장소 Secrets에 `SUPABASE_SERVICE_ROLE_KEY`를 넣어야 돕니다.

```sql
insert into storage.buckets (id, name, public, file_size_limit) values ('post-files', 'post-files', false, 52428800) on conflict (id) do update set public = false, file_size_limit = 52428800;
create table if not exists public.post_files (id uuid primary key default gen_random_uuid(), post_id uuid not null references public.posts (id) on delete cascade, uploader_id uuid default auth.uid() references public.profiles (id) on delete set null, file_name text not null, size_bytes bigint not null, mime_type text, storage_path text not null, created_at timestamptz not null default now(), expires_at timestamptz, expired boolean not null default false);
create index if not exists post_files_post_idx on public.post_files (post_id, created_at);
alter table public.post_files enable row level security;
create or replace function public.post_files_before_insert() returns trigger language plpgsql security definer set search_path = public as $$ begin if (select count(*) from public.post_files where post_id = new.post_id) >= 5 then raise exception '첨부 파일은 글당 5개까지입니다'; end if; new.uploader_id := coalesce(new.uploader_id, auth.uid()); new.created_at := now(); new.expired := false; new.expires_at := case when new.size_bytes > 10485760 then now() + interval '30 days' else null end; return new; end; $$;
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
```

## 11. 관리 화면에서 할 일

1. **관리 화면 → 게시판**에서 게시판을 만듭니다.
   - **나만 보기**: 관리자만
   - **A조** / **B조**: 그 조와 관리자
   - **A·B**: 두 조 모두. 그래도 다른 조가 쓴 글은 안 보입니다
2. 게시판 안의 **분류**는 선택입니다. 위·아래 버튼으로 순서를 바꿉니다.
3. **대문**에서 인사말과 사진을 바꿉니다. 이 사진만 방문자에게 보입니다.
4. **용량**에서 데이터베이스(500MB)와 파일(1GB)을 봅니다. 80%를 넘으면 막대가 주황이 됩니다.
5. 다른 이메일이나 아이디로 한 명 더 가입시킨 뒤, **회원**에서 A 또는 B를 고르고 **승인**합니다. 거절하거나 삭제할 수도 있습니다. 삭제하면 그 회원의 글과 댓글도 지워집니다.
6. 관리자는 **글쓰기**에서 공지를 고를 수 있습니다.
   - 일반 글: 목록에서 페이지가 넘어갑니다
   - 게시판 공지: 그 게시판 맨 위
   - 전체 공지: 그 글을 볼 수 있는 사람의 모든 게시판 맨 위
   - 전체 공지가 게시판 공지보다 위에 있습니다

회원이 비밀번호를 잊으면, 실제 이메일로 가입한 경우가 아니면 재설정 메일이 가지 않습니다. 로그인된 상태에서는 **내 정보**에서 언제든 비밀번호를 바꿀 수 있습니다. 로그인 자체가 안 되면 관리자가 그 회원을 지우고, 같은 사람이 다시 가입한 뒤 승인하면 됩니다.

## 12. 직접 확인해 볼 것

시크릿 창(또는 다른 브라우저)을 하나 더 열면 편합니다.

1. 로그인하지 않은 창에는 대문만 있고, 게시판 이름이 없습니다.
2. 새 계정으로 가입하면 승인 전에는 게시판이 없습니다.
3. 관리자가 A조로 승인하면 A 게시판과 A·B 게시판만 보입니다. B 게시판 이름은 보이지 않습니다.
4. A조 계정으로 A·B 게시판에 글을 씁니다. B조 계정으로는 그 글의 제목도 보이지 않습니다.
5. 관리자가 A·B 게시판에 글을 쓰면 A조와 B조 모두 그 글을 봅니다.
6. 전체 공지는 볼 수 있는 게시판마다 맨 위에 있고, `전체공지`가 붙어 있습니다. 2페이지로 넘어가도 공지는 위에 남습니다.
7. 사진이 있는 글에는 🖼, 유튜브 주소가 있는 글에는 🎬이 붙습니다.
8. 휴대전화 폭에서는 글이 제목 아래 날짜·작성자·조회가 쌓인 목록이고, 아래쪽에 메뉴가 있습니다. 넓은 화면에서는 왼쪽에 게시판이 있고, 글은 제목·작성일·작성자·조회의 표입니다.
9. 내 정보에서 닉네임은 바뀌고, 아이디는 칸이 없습니다.
10. 용량 화면이 열립니다. 다른 회원의 화면에는 용량 메뉴가 없습니다.

## 13. 자주 막히는 곳

| 증상 | 확인할 곳 |
| --- | --- |
| 사이트가 404 | 저장소 이름이 `coden-kr.github.io`인지, Pages 원본이 GitHub Actions인지, Actions가 초록색인지 |
| 노란 설정 줄이 계속 있음 | `public/config.js`의 주소가 `YOUR_PROJECT`로 남아 있는지, 배포가 그 뒤에 다시 돌았는지 |
| 가입이 안 됨 | Confirm email을 껐는지, 닉네임이 2~12자이고 중복이 아닌지, 비밀번호가 8자 이상인지 |
| 로그인이 안 됨 | 영문 아이디는 가입할 때 그대로 치면 됩니다. `@members.coden.kr`을 직접 칠 필요는 없습니다 |
| 승인했는데 게시판이 없음 | 새로고침. A/B를 골랐는지. 게시판의 “보이는 사람”이 그 조를 포함하는지 |
| 관리자 메뉴가 없음 | 10단계 SQL의 `login_id`가 조회 결과와 글자 그대로 같은지. 그리고 새로고침 |
| 사진이 안 올라감 | 6단계 SQL을 실행했는지. 한 장당 줄인 뒤 2MB를 넘지 않는지. 한 글 8장까지 |
| keep-alive가 실패 | 시크릿 이름이 `SUPABASE_URL`, `SUPABASE_ANON_KEY`인지. 값이 anon 키인지 |
| 사이트가 며칠 뒤 안 열림 | Supabase 대시보드에서 프로젝트가 Paused면 Restore. 그다음 keep-alive를 한 번 수동 실행 |

## 14. 내 컴퓨터에서 미리보기 (선택)

Node.js 20 이상이 있을 때만 합니다. 없어도 GitHub Pages는 돌아갑니다.

```bash
npm install
npm run dev
```

브라우저에서 http://localhost:5173 을 엽니다. `public/config.js`를 이미 고쳤다면 이 주소에서도 같은 서버에 연결됩니다.

개발 서버에서만 `#/preview/board`, `#/preview/post` 같은 주소로 샘플 화면을 볼 수 있습니다. 배포된 사이트에는 이 샘플이 없습니다.

데이터베이스 규칙만 따로 시험하려면 로컬 Postgres가 있을 때 `npm run test:rls` 를 실행합니다. Supabase에서 이 시험 파일을 실행하지는 마세요. 시험용 파일은 `supabase/test_stubs.sql`과 `supabase/rls_test.sql`입니다. Supabase에는 `supabase/schema.sql`만 넣습니다.

## 무료로 유지하는 한도

- 데이터베이스 500MB, 파일 1GB. 용량 화면의 막대가 이 한도입니다.
- 영상 파일을 올리지 않습니다. 유튜브에 올린 뒤 주소만 붙입니다.
- 사진은 자동으로 줄지만, 오래된 글의 사진을 지우면 용량이 돌아옵니다.
- 프로젝트가 일시정지되면 대시보드에서 Restore 하면 데이터는 그대로입니다.
- GitHub와 Supabase 모두 무료 플랜 한도를 넘기면 그때 유료 안내가 뜹니다. 회원 수가 아주 많지 않은 개인 사이트는 그 안에 들어옵니다.

## 키를 다시 한 번

사이트와 GitHub 시크릿에 넣는 것은 **Project URL**과 **anon public** 키뿐입니다. `service_role`은 복사하지 않습니다. 데이터베이스 비밀번호도 사이트에 넣지 않습니다.
