// 게시글 동영상: 첨부 파일(post_files) 저장소를 그대로 씁니다.
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;

const EXT_MIME = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  qt: 'video/quicktime',
  '3gp': 'video/3gpp',
  '3gpp': 'video/3gpp',
};

export function fileExt(name) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

// 고른 파일이 동영상인지. 휴대폰은 type이 비어 있을 때가 있어 확장자도 봅니다.
export function isVideoUpload(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  if (type.startsWith('video/')) return true;
  if (type && type !== 'application/octet-stream') return false;
  return Boolean(EXT_MIME[fileExt(file.name)]);
}

// 저장된 첨부(post_files 행)가 동영상인지.
export function isVideoAttachment(row) {
  if (!row) return false;
  const type = String(row.mime_type || '').toLowerCase();
  if (type.startsWith('video/')) return true;
  if (type && type !== 'application/octet-stream') return false;
  return Boolean(EXT_MIME[fileExt(row.file_name)]);
}

export function videoContentType(file) {
  const type = String(file?.type || '').toLowerCase();
  if (type.startsWith('video/')) return type;
  return EXT_MIME[fileExt(file?.name)] || 'video/mp4';
}
