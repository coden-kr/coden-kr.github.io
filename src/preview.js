import { blankRoute } from './util.js';

const settings = {
  title: '경훈의 서재',
  welcome_text:
    '안녕하세요.\n회원만 들어갈 수 있는 경훈의 공간입니다.\n가입한 뒤 관리자 승인을 받으면 게시판이 열립니다.',
  hero_image_path: null,
  updated_at: '2026-12-01T00:00:00.000Z',
};

const member = {
  id: 'me',
  nickname: '하늘',
  real_name: '김하늘',
  role: 'member',
  group_code: 'A',
  login_id: 'sky@members.coden.kr',
  email: 'sky@members.coden.kr',
};

const admin = {
  id: 'admin',
  nickname: '경훈',
  real_name: '김경훈',
  role: 'admin',
  group_code: null,
  login_id: 'kyung@members.coden.kr',
  email: 'kyung@members.coden.kr',
};

const boards = [
  {
    id: 'b-ab',
    name: '함께',
    description: 'A조와 B조가 함께 쓰는 게시판입니다. 다른 조의 글은 보이지 않습니다.',
    visibility: 'AB',
    sort_order: 10,
    categories: [
      { id: 'c-day', name: '일상', sort_order: 10 },
      { id: 'c-photo', name: '사진', sort_order: 20 },
    ],
  },
  {
    id: 'b-a',
    name: 'A게시판',
    description: 'A조만 들어옵니다.',
    visibility: 'A',
    sort_order: 20,
    categories: [],
  },
];

const authors = {
  admin: { nickname: '경훈', real_name: '김경훈', role: 'admin' },
  a: { nickname: '하늘', real_name: '김하늘', role: 'member' },
};

function post(partial) {
  return {
    images: [],
    youtube_url: null,
    notice_type: null,
    category: null,
    view_count: 3,
    created_at: '2026-12-02T03:00:00.000Z',
    ...partial,
  };
}

const samplePosts = [
  post({
    id: 'p-global',
    board_id: 'b-ab',
    title: '겨울 모임 안내',
    notice_type: 'global',
    author: authors.admin,
    youtube_url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    view_count: 28,
    created_at: '2026-12-01T01:00:00.000Z',
    body: '이번 주 일요일에 만납니다.\n장소는 댓글로 적어 두었습니다.',
  }),
  post({
    id: 'p-board',
    board_id: 'b-ab',
    title: '이 게시판 읽는 법',
    notice_type: 'board',
    author: authors.admin,
    view_count: 14,
    created_at: '2026-12-01T02:00:00.000Z',
    body: '사진은 자동으로 줄여서 올라갑니다. 영상은 유튜브 주소만 붙여 넣으세요.',
  }),
  post({
    id: 'p-photo',
    board_id: 'b-ab',
    title: '창가에서',
    author: authors.a,
    category: { name: '사진' },
    images: [{ id: 'img-1' }],
    view_count: 9,
    created_at: '2026-12-03T04:12:00.000Z',
    body: '오후에 찍은 사진입니다.\n크게 올리지 않아도 목록에서 🖼 표시가 붙습니다.',
  }),
  post({
    id: 'p-both',
    board_id: 'b-ab',
    title: '산책 영상',
    author: authors.admin,
    category: { name: '일상' },
    images: [{ id: 'img-2' }],
    youtube_url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    view_count: 41,
    created_at: '2026-12-04T09:30:00.000Z',
    body: '짧은 영상을 붙였습니다. 파일은 올리지 않고 링크만 저장합니다.',
  }),
  post({
    id: 'p-plain',
    board_id: 'b-ab',
    title: '오늘 읽은 문장',
    author: authors.a,
    category: { name: '일상' },
    view_count: 2,
    created_at: '2026-12-05T11:05:00.000Z',
    body: '조용히 적어 두는 난.',
  }),
];

const members = [
  { ...admin, created_at: '2026-11-01T00:00:00.000Z' },
  { ...member, created_at: '2026-11-20T00:00:00.000Z' },
  {
    id: 'b',
    nickname: '바다',
    real_name: '이바다',
    role: 'member',
    group_code: 'B',
    login_id: 'sea@members.coden.kr',
    created_at: '2026-11-21T00:00:00.000Z',
  },
  {
    id: 'wait',
    nickname: '이슬',
    real_name: '한이슬',
    role: 'pending',
    group_code: null,
    login_id: 'dew@example.com',
    created_at: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'no',
    nickname: '거절',
    real_name: '최거절',
    role: 'rejected',
    group_code: null,
    login_id: 'no@example.com',
    created_at: '2026-12-11T00:00:00.000Z',
  },
];

function shellState(profile, extraBoards = boards) {
  return {
    configured: true,
    preview: true,
    session: profile ? { user: { id: profile.id } } : null,
    profile,
    boards: profile ? extraBoards : [],
    settings,
    loading: false,
    toast: '',
    drawer: false,
  };
}

export function buildPreview(name) {
  if (name === 'login') {
    return {
      state: shellState(null),
      route: blankRoute({ name: 'login' }),
      pageData: null,
    };
  }
  if (name === 'home' || name === 'door') {
    return {
      state: shellState(null),
      route: blankRoute({ name: 'home' }),
      pageData: null,
    };
  }
  if (name === 'boards') {
    return {
      state: shellState(member),
      route: blankRoute({ name: 'boards' }),
      pageData: null,
    };
  }
  if (name === 'post') {
    const source = samplePosts[3];
    return {
      state: shellState(member),
      route: blankRoute({ name: 'post', postId: source.id }),
      pageData: {
        post: {
          ...source,
          board: { id: 'b-ab', name: '함께' },
          images: [{ id: 'img-2', url: '/default-hero.svg', storage_path: 'preview/a.jpg' }],
        },
        comments: [
          {
            id: 'c1',
            author_id: 'admin',
            author: authors.admin,
            body: '영상은 여기 링크로만 올리면 됩니다.',
            created_at: '2026-12-04T10:00:00.000Z',
          },
          {
            id: 'c2',
            author_id: 'me',
            author: authors.a,
            body: '잘 봤습니다.',
            created_at: '2026-12-04T12:10:00.000Z',
          },
        ],
      },
    };
  }
  if (name === 'admin') {
    return {
      state: shellState(admin, [
        ...boards,
        {
          id: 'b-secret',
          name: '비밀노트',
          description: '관리자만 봅니다.',
          visibility: 'admin',
          sort_order: 30,
          categories: [],
        },
      ]),
      route: blankRoute({ name: 'admin', adminSection: 'members' }),
      pageData: { members },
    };
  }
  if (name === 'usage') {
    return {
      state: shellState(admin),
      route: blankRoute({ name: 'admin', adminSection: 'usage' }),
      pageData: {
        usage: {
          database_bytes: Math.round(524288000 * 0.86),
          database_limit: 524288000,
          storage_bytes: Math.round(1073741824 * 0.22),
          storage_limit: 1073741824,
        },
      },
    };
  }
  return {
    state: shellState(member),
    route: blankRoute({ name: 'board', boardId: 'b-ab', page: 1 }),
    pageData: {
      board: boards[0],
      globalNotices: [samplePosts[0]],
      boardNotices: [samplePosts[1]],
      posts: samplePosts.slice(2),
      total: 32,
      page: 1,
      pageSize: 15,
    },
  };
}
