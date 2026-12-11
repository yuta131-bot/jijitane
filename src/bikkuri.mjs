// 「きょうのびっくり」のミニ記事：fun に body（300〜500字）がある号だけ、/bikkuri/<日付>.html を作る
import { esc, inline, plain, safeSvg, jpDate } from './markup.mjs';
import { layout, MASCOT } from './templates.mjs';

const baseOf = (cfg) => cfg.siteUrl.replace(/\/$/, '');
const TOOLS = `<div class="hero-tools"><button type="button" class="ruby-toggle" aria-pressed="true">ふりがな：あり</button><span class="streak" hidden></span></div>`;

// すべての号から、ミニ記事のある fun を新しい順に集める
export const bikkuriItems = (all) => all.filter((a) => a.fun && Array.isArray(a.fun.body) && a.fun.body.length).map((a) => ({ date: a.date, ...a.fun })).sort((x, y) => (x.date < y.date ? 1 : -1));

const quizBlock = (f) => {
  const q = f.quiz;
  if (!q || !Array.isArray(q.choices) || q.choices.length < 2) return '';
  return `<section class="bk-quiz"><div class="bk-qh"><span class="bk-mas">${MASCOT}</span><div><b>ニュース名人の「これ知ってる？」</b><small>こたえると、スタンプがふえるよ</small></div></div><div class="quiz mc" data-qid="${f.date}-fun" data-answer="${Number(q.answer) || 0}"><div class="qhead"><span class="qmark">Q</span><span>${inline(q.q)}</span></div><div class="choices">${q.choices.map((c, j) => `<button type="button" class="choice" data-i="${j}"><span class="cl">${'ABCD'[j]}</span><span>${inline(c)}</span></button>`).join('')}</div><div class="ans" hidden><b class="verdict"></b> ${inline(q.a)}</div></div></section>`;
};
const iconSvg = (f, prefix) => safeSvg(`<svg viewBox="0 0 128 128"><icon name="${esc(f.icon || 'star')}" x="0" y="0" width="128"/></svg>`, prefix);

export function bikkuriPage({ cfg, css, f, prev, next, recent }) {
  const base = baseOf(cfg);
  const dt = jpDate(f.date);
  const sources = f.source?.url ? `<div class="sources"><b>参考にした報道</b><ul><li><a href="${esc(f.source.url)}" target="_blank" rel="noopener">${esc(f.source.title || '報道')}</a></li></ul></div>` : '';
  const main = `<nav class="crumb"><a href="${base}/">トップ</a><span>›</span><a href="${base}/bikkuri/">きょうのびっくり</a><span>›</span><span>${esc(plain(f.title))}</span></nav>
<section class="hero hero-list"><div class="hero-tx"><span class="bk-badge">きょうのびっくり</span><h1>${inline(f.title)}</h1>${TOOLS}<p class="mt-upd">${esc(dt.label)}</p></div></section>
<article class="bk">
<div class="bk-top"><div class="bk-ic">${iconSvg(f, 'bk')}</div><p class="bk-lead">${inline(f.text)}</p></div>
${quizBlock(f)}
<h2 class="bk-h">くわしいおはなし</h2>
${f.body.map((p) => `<p>${inline(p)}</p>`).join('')}
<div class="bk-why"><b>なんでだろう？</b><p>${inline(f.why)}</p></div>
${f.unit ? `<p class="bk-unit"><b>勉強とのつながり</b>${inline(f.unit)}</p>` : ''}
<p class="bk-back"><a href="${base}/news/${f.date}.html">${esc(dt.short)}の号を読む →</a></p>
</article>
${sources}
<nav class="pager">${prev ? `<a class="prev" href="${base}/bikkuri/${prev.date}.html"><small>前のびっくり</small>${inline(prev.title)}</a>` : '<span></span>'}${next ? `<a class="next" href="${base}/bikkuri/${next.date}.html"><small>次のびっくり</small>${inline(next.title)}</a>` : '<span></span>'}</nav>`;
  return layout({
    cfg, css, main, recent,
    title: `${plain(f.title)}｜きょうのびっくり｜${cfg.siteName}`,
    desc: plain(f.text).slice(0, 120), path: `/bikkuri/${f.date}.html`, ogImage: '/og/site.png',
    ld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: plain(f.title).slice(0, 110), description: plain(f.text).slice(0, 200), inLanguage: 'ja', datePublished: `${f.date}T07:00:00+09:00`, author: { '@type': 'Organization', name: cfg.operator || cfg.siteName }, mainEntityOfPage: `${base}/bikkuri/${f.date}.html` }],
  });
}

export function bikkuriIndexPage({ cfg, css, items, recent }) {
  const base = baseOf(cfg);
  const main = `<nav class="crumb"><a href="${base}/">トップ</a><span>›</span><span>きょうのびっくり</span></nav>
<section class="hero hero-list"><div class="hero-tx"><span class="bk-badge">きょうのびっくり</span><h1>きょうのびっくり 一覧</h1><p class="lead">動物、スポーツ、食べ物、乗り物、宇宙。受験に関係なく「へえ！」と思える話を、毎日1本、ミニ記事にしています。</p>${TOOLS}</div></section>
<div class="mt-cards">${items.map((f) => `<a class="mt-card" href="${base}/bikkuri/${f.date}.html"><span class="bk-ci">${iconSvg(f, 'bl' + f.date.slice(5).replace('-', ''))}</span><span class="sx-cb"><b>${inline(f.title)}</b><small>${esc(jpDate(f.date).label)}</small></span></a>`).join('')}</div>`;
  return layout({ cfg, css, main, recent, title: `きょうのびっくり 一覧｜${cfg.siteName}`, desc: '動物・スポーツ・食べ物・宇宙など、子どもが「へえ！」と思える話を毎日1本、ミニ記事にして紹介します。', path: '/bikkuri/', ogImage: '/og/site.png' });
}
