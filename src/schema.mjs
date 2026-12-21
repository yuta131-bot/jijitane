import { BASEMAPS } from './markup.mjs';
import { iconBody } from './arts.mjs';
const BASEMAP_NAMES = Object.keys(BASEMAPS);
// 記事データの形をチェックする（AI の出力が崩れていないか）
export function validate(a) {
  const e = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a?.date || '')) e.push('date が YYYY-MM-DD ではありません');
  if (!Array.isArray(a?.news) || a.news.length !== 3) { e.push('news がちょうど3本ではありません'); return e; }
  a.news.forEach((n, i) => {
    const p = `news[${i}]`;
    for (const k of ['subject', 'title', 'short_title', 'caption', 'talk']) if (typeof n[k] !== 'string' || !n[k].trim()) e.push(`${p}.${k} がありません`);
    if (!['rika', 'shakai', 'other'].includes(n.subject_key)) e.push(`${p}.subject_key は rika / shakai / other のどれか`);
    if (!Array.isArray(n.points) || n.points.length < 2) e.push(`${p}.points が足りません`);
    if (!Array.isArray(n.body) || n.body.length < 2) e.push(`${p}.body が足りません`);
    if (!Array.isArray(n.keywords)) e.push(`${p}.keywords がありません`);
    if (!n.quiz?.q || !n.quiz?.a) e.push(`${p}.quiz がありません`);
    if (n.quiz?.choices !== undefined) {
      if (!Array.isArray(n.quiz.choices) || n.quiz.choices.length < 2 || n.quiz.choices.length > 4) e.push(`${p}.quiz.choices は2〜4個`);
      else if (!Number.isInteger(n.quiz.answer) || n.quiz.answer < 0 || n.quiz.answer >= n.quiz.choices.length) e.push(`${p}.quiz.answer が選択肢の番号になっていません`);
      else {
        const L = /正しいのは\s*([A-D])/.exec(String(n.quiz.a));
        if (L && 'ABCD'.indexOf(L[1]) !== n.quiz.answer) e.push(`${p}.quiz.a の「正しいのは${L[1]}」が answer（${'ABCD'[n.quiz.answer]}）とちがいます`);
        if (/正しいのは\s*[1-4１-４](?:\{番目|番目)/.test(String(n.quiz.a))) e.push(`${p}.quiz.a は「2番目」ではなく「B」のように記号で書いてください`);
      }
    }
    if (n.units !== undefined && !Array.isArray(n.units)) e.push(`${p}.units は配列`);
    if (typeof n.svg !== 'string' || !/^\s*<svg[\s>]/i.test(n.svg) || !/<\/svg>\s*$/i.test(n.svg)) e.push(`${p}.svg が正しい SVG ではありません`);
    if (/<script/i.test(n.svg || '')) e.push(`${p}.svg に script が入っています`);
    for (const m of String(n.svg || '').matchAll(/<basemap\b[^>]*name="([^"]*)"/gi)) {
      if (!BASEMAP_NAMES.includes(m[1])) e.push(`${p}.svg のベースマップ名「${m[1]}」がありません（${BASEMAP_NAMES.join(' / ')}）`);
    }
    const brace = (JSON.stringify(n).match(/\{[^{}|"]*$/g) || []).length;
    if (brace) e.push(`${p} のふりがな記法が閉じていない可能性があります`);
  });
  if (a.math !== undefined && a.math !== null) {
    const m = a.math;
    if (![1, 2, 3].includes(Number(m.news))) e.push('math.news は 1〜3（問題をつけるニュースの番号）');
    for (const k of ['q', 'answer']) if (typeof m[k] !== 'string' || !m[k].trim()) e.push(`math.${k} がありません`);
    if (m.steps !== undefined && !Array.isArray(m.steps)) e.push('math.steps は配列');
  }
  if (a.fun !== undefined) {
    if (String(a.date || '') >= '2026-12-22') {
      const st = a.sns_text;
      if (typeof st !== 'string' || !st.trim()) e.push('sns_text（SNS用の一言・120〜160字）が必要です');
      else if (/[{}|]/.test(st) || st.length < 100 || st.length > 170) e.push(`sns_text はふりがな記法なしで120〜160字（いま${st.length}字）`);
      else if (!/くわしくは→\s*$/.test(st)) e.push('sns_text の最後は「くわしくは→」にしてください');
      (a.news || []).forEach((n, i) => { const tl = String(n.talk || '').replace(/\{([^|}]*)\|[^}]*\}/g, '$1').length; if (tl > 50) e.push(`news[${i}].talk は40字以内（いま${tl}字）`); });
    }
    const f = a.fun;
    if (!f || typeof f !== 'object') e.push('fun はオブジェクトにしてください');
    else {
      for (const k of ['title', 'text', 'icon']) if (typeof f[k] !== 'string' || !f[k].trim()) e.push(`fun.${k} がありません`);
      if (typeof f.icon === 'string' && f.icon.trim() && !iconBody(f.icon)) e.push(`fun.icon「${f.icon}」がイラスト集にありません（node scripts/icon-search.mjs で探した名前にする）`);
      if (!/^https?:\/\//.test(f.source?.url || '') || !String(f.source?.title || '').trim()) e.push('fun.source は {title, url} で、実際に読んだ記事のURLを入れてください');
      const len = String(f.text || '').replace(/\{([^|}]*)\|[^}]*\}/g, '$1').length;
      if (len < 40 || len > 200) e.push(`fun.text は漢字かな合わせて40〜200字（いま${len}字）`);
      if (f.body === undefined && String(a.date || '') >= '2026-12-11') e.push('fun.body（ミニ記事の本文・300〜500字）、fun.why、fun.unit が必要です');
      if (f.body !== undefined) {
        const rb = (t) => String(t || '').replace(/\{([^|}]*)\|[^}]*\}/g, '$1');
        if (!Array.isArray(f.body) || f.body.length < 2 || f.body.length > 5 || f.body.some((p) => typeof p !== 'string' || !p.trim())) e.push('fun.body は2〜5つの段落（文字列の配列）');
        else {
          const bl = f.body.map(rb).join('').length;
          if (bl < 300 || bl > 500) e.push(`fun.body は全部で漢字かな合わせて300〜500字（いま${bl}字）`);
        }
        const wl = rb(f.why).length;
        if (typeof f.why !== 'string' || wl < 20 || wl > 100) e.push(`fun.why（なんでだろう？の答え）は20〜100字（いま${wl}字）`);
        if (typeof f.unit !== 'string' || !f.unit.trim()) e.push('fun.unit（勉強とのつながり。理科や社会の単元名を1行）がありません');
        const qz = f.quiz;
        if (qz === undefined) { if (String(a.date || '') >= '2026-12-12') e.push('fun.quiz（ニュース名人の「これ知ってる？」3択クイズ）が必要です'); }
        else if (!qz || typeof qz.q !== 'string' || !qz.q.trim() || typeof qz.a !== 'string' || !qz.a.trim()) e.push('fun.quiz には q（問題）と a（答えの説明）が必要です');
        else if (!Array.isArray(qz.choices) || qz.choices.length !== 3 || qz.choices.some((c) => typeof c !== 'string' || !c.trim())) e.push('fun.quiz.choices は3つの選択肢（文字列）');
        else if (!Number.isInteger(qz.answer) || qz.answer < 0 || qz.answer > 2) e.push('fun.quiz.answer は0〜2の番号');
        else {
          const L = /正しいのは\s*([A-C])/.exec(qz.a);
          if (L && 'ABC'.indexOf(L[1]) !== qz.answer) e.push(`fun.quiz.a の「正しいのは${L[1]}」が answer（${'ABC'[qz.answer]}）とちがいます`);
        }
      }
    }
  }
  return e;
}

