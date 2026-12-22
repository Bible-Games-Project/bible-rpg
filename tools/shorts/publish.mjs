// Schedules the finished shorts through Upload-Post, which publishes them by
// itself at their time, on every network of the game's profile (the account,
// profile, networks and calendar are in tools/shorts/channel.json; what has
// been scheduled, in published.json). The texts of each network follow
// docs/shorts.md (section 11).
//
//   node tools/shorts/publish.mjs preview <id>       the texts of each network (sends nothing, needs no key)
//   node tools/shorts/publish.mjs check              the key's account, its profiles, Facebook pages and Pinterest boards
//   node tools/shorts/publish.mjs schedule <id> [--at 2026-11-22T18:00] [--platforms youtube,tiktok]
//     (--at in the channel's local time; default: the next day of the calendar)
//     --retry: send it again to networks where it failed (YouTube's upload limit)
//   node tools/shorts/publish.mjs retime [--dry]    moves every post still waiting to channel.json's time, on its own day
//   node tools/shorts/publish.mjs list               the posts waiting at Upload-Post
//   node tools/shorts/publish.mjs rethumb [--dry] [--only <id>]  uploads again, with their cover, the posts waiting without one
//   node tools/shorts/publish.mjs split [--dry]     splits each waiting post: YouTube's copy uploaded ahead (see below)
//   node tools/shorts/publish.mjs redo <id> [--at 2026-12-28T17:52] [--dry]  uploads a waiting post again (today's
//     texts, cover and first comment), at --at or its own time, and cancels the old one
//
// YouTube ahead (channel.json `youtubeUpload`, Dec 2026, as the profiles of the
// other two brands do): YouTube's copy goes as a post of its own, uploaded that
// morning at `youtubeUpload` and published by YouTube itself at `time`
// (`youtube_publish_at`). Uploading at the posting time hit Upload-Post's
// shared daily YouTube limit (abraham-firepot, 22 Dec 2026). The other networks
// keep posting at `time`. published.json: that post's `at` is the upload,
// `publishAt` the publishing time.
//
// The key is read from the environment variable named in channel.json and
// never written anywhere. Nothing is sent unless the key belongs to the
// game's account.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const { ProxyAgent, setGlobalDispatcher } = createRequire(path.join(ROOT, 'package.json'))('undici');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
if (proxy) setGlobalDispatcher(new ProxyAgent(proxy));

const API = 'https://api.upload-post.com/api';
const ch = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/shorts/channel.json'), 'utf8'));
const shorts = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/shorts/shorts.json'), 'utf8'));
const LOG = path.join(ROOT, 'tools/shorts/published.json');
const len = (s) => [...s].length;

