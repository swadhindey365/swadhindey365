import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const cardsDir = path.join(__dirname, 'cards');
const config = JSON.parse(await readFile(path.join(__dirname, 'config.json'), 'utf8'));
const { profile, about, stack, interests, links, colors } = config;

let SimpleIcons = {};
try {
  SimpleIcons = await import('simple-icons');
} catch {
  console.warn('simple-icons is not installed in this workspace; using the built-in square line-icon fallbacks.');
}

const W = 1280;
const HALF = 630;
const FONT = "JetBrains Mono, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace";
const esc = (value = '') => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const exists = async (file) => access(file).then(() => true).catch(() => false);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
function paletteSeven(stops) {
  const rgb = (hex) => hex.match(/[0-9a-f]{2}/gi).map((part) => parseInt(part, 16));
  const hex = (parts) => `#${parts.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;
  return Array.from({ length: 7 }, (_, i) => {
    const t = (i / 6) * (stops.length - 1);
    const left = Math.floor(t), right = Math.min(stops.length - 1, left + 1), frac = t - left;
    const a = rgb(stops[left]), b = rgb(stops[right]);
    return hex(a.map((value, channel) => value + (b[channel] - value) * frac));
  });
}
const shortHash = (text) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
const dateLabel = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const styleBlock = `
  <style>
    text { font-family: ${FONT}; }
    .sq { transform-box: fill-box; transform-origin: center; animation: square-cycle 12s linear infinite; animation-delay: var(--delay, 0s); }
    .pop { transform-box: fill-box; transform-origin: center; animation: pop-cycle 12s linear infinite; animation-delay: var(--delay, 0s); }
    .flip { transform-box: fill-box; transform-origin: center; transform-style: preserve-3d; animation: flip-cycle 12s linear infinite; animation-delay: var(--delay, 0s); }
    .drop { transform-box: fill-box; transform-origin: center; animation: drop-cycle 12s cubic-bezier(.2,.7,.2,1) infinite; animation-delay: var(--delay, 0s); }
    .cursor { animation: blink 1s steps(2, start) infinite; }
    .pulse { animation: pulse 1.8s ease-in-out infinite; }
    .sweep { animation: sweep 5.2s ease-in-out infinite; }
    .branch { stroke-dasharray: 520; stroke-dashoffset: 520; animation: branch-draw 12s ease-out infinite; }
    @keyframes square-cycle {
      0%, 4% { opacity: 0; transform: scale(.48); }
      24%, 79% { opacity: 1; transform: scale(1); }
      89%, 100% { opacity: 0; transform: scale(.48); }
    }
    @keyframes pop-cycle {
      0%, 5% { opacity: 0; transform: scale(.35); }
      30%, 80% { opacity: 1; transform: scale(1); }
      90%, 100% { opacity: 0; transform: scale(.35); }
    }
    @keyframes flip-cycle {
      0%, 5% { opacity: 0; transform: perspective(300px) rotateY(88deg) scale(.88); }
      30%, 80% { opacity: 1; transform: perspective(300px) rotateY(0) scale(1); }
      90%, 100% { opacity: 0; transform: perspective(300px) rotateY(-88deg) scale(.88); }
    }
    @keyframes drop-cycle {
      0%, 5% { opacity: 0; transform: translateY(-22px) scale(.92); }
      25%, 80% { opacity: 1; transform: translateY(0) scale(1); }
      90%, 100% { opacity: 0; transform: translateY(12px) scale(.92); }
    }
    @keyframes blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
    @keyframes pulse { 0%, 100% { opacity: .45; transform: scale(.85); } 50% { opacity: 1; transform: scale(1.12); } }
    @keyframes sweep { 0%, 18% { transform: translateX(-450px); opacity: 0; } 35% { opacity: .55; } 64% { transform: translateX(740px); opacity: 0; } 100% { transform: translateX(740px); opacity: 0; } }
    @keyframes branch-draw { 0%, 6% { stroke-dashoffset: 520; } 34%, 82% { stroke-dashoffset: 0; } 92%, 100% { stroke-dashoffset: 520; } }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
      .sq, .pop, .flip, .drop { opacity: 1 !important; transform: none !important; }
      .branch { stroke-dashoffset: 0 !important; }
      .cursor, .pulse { opacity: 1 !important; }
    }
  </style>`;

function svgDoc(title, width, height, theme, body) {
  const c = colors[theme];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">${esc(title)}</title><desc id="desc">Animated square-grid GitHub profile card for ${esc(profile.name)}.</desc>
  ${styleBlock}
  <rect width="${width}" height="${height}" rx="12" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>
  ${body}
</svg>`;
}

