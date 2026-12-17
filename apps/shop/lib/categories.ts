import { normalize } from './format';

/** Biểu tượng & màu nền theo danh mục (khớp theo từ khóa trong tên, không dấu). */
const RULES: { kw: string[]; emoji: string; bg: [string, string] }[] = [
  { kw: ['bia', 'co con', 'ruou'], emoji: '🍺', bg: ['#fff4d6', '#ffe0a3'] },
  { kw: ['banh mi', 'banh tuoi'], emoji: '🥖', bg: ['#fdf0e0', '#f7d9b5'] },
  { kw: ['banh keo', 'snack', 'keo'], emoji: '🍪', bg: ['#fde8ef', '#f9c9d9'] },
  { kw: ['cham soc', 'ca nhan'], emoji: '🧴', bg: ['#e8f1fd', '#c9ddf8'] },
  { kw: ['gia vi', 'dau an'], emoji: '🧂', bg: ['#fdeee4', '#f8d0b8'] },
  { kw: ['gao', 'bot', 'ngu coc'], emoji: '🌾', bg: ['#f7f3e1', '#ebe0b3'] },
  { kw: ['hoa pham', 'giat', 'tay'], emoji: '🧺', bg: ['#e6f6f8', '#bfe6ec'] },
  { kw: ['mi', 'pho', 'chao'], emoji: '🍜', bg: ['#fff1de', '#fdd6a5'] },
  { kw: ['me', 'be'], emoji: '🍼', bg: ['#f1ebfd', '#dccdf8'] },
  { kw: ['giai khat', 'nuoc'], emoji: '🥤', bg: ['#e4f5fd', '#b9e3f7'] },
  { kw: ['rau', 'cu', 'trai cay', 'qua'], emoji: '🥬', bg: ['#e7f8e6', '#bfeabb'] },
  { kw: ['sua'], emoji: '🥛', bg: ['#eef4fb', '#d3e2f3'] },
  { kw: ['thit', 'ca tuoi', 'hai san'], emoji: '🥩', bg: ['#fde7e4', '#f8c3bb'] },
  { kw: ['dong lanh', 'hang mat', 'kem'], emoji: '🧊', bg: ['#e5f3fb', '#c2e1f4'] },
  { kw: ['do dung', 'gia dinh'], emoji: '🏠', bg: ['#eef3ea', '#d5e3c9'] },
  { kw: ['do hop', 'che bien'], emoji: '🥫', bg: ['#fdebe0', '#f6c9ad'] },
];

const FALLBACK = { emoji: '🛒', bg: ['#eaf6ee', '#c9e8d3'] as [string, string] };

export function categoryStyle(name: string | null | undefined) {
  const n = normalize(name ?? '');
  const words = ` ${n.replace(/[^a-z0-9 ]/g, ' ')} `;
  for (const r of RULES) {
    if (r.kw.some((k) => words.includes(` ${k} `) || (k.includes(' ') && n.includes(k)))) return r;
  }
  return FALLBACK;
}

export function categoryEmoji(name: string | null | undefined) {
  return categoryStyle(name).emoji;
}
