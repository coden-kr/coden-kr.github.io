// 관리자가 올리는 배경 이미지 3곳. 경로는 site_settings.theme(jsonb)에 저장됩니다.
export const BG_IMAGE_FIELDS = [
  {
    key: 'imgSidebar',
    label: '왼쪽 메뉴 배경 이미지',
    cssVar: '--sidebar-image',
    cls: 'has-bg-sidebar',
    hint: '권장: 640×1600px (세로형), JPG/WebP, 500KB 이하. 휴대폰에서는 옆 메뉴(서랍)에 보입니다.',
  },
  {
    key: 'imgPage',
    label: '전체 바탕 배경 이미지',
    cssVar: '--page-image',
    cls: 'has-bg-page',
    hint: '권장: 1920×1080px (가로형), JPG/WebP, 1MB 이하. 휴대폰에서는 화면 가운데가 보입니다.',
  },
  {
    key: 'imgBoardHead',
    label: '게시판 머리 배경 이미지',
    cssVar: '--board-head-image',
    cls: 'has-bg-board',
    hint: '권장: 1200×300px (가로로 긴 띠 모양), JPG/WebP, 500KB 이하.',
  },
];

export function isSafeImagePath(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_./-]{1,200}$/.test(value) && !value.includes('..');
}

export function pickBgImages(theme) {
  const out = {};
  if (!theme || typeof theme !== 'object') return out;
  for (const field of BG_IMAGE_FIELDS) {
    if (isSafeImagePath(theme[field.key])) out[field.key] = theme[field.key];
  }
  return out;
}