function label(x, y, text, c, size = 15, extra = '') {
  return `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" ${extra}>${esc(text)}</text>`;
}

function square(x, y, size, fill, order = 0, total = 1, radius = 2, cls = 'sq', extra = '') {
  const delay = (total <= 1 ? 0 : (order / (total - 1)) * 3.7).toFixed(3);
  return `<rect class="${cls}" x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="${fill}" style="--delay:${delay}s" ${extra}/>`;
}

function sampleBadge(c, x = 0, y = 0) {
  return `<g><rect x="${x}" y="${y - 17}" width="118" height="24" rx="6" fill="${c.accentSoft}" opacity=".72"/><text x="${x + 10}" y="${y}" fill="${c.text}" font-size="11" letter-spacing=".4">SAMPLE DATA</text></g>`;
}

const glyphs = {
  S: ['01111','10000','10000','01110','00001','00001','11110'],
  W: ['10001','10001','10001','10101','10101','11011','10001'],
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['11111','00100','00100','00100','00100','00100','11111'],
  N: ['10001','11001','11001','10101','10011','10011','10001']
};

async function makeAvatarGrid(theme) {
  const avatar = path.join(__dirname, 'avatar.jpg');
  const c = colors[theme];
  const palette = paletteSeven(c.squares);
  const size = 40;
  let cells = [];
  if (await exists(avatar)) {
    const { data, info } = await sharp(avatar)
      .rotate()
      .resize(size, size, { fit: 'cover', position: 'attention' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const at = (x, y) => {
      const i = (y * info.width + x) * info.channels;
      return [data[i], data[i + 1], data[i + 2]];
    };
    const edge = [at(0, 0), at(size - 1, 0), at(0, size - 1), at(size - 1, size - 1)];
    const bg = [0, 1, 2].map((channel) => edge.reduce((sum, p) => sum + p[channel], 0) / edge.length);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p = at(x, y);
        const distance = Math.sqrt(p.reduce((sum, value, i) => sum + (value - bg[i]) ** 2, 0));
        const luminance = (p[0] * .2126 + p[1] * .7152 + p[2] * .0722) / 255;
        if (distance < 32) cells.push({ x, y, level: -1 });
        else cells.push({ x, y, level: clamp(Math.round(luminance * 6), 0, 6) });
      }
    }
  } else {
    // Honest fallback: a pixel "S" monogram, not a fabricated portrait.
    const glyph = glyphs.S;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = Math.floor((x - 10) / 4);
        const gy = Math.floor((y - 6) / 4);
        const lit = x >= 10 && x < 30 && y >= 6 && y < 34 && glyph[gy]?.[gx] === '1';
        cells.push({ x, y, level: lit ? clamp(2 + ((x + y) % 3), 0, 4) : -1 });
      }
    }
  }
  const cell = 7.0, gap = 1.6, startX = 58, startY = 52;
  let body = '';
  const total = cells.length;
  cells.forEach((p, i) => {
    if (p.level < 0) return;
    let level = p.level;
    if (theme === 'dark') level = 6 - level;
    const fill = palette[level];
    body += square(startX + p.x * (cell + gap), startY + p.y * (cell + gap), cell, fill, i, total, 2.2);
  });
  return { body, hasPhoto: await exists(avatar) };
}

function drawPixelName(c) {
  const cell = 8.4, gap = 2.0, charGap = 9.0;
  const startX = 535, startY = 111;
  let body = '';
  const letters = [...profile.name.toUpperCase()];
  let order = 0;
  // Faint random contribution cells sit underneath the name before the letters illuminate.
  letters.forEach((ch, ci) => {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) {
      const seed = (ci * 19 + x * 13 + y * 7) % 17;
      if (seed < 8) {
        const px = startX + ci * (5 * (cell + gap) + charGap) + x * (cell + gap);
        const py = startY + y * (cell + gap);
        body += `<rect x="${px}" y="${py}" width="${cell}" height="${cell}" rx="1.4" fill="${c.squares[seed % 3]}" opacity=".18"/>`;
      }
    }
  });
  const total = letters.reduce((sum, ch) => sum + (glyphs[ch] ?? []).join('').split('1').length - 1, 0) || 1;
  letters.forEach((ch, ci) => {
    const glyph = glyphs[ch] ?? glyphs.S;
    glyph.forEach((row, y) => [...row].forEach((bit, x) => {
      if (bit !== '1') return;
      const fill = c.squares[4];
      body += square(startX + ci * (5 * (cell + gap) + charGap) + x * (cell + gap), startY + y * (cell + gap), cell, fill, order++, total, 1.4);
    }));
  });
  const cursorX = startX + letters.length * (5 * (cell + gap) + charGap) - charGap + 5;
  body += `<rect class="cursor" x="${cursorX}" y="${startY + 7}" width="9" height="62" rx="2" fill="${c.accent}"/>`;
  body += `<rect class="sweep" x="${startX - 15}" y="${startY - 9}" width="115" height="86" fill="url(#nameSweep)" opacity=".10"/>`;
  return `<defs><linearGradient id="nameSweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.card}" stop-opacity="0"/><stop offset=".5" stop-color="${c.squares[4]}" stop-opacity=".20"/><stop offset="1" stop-color="${c.card}" stop-opacity="0"/></linearGradient></defs>${body}`;
}