/** The texts of each network for a short (docs/shorts.md, section 11). */
function texts(short) {
  const q = short.question;
  const ref = short.reference;
  const emoji = short.title.slice(q.length).trim();
  const book = ref.split(/\s/)[0];
  const game = ch.game;
  // what people search for: the story's own name (Adam and Eve, Cain and Abel)
  const STORIES = {
    cain: { tag: 'CainAndAbel', words: ['Cain and Abel', 'Cain and Abel story'] },
    noah: { tag: 'NoahsArk', words: ["Noah's Ark", 'Noah and the flood'] },
    babel: { tag: 'TowerOfBabel', words: ['Tower of Babel', 'Babel'] },
    abraham: { tag: 'Abraham', words: ['Abraham', 'Abram and Sarai'] },
  };
  const story = STORIES[short.id.split('-')[0]] ?? { tag: 'AdamAndEve', words: ['Adam and Eve', 'Garden of Eden'] };
  // the Christmas shorts (`christmas: true`, Dec 2026): Christmas words, tags and hashtags too
  const xmas = Boolean(short.christmas);
  const X = (a, b) => (xmas ? a : b);
  // the closing question, asked in the text too, to invite comments (the maintainer, Dec 2026)
  const ask = short.ask ? `${short.ask} Tell us in the comments 👇\n` : '';
  // the call to action: the short's `cta` (channel.json `ctas`: wishlist, discord, donate, pray, games, in turn)
  const cta = ch.ctas?.find((c) => c.id === short.cta);
  const wish = `🎮 ${game}: a Bible adventure game, coming soon. ${cta ? cta.text : 'Add it to your wishlist!'}`;
  const link = cta ? cta.link : ch.wishlist;
  let ytTitle = `${q} ${emoji} | ${X('Christmas ', '')}Bible Story #Shorts`;
  if (len(ytTitle) > 70 && xmas) ytTitle = `${q} ${emoji} | Christmas #Shorts`;
  if (len(ytTitle) > 70) ytTitle = `${q} ${emoji} #Shorts`;
  if (len(ytTitle) > 70) throw new Error(`${short.id}: the YouTube title is over 70 characters`);
  const social = (tags, link) => `${short.title}\n${ask}📖 ${ref}\n${wish}${link ? ` ${link}` : ''}\n\n${tags}`;
  const pinTitle = `${X('Christmas ', '')}Bible Story: ${q}`;
  const pinDesc = `${short.narration}\n\n📖 ${ref} · ${X('Christmas Bible story, Nativity, ', '')}Bible story, Bible facts, Sunday school, Christian game, ${[...(short.names ?? []), book].join(', ')}, ${game}.`;
  if (len(pinTitle) > 100 || len(pinDesc) > 500) throw new Error(`${short.id}: the Pinterest title or description is too long`);
  return {
    youtube: {
      title: ytTitle,
      description: `${q}${/[.?!…]$/.test(q) ? "" : "."} The Bible story from ${ref}, from ${game}, a Bible adventure game.\n\n${short.narration}\n\n${ask ? `${ask}\n` : ''}📖 ${ref}\n\n${wish}${cta?.link ? ` ${cta.link}` : ''}\n\n${X('#Christmas #ChristmasStory #Jesus ', '')}#Bible #BibleStories #${story.tag} #DidYouKnow #BibleGame #${book}`,
      tags: [...new Set([...X(['Christmas', 'Christmas Bible story', 'Nativity', 'Birth of Jesus', 'Merry Christmas'], []), ...ch.tags, ...story.words, ...(short.names ?? [])])],
      category: ch.categoryId,
    },
    instagram: social(`${X('#Christmas #MerryChristmas #ChristmasStory ', '')}#BibleStories #BibleFacts #${story.tag} #ChristianGames #${book} #EdenToHeaven`, link && 'Link in bio.'),
    facebook: social(`${X('#Christmas #MerryChristmas #ChristmasStory ', '')}#BibleStories #BibleFacts #${story.tag} #ChristianGames #${book} #EdenToHeaven`, link),
    tiktok: social(`${X('#Christmas #ChristmasTok ', '')}#BibleTok #ChristianTikTok #BibleStories #${story.tag} #DidYouKnow #EdenToHeaven`, link && 'Link in bio.'),
    pinterest: { title: pinTitle, description: pinDesc, link: link ?? ch.wishlist },
    // our own first comment under the reel: the video's closing question (the maintainer, Dec 2026)
    first: short.ask ?? short.comment ?? null,
  };
}

const [cmd, id] = process.argv.slice(2);
const opt = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const findShort = (id) => {
  const s = shorts.find((s) => s.id === id);
  if (!s) throw new Error('unknown short ' + id);
  return s;
};

if (cmd === 'preview') {
  const t = texts(findShort(id));
  for (const [pl, v] of Object.entries(t)) {
    console.log(`\n===== ${pl} =====`);
    if (typeof v === 'string') console.log(v);
    else for (const [k, x] of Object.entries(v)) console.log(`--- ${k}${typeof x === 'string' ? ` (${len(x)} chars)` : ''}\n${Array.isArray(x) ? x.join(', ') : x ?? '(missing)'}`);
  }
  process.exit(0);
}

