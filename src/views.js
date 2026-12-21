import { THEME_FIELDS, isHexColor } from './theme.js';
import { BG_IMAGE_FIELDS, isSafeImagePath } from './bgimages.js';
import { heroUrl } from './api.js';
import { layoutForView, blocksForEdit } from './inline.js';
import { isVideoAttachment } from './video.js';
import {
  authorLabel,
  boardHash,
  canBrowse,
  emailToLoginId,
  esc,
  formatBytes,
  formatDate,
  formatDateTime,
  displayNickname,
  displayRealName,
  readAdminDisplay,
  showsAsAdmin,
  roleLabel,
  visibilityLabel,
  youtubeEmbed,
} from './util.js';

function badge(type) {
  if (type === 'global') return '<span class="badge">전체공지</span>';
  if (type === 'board') return '<span class="badge brass">공지</span>';
  return '';
}

function icons(post) {
  const image = post.images?.length ? '<span class="pico" title="이미지">🖼</span>' : '';
  const hasVideoFile = (post.files || []).some((file) => isVideoAttachment(file));
  const video = post.youtube_url || hasVideoFile ? '<span class="pico" title="동영상">🎬</span>' : '';
  const file = (post.files || []).some((row) => !isVideoAttachment(row)) ? '<span class="pico" title="첨부 파일">📎</span>' : '';
  return image || video || file ? `<span class="picos">${image}${video}${file}</span>` : '';
}

function categoryMark(post) {
  return post.category?.name ? `<span class="pcat">[${esc(post.category.name)}]</span> ` : '';
}

function titleBits(post) {
  return `${badge(post.notice_type)}${categoryMark(post)}${esc(post.title)}${icons(post)}`;
}

function pager(route, total, pageSize) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return '';
  const page = Math.min(route.page, pages);
  const start = Math.max(1, page - 2);
  const end = Math.min(pages, start + 4);
  const buttons = [];
  for (let i = start; i <= end; i += 1) {
    buttons.push(
      `<a class="page-btn ${i === page ? 'on' : ''}" href="${boardHash(route.boardId, i, route.categoryId)}" ${i === page ? 'aria-current="page"' : ''}>${i}</a>`,
    );
  }
  return `
    <nav class="pager" aria-label="페이지">
      <a class="page-btn ${page <= 1 ? 'off' : ''}" href="${boardHash(route.boardId, Math.max(1, page - 1), route.categoryId)}">이전</a>
      ${buttons.join('')}
      <a class="page-btn ${page >= pages ? 'off' : ''}" href="${boardHash(route.boardId, Math.min(pages, page + 1), route.categoryId)}">다음</a>
    </nav>
  `;
}

