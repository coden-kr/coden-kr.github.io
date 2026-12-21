import { createClient } from '@supabase/supabase-js';
import { configured } from './util.js';

let client;

export function supabase() {
  if (!configured()) return null;
  if (!client) {
    const { url, anonKey } = window.SITE_CONFIG;
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true, // localStorage(기본값)에 저장 → 탭·브라우저를 닫았다 열어도 유지
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

export function heroUrl(path) {
  if (!path || !configured()) return '/default-hero.svg';
  const base = String(window.SITE_CONFIG.url).replace(/\/$/, '');
  const encoded = String(path)
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${base}/storage/v1/object/public/site-public/${encoded}`;
}

function db() {
  const sb = supabase();
  if (!sb) throw new Error('public/config.js에 Supabase 주소와 anon 키를 넣어 주세요.');
  return sb;
}

function one(value) {
  return Array.isArray(value) ? value[0] || null : value || null;
}

function mapPost(row) {
  if (!row) return null;
  return {
    ...row,
    author: one(row.author),
    category: one(row.category),
    board: one(row.board),
    images: [...(row.images || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
  };
}

const LIST_EMBED =
  'id, board_id, category_id, author_id, title, youtube_url, notice_type, view_count, created_at, author:profiles!author_id(nickname, real_name, role), images:post_images(id), files:post_files(id, mime_type, file_name), category:categories(name)';
const LIST_PLAIN =
  'id, board_id, category_id, author_id, title, youtube_url, notice_type, view_count, created_at';
const POST_EMBED =
  'id, board_id, category_id, author_id, title, body, youtube_url, notice_type, view_count, created_at, updated_at, author:profiles!author_id(nickname, real_name, role), images:post_images(id, storage_path, sort_order), files:post_files(id, mime_type, file_name), category:categories(name), board:boards(id, name)';

async function hydrate(rows) {
  const sb = db();
  const authorIds = [...new Set(rows.map((row) => row.author_id).filter(Boolean))];
  const postIds = rows.map((row) => row.id);
  const categoryIds = [...new Set(rows.map((row) => row.category_id).filter(Boolean))];
  const [authors, images, categories] = await Promise.all([
    authorIds.length
      ? sb.from('profiles').select('id, nickname, real_name, role').in('id', authorIds)
      : { data: [] },
    postIds.length
      ? sb.from('post_images').select('id, post_id, storage_path, sort_order').in('post_id', postIds)
      : { data: [] },
    categoryIds.length
      ? sb.from('categories').select('id, name').in('id', categoryIds)
      : { data: [] },
  ]);
  const authorMap = new Map((authors.data || []).map((row) => [row.id, row]));
  const categoryMap = new Map((categories.data || []).map((row) => [row.id, row]));
  const imageMap = new Map();
  for (const image of images.data || []) {
    if (!imageMap.has(image.post_id)) imageMap.set(image.post_id, []);
    imageMap.get(image.post_id).push(image);
  }
  return rows.map((row) =>
    mapPost({
      ...row,
      author: authorMap.get(row.author_id) || null,
      category: categoryMap.get(row.category_id) || null,
      images: imageMap.get(row.id) || [],
    }),
  );
}

async function selectPosts(apply, { count = false, range, detail = false } = {}) {
  const sb = db();
  const run = (columns) => {
    let query = sb.from('posts').select(columns, count ? { count: 'exact' } : undefined);
    query = apply(query);
    if (range) query = query.range(range[0], range[1]);
    return query;
  };
  const embedded = await run(detail ? POST_EMBED : LIST_EMBED);
  if (!embedded.error) {
    const rows = (embedded.data || []).map(mapPost);
    return { rows, total: embedded.count ?? rows.length };
  }
  const plain = await run(detail ? POST_EMBED.split(', author:')[0] : LIST_PLAIN);
  if (plain.error) throw plain.error;
  const rows = await hydrate(plain.data || []);
  return { rows, total: plain.count ?? rows.length };
}

export async function fetchSettings() {
  const { data, error } = await db().from('site_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  return data;
}

// 저장된 세션에서 사용자를 읽습니다(네트워크 요청 없음). 만료됐으면 자동으로 갱신합니다.
export async function getSessionUser() {
  const { data, error } = await db().auth.getSession();
  if (error) throw error;
  return data.session?.user || null;
}

export async function fetchProfile(userId) {
  const sb = db();
  let user = null;
  let id = userId;
  if (!id) {
    user = await getSessionUser();
    if (!user) return null;
    id = user.id;
  }
  const { data, error } = await sb.from('profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { ...data, email: user?.email };
}

export async function fetchPendingCount() {
  const { count, error } = await db()
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'pending');
  if (error) throw error;
  return count || 0;
}

export async function fetchBoards() {
  const { data, error } = await db()
    .from('boards')
    .select('id, name, description, visibility, sort_order, created_at, categories(id, name, sort_order)')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map((board) => ({
    ...board,
    categories: [...(board.categories || [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'ko')),
  }));
}

export async function fetchBoardPage(boardId, page, pageSize, categoryId) {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const [globalNotices, boardNotices, normal] = await Promise.all([
    selectPosts((query) => query.eq('notice_type', 'global').order('created_at', { ascending: false })),
    selectPosts((query) =>
      query.eq('board_id', boardId).eq('notice_type', 'board').order('created_at', { ascending: false }),
    ),
    selectPosts(
      (query) => {
        let next = query.eq('board_id', boardId).is('notice_type', null).order('created_at', { ascending: false });
        if (categoryId) next = next.eq('category_id', categoryId);
        return next;
      },
      { count: true, range: [from, to] },
    ),
  ]);
  return {
    globalNotices: globalNotices.rows,
    boardNotices: boardNotices.rows,
    posts: normal.rows,
    total: normal.total,
  };
}

export async function fetchPost(id) {
  const { rows } = await selectPosts((query) => query.eq('id', id), { detail: true });
  return rows[0] || null;
}

export async function fetchComments(postId) {
  const { data, error } = await db()
    .from('comments')
    .select('id, post_id, author_id, body, created_at, updated_at, author:profiles!author_id(nickname, real_name, role)')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map((row) => ({ ...row, author: one(row.author) }));
}

export async function incrementView(id) {
  const { data, error } = await db().rpc('increment_post_view', { target: id });
  if (error) throw error;
  return data;
}

export async function signImages(images) {
  const sb = db();
  const signed = [];
  for (const image of images || []) {
    if (!image.storage_path) continue;
    const { data, error } = await sb.storage.from('post-images').createSignedUrl(image.storage_path, 60 * 60);
    if (!error && data?.signedUrl) signed.push({ ...image, url: data.signedUrl });
  }
  return signed;
}

export async function nicknameAvailable(nick) {
  const { data, error } = await db().rpc('nickname_available', { nick });
  if (error) throw error;
  return Boolean(data);
}

export async function signUp({ email, password, nickname, realName }) {
  const { data, error } = await db().auth.signUp({
    email,
    password,
    options: { data: { nickname, real_name: realName } },
  });
  if (error) throw error;
  return data;
}

export async function signIn(email, password) {
  const { data, error } = await db().auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await db().auth.signOut();
  if (error) throw error;
}

export async function updatePassword(password) {
  const { error } = await db().auth.updateUser({ password });
  if (error) throw error;
}

export async function createPost(fields) {
  const { data, error } = await db().from('posts').insert(fields).select('id').single();
  if (error) throw error;
  return data;
}

export async function updatePost(id, fields) {
  const { error } = await db().from('posts').update(fields).eq('id', id);
  if (error) throw error;
}

export async function deletePost(id) {
  const { error } = await db().from('posts').delete().eq('id', id);
  if (error) throw error;
}

export async function uploadPostImage(postId, file, sortOrder) {
  const sb = db();
  const ext = file.type === 'image/gif' ? 'gif' : 'jpg';
  const path = `${postId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('post-images').upload(path, file, {
    contentType: file.type || 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  const { data: row, error: rowError } = await sb
    .from('post_images')
    .insert({
      post_id: postId,
      storage_path: path,
      sort_order: sortOrder,
    })
    .select('id, storage_path')
    .single();
  if (rowError) {
    await sb.storage.from('post-images').remove([path]);
    throw rowError;
  }
  return row;
}

export async function deletePostImage(image) {
  const sb = db();
  const { error } = await sb.from('post_images').delete().eq('id', image.id);
  if (error) throw error;
  if (image.storage_path) await sb.storage.from('post-images').remove([image.storage_path]);
}

export async function createComment(postId, authorId, body) {
  const { error } = await db().from('comments').insert({ post_id: postId, author_id: authorId, body });
  if (error) throw error;
}

export async function updateComment(id, body) {
  const { error } = await db().from('comments').update({ body }).eq('id', id);
  if (error) throw error;
}

export async function deleteComment(id) {
  const { error } = await db().from('comments').delete().eq('id', id);
  if (error) throw error;
}

export async function updateNickname(id, nickname) {
  const { error } = await db().from('profiles').update({ nickname }).eq('id', id);
  if (error) throw error;
}

export async function approveMember(id, group) {
  const { error } = await db().from('profiles').update({ role: 'member', group_code: group }).eq('id', id);
  if (error) throw error;
}

export async function rejectMember(id) {
  const { error } = await db().from('profiles').update({ role: 'rejected' }).eq('id', id);
  if (error) throw error;
}

export async function removeMember(id) {
  const { error } = await db().rpc('remove_member', { target: id });
  if (error) throw error;
}

export async function fetchMembers() {
  const { data, error } = await db()
    .from('profiles')
    .select('id, login_id, nickname, real_name, role, group_code, created_at')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function createBoard(fields) {
  const { error } = await db().from('boards').insert(fields);
  if (error) throw error;
}

export async function updateBoard(id, fields) {
  const { error } = await db().from('boards').update(fields).eq('id', id);
  if (error) throw error;
}

export async function deleteBoard(id) {
  const { error } = await db().from('boards').delete().eq('id', id);
  if (error) throw error;
}

export async function createCategory(fields) {
  const { error } = await db().from('categories').insert(fields);
  if (error) throw error;
}

export async function updateCategory(id, fields) {
  const { error } = await db().from('categories').update(fields).eq('id', id);
  if (error) throw error;
}

export async function deleteCategory(id) {
  const { error } = await db().from('categories').delete().eq('id', id);
  if (error) throw error;
}

export async function saveSettings(fields) {
  const { error } = await db().from('site_settings').update(fields).eq('id', 1);
  if (error) throw error;
}

export async function uploadHero(file) {
  const sb = db();
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : file.type === 'image/gif' ? 'gif' : 'jpg';
  const path = `hero/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('site-public').upload(path, file, {
    contentType: file.type || 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function uploadBackground(file, slot) {
  const sb = db();
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : file.type === 'image/gif' ? 'gif' : 'jpg';
  const path = `background/${slot}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('site-public').upload(path, file, {
    contentType: file.type || 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function removeHero(path) {
  if (!path) return;
  const { error } = await db().storage.from('site-public').remove([path]);
  if (error) throw error;
}

export async function fetchUsage() {
  const { data, error } = await db().rpc('admin_usage');
  if (error) throw error;
  return data;
}

export async function recordVisit() {
  const { error } = await db().rpc('record_visit');
  if (error) throw error;
}

export async function fetchVisitLog() {
  const { data, error } = await db()
    .from('visit_log')
    .select('user_id, day, visits, last_at, profile:profiles!user_id(nickname, real_name, role)')
    .order('last_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => ({ ...row, profile: one(row.profile) }));
}

const FILE_COLUMNS = 'id, post_id, file_name, size_bytes, mime_type, storage_path, created_at, expires_at, expired';

// 표가 아직 없으면(SQL 실행 전) 빈 목록으로 처리합니다.
export async function fetchPostFiles(postId) {
  const { data, error } = await db()
    .from('post_files')
    .select(FILE_COLUMNS)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) {
    console.warn('post_files unavailable', error.message);
    return [];
  }
  return data || [];
}

export async function signFiles(files) {
  const sb = db();
  const out = [];
  for (const file of files || []) {
    if (file.expired || !file.storage_path) {
      out.push({ ...file });
      continue;
    }
    const { data, error } = await sb.storage
      .from('post-files')
      .createSignedUrl(file.storage_path, 60 * 60, { download: file.file_name || true });
    out.push({ ...file, url: !error && data?.signedUrl ? data.signedUrl : '' });
  }
  return out;
}

// XMLHttpRequest로 올려 진행률을 알려 줍니다.
async function uploadWithProgress(bucket, path, file, contentType, onProgress) {
  const sb = db();
  const { data } = await sb.auth.getSession();
  const token = data?.session?.access_token;
  if (!token || typeof XMLHttpRequest === 'undefined') {
    const { error } = await sb.storage.from(bucket).upload(path, file, { contentType, upsert: false });
    if (error) throw error;
    onProgress?.(1);
    return;
  }
  const base = String(window.SITE_CONFIG.url).replace(/\/$/, '');
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/storage/v1/object/${bucket}/${encoded}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', window.SITE_CONFIG.anonKey);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('cache-control', '3600');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(Math.min(1, event.loaded / event.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve();
        return;
      }
      let message = `업로드 실패 (${xhr.status})`;
      let statusCode = String(xhr.status);
      try {
        const body = JSON.parse(xhr.responseText || '{}');
        message = body.message || body.error || message;
        statusCode = String(body.statusCode || statusCode);
      } catch {
        // 응답이 JSON이 아니면 기본 문구
      }
      const error = new Error(message);
      error.status = xhr.status;
      error.statusCode = statusCode;
      reject(error);
    };
    xhr.onerror = () => reject(new Error('Failed to fetch'));
    xhr.ontimeout = () => reject(new Error('Failed to fetch'));
    xhr.send(file);
  });
}

export async function uploadPostFile(postId, file, { onProgress, contentType } = {}) {
  const sb = db();
  const path = `${postId}/${crypto.randomUUID()}`;
  const type = contentType || file.type || 'application/octet-stream';
  if (onProgress) {
    await uploadWithProgress('post-files', path, file, type, onProgress);
  } else {
    const { error } = await sb.storage.from('post-files').upload(path, file, {
      contentType: type,
      upsert: false,
    });
    if (error) throw error;
  }
  const { data: row, error: rowError } = await sb
    .from('post_files')
    .insert({
      post_id: postId,
      file_name: String(file.name || '파일').slice(0, 200),
      size_bytes: file.size,
      mime_type: file.type || contentType || null,
      storage_path: path,
    })
    .select('id, storage_path, file_name, mime_type')
    .single();
  if (rowError) {
    await sb.storage.from('post-files').remove([path]);
    throw rowError;
  }
  return row;
}

export async function deletePostFile(file) {
  const sb = db();
  const { error } = await sb.from('post_files').delete().eq('id', file.id);
  if (error) throw error;
  if (file.storage_path && !file.expired) await sb.storage.from('post-files').remove([file.storage_path]);
}

// 목록의 첨부 아이콘용. 표가 없으면 조용히 넘어갑니다.
export async function attachFileFlags(posts) {
  const ids = [...new Set((posts || []).map((post) => post.id).filter(Boolean))];
  if (!ids.length) return;
  const missing = (posts || []).some((post) => post.files === undefined);
  if (!missing) return;
  const { data, error } = await db().from('post_files').select('post_id, mime_type, file_name').in('post_id', ids);
  if (error) return;
  const map = new Map();
  for (const row of data || []) {
    if (!map.has(row.post_id)) map.set(row.post_id, []);
    map.get(row.post_id).push(row);
  }
  for (const post of posts) post.files = map.get(post.id) || [];
}