const key = process.env[ch.key];
if (!key) throw new Error(`no ${ch.key} in the environment`);
const headers = { Authorization: `Apikey ${key}` };
const clean = (t) => t.split(key).join('<key>');
const call = async (p, init = {}) => {
  const r = await fetch(API + p, { ...init, headers: { ...headers, ...init.headers } });
  const text = clean(await r.text());
  let j;
  try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 500) }; }
  if (!r.ok) throw new Error(`${p}: ${r.status} ${JSON.stringify(j).slice(0, 600)}`);
  return j;
};

/** The key's account must be the game's, with its profile on every platform. */
async function check(platforms = ch.platforms) {
  const me = await call('/uploadposts/me');
  if (me.email !== ch.account) throw new Error(`the key belongs to ${me.email}, not ${ch.account}: not uploading`);
  const { profiles } = await call('/uploadposts/users');
  const prof = profiles.find((p) => p.username === ch.profile);
  if (!prof) throw new Error(`no profile ${ch.profile} (the account has: ${profiles.map((p) => p.username).join(', ')})`);
  for (const pl of platforms) if (!prof.social_accounts?.[pl]) throw new Error(`${pl} is not connected in ${ch.profile}`);
  return { me, profiles, prof };
}

/** UTC time of a wall-clock time in the channel's time zone. */
function zoned(y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: ch.timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  const off = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess;
  return new Date(guess - off);
}
const ymd = (t) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ch.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(t).map((x) => [x.type, +x.value]));
const log = () => (fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, 'utf8')) : []);
const mine = () => log().filter((e) => e.account === ch.account);

/** The calendar: every `everyDays` days at `time` after this account's last post, at least an hour from now. */
function nextSlot() {
  const [h, mi] = ch.time.split(':').map(Number);
  const last = Math.max(0, ...mine().map((e) => +new Date(e.at)));
  const start = last ? last + ch.everyDays * 86400e3 - 6 * 3600e3 : Date.now();
  for (let k = 0; k < 400; k++) {
    const d = ymd(new Date(start + k * 86400e3));
    const at = zoned(d.year, d.month, d.day, h, mi);
    if (+at >= Date.now() + 3600e3 && (!last || +at >= last + (ch.everyDays - 0.5) * 86400e3)) return at;
  }
  throw new Error('no slot found');
}

/** When YouTube's copy of a post due at `at` is uploaded: that day at `youtubeUpload`
 * (soon, if that has passed), or null to send it with the others (no time, or too close). */
function youtubeAhead(at) {
  if (!ch.youtubeUpload) return null;
  const [h, mi] = ch.youtubeUpload.split(':').map(Number);
  const d = ymd(at);
  const up = new Date(Math.max(+zoned(d.year, d.month, d.day, h, mi), Date.now() + 10 * 60e3));
  return +up <= +at - 60 * 60e3 ? up : null;
}

/** Sends a short: YouTube ahead on its own when it can, the other networks at `at`; returns the posts made. */
async function send(id, t, platforms, at) {
  const up = platforms.includes('youtube') ? youtubeAhead(at) : null;
  const groups = up ? [[['youtube'], up, at], [platforms.filter((p) => p !== 'youtube'), at]].filter(([p]) => p.length) : [[platforms, at]];
  const out = [];
  for (const [pl, when, publishAt] of groups) {
    const r = await call('/upload', { method: 'POST', body: uploadForm(id, t, pl, when, publishAt) });
    const job = r.job_id ?? r.request_id;
    if (!job) throw new Error(`${id} (${pl.join(', ')}): no job in the answer: ${JSON.stringify(r).slice(0, 300)}`);
    console.log(`${id}: ${pl.join(', ')} at ${when.toISOString()}${publishAt ? `, public at ${publishAt.toISOString()}` : ''} (job ${job})`);
    out.push({ platforms: pl, at: when.toISOString(), ...(publishAt ? { publishAt: publishAt.toISOString() } : {}), job });
    await new Promise((res) => setTimeout(res, 2000));
  }
  return out;
}