async function renderHeader(theme) {
  const c = colors[theme];
  const avatar = await makeAvatarGrid(theme);
  const avatarNote = avatar.hasPhoto ? '40 × 40 PHOTO PIXEL GRID' : 'ADD profile/avatar.jpg';
  const body = `
    <text x="58" y="30" fill="${c.muted}" font-size="11" letter-spacing="2.1">CONTRIBUTION-STYLE IDENTITY GRID</text>
    <rect x="42" y="39" width="430" height="375" rx="18" fill="${c.accentSoft}" opacity=".12"/>
    <g filter="url(#glow)">${avatar.body}</g>
    <defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="13" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    ${label(58, 405, avatarNote, c.muted, 11, 'letter-spacing="1.2"')}
    ${drawPixelName(c)}
    ${label(535, 245, profile.role, c.text, 17)}
    ${label(535, 285, profile.tagline, c.accent, 17)}
    <rect x="535" y="318" width="5" height="5" rx="1" fill="${c.accent}"/>
    ${label(550, 324, profile.location.toUpperCase(), c.muted, 12, 'letter-spacing="2"')}
    ${label(535, 370, 'CSE  /  AI + ML  /  RESEARCH', c.muted, 12, 'letter-spacing="1.3"')}
    <g opacity=".85">${Array.from({ length: 11 }, (_, i) => square(1050 + (i % 6) * 24, 64 + Math.floor(i / 6) * 24, 13, c.squares[(i * 3) % 5], i, 11, 2)).join('')}</g>
  `;
  return svgDoc(`${profile.name} — GitHub profile header`, W, 420, theme, body);
}

function renderAbout(theme) {
  const c = colors[theme];
  const x0 = 110;
  let body = `
    ${label(42, 54, 'ABOUT  /  git log --graph', c.text, 20)}
    ${label(42, 82, 'A short commit history of what I am learning and building.', c.muted, 12)}
    <path class="branch" d="M64 112 V326" fill="none" stroke="${c.accent}" stroke-width="3" stroke-linecap="round"/>
  `;
  about.forEach((item, i) => {
    const y = 136 + i * 53;
    const hash = shortHash(item.message);
    body += `
      <rect x="58" y="${y - 10}" width="12" height="12" rx="2" fill="${c.card}" stroke="${c.accent}" stroke-width="3"/>
      <text x="${x0}" y="${y}" fill="${c.accent}" font-size="13">${hash}</text>
      <text x="${x0 + 84}" y="${y}" fill="${c.text}" font-size="14">${esc(item.message)}</text>
      <text x="1125" y="${y}" text-anchor="end" fill="${c.muted}" font-size="11">${esc(item.date.toUpperCase())}</text>
      ${i === 0 ? `<text x="${x0}" y="${y + 17}" fill="${c.muted}" font-size="10">(HEAD -&gt; main)</text>` : ''}
    `;
  });
  body += `
    <rect x="42" y="326" width="11" height="11" rx="2" fill="${c.accent}" class="pulse"/>
    ${label(64, 337, profile.status, c.accent, 12)}
    ${label(1192, 337, 'WORKING TREE: CLEAN', c.muted, 10, 'text-anchor="end" letter-spacing="1"')}
  `;
  return svgDoc('About — git log graph', W, 365, theme, body);
}

function renderInterests(theme) {
  const c = colors[theme];
  let body = `${label(42, 52, 'INTERESTS', c.text, 20)}${label(42, 77, 'The questions and fields I keep coming back to.', c.muted, 12)}`;
  const widths = [250, 225, 205, 210, 190];
  let x = 42;
  interests.forEach((name, i) => {
    const width = widths[i] ?? 190;
    const y = 99;
    body += `<g class="pop" style="--delay:${(i * .45).toFixed(2)}s"><rect x="${x}" y="${y}" width="${width}" height="42" rx="21" fill="${c.accentSoft}" opacity=".35" stroke="${c.border}"/><rect x="${x + 13}" y="${y + 13}" width="15" height="15" rx="3" fill="${c.squares[(i + 2) % 5]}"/><text x="${x + 39}" y="${y + 27}" fill="${c.text}" font-size="12">${esc(name)}</text></g>`;
    x += width + 12;
  });
  return svgDoc('Research interests', W, 164, theme, body);
}

