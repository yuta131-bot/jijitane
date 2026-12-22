// SNS・OGP 用のカード画像（1200x675 PNG）を作る
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { esc, plain, jpDate } from './markup.mjs';
import { ARTS, iconBody } from './arts.mjs';

const FONT_DIR = path.resolve('fonts');
const FONTS = {
  'ZenMaruGothic-Bold.ttf': 'https://raw.githubusercontent.com/google/fonts/main/ofl/zenmarugothic/ZenMaruGothic-Bold.ttf',
  'ZenMaruGothic-Medium.ttf': 'https://raw.githubusercontent.com/google/fonts/main/ofl/zenmarugothic/ZenMaruGothic-Medium.ttf',
};

export async function ensureFonts() {
  fs.mkdirSync(FONT_DIR, { recursive: true });
  for (const [name, url] of Object.entries(FONTS)) {
    const p = path.join(FONT_DIR, name);
    if (fs.existsSync(p) && fs.statSync(p).size > 100000) continue;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`フォントを取得できませんでした: ${url}`);
    fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
}

// 全角を2、半角を1として幅をざっくり測り、はみ出す分を「…」で切る
function clip(s, max) {
  let w = 0, out = '';
  for (const ch of s) {
    w += /[\x00-\x7f]/.test(ch) ? 1 : 2;
    if (w > max) return out + '…';
    out += ch;
  }
  return out;
}

