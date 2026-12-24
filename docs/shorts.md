# How we make the "Did you know…?" shorts (Eden to Heaven)

This is the full recipe for the game's short vertical videos for YouTube Shorts,
Instagram Reels, TikTok, Facebook and Pinterest. Give it to anyone, person or agent, who
makes more of them, so every video looks and sounds the same.

Repository: `Bible-Games-Project/bible-rpg`, branch `main`. All the paths
below are inside it. The finished videos can be watched at
`https://bgp-bible-rpg.pages.dev/shorts/<id>.mp4`.

## 0. The format since December 2026 (overrides 1–3 and 6 where they differ)

The maintainer approved this with noah-raven, and every new short follows it:

- **Hook:** a curiosity gap that does not give the answer away, e.g. `"hook": "Noah's FIRST bird wasn't the dove"` with `"kicker": ""` (no written "Did you know?"). It is also the thumbnail. The voice still opens with "Did you know…".
- **Topics:** curious, not easy and not well known, and never a fact an earlier short already used.
- **The narrator** is on screen only during the hook.
- **The closing question** (`ask`, the last sentence of the narration) is spoken and shown in a box from the scene's `askAt`, over gameplay about the question, with no narrator. Minigames may be staged frame by frame (see noah-raven.js).
- **Length:** about 15–19 s, then a ~3 s end card with ONE call to action.
- **The end card:** the short's `cta` from `channel.json` `ctas`, taken in turn: wishlist → discord → donate → pray → games. Each has its own picture, made by `tools/shorts/endcards.mjs`, and its button position (`top`). `tools/shorts/cta-preview.mjs` draws them all into public/shorts/cta-preview.jpg. The post texts and links follow the cta.

## 1. The format

- Vertical 1080×1920 at 30 fps, about **20 seconds** long (20–22 s).
- **English**.
- One **"Did you know…?" curiosity** per video, taken from a chapter of the
  game that is already finished: Eden, and Cain and Abel. Before every batch,
  check whether a new chapter has been finished, and use it too.
- Each video ends with the **Bible reference** (e.g. Genesis 2:19–20). The
  facts must come from the text of the Bible.
- All the images are **the game itself**, recorded from inside it: its maps,
  its characters and its effects. They are not drawn or generated apart.

## 2. The timeline of one short

| Time | What is on screen |
|---|---|
| 0 – ~4.5 s | **Hook.** A dark box with a gold border near the top shows "DID YOU KNOW?" and the question (e.g. "Did you know Adam named the animals?"). The **narrator** stands at the bottom and talks. The game scene moves behind them. |
| ~4.5 s – endAt | **The story.** The narrator leaves. The game scene plays: characters appear, walk and react, the camera cuts and zooms, and name labels ("Adam", "Eve") pop over the characters. A small pill near the top shows the Bible reference. Captions follow the voice word by word. |
| endAt – end (last ~2.5 s) | **End card**, the call to action (see 6). |

The **first frame** is also the video's cover (thumbnail): it has the hook
in full and the narrator.

## 3. The text (narration)

Each short has one entry in `tools/shorts/shorts.json`:

```json
{
  "id": "eden-naming",
  "title": "Did you know Adam named the animals? 🦁",
  "question": "Did you know Adam named the animals?",
  "reference": "Genesis 2:19–20",
  "narration": "Did you know God gave Adam the job of naming the animals? In Genesis chapter two, God brought every beast of the field and every bird of the air to Adam, to see what he would call them. And whatever Adam called each living creature, that was its name.",
  "narrator": "quiet"
}
```

The rules for writing them:
- **45–52 words**, which is about 15–17 s of voice.
- Start with the hook, the question itself: "Did you know…?"
- Then retell the verses simply, staying close to the Bible's own words.
  Name the book and chapter ("In Genesis chapter two…").
- End with a short line that lands the point.
- The title is the question plus one emoji.

## 4. The voice (ElevenLabs)

