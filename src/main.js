import './styles.css';
import * as api from './api.js';
import { buildPreview } from './preview.js';
import {
  blankRoute,
  boardHash,
  canBrowse,
  canonicalYoutube,
  configured,
  esc,
  formatBytes,
  humanError,
  loginIdToEmail,
  parseRoute,
  setAdminDisplay,
} from './util.js';
import { compressImage } from './image.js';
import { renderApp } from './views.js';
import { THEME_FIELDS, applyTheme, applyBgImages, isHexColor, readThemeForm } from './theme.js';
import { BG_IMAGE_FIELDS, pickBgImages } from './bgimages.js';
import { blocksForEdit, joinSegments } from './inline.js';
import { VIDEO_MAX_BYTES, isVideoAttachment, isVideoUpload, videoContentType } from './video.js';

const state = {
  configured: false,
  preview: false,
  session: null,
  profile: null,
  boards: [],
  settings: null,
  heroSrc: '/default-hero.svg',
  route: blankRoute(),
  pageData: null,
  toast: '',
  drawer: false,
  pendingCount: 0,
  backHash: '',
  editor: { existing: [], removed: new Set(), files: [], blocks: null },
};

let appliedUserId;
let renderSeq = 0;
let toastTimer = 0;
let nickTimer = 0;

function showToast(message) {
  state.toast = message || '';
  const el = document.querySelector('.toast');
  if (el) {
    el.hidden = !state.toast;
    el.textContent = state.toast;
  }
  clearTimeout(toastTimer);
  if (state.toast) {
    toastTimer = setTimeout(() => {
      state.toast = '';
      const live = document.querySelector('.toast');
      if (live) live.hidden = true;
    }, 3800);
  }
}

function syncDrawer() {
  document.body.classList.toggle('drawer-open', state.drawer);
  document.body.classList.toggle('is-loading', state.loading);
  const sidebar = document.querySelector('.sidebar');
  if (!sidebar) return;
  const desktop = window.matchMedia('(min-width: 960px)').matches;
  if (desktop || state.drawer) {
    sidebar.removeAttribute('aria-hidden');
    sidebar.removeAttribute('inert');
  } else {
    sidebar.setAttribute('aria-hidden', 'true');
    sidebar.setAttribute('inert', '');
  }
}

// 동영상 첫 장면을 썸네일로 보이게 살짝 뒤로 감습니다.
function primeVideoThumbs() {
  document.querySelectorAll('video.post-video-el, video.inline-video-el').forEach((video) => {
    const show = () => {
      try {
        if (video.currentTime < 0.05 && Number.isFinite(video.duration) && video.duration > 0.2) video.currentTime = 0.1;
      } catch {
        // 일부 브라우저는 무시
      }
    };
    if (video.readyState >= 1) show();
    else video.addEventListener('loadedmetadata', show, { once: true });
  });
}

// 재생 단추를 누르면 그 자리에서 소리 꺼진 채로 재생하고, 조작 단추(소리 켜기 포함)를 보여 줍니다.
function playInlineVideo(button) {
  const box = button.closest('[data-video]');
  const video = box?.querySelector('video');
  if (!video) return;
  video.muted = true;
  video.defaultMuted = true;
  video.controls = true;
  video.setAttribute('playsinline', '');
  box.classList.add('is-playing');
  button.hidden = true;
  const started = video.play();
  if (started && typeof started.catch === 'function') {
    started.catch(() => {
      // 자동 재생이 막히면 조작 단추로 직접 누르게 둡니다.
    });
  }
  video.addEventListener(
    'error',
    () => {
      if (box.querySelector('.post-video-error')) return;
      const note = document.createElement('p');
      note.className = 'post-video-error';
      note.textContent = '이 브라우저는 이 영상을 바로 재생하지 못합니다. MP4(H.264) 형식으로 바꿔 올려 주세요.';
      box.append(note);
    },
    { once: true },
  );
}

function paint() {
  const title = state.settings?.title || '경훈의 서재';
  const page = state.route.name;
  document.title = page === 'home' ? title : `${title}`;
  document.getElementById('app').innerHTML = renderApp(state);
  syncDrawer();
  primeVideoThumbs();
}

function go(hash) {
  const next = hash.startsWith('#') ? hash : `#${hash}`;
  if (location.hash === next || (next === '#/' && (location.hash === '' || location.hash === '#'))) return false;
  location.hash = next;
  return true;
}

function resetEditor() {
  for (const file of state.editor.files) {
    if (file.previewUrl) URL.revokeObjectURL(file.previewUrl);
  }
  for (const block of state.editor.blocks || []) {
    if (block.type === 'video' && block.kind === 'new' && block.url) URL.revokeObjectURL(block.url);
  }
  state.editor = { existing: [], removed: new Set(), files: [], existingFiles: [], removedFiles: new Set(), newFiles: [], blocks: null };
  caret = null;
}

async function loadRoute(route) {
  if (route.name === 'home' || route.name === 'login' || route.name === 'signup' || route.name === 'me' || route.name === 'boards') {
    return null;
  }
  if (route.name === 'board') {
    const board = state.boards.find((item) => item.id === route.boardId);
    if (!board) return { missing: true };
    const page = await api.fetchBoardPage(board.id, route.page, 15, route.categoryId);
    await api.attachFileFlags([...(page.globalNotices || []), ...(page.boardNotices || []), ...(page.posts || [])]);
    return { board, ...page, pageSize: 15 };
  }
  if (route.name === 'post') {
    const post = await api.fetchPost(route.postId);
    if (!post) return { missing: true };
    let viewCount = post.view_count;
    try {
      viewCount = await api.incrementView(post.id);
    } catch (error) {
      console.error(error);
    }
    const [comments, images, files] = await Promise.all([
      api.fetchComments(post.id),
      api.signImages(post.images),
      api.fetchPostFiles(post.id).then((rows) => api.signFiles(rows)),
    ]);
    return { post: { ...post, view_count: viewCount, images, files }, comments };
  }
  if (route.name === 'write' || route.name === 'edit') {
    resetEditor();
    if (route.name === 'write') {
      state.editor.blocks = [{ type: 'text', text: '' }];
      return { post: null };
    }
    const post = await api.fetchPost(route.postId);
    if (!post) return { missing: true };
    if (state.profile.role !== 'admin' && post.author_id !== state.profile.id) return { missing: true };
    const images = await api.signImages(post.images);
    state.editor.existing = images;
    state.editor.blocks = blocksForEdit(post.body || '', images);
    state.editor.existingFiles = await api.signFiles(await api.fetchPostFiles(post.id));
    state.editor.blocks = blocksForEdit(
      post.body || '',
      images,
      state.editor.existingFiles.filter((file) => isVideoAttachment(file)),
    );
    return { post: { ...post, images } };
  }
  if (route.name === 'admin') {
    if (route.adminSection === 'visits') {
      try {
        return { visits: await api.fetchVisitLog() };
      } catch (error) {
        console.error(error);
        return { visitsMissing: true };
      }
    }
    if (route.adminSection === 'usage') return { usage: await api.fetchUsage() };
    if (route.adminSection === 'members' || !route.adminSection) return { members: await api.fetchMembers() };
    return null;
  }
  return null;
}