// 年間まとめ（content/matome/入試の年.json）の形をチェックする
const MATOME_CATS = ['seiji', 'kokusai', 'keizai', 'saigai', 'uchu', 'kankyo', 'kagaku', 'other'];
export function validateMatome(m, newsKeys = null) {
  const e = [];
  if (!Number.isInteger(m?.exam_year)) e.push('exam_year（入試の年。例：2027）がありません');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m?.updated || '')) e.push('updated が YYYY-MM-DD ではありません');
  for (const k of ['period', 'intro']) if (typeof m?.[k] !== 'string' || !m[k].trim()) e.push(`${k} がありません`);
  if (!Array.isArray(m?.topics) || m.topics.length < 20) { e.push('topics が20個以上ありません'); return e; }
  const ids = new Set();
  m.topics.forEach((t, i) => {
    const p = `topics[${i}]（${t?.id || '?'}）`;
    if (typeof t.id !== 'string' || !/^[a-z0-9-]+$/.test(t.id)) e.push(`${p}.id は半角英小文字・数字・ハイフンで`);
    else if (ids.has(t.id)) e.push(`${p}.id が重複しています`); else ids.add(t.id);
    if (!MATOME_CATS.includes(t.cat)) e.push(`${p}.cat は ${MATOME_CATS.join(' / ')} のどれか`);
    for (const k of ['title', 'when', 'why']) if (typeof t[k] !== 'string' || !t[k].trim()) e.push(`${p}.${k} がありません`);
    if (!Array.isArray(t.points) || t.points.length < 2 || t.points.length > 4) e.push(`${p}.points は2〜4個`);
    if (!Array.isArray(t.keywords)) e.push(`${p}.keywords がありません`);
    if (![1, 2, 3].includes(t.stars)) e.push(`${p}.stars は 1〜3`);
    if (t.related !== undefined && !Array.isArray(t.related)) e.push(`${p}.related は配列`);
    if (newsKeys) for (const k of t.related || []) if (!newsKeys.has(k)) e.push(`${p}.related の「${k}」という記事はありません（YYYY-MM-DD-番号）`);
    if ((JSON.stringify(t).match(/\{[^{}|"]*$/g) || []).length) e.push(`${p} のふりがな記法が閉じていない可能性があります`);
  });
  if (!Array.isArray(m.ranking) || m.ranking.length !== 20) e.push('ranking はちょうど20個');
  else {
    const seen = new Set();
    m.ranking.forEach((r, i) => {
      if (!ids.has(r?.id)) e.push(`ranking[${i}].id「${r?.id}」が topics にありません`);
      if (seen.has(r?.id)) e.push(`ranking[${i}].id「${r?.id}」が重複しています`); seen.add(r?.id);
      if (typeof r?.reason !== 'string' || !r.reason.trim()) e.push(`ranking[${i}].reason がありません`);
    });
  }
  if (!Array.isArray(m.sources) || !m.sources.length) e.push('sources がありません');
  return e;
}
