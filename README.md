# 경훈의 서재

회원만 들어가는 개인 홈페이지입니다. 화면은 정적 파일이고, 회원·게시판·사진은 Supabase 무료 플랜이 맡습니다. 배포는 GitHub Pages, 주소는 `https://coden-kr.github.io` 입니다.

설정 순서는 [SETUP_KO.md](SETUP_KO.md)에 적혀 있습니다. Supabase 주소와 anon 키는 `public/config.js` 한 파일에만 넣습니다.

권한은 화면에서 숨기는 것이 아니라 `supabase/schema.sql`의 RLS로 막습니다. `service_role` 키는 어디에도 넣지 않습니다.
