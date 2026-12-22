// 公開済みの今日の号を Threads と Instagram（リール）に投稿する
//   Threads：X と同じ画像カード＋見出し＋サイトのリンク（Secrets：THREADS_TOKEN）
//   Instagram：毎朝6時に作ったショート動画をリールで（Secrets：IG_TOKEN）
//   どちらも、キーがなければ何もしない。投稿の記録は state/meta-posted.json
import fs from 'node:fs';
import path from 'node:path';
import { plain, jpDate, todayJst } from '../src/markup.mjs';

const cfg = JSON.parse(fs.readFileSync('site.config.json', 'utf8'));
if (process.env.SITE_URL) cfg.siteUrl = process.env.SITE_URL;
const base = cfg.siteUrl.replace(/\/$/, '');
const date = process.env.TARGET_DATE || todayJst();
const force = process.env.FORCE_POST === 'true';
const repo = process.env.GITHUB_REPOSITORY || 'yuta131-bot/jijitane';
const STATE = path.join('state', 'meta-posted.json');
// POST_MODE=quiz のときは、夕方のクイズ動画を Instagram だけに投稿する
const quiz = process.env.POST_MODE === 'quiz';

const file = path.join('content', `${date}.json`);
if (!fs.existsSync(file)) { console.log(`${date} の号はまだありません`); process.exit(0); }
const nowH = (() => { const d = new Date(Date.now() + 9 * 3600e3); return d.getUTCHours() + d.getUTCMinutes() / 60; })();
const startH = quiz ? (Number(cfg.quizHourJst) || 18) : (Number(cfg.postHourJst) || 7);
if (nowH < startH && !force) { console.log(`投稿は ${startH} 時以降に行います`); process.exit(0); }

const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
state[date] = state[date] || {};
const a = JSON.parse(fs.readFileSync(file, 'utf8'));
const dt = jpDate(date);
const lines = a.news.map((n, i) => `${'①②③'[i]}${plain(n.short_title || n.title)}`).join('\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(url, params, method = 'POST') {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { method });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`${r.status} ${JSON.stringify(j.error || j)}`);
  return j;
}
const errors = [];

// ---------- Threads ----------
if (quiz) {
  // 夕方：別のクイズを文章だけで Threads に投稿する（朝と同じ号へのリンクつき。画像なしなので失敗しにくい）
  if (process.env.THREADS_TOKEN && (!state[date].threads_quiz || force)) {
    try {
      const T = 'https://graph.threads.net/v1.0';
      const token = process.env.THREADS_TOKEN;
      const qa = a.news.filter((n) => n.quiz && n.quiz.q);
      const pick = qa[1] || qa[0];
      if (!pick) throw new Error('クイズの問題がありません');
      const qtext = `${dt.short}の夕方クイズ🌱\n\nQ. ${plain(pick.quiz.q)}\n\nお子さん、答えられそうですか？ 予想をリプライで教えてください。\n答えと図解はこちら👇\n${base}/news/${date}.html\n\n#中学受験`;
      const body = [...qtext].slice(0, 500).join('');
      const c = await call(`${T}/me/threads`, { media_type: 'TEXT', text: body, access_token: token });
      const p = await call(`${T}/me/threads_publish`, { creation_id: c.id, access_token: token });
      state[date].threads_quiz = { id: p.id, at: new Date().toISOString() };
      console.log('Threads に夕方クイズを投稿しました:', p.id);
    } catch (e) { errors.push(`Threads（夕方）：${e.message}`); }
  } else console.log(process.env.THREADS_TOKEN ? 'Threads（夕方）は投稿済みです' : 'THREADS_TOKEN がないので Threads は投稿しません');
}
else if (process.env.THREADS_TOKEN && (!state[date].threads || force)) {
  try {
    const T = 'https://graph.threads.net/v1.0';
    const token = process.env.THREADS_TOKEN;
    const brief = (n) => `${plain(n.caption || n.short_title || n.title).replace(/（図はイメージ）/g, '')}`;
    const lines2 = a.news.map((n, i) => `${'①②③'[i]}${plain(n.short_title || n.title)}：${[...brief(n)].slice(0, 48).join('')}`).join('\n');
    const text = `Q. ${plain(a.news[0].quiz.q)}\n\nお子さん、答えられそうですか？ 予想をリプライで教えてください。\n答えと図解はこちら👇\n${base}/news/${date}.html\n\n${dt.short}の中学受験ニュース\n${lines2}\n\n#中学受験`;
    // Meta が画像を取りに来て失敗する（取得失敗・タイムアウト）ことがあるので、2回まで試し、だめなら画像なし（文章とリンクだけ）で投稿する
    const imgUrl = `${base}/og/${date}.png`;
    try { const h = await fetch(imgUrl, { method: 'HEAD' }); console.log('画像の確認:', h.status, h.headers.get('content-type'), h.headers.get('content-length')); } catch (e) { console.log('画像の確認に失敗:', e.message); }
    const body = [...text].slice(0, 500).join('');
    let c;
    // まず4枚のスライド（表紙＋ニュース①〜③の要点カード）で投稿する。だめなら、表紙1枚→文章だけ、の順に切りかえる
    try {
      const urls = [imgUrl, ...a.news.map((_, i) => `${base}/og/${date}-${i + 1}.png`)];
      for (const u of urls.slice(1)) { const h = await fetch(u, { method: 'HEAD' }); if (!h.ok) throw new Error(`要点カードがありません（${h.status}）${u}`); }
      const kids = [];
      for (const u of urls) kids.push((await call(`${T}/me/threads`, { media_type: 'IMAGE', image_url: u, is_carousel_item: 'true', access_token: token })).id);
      await sleep(15000);
      c = await call(`${T}/me/threads`, { media_type: 'CAROUSEL', children: kids.join(','), text: body, access_token: token });
      console.log('Threads は4枚のスライドで投稿します');
    } catch (e) { c = undefined; console.log('Threads スライドは失敗（1枚の画像に切りかえます）: ' + e.message.slice(0, 200)); }
    for (let attempt = 1; attempt <= 2 && !c; attempt++) {
      try { c = await call(`${T}/me/threads`, { media_type: 'IMAGE', image_url: imgUrl, text: body, access_token: token }); }
      catch (e) { console.log(`Threads 画像つき（${attempt}回目）失敗: ${e.message.slice(0, 200)}`); if (attempt < 2) await sleep(20000); }
    }
    if (!c) { c = await call(`${T}/me/threads`, { media_type: 'TEXT', text: body, access_token: token }); console.log('Threads は画像なしで投稿します'); }
    await sleep(30000); // 取り込みを待つ（Meta の推奨）
    const p = await call(`${T}/me/threads_publish`, { creation_id: c.id, access_token: token });
    state[date].threads = { id: p.id, at: new Date().toISOString() };
    console.log('Threads に投稿しました:', p.id);
  } catch (e) { errors.push(`Threads：${e.message}`); }
} else console.log(process.env.THREADS_TOKEN ? 'Threads は投稿済みです' : 'THREADS_TOKEN がないので Threads は投稿しません');