function iconInfo(key) {
  return SimpleIcons[key] ?? null;
}

function lineLogo(x, y, size, c, title = '') {
  const s = size;
  return `<g transform="translate(${x} ${y})" stroke="${c.accent}" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="${esc(title)}"><rect x="3" y="3" width="${s - 6}" height="${s - 6}" rx="8"/><path d="M${s * .27} ${s * .35} H${s * .72} M${s * .27} ${s * .5} H${s * .72} M${s * .27} ${s * .65} H${s * .55}"/></g>`;
}

function brandLogo(key, x, y, size, c) {
  const icon = iconInfo(key);
  if (!icon?.path) return lineLogo(x, y, size, c, key);
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icon.path}" fill="${c.squares[4]}"/></svg>`;
}

function renderStack(theme) {
  const c = colors[theme];
  const tileW = 145, tileH = 124, gapX = 10, gapY = 13, startX = 42, startY = 91;
  let body = `${label(42, 53, 'STACK  /  16 TOOLS', c.text, 20)}${label(42, 76, 'The tools I use to learn, experiment and build.', c.muted, 12)}`;
  stack.forEach((item, i) => {
    const x = startX + (i % 8) * (tileW + gapX);
    const y = startY + Math.floor(i / 8) * (tileH + gapY);
    body += `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${c.card}" stroke="${c.border}"/>`;
    body += `<g class="flip" style="--delay:${(i * .13).toFixed(2)}s">${brandLogo(item.icon, x + 51, y + 17, 42, c)}<rect x="${x + 10}" y="${y + 73}" width="${tileW - 20}" height="7" rx="3" fill="${c.gridEmpty}"/><rect x="${x + 10}" y="${y + 73}" width="${Math.max(18, (tileW - 20) * (.35 + (i % 5) * .12))}" height="7" rx="3" fill="${c.squares[(i % 4) + 1]}"/></g>`;
    body += `<text x="${x + tileW / 2}" y="${y + 105}" text-anchor="middle" fill="${c.text}" font-size="12">${esc(item.name)}</text>`;
  });
  return svgDoc('Technology stack — 16 tools', W, 365, theme, body);
}

const sampleContribDays = () => {
  const now = new Date();
  const days = [];
  for (let i = 364; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const day = 364 - i;
    let count = ((day * 17 + Math.floor(day / 8) * 13) % 11 < 5) ? ((day * 7) % 4) + 1 : 0;
    if (i < 4) count = 1 + (i % 3);
    if (i >= 170 && i < 188) count = 1 + (i % 4);
    days.push({ date: key, count });
  }
  return days;
};

function streakStats(days) {
  let best = { count: 0, start: null, end: null };
  let run = { count: 0, start: null, end: null };
  for (const day of days) {
    if (day.count > 0) {
      if (!run.count) run.start = day.date;
      run.count += 1;
      run.end = day.date;
      if (run.count > best.count) best = { ...run };
    } else run = { count: 0, start: null, end: null };
  }
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let current = 0;
  let i = days.length - 1;
  if (days[i]?.date === today && days[i]?.count === 0) i--;
  if (days[i]?.date === yesterday || days[i]?.date === today) {
    for (; i >= 0 && days[i].count > 0; i--) current++;
  }
  return { best, current };
}

function normalizeData() {
  const sampleDays = sampleContribDays();
  return {
    sample: true,
    fetchedAt: null,
    stats: { commits: 128, pullRequests: 8, issues: 14, stars: 24, repos: 12 },
    contributions: { total: sampleDays.reduce((sum, day) => sum + day.count, 0), days: sampleDays },
    languages: [
      { name: 'Python', bytes: 540 },
      { name: 'Jupyter Notebook', bytes: 170 },
      { name: 'JavaScript', bytes: 120 },
      { name: 'HTML', bytes: 90 },
      { name: 'CSS', bytes: 80 }
    ],
    repos: []
  };
}

async function readGitHubData() {
  const file = path.join(__dirname, 'data', 'github.json');
  if (!(await exists(file))) return normalizeData();
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    return { ...normalizeData(), ...data, sample: false };
  } catch (error) {
    console.warn(`Could not read profile/data/github.json: ${error.message}. Rendering sample metrics.`);
    return normalizeData();
  }
}

