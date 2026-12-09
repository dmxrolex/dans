# Club Neon: multiplayer disco Telegram Mini App

> Vision, roadmap and decisions: see [PROJECT.md](PROJECT.md).

A virtual club inside Telegram. Everyone in the room is on the same dance floor
with their own avatar and name, dancing to the same live DJ set, in sync.
Chat messages pop up above the sender and the camera zooms in on them
(the "spotlight").

Runs entirely on **Telegram Serverless** (backend functions, database and Mini App hosting).

## What's in v0.2 (core only, no economy yet)

v0.2 follows the reference clips: a 3D club with a pixel-art crowd.

| Feature | How it works |
|---|---|
| Stage (Three.js) | Voxel equalizer wall reacting to the music, stage with neon strips, DJ booth with LED panel, sweeping light beams, lasers + confetti on drops, neon rings, light-up checker floor |
| Crowd | Pixel-art sprites (8 character types: human, cat, bunny, frog, robot, skeleton, ninja, alien × colours, hair, tops, extras). Generated in code, so it's original art with nothing to license |
| Names | Big white pixel-font names with black outline, overlapping like the reference |
| Chat | Pixel speech bubble above the sender + the camera flies in on them for about 3 s (spotlight) + comment feed |
| Camera | Slow cinematic drift, pushes in on drops, flies to commenters |
| Music | **Licensed files** listed in `web/music/tracks.json` play as one synced set. If the list is empty, 4 built-in 8-bit style tracks synthesized in the browser |
| Sync | Every phone derives the current track/beat from server time: same song position, same drop, same dance moves |
| Dancing | 18 moves locked to the beat (incl. a disco set: Disco Point, Hustle, Bump, Twist, Step Clap, Robot, Floss, Charleston, Cabbage Patch, Sprinkler) |
| Telegram gifts | 👕 → 🎁 My Gifts: wear any gift from your Telegram profile as your character (animated, with rarity badge). Server checks ownership |
| Phones | **Landscape only.** In Telegram (Bot API 8.0+) the app goes fullscreen and locks to landscape; holding the phone upright shows a "turn your phone sideways" screen |
| Sprite packs | `web/avatars/packs.json` can add character sheets in the **Stream Avatars layout** (rows idle, run, sit, stand, jump, + a dance row), but only art you have rights to |

### Adding music (`web/music/tracks.json`)

```json
[
  { "title": "Track name", "file": "track1.mp3", "bpm": 128, "duration": 215.3,
    "offset": 0.42, "drops": [[64.1, 94.2], [150.0, 180.0]] }
]
```
`duration`, `offset` (first downbeat) and `drops` are in seconds. Put the files
in `web/music/`. Use only music you hold a licence for (commissioned, bought with
a licence that allows streaming in an app, or CC-BY with credit). Popular songs
and covers of them need publisher licences.

### Adding sprite packs (`web/avatars/packs.json`)

```json
[
  { "name": "Pirate", "file": "pirate.png", "frameW": 64, "frameH": 64,
    "rows": { "idle": [0, 4], "run": [1, 6], "jump": [4, 2], "dance": [5, 6] } }
]
```
`[row, frameCount]`, 0-based. The first pack becomes character #8, the next #9, and so on (up to #15).
Stream Avatars' own and Workshop avatars do **not** come with a licence for use
outside their app. Commission an artist, or get written permission from the creator.

## Project layout

```
tgcloud.jsonc            Serverless config ("static": "web")
tgcloud/schema.js        DB tables: players, chat
tgcloud/lib/config.js    limits + MINI_APP_URL
tgcloud/lib/room.js      input validation
tgcloud/endpoints/join.js   POST /api/join  (enter the club)
tgcloud/endpoints/sync.js   POST /api/sync  (heartbeat: position, move, chat, look → room state)
tgcloud/handlers/message.js /start → "Enter the club" button
web/                     the Mini App (plain JS modules, no build step)
  js/music.js            DJ engine (files or synth) + shared timeline
  js/sprites.js          pixel character generator + dance frames
  js/stage3d.js          Three.js club, crowd, camera
  vendor/                three.js r160 (MIT)
  fonts/                 Pixelify Sans (OFL), incl. Cyrillic
  music/tracks.json      your licensed playlist (empty = built-in tracks)
  avatars/packs.json     optional sprite packs
  js/ui.js, js/main.js   UI, sync loop, render loop
dev/                     local dev server + SDK mock + multiplayer test (not deployed)
```

## Unity build (in progress)

The game is being rewritten in Unity (`unity/`, Unity 6000.3.28f1, WebGL). GitHub Actions builds
it on every push to `main` that touches `unity/` (or by hand: Actions → "Unity WebGL" → Run
workflow) and uploads the build as the artifact `zuvo-webgl`.

One-time licence setup (free Unity Personal):
1. Install Unity Hub, sign in, and activate a Personal licence (Preferences → Licenses → Add).
2. Find the licence file:
   Windows `C:\ProgramData\Unity\Unity_lic.ulf`,
   macOS `/Library/Application Support/Unity/Unity_lic.ulf`,
   Linux `~/.local/share/unity3d/Unity/Unity_lic.ulf`.
