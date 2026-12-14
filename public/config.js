// 이 파일만 수정하면 사이트가 Supabase에 연결됩니다.
// Supabase 대시보드 → Project Settings → API
//   Project URL  → url
//   anon public  → anonKey
// service_role 키는 절대 넣지 마세요. 저장소가 공개되어도 anon 키만 넣고,
// 권한은 supabase/schema.sql 의 RLS가 막습니다.
window.SITE_CONFIG = {
  url: "https://YOUR_PROJECT.supabase.co",
  anonKey: "YOUR_ANON_KEY",
};
