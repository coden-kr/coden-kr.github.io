// 본문 안에 사진 위치를 저장하기 위한 표시.
// 한 줄 전체가 [[img:<post_images.id>]] 또는 [[img:new:<임시번호>]] 이면 그 자리에 사진을 보여 줍니다.
// 동영상은 같은 방식으로 [[vid:<post_files.id>]] 또는 [[vid:new:<임시번호>]] 로 자리를 저장합니다.
const MARK_RE = /^[ \t]*\[\[(img|vid):([A-Za-z0-9:_-]{1,80})\]\][ \t]*\r?$/;
const LOOSE_MARK_RE = /\[\[(?:img|vid):[^\]]*\]\]/g;

export function markerLine(key) {
  return '[[img:' + key + ']]';
}

export function videoMarkerLine(key) {
  return '[[vid:' + key + ']]';
}

export function markerKey(line) {
  const m = MARK_RE.exec(String(line ?? ''));
  return m ? m[2] : null;
}

// 표시 줄이면 { kind: 'img' | 'vid', key }, 아니면 null.
export function markerInfo(line) {
  const m = MARK_RE.exec(String(line ?? ''));
  if (!m) return null;
  return { kind: m[1], key: m[2] };
}

export function hasMarkers(body) {
  return String(body ?? '')
    .split('\n')
    .some((line) => markerKey(line) !== null);
}

// 목록 미리보기·검색 등에서 표시를 숨길 때 씁니다.
export function stripMarkers(body) {
  return String(body ?? '')
    .split('\n')
    .filter((line) => markerKey(line) === null)
    .join('\n')
    .replace(LOOSE_MARK_RE, '');
}

// 본문을 [{type:'text', text} | {type:'image', key} | {type:'video', key}] 조각으로 나눕니다.
// 같은 사진·영상을 두 번 가리키면 처음 것만 씁니다.
export function splitBody(body) {
  const segments = [];
  let buf = [];
  const seen = new Set();
  const flush = () => {
    segments.push({ type: 'text', text: buf.join('\n') });
    buf = [];
  };
  for (const line of String(body ?? '').split('\n')) {
    const info = markerInfo(line);
    if (info === null) {
      buf.push(line);
      continue;
    }
    flush();
    const id = info.kind + ':' + info.key;
    if (!seen.has(id)) {
      seen.add(id);
      segments.push({ type: info.kind === 'vid' ? 'video' : 'image', key: info.key });
    }
  }
  flush();
  return segments;
}

export function joinSegments(segments) {
  return segments
    .map((seg) =>
      seg.type === 'image' ? markerLine(seg.key) : seg.type === 'video' ? videoMarkerLine(seg.key) : seg.text,
    )
    .join('\n');
}

// 글 보기: 본문에 나오지 않은 사진(예전 글)은 예전처럼 맨 위에 보여 줍니다.
// 본문에 자리가 없는 동영상(표시 없이 올린 영상 첨부)은 본문 아래에 보여 줍니다.
export function layoutForView(body, images, videos = []) {
  const list = images || [];
  const vlist = videos || [];
  const byId = new Map(list.map((img) => [String(img.id), img]));
  const vById = new Map(vlist.map((v) => [String(v.id), v]));
  const segments = splitBody(body);
  const used = new Set();
  const usedVideos = new Set();
  const flow = [];
  for (const seg of segments) {
    if (seg.type === 'text') {
      flow.push(seg);
      continue;
    }
    if (seg.type === 'video') {
      const v = vById.get(seg.key);
      if (!v) continue; // 지워진 영상의 표시는 보이지 않게
      usedVideos.add(String(v.id));
      flow.push({ type: 'video', video: v });
      continue;
    }
    const img = byId.get(seg.key);
    if (!img) continue; // 지워진 사진의 표시는 보이지 않게
    used.add(String(img.id));
    flow.push({ type: 'image', image: img });
  }
  const top = list.filter((img) => !used.has(String(img.id)));
  const bottomVideos = vlist.filter((v) => !usedVideos.has(String(v.id)));
  return { top, flow, inline: used.size > 0 || usedVideos.size > 0, bottomVideos };
}

// 글 수정: 본문에 나오지 않은 사진은 예전 모습처럼 맨 위에 놓습니다.
// 본문에 나오지 않은 동영상은 맨 아래에 놓습니다.
export function blocksForEdit(body, images, videos = []) {
  const list = images || [];
  const vlist = videos || [];
  const byId = new Map(list.map((img) => [String(img.id), img]));
  const vById = new Map(vlist.map((v) => [String(v.id), v]));
  const segments = splitBody(body);
  const used = new Set();
  const usedVideos = new Set();
  const blocks = [];
  const pushText = (text) => {
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'text') last.text = last.text ? last.text + '\n' + text : text;
    else blocks.push({ type: 'text', text });
  };
  for (const seg of segments) {
    if (seg.type === 'text') {
      pushText(seg.text);
      continue;
    }
    if (seg.type === 'video') {
      const v = vById.get(seg.key);
      if (!v) continue;
      usedVideos.add(String(v.id));
      blocks.push({ type: 'video', key: String(v.id), kind: 'existing', id: v.id, url: v.url || '', file_name: v.file_name || '', expired: Boolean(v.expired) });
      continue;
    }
    const img = byId.get(seg.key);
    if (!img) continue;
    used.add(String(img.id));
    if (!blocks.length || blocks[blocks.length - 1].type !== 'text') blocks.push({ type: 'text', text: '' });
    blocks.push({ type: 'image', key: String(img.id), kind: 'existing', id: img.id, url: img.url || '' });
  }
  const top = list.filter((img) => !used.has(String(img.id)));
  const head = [];
  for (const img of top) {
    head.push({ type: 'text', text: '' });
    head.push({ type: 'image', key: String(img.id), kind: 'existing', id: img.id, url: img.url || '' });
  }
  const tail = [];
  for (const v of vlist) {
    if (usedVideos.has(String(v.id))) continue;
    tail.push({ type: 'video', key: String(v.id), kind: 'existing', id: v.id, url: v.url || '', file_name: v.file_name || '', expired: Boolean(v.expired) });
  }
  const all = [...head, ...blocks, ...tail];
  if (!all.length || all[0].type !== 'text') all.unshift({ type: 'text', text: '' });
  if (all[all.length - 1].type !== 'text') all.push({ type: 'text', text: '' });
  // 사진·영상 사이에는 항상 글 칸이 있도록
  const fixed = [];
  for (const block of all) {
    if (block.type !== 'text' && fixed.length && fixed[fixed.length - 1].type !== 'text') fixed.push({ type: 'text', text: '' });
    fixed.push(block);
  }
  return fixed;
}