function guard(route) {
  const loggedIn = Boolean(state.profile);
  const browse = canBrowse(state.profile);
  if ((route.name === 'login' || route.name === 'signup') && loggedIn) return '#/';
  if (['write', 'edit', 'me', 'admin'].includes(route.name) && !loggedIn) return '#/login';
  if (['board', 'boards', 'post', 'write', 'edit'].includes(route.name) && !browse) return '#/';
  if (route.name === 'admin' && state.profile?.role !== 'admin') return '#/';
  return '';
}

async function renderRoute() {
  const seq = ++renderSeq;
  if (import.meta.env.DEV && (location.hash || '').startsWith('#/preview')) {
    const route = parseRoute(location.hash);
    const preview = buildPreview(route.previewName);
    Object.assign(state, preview.state);
    state.route = preview.route;
    state.pageData = preview.pageData;
    state.heroSrc = '/default-hero.svg';
    state.loading = false;
    if (seq !== renderSeq) return;
    paint();
    return;
  }
  state.preview = false;
  const route = parseRoute(location.hash);
  const redirect = guard(route);
  if (redirect) {
    if (route.name === 'admin' && state.profile && state.profile.role !== 'admin') {
      showToast('관리자만 들어갈 수 있습니다.');
    } else if (redirect === '#/' && !canBrowse(state.profile) && route.name !== 'home') {
      showToast(state.profile ? '승인된 회원만 게시판을 볼 수 있습니다.' : '로그인이 필요합니다.');
    }
    if (go(redirect)) return;
  }
  state.route = route;
  state.loading = true;
  document.body.classList.add('is-loading');
  try {
    const pageData = state.configured ? await loadRoute(route) : null;
    if (seq !== renderSeq) return;
    state.pageData = pageData;
  } catch (error) {
    console.error(error);
    if (seq !== renderSeq) return;
    state.pageData = { error: humanError(error) };
  } finally {
    state.loading = false;
  }
  if (seq !== renderSeq) return;
  paint();
  if (state.route.name === 'write' || state.route.name === 'edit') {
    caret = null;
    autosizeAll();
  }
}

async function refreshShell() {
  if (!state.configured || state.preview) return;
  state.settings = await api.fetchSettings().catch(() => state.settings);
  applyTheme(state.settings?.theme);
  setAdminDisplay(state.settings?.theme);
  applyBgImages(state.settings?.theme);
  state.heroSrc = api.heroUrl(state.settings?.hero_image_path);
  if (state.profile) {
    state.profile = (await api.fetchProfile(state.profile.id).catch(() => state.profile)) || state.profile;
    writeProfileCache(state.profile);
  }
  await refreshPendingCount();
  state.boards = canBrowse(state.profile) ? await api.fetchBoards() : [];
}

async function refreshPendingCount() {
  if (state.profile?.role !== 'admin' || !state.configured) {
    state.pendingCount = 0;
    return;
  }
  try {
    state.pendingCount = await api.fetchPendingCount();
  } catch (error) {
    console.error(error);
  }
}

const PROFILE_CACHE_KEY = 'coden-kr-profile-cache';

function readProfileCache(userId) {
  try {
    const cached = JSON.parse(localStorage.getItem(PROFILE_CACHE_KEY) || 'null');
    return cached && cached.id === userId ? cached : null;
  } catch {
    return null;
  }
}

function writeProfileCache(profile) {
  try {
    if (profile) localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    else localStorage.removeItem(PROFILE_CACHE_KEY);
  } catch {
    // ignore
  }
}

async function applySession(session) {
  const nextId = session?.user?.id || null;
  if (nextId === appliedUserId && (state.profile || !nextId)) return;
  appliedUserId = nextId;
  state.session = session;
  state.profile = null;
  state.boards = [];
  state.pendingCount = 0;
  if (!session) writeProfileCache(null);
  if (session && state.configured) {
    // 프로필을 못 불러오면(일시적 네트워크 오류 등) 로그아웃으로 처리하지 않고 다시 시도합니다.
    for (let attempt = 0; attempt < 3 && !state.profile; attempt += 1) {
      try {
        state.profile = await api.fetchProfile(nextId);
        if (!state.profile) break;
      } catch (error) {
        console.error(error);
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
      }
    }
    if (state.profile) {
      writeProfileCache(state.profile);
    } else {
      // 네트워크 문제로 못 불러왔으면 마지막으로 확인된 내 프로필로 로그인 상태를 유지합니다.
      state.profile = readProfileCache(nextId);
      appliedUserId = undefined; // 다음 기회에 다시 불러오도록
    }
    if (canBrowse(state.profile)) state.boards = await api.fetchBoards().catch(() => state.boards);
    await refreshPendingCount();
    maybeRecordVisit();
  }
  await renderRoute();
}

function keptImageCount() {
  return (state.editor.blocks || []).filter((block) => block.type === 'image').length;
}

// ---------------------------------------------------------------------------
// 본문 편집기: 글 칸(textarea) 사이에 사진을 끼워 넣습니다.
// ---------------------------------------------------------------------------
let caret = null; // 마지막으로 커서가 있던 글 칸 { index, start, end }

function editorBlocksNow() {
  if (!state.editor.blocks) state.editor.blocks = [{ type: 'text', text: '' }];
  return state.editor.blocks;
}

function syncBlocksFromDom() {
  const blocks = editorBlocksNow();
  if (!document.querySelector('#body-editor')) return;
  document.querySelectorAll('#body-editor textarea.body-part').forEach((area) => {
    const block = blocks[Number(area.dataset.block)];
    if (block && block.type === 'text') block.text = area.value;
  });
}

function autosizePart(area) {
  area.style.height = 'auto';
  area.style.height = `${Math.max(area.scrollHeight + 2, 0)}px`;
}

