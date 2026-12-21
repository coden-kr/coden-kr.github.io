export const SYNTHETIC_DOMAIN = 'members.coden.kr';
export const PAGE_SIZE = 15;

export function configured() {
  const c = window.SITE_CONFIG || {};
  if (!c.url || !c.anonKey) return false;
  if (String(c.url).includes('YOUR_PROJECT')) return false;
  if (String(c.anonKey).includes('YOUR_ANON')) return false;
  try {
    const url = new URL(c.url);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol === 'https:') return true;
    if (url.protocol === 'http:' && local) return true;
    return false;
  } catch {
    return false;
  }
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function canBrowse(profile) {
  return profile?.role === 'member' || profile?.role === 'admin';
}

export function loginIdToEmail(raw) {
  const id = String(raw || '').trim().toLowerCase();
  if (!id) throw new Error('아이디를 입력해 주세요.');
  if (id.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) {
      throw new Error('이메일 형식이 올바르지 않습니다.');
    }
    return id;
  }
  if (!/^[a-z0-9._-]{3,30}$/.test(id)) {
    throw new Error('영문 아이디는 3~30자의 소문자, 숫자, ., _, - 만 사용할 수 있습니다.');
  }
  return `${id}@${SYNTHETIC_DOMAIN}`;
}

export function emailToLoginId(email) {
  const suffix = `@${SYNTHETIC_DOMAIN}`;
  const value = String(email || '');
  return value.endsWith(suffix) ? value.slice(0, -suffix.length) : value;
}

export function canonicalYoutube(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const match = raw.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  const id = match ? match[1] : /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : null;
  if (!id) throw new Error('유튜브 주소가 올바르지 않습니다. 주소 전체를 붙여 넣어 주세요.');
  return `https://www.youtube.com/watch?v=${id}`;
}

export function youtubeEmbed(url) {
  const match = String(url || '').match(/[?&]v=([A-Za-z0-9_-]{11})/);
  return match ? `https://www.youtube-nocookie.com/embed/${match[1]}` : '';
}

export function formatDate(iso) {
  if (!iso) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
  return parts.replace(/-/g, '.');
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const time = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
  return `${formatDate(iso)} ${time}`;
}

export function formatBytes(value) {
  const n = Number(value) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// 관리자 표시 이름. site_settings.theme 안의 adminAsAdmin / adminDisplayName 값으로 정합니다.
// 저장된 닉네임·이름은 바꾸지 않고 화면에 보일 때만 바꿉니다. 설정이 없으면 기본값(켜짐, '관리자').
let adminDisplay = { enabled: true, name: '관리자' };

export function readAdminDisplay(theme) {
  const t = theme && typeof theme === 'object' && !Array.isArray(theme) ? theme : {};
  const name = typeof t.adminDisplayName === 'string' ? t.adminDisplayName.trim().slice(0, 20) : '';
  return { enabled: t.adminAsAdmin !== false, name: name || '관리자' };
}

export function setAdminDisplay(theme) {
  adminDisplay = readAdminDisplay(theme);
}

export function showsAsAdmin(person) {
  return Boolean(adminDisplay.enabled && person && person.role === 'admin');
}

// 닉네임만 보이는 자리(댓글 작성자, 머리글 등)
export function displayNickname(person) {
  if (!person) return '';
  if (showsAsAdmin(person)) return adminDisplay.name;
  return person.nickname || '';
}

// 이름만 보이는 자리
export function displayRealName(person) {
  if (!person) return '';
  if (showsAsAdmin(person)) return adminDisplay.name;
  return person.real_name || '';
}

export function authorLabel(author) {
  if (showsAsAdmin(author)) return adminDisplay.name;
  if (!author?.nickname) return '알 수 없음';
  return `${author.nickname}(${author.real_name || ''})`;
}

export function roleLabel(profile, viewer = profile) {
  if (!profile) return '';
  if (profile.role === 'member' && viewer?.role !== 'admin') return '회원';
  if (profile.role === 'admin') return '관리자';
  if (profile.role === 'pending') return '승인 대기';
  if (profile.role === 'rejected') return '가입 거절';
  if (profile.role === 'member') return profile.group_code === 'B' ? 'B조' : 'A조';
  return '';
}

export function visibilityLabel(value) {
  if (value === 'admin') return '나만 보기';
  if (value === 'A') return 'A조';
  if (value === 'B') return 'B조';
  return 'A·B';
}

export function humanError(error) {
  const msg = String(error?.message || error || '');
  const known = [
    [/Invalid login credentials/i, '아이디 또는 비밀번호가 올바르지 않습니다.'],
    [/Email not confirmed/i, '이메일 확인이 켜져 있습니다. Supabase에서 Confirm email을 끄고 다시 가입해 주세요.'],
    [/User already registered/i, '이미 가입된 아이디입니다.'],
    [/Password should be at least/i, '비밀번호가 너무 짧습니다. 8자 이상으로 정해 주세요.'],
    [/duplicate key|이미 사용 중인 닉네임/i, '이미 사용 중인 닉네임입니다.'],
    [/Failed to fetch|NetworkError|Load failed|Failed to load/i, '서버에 연결하지 못했습니다. 주소와 키, 인터넷 연결을 확인해 주세요.'],
  ];
  for (const [pattern, text] of known) {
    if (pattern.test(msg)) return text;
  }
  if (/[가-힣]/.test(msg)) return msg;
  return '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

export function parseRoute(hash) {
  const raw = (hash || '#/').replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  const seg = path.split('/').filter(Boolean);
  const params = new URLSearchParams(query);
  const name = seg[0] || 'home';
  const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1);
  return {
    name,
    seg,
    params,
    boardId: name === 'board' || name === 'write' ? seg[1] || null : null,
    postId: name === 'post' || name === 'edit' ? seg[1] || null : null,
    page,
    categoryId: params.get('cat') || '',
    adminSection: name === 'admin' ? seg[1] || 'members' : null,
    previewName: name === 'preview' ? seg[1] || 'home' : null,
  };
}

export function blankRoute(overrides = {}) {
  return {
    name: 'home',
    seg: [],
    params: new URLSearchParams(),
    boardId: null,
    postId: null,
    page: 1,
    categoryId: '',
    adminSection: null,
    previewName: null,
    ...overrides,
  };
}

export function boardHash(boardId, page = 1, categoryId = '') {
  const params = new URLSearchParams();
  if (page > 1) params.set('page', String(page));
  if (categoryId) params.set('cat', categoryId);
  const query = params.toString();
  return `#/board/${boardId}${query ? `?${query}` : ''}`;
}
