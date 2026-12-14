// 본문 안에 사진 위치를 저장하기 위한 표시.
// 한 줄 전체가 [[img:<post_images.id>]] 또는 [[img:new:<임시번호>]] 이면 그 자리에 사진을 보여 줍니다.
const MARK_RE = /^[ \t]*\[\[img:([A-Za-z0-9:_-]{1,80})\]\][ \t]*\r?$/;
const LOOSE_MARK_RE = /\[\[img:[^\]]*\]\]/g;

export function markerLine(key) {
  return '[[img:' + key + ']]';
}

export function markerKey(line) {
  const m = MARK_RE.exec(String(line ?? ''));
  return m ? m[1] : null;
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

// 본문을 [{type:'text', text} | {type:'image', key}] 조각으로 나눕니다.
// 같은 사진을 두 번 가리키면 처음 것만 씁니다.
export function splitBody(body) {
  const segments = [];
  let buf = [];
  const seen = new Set();
  const flush = () => {
    segments.push({ type: 'text', text: buf.join('\n') });
    buf = [];
  };
  for (const line of String(body ?? '').split('\n')) {
    const key = markerKey(line);
    if (key === null) {
      buf.push(line);
      continue;
    }
    flush();
    if (!seen.has(key)) {
      seen.add(key);
      segments.push({ type: 'image', key });
    }
  }
  flush();
  return segments;
}

export function joinSegments(segments) {
  return segments
    .map((seg) => (seg.type === 'image' ? markerLine(seg.key) : seg.text))
    .join('\n');
}

// 글 보기: 본문에 나오지 않은 사진(예전 글)은 예전처럼 맨 위에 보여 줍니다.
export function layoutForView(body, images) {
  const list = images || [];
  const byId = new Map(list.map((img) => [String(img.id), img]));
  const segments = splitBody(body);
  const used = new Set();
  const flow = [];
  for (const seg of segments) {
    if (seg.type === 'text') {
      flow.push(seg);
      continue;
    }
    const img = byId.get(seg.key);
    if (!img) continue; // 지워진 사진의 표시는 보이지 않게
    used.add(String(img.id));
    flow.push({ type: 'image', image: img });
  }
  const top = list.filter((img) => !used.has(String(img.id)));
  return { top, flow, inline: used.size > 0 };
}

// 글 수정: 본문에 나오지 않은 사진은 예전 모습처럼 맨 위에 놓습니다.
export function blocksForEdit(body, images) {
  const list = images || [];
  const byId = new Map(list.map((img) => [String(img.id), img]));
  const segments = splitBody(body);
  const used = new Set();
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
  const all = [...head, ...blocks];
  if (!all.length || all[0].type !== 'text') all.unshift({ type: 'text', text: '' });
  if (all[all.length - 1].type !== 'text') all.push({ type: 'text', text: '' });
  // 사진 사이에는 항상 글 칸이 있도록
  const fixed = [];
  for (const block of all) {
    if (block.type === 'image' && fixed.length && fixed[fixed.length - 1].type === 'image') fixed.push({ type: 'text', text: '' });
    fixed.push(block);
  }
  return fixed;
}