function autosizeAll() {
  document.querySelectorAll('#body-editor textarea.body-part').forEach(autosizePart);
}

function renderBodyEditor(focusIndex = -1, focusPos = null) {
  const box = document.getElementById('body-editor');
  if (!box) return;
  const blocks = editorBlocksNow();
  box.innerHTML = blocks
    .map((block, index) => {
      if (block.type === 'text') {
        return `<textarea class="body-part" data-block="${index}" rows="2" maxlength="20000" aria-label="내용" placeholder="${index === 0 ? '내용을 입력하세요' : '여기에 글을 쓸 수 있어요'}">${esc(block.text || '')}</textarea>`;
      }
      if (block.type === 'video') {
        const gone = block.kind === 'existing' && state.editor.removedFiles?.has(block.id);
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
  autosizeAll();
  if (focusIndex >= 0) {
    const area = box.querySelector(`textarea[data-block="${focusIndex}"]`);
    if (area) {
      area.focus({ preventScroll: true });
      const pos = focusPos == null ? area.value.length : focusPos;
      try {
        area.setSelectionRange(pos, pos);
      } catch {
        // 일부 브라우저는 무시
      }
      caret = { index: focusIndex, start: pos, end: pos };
      area.scrollIntoView({ block: 'nearest' });
    }
  }
}

function rememberCaret(area) {
  if (!(area instanceof HTMLTextAreaElement) || !area.matches('#body-editor textarea.body-part')) return;
  caret = { index: Number(area.dataset.block), start: area.selectionStart ?? area.value.length, end: area.selectionEnd ?? area.value.length };
}

function insertImagesAtCaret(newBlocks) {
  syncBlocksFromDom();
  const blocks = editorBlocksNow();
  let index = caret ? caret.index : blocks.length - 1;
  let target = blocks[index];
  if (!target || target.type !== 'text') {
    index = blocks.length - 1;
    target = blocks[index];
    caret = null;
  }
  const text = target.text || '';
  const start = caret ? Math.min(caret.start, text.length) : text.length;
  const end = caret ? Math.min(Math.max(caret.end, start), text.length) : text.length;
  let before = text.slice(0, start);
  let after = text.slice(end);
  // 커서가 줄 가운데 있으면 사진을 새 줄에 놓습니다.
  if (before && !before.endsWith('\n')) before = before; // 줄바꿈은 저장할 때 표시 줄로 나뉨
  const middle = [];
  newBlocks.forEach((img, i) => {
    middle.push(img);
    if (i < newBlocks.length - 1) middle.push({ type: 'text', text: '' });
  });
  blocks.splice(index, 1, { type: 'text', text: before }, ...middle, { type: 'text', text: after });
  const focusIndex = index + 1 + middle.length;
  renderBodyEditor(focusIndex, 0);
}

function removeInlineImage(key) {
  syncBlocksFromDom();
  const blocks = editorBlocksNow();
  const index = blocks.findIndex((block) => (block.type === 'image' || block.type === 'video') && block.key === key);
  if (index < 0) return;
  const img = blocks[index];
  // 이미 올라간 동영상은 바로 지우지 않고 '빼기 예정'으로 표시합니다(되돌리기 가능). 저장할 때 지웁니다.
  if (img.type === 'video' && img.kind === 'existing') {
    state.editor.removedFiles = state.editor.removedFiles || new Set();
    if (state.editor.removedFiles.has(img.id)) state.editor.removedFiles.delete(img.id);
    else state.editor.removedFiles.add(img.id);
    renderBodyEditor();
    return;
  }
  blocks.splice(index, 1);
  if (img.type === 'video') {
    if (img.url) URL.revokeObjectURL(img.url);
  } else if (img.kind === 'existing') state.editor.removed.add(img.id);
  else {
    const at = state.editor.files.indexOf(img.file);
    if (at >= 0) state.editor.files.splice(at, 1);
    if (img.url) URL.revokeObjectURL(img.url);
  }
  // 앞뒤 글 칸을 하나로 합칩니다.
  const prev = blocks[index - 1];
  const next = blocks[index];
  let focus = index - 1;
  let pos = null;
  if (prev?.type === 'text' && next?.type === 'text') {
    pos = prev.text.length;
    const joiner = prev.text && next.text && !prev.text.endsWith('\n') && !next.text.startsWith('\n') ? '\n' : '';
    prev.text = prev.text + joiner + next.text;
    blocks.splice(index, 1);
  }
  renderBodyEditor(focus, pos);
}

function serializeBody() {
  syncBlocksFromDom();
  const blocks = editorBlocksNow();
  const segments = blocks
    .filter((block) => !(block.type === 'video' && block.kind === 'existing' && state.editor.removedFiles?.has(block.id)))
    .map((block) =>
      block.type === 'image' || block.type === 'video' ? { type: block.type, key: block.key } : { type: 'text', text: block.text || '' },
    );
  // 맨 앞뒤의 빈 글 칸은 정리합니다.
  while (segments.length > 1 && segments[0].type === 'text' && !segments[0].text.trim() && segments[1].type === 'image') segments.shift();
  while (segments.length > 1 && segments[segments.length - 1].type === 'text' && !segments[segments.length - 1].text.trim() && segments[segments.length - 2].type === 'image') segments.pop();
  return joinSegments(segments);
}

function fillCategories(boardId) {
  const select = document.querySelector('#editor-form select[name="category_id"]');
  if (!select) return;
  const board = state.boards.find((item) => item.id === boardId);
  const current = select.value;
  select.replaceChildren();
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = '분류 없음';
  select.append(empty);
  for (const category of board?.categories || []) {
    const option = document.createElement('option');
    option.value = category.id;
    option.textContent = category.name;
    select.append(option);
  }
  if ((board?.categories || []).some((category) => category.id === current)) select.value = current;
}

function showUploadProgress(label, ratio) {
  const box = document.getElementById('upload-progress');
  if (!box) return;
  if (ratio === null) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const pct = Math.round(Math.max(0, Math.min(1, ratio || 0)) * 100);
  const bar = box.querySelector('.upload-progress-bar');
  const text = box.querySelector('.upload-progress-text');
  if (bar) bar.style.width = `${pct}%`;
  if (text) text.textContent = `${label} ${pct}%`;
  showToast(`${label} ${pct}%`);
}

function videoUploadError(error, file) {
  const msg = String(error?.message || error || '');
  const code = String(error?.statusCode || error?.status || '');
  const name = file?.name || '동영상';
  if (code === '413' || /maximum allowed size|payload too large|exceeded the maximum/i.test(msg)) {
    return `${name}: 동영상이 너무 큽니다. 파일당 최대 50MB까지 올릴 수 있습니다.`;
  }
  if (/mime type|not supported/i.test(msg)) {
    return `${name}: 이 형식의 동영상은 올릴 수 없습니다. MP4로 바꿔서 올려 주세요.`;
  }
  if (/row-level security|Unauthorized|403/i.test(msg) || code === '403') {
    return `${name}: 이 글에 동영상을 올릴 권한이 없습니다.`;
  }
  return `${name}: 동영상을 올리지 못했습니다. (${humanError(error)})`;
}

function keptFileCount() {
  const ed = state.editor;
  const keptExisting = (ed.existingFiles || []).filter((file) => !ed.removedFiles?.has(file.id)).length;
  const newVideos = (ed.blocks || []).filter((block) => block.type === 'video' && block.kind !== 'existing').length;
  return keptExisting + (ed.newFiles || []).length + newVideos;
}

async function saveEditor(form) {
  const data = new FormData(form);
  const fields = {
    board_id: data.get('board_id'),
    category_id: data.get('category_id') || null,
    title: String(data.get('title') || '').trim(),
    body: serializeBody(),
    youtube_url: canonicalYoutube(data.get('youtube')),
  };
  if (!fields.title) throw new Error('제목을 입력해 주세요.');
  if (fields.body.length > 20000) throw new Error('본문이 너무 깁니다');
  if (state.profile.role === 'admin') {
    fields.notice_type = data.get('notice_type') || null;
  }
  const editing = form.dataset.id;
  let postId = editing;
  if (editing) {
    await api.updatePost(editing, fields);
  } else {
    fields.author_id = state.profile.id;
    const created = await api.createPost(fields);
    postId = created.id;
  }
  try {
    for (const image of state.editor.existing) {
      if (state.editor.removed.has(image.id)) await api.deletePostImage(image);
    }
    // 본문에 놓인 순서대로 사진을 올리고, 임시 표시를 실제 사진 번호로 바꿉니다.
    const blocks = editorBlocksNow();
    const inlineImages = blocks.filter((block) => block.type === 'image');
    const keyMap = new Map();
    let order = 0;
    for (const block of inlineImages) {
      if (block.kind !== 'existing') {
        const file = block.file;
        const compressed = file.compressed || (await compressImage(file));
        const row = await api.uploadPostImage(postId, compressed, order);
        if (row?.id) keyMap.set(block.key, String(row.id));
      }
      order += 1;
    }
    // 혹시 본문에 없는 새 사진이 남아 있으면 뒤에 올립니다(예전 방식처럼 위에 보임).
    for (const file of state.editor.files) {
      if (inlineImages.some((block) => block.file === file)) continue;
      const compressed = file.compressed || (await compressImage(file));
      await api.uploadPostImage(postId, compressed, order);
      order += 1;
    }
    for (const file of state.editor.existingFiles || []) {
      if (state.editor.removedFiles.has(file.id)) await api.deletePostFile(file);
    }
    // 본문에 놓인 새 동영상을 올리고, 임시 표시를 실제 첨부 번호로 바꿉니다.
    const newVideos = blocks.filter((block) => block.type === 'video' && block.kind !== 'existing' && block.file);
    for (let i = 0; i < newVideos.length; i += 1) {
      const block = newVideos[i];
      const label = `동영상 올리는 중 (${i + 1}/${newVideos.length})`;
      showUploadProgress(label, 0);
      try {
        const row = await api.uploadPostFile(postId, block.file, {
          contentType: videoContentType(block.file),
          onProgress: (ratio) => showUploadProgress(label, ratio),
        });
        if (row?.id) keyMap.set(block.key, String(row.id));
      } catch (error) {
        console.error(error);
        throw new Error(videoUploadError(error, block.file));
      }
    }
    showUploadProgress('', null);
    if (keyMap.size) {
      for (const block of blocks) {
        if ((block.type === 'image' || block.type === 'video') && keyMap.has(block.key)) {
          block.key = keyMap.get(block.key);
          block.kind = 'existing';
          if (block.type === 'video') block.id = keyMap.get(block.key);
        }
      }
      const finalBody = serializeBody();
      if (finalBody !== fields.body) await api.updatePost(postId, { body: finalBody });
    }
    const pending = state.editor.newFiles || [];
    for (let i = 0; i < pending.length; i += 1) {
      showToast(`파일 올리는 중… (${i + 1}/${pending.length})`);
      try {
        await api.uploadPostFile(postId, pending[i]);
      } catch (error) {
        console.error(error);
        throw new Error('파일 첨부를 쓰려면 데이터베이스 업데이트가 필요합니다');
      }
    }
  } catch (error) {
    showUploadProgress('', null);
    if (!editing && postId) go(`#/edit/${postId}`);
    throw error;
  }
  resetEditor();
  go(`#/post/${postId}`);
  showToast('저장했습니다.');
}

async function handleSubmit(form) {
  if (form.dataset.busy === '1') return;
  form.dataset.busy = '1';
  const button = form.querySelector('[type="submit"]');
  if (button) button.disabled = true;
  try {
    const kind = form.dataset.form;
    const data = new FormData(form);
    if (kind === 'login') {
      await api.signIn(loginIdToEmail(data.get('login')), String(data.get('password') || ''));
      showToast('로그인했습니다.');
      return;
    }
    if (kind === 'signup') {
      const password = String(data.get('password') || '');
      if (password.length < 8) throw new Error('비밀번호는 8자 이상으로 정해 주세요.');
      if (password !== String(data.get('password2') || '')) throw new Error('비밀번호 확인이 같지 않습니다.');
      const nickname = String(data.get('nickname') || '').trim();
      const realName = String(data.get('real_name') || '').trim();
      if (!(await api.nicknameAvailable(nickname))) throw new Error('이미 사용 중인 닉네임입니다.');
      const result = await api.signUp({
        email: loginIdToEmail(data.get('login')),
        password,
        nickname,
        realName,
      });
      if (!result.session) {
        showToast('가입되었습니다. 이메일 확인이 켜져 있으면 메일을 확인해 주세요.');
      } else {
        showToast('가입되었습니다. 관리자 승인을 기다려 주세요.');
      }
      go('#/');
      return;
    }
    if (kind === 'editor') {
      await saveEditor(form);
      return;
    }
    if (kind === 'comment') {
      const body = String(data.get('body') || '').trim();
      if (!body) throw new Error('댓글을 입력해 주세요.');
      await api.createComment(form.dataset.post, state.profile.id, body);
      await renderRoute();
      showToast('댓글을 등록했습니다.');
      return;
    }
    if (kind === 'comment-edit') {
      await api.updateComment(form.dataset.id, String(data.get('body') || '').trim());
      await renderRoute();
      showToast('댓글을 고쳤습니다.');
      return;
    }
    if (kind === 'account-nick') {
      await api.updateNickname(state.profile.id, String(data.get('nickname') || '').trim());
      await refreshShell();
      await renderRoute();
      showToast('닉네임을 바꿨습니다.');
      return;
    }
    if (kind === 'account-password') {
      const password = String(data.get('password') || '');
      if (password.length < 8) throw new Error('비밀번호는 8자 이상으로 정해 주세요.');
      if (password !== String(data.get('password2') || '')) throw new Error('비밀번호 확인이 같지 않습니다.');
      await api.updatePassword(password);
      form.reset();
      showToast('비밀번호를 바꿨습니다.');
      return;
    }
    if (kind === 'approve') {
      await api.approveMember(form.dataset.id, data.get('group'));
      await refreshPendingCount();
      await renderRoute();
      showToast('승인했습니다.');
      return;
    }
    if (kind === 'save-group') {
      await api.approveMember(form.dataset.id, data.get('group'));
      showToast('그룹을 바꿨습니다.');
      return;
    }
    if (kind === 'member-nick') {
      await api.updateNickname(form.dataset.id, String(data.get('nickname') || '').trim());
      showToast('닉네임을 바꿨습니다.');
      return;
    }
    if (kind === 'create-board') {
      const max = state.boards.reduce((n, board) => Math.max(n, board.sort_order || 0), 0);
      await api.createBoard({
        name: String(data.get('name') || '').trim(),
        description: String(data.get('description') || '').trim(),
        visibility: data.get('visibility'),
        sort_order: max + 10,
      });
      await refreshShell();
      await renderRoute();
      showToast('게시판을 만들었습니다.');
      return;
    }
    if (kind === 'save-board') {
      await api.updateBoard(form.dataset.id, {
        name: String(data.get('name') || '').trim(),
        description: String(data.get('description') || '').trim(),
        visibility: data.get('visibility'),
      });
      await refreshShell();
      await renderRoute();
      showToast('게시판을 저장했습니다.');
      return;
    }
    if (kind === 'create-category') {
      const board = state.boards.find((item) => item.id === form.dataset.board);
      const max = (board?.categories || []).reduce((n, category) => Math.max(n, category.sort_order || 0), 0);
      await api.createCategory({
        board_id: form.dataset.board,
        name: String(data.get('name') || '').trim(),
        sort_order: max + 10,
      });
      await refreshShell();
      await renderRoute();
      return;
    }
    if (kind === 'save-category') {
      await api.updateCategory(form.dataset.id, { name: String(data.get('name') || '').trim() });
      await refreshShell();
      await renderRoute();
      return;
    }
    if (kind === 'door') {
      const fields = {
        title: String(data.get('title') || '').trim(),
        welcome_text: String(data.get('welcome_text') || ''),
      };
      const file = form.querySelector('input[name="hero"]')?.files?.[0];
      if (file) {
        const image = await compressImage(file, { maxEdge: 2000, limit: 3 * 1024 * 1024 });
        const previous = state.settings?.hero_image_path;
        fields.hero_image_path = await api.uploadHero(image);
        if (previous) await api.removeHero(previous).catch(() => {});
      }
      await api.saveSettings(fields);
      await refreshShell();
      await renderRoute();
      showToast('대문을 저장했습니다.');
      return;
    }
    if (kind === 'theme') {
      await saveTheme(readThemeForm(form), '색을 저장했습니다.');
      return;
    }
    if (kind === 'admin-display') {
      if (state.profile?.role !== 'admin') throw new Error('관리자만 바꿀 수 있습니다.');
      const theme = { ...(state.settings?.theme && typeof state.settings.theme === 'object' ? state.settings.theme : {}) };
      theme.adminAsAdmin = Boolean(form.elements.adminAsAdmin?.checked);
      const name = String(data.get('adminDisplayName') || '').trim().slice(0, 20);
      theme.adminDisplayName = name || '관리자';
      await api.saveSettings({ theme });
      state.settings = { ...(state.settings || {}), theme };
      setAdminDisplay(theme);
      await renderRoute();
      showToast(theme.adminAsAdmin ? `표시 설정을 저장했습니다. 관리자는 '${theme.adminDisplayName}'(으)로 보입니다.` : '표시 설정을 저장했습니다. 원래 닉네임·이름으로 보입니다.');
      return;
    }
  } catch (error) {
    console.error(error);
    showToast(humanError(error));
  } finally {
    form.dataset.busy = '0';
    if (button && button.isConnected) button.disabled = false;
  }
}

function themeError(error) {
  const msg = `${error?.message || ''} ${error?.code || ''} ${error?.details || ''}`;
  if ((/theme/i.test(msg) && /column|schema cache|PGRST204/i.test(msg)) || /permission denied/i.test(msg)) {
    return '색 설정을 저장하려면 데이터베이스 업데이트가 필요합니다.';
  }
  return humanError(error);
}

function pickAdminDisplay(theme) {
  const out = {};
  if (!theme || typeof theme !== 'object') return out;
  if (typeof theme.adminAsAdmin === 'boolean') out.adminAsAdmin = theme.adminAsAdmin;
  if (typeof theme.adminDisplayName === 'string') out.adminDisplayName = theme.adminDisplayName;
  return out;
}

async function saveTheme(theme, message) {
  const clean = {};
  for (const field of THEME_FIELDS) {
    if (isHexColor(theme?.[field.key])) clean[field.key] = theme[field.key].toLowerCase();
  }
  // 색을 저장하거나 기본값으로 돌려도 배경 이미지와 관리자 표시 설정은 그대로 둡니다.
  Object.assign(clean, pickBgImages(state.settings?.theme));
  Object.assign(clean, pickAdminDisplay(state.settings?.theme));
  await saveThemeObject(clean, message);
}

async function saveThemeObject(clean, message) {
  try {
    await api.saveSettings({ theme: clean });
  } catch (error) {
    console.error(error);
    applyTheme(state.settings?.theme);
  setAdminDisplay(state.settings?.theme);
    applyBgImages(state.settings?.theme);
    showToast(themeError(error));
    return;
  }
  state.settings = { ...(state.settings || {}), theme: clean };
  applyTheme(clean);
  applyBgImages(clean);
  await renderRoute();
  showToast(message);
}

async function uploadBgImage(key, file) {
  const field = BG_IMAGE_FIELDS.find((item) => item.key === key);
  if (!field) return;
  showToast('이미지를 줄이는 중…');
  const image = await compressImage(file, { maxEdge: 1920, limit: 3 * 1024 * 1024 });
  const path = await api.uploadBackground(image, key);
  const theme = { ...(state.settings?.theme && typeof state.settings.theme === 'object' ? state.settings.theme : {}) };
  const previous = theme[key];
  theme[key] = path;
  try {
    await api.saveSettings({ theme });
  } catch (error) {
    await api.removeHero(path).catch(() => {});
    throw error;
  }
  if (previous && previous !== path) await api.removeHero(previous).catch(() => {});
  state.settings = { ...(state.settings || {}), theme };
  applyBgImages(theme);
  await renderRoute();
  showToast(`${field.label}를 바꿨습니다.`);
}

async function deleteBgImage(key) {
  const theme = { ...(state.settings?.theme && typeof state.settings.theme === 'object' ? state.settings.theme : {}) };
  const previous = theme[key];
  if (!previous) return;
  delete theme[key];
  await api.saveSettings({ theme });
  await api.removeHero(previous).catch(() => {});
  state.settings = { ...(state.settings || {}), theme };
  applyBgImages(theme);
  await renderRoute();
  showToast('배경 이미지를 지웠습니다.');
}

function paintFileLists() {
  const ed = state.editor;
  const oldBox = document.getElementById('old-files');
  if (oldBox) {
    oldBox.innerHTML = (ed.existingFiles || [])
      .filter((file) => !isVideoAttachment(file))
      .map((file) => {
        const removed = ed.removedFiles.has(file.id);
        return `<li class="${removed ? 'removed' : ''}"><span class="fname">📎 ${esc(file.file_name)}</span><span class="fsize">${formatBytes(file.size_bytes)}</span><button type="button" data-action="drop-file-existing" data-id="${esc(file.id)}">${removed ? '되돌리기' : '✕'}</button></li>`;
      })
      .join('');
  }
  const newBox = document.getElementById('new-files');
  if (newBox) {
    newBox.innerHTML = (ed.newFiles || [])
      .map(
        (file, index) =>
          `<li><span class="fname">📎 ${esc(file.name)}</span><span class="fsize">${formatBytes(file.size)}${file.size > 10 * 1024 * 1024 ? ' · 30일 뒤 삭제' : ''}</span><button type="button" data-action="drop-file-new" data-index="${index}">✕</button></li>`,
      )
      .join('');
  }
}

async function moveBoard(id, dir) {
  const boards = [...state.boards].sort((a, b) => a.sort_order - b.sort_order);
  const index = boards.findIndex((board) => board.id === id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= boards.length) return;
  const order = boards.map((board) => board.id);
  const [item] = order.splice(index, 1);
  order.splice(next, 0, item);
  await Promise.all(order.map((boardId, position) => api.updateBoard(boardId, { sort_order: (position + 1) * 10 })));
}

async function moveCategory(boardId, id, dir) {
  const board = state.boards.find((item) => item.id === boardId);
  const categories = [...(board?.categories || [])];
  const index = categories.findIndex((category) => category.id === id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= categories.length) return;
  const order = categories.map((category) => category.id);
  const [item] = order.splice(index, 1);
  order.splice(next, 0, item);
  await Promise.all(order.map((categoryId, position) => api.updateCategory(categoryId, { sort_order: (position + 1) * 10 })));
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (link) {
    state.drawer = false;
  }
  const node = event.target.closest('[data-action]');
  if (!node) return;
  const action = node.dataset.action;
  if (action === 'drawer-open') {
    state.drawer = true;
    syncDrawer();
    return;
  }
  if (action === 'drawer-close') {
    state.drawer = false;
    syncDrawer();
    return;
  }
  if (action === 'logout') {
    event.preventDefault();
    api.signOut().catch((error) => showToast(humanError(error)));
    return;
  }
  if (action === 'drop-file-new') {
    state.editor.newFiles.splice(Number(node.dataset.index), 1);
    paintFileLists();
    return;
  }
  if (action === 'drop-file-existing') {
    const id = node.dataset.id;
    if (state.editor.removedFiles.has(id)) state.editor.removedFiles.delete(id);
    else state.editor.removedFiles.add(id);
    paintFileLists();
    return;
  }
  if (action === 'play-video') {
    playInlineVideo(node);
    return;
  }
  if (action === 'drop-inline') {
    removeInlineImage(node.dataset.key);
    return;
  }
  if (action === 'bg-image-delete') {
    deleteBgImage(node.dataset.key).catch((error) => {
      console.error(error);
      showToast(themeError(error));
    });
    return;
  }
  if (action === 'theme-reset') {
    saveTheme({}, '기본 색으로 되돌렸습니다.').catch((error) => {
      console.error(error);
      showToast(themeError(error));
    });
    return;
  }
  if (action === 'toggle-comment') {
    const form = document.querySelector(`form[data-form="comment-edit"][data-id="${node.dataset.id}"]`);
    if (form) form.hidden = !form.hidden;
    return;
  }
  const confirmers = {
    'delete-post': '이 글을 삭제할까요?',
    'delete-comment': '이 댓글을 삭제할까요?',
    reject: '이 가입을 거절할까요?',
    'remove-member': `${node.dataset.name} 님을 삭제할까요? 그 회원의 글과 댓글도 함께 지워집니다.`,
    'delete-board': `${node.dataset.name} 게시판과 그 안의 글을 모두 삭제할까요?`,
    'delete-category': '이 분류를 삭제할까요? 글은 남고 분류만 빠집니다.',
  };
  if (confirmers[action] && !window.confirm(confirmers[action])) return;
  const run = async () => {
    if (action === 'delete-post') {
      await api.deletePost(node.dataset.id);
      go(boardHash(node.dataset.board));
      showToast('글을 삭제했습니다.');
      return;
    }
    if (action === 'delete-comment') {
      await api.deleteComment(node.dataset.id);
      await renderRoute();
      return;
    }
    if (action === 'reject') {
      await api.rejectMember(node.dataset.id);
      await refreshPendingCount();
      await renderRoute();
      showToast('거절했습니다.');
      return;
    }
    if (action === 'remove-member') {
      await api.removeMember(node.dataset.id);
      await refreshPendingCount();
      await renderRoute();
      showToast('회원을 삭제했습니다.');
      return;
    }
    if (action === 'delete-board') {
      await api.deleteBoard(node.dataset.id);
      await refreshShell();
      await renderRoute();
      return;
    }
    if (action === 'delete-category') {
      await api.deleteCategory(node.dataset.id);
      await refreshShell();
      await renderRoute();
      return;
    }
    if (action === 'move-board') {
      await moveBoard(node.dataset.id, Number(node.dataset.dir));
      await refreshShell();
      await renderRoute();
      return;
    }
    if (action === 'move-category') {
      await moveCategory(node.dataset.board, node.dataset.id, Number(node.dataset.dir));
      await refreshShell();
      await renderRoute();
    }
  };
  run().catch((error) => {
    console.error(error);
    showToast(humanError(error));
  });
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.dataset.form) return;
  event.preventDefault();
  handleSubmit(form);
});

document.addEventListener('change', async (event) => {
  const target = event.target;
  if (target.matches('input[type="file"][data-bg-image]')) {
    const file = target.files?.[0];
    const key = target.dataset.bgImage;
    target.value = '';
    if (!file) return;
    uploadBgImage(key, file).catch((error) => {
      console.error(error);
      showToast(humanError(error));
    });
    return;
  }
  if (target.matches('#file-input')) {
    const picked = [...target.files];
    target.value = '';
    const ed = state.editor;
    ed.newFiles = ed.newFiles || [];
    ed.removedFiles = ed.removedFiles || new Set();
    const keptExisting =
      (ed.existingFiles || []).filter((file) => !ed.removedFiles.has(file.id)).length +
      (ed.blocks || []).filter((block) => block.type === 'video' && block.kind !== 'existing').length;
    const videos = [];
    for (const file of picked) {
      if (isVideoUpload(file)) {
        videos.push(file);
        continue;
      }
      if (file.size > 50 * 1024 * 1024) {
        showToast(`${file.name}: 파일당 최대 50MB까지입니다.`);
        continue;
      }
      if (keptExisting + ed.newFiles.length >= 5) {
        showToast('첨부 파일은 글당 5개까지입니다.');
        break;
      }
      ed.newFiles.push(file);
    }
    paintFileLists();
    if (videos.length) addVideos(videos);
    return;
  }
  if (target.matches('#video-input')) {
    const picked = [...target.files];
    target.value = '';
    addVideos(picked);
    return;
  }
  if (target.matches('#editor-form select[name="board_id"]')) {
    fillCategories(target.value);
    return;
  }
  if (!target.matches('#image-input')) return;
  // 사진 칸에 동영상이 섞여 들어오면 동영상으로 넣습니다.
  const pickedImages = [...target.files].filter((file) => !isVideoUpload(file));
  const pickedVideos = [...target.files].filter((file) => isVideoUpload(file));
  const files = pickedImages;
  target.value = '';
  const note = document.querySelector('.uploads .hint');
  if (note) note.textContent = '사진을 줄이는 중…';
  const added = [];
  try {
    for (const file of files) {
      if (keptImageCount() + added.length >= 8) {
        showToast('이미지는 글당 8장까지입니다.');
        break;
      }
      const compressed = await compressImage(file);
      compressed.previewUrl = URL.createObjectURL(compressed);
      compressed.compressed = compressed;
      state.editor.files.push(compressed);
      added.push({ type: 'image', key: `new:${crypto.randomUUID()}`, kind: 'new', file: compressed, url: compressed.previewUrl });
    }
  } catch (error) {
    showToast(humanError(error));
  } finally {
    if (note) note.textContent = '사진은 올리기 전에 가로·세로 1600px 이하로 줄입니다. 한 글에 8장까지.';
    if (added.length) insertImagesAtCaret(added);
    if (pickedVideos.length) addVideos(pickedVideos);
  }
});

// 고른 동영상을 커서 자리에 넣습니다. 파일당 50MB까지, 글당 첨부(파일+동영상) 5개까지.
function addVideos(picked) {
  const added = [];
  let warned = '';
  for (const file of picked) {
    if (!isVideoUpload(file)) {
      warned = `${file.name}: 동영상 파일(MP4·WEBM·MOV)만 올릴 수 있습니다.`;
      continue;
    }
    if (file.size > VIDEO_MAX_BYTES) {
      warned = `${file.name}: 동영상이 너무 큽니다(${formatBytes(file.size)}). 파일당 최대 50MB까지 올릴 수 있습니다.`;
      continue;
    }
    if (keptFileCount() >= 5) {
      warned = '파일 첨부와 동영상은 합쳐서 글당 5개까지입니다.';
      break;
    }
    const block = {
      type: 'video',
      key: `new:${crypto.randomUUID()}`,
      kind: 'new',
      file,
      url: URL.createObjectURL(file),
      file_name: file.name || '동영상',
      size: file.size,
    };
    added.push(block);
  }
  if (added.length) insertImagesAtCaret(added);
  if (warned) showToast(warned);
  else if (added.length) showToast(`동영상 ${added.length}개를 넣었습니다. 등록하면 올라갑니다.`);
}

document.addEventListener('input', (event) => {
  const input = event.target;
  if (input instanceof HTMLTextAreaElement && input.matches('#body-editor textarea.body-part')) {
    const block = state.editor.blocks?.[Number(input.dataset.block)];
    if (block && block.type === 'text') block.text = input.value;
    autosizePart(input);
    rememberCaret(input);
    return;
  }
  if (input.matches('input[type="color"][data-theme-key]') && input.form?.dataset.form === 'theme') {
    const theme = readThemeForm(input.form);
    applyTheme(theme);
    const out = input.form.querySelector(`[data-theme-value="${input.dataset.themeKey}"]`);
    if (out) out.textContent = theme[input.dataset.themeKey] || '';
    return;
  }
  if (!input.matches('[data-nick-check]')) return;
  const status = input.form?.querySelector('[data-nick-status]') || document.querySelector('[data-nick-status]');
  if (!status) return;
  const value = input.value.trim();
  clearTimeout(nickTimer);
  if (value.length < 2 || value.length > 12) {
    status.textContent = value ? '2~12자로 입력해 주세요.' : '';
    status.dataset.state = value ? 'bad' : '';
    return;
  }
  if (!state.configured || state.preview) {
    status.textContent = '서버에 연결되면 중복을 확인합니다.';
    return;
  }
  status.textContent = '확인 중…';
  status.dataset.state = '';
  nickTimer = setTimeout(async () => {
    try {
      const ok = await api.nicknameAvailable(value);
      if (input.value.trim() !== value) return;
      status.textContent = ok ? '사용할 수 있는 닉네임입니다.' : '이미 사용 중입니다.';
      status.dataset.state = ok ? 'ok' : 'bad';
    } catch (error) {
      status.textContent = humanError(error);
      status.dataset.state = 'bad';
    }
  }, 300);
});

for (const type of ['focusin', 'keyup', 'click', 'select', 'touchend']) {
  document.addEventListener(
    type,
    (event) => {
      rememberCaret(event.target);
    },
    true,
  );
}
document.addEventListener('selectionchange', () => {
  rememberCaret(document.activeElement);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.drawer) {
    state.drawer = false;
    syncDrawer();
  }
});

