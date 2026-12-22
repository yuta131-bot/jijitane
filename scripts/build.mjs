// content/*.json からサイト（dist/）を作る
import fs from 'node:fs';
import path from 'node:path';
import { articlePage, listPage, staticPage, newsPage, glossaryPage, unitsPage } from '../src/templates.mjs';
import { renderCard, renderSiteCard, renderNewsCards } from '../src/card.mjs';
import { esc, plain, jpDate, setSayKeys } from '../src/markup.mjs';
import { sayKeys } from '../src/readings.mjs';
import { validate, validateMatome } from '../src/schema.mjs';
import { goPage } from '../src/go.mjs';
import { loadSheets, sheetsIndexPage, sheetPage, sheetPrintHtml } from '../src/sheets.mjs';
import { loadStudy, studyPage, studyIndexPage } from '../src/study.mjs';
import { loadFukabori, validateFukabori, fukaboriPage, fukaboriIndexPage } from '../src/fukabori.mjs';
import { bikkuriItems, bikkuriPage, bikkuriIndexPage } from '../src/bikkuri.mjs';
import { setFukabori } from '../src/fkreg.mjs';
import { flatNews, examYearOf, mondayOf, addDays, hubPage, monthPage, yearPage, rankingPage, weekData, weeklyPage, printHtml, rankPrintHtml, weeklyHubPage } from '../src/matome.mjs';

const cfg = JSON.parse(fs.readFileSync('site.config.json', 'utf8'));
if (process.env.SITE_URL) cfg.siteUrl = process.env.SITE_URL;
const css = fs.readFileSync('src/style.css', 'utf8');
const OUT = 'dist';

const files = fs.readdirSync('content').filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const all = files.map((f) => {
  const a = JSON.parse(fs.readFileSync(path.join('content', f), 'utf8'));
  const errs = validate(a);
  // 地図の名前のまちがいだけは、サイト全体を止めない（その図の地図が消えるだけ）。警告を出して続ける
  const soft = errs.filter((e) => /ベースマップ名/.test(e));
  for (const e of soft) console.warn(`::warning::${f}: ${e}`);
  const hard = errs.filter((e) => !soft.includes(e));
  if (hard.length) throw new Error(`${f} に問題があります:\n- ${hard.join('\n- ')}`);
  return a;
});
const desc = [...all].reverse(); // 新しい順
setSayKeys(await sayKeys(all));

// まとめページの元になるデータ
const flat = flatNews(all);
const newsByKey = new Map(flat.map((x) => [x.key, x]));
const examYear = desc[0] ? examYearOf(desc[0].date) : null;
let year = null;
const yf = path.join('content', 'matome', `${examYear}.json`);
if (examYear && fs.existsSync(yf)) {
  year = JSON.parse(fs.readFileSync(yf, 'utf8'));
  const errs = validateMatome(year, new Set(newsByKey.keys()));
  if (errs.length) { console.warn(`${yf} に問題があるため、年間まとめは出しません:\n- ${errs.join('\n- ')}`); year = null; }
}
const months = [...new Set(all.map((a) => a.date.slice(0, 7)))].sort();
const weeks = [...new Set(all.map((a) => mondayOf(a.date)))].sort();
const fukabori = loadFukabori(); // 深掘り（content/fukabori/*.json）
for (const f of fukabori) { const e = validateFukabori(f); if (e.length) { console.error(`深掘り ${f.id}：\n- ${e.join('\n- ')}`); process.exit(1); } }
setFukabori(fukabori);
const study = loadStudy();     // 中受の読み物（content/study/*.json）
const sheets = loadSheets();   // 覚えるシート（content/sheets/*.json）
cfg.matomeLinks = [
  ...(year ? [[`/matome/${year.exam_year}.html`, `${year.exam_year}年入試 時事問題まとめ`], [`/matome/${year.exam_year}-ranking.html`, '出題予想ランキング TOP20']] : []),
  ...(weeks.length ? [[`/weekly/${weeks[weeks.length - 1]}.html`, '今週のふり返り（1枚プリント）']] : []),
  ...(months.length ? [[`/matome/${months[months.length - 1]}.html`, `${Number(months[months.length - 1].slice(5))}月の時事ニュースまとめ`]] : []),
  ['/matome/', '時事まとめ一覧'],
  ['/weekly/', '週のふり返り（印刷プリント）'],
  ...(sheets.length ? [['/sheets/', '覚えるシート（印刷OK）']] : []),
];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'news'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'subject'), { recursive: true });