- The voice is the **game's own narrator**, so the channel sounds like the game.
  - ElevenLabs voice **"Spuds Oxley"**, voice id `NOpBlnGInO9m6vDvFkFC`, a warm older man.
  - Model `eleven_v4`, with stability **0.3**, similarity boost **0.75**, speed **1.0** and seed **7**.
- We call the "with timestamps" endpoint (`text-to-speech/{voice}/with-timestamps`), so we get each word's timing for the captions.
- "LORD" is spoken as "Lord".
- Script: `node tools/shorts/voice.mjs <id>`. It writes `art/shorts/<id>/voice.mp3` and `art/shorts/<id>/words.json`.
- Cost: about **90 credits per short**. The ElevenLabs account is the paid Starter.
- The key comes only from the environment variable `ELEVENLABS_API_KEY`. It is never written into a file.
- The voice starts 0.4 s into the video (`voiceAt`).

## 5. The narrator (the old man in the corner)

- **The images** are 6 drawings by the maintainer. **Keep them, never replace them.** They are in `art/shorts/narrator/poses/`:
  - `quiet-closed.png` and `quiet-open.png`: standing calmly.
  - `assenyala-closed.png` and `assenyala-open.png`: pointing.
  - `openhands-closed.png` and `openhands-open.png`: open hands.

  Each pose is the same drawing twice, with the mouth shut and with it open.
- **The poses take turns**, one per short: quiet → assenyala → openhands → quiet… (the maintainer). All three open and shut the mouth and blink.
- **The notes for a pose** are in `art/shorts/narrator/poses/<pose>.json`. They say where the mouth and eyes are, the skin and lash colours, and the crop. `open` says where the open drawing lies over the shut one (assenyala is shifted and openhands is another size).
- **The talking animation:** `tools/shorts/narrator.mjs` builds the layers from these files:
  - the portrait with the mouth shut;
  - the open mouth, cut from the open drawing round the mouth only;
  - a half-open mouth;
  - closed eyes, for blinking.

  While the voice plays, the mouth follows each syllable (shut, half or open) from the voice's loudness, and he blinks from time to time.