window.addEventListener('hashchange', (event) => {
  const oldHash = (event.oldURL || '').split('#')[1];
  if (oldHash !== undefined && /^\/(board\/|boards|$|\?)/.test(oldHash)) state.backHash = `#${oldHash}`;
  state.drawer = false;
  renderRoute();
});
window.addEventListener('resize', syncDrawer);

// ---------------------------------------------------------------------------
// 방문 기록: 사이트를 새로 열었을 때, 또는 30분 넘게 쓰지 않다 돌아왔을 때 1번 셉니다.
// ---------------------------------------------------------------------------
const VISIT_IDLE_MS = 30 * 60 * 1000;
const VISIT_KEY = 'coden-kr-last-visit';
let visitChecked = false;
const VISIT_SESSION_KEY = 'coden-kr-visit-session';

function readLastVisit() {
  try {
    return Number(localStorage.getItem(VISIT_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeLastVisit() {
  try {
    localStorage.setItem(VISIT_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

function maybeRecordVisit(returning = false) {
  if (!state.configured || state.preview || !canBrowse(state.profile)) return;
  const last = readLastVisit();
  const idleLong = !last || Date.now() - last > VISIT_IDLE_MS;
  let newSession = false;
  try {
    newSession = !sessionStorage.getItem(VISIT_SESSION_KEY);
    sessionStorage.setItem(VISIT_SESSION_KEY, '1');
  } catch {
    newSession = !visitChecked;
  }
  const shouldCount = returning ? idleLong : newSession || idleLong;
  visitChecked = true;
  writeLastVisit(); // 사용 중이면 마지막 사용 시각을 계속 갱신
  if (!shouldCount) return;
  api.recordVisit().catch(() => {
    // 표/함수가 아직 없으면 조용히 넘어갑니다.
  });
}

async function boot() {
  state.configured = configured();
  state.loading = true;
  paint();
  if (!state.configured) {
    state.loading = false;
    await renderRoute();
    return;
  }
  try {
    state.settings = await api.fetchSettings();
    applyTheme(state.settings?.theme);
  setAdminDisplay(state.settings?.theme);
    applyBgImages(state.settings?.theme);
    state.heroSrc = api.heroUrl(state.settings?.hero_image_path);
  } catch (error) {
    console.error(error);
  }
  const auth = api.supabase().auth;
  auth.onAuthStateChange((event, session) => {
    setTimeout(() => {
      if (event === 'SIGNED_IN') markActivity(true);
      handleSession(session).catch((error) => {
        console.error(error);
        showToast(humanError(error));
      });
    }, 0);
  });
  startIdleWatch();
}

// ---------------------------------------------------------------------------
// 로그인 유지: 2일 동안 사용하지 않으면 로그아웃합니다.
// 세션 자체는 localStorage에 저장되어 탭·브라우저를 닫았다 열어도 남습니다.
// ---------------------------------------------------------------------------
const IDLE_LIMIT_MS = 2 * 24 * 60 * 60 * 1000;
const ACTIVITY_KEY = 'coden-kr-last-activity';
let lastMarked = 0;

function readActivity() {
  try {
    return Number(localStorage.getItem(ACTIVITY_KEY)) || 0;
  } catch {
    return 0;
  }
}

function markActivity(force = false) {
  const now = Date.now();
  if (!force && now - lastMarked < 15000) return;
  lastMarked = now;
  try {
    localStorage.setItem(ACTIVITY_KEY, String(now));
  } catch {
    // 저장소를 쓸 수 없으면 무시
  }
}

function idleExpired() {
  const last = readActivity();
  return last > 0 && Date.now() - last > IDLE_LIMIT_MS;
}

async function handleSession(session) {
  if (session && idleExpired()) {
    await idleSignOut();
    return;
  }
  if (session && !readActivity()) markActivity(true);
  await applySession(session);
}

async function idleSignOut() {
  try {
    localStorage.removeItem(ACTIVITY_KEY);
  } catch {
    // ignore
  }
  try {
    await api.signOut();
  } catch (error) {
    console.error(error);
  }
  await applySession(null);
  showToast('2일 동안 사용하지 않아 로그아웃되었습니다.');
}

async function checkIdle() {
  if (!state.configured || state.preview || !state.session) return;
  if (idleExpired()) {
    await idleSignOut();
    return;
  }
  // 백그라운드에 있는 동안 멈췄던 토큰 갱신을 다시 확인합니다.
  try {
    await api.supabase().auth.getSession();
  } catch (error) {
    console.error(error);
  }
  if (state.session && (!state.profile || appliedUserId === undefined)) {
    appliedUserId = undefined;
    await applySession(state.session).catch((error) => console.error(error));
  }
}

function startIdleWatch() {
  const onActivity = () => {
    if (!state.session) return;
    if (idleExpired()) {
      idleSignOut().catch((error) => console.error(error));
      return;
    }
    markActivity();
    if (canBrowse(state.profile)) writeLastVisit();
  };
  for (const type of ['pointerdown', 'keydown', 'touchstart', 'scroll']) {
    window.addEventListener(type, onActivity, { passive: true, capture: true });
  }
  window.addEventListener('hashchange', onActivity);
  window.addEventListener('hashchange', () => maybeRecordVisit(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkIdle()
        .then(() => maybeRecordVisit(true))
        .catch((error) => console.error(error));
    }
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) checkIdle().catch((error) => console.error(error));
  });
  window.addEventListener('focus', () => checkIdle().catch((error) => console.error(error)));
  setInterval(() => {
    if (document.visibilityState === 'visible') checkIdle().catch((error) => console.error(error));
  }, 60000);
}

boot();