for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const html = articlePage({ cfg, css, a, prev: all[i - 1]?.date, next: all[i + 1]?.date, recent: desc.filter((x) => x.date !== a.date) });
  fs.writeFileSync(path.join(OUT, 'news', `${a.date}.html`), html);
  await renderCard(a, cfg, path.join(OUT, 'og', `${a.date}.png`));
  if (i >= all.length - 7) await renderNewsCards(a, cfg, path.join(OUT, 'og')); // Threads の2〜4枚目（ニュース1本ごとの要点カード。直近7号だけ）
  a.news.forEach((n, j) => fs.writeFileSync(path.join(OUT, 'news', `${a.date}-${j + 1}.html`), newsPage({ cfg, css, a, i: j, recent: desc.filter((x) => x.date !== a.date) })));
}

// 用語集・単元別
const gl = new Map();
const un = new Map();
for (const a of desc) a.news.forEach((n, i) => {
  const ref = { date: a.date, i, title: plain(n.short_title || n.title) };
  for (const k of n.keywords || []) { const term = plain(k.term); if (!gl.has(term)) gl.set(term, { term, desc: k.desc, refs: [] }); gl.get(term).refs.push(ref); }
  for (const u of n.units || []) { if (!un.has(u)) un.set(u, { name: u, items: [] }); un.get(u).items.push(ref); }
});
const entries = [...gl.values()].sort((x, y) => x.term.localeCompare(y.term, 'ja'));
fs.writeFileSync(path.join(OUT, 'glossary.html'), glossaryPage({ cfg, css, entries, recent: desc }));
const units = [...un.values()].sort((x, y) => x.name.localeCompare(y.name, 'ja'));
fs.writeFileSync(path.join(OUT, 'units.html'), unitsPage({ cfg, css, units, recent: desc }));

// 時事まとめ（ハブ・月ごと・年間・ランキング・週ごと）
fs.mkdirSync(path.join(OUT, 'matome'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'weekly'), { recursive: true });
const monthInfo = months.map((ym) => ({ ym, items: flat.filter((x) => x.date.startsWith(ym)) }));
monthInfo.forEach((m, k) => fs.writeFileSync(path.join(OUT, 'matome', `${m.ym}.html`), monthPage({ cfg, css, ym: m.ym, items: m.items, prev: months[k - 1], next: months[k + 1], year, recent: desc })));
const weekInfo = weeks.map((mon) => weekData(mon, all));
weekInfo.forEach((w, k) => {
  fs.writeFileSync(path.join(OUT, 'weekly', `${w.mon}.html`), weeklyPage({ cfg, css, w, prev: weeks[k - 1], next: weeks[k + 1], recent: desc }));
  fs.writeFileSync(path.join(OUT, 'weekly', `${w.mon}-print.html`), printHtml(cfg, w));
});
fs.writeFileSync(path.join(OUT, 'weekly', 'weeks.json'), JSON.stringify(weekInfo.map((w) => ({ mon: w.mon, end: addDays(w.mon, 6), count: w.items.length, main: w.main.map((x) => ({ key: x.key, title: plain(x.n.short_title || x.n.title) })) }))));
if (year) {
  fs.writeFileSync(path.join(OUT, 'matome', `${year.exam_year}.html`), yearPage({ cfg, css, year, newsByKey, recent: desc }));
  fs.writeFileSync(path.join(OUT, 'matome', `${year.exam_year}-ranking.html`), rankingPage({ cfg, css, year, recent: desc }));
  // DM・LINEで配る1枚プリント（サイトからはリンクしない。検索にも出さない）
  fs.mkdirSync(path.join(OUT, 'gift'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'gift', `top20-${year.exam_year}-print.html`), rankPrintHtml(cfg, year));
}
fs.writeFileSync(path.join(OUT, 'weekly', 'index.html'), weeklyHubPage({ cfg, css, weeks: [...weekInfo].reverse().map((w) => ({ mon: w.mon, count: w.items.length })), recent: desc }));
fs.writeFileSync(path.join(OUT, 'matome', 'index.html'), hubPage({ cfg, css, months: [...monthInfo].reverse().map((m) => ({ ym: m.ym, count: m.items.length })), weeks: [...weekInfo].reverse().map((w) => ({ mon: w.mon, count: w.items.length })), year, recent: desc }));