- **Where and when:** he stands at the bottom of the frame, 84% of its width, with a soft shadow. He shows only during the hook (about 0–4.5 s, the scene's `narrator` spans).
- Also in that folder: `art/shorts/narrator/grandpa-portrait.png`, an earlier portrait that is not used.

## 6. The call to action (end card)

- **Image:** `public/shorts/end-card.jpg`, made from the maintainer's poster art for the game. It is also at https://bgp-bible-rpg.pages.dev/shorts/end-card.jpg.
- **Text on it:**
  - "A Bible adventure game · coming soon"
  - "**Add it to your wishlist · link in bio**", in a box with a gold border that pops in.
- **Why:** the game is not out yet, so the call to action asks people to wishlist it.
- **Timing:** it fades in at the scene's `endAt`, about 2.5 s before the end, and slowly zooms out.
- The text is set in `tools/shorts/record.mjs`: `endSub` and `endCall`.

## 7. Look of the texts

- **Font:** "Pixelify Sans", the game's pixel font, from `src/assets/fonts/`.
- **Colours:** white, gold `#e8c467` and dark brown boxes.
- **Captions:**
  - a few words at a time, big (44 px on the 540-wide layout) and white with a dark outline, at about 63% of the height;
  - the word being spoken turns yellow `#ffd84a` and grows a little.
- **Name labels:** cream bubbles with dark text over the characters.
- All of it is in `tools/shorts/overlay.js`.

## 8. Music and sound

- **Background music:** the maintainer's own tracks, in `art/shorts/music/`:
  - Ancient-Mystery
  - The-Discovery
  - Secrets2
  - Chronique-de-l-Aventure
  - Secrets1
  - The-Discovery-2

  Each short takes the next one in turn (`tracks.json`; a short's `music` can pick one).
- **How it is mixed:**
  - the music is quiet under the voice (ducked), fades in, and fades out over the last 1.8 s;
  - soft "pop" sounds play on key moments (the scene's `chimes`), and the game's own effects play too (e.g. the holy sound);
  - the final mix is normalised to −14 LUFS, the level social networks expect.
- Everything is ours or the maintainer's, so there are no copyright problems.

## 9. The scene (what the game shows)

Each short has a script in `tools/shorts/scenes/<id>.js`. For an example, see `tools/shorts/scenes/eden-rib.js`. It contains:

| Field | What it does |
|---|---|
| `mission` | Where in the game to start: `eden.m04` or `cain.m03`. |
| `active` | Who is played. |
| `setup` | Places the characters. |
| `camera` | Keys of `[time, x, y, zoom, 'cut'?]`. |
| `cues` | Things that happen at given times: someone appears, a light, an emote, a name label. |
| `hookEnd`, `endAt`, `length` | When the hook ends, when the end card starts, and the video's total length. |

The shots should follow the narration: when the voice says "Eve", we see Eve.

Lessons from the recordings:
- During the hook the question sits at the top and the narrator covers the lower middle: put the characters just under the question (camera about 60–120 world px below their feet) or to the sides.
- A walk started with `S.walk` must end before the next cue that `show`s the same actor, or the unfinished walk moves them back.
- The camera stops at the map's edges: near an edge a point can't be centred, so labels there may need to sit higher.
- A name label stays until the end card: in a later wide shot keep it inside the frame. Only name who the words speak of (no "Adam" while the voice names Jubal or Enos).
- A point to label is `{ x, y, topY: () => y }`; `X.at` exists only in the scenes that define it.
- `SHORT.labels` keeps labels whose element was removed: to change the text of the label just made, use `SHORT.labels.at(-1)`, not `labels[0]` (that one may be gone, and the change never shows).
- One world px is about 1.87 × zoom screen px (1080×1920): use it to put characters below the hook box (it ends at ~31 % of the height).

## 10. Making one, step by step

1. Write the entry in `tools/shorts/shorts.json`.
2. Make the voice: `node tools/shorts/voice.mjs <id>`.
3. Write the scene: `tools/shorts/scenes/<id>.js`, timing it with `words.json`.
4. Build the game and serve it: `bun run build`, then `node tools/shorts/serve.mjs`.
5. Record it: `node tools/shorts/record.mjs <id>` (about 7–8 minutes). Add `--every 60` for a quick preview.
6. Put the video together: `node tools/shorts/make.mjs <id>`. It writes `public/shorts/<id>.mp4` and the cover `public/shorts/<id>.jpg`.
7. Watch it, then commit.

AGENTS.md has the technical details of the headless browser, ffmpeg and the Cain chapter.

## 11. Publishing

The script is `tools/shorts/publish.mjs`, which uses the Upload-Post API. Upload-Post publishes each video by itself at its time.

**The account**
- Upload-Post premium account **biblegamesproject@gmail.com**.
- One profile per game. Eden to Heaven is the profile **Brand_1_RPG** (`profile` in `tools/shorts/channel.json`): YouTube "Bible Games Project", Instagram and TikTok biblegamesproject, the Facebook page "Bible Games Project" and the Pinterest board "Bible Games".
- The API key is read only from the environment variable `UPLOAD_POST_BGP_API_KEY`, never from a file. The script refuses a key that belongs to another account.

**The calendar**
- One short **every day at 17:52 Madrid time** (every two days until 22 November 2026), on all 5 networks at once (`everyDays` and `time` in `channel.json`). It was 18:00 until 23 November 2026. The maintainer moved it off the hour because many scheduled posts reach YouTube at round hours, and eden-dust hit YouTube's upload limit at 18:00. `publish.mjs retime` moved every waiting post to the new time on its own day.
- Each new short goes 2 days after the last one scheduled.
- **YouTube goes ahead** (since 22 December 2026, as the profiles Brand_2_BibleFun and Brand_3_PolygonBible do). Each short is two Upload-Post posts. YouTube's copy is uploaded that morning at 09:52 Madrid (`youtubeUpload` in `channel.json`) and YouTube itself makes it public at 17:52 (`youtube_publish_at`). The other four networks post at 17:52. Before, YouTube's upload happened at 17:52 and sometimes hit Upload-Post's shared daily YouTube limit: abraham-firepot was missing on 22 December. `publish.mjs schedule` does this by itself. `split` changed the posts already waiting. The YouTube copy carries no `first_comment` (the video is still private when it is uploaded): `comments.mjs first` posts it.

**The texts** (in English; `node tools/shorts/publish.mjs preview <id>` prints them without sending anything)
- **YouTube**
  - Title: `<question> <emoji> | Bible Story #Shorts`, at most 70 characters. When it doesn't fit, it drops " | Bible Story": `<question> <emoji> #Shorts`.
  - Description:
    1. `<question> The Bible story from <reference>, from Eden to Heaven, a Bible adventure game.`
    2. the narration;
    3. `📖 <reference>`;
    4. `🎮 Eden to Heaven: a Bible adventure game, coming soon. Add it to your wishlist!`;
    5. `#Bible #BibleStories #DidYouKnow #BibleGame #Genesis`.
  - Category 27 (Education).
  - Tags: Bible, Bible stories, Bible facts, Bible game, Christian game, Genesis, Did you know, Sunday school, Eden to Heaven, plus the names seen in the video (`names` in `shorts.json`: Adam, Eve, Cain, Abel…).
- **Instagram and Facebook**
  - The title (question and emoji), then `📖 <reference>`, then the wishlist line, then `#BibleStories #BibleFacts #ChristianGames #Genesis #EdenToHeaven`.
  - On Instagram the wishlist line ends with "Link in bio."; on Facebook it ends with the link https://www.biblegamesproject.com/.
- **TikTok**
  - The same, ending with "Link in bio.", then `#BibleTok #ChristianTikTok #BibleStories #DidYouKnow #EdenToHeaven`.
- **Pinterest**
  - Title: `Bible Story: <question>`.
  - Description: the narration, then `📖 <reference> · Bible story, Bible facts, Sunday school, Christian game, <names>, Genesis, Eden to Heaven.`
  - Link: https://www.biblegamesproject.com/ (`wishlist` in `channel.json`; the game has no store page yet).

The `#Genesis` hashtag is the book of the reference, so it changes when a short comes from another book.

Upload-Post keeps a title and a caption for each network. The script sends both for every network (e.g. `instagram_title` and `instagram_description`), or Instagram and TikTok would take YouTube's description.

**The record:** every scheduled post is noted in `tools/shorts/published.json`, with its account, profile, date and job id.

**When a network fails.** A post can fail on one network and go out on the others. Check it with Upload-Post's `GET /api/uploadposts/status?job_id=<job>`. On 23 November 2026, eden-dust failed on YouTube with `youtube_rate_limited`; the other four networks published it. It was sent again to YouTube alone with `schedule eden-dust --platforms youtube --at <a few minutes ahead> --retry`.

**Replying to comments (automatic).** Every day at 18:00 UTC (19:00 Madrid in winter, about an hour after the posts), the GitHub Actions workflow `.github/workflows/reply-comments.yml` runs `tools/shorts/reply-comments.mjs`. It reads the comments of the profile's posts (YouTube, Instagram, Facebook, TikTok) through Upload-Post, has Claude (`claude-opus-5-5`) write a short, kind reply in the commenter's language, as the creator, and posts it. Spam, scams and hate get no reply. Upload-Post can't read Pinterest comments nor give likes. The answered ids are kept in the Actions cache (`tools/shorts/.replied.json`, not committed). It needs two repository secrets: `UPLOAD_POST_BGP_API_KEY` and `ANTHROPIC_API_KEY`. `--dry` shows the replies without sending them (also an option of "Run workflow"). The format of the comments Upload-Post returns hadn't been seen yet when the script was written (no comments existed): check the first runs' logs.

**Other videos on the channel.** On 24 December 2026, the maintainer's promo video "Two brothers making games for Christ | Bible Games Project" was scheduled for YouTube only (an ordinary 16:9 video for the website, with their own thumbnail). The maintainer stopped it before it went out ("me he equivocado en algo"), so it was cancelled. They sent the corrected video the same morning, and it was scheduled for 09:03 Madrid (Upload-Post job 49c1a9dbc2784f85bc9d906045929654), with the same thumbnail and texts. It is up: https://www.youtube.com/watch?v=BPIzmcPDI6A It is not in published.json, which lists only the shorts.

**Horizontal clips for the maintainer's own videos** (24 December 2026). `tools/shorts/clip.mjs <name>` (after `bun run build`) plays a short's scene at 1920×1080, silent, with nothing over the game, and keeps a window of it. The clip file `tools/shorts/clips/<name>.js` names the scene, `from`/`to` (scene seconds) and, optionally, its own camera and an extra `setup`. The output is `public/clips/<name>.mp4`, so the preview serves it at /clips/<name>.mp4. So far: eden-temptation (the serpent in the tree, Eve and Adam) and noah-ark (sheep going into the ark).

## 12. The videos made so far (23 November 2026)

| id | Question | Reference | New calendar (17:52 Madrid from 24 Nov) |
|---|---|---|---|
| eden-naming | Did you know Adam named the animals? 🦁 | Genesis 2:19–20 | Sun 22 Nov 2026 |
| eden-rib | Did you know Eve was made from Adam's rib? 🦴 | Genesis 2:21–23 | Tue 24 Nov 2026 |
| cain-shepherd | Did you know Abel was the first shepherd? 🐑 | Genesis 4:2–4 | Thu 26 Nov 2026 |
| eden-figleaves | Did you know the first clothes were fig leaves? 🍃 | Genesis 3:7, 21 | Sat 28 Nov 2026 |
| cain-offering | Did you know why God accepted Abel's offering? 🔥 | Genesis 4:3–5 · Hebrews 11:4 | Mon 30 Nov 2026 |
| eden-cherubim | Did you know angels guarded Eden's gate? ⚔️ (narrator: assenyala) | Genesis 3:22–24 | Wed 2 Dec 2026 |
| cain-keeper | Did you know Cain asked: Am I my brother's keeper? 🌾 (narrator: openhands) | Genesis 4:9–16 | Fri 4 Dec 2026 |
| eden-gardener | Did you know Adam's first job was gardening? 🌱 (narrator: quiet) | Genesis 2:15 | Sun 6 Dec 2026 |
| cain-warning | Did you know God warned Cain before he sinned? 🚪 (narrator: assenyala) | Genesis 4:5–7 | Tue 8 Dec 2026 |
| eden-twotrees | Did you know Eden had two special trees? 🌳 (narrator: openhands) | Genesis 2:9 | Thu 10 Dec 2026 |
| cain-mark | Did you know God put a mark on Cain? ✋ (narrator: quiet) | Genesis 4:13–15 | Sat 12 Dec 2026 |
| eden-serpent | Did you know the serpent twisted God's words? 🐍 (narrator: assenyala) | Genesis 3:1–6 | Mon 14 Dec 2026 |
| cain-brothers | Did you know Cain was the first baby ever born? 👶 (narrator: openhands) | Genesis 4:1–2 | Wed 16 Dec 2026 |
| eden-hiding | Did you know Adam and Eve hid from God? 🙈 (narrator: quiet) | Genesis 3:8–9 | Fri 18 Dec 2026 |
| eden-promise | Did you know the first promise of Jesus is in Genesis? ✝️ (narrator: assenyala) | Genesis 3:15 | Sun 20 Dec 2026 |
| eden-dust | Did you know Adam was made from dust? ✨ (narrator: assenyala) | Genesis 2:7 | Mon 23 Nov 2026 |
| cain-farmer | Did you know Cain was the first farmer? 🧺 (narrator: openhands) | Genesis 4:2–3 | Wed 25 Nov 2026 |
| eden-river | Did you know a river flowed out of Eden? 🌊 (narrator: assenyala) | Genesis 2:10–14 | Fri 27 Nov 2026 |
| cain-seth | Did you know Adam and Eve had a third son? 🌅 (narrator: openhands) | Genesis 4:25 | Sun 29 Nov 2026 |
| eden-alone | Did you know the first thing God called not good? 💞 (narrator: openhands) | Genesis 2:18 | Tue 1 Dec 2026 |
| cain-music | Did you know the first musician is in Genesis? 🎵 (narrator: quiet) | Genesis 4:21 | Thu 3 Dec 2026 |
| eden-mist | Did you know there was no rain at first? ☁️ (narrator: assenyala) | Genesis 2:5–6 | Sat 5 Dec 2026 |
| cain-righteous | Did you know Jesus called Abel righteous? ⭐ (narrator: openhands) | Matthew 23:35 | Mon 7 Dec 2026 |
| eden-freely | Did you know Adam could eat from almost every tree? 🍎 (narrator: quiet) | Genesis 2:16–17 | Wed 9 Dec 2026 |
| eden-blame | Did you know Adam blamed Eve? 👉 (narrator: assenyala) | Genesis 3:11–13 | Fri 11 Dec 2026 |
| cain-nod | Did you know Cain built the first city? 🧱 (narrator: openhands) | Genesis 4:16–17 | Sun 13 Dec 2026 |
| cain-callupon | Did you know when people began to call on God's name? 🙏 (narrator: quiet) | Genesis 4:26 | Tue 15 Dec 2026 |
| eden-thorns | Did you know thorns first appear after the fall? 🌵 (narrator: assenyala) | Genesis 3:17–19 | Thu 17 Dec 2026 |
| eden-evename | Did you know what Eve's name means? 💛 (narrator: openhands) | Genesis 3:20 | Sat 19 Dec 2026 |

**Status:**
- **New account** (biblegamesproject@gmail.com, profile Brand_1_RPG): **all 5 are scheduled** on YouTube, Instagram, Facebook, TikTok and Pinterest at these dates (one Upload-Post job per short, scheduled on 20 November 2026; job ids in `tools/shorts/published.json`).
- eden-cherubim and cain-keeper were scheduled on 21 November 2026. The next short goes on Sunday 6 December 2026 at 18:00, then every two days.
- The 8 shorts from 6 to 20 December were approved and scheduled on 21 November 2026 (all 5 networks). Their texts also carry the story's own name, which people search for: the hashtag #AdamAndEve or #CainAndAbel, and the YouTube tags "Adam and Eve, Garden of Eden" or "Cain and Abel".
- From 23 November 2026 one short goes out **every day**: the 14 shorts on the odd days from 23 November to 19 December (in the table, after eden-promise) were approved and scheduled on 23 November 2026, between the ones already on the even days. Their voices were made with the second ElevenLabs key (`ELEVENLABS_API_KEY_2`). The next free slot is Monday 21 December 2026 at 17:52, then every day.
- The first 7 new-format shorts were approved on 15 December 2026; 6 were scheduled that day, one a day from 21 to 26 December 2026 at 17:52 (babel-comedown, abraham-firepot, eden-lifetree, noah-ayear, abraham-melchizedek, cain-lamech). noah-sevenpairs followed on 27 December 2026, after the pray card was changed to say who Pau and Joan are (the maintainer: people don't know them). The next free slot is 28 December 2026.
- **Old account** (biblequiz.truechrist@gmail.com, profile "default", YouTube "Bible Quiz" and Instagram biblequiz.truechrist): the first schedule, paused and then **cancelled** on 20 November 2026. Nothing was ever published there, and nothing is scheduled there now.