function postTable(posts) {
  if (!posts.length) return '';
  const rows = posts
    .map(
      (post) => `
      <tr class="${post.notice_type ? 'is-notice' : ''}">
        <td class="title-cell"><a href="#/post/${esc(post.id)}">${titleBits(post)}</a></td>
        <td class="date">${formatDate(post.created_at)}</td>
        <td>${esc(authorLabel(post.author))}</td>
        <td class="num">${Number(post.view_count || 0).toLocaleString('ko-KR')}</td>
      </tr>`,
    )
    .join('');
  return `
    <table class="plist">
      <thead>
        <tr>
          <th>제목</th>
          <th>작성일</th>
          <th>작성자</th>
          <th class="num">조회</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function postMobile(posts) {
  if (!posts.length) return '';
  const rows = posts
    .map(
      (post) => `
      <li class="${post.notice_type ? 'is-notice' : ''}">
        <a href="#/post/${esc(post.id)}">
          <span class="mtitle">${titleBits(post)}</span>
          <span class="mmeta">${formatDate(post.created_at)} · ${esc(authorLabel(post.author))} · 조회 ${Number(post.view_count || 0).toLocaleString('ko-KR')}</span>
        </a>
      </li>`,
    )
    .join('');
  return `<ul class="plist-m">${rows}</ul>`;
}

function lists(posts) {
  return `${postMobile(posts)}${postTable(posts)}`;
}

function userBox(profile) {
  if (!profile) {
    return `
      <a class="btn block" href="#/login">로그인</a>
      <a class="btn ghost block" href="#/signup">가입하기</a>
    `;
  }
  return `
    <p class="who"><strong>${esc(displayNickname(profile) || profile.nickname)}</strong><span>${esc(roleLabel(profile))}</span></p>
    <p class="who-name">${esc(authorLabel(profile))}</p>
    <div class="side-actions">
      <a href="#/me">내 정보</a>
      <button type="button" data-action="logout">로그아웃</button>
    </div>
  `;
}

function tabs(profile, route) {
  const items = [{ href: '#/', id: 'home', label: '대문' }];
  if (!profile) {
    items.push({ href: '#/login', id: 'login', label: '로그인' }, { href: '#/signup', id: 'signup', label: '가입' });
  } else if (!canBrowse(profile)) {
    items.push({ href: '#/me', id: 'me', label: '내 정보' });
  } else {
    items.push(
      { href: '#/boards', id: 'boards', label: '게시판' },
      { href: '#/write', id: 'write', label: '글쓰기' },
      { href: '#/me', id: 'me', label: '내 정보' },
    );
  }
  const active = route.name === 'board' ? 'boards' : route.name === 'edit' ? 'write' : route.name;
  return items
    .map(
      (item) =>
        `<a href="${item.href}" class="${active === item.id ? 'on' : ''}" ${active === item.id ? 'aria-current="page"' : ''}><span>${item.label}</span></a>`,
    )
    .join('');
}

export function renderApp(state) {
  const title = state.settings?.title || '경훈의 서재';
  const browse = canBrowse(state.profile);
  const boards = browse ? state.boards || [] : [];
  const boardLinks = boards
    .map((board) => {
      const on = state.route.name === 'board' && state.route.boardId === board.id;
      const tag =
        state.profile?.role === 'admin'
          ? `<small>${esc(visibilityLabel(board.visibility))}</small>`
          : '';
      return `<a class="nav-link ${on ? 'active' : ''}" href="#/board/${esc(board.id)}" ${on ? 'aria-current="page"' : ''}><span>${esc(board.name)}</span>${tag}</a>`;
    })
    .join('');
  return `
    <a class="skip" href="#view">본문으로</a>
    <div class="backdrop" data-action="drawer-close"></div>
    <aside class="sidebar">
      <div class="side-top">
        <a class="brand" href="#/">
          <span class="seal" aria-hidden="true">경</span>
          <span class="brand-text"><strong>${esc(title)}</strong><small>members only</small></span>
        </a>
        <button type="button" class="icon-btn close-drawer" data-action="drawer-close">닫기</button>
      </div>
      <nav class="side-nav" aria-label="메뉴">
        <a class="nav-link ${state.route.name === 'home' ? 'active' : ''}" href="#/">대문</a>
        ${
          browse
            ? `<p class="nav-label">게시판</p>${boardLinks || '<p class="nav-empty">아직 게시판이 없습니다</p>'}`
            : ''
        }
        ${
          state.profile?.role === 'admin'
            ? `<p class="nav-label">관리</p><a class="nav-link ${state.route.name === 'admin' ? 'active' : ''}" href="#/admin/members"><span>관리 화면</span>${state.pendingCount > 0 ? `<span class="nav-badge" aria-label="승인 대기 ${state.pendingCount}명">${state.pendingCount}</span>` : ''}</a>`
            : ''
        }
      </nav>
      <div class="side-user">${userBox(state.profile)}</div>
    </aside>
    <div class="content">
      <header class="mhead">
        <button type="button" class="icon-btn" data-action="drawer-open" aria-label="메뉴 열기"><span class="burger"></span></button>
        <a class="mbrand" href="#/">${esc(title)}</a>
        ${
          state.profile
            ? `<a class="mme" href="#/me">${esc(displayNickname(state.profile) || state.profile.nickname)}</a>`
            : `<a class="mme" href="#/login">로그인</a>`
        }
      </header>
      ${
        state.configured
          ? ''
          : '<p class="banner">public/config.js에 Supabase 주소와 anon 키를 넣어야 연결됩니다. 순서는 SETUP_KO.md에 있습니다.</p>'
      }
      ${state.preview ? '<p class="banner preview-note">화면 미리보기입니다. 샘플 데이터이며 서버와 연결되어 있지 않습니다.</p>' : ''}
      <div class="sheet"><main id="view" tabindex="-1">${renderView(state)}</main></div>
    </div>
    <nav class="tabbar" aria-label="바로가기">${tabs(state.profile, state.route)}</nav>
    <div class="toast" ${state.toast ? '' : 'hidden'}>${esc(state.toast)}</div>
  `;
}

function homeView(state) {
  const settings = state.settings;
  const title = settings?.title || '경훈의 서재';
  const welcome =
    settings?.welcome_text ||
    (state.configured
      ? '대문을 불러오지 못했습니다.'
      : 'Supabase를 연결하면 이 글과 사진을 관리 화면에서 바꿀 수 있습니다.');
  const src = settings?.hero_image_path ? state.heroSrc || '/default-hero.svg' : '/default-hero.svg';
  let note = '';
  const pending = Number(state.pendingCount) || 0;
  if (state.profile?.role === 'admin' && pending > 0) {
    note = `<a class="banner pending-note" href="#/admin/members"><strong>가입 승인 대기 ${pending}명</strong><span>눌러서 승인하기 →</span></a>`;
  } else if (state.profile?.role === 'pending') {
    note = '<p class="banner">가입은 되었습니다. 관리자가 승인한 뒤에 게시판이 열립니다.</p>';
  } else if (state.profile?.role === 'rejected') {
    note = '<p class="banner bad">가입이 거절되었습니다. 관리자에게 문의해 주세요.</p>';
  }
  const actions = !state.profile
    ? `<div class="home-actions"><a class="btn" href="#/login">로그인</a><a class="btn ghost" href="#/signup">가입하기</a></div>`
    : canBrowse(state.profile)
      ? `<p class="hello">${esc(displayNickname(state.profile) || state.profile.nickname)} 님, 어서 오세요.</p><a class="btn" href="#/boards">게시판으로</a>`
      : '';
  return `
    <article class="home">
      <img class="hero" src="${esc(src)}" alt="" onerror="this.onerror=null;this.src='/default-hero.svg'">
      <h1>${esc(title)}</h1>
      ${note}
      <div class="welcome">${esc(welcome)}</div>
      ${actions}
    </article>
  `;
}

function authView(mode) {
  const login = mode === 'login';
  return `
    <section class="auth-card">
      <h1>${login ? '로그인' : '회원가입'}</h1>
      <p class="lead">${
        login
          ? '가입할 때 적은 아이디와 비밀번호를 입력하세요.'
          : '아이디는 가입 후 바꿀 수 없습니다. 이메일 또는 영문 아이디를 정하세요.'
      }</p>
      <form data-form="${login ? 'login' : 'signup'}">
        <label>로그인 아이디
          <input name="login" autocomplete="username" required maxlength="80" placeholder="이메일 또는 영문 아이디">
        </label>
        ${
          login
            ? ''
            : `<p class="hint">영문 아이디는 3~30자입니다. 이메일이 아니면 확인 메일이 가지 않습니다.</p>`
        }
        <label>비밀번호
          <input name="password" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" required minlength="8">
        </label>
        ${
          login
            ? ''
            : `
          <label>비밀번호 확인
            <input name="password2" type="password" autocomplete="new-password" required minlength="8">
          </label>
          <label>닉네임
            <input name="nickname" data-nick-check maxlength="12" required placeholder="2~12자, 중복 불가">
          </label>
          <p class="nick-status" data-nick-status></p>
          <label>이름
            <input name="real_name" maxlength="30" required autocomplete="name">
          </label>
        `
        }
        <button class="btn" type="submit">${login ? '로그인' : '가입하기'}</button>
      </form>
      <p class="switch">${
        login
          ? '계정이 없으면 <a href="#/signup">가입</a>'
          : '이미 계정이 있으면 <a href="#/login">로그인</a>'
      }</p>
    </section>
  `;
}

function boardsView(state) {
  const boards = state.boards || [];
  if (!boards.length) {
    return `<h1>게시판</h1><p class="empty">아직 게시판이 없습니다.</p>`;
  }
  return `
    <h1>게시판</h1>
    <ul class="board-index">
      ${boards
        .map(
          (board) => `
          <li>
            <a href="#/board/${esc(board.id)}">
              <strong>${esc(board.name)}</strong>
              <span>${esc(board.description || '설명 없음')}</span>
            </a>
          </li>`,
        )
        .join('')}
    </ul>
  `;
}

function boardView(state) {
  const data = state.pageData || {};
  if (data.missing) return '<p class="empty">게시판을 찾을 수 없습니다.</p>';
  const board = data.board;
  const chips = [{ id: '', name: '전체' }, ...(board.categories || [])];
  const rows = [...(data.globalNotices || []), ...(data.boardNotices || []), ...(data.posts || [])];
  const empty = !rows.length
    ? '<p class="empty">아직 글이 없습니다.</p>'
    : !(data.posts || []).length
      ? '<p class="empty">일반 글이 없습니다.</p>'
      : '';
  return `
    <header class="board-head">
      <div>
        <p class="crumb">게시판</p>
        <h1>${esc(board.name)}</h1>
        ${board.description ? `<p class="lead">${esc(board.description)}</p>` : ''}
      </div>
      <a class="btn" href="#/write/${esc(board.id)}">글쓰기</a>
    </header>
    <div class="chips" role="tablist" aria-label="분류">
      ${chips
        .map((chip) => {
          const on = (state.route.categoryId || '') === chip.id;
          return `<a class="chip ${on ? 'on' : ''}" href="${boardHash(board.id, 1, chip.id)}" ${on ? 'aria-current="true"' : ''}>${esc(chip.name)}</a>`;
        })
        .join('')}
    </div>
    ${lists(rows)}
    ${empty}
    ${pager(state.route, data.total || 0, data.pageSize || 15)}
  `;
}

function daysLeft(expiresAt) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

function attachmentList(allFiles) {
  const files = (allFiles || []).filter((file) => !isVideoAttachment(file));
  if (!files.length) return '';
  return `
    <section class="attachments">
      <h2>첨부 파일 ${files.length}</h2>
      <ul class="file-list">
        ${files
          .map((file) => {
            const size = formatBytes(file.size_bytes);
            if (file.expired) {
              return `<li class="expired"><span class="fname">📎 ${esc(file.file_name)}</span><span class="fsize">${size} · 기간이 지나 삭제된 파일</span></li>`;
            }
            const note = file.expires_at ? ` · ${daysLeft(file.expires_at)}일 후 삭제` : '';
            const link = file.url
              ? `<a class="btn ghost" href="${esc(file.url)}" download="${esc(file.file_name)}" rel="noopener">다운로드</a>`
              : '<span class="fsize">받을 수 없음</span>';
            return `<li><span class="fname">📎 ${esc(file.file_name)}</span><span class="fsize">${size}${note}</span>${link}</li>`;
          })
          .join('')}
      </ul>
    </section>`;
}

// 동영상: 처음에는 첫 장면(썸네일)과 재생 단추만 보이고, 누르면 그 자리에서 소리 없이 재생합니다.
function videoPlayer(video) {
  if (!video) return '';
  const name = esc(video.file_name || '동영상');
  if (video.expired) {
    return `<div class="post-video expired"><p>🎬 ${name} · 기간이 지나 삭제된 영상</p></div>`;
  }
  if (!video.url) {
    return `<div class="post-video expired"><p>🎬 ${name} · 영상을 불러올 수 없습니다</p></div>`;
  }
  const src = `${esc(video.url)}#t=0.1`;
  return `<div class="post-video" data-video>
      <video class="post-video-el" src="${src}" preload="metadata" muted playsinline webkit-playsinline controlslist="nodownload"></video>
      <button type="button" class="post-video-play" data-action="play-video" aria-label="영상 재생 (소리 꺼짐으로 시작)"><span aria-hidden="true">▶</span></button>
    </div>`;
}