// 覚えるシート：サイトのページと、LINEなどで配る印刷用（PDFは公開の流れで作る）
if (sheets.length) {
  fs.mkdirSync(path.join(OUT, 'sheets'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'gift'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'sheets', 'index.html'), sheetsIndexPage({ cfg, css, sheets, recent: desc }));
  for (const s of sheets) {
    fs.writeFileSync(path.join(OUT, 'sheets', `${s.id}.html`), sheetPage({ cfg, css, s, sheets, recent: desc }));
    fs.writeFileSync(path.join(OUT, 'gift', `sheet-${s.id}-print.html`), sheetPrintHtml(cfg, s));
  }
}

await renderSiteCard(cfg, path.join(OUT, 'og', 'site.png'));

// トップは最新号をそのまま見せる
if (desc[0]) {
  const html = articlePage({ cfg, css, a: desc[0], prev: desc[1]?.date, next: null, top: true, recent: desc.slice(1) });
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
}
fs.writeFileSync(path.join(OUT, 'archive.html'), listPage({
  cfg, css, items: desc, path: '/archive.html', recent: desc,
  title: `バックナンバー｜${cfg.siteName}`, heading: 'バックナンバー', lead: 'これまでのニュースの一覧です。入試前の時事のふり返りにどうぞ。',
}));
for (const [key, name] of [['rika', '理科'], ['shakai', '社会']]) {
  const items = desc.filter((a) => a.news.some((n) => n.subject_key === key));
  fs.writeFileSync(path.join(OUT, 'subject', `${key}.html`), listPage({
    cfg, css, items, path: `/subject/${key}.html`, recent: desc, filter: (n) => n.subject_key === key,
    title: `${name}のニュース｜${cfg.siteName}`, heading: `${name}のニュース`, lead: `${name}につながるニュースだけを集めました。`,
  }));
}

// 深掘り（/fukabori/）
if (fukabori.length) {
  fs.mkdirSync(path.join(OUT, 'fukabori'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'fukabori', 'index.html'), fukaboriIndexPage({ cfg, css, items: fukabori, recent: desc }));
  for (const f of fukabori) fs.writeFileSync(path.join(OUT, 'fukabori', `${f.id}.html`), fukaboriPage({ cfg, css, f, recent: desc }));
}

// きょうのびっくり（/bikkuri/）：ミニ記事（fun.body）がある号だけ
const bikkuri = bikkuriItems(all);
if (bikkuri.length) {
  fs.mkdirSync(path.join(OUT, 'bikkuri'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'bikkuri', 'index.html'), bikkuriIndexPage({ cfg, css, items: bikkuri, recent: desc }));
  bikkuri.forEach((f, k) => fs.writeFileSync(path.join(OUT, 'bikkuri', `${f.date}.html`), bikkuriPage({ cfg, css, f, next: bikkuri[k - 1], prev: bikkuri[k + 1], recent: desc })));
}

// 中受の読み物（/study/）
if (study.length) {
  fs.mkdirSync(path.join(OUT, 'study'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'study', 'index.html'), studyIndexPage({ cfg, css, items: study, recent: desc }));
  for (const s of study) fs.writeFileSync(path.join(OUT, 'study', `${s.id}.html`), studyPage({ cfg, css, s, sheets, recent: desc }));
}

