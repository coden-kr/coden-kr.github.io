const MAX_EDGE = 1600;
const QUALITY = 0.82;
const LIMIT = 2 * 1024 * 1024;

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close() {
          bitmap.close?.();
        },
      };
    } catch {
      // 일부 브라우저는 Image로 한 번 더 읽습니다.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
      el.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close() {},
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

export async function compressImage(file, { maxEdge = MAX_EDGE, limit = LIMIT } = {}) {
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error('이미지 파일만 올릴 수 있습니다.');
  }
  if (file.type === 'image/gif' && file.size <= 1_500_000) return file;

  const decoded = await decode(file);
  try {
    const scale = Math.min(1, maxEdge / Math.max(decoded.width, decoded.height, 1));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(decoded.source, 0, 0, width, height);

    let quality = QUALITY;
    let blob = await toBlob(canvas, quality);
    if (blob && blob.size > limit) {
      quality = 0.6;
      blob = await toBlob(canvas, quality);
    }
    if (!blob) throw new Error('이미지를 줄이지 못했습니다.');
    if (blob.size > limit) {
      throw new Error('사진이 너무 큽니다. 더 작은 사진을 골라 주세요.');
    }
    return new File([blob], `${crypto.randomUUID()}.jpg`, { type: 'image/jpeg' });
  } finally {
    decoded.close();
  }
}