function renderStats(theme, data) {
  const c = colors[theme];
  const stats = [
    ['COMMITS', data.stats.commits],
    ['PULL REQUESTS', data.stats.pullRequests],
    ['ISSUES', data.stats.issues],
    ['STARS', data.stats.stars],
    ['REPOS', data.stats.repos]
  ];
  const max = Math.max(1, ...stats.map((s) => s[1]));
  let body = `${label(26, 48, 'GITHUB STATS', c.text, 18)}${data.sample ? sampleBadge(c, 485, 47) : label(485, 47, 'LAST 365 DAYS', c.muted, 10)}`;
  const baseY = 284;
  stats.forEach(([name, value], i) => {
    const x = 37 + i * 116;
    const blocks = clamp(Math.round(2 + Math.log1p(value) / Math.log1p(max) * 8), 2, 10);
    const blockW = 39, blockH = 14, blockGap = 4;
    const height = blocks * (blockH + blockGap) - blockGap;
    body += `<text x="${x + blockW / 2}" y="${baseY - height - 23}" text-anchor="middle" fill="${c.text}" font-size="20">${Number(value).toLocaleString('en-US')}</text>`;
    for (let j = 0; j < blocks; j++) {
      body += square(x, baseY - (j + 1) * (blockH + blockGap), blockW, c.squares[Math.min(4, 1 + Math.floor((j / Math.max(1, blocks - 1)) * 3))], i * 11 + j, 50, 3, 'drop');
    }
    body += `<text x="${x + blockW / 2}" y="310" text-anchor="middle" fill="${c.muted}" font-size="9">${name}</text>`;
  });
  return svgDoc('GitHub activity statistics', HALF, 340, theme, body);
}

