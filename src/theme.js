import { BG_IMAGE_FIELDS, isSafeImagePath } from './bgimages.js';
import { heroUrl } from './api.js';

// 관리자가 고르는 사이트 색. site_settings.theme(jsonb)에 저장됩니다.
export const THEME_FIELDS = [
  { key: 'bg', label: '바탕 배경색', cssVar: '--bg', fallback: '#efe6d6' },
  { key: 'ink', label: '글자색', cssVar: '--ink', fallback: '#1d1915' },
  { key: 'seal', label: '강조·버튼 색', cssVar: '--seal', fallback: '#9d2d2b' },
  { key: 'paper', label: '글·카드 배경색 (PC)', cssVar: '--paper', fallback: '#f7f1e6' },
  { key: 'comment', label: '댓글란 배경색', cssVar: '--comment-bg', fallback: '#e3ecf5' },
  { key: 'boardHead', label: '게시판 머리 배경색', cssVar: '--board-head-bg', fallback: '#e0d4bf' },
  { key: 'divider', label: '게시판 구분선 색', cssVar: '--board-divider', fallback: '#cdbfa8' },
];

export function isHexColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
}

function darken(hex, amount = 0.2) {
  const n = parseInt(hex.slice(1), 16);
  const parts = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c * (1 - amount)));
  return `#${parts.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function applyTheme(theme) {
  const root = document.documentElement;
  const saved = theme && typeof theme === 'object' && !Array.isArray(theme) ? theme : {};
  for (const field of THEME_FIELDS) {
    if (isHexColor(saved[field.key])) {
      root.style.setProperty(field.cssVar, saved[field.key].trim().toLowerCase());
    } else {
      root.style.removeProperty(field.cssVar);
    }
  }
  if (isHexColor(saved.seal)) {
    root.style.setProperty('--seal-dark', darken(saved.seal.trim()));
  } else {
    root.style.removeProperty('--seal-dark');
  }
  if (isHexColor(saved.bg)) {
    root.style.setProperty('--mhead-bg', rgba(saved.bg.trim(), 0.94));
  } else {
    root.style.removeProperty('--mhead-bg');
  }
}

export function readThemeForm(form) {
  const theme = {};
  for (const field of THEME_FIELDS) {
    const value = form.elements[field.key]?.value;
    if (isHexColor(value)) theme[field.key] = value.trim().toLowerCase();
  }
  return theme;
}

export function applyBgImages(theme) {
  const root = document.documentElement;
  const saved = theme && typeof theme === 'object' ? theme : {};
  for (const field of BG_IMAGE_FIELDS) {
    const path = saved[field.key];
    if (isSafeImagePath(path)) {
      root.style.setProperty(field.cssVar, `url("${heroUrl(path)}")`);
      root.classList.add(field.cls);
    } else {
      root.style.removeProperty(field.cssVar);
      root.classList.remove(field.cls);
    }
  }
}