export function cardSvg(a, cfg) {
  const dt = jpDate(a.date);
  const colors = { rika: '#1E9A72', shakai: '#DB7420', other: '#2E78C9' };
  const rows = a.news.map((n, i) => {
    const y = 250 + i * 110;
    const c = colors[n.subject_key] || colors.other;
    return `<rect x="70" y="${y}" width="1060" height="92" rx="20" fill="#fff" stroke="#1D2B44" stroke-width="4"/>
<circle cx="126" cy="${y + 46}" r="30" fill="${c}"/>
<text x="126" y="${y + 58}" text-anchor="middle" font-size="34" font-weight="700" fill="#fff">${i + 1}</text>
<text x="180" y="${y + 60}" font-size="40" font-weight="700" fill="#1D2B44">${esc(clip(plain(n.short_title || n.title), 46))}</text>`;
  }).join('\n');
  const grid = Array.from({ length: 50 }, (_, i) => `<line x1="${i * 24}" y1="0" x2="${i * 24}" y2="675" stroke="#DDEAF4" stroke-width="2"/>`).join('')
    + Array.from({ length: 29 }, (_, i) => `<line x1="0" y1="${i * 24}" x2="1200" y2="${i * 24}" stroke="#DDEAF4" stroke-width="2"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675" font-family="Zen Maru Gothic">
<rect width="1200" height="675" fill="#F5FAFE"/>${grid}
${cfg.brandPrefix ? `<rect x="70" y="72" width="96" height="60" rx="12" fill="#fff" stroke="#1D2B44" stroke-width="4"/><text x="118" y="116" text-anchor="middle" font-size="36" font-weight="700" fill="#1D2B44">${esc(cfg.brandPrefix)}</text><text x="184" y="128" font-size="58" font-weight="700" fill="#1D2B44">${esc(cfg.brandMain)}</text>` : `<text x="70" y="128" font-size="76" font-weight="700" fill="#1D2B44">${esc(cfg.siteName)}</text>`}
<text x="1130" y="128" text-anchor="end" font-size="40" font-weight="700" fill="#1D2B44">${esc(dt.short)}</text>
<rect x="70" y="152" width="1060" height="8" fill="#1D2B44"/>
<rect x="70" y="182" width="${Math.min(1060, 30 + clip(cfg.taglineShort || cfg.tagline, 60).length * 30)}" height="44" rx="22" fill="#FFE36E"/>
<text x="92" y="215" font-size="28" font-weight="500" fill="#1D2B44">${esc(clip(cfg.taglineShort || cfg.tagline, 60))}</text>
${rows}
<text x="70" y="632" font-size="30" font-weight="700" fill="#DB7420">Q.</text>
<text x="118" y="632" font-size="30" font-weight="500" fill="#1D2B44">${esc(clip(plain(a.news[0].quiz.q), 64))}</text>
</svg>`;
}

export async function renderCard(a, cfg, outPath) {
  await ensureFonts();
  const resvg = new Resvg(cardSvg(a, cfg), {
    font: {
      fontFiles: Object.keys(FONTS).map((f) => path.join(FONT_DIR, f)),
      loadSystemFonts: false,
      defaultFontFamily: 'Zen Maru Gothic',
    },
  });
  const png = resvg.render().asPng();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
  return png;
}

// サイト紹介用のカード（日付なし。トップページ・固定ポストのリンクカードに使う）
export function siteCardSvg(cfg) {
  const grid = Array.from({ length: 50 }, (_, i) => `<line x1="${i * 24}" y1="0" x2="${i * 24}" y2="675" stroke="#DDEAF4" stroke-width="2"/>`).join('')
    + Array.from({ length: 29 }, (_, i) => `<line x1="0" y1="${i * 24}" x2="1200" y2="${i * 24}" stroke="#DDEAF4" stroke-width="2"/>`).join('');
  const pills = ['毎朝3本の時事ニュース', '図解・ふりがな・クイズ', '無料の印刷プリント'];
  let x = 70;
  const pillSvg = pills.map((t) => {
    const w = 40 + [...t].reduce((n, ch) => n + (/[\x00-\x7f]/.test(ch) ? 15 : 29), 0);
    const out = `<rect x="${x}" y="432" width="${w}" height="60" rx="30" fill="#fff" stroke="#1D2B44" stroke-width="4"/><text x="${x + w / 2}" y="472" text-anchor="middle" font-size="27" font-weight="700" fill="#1D2B44">${esc(t)}</text>`;
    x += w + 18;
    return out;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675" font-family="Zen Maru Gothic">
<rect width="1200" height="675" fill="#F5FAFE"/>${grid}
${cfg.brandPrefix ? `<rect x="70" y="72" width="96" height="60" rx="12" fill="#fff" stroke="#1D2B44" stroke-width="4"/><text x="118" y="116" text-anchor="middle" font-size="36" font-weight="700" fill="#1D2B44">${esc(cfg.brandPrefix)}</text><text x="184" y="128" font-size="58" font-weight="700" fill="#1D2B44">${esc(cfg.brandMain)}</text>` : `<text x="70" y="128" font-size="76" font-weight="700" fill="#1D2B44">${esc(cfg.siteName)}</text>`}
<rect x="70" y="152" width="1060" height="8" fill="#1D2B44"/>
<text x="70" y="266" font-size="82" font-weight="700" fill="#1D2B44">毎日のニュースを、</text>
<text x="70" y="362" font-size="82" font-weight="700" fill="#1D2B44">図解でやさしく。</text>
${pillSvg}
<text x="70" y="590" font-size="30" font-weight="500" fill="#56677F">中学受験の時事対策にも、親子でどうぞ</text>
<text x="1130" y="598" text-anchor="end" font-size="52" font-weight="700" fill="#2E78C9">jijitane.com</text>
<g transform="translate(1010 200)"><path d="M60 190 C60 140 60 110 60 70" stroke="#1D2B44" stroke-width="10" fill="none" stroke-linecap="round"/><ellipse cx="22" cy="62" rx="44" ry="26" transform="rotate(-25 22 62)" fill="#7FD6B2" stroke="#1D2B44" stroke-width="6"/><ellipse cx="100" cy="46" rx="44" ry="26" transform="rotate(25 100 46)" fill="#7FD6B2" stroke="#1D2B44" stroke-width="6"/><circle cx="60" cy="204" r="14" fill="#FFE36E" stroke="#1D2B44" stroke-width="6"/></g>
</svg>`;
}

export async function renderSiteCard(cfg, outPath) {
  await ensureFonts();
  const resvg = new Resvg(siteCardSvg(cfg), {
    font: {
      fontFiles: Object.keys(FONTS).map((f) => path.join(FONT_DIR, f)),
      loadSystemFonts: false,
      defaultFontFamily: 'Zen Maru Gothic',
    },
  });
  const png = resvg.render().asPng();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
  return png;
}

// ---------- Threads 用：ニュース1本ごとの要点カード（1200x675 PNG。2〜4枚目に使う） ----------
// 幅（全角2・半角1）で折り返す。maxLines を超えたら「…」で切る
function wrapLines(s, maxW, maxLines) {
  const lines = []; let cur = '', w = 0;
  for (const ch of s) {
    const cw = /[\x00-\x7f]/.test(ch) ? 1 : 2;
    if (w + cw > maxW && cur && !'。、」）！？'.includes(ch)) { lines.push(cur); cur = ''; w = 0; }
    cur += ch; w += cw;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const t = lines.slice(0, maxLines); t[maxLines - 1] = clip(t[maxLines - 1], maxW - 2).replace(/…?$/, '…'); return t; }
  return lines;
}

// 図解で使っているイラスト（部品 art → なければ icon）を1つ選ぶ。なければ教科ごとの絵
const HERO_SKIP = new Set(['speech-balloon', 'laptop', 'paintbrush', 'cloud']);
function hero(n, cx, cy, size) {
  const sv = String(n.svg || '');
  const art = [...sv.matchAll(/<art\b[^>]*?name="([^"]+)"/gi)].map((m) => m[1]).find((k) => ARTS[k] && !['person', 'car'].includes(k));
  if (art) {
    const A = ARTS[art]; const k = Math.min((size * 1.15) / A.W, (size * 1.15) / A.H);
    const w = A.W * k, h = A.H * k;
    return `<svg x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" viewBox="0 0 ${A.W} ${A.H}" overflow="visible">${A.f({})}</svg>`;
  }
  const names = [...sv.matchAll(/<icon\b[^>]*?name="([^"]+)"/gi)].map((m) => m[1]).filter((k) => !HERO_SKIP.has(k) && iconBody(k));
  // 図解にイラストがないときは、見出しの言葉から選び、それもなければ教科の絵にする
  const KW = [[/地震|震度|津波/, 'warning'], [/選挙|投票/, 'ballot-box-with-ballot'], [/予算|円|物価|経済|貿易|関税|賃金|金利/, 'money-bag'], [/台風|大雨|豪雨|天気|気温/, 'cyclone'], [/宇宙|ロケット|衛星/, 'rocket'], [/会談|条約|協定|首脳/, 'handshake'], [/国会|法案|政府|首相|内閣|裁判/, 'classical-building'], [/病院|感染|ウイルス|医療/, 'hospital'], [/環境|温暖化|森|生き物|動物/, 'deciduous-tree'], [/電力|電気|エネルギー|原発/, 'high-voltage'], [/空港|飛行機|航空/, 'airplane'], [/世界|国連|国際/, 'globe-showing-asia-australia']];
  const t = plain(n.short_title || n.title);
  const byWord = (KW.find(([re]) => re.test(t)) || [])[1];
  const dflt = { rika: 'microscope', shakai: 'newspaper' }[n.subject_key] || 'light-bulb';
  const body = iconBody(names[0] || byWord || dflt) || iconBody('light-bulb');
  return `<svg x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" viewBox="0 0 128 128" overflow="visible">${body}</svg>`;
}

export function newsCardSvg(a, cfg, idx) {
  const dt = jpDate(a.date);
  const n = a.news[idx];
  const colors = { rika: '#1E9A72', shakai: '#DB7420', other: '#2E78C9' };
  const tints = { rika: '#E3F6EE', shakai: '#FFF0DD', other: '#E4F0FC' };
  const key = colors[n.subject_key] ? n.subject_key : 'other';
  const c = colors[key], tint = tints[key];
  const subject = plain(n.subject || '').split('（')[0];
  const title = wrapLines(plain(n.short_title || n.title), 30, 2);
  const pts = (n.points || []).slice(0, 3).map((p) => wrapLines(plain(p), 60, 3));
  const titleSvg = title.map((t, i) => `<text x="70" y="${292 + i * 58}" font-size="50" font-weight="700" fill="#1D2B44">${esc(t)}</text>`).join('');
  let y = 372;
  const bullets = pts.map((ls) => {
    const h = ls.length * 36;
    const out = `<rect x="70" y="${y - 30}" width="1060" height="${h + 18}" rx="18" fill="#fff" stroke="${c}" stroke-width="3"/><circle cx="100" cy="${y - 11}" r="9" fill="${c}"/>`
      + ls.map((t, i) => `<text x="122" y="${y + i * 36}" font-size="28" font-weight="500" fill="#1D2B44">${esc(t)}</text>`).join('');
    y += h + 28;
    return out;
  }).join('');
  const grid = Array.from({ length: 50 }, (_, i) => `<line x1="${i * 24}" y1="0" x2="${i * 24}" y2="675" stroke="#DDEAF4" stroke-width="2"/>`).join('')
    + Array.from({ length: 29 }, (_, i) => `<line x1="0" y1="${i * 24}" x2="1200" y2="${i * 24}" stroke="#DDEAF4" stroke-width="2"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675" font-family="Zen Maru Gothic">
<rect width="1200" height="675" fill="#F5FAFE"/>${grid}
<rect width="1200" height="14" fill="${c}"/>
${cfg.brandPrefix ? `<rect x="70" y="52" width="96" height="60" rx="12" fill="#fff" stroke="#1D2B44" stroke-width="4"/><text x="118" y="96" text-anchor="middle" font-size="36" font-weight="700" fill="#1D2B44">${esc(cfg.brandPrefix)}</text><text x="184" y="108" font-size="58" font-weight="700" fill="#1D2B44">${esc(cfg.brandMain)}</text>` : `<text x="70" y="108" font-size="76" font-weight="700" fill="#1D2B44">${esc(cfg.siteName)}</text>`}
<text x="1130" y="108" text-anchor="end" font-size="40" font-weight="700" fill="#1D2B44">${esc(dt.short)}</text>
<rect x="70" y="132" width="1060" height="6" fill="#1D2B44"/>
<circle cx="102" cy="190" r="28" fill="${c}"/><text x="102" y="202" text-anchor="middle" font-size="34" font-weight="700" fill="#fff">${idx + 1}</text>
<rect x="146" y="170" width="${44 + subject.length * 28}" height="40" rx="20" fill="${tint}" stroke="${c}" stroke-width="3"/><text x="${146 + (44 + subject.length * 28) / 2}" y="199" text-anchor="middle" font-size="25" font-weight="700" fill="${c}">${esc(subject)}</text>
<circle cx="1010" cy="240" r="98" fill="${tint}" stroke="${c}" stroke-width="4"/>
${hero(n, 1010, 240, 150)}
${titleSvg}
${bullets}
</svg>`;
}

export async function renderNewsCards(a, cfg, outDir) {
  await ensureFonts();
  fs.mkdirSync(outDir, { recursive: true });
  for (let i = 0; i < a.news.length; i++) {
    const resvg = new Resvg(newsCardSvg(a, cfg, i), {
      font: { fontFiles: Object.keys(FONTS).map((f) => path.join(FONT_DIR, f)), loadSystemFonts: false, defaultFontFamily: 'Zen Maru Gothic' },
    });
    fs.writeFileSync(path.join(outDir, `${a.date}-${i + 1}.png`), resvg.render().asPng());
  }
}