/** The upload of a short to Upload-Post: the video, its cover and each network's texts. */
function uploadForm(id, t, platforms, at, publishAt) {
  const form = new FormData();
  form.set('user', ch.profile);
  for (const pl of platforms) form.append('platform[]', pl);
  form.set('video', new Blob([fs.readFileSync(path.join(ROOT, `public/shorts/${id}.mp4`))], { type: 'video/mp4' }), `${id}.mp4`);
  // the cover: the first frame, made by make.mjs (YouTube would pick a frame of its own;
  // the maintainer: the thumbnail is the first frame)
  form.set('thumbnail', new Blob([fs.readFileSync(path.join(ROOT, `public/shorts/${id}.jpg`))], { type: 'image/jpeg' }), `${id}.jpg`);
  // the default title and description are YouTube's; every other network has its own
  form.set('title', t.youtube.title);
  form.set('description', t.youtube.description);
  form.set('youtube_title', t.youtube.title);
  form.set('youtube_description', t.youtube.description);
  for (const x of t.youtube.tags) form.append('tags[]', x);
  form.set('categoryId', t.youtube.category);
  form.set('privacyStatus', 'public');
  form.set('selfDeclaredMadeForKids', 'false');
  // Instagram and TikTok keep a title and a caption apart: both get their own text
  form.set('instagram_title', t.instagram);
  form.set('instagram_description', t.instagram);
  form.set('media_type', 'REELS');
  form.set('share_to_feed', 'true');
  form.set('thumb_offset', '0');
  form.set('facebook_title', t.facebook);
  form.set('facebook_description', t.facebook);
  if (ch.facebookPage) form.set('facebook_page_id', ch.facebookPage);
  form.set('facebook_media_type', 'REELS');
  form.set('tiktok_title', t.tiktok);
  form.set('tiktok_description', t.tiktok);
  form.set('privacy_level', 'PUBLIC_TO_EVERYONE');
  form.set('pinterest_title', t.pinterest.title);
  form.set('pinterest_description', t.pinterest.description);
  if (t.pinterest.link) form.set('pinterest_link', t.pinterest.link);
  if (ch.pinterestBoard) form.set('pinterest_board_id', ch.pinterestBoard);
  // Upload-Post posts it as the first comment once the video is out; where it doesn't,
  // `comments.mjs first` posts it afterwards (it skips a reel that already has it)
  // (not on a YouTube copy uploaded ahead: the video is still private then, as
  // the other brands do; `comments.mjs first` posts it once it is out)
  if (t.first && !publishAt) form.set('first_comment', t.first);
  if (publishAt) form.set('youtube_publish_at', publishAt.toISOString().replace(/\.\d+Z$/, 'Z'));
  form.set('scheduled_date', at.toISOString());
  form.set('timezone', ch.timezone);
  return form;
}

