// 公開済みの「深掘り」記事を X と Threads に文章で投稿する（記事の日に1回）
//   X：Secrets X_API_KEY など ／ Threads：THREADS_TOKEN。キーがなければ、そのSNSは何もしない
//   投稿の記録は state/fukabori-posted.json。DRY_RUN=true で、投稿せず文面だけ表示
import fs from 'node:fs';
import path from 'node:path';
import { TwitterApi } from 'twitter-api-v2';
import { plain, jpDate, todayJst } from '../src/markup.mjs';

const cfg = JSON.parse(fs.readFileSync('site.config.json', 'utf8'));
if (process.env.SITE_URL) cfg.siteUrl = process.env.SITE_URL;
const base = cfg.siteUrl.replace(/\/$/, '');
const date = process.env.TARGET_DATE || todayJst();
const force = process.env.FORCE_POST === 'true';
const dry = process.env.DRY_RUN === 'true';
const STATE = path.join('state', 'fukabori-posted.json');
const dir = path.join('content', 'fukabori');

const nowH = (() => { const d = new Date(Date.now() + 9 * 3600e3); return d.getUTCHours() + d.getUTCMinutes() / 60; })();
if (nowH < (Number(cfg.postHourJst) || 7) && !force && !dry) { console.log('投稿は朝の投稿時刻以降に行います'); process.exit(0); }

const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith(`${date}-`) && f.endsWith('.json')) : [];
if (!files.length) { console.log(`${date} の深掘りはありません`); process.exit(0); }
const f = JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8'));
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
const st = (state[f.id] = state[f.id] || {});

const weight = (s) => [...s].reduce((w, ch) => w + (/[\u0000-\u10ff\u2000-\u200d\u2010-\u201f\u2032-\u2037]/.test(ch) ? 1 : 2), 0);
const cut = (s, max) => { let o = ''; for (const ch of s) { if (weight(o + ch) > max) return o.replace(/[、。\s]+$/, '') + '…'; o += ch; } return o; };
const url = `${base}/fukabori/${f.id}.html`;
const title = plain(f.title);
const sentence = plain(f.lead || '').split('。')[0] + '。';
const text = (limit) => {
  const tail = `\n\n図解つきで、くわしく👇\n${url}\n\n#中学受験 #時事問題`;
  const head = `🔍深掘り｜${title}\n\n`;
  const room = limit - weight(head) - weight(tail.replace(url, 'x'.repeat(23)));
  return head + cut(sentence, Math.max(room, 40)) + tail;
};
const xText = text(270).replace(/^/, ''), thText = [...text(480)].slice(0, 500).join('');
console.log('--- X ---\n' + xText + '\n--- Threads ---\n' + thText);
if (dry) process.exit(0);

const errors = [];
if (process.env.X_API_KEY && (!st.x || force)) {
  try {
    const client = new TwitterApi({ appKey: process.env.X_API_KEY, appSecret: process.env.X_API_SECRET, accessToken: process.env.X_ACCESS_TOKEN, accessSecret: process.env.X_ACCESS_SECRET });
    const t = await client.v2.tweet({ text: xText });
    st.x = { id: t.data.id, at: new Date().toISOString() };
    console.log('X に投稿しました:', t.data.id);
  } catch (e) { errors.push(`X：${e?.data?.detail || e.message}`); }
}
if (process.env.THREADS_TOKEN && (!st.threads || force)) {
  try {
    const T = 'https://graph.threads.net/v1.0', token = process.env.THREADS_TOKEN;
    const call = async (u, params) => { const x = new URL(u); for (const [k, v] of Object.entries(params)) x.searchParams.set(k, v); const r = await fetch(x, { method: 'POST' }); const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(`${r.status} ${JSON.stringify(j.error || j)}`); return j; };
    const c = await call(`${T}/me/threads`, { media_type: 'TEXT', text: thText, access_token: token });
    const p = await call(`${T}/me/threads_publish`, { creation_id: c.id, access_token: token });
    st.threads = { id: p.id, at: new Date().toISOString() };
    console.log('Threads に投稿しました:', p.id);
  } catch (e) { errors.push(`Threads：${e.message}`); }
}
fs.mkdirSync('state', { recursive: true });
fs.writeFileSync(STATE, JSON.stringify(state, null, 1) + '\n');
if (errors.length) { fs.writeFileSync('fukabori-errors.txt', errors.join('\n') + '\n'); console.error(errors.join('\n')); process.exit(1); }