// ---------- Instagram（リール） ----------
const igKey = quiz ? 'instagram_quiz' : 'instagram';
if (process.env.IG_TOKEN && (!state[date][igKey] || force)) {
  try {
    const G = 'https://graph.instagram.com/v23.0';
    const token = process.env.IG_TOKEN;
    const video = `https://github.com/${repo}/releases/download/short-${date}/short-${date}${quiz ? '-quiz' : ''}.mp4`;
    const head = await fetch(video, { method: 'HEAD', redirect: 'follow' });
    if (!head.ok && !quiz && !force && process.env.WAIT_VIDEO_OK === '1') {
      // 朝の動画づくり（GitHub の定時実行は数時間おくれることがある）が終わったら、そちらの流れで投稿する
      console.log(`今日のショート動画がまだないので、Instagram は動画ができてから投稿します（${head.status}）`);
      throw Object.assign(new Error('skip'), { soft: true });
    }
    if (!head.ok) throw new Error(`今日の${quiz ? 'クイズ' : 'ショート'}動画がまだありません（${head.status}）。Actions の「ショート動画を作る」を確認してください`);
    const caption = quiz
      ? `${dt.short}のニュースクイズ🌱 全3問、何問わかるかな？\n答えを見る前に、コメントで予想してみてね！\n\nきょうのニュース\n${lines}\n\nLINEで「時事」と送ると、出題予想ランキングのプリント（無料）が届きます\n友だち追加と図解つきの解説は、プロフィールのリンクから\n音声：VOICEVOX:冥鳴ひまり\n\n#中学受験 #時事問題 #中受 #クイズ #小学生の勉強 #家庭学習`
      : `${dt.short}の${cfg.siteName}🌱\n${lines}\n\nLINEで「時事」と送ると、出題予想ランキングのプリント（無料）が届きます\n友だち追加と、くわしい解説・図解・ふりがなは、プロフィールのリンクから\n音声：VOICEVOX:冥鳴ひまり\n\n#中学受験 #時事問題 #中受 #小学生の勉強 #ニュース解説 #家庭学習`;
    const me = await call(`${G}/me`, { fields: 'user_id,username', access_token: token }, 'GET');
    const id = me.user_id || me.id;
    // Meta 側の一時的な取り込み失敗（ERROR）が時々あるので、1回だけやり直す
    let c, st = '', detail = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      c = await call(`${G}/${id}/media`, { media_type: 'REELS', video_url: video, caption, share_to_feed: 'true', access_token: token });
      st = '';
      for (let i = 0; i < 40; i++) { // 動画の処理を最大10分待つ
        await sleep(15000);
        const r = await call(`${G}/${c.id}`, { fields: 'status_code,status', access_token: token }, 'GET');
        st = r.status_code; detail = r.status || '';
        if (st === 'FINISHED' || st === 'ERROR' || st === 'EXPIRED') break;
      }
      if (st === 'FINISHED') break;
      console.log(`Instagram 動画の処理：${st}（${attempt}回目）${detail}`);
      if (st !== 'ERROR' && st !== 'EXPIRED') break;
    }
    if (st !== 'FINISHED') throw new Error(`動画の処理が終わりませんでした（${st}）${detail}`);
    const p = await call(`${G}/${id}/media_publish`, { creation_id: c.id, access_token: token });
    state[date][igKey] = { id: p.id, at: new Date().toISOString() };
    console.log('Instagram にリールを投稿しました:', p.id);
  } catch (e) { if (!e.soft) errors.push(`Instagram：${e.message}`); }
} else console.log(process.env.IG_TOKEN ? `Instagram（${igKey}）は投稿済みです` : 'IG_TOKEN がないので Instagram は投稿しません');

fs.mkdirSync('state', { recursive: true });
fs.writeFileSync(STATE, JSON.stringify(state, null, 1) + '\n');
if (errors.length) { console.error(errors.join('\n')); fs.writeFileSync('meta-errors.txt', errors.join('\n')); process.exit(1); }