if (cmd === 'check') {
  const me = await call('/uploadposts/me');
  console.log(`account ${me.email}, plan ${me.plan}${me.email !== ch.account ? ` (NOT the game's account, ${ch.account})` : ''}`);
  const { profiles } = await call('/uploadposts/users');
  for (const p of profiles) {
    console.log(`profile "${p.username}": ${Object.entries(p.social_accounts ?? {}).filter(([, v]) => v).map(([k, v]) => `${k} ${v.display_name ?? ''} ${v.handle ?? ''}`.trim()).join(', ')}`);
    for (const [what, p2] of [['facebook pages', `/uploadposts/facebook/pages?profile=${encodeURIComponent(p.username)}`], ['pinterest boards', `/uploadposts/pinterest/boards?profile=${encodeURIComponent(p.username)}`]])
      console.log(`  ${what}:`, await call(p2).then((j) => JSON.stringify(j).slice(0, 800)).catch((e) => e.message.slice(0, 200)));
  }
  if (ch.profile) console.log('next slot', nextSlot().toISOString());
} else if (cmd === 'list') {
  console.log(JSON.stringify(await call('/uploadposts/schedule'), null, 1).slice(0, 4000));
} else if (cmd === 'retime') {
  // the maintainer moved the posts off the hour (18:00 → 17:52): at round
  // hours many scheduled posts reach YouTube at once (eden-dust hit its limit)
  const [h, mi] = ch.time.split(':').map(Number);
  const { scheduled_posts: waiting = [] } = await call('/uploadposts/schedule');
  const ids = new Set(waiting.map((p) => p.job_id));
  const l = log();
  for (const e of l) {
    if (e.account !== ch.account || !ids.has(e.job) || +new Date(e.at) < Date.now() + 10 * 60e3) continue;
    if (e.publishAt) {
      console.log(`${e.id}: YouTube uploaded ahead, public at ${e.publishAt}: left as it is (redo it with --at)`);
      continue;
    }
    const d = ymd(new Date(e.at));
    const at = zoned(d.year, d.month, d.day, h, mi);
    if (+at === +new Date(e.at)) continue;
    console.log(`${e.id}: ${e.at} → ${at.toISOString()}`);
    if (process.argv.includes('--dry')) continue;
    await call(`/uploadposts/schedule/${e.job}`, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ scheduled_date: at.toISOString() }) });
    e.at = at.toISOString();
    fs.writeFileSync(LOG, JSON.stringify(l, null, 1) + '\n');
  }
} else if (cmd === 'rethumb') {
  // posts scheduled before the cover was sent (YouTube showed a frame of its
  // own choosing): Upload-Post cannot add it to a waiting post, so each is
  // uploaded again with its cover at the same time, then the old one cancelled
  const { scheduled_posts: waiting = [] } = await call('/uploadposts/schedule');
  const l = log();
  await check();
  for (const p of waiting) {
    const e = l.find((x) => x.job === p.job_id && x.account === ch.account);
    if (!e || e.publishAt || p.profile_username !== ch.profile || p.has_thumbnail || (opt('--only') && e.id !== opt('--only'))) continue;
    if (+new Date(e.at) < Date.now() + 20 * 60e3) {
      console.log(`${e.id}: too close to its time (${e.at}), left as it is`);
      continue;
    }
    console.log(`${e.id} at ${e.at} on ${e.platforms.join(', ')}: again with its cover`);
    if (process.argv.includes('--dry')) continue;
    const r = await call('/upload', { method: 'POST', body: uploadForm(e.id, texts(findShort(e.id)), e.platforms, new Date(e.at)) });
    const job = r.job_id ?? r.request_id;
    if (!job) throw new Error(`${e.id}: no job in the answer, the old post is kept: ${JSON.stringify(r).slice(0, 300)}`);
    await call(`/uploadposts/schedule/${e.job}`, { method: 'DELETE' });
    e.replaced = e.job;
    e.job = job;
    e.thumbnail = true;
    fs.writeFileSync(LOG, JSON.stringify(l, null, 1) + '\n');
    await new Promise((res) => setTimeout(res, 3000));
  }
} else if (cmd === 'redo' || cmd === 'split') {
  // redo: a waiting post uploaded again with today's texts, cover and first
  // comment, at --at (local time) or its own time; then the old one is
  // cancelled (Upload-Post cannot change those of a waiting post).
  // split: every waiting post with YouTube among other networks, again as two
  // (YouTube ahead, see the top), at its own time.
  const { scheduled_posts: waiting = [] } = await call('/uploadposts/schedule');
  const live = new Set(waiting.map((p) => p.job_id));
  let l = log();
  const posts = l.filter((x) => x.account === ch.account && x.profile === ch.profile && x.job && live.has(x.job));
  const work = cmd === 'redo' ? [posts.filter((x) => x.id === id)] : posts.filter((x) => !x.publishAt && x.platforms.length > 1 && x.platforms.includes('youtube') && youtubeAhead(new Date(x.at))).map((x) => [x]);
  if (cmd === 'redo' && !work[0].length) throw new Error(`${id} has no post waiting at Upload-Post (published.json)`);
  for (const old of work) {
    const sid = old[0].id;
    const platforms = [...new Set(old.flatMap((x) => x.platforms))];
    let at = new Date(old[0].publishAt ?? old[0].at);
    if (opt('--at')) {
      const [d, tm] = opt('--at').split('T');
      const [y, mo, dd] = d.split('-').map(Number);
      const [h, mi] = tm.split(':').map(Number);
      at = zoned(y, mo, dd, h, mi);
    }
    if (+at < Date.now() + 20 * 60e3) throw new Error(`${sid}: ${at.toISOString()} is too close`);
    console.log(`${sid}: ${old.map((x) => `${x.platforms.join(',')} at ${x.at}`).join(' + ')} → ${at.toISOString()}`);
    if (process.argv.includes('--dry')) continue;
    await check(platforms);
    const t = texts(findShort(sid));
    const made = await send(sid, t, platforms, at);
    for (const x of old) await call(`/uploadposts/schedule/${x.job}`, { method: 'DELETE' });
    const base = { id: sid, account: ch.account, profile: ch.profile, title: t.youtube.title, thumbnail: true, firstComment: Boolean(t.first), scheduledAt: old[0].scheduledAt, redoneAt: new Date().toISOString(), replaced: old.map((x) => x.job).join(',') };
    const i = l.indexOf(old[0]);
    l = l.filter((x) => !old.includes(x));
    l.splice(i, 0, ...made.map((m) => ({ ...base, ...m })));
    fs.writeFileSync(LOG, JSON.stringify(l, null, 1) + '\n');
  }
} else if (cmd === 'schedule') {
  const short = findShort(id);
  const platforms = opt('--platforms')?.split(',') ?? ch.platforms;
  const dup = platforms.filter((pl) => mine().some((e) => e.id === id && e.platforms.includes(pl)));
  if (dup.length && !process.argv.includes('--retry')) throw new Error(`${id} is already scheduled on ${dup.join(', ')} (published.json)`);
  if (platforms.includes('facebook') && !ch.facebookPage) throw new Error('no facebookPage in channel.json (see: check)');
  if (platforms.includes('pinterest') && !(ch.pinterestBoard && ch.wishlist)) throw new Error('no pinterestBoard or wishlist link in channel.json');
  const t = texts(short);
  await check(platforms);
  let at = nextSlot();
  if (opt('--at')) {
    const [d, tm] = opt('--at').split('T');
    const [y, mo, dd] = d.split('-').map(Number);
    const [h, mi] = tm.split(':').map(Number);
    at = zoned(y, mo, dd, h, mi);
  }
  console.log(`${id}: scheduling for ${at.toISOString()} (${ch.timezone} ${at.toLocaleString('es-ES', { timeZone: ch.timezone })}) on ${platforms.join(', ')}…`);
  const made = await send(id, t, platforms, at);
  const l = log();
  for (const m of made) l.push({ id, account: ch.account, profile: ch.profile, title: t.youtube.title, firstComment: Boolean(t.first), scheduledAt: new Date().toISOString(), ...(dup.length ? { retry: 'the first upload failed on ' + dup.join(', ') } : {}), ...m });
  fs.writeFileSync(LOG, JSON.stringify(l, null, 1) + '\n');
} else {
  console.log('usage: preview <id> | check | schedule <id> [--at YYYY-MM-DDTHH:MM] [--platforms a,b] [--retry] | retime | list | rethumb | redo <id> [--at] | split [--dry]');
}