// 固定ページ（広告審査にも必要）
const MAIL = cfg.contactEmail || '';
const mailLink = MAIL ? `<a href="mailto:${esc(MAIL)}">${esc(MAIL)}</a>` : '（お問い合わせ先を記入）';
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
fs.copyFileSync('assets/operator.jpg', path.join(OUT, 'img', 'operator.jpg'));
// ホーム画面に追加（アプリのように使える設定）。アイコンから開いたときは ?src=app が付くので、アクセス解析で見分けられる
fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
for (const n of ['icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join('assets/icons', n), path.join(OUT, 'icons', n));
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify({ name: cfg.siteName, short_name: 'じじたね', description: cfg.tagline, lang: 'ja', start_url: '/?src=app', scope: '/', display: 'standalone', background_color: '#F5FAFE', theme_color: '#1D2B44', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 2));
const statics = [
  ['operator', '運営者について', `<div class="op-card"><img src="/img/operator.jpg" width="1000" height="618" alt="夕日の海を見ている、運営者と子どもの後ろ姿のイラスト" loading="lazy"><div><h2>運営者：3児の父</h2><p>小6・小2・4歳の3人の子の父親です。上の子の中学受験にむけて、このサイトをつくりました。イラストは、子どもと夕日を見ている後ろ姿を、写真をもとにえがいたものです。</p></div></div>`
    + `<section class="op-sec"><h3>作ったきっかけ</h3><p>子どもが受験をすることになり、時事ニュースが必要になりました。こども新聞などを購読していますが、出る回数も中身の量も少なく、毎日のニュースにはおいつきません。そこで、<b>子どもでも読みやすく、わかりやすく、親子の会話のきっかけになるもの</b>を、自分で作ることにしました。</p></section>`
    + `<section class="op-sec"><h3>つくってみてわかったこと</h3><p>時事ニュースを毎日つくっていくうちに、ニュースだけでは足りないことがどんどん出てきました。そのたびに、必要なものを足してきました。</p><ul><li>ニュースに出てくる言葉がむずかしい → <a href="/glossary.html">用語集</a>をつくりました。</li><li>年号や地名など、くり返し見て覚えたい → A4で印刷できる<a href="/sheets/">覚えるシート</a>をつくりました。</li><li>1週間ぶんをまとめて見直したい → <a href="/weekly/">週のふり返り</a>をつくりました。</li><li>ニュースを親子で話すきっかけがほしい → 記事の下に「わが家の会話から」をのせています。</li></ul></section>`
    + `<section class="op-sec"><h3>記事のつくり方</h3><p>記事は、AI（Claude）を使ってつくっています。そのうえで、まちがいが出ないように、次の3段階で確かめています。</p><div class="flow"><div><b>1. AIが下書き</b>新聞社・テレビ局・公的機関などの報道をもとに書く</div><i>→</i><div><b>2. 別のAIが確認</b>数字・日付・人名を出典と照らして直す</div><i>→</i><div><b>3. 運営者が読む</b>公開後も読み、気になる点は直す</div></div><p>各記事の下に、参考にした出典をのせています。</p></section>`
    + `<section class="op-sec"><h3>まちがいを見つけたら</h3><p>記事にまちがいがあったときは、本文を直し、記事の中に「訂正（日付）」として何をどう直したかを書きます。くわしくは<a href="/about.html">「このサイトについて・訂正の方針」</a>をごらんください。ご指摘は<a href="/contact.html">お問い合わせ</a>からお願いします。</p></section>`],
  ['about', 'このサイトについて', `<p>${esc(cfg.siteName)}は、中学受験をめざす小学生と保護者のための時事ニュースサイトです。毎日3本のニュースを、ふりがな・図解・クイズつきで紹介しています。</p>`
    + `<h3>記事のつくり方</h3><p>記事は、AI（Claude）が新聞社やテレビ局、公的機関などの報道をもとに下書きします。そのあと別のAIが、数字・日付・人名などを出典と照らし合わせて確認し、まちがいを直してから公開しています。公開後も運営者が記事を読み、気になる点があれば直しています。各記事の下に、参考にした出典をのせています。</p>`
    + `<h3>つくった理由</h3><p>運営しているのは、2027年の中学受験にむけて塾に通う小6の子の親です。子どもはニュースが好きなのに、入試に出る時事は、ふつうのニュースだと言葉がむずかしく、どこが大事かもわかりにくい。そこで、わが子がひとりで読めて、塾のテキストとつなげて覚えられるものがほしくて、このサイトをつくりました。</p>`
    + `<h3>このサイトの特長</h3><ul><li>毎日3本のニュースを、ふりがなと図解で説明します。</li><li>ニュースに出てきた大事な用語は、用語集で意味を確かめられます。</li><li>入試に出る内容を、A4で印刷できる「覚えるシート」にまとめています（社会・理科・算数・国語など）。</li><li>記事の下に、ニュースの理由や背景についての「運営者のひとこと」を、親の目線で書き足すことがあります。</li></ul>`
    + `<h3>訂正の方針</h3><p>記事にまちがいが見つかった場合は、すみやかに本文を直し、記事の中に「訂正（日付）」として何をどう直したかを示します。まちがいに気づいたら、お問い合わせから教えてください。</p>`
    + `<h3>運営者</h3><p>運営：${esc(cfg.operator || 'じじたね編集部')}（<a href="/operator.html">運営者について</a>）<br>お問い合わせ：${mailLink}</p>`],
  ['privacy', 'プライバシーポリシー', `<h3>アクセス解析について</h3><p>当サイトでは、サイトの改善のために Cloudflare Web Analytics を使って、ページの閲覧数などを集計しています。Cookie は使わず、個人を特定する情報は集めていません。</p><h3>スタンプ帳の利用状況について</h3><p>スタンプ帳の利用状況を知るため、クイズに答えてスタンプが増えたときに、スタンプの個数だけを匿名で送信し、1日あたりの人数として集計しています。名前・メールアドレス・端末を識別する情報は送信・保存していません。</p>`
    + `<h3>広告について</h3><p>当サイトでは、今後、第三者配信の広告サービス（Google アドセンス）を利用する予定です。利用を始めた場合、広告配信事業者は、ユーザーの興味に応じた広告を表示するために Cookie を使用することがあります。Cookie を使った広告の表示は、<a href="https://adssettings.google.com/" rel="noopener">Google の広告設定</a>で無効にできます。</p>`
    + `<h3>お問い合わせでいただいた情報について</h3><p>お問い合わせでいただいたお名前やメールアドレスは、お返事のためだけに使い、ほかの目的には使いません。</p>`
    + `<h3>免責事項</h3><p>記事の内容には正確さを期していますが、ニュースの性質上、その後の発表で状況が変わることがあります。最新の情報は、各記事の出典などで確かめてください。</p>`
    + `<p>制定：2026年10月26日</p>`],
  ['contact', 'お問い合わせ', `<p>記事のまちがいのご指摘、ご意見・ご感想、塾・学校での利用や広告掲載のご相談は、下記のメールアドレスまでお送りください。</p><p style="font-size:1.15em"><b>${mailLink}</b></p><p>記事のまちがいについては、記事の日付と何本目のニュースかを書いていただけると助かります。お返事までに数日いただくことがあります。</p>`],
];
for (const [slug, title, html] of statics) fs.writeFileSync(path.join(OUT, `${slug}.html`), staticPage({ cfg, css, title, html, path: `/${slug}.html`, recent: desc }));

// RSS・サイトマップ・robots
const base = cfg.siteUrl.replace(/\/$/, '');
const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${esc(cfg.siteName)}</title><link>${base}/</link><description>${esc(cfg.tagline)}</description><language>ja</language>
${desc.slice(0, 30).map((a) => `<item><title>${esc(jpDate(a.date).short + ' ' + a.news.map((n) => plain(n.short_title || n.title)).join('／'))}</title><link>${base}/news/${a.date}.html</link><guid>${base}/news/${a.date}.html</guid><pubDate>${new Date(a.date + 'T07:00:00+09:00').toUTCString()}</pubDate></item>`).join('\n')}
</channel></rss>`;
fs.writeFileSync(path.join(OUT, 'feed.xml'), rss);
const urls = ['/', '/matome/', '/weekly/', ...(fukabori.length ? ['/fukabori/', ...fukabori.map((x) => `/fukabori/${x.id}.html`)] : []), ...(bikkuri.length ? ['/bikkuri/', ...bikkuri.map((x) => `/bikkuri/${x.date}.html`)] : []), ...(study.length ? ['/study/', ...study.map((x) => `/study/${x.id}.html`)] : []), ...(sheets.length ? ['/sheets/', ...sheets.map((s) => `/sheets/${s.id}.html`)] : []), ...(year ? [`/matome/${year.exam_year}.html`, `/matome/${year.exam_year}-ranking.html`] : []), ...months.map((m) => `/matome/${m}.html`), ...weeks.map((w) => `/weekly/${w}.html`), '/archive.html', '/operator.html', '/glossary.html', '/units.html', '/subject/rika.html', '/subject/shakai.html', ...all.flatMap((a) => [`/news/${a.date}.html`, ...a.news.map((_, j) => `/news/${a.date}-${j + 1}.html`)])];
// 更新日（lastmod）：記事ページはその号の日付、一覧・まとめ・固定ページは最新号の日付
const newest = desc[0]?.date;
const lastmodOf = (u) => { const m = u.match(/^\/news\/(\d{4}-\d{2}-\d{2})/); return m ? m[1] : newest; };
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${base}${u}</loc>${lastmodOf(u) ? `<lastmod>${lastmodOf(u)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>`);
if (cfg.ads?.client) fs.writeFileSync(path.join(OUT, 'ads.txt'), `google.com, ${cfg.ads.client.replace('ca-pub-', 'pub-')}, DIRECT, f08c47fec0942fa0\n`);
if (cfg.lineUrl) {      // 「LINEで受け取る」の計測用ページ（押された場所ごと）
  fs.mkdirSync(path.join(OUT, 'go'), { recursive: true });
  for (const src of ['side', 'sheets', ...sheets.map((x) => `sheet-${x.id}`)]) fs.writeFileSync(path.join(OUT, 'go', `line-${src}.html`), goPage(cfg, cfg.lineUrl));
}
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /gift/\nDisallow: /go/\nSitemap: ${base}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`${all.length} 号分を dist/ に書き出しました`);