3. In GitHub: repo Settings → Secrets and variables → Actions → New repository secret:
   `UNITY_LICENSE` (the whole `.ulf` file contents), `UNITY_EMAIL`, `UNITY_PASSWORD`.
   Never paste these anywhere else.

The world is built from code (no scene editing needed). In the editor, endpoint calls go to the
local dev server (`npm run dev`, port 8787) and canvas text shows as flat placeholders; text and
emoji render properly in the WebGL build.

## Run locally

Requires Node 22+.

```bash
npm install
npm run dev            # http://localhost:8787
```

Open several browser windows (or `?dev=Name`) to see multiple players.
Multiplayer smoke test (needs Playwright): `node dev/e2e-landscape.mjs`.

The dev server runs the real `tgcloud/endpoints/*.js` against a local SQLite
mock of the platform SDK (`dev/sdk/`). Only the raw-SQL part of `db` is mocked,
which is why the endpoints use `db.run/all/get` with the `sql` tag.

## Deploy to Telegram Serverless

1. In **@BotFather**: create a bot (`/newbot`), open it → **Serverless** → turn it on.
2. In BotFather → Serverless → **CLI Access** → copy the access token.
3. In this folder:
   ```bash
   npm install
   npx tgcloud login      # paste the CLI token
   npx tgcloud push       # uploads tgcloud/ + web/, prints the Mini App URL
   npx tgcloud migrate    # creates the players/chat tables
   ```
4. Paste the printed `https://app<id>.tgcloud.ai/` into `MINI_APP_URL` in
   `tgcloud/lib/config.js`, then `npx tgcloud push` again.
5. In BotFather, set that URL as the bot's **Mini App** / menu button so users can open it.
6. Message the bot `/start` → **Enter the club**.

## Design notes and known limits

- **No realtime channel.** Telegram Serverless (as documented on 2 Dec 2026)
  offers request/response endpoints only, with no websockets or push. Multiplayer is
  done by **polling `sync` every 1.5 s** with interpolation on the client. Chat
  appears within about 1.5 s. Load is about 0.7 requests/second per online player.
- **Unpublished limits.** Telegram hasn't published execution-time, request-rate,
  DB-size limits or pricing for Serverless. Check them before a big launch,
  because the polling design is the main cost driver.
- **Music sync accuracy** depends on round-trip time (typically within ±100 ms
  between phones). That's fine for people in different places.
- **Licensed music only** in `web/music/`. Downloading from YouTube breaks its terms,
  and popular songs need licences.
- Dev only: `?shift=<ms>` moves the visuals along the set timeline (to preview drops).
- The crowd is capped at 120 avatars per room view to keep phones smooth.
- iOS: sound starts only after the "Enter the club" tap (browser autoplay rules).

## Next (planned)

Daily check-in and streaks, side games, Stars purchases (spotlight boosts,
effects, cosmetics), Telegram Gifts on the dance floor, crews/rooms per group chat.

## Fonts

Pixelify Sans and Lilita One (Juan Montoreano), both SIL Open Font License; licences in `web/fonts/`.

## Art credits

Shop backdrop and card art (`web/assets/shop/`) were generated with AI image
models: FLUX.1-schnell (Apache-2.0) on Hugging Face and Pollinations.ai.
The 3D shop character (`web/assets/mira/commander.glb`) was made by the project owner.
The 3D model is compressed with meshoptimizer (MIT, decoder in `web/vendor/libs/`).

The 3D crowd characters (`web/assets/characters/`) are made from **VRoid sample avatars
released under CC0** (pixiv Inc. / VRoid Project; files from the
[madjin/vrm-samples](https://github.com/madjin/vrm-samples) collection; the CC0 licence is
stored inside each source file and checked by the converter): Kaito ← Sakurada Fumiriya,
Ren ← HairSample_Male, Sora ← HairSample_Male (recoloured), Vita ← Vita,
Shibu ← Darkness Shibu, Rubi ← Victoria Rubin, Shino ← Sendagaya Shino. They were
simplified, re-textured into one atlas and renamed by `dev/tools/build-characters.sh`.
CC0 needs no attribution; we credit them anyway. `SkeletonUtils.js` is from three.js (MIT).

## Music credits

The playlist (heavy set: metal, rock, industrial, punk-electronic, 8-bit) uses tracks by
Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0
(https://creativecommons.org/licenses/by/4.0/): Metalmania, Summon the Rawk, Exhilarate,
Ready Aim Fire, Blown Away, Club Diver, Video Dungeon Boss, Go Cart.
The app shows the credit when each track starts.

## Beat analysis (auto camera, shakes, auto-dance)

`node dev/analyze-tracks.mjs` (needs ffmpeg) reads every `web/music/*.mp3` and
writes its BPM, beat offset, per-bar energy and sections (intro / groove / build /
drop / break / outro) into `web/music/tracks.json`. Every phone uses that same
data, so camera cuts (🎬 Auto), drop flashes, shakes and auto-dance switches
happen at the same moment for everyone. While audio plays, live bass hits from
the analyser also drive the shake.