function languagePercentages(languages) {
  const all = [...languages].filter((x) => x.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  if (!all.length) return [];
  const chosen = all.slice(0, 4);
  const otherBytes = all.slice(4).reduce((sum, lang) => sum + lang.bytes, 0);
  if (otherBytes > 0) chosen.push({ name: 'Other', bytes: otherBytes, color: '#8FAE97' });
  const total = chosen.reduce((sum, lang) => sum + lang.bytes, 0);
  const values = chosen.map((lang) => ({ ...lang, raw: (lang.bytes / total) * 100, percent: Math.floor((lang.bytes / total) * 100) }));
  let remaining = 100 - values.reduce((sum, lang) => sum + lang.percent, 0);
  const byRemainder = [...values].sort((a, b) => (b.raw - b.percent) - (a.raw - a.percent));
  for (let i = 0; i < remaining; i++) byRemainder[i % byRemainder.length].percent++;
  return values.sort((a, b) => b.bytes - a.bytes);
}

function renderLanguages(theme, data) {
  const c = colors[theme];
  const items = languagePercentages(data.languages);
  let squares = [];
  items.forEach((item, i) => {
    for (let j = 0; j < item.percent; j++) squares.push({ item, color: c.squares[Math.max(1, 4 - Math.min(3, i))] });
  });
  while (squares.length < 100) squares.push({ item: { name: 'Unallocated' }, color: c.gridEmpty });
  squares = squares.slice(0, 100);
  let body = `${label(26, 48, 'LANGUAGES', c.text, 18)}${data.sample ? sampleBadge(c, 485, 47) : label(485, 47, 'BYTE SHARE', c.muted, 10)}`;
  squares.forEach((entry, i) => {
    const x = 30 + (i % 10) * 21;
    const y = 90 + Math.floor(i / 10) * 21;
    const level = entry.item.name === 'Unallocated' ? 0 : c.squares.length - 1;
    const fill = entry.item.name === 'Unallocated' ? c.gridEmpty : c.squares[Math.max(1, 4 - Math.min(3, items.findIndex((x) => x.name === entry.item.name)))];
    body += square(x, y, 16, fill, i, 100, 3);
  });
  items.forEach((item, i) => {
    const y = 107 + i * 36;
    const fill = c.squares[Math.max(1, 4 - Math.min(3, i))];
    body += `<rect x="266" y="${y - 11}" width="9" height="9" rx="2" fill="${fill}"/><text x="286" y="${y - 2}" fill="${c.text}" font-size="11">${esc(item.name)}</text><text x="590" y="${y - 2}" text-anchor="end" fill="${c.muted}" font-size="11">${item.percent}%</text>`;
  });
  return svgDoc('Programming language share', HALF, 340, theme, body);
}

function renderStreak(theme, data) {
  const c = colors[theme];
  const days = [...data.contributions.days].sort((a, b) => a.date.localeCompare(b.date)).slice(-371);
  const streak = streakStats(days);
  const longestDates = new Set();
  if (streak.best.start && streak.best.end) {
    for (const d of days) if (d.date >= streak.best.start && d.date <= streak.best.end && d.count > 0) longestDates.add(d.date);
  }
  const dayMap = new Map(days.map((d) => [d.date, d]));
  const lastDate = days.at(-1)?.date ? new Date(`${days.at(-1).date}T00:00:00Z`) : new Date();
  const start = new Date(lastDate);
  start.setUTCDate(start.getUTCDate() - 370);
  start.setUTCHours(0, 0, 0, 0);
  const graphDays = [];
  for (let i = 0; i < 371; i++) {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    graphDays.push(dayMap.get(key) ?? { date: key, count: 0 });
  }
  const first = graphDays[0];
  const firstDate = new Date(`${first.date}T00:00:00Z`);
  const offset = firstDate.getUTCDay();
  const cell = 10, gap = 3, gridX = 62, gridY = 145;
  let body = `${label(36, 52, 'CONTRIBUTION STREAK', c.text, 20)}${data.sample ? sampleBadge(c, 1118, 51) : label(1118, 51, 'LAST 12 MONTHS', c.muted, 10)}`;
  const monthNames = new Set();
  graphDays.forEach((day, i) => {
    const date = new Date(`${day.date}T00:00:00Z`);
    if (date.getUTCDate() <= 7) {
      const week = Math.floor((i + offset) / 7);
      if (!monthNames.has(date.getUTCMonth())) {
        monthNames.add(date.getUTCMonth());
        body += `<text x="${gridX + week * (cell + gap)}" y="130" fill="${c.muted}" font-size="9">${date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`;
      }
    }
  });
  body += `<text x="30" y="160" fill="${c.muted}" font-size="9">M</text><text x="30" y="186" fill="${c.muted}" font-size="9">W</text><text x="30" y="212" fill="${c.muted}" font-size="9">F</text>`;
  graphDays.forEach((day, i) => {
    const col = Math.floor((i + offset) / 7);
    const row = (i + offset) % 7;
    const level = day.count === 0 ? 0 : day.count < 3 ? 1 : day.count < 6 ? 2 : day.count < 10 ? 3 : 4;
    let fill = day.count === 0 ? c.gridEmpty : c.squares[level];
    if (longestDates.has(day.date)) fill = c.squares[4];
    body += square(gridX + col * (cell + gap), gridY + row * (cell + gap), cell, fill, i, graphDays.length, 2, 'sq', `aria-label="${day.date}: ${day.count} contributions"`);
  });
  const rightX = 900;
  body += `<line x1="858" y1="100" x2="858" y2="300" stroke="${c.border}" stroke-width="2"/>`;
  const metric = (y, name, val, detail) => `<text x="${rightX}" y="${y}" fill="${c.muted}" font-size="11" letter-spacing="1">${name}</text><text x="${rightX}" y="${y + 34}" fill="${c.text}" font-size="27">${Number(val).toLocaleString('en-US')}</text><text x="${rightX}" y="${y + 53}" fill="${c.muted}" font-size="10">${detail}</text>`;
  body += metric(126, 'TOTAL CONTRIBUTIONS', data.contributions.total, 'in the displayed year');
  body += metric(202, 'CURRENT STREAK', streak.current, 'consecutive days');
  body += metric(278, 'LONGEST STREAK', streak.best.count, streak.best.start ? `${dateLabel(streak.best.start)} – ${dateLabel(streak.best.end)}` : 'no streak recorded');
  body += `<text x="62" y="316" fill="${c.muted}" font-size="10">LESS</text>`;
  c.squares.forEach((fill, i) => { body += `<rect x="${106 + i * 16}" y="304" width="10" height="10" rx="2" fill="${fill}"/>`; });
  body += `<text x="180" y="316" fill="${c.muted}" font-size="10">MORE</text>`;
  return svgDoc('Contribution calendar and streak', W, 340, theme, body);
}

function renderProjectsHeading(theme) {
  const c = colors[theme];
  return svgDoc('Projects', W, 120, theme, `
    ${label(42, 52, 'PROJECTS', c.text, 21)}
    ${label(42, 80, 'Four recently updated public repositories · live from the GitHub API', c.muted, 12)}
    <rect x="1113" y="45" width="123" height="24" rx="6" fill="${c.accentSoft}" opacity=".55"/>
    ${label(1125, 61, 'RECENT WORK', c.text, 10, 'letter-spacing=".8"')}
  `);
}

function renderProjectCard(theme, repo, i) {
  const c = colors[theme];
  const title = repo.name;
  const desc = repo.description || `A public repository named ${title.replace(/[-_]/g, ' ')}.`;
  const tags = (repo.topics ?? []).slice(0, 5);
  let body = `${label(28, 48, `0${i + 1}  /  REPOSITORY`, c.muted, 10, 'letter-spacing="1.2"')}`;
  body += `<text x="28" y="91" fill="${c.text}" font-size="20">${esc(title)}</text>`;
  body += `<foreignObject x="28" y="110" width="570" height="76"><div xmlns="http://www.w3.org/1999/xhtml" style="font-family:${FONT};font-size:12px;line-height:1.6;color:${c.muted};">${esc(desc)}</div></foreignObject>`;
  const languageColor = c.squares[3];
  body += `<circle cx="34" cy="217" r="5" fill="${languageColor}"/><text x="48" y="221" fill="${c.text}" font-size="11">${esc(repo.language ?? 'Other')}</text>`;
  let x = 28;
  tags.forEach((tag) => {
    const width = Math.max(54, tag.length * 7 + 19);
    body += `<rect x="${x}" y="240" width="${width}" height="25" rx="12" fill="${c.accentSoft}" opacity=".35" stroke="${c.border}"/><text x="${x + width / 2}" y="256" text-anchor="middle" fill="${c.text}" font-size="9">${esc(tag)}</text>`;
    x += width + 8;
  });
  if (!tags.length) body += label(28, 256, 'NO TOPICS YET', c.muted, 9, 'letter-spacing=".9"');
  body += `<text x="598" y="282" text-anchor="end" fill="${c.accent}" font-size="10">OPEN REPOSITORY  ↗</text>`;
  return svgDoc(`Project ${title}`, HALF, 300, theme, body);
}

function renderProjectsEmpty(theme) {
  const c = colors[theme];
  return svgDoc('Projects awaiting repository data', W, 166, theme, `
    <rect x="32" y="30" width="1216" height="106" rx="10" fill="${c.gridEmpty}" stroke="${c.border}" stroke-dasharray="5 6"/>
    ${label(58, 72, 'NO REPOSITORY DATA FETCHED YET', c.text, 14, 'letter-spacing="1"')}
    ${label(58, 103, 'Connect GitHub data to display your four latest public repositories.', c.muted, 12)}
  `);
}

function renderLink(theme, item, i) {
  const c = colors[theme];
  const logo = item.icon === 'mail' ? `<g transform="translate(24 25)" fill="none" stroke="${c.squares[4]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="2" width="36" height="25" rx="4"/><path d="m3 5 16 12L35 5"/></g>` : brandLogo(item.icon, 23, 19, 38, c);
  return svgDoc(`${item.label} contact link`, 290, 86, theme, `
    <rect x="12" y="12" width="266" height="62" rx="10" fill="${c.card}" stroke="${c.border}"/>
    <g class="pop" style="--delay:${(i * .3).toFixed(2)}s">${logo}</g>
    <text x="78" y="52" fill="${c.text}" font-size="14">${esc(item.label)}</text>
    <rect x="239" y="37" width="8" height="8" rx="2" fill="${c.accent}"/>
  `);
}

function renderDivider(theme) {
  const c = colors[theme];
  let body = '';
  for (let i = 0; i < 88; i++) {
    const fill = c.squares[1 + (i % 4)];
    body += square(8 + i * 14.4, 8, 8, fill, i, 88, 2, 'sq');
  }
  return svgDoc('Animated square ripple divider', W, 24, theme, body);
}

function renderFooter(theme) {
  const c = colors[theme];
  let body = `${label(38, 48, '$ git push origin main', c.text, 13)}${label(1240, 48, 'Everything up-to-date', c.accent, 13, 'text-anchor="end"')}`;
  for (let i = 0; i < 64; i++) body += square(38 + i * 18.8, 68, 11, c.squares[(i % 4) + 1], i, 64, 2);
  return svgDoc('Git push footer', W, 102, theme, body);
}

function picture(name, alt, width = '100%') {
  const style = `display:block;width:${width};height:auto`;
  const dark = `<img src="profile/cards/${name}-dark.svg#gh-dark-mode-only" width="${width}" alt="${esc(alt)}" style="${style}">`;
  const light = `<img src="profile/cards/${name}-light.svg#gh-light-mode-only" width="${width}" alt="${esc(alt)}" style="${style}">`;
  return dark + light;
}
function linkedPicture(name, alt, url, width = '100%') {
  return `<a href="${esc(url)}">${picture(name, alt, width)}</a>`;
}

function tableRow(items, width = '49%') {
  return `<table width="100%" role="presentation"><tr>${items.map((item) => `<td width="${width}" valign="top">${item}</td>`).join('')}</tr></table>`;
}

function writeReadme(data) {
  const divider = picture('divider', 'Animated green square divider');
  const rows = [];
  rows.push('<p align="center">' + picture('header', 'SWADHIN — CSE student, AI and Machine Learning enthusiast, aspiring researcher in Bangladesh') + '</p>');
  rows.push('<p align="center">' + picture('about', 'About Swadhin shown as a git commit history') + '</p>');
  rows.push('<p align="center">' + divider + '</p>');
  rows.push('<p align="center">' + picture('interests', 'Research interests: Artificial Intelligence, Machine Learning, Deep Learning, Computer Vision and Explainable AI') + '</p>');
  rows.push('<p align="center">' + divider + '</p>');
  rows.push('<p align="center">' + picture('stack', 'Sixteen technology and development tools') + '</p>');
  rows.push('<p align="center">' + divider + '</p>');
  rows.push(tableRow([picture('stats', 'GitHub statistics: commits, pull requests, issues, stars and repositories'), picture('languages', 'Programming language percentage grid') ]));
  rows.push('<p align="center">' + divider + '</p>');
  rows.push('<p align="center">' + picture('streak', 'GitHub contribution calendar, current streak and longest streak') + '</p>');
  rows.push('<p align="center">' + divider + '</p>');
  rows.push('<p align="center">' + picture('projects-heading', 'Projects — four recently updated public repositories') + '</p>');
  if (data.repos?.length) {
    for (let i = 0; i < data.repos.length; i += 2) {
      const cells = data.repos.slice(i, i + 2).map((repo, j) => linkedPicture(`project-${i + j + 1}`, `${repo.name}: ${repo.description}`, repo.url));
      if (cells.length === 1) cells.push('');
      rows.push(tableRow(cells));
    }
  } else {
    rows.push('<p align="center">' + picture('projects-empty', 'Repository data has not been fetched yet') + '</p>');
  }
  rows.push('<p align="center">' + divider + '</p>');
  rows.push(tableRow(links.map((item, i) => linkedPicture(`link-${i + 1}`, `${item.label} profile link`, item.url)), '23%'));
  rows.push('<p align="center">' + divider + '</p>');
  rows.push('<p align="center">' + picture('footer', 'Git push origin main — Everything up-to-date') + '</p>');
  rows.push('\n<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->');
  return `# ${profile.name}\n\n${rows.join('\n\n')}\n`;
}

const data = await readGitHubData();
await mkdir(cardsDir, { recursive: true });
const files = {};
for (const theme of ['light', 'dark']) {
  files[`header-${theme}.svg`] = await renderHeader(theme);
  files[`about-${theme}.svg`] = renderAbout(theme);
  files[`interests-${theme}.svg`] = renderInterests(theme);
  files[`stack-${theme}.svg`] = renderStack(theme);
  files[`stats-${theme}.svg`] = renderStats(theme, data);
  files[`languages-${theme}.svg`] = renderLanguages(theme, data);
  files[`streak-${theme}.svg`] = renderStreak(theme, data);
  files[`projects-heading-${theme}.svg`] = renderProjectsHeading(theme);
  files[`projects-empty-${theme}.svg`] = renderProjectsEmpty(theme);
  files[`divider-${theme}.svg`] = renderDivider(theme);
  files[`footer-${theme}.svg`] = renderFooter(theme);
  links.forEach((item, i) => { files[`link-${i + 1}-${theme}.svg`] = renderLink(theme, item, i); });
  if (data.repos?.length) data.repos.slice(0, 4).forEach((repo, i) => { files[`project-${i + 1}-${theme}.svg`] = renderProjectCard(theme, repo, i); });
}

for (const [name, content] of Object.entries(files)) {
  const file = path.join(cardsDir, name);
  await writeFile(file, content, 'utf8');
  // Sharp parses every SVG so malformed XML/SVG fails the build.
  await sharp(Buffer.from(content)).metadata();
}

await writeFile(path.join(root, 'README.md'), writeReadme(data), 'utf8');
console.log(`Rendered and validated ${Object.keys(files).length} SVG files (${data.sample ? 'sample metrics' : 'live GitHub data'}).`);
if (!await exists(path.join(__dirname, 'avatar.jpg'))) {
  console.log('Avatar note: add your own photo at profile/avatar.jpg, then rerun npm run render.');
}
console.log('Note: SVG text uses a JetBrains Mono-first font stack; no font file is bundled in the generated assets.');