function postView(state) {
  const data = state.pageData || {};
  if (data.missing) return '<p class="empty">글을 찾을 수 없습니다.</p>';
  const post = data.post;
  const mine = state.profile && (state.profile.role === 'admin' || state.profile.id === post.author_id);
  const embed = youtubeEmbed(post.youtube_url);
  const photoTag = (image) => (image.url ? `<img class="post-photo" src="${esc(image.url)}" alt="">` : '');
  const postVideos = (post.files || []).filter((file) => isVideoAttachment(file));
  const layout = layoutForView(post.body || '', post.images || [], postVideos);
  const images = layout.top.map(photoTag).join('');
  const bottomVideos = (layout.bottomVideos || []).map((video) => videoPlayer(video)).join('');
  // 본문 속 사진 표시([[img:...]])가 있으면 글과 사진을 적힌 순서대로 섞어서 보여 줍니다.
  const bodyHtml = layout.inline
    ? `<div class="post-flow">${layout.flow
        .map((seg) =>
          seg.type === 'image'
            ? photoTag(seg.image)
            : seg.type === 'video'
              ? videoPlayer(seg.video)
              : seg.text.trim()
                ? `<div class="body flow-text">${esc(seg.text)}</div>`
                : '',
        )
        .join('')}</div>`
    : `<div class="body">${esc(post.body || '')}</div>`;
  const comments = data.comments || [];
  const boardHref = `#/board/${post.board_id || post.board?.id || ''}`;
  const backHref = state.backHash && state.backHash !== '#' ? state.backHash : boardHref;
  return `
    <article class="post">
      <p class="crumb"><a href="${esc(backHref)}">← 목록</a> · <a href="#/board/${esc(post.board_id || post.board?.id || '')}">${esc(post.board?.name || '목록')}</a></p>
      <h1>${badge(post.notice_type)}${esc(post.title)}</h1>
      <p class="post-meta">${esc(authorLabel(post.author))} · ${formatDateTime(post.created_at)} · 조회 ${Number(post.view_count || 0).toLocaleString('ko-KR')}</p>
      ${
        mine
          ? `<div class="row-actions">
              <a class="btn ghost" href="#/edit/${esc(post.id)}">수정</a>
              <button type="button" class="btn ghost danger" data-action="delete-post" data-id="${esc(post.id)}" data-board="${esc(post.board_id)}">삭제</button>
            </div>`
          : ''
      }
      ${images ? `<div class="photos">${images}</div>` : ''}
      ${
        embed
          ? `<div class="video"><iframe src="${embed}" title="유튜브 영상" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
          : ''
      }
      ${bodyHtml}
      ${bottomVideos ? `<div class="post-videos">${bottomVideos}</div>` : ''}
      ${attachmentList(post.files)}
    </article>
    <section class="comments">
      <h2>댓글 ${comments.length}</h2>
      ${
        comments.length
          ? comments
              .map((comment) => {
                const own = state.profile && (state.profile.role === 'admin' || state.profile.id === comment.author_id);
                return `
                <article class="comment" data-comment="${esc(comment.id)}">
                  <header>
                    <strong>${esc(displayNickname(comment.author) || '알 수 없음')}</strong>
                    <time>${formatDateTime(comment.created_at)}</time>
                  </header>
                  <div class="body">${esc(comment.body)}</div>
                  ${
                    own
                      ? `<div class="row-actions">
                          <button type="button" class="text-btn" data-action="toggle-comment" data-id="${esc(comment.id)}">수정</button>
                          <button type="button" class="text-btn danger" data-action="delete-comment" data-id="${esc(comment.id)}">삭제</button>
                        </div>
                        <form class="comment-edit" data-form="comment-edit" data-id="${esc(comment.id)}" hidden>
                          <textarea name="body" maxlength="2000" required>${esc(comment.body)}</textarea>
                          <button class="btn" type="submit">저장</button>
                        </form>`
                      : ''
                  }
                </article>`;
              })
              .join('')
          : '<p class="empty">아직 댓글이 없습니다.</p>'
      }
      <form data-form="comment" data-post="${esc(post.id)}">
        <label>댓글
          <textarea name="body" maxlength="2000" required placeholder="닉네임으로 표시됩니다"></textarea>
        </label>
        <button class="btn" type="submit">등록</button>
      </form>
    </section>
    <div class="row-actions back-row">
      <a class="btn ghost block" href="${esc(backHref)}">← 목록으로</a>
    </div>
  `;
}

function editorView(state) {
  const data = state.pageData || {};
  if (data.missing) return '<p class="empty">글을 찾을 수 없습니다.</p>';
  const post = data.post;
  const boards = state.boards || [];
  if (!boards.length) {
    return `<h1>글쓰기</h1><p class="empty">게시판이 없습니다.${
      state.profile?.role === 'admin' ? ' <a href="#/admin/boards">게시판을 만들어 주세요.</a>' : ''
    }</p>`;
  }
  const boardId = post?.board_id || state.route.boardId || boards[0].id;
  const board = boards.find((item) => item.id === boardId) || boards[0];
  const categories = board.categories || [];
  return `
    <h1>${post ? '글 수정' : '글쓰기'}</h1>
    <form id="editor-form" data-form="editor" data-id="${post ? esc(post.id) : ''}">
      <label>게시판
        <select name="board_id">
          ${boards
            .map(
              (item) =>
                `<option value="${esc(item.id)}" ${item.id === board.id ? 'selected' : ''}>${esc(item.name)}</option>`,
            )
            .join('')}
        </select>
      </label>
      <label>분류
        <select name="category_id">
          <option value="">분류 없음</option>
          ${categories
            .map(
              (item) =>
                `<option value="${esc(item.id)}" ${post?.category_id === item.id ? 'selected' : ''}>${esc(item.name)}</option>`,
            )
            .join('')}
        </select>
      </label>
      <label>제목
        <input name="title" required maxlength="120" value="${esc(post?.title || '')}">
      </label>
      <div class="body-field">
        <span class="field-label" id="body-label">내용</span>
        <div class="body-editor" id="body-editor" role="group" aria-labelledby="body-label">${editorBlocks(state, post)}</div>
        <p class="hint">글 칸을 누른 뒤 <strong>사진 추가</strong>나 <strong>동영상 추가</strong>를 누르면 커서 자리에 사진·동영상이 들어갑니다. 사진·영상 사이사이에 글을 쓸 수 있고, 아래 <strong>빼기</strong>로 지웁니다.</p>
      </div>
      <label>유튜브 주소
        <input name="youtube" value="${esc(post?.youtube_url || '')}" placeholder="https://www.youtube.com/watch?v=...">
      </label>
      ${
        state.profile?.role === 'admin'
          ? `<label>공지
              <select name="notice_type">
                <option value="" ${!post?.notice_type ? 'selected' : ''}>일반 글</option>
                <option value="board" ${post?.notice_type === 'board' ? 'selected' : ''}>게시판 공지</option>
                <option value="global" ${post?.notice_type === 'global' ? 'selected' : ''}>전체 공지</option>
              </select>
            </label>`
          : ''
      }
      <div class="uploads">
        <p class="hint">사진은 올리기 전에 가로·세로 1600px 이하로 줄입니다. 한 글에 8장까지.</p>
        <label class="file-btn">사진 추가
          <input id="image-input" type="file" accept="image/*" multiple>
        </label>
        <label class="file-btn">동영상 추가
          <input id="video-input" type="file" accept="video/*,.mp4,.m4v,.webm,.mov,.3gp" multiple>
        </label>
        <p class="hint">동영상은 MP4·WEBM·MOV, 파일당 최대 50MB까지. 10MB 넘는 동영상은 올린 뒤 30일이 지나면 자동으로 지워집니다. 글에서 영상을 누르면 소리 없이 재생됩니다.</p>
        <div class="upload-progress" id="upload-progress" hidden><div class="upload-progress-bar"></div><span class="upload-progress-text"></span></div>
      </div>
      <div class="uploads file-uploads">
        ${
          (state.editor?.existingFiles || []).some((file) => !isVideoAttachment(file))
            ? `<ul class="file-list edit" id="old-files">
                ${(state.editor.existingFiles || [])
                  .filter((file) => !isVideoAttachment(file))
                  .map((file) => {
                    const gone = state.editor.removedFiles?.has(file.id);
                    return `<li class="${gone ? 'removed' : ''}"><span class="fname">📎 ${esc(file.file_name)}</span><span class="fsize">${formatBytes(file.size_bytes)}</span><button type="button" data-action="drop-file-existing" data-id="${esc(file.id)}">${gone ? '되돌리기' : '✕'}</button></li>`;
                  })
                  .join('')}
              </ul>`
            : ''
        }
        <ul class="file-list edit" id="new-files">
          ${(state.editor?.newFiles || [])
            .map(
              (file, index) =>
                `<li><span class="fname">📎 ${esc(file.name)}</span><span class="fsize">${formatBytes(file.size)}${file.size > 10 * 1024 * 1024 ? ' · 30일 뒤 삭제' : ''}</span><button type="button" data-action="drop-file-new" data-index="${index}">✕</button></li>`,
            )
            .join('')}
        </ul>
        <label class="file-btn">파일 첨부
          <input id="file-input" type="file" multiple>
        </label>
        <p class="hint">파일당 최대 50MB · 10MB 넘는 파일은 30일 뒤 자동 삭제 · 한 글에 5개까지</p>
      </div>
      <div class="form-actions">
        <button class="btn" type="submit">${post ? '저장' : '등록'}</button>
        <a class="btn ghost" href="${post ? `#/post/${esc(post.id)}` : `#/board/${esc(board.id)}`}">취소</a>
      </div>
    </form>
  `;
}

function editorBlocks(state, post) {
  const blocks = state.editor?.blocks || blocksForEdit(post?.body || '', state.editor?.existing || []);
  return blocks
    .map((block, index) => {
      if (block.type === 'text') {
        return `<textarea class="body-part" data-block="${index}" rows="2" maxlength="20000" aria-label="내용" placeholder="${index === 0 ? '내용을 입력하세요' : '여기에 글을 쓸 수 있어요'}">${esc(block.text || '')}</textarea>`;
      }
      if (block.type === 'video') {
        const gone = block.kind === 'existing' && state.editor?.removedFiles?.has(block.id);
        const media = block.expired
          ? '<p class="hint">🎬 기간이 지나 삭제된 영상</p>'
          : block.url
            ? `<video class="inline-video-el" src="${esc(block.url)}#t=0.1" preload="metadata" muted playsinline webkit-playsinline controls></video>`
            : '<p class="hint">🎬 동영상</p>';
        return `<figure class="inline-photo inline-video ${gone ? 'removed' : ''}" data-block="${index}" data-key="${esc(block.key)}">
        ${media}
        <figcaption class="hint">🎬 ${esc(block.file_name || '동영상')}${block.size ? ` · ${formatBytes(block.size)}` : ''}${block.size > 10 * 1024 * 1024 ? ' · 30일 뒤 삭제' : ''}</figcaption>
        <button type="button" class="inline-remove" data-action="drop-inline" data-key="${esc(block.key)}">${gone ? '되돌리기' : '✕ 동영상 빼기'}</button>
      </figure>`;
      }
      return `<figure class="inline-photo" data-block="${index}" data-key="${esc(block.key)}">
        <img src="${esc(block.url || '/default-hero.svg')}" alt="">
        <button type="button" class="inline-remove" data-action="drop-inline" data-key="${esc(block.key)}">✕ 사진 빼기</button>
      </figure>`;
    })
    .join('');
}

function accountView(state) {
  const profile = state.profile;
  if (!profile) return '<p class="empty">로그인이 필요합니다.</p>';
  const browse = canBrowse(profile);
  return `
    <h1>내 정보</h1>
    <dl class="facts">
      <div><dt>아이디</dt><dd>${esc(emailToLoginId(profile.login_id || profile.email || ''))}</dd></div>
      <div><dt>이름</dt><dd>${esc(displayRealName(profile))}</dd></div>
      <div><dt>상태</dt><dd>${esc(roleLabel(profile))}</dd></div>
    </dl>
    <p class="hint">로그인 아이디와 이름은 바꿀 수 없습니다.</p>
    ${
      profile.role === 'pending'
        ? '<p class="banner">승인 대기 중입니다. 비밀번호는 미리 바꿔 둘 수 있습니다.</p>'
        : ''
    }
    ${
      profile.role === 'rejected'
        ? '<p class="banner bad">가입이 거절되었습니다.</p>'
        : ''
    }
    ${
      browse
        ? `<form data-form="account-nick">
            <label>닉네임
              <input name="nickname" value="${esc(profile.nickname)}" maxlength="12" required data-nick-check>
            </label>
            <p class="nick-status" data-nick-status></p>
            <button class="btn" type="submit">닉네임 저장</button>
          </form>`
        : ''
    }
    <form data-form="account-password">
      <label>새 비밀번호
        <input name="password" type="password" minlength="8" required autocomplete="new-password">
      </label>
      <label>새 비밀번호 확인
        <input name="password2" type="password" minlength="8" required autocomplete="new-password">
      </label>
      <button class="btn" type="submit">비밀번호 변경</button>
    </form>
    ${profile.role === 'admin' ? '<p><a class="btn ghost" href="#/admin/members">관리 화면</a></p>' : ''}
    <button type="button" class="btn ghost" data-action="logout">로그아웃</button>
  `;
}

function meter(label, used, limit) {
  const ratio = limit > 0 ? used / limit : 0;
  const width = Math.min(100, Math.round(ratio * 100));
  const shown = (Math.round(ratio * 1000) / 10).toLocaleString('ko-KR');
  const warn = ratio >= 0.8;
  return `
    <div class="meter ${warn ? 'warn' : ''}">
      <div class="meter-top">
        <span>${esc(label)}</span>
        <strong>${formatBytes(used)} / ${formatBytes(limit)} · ${shown}%</strong>
      </div>
      <div class="meter-track" role="meter" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${width}">
        <div class="meter-fill" style="width:${width}%"></div>
      </div>
      ${warn ? '<p class="hint warn-text">80%를 넘었습니다.</p>' : ''}
    </div>
  `;
}

function memberCard(member, selfId) {
  const login = emailToLoginId(member.login_id);
  const waiting = member.role === 'pending' || member.role === 'rejected';
  const removable = member.role !== 'admin' && member.id !== selfId;
  return `
    <article class="mcard">
      <div>
        <strong>${esc(showsAsAdmin(member) ? authorLabel(member) : `${member.nickname}(${member.real_name})`)}</strong>
        <span class="badge ${member.role === 'pending' ? '' : member.role === 'admin' ? 'brass' : 'quiet'}">${esc(roleLabel(member, { role: 'admin' }))}</span>
        <p class="meta">${esc(login)} · ${formatDate(member.created_at)}</p>
      </div>
      <div class="mcard-forms">
        ${
          waiting
            ? `<form data-form="approve" data-id="${esc(member.id)}">
                <select name="group" aria-label="그룹">
                  <option value="A">A조</option>
                  <option value="B">B조</option>
                </select>
                <button class="btn" type="submit">승인</button>
              </form>`
            : ''
        }
        ${
          member.role === 'member'
            ? `<form data-form="save-group" data-id="${esc(member.id)}">
                <select name="group" aria-label="그룹">
                  <option value="A" ${member.group_code === 'A' ? 'selected' : ''}>A조</option>
                  <option value="B" ${member.group_code === 'B' ? 'selected' : ''}>B조</option>
                </select>
                <button class="btn ghost" type="submit">그룹 저장</button>
              </form>`
            : ''
        }
        ${
          member.role !== 'admin'
            ? `<form data-form="member-nick" data-id="${esc(member.id)}">
                <input name="nickname" value="${esc(member.nickname)}" maxlength="12" aria-label="닉네임" required>
                <button class="btn ghost" type="submit">닉네임 저장</button>
              </form>`
            : ''
        }
      </div>
      <div class="row-actions">
        ${
          member.role === 'pending'
            ? `<button type="button" class="btn ghost" data-action="reject" data-id="${esc(member.id)}">거절</button>`
            : ''
        }
        ${
          removable
            ? `<button type="button" class="btn ghost danger" data-action="remove-member" data-id="${esc(member.id)}" data-name="${esc(member.nickname)}">삭제</button>`
            : ''
        }
      </div>
    </article>
  `;
}

function adminMembers(state) {
  const members = state.pageData?.members || [];
  const pending = members.filter((member) => member.role === 'pending' || member.role === 'rejected');
  const rest = members.filter((member) => member.role === 'member' || member.role === 'admin');
  return `
    ${adminNav('members')}
    <h1>회원</h1>
    <h2>승인 대기 · 거절 ${pending.length}</h2>
    <div class="mcards">${pending.length ? pending.map((member) => memberCard(member, state.profile.id)).join('') : '<p class="empty">대기 중인 회원이 없습니다.</p>'}</div>
    <h2>회원 ${rest.length}</h2>
    <div class="mcards">${rest.map((member) => memberCard(member, state.profile.id)).join('')}</div>
  `;
}

function visibilityOptions(current) {
  return ['admin', 'A', 'B', 'AB']
    .map((value) => `<option value="${value}" ${value === current ? 'selected' : ''}>${visibilityLabel(value)}</option>`)
    .join('');
}

function adminBoards(state) {
  const boards = state.boards || [];
  return `
    ${adminNav('boards')}
    <h1>게시판</h1>
    <div class="stack">
      ${boards
        .map(
          (board, index) => `
          <section class="panel">
            <form data-form="save-board" data-id="${esc(board.id)}">
              <div class="panel-grid">
                <label>이름<input name="name" required maxlength="40" value="${esc(board.name)}"></label>
                <label>보이는 사람
                  <select name="visibility">${visibilityOptions(board.visibility)}</select>
                </label>
                <label class="wide">설명<input name="description" maxlength="200" value="${esc(board.description || '')}"></label>
              </div>
              <div class="row-actions">
                <button class="btn" type="submit">저장</button>
                <button class="btn ghost" type="button" data-action="move-board" data-id="${esc(board.id)}" data-dir="-1" ${index === 0 ? 'disabled' : ''}>위로</button>
                <button class="btn ghost" type="button" data-action="move-board" data-id="${esc(board.id)}" data-dir="1" ${index === boards.length - 1 ? 'disabled' : ''}>아래로</button>
                <button class="btn ghost danger" type="button" data-action="delete-board" data-id="${esc(board.id)}" data-name="${esc(board.name)}">삭제</button>
              </div>
            </form>
            <div class="cats">
              ${(board.categories || [])
                .map(
                  (category, catIndex) => `
                  <div class="cat-row">
                    <form data-form="save-category" data-id="${esc(category.id)}">
                      <input name="name" value="${esc(category.name)}" maxlength="30" required aria-label="분류 이름">
                      <button class="btn ghost" type="submit">저장</button>
                    </form>
                    <button type="button" class="text-btn" data-action="move-category" data-board="${esc(board.id)}" data-id="${esc(category.id)}" data-dir="-1" ${catIndex === 0 ? 'disabled' : ''}>위</button>
                    <button type="button" class="text-btn" data-action="move-category" data-board="${esc(board.id)}" data-id="${esc(category.id)}" data-dir="1" ${catIndex === board.categories.length - 1 ? 'disabled' : ''}>아래</button>
                    <button type="button" class="text-btn danger" data-action="delete-category" data-id="${esc(category.id)}">삭제</button>
                  </div>`,
                )
                .join('')}
              <form data-form="create-category" data-board="${esc(board.id)}" class="cat-add">
                <input name="name" maxlength="30" placeholder="새 분류" aria-label="새 분류">
                <button class="btn ghost" type="submit">분류 추가</button>
              </form>
            </div>
          </section>`,
        )
        .join('')}
    </div>
    <section class="panel">
      <h2>새 게시판</h2>
      <form data-form="create-board">
        <label>이름<input name="name" required maxlength="40"></label>
        <label>설명<input name="description" maxlength="200"></label>
        <label>보이는 사람
          <select name="visibility">
            <option value="AB">A·B</option>
            <option value="A">A조</option>
            <option value="B">B조</option>
            <option value="admin">나만 보기</option>
          </select>
        </label>
        <button class="btn" type="submit">게시판 만들기</button>
      </form>
    </section>
  `;
}

function bgImageRow(field, saved) {
  const path = isSafeImagePath(saved[field.key]) ? saved[field.key] : '';
  return `
    <div class="bg-row">
      <div class="bg-preview ${path ? '' : 'empty'}" ${path ? `style="background-image:url('${esc(heroUrl(path))}')"` : ''}>${path ? '' : '이미지 없음'}</div>
      <div class="bg-controls">
        <strong>${esc(field.label)}</strong>
        <p class="hint bg-hint">${esc(field.hint)}</p>
        <div class="row-actions">
          <label class="file-btn">${path ? '이미지 바꾸기' : '이미지 올리기'}
            <input type="file" accept="image/*" data-bg-image="${field.key}">
          </label>
          ${path ? `<button class="btn ghost danger" type="button" data-action="bg-image-delete" data-key="${field.key}">이미지 삭제</button>` : ''}
        </div>
      </div>
    </div>`;
}

function themeForm(settings) {
  const saved = settings && settings.theme && typeof settings.theme === 'object' ? settings.theme : {};
  const rows = THEME_FIELDS.map((field) => {
    const value = isHexColor(saved[field.key]) ? String(saved[field.key]).toLowerCase() : field.fallback;
    return `
      <label class="theme-row">
        <span>${esc(field.label)}</span>
        <input type="color" name="${field.key}" value="${esc(value)}" data-theme-key="${field.key}">
        <output data-theme-value="${field.key}">${esc(value)}</output>
      </label>`;
  }).join('');
  return `
    <section class="panel theme-panel">
      <h2>색 설정</h2>
      <p class="hint">고르는 즉시 화면에 미리 보입니다. <strong>색 저장</strong>을 눌러야 모두에게 적용됩니다.</p>
      <form data-form="theme">
        <div class="theme-grid">${rows}</div>
        <div class="row-actions">
          <button class="btn" type="submit">색 저장</button>
          <button class="btn ghost" type="button" data-action="theme-reset">기본값으로</button>
        </div>
      </form>
      <h2>배경 이미지</h2>
      <p class="hint">고르면 바로 올라가서 모두에게 적용됩니다. 색은 이미지가 없을 때 보이는 기본 바탕입니다.</p>
      <div class="bg-list">${BG_IMAGE_FIELDS.map((field) => bgImageRow(field, saved)).join('')}</div>
    </section>
  `;
}

function adminDisplayForm(settings) {
  const opt = readAdminDisplay(settings?.theme);
  return `
    <section class="panel admin-display-panel">
      <h2>관리자 표시 이름</h2>
      <p class="hint">켜면 관리자가 쓴 글·댓글의 작성자와 관리자 본인의 닉네임·이름이 모든 회원에게 <strong>${esc(opt.name)}</strong>(으)로 보입니다. 저장된 닉네임·이름은 바뀌지 않고, 끄면 원래 닉네임·이름이 다시 보입니다.</p>
      <form data-form="admin-display">
        <label class="check-row"><input type="checkbox" name="adminAsAdmin" ${opt.enabled ? 'checked' : ''}> 관리자로 표시</label>
        <label>표시 이름
          <input name="adminDisplayName" maxlength="20" value="${esc(opt.name)}" placeholder="관리자">
        </label>
        <div class="row-actions"><button class="btn" type="submit">표시 설정 저장</button></div>
      </form>
    </section>
  `;
}

function adminDoor(state) {
  const settings = state.settings || {};
  const src = settings.hero_image_path ? state.heroSrc || '/default-hero.svg' : '/default-hero.svg';
  return `
    ${adminNav('door')}
    <h1>대문</h1>
    <form data-form="door">
      <label>제목<input name="title" required maxlength="40" value="${esc(settings.title || '')}"></label>
      <label>인사말
        <textarea name="welcome_text" rows="8" maxlength="4000">${esc(settings.welcome_text || '')}</textarea>
      </label>
      <img class="hero door-preview" src="${esc(src)}" alt="">
      <label class="file-btn">대문 사진 바꾸기
        <input name="hero" type="file" accept="image/*">
      </label>
      <p class="hint">이 사진만 로그인하지 않은 사람도 봅니다. 글에 올리는 사진은 비공개입니다.</p>
      <button class="btn" type="submit">대문 저장</button>
    </form>
    ${themeForm(settings)}
    ${adminDisplayForm(settings)}
  `;
}

function adminUsage(state) {
  const usage = state.pageData?.usage;
  if (!usage) return `${adminNav('usage')}<p class="empty">용량을 불러오지 못했습니다.</p>`;
  return `
    ${adminNav('usage')}
    <h1>용량</h1>
    <p class="lead">무료 한도입니다. 80%를 넘으면 막대가 주황으로 바뀝니다. 데이터베이스 용량에는 시스템 테이블도 포함됩니다.</p>
    ${meter('데이터베이스', Number(usage.database_bytes) || 0, Number(usage.database_limit) || 524288000)}
    ${meter('파일 저장소', Number(usage.storage_bytes) || 0, Number(usage.storage_limit) || 1073741824)}
    <p class="hint">영상은 유튜브 주소만 붙이고, 사진은 올리기 전에 자동으로 줄입니다.</p>
  `;
}

function adminNav(section) {
  const items = [
    ['members', '회원'],
    ['boards', '게시판'],
    ['door', '대문'],
    ['usage', '용량'],
    ['visits', '방문'],
  ];
  return `
    <nav class="admin-nav" aria-label="관리">
      ${items
        .map(
          ([id, label]) =>
            `<a href="#/admin/${id}" class="${section === id ? 'on' : ''}" ${section === id ? 'aria-current="page"' : ''}>${label}</a>`,
        )
        .join('')}
    </nav>
  `;
}

function kstDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function adminVisits(state) {
  const data = state.pageData || {};
  if (data.visitsMissing || !Array.isArray(data.visits)) {
    return `${adminNav('visits')}<h1>방문</h1><p class="banner">방문 통계를 쓰려면 데이터베이스 업데이트가 필요합니다.</p>`;
  }
  const today = kstDay();
  const byUser = new Map();
  let todayVisits = 0;
  const todayUsers = new Set();
  for (const row of data.visits) {
    const visits = Number(row.visits) || 0;
    const entry = byUser.get(row.user_id) || { profile: row.profile, today: 0, total: 0, last: null };
    entry.total += visits;
    if (row.day === today) {
      entry.today += visits;
      todayVisits += visits;
      if (visits > 0) todayUsers.add(row.user_id);
    }
    if (!entry.last || new Date(row.last_at) > new Date(entry.last)) entry.last = row.last_at;
    if (!entry.profile && row.profile) entry.profile = row.profile;
    byUser.set(row.user_id, entry);
  }
  const list = [...byUser.values()].sort(
    (a, b) => b.today - a.today || new Date(b.last || 0) - new Date(a.last || 0),
  );
  const rows = list
    .map(
      (entry) => `
      <tr>
        <td>${esc(entry.profile ? authorLabel(entry.profile) : '알 수 없음')}</td>
        <td class="num">${entry.today}</td>
        <td class="num">${entry.total}</td>
        <td class="vlast">${entry.last ? formatDateTime(entry.last) : '-'}</td>
      </tr>`,
    )
    .join('');
  return `
    ${adminNav('visits')}
    <h1>방문</h1>
    <p class="lead">오늘(${esc(today.replace(/-/g, '.'))}, 한국 시간) 기준입니다. 사이트를 새로 열거나 30분 넘게 쉬었다 돌아오면 방문 1회로 셉니다.</p>
    <div class="visit-summary">
      <div class="visit-stat"><span>오늘 방문한 회원</span><strong>${todayUsers.size}명</strong></div>
      <div class="visit-stat"><span>오늘 방문 횟수</span><strong>${todayVisits}회</strong></div>
    </div>
    ${
      list.length
        ? `<table class="vlist">
            <thead><tr><th>회원</th><th class="num">오늘</th><th class="num">누적</th><th>마지막 방문</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>`
        : '<p class="empty">아직 방문 기록이 없습니다.</p>'
    }
  `;
}

function adminView(state) {
  const section = state.route.adminSection || 'members';
  if (section === 'boards') return adminBoards(state);
  if (section === 'door') return adminDoor(state);
  if (section === 'usage') return adminUsage(state);
  if (section === 'visits') return adminVisits(state);
  return adminMembers(state);
}

export function renderView(state) {
  if (state.pageData?.error) return `<p class="banner bad">${esc(state.pageData.error)}</p>`;
  switch (state.route.name) {
    case 'home':
      return homeView(state);
    case 'login':
      return authView('login');
    case 'signup':
      return authView('signup');
    case 'boards':
      return boardsView(state);
    case 'board':
      return boardView(state);
    case 'post':
      return postView(state);
    case 'write':
    case 'edit':
      return editorView(state);
    case 'me':
      return accountView(state);
    case 'admin':
      return adminView(state);
    default:
      return '<p class="empty">페이지를 찾을 수 없습니다.</p>';
  }
}
