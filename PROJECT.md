# PROJECT.md — Club Neon: vision, plan and handover guide

> **Read this first.** This is the single source of truth for *what* we are
> building and *why*. Code-level rules live in `AGENTS.md` (Telegram Serverless
> platform) and `README.md` (run/deploy). When the vision, a decision or the plan
> changes, **update this file in the same commit** and add a line to the
> [Decision log](#9-decision-log).

Last updated: 2026-12-03 (v0.6 gold/snow economy + anime shop) · Working title: **Club Neon** (repo: `dmxrolex/dans`)

---

## 1. One-line vision

A **Telegram Mini App virtual club**: everyone who opens it is a pixel-art
character dancing in sync on a 3D neon stage to a live DJ set. When someone
comments (or later, sends a gift), the camera flies onto them and their comment
appears on their character, so every viewer becomes part of the show.

## 2. Where the idea comes from (reference)

- **Origin:** a TikTok streamer ("Игровой Археолог"-style gaming streams) runs an
  interactive live: all viewers appear as **pixel-art sprites** dancing on a stage
  in front of a **giant white voxel/cube equalizer wall**, with an **anime-style DJ**,
  light beams, lasers, neon rings ("8"), confetti. Viewer **names float above
  their sprites in big white outlined text** (overlapping, dense crowd).
  When a viewer **comments or sends a gift**, the camera **zooms hard onto their
  sprite** and the comment shows in a **pixel speech bubble**. The format grew the
  streamer's followers fast because every viewer is part of the show.
  (Those streams appear to use the "Stream Avatars" overlay; see licensing.)
- **Our evolution:** not a livestream. A standalone **multiplayer Telegram Mini
  App** where the crowd *is* the users, with its own **economy** (Telegram Stars,
  Telegram Gifts) and **retention loops** so people come back.
- **Look and feel the owner wants:** bright, "impressive and simple", audio-reactive
  (FreqReact-style motion: things pulse to bass/kick/hats), Geometry-Dash-like
  energy, *something interesting every second*, loud, punchy dance music.
- **The owner rejected** an early flat cartoon 2D version as "nonsense". The 3D
  stage + pixel crowd direction (v0.2+) is the accepted direction.

## 3. Product principles

1. **The crowd is the show.** Seeing yourself on stage plus being spotlighted is the core hook.
2. **Everything is synced to the music.** Moves, lights, camera cuts, shakes and
   flashes follow the beat and song structure, identically on every phone.
3. **Status must be visible.** Anything bought (characters, extras, later gifts
   and effects) shows on the dance floor for everyone.
4. **Phones first, landscape only, fullscreen.** Desktop works but is secondary.
5. **Simple controls.** Pick a move, chat, shop. No walking (positions come from the server).
6. **Legal by default.** Only licensed or original music and art (see §7).
7. **Honest crowd.** Test bots are clearly tagged `BOT` and can be switched off.
8. **Anime styling everywhere (owner's rule).** The whole UI gets anime styling: every
   button has its own unique anime-style look and an anime-type icon (manga halftone,
   speed lines, thick outlines, sticker tags, skewed panels). Assets must be lightweight /
   optimised (SVG, small canvases, shared textures). Button placement will be revisited
   later; the current goal is the game's foundation. Reference style (v0.7): Brawl-Stars-like
   juicy UI: **Lilita One** game font for numbers/titles, chunky cards with thick ink outlines
   and hard shadows, spinning rays, staggered pop-in, jelly press on every tap, synthesized
   UI sounds (`web/js/sfx.js`: one unified tap + unique sounds per button, set with
   `data-sfx`), icon set `web/assets/icons.svg`, shop host (3D model made by the owner: an anime commander girl in a peaked cap, black/gold/purple
   coat, rigged with a 62-bone humanoid skeleton incl. eyes, eyelids, fingers, hair, coat wings/tails,
   plus `Blink_L`/`Blink_R` shape keys). The skinned parts are merged into one mesh per material
   (`dev/tools/join-skinned.mjs`, eyelids kept separate for the shape keys), **no simplification**,
   original PNG textures, then quantize + **meshopt** (lossless) → `web/assets/mira/commander.glb`
   at 1.3 MB from 4.4 MB; decoded by `web/vendor/libs/meshopt_decoder.module.js` (MIT, three r160).
   Animated in code by `web/js/rig.js`: relaxed pose, breathing, sway, hair/coat follow-through,
   **smooth blinks** every 2.4–5 s (sometimes double); on PC her eyes, head and neck **follow the
   mouse**; on phones (or when the mouse is idle 4 s) she **looks around playfully** (glances aside,
   up, peeks down, head tilts, little nods). Decoration only: not clickable, no tap bounce, no drag-rotate (owner's choice); framed waist-up on PC and fully inside her slim panel on phones; long back hair hangs with gravity on a soft spring (floats, doesn't cut through the coat); preloaded after entering the club so the shop and she appear together; shown by `web/js/mira-model.js` from the waist up with a soft
   fade at the bottom, idle sway and drag to turn; no nameplate or text; loaded only when the shop
   opens on PC (hidden on phones in landscape to keep space for cards)).

## 4. Current state (what exists now)

Live on the **test bot @ClanWarrior_bot** (Mini App: `https://app8371071817.tgcloud.ai/`).
Production will be a different bot later.

| Area | Status |
|---|---|
| Hosting | Telegram **Serverless** (backend endpoints + SQLite DB + static Mini App hosting) |
| Start screen | Only big pixel text **TAP TO CONTINUE** over the dimmed, blurred club; tap anywhere enters (no logo, no tagline). Errors show as a small line at the bottom |
| Profile picture | Telegram profile photo, shown next to the name in the wardrobe; stored in `players.photo` for later use (chat, spotlight, profiles) |
| Venue (`web/js/venue.js`) | Closed club room (panelled walls, ceiling, polished floor, LED wall strips, columns with LED rings, bar with neon sign/bottles/stools at the back), neon **murals** of our own pixel characters on the side walls that glow with the music, lattice truss + towers + par cans, speaker stacks with pumping cones, hanging line arrays, stage with deck texture, scrolling LED skirt, stairs, crowd barricade, DJ riser. Bevelled geometry everywhere (no flat boxes) |
| DJ setup | Desk with front screen (now playing, BPM, section, progress, live spectrum), two decks with spinning jog wheels + screens, mixer with knobs/moving faders, laptop (logo to crowd), booth monitors. DJ sprite stands on the riser far enough back to never clip into the desk |
| Stage (Three.js) | Voxel EQ wall, DJ sprite, mirror disco ball (glass glints, pin spots, reflected rays, light spots; dark/slow/fast/drop light shows), LED pillars, wide + sharp sweeping beams, lasers on drops, neon rings, glowing checker floor with neon grid, confetti |
| Crowd | Original **generated pixel-art sprites**: 8 character types (human, cat, bunny, frog, robot, skeleton, ninja, alien) × colours, hair, tops, extras (shades, cap, headphones, star shades, flower, crown, halo). Sheets use the Stream Avatars row layout so licensed packs can drop in (`web/avatars/packs.json`) |
| Names / chat | Feed lines show the sender's pixel face + a colour per name; big pixel-font names; comment → pixel bubble on the speaker + camera zoom (other labels hide); TikTok-style feed bottom-left; chat bubble button opens keyboard, Enter sends |
| Crowd spacing | Dancers keep personal space (≈ a body-width when few, shrinking as the floor fills); server spawns new players in the emptiest spot; dance area spans the whole floor |
| Roaming (`web/js/controls.js`) | Players spawn at the club entrance and **walk around freely** with a third-person follow camera. Phone: floating joystick on the left (appears under the thumb), swipe on the right to turn the view. PC: WASD/arrows to move, mouse-drag to look, Q/E to turn. Sprites run (walk cycle) and face the way they move. Near the dance floor a **♪ JOIN THE SHOW** button appears; joining switches to the show (dancing, moves dock, auto-director camera) and shows **⟵ EXIT**, which goes back to roaming. Others see roaming players running in real time (`players.state` bits: SHOW=1, WALK=2). Bounds are a rectangle (no collisions with the bar/speakers yet) |
| Moves | 8 dance moves locked to the beat; right-side dock with 3 quick moves + arrow for all moves (LRU swap); **Auto-dance** toggle (moves follow song sections) |
| Camera | 🎬 **Auto director** (default: cuts by section/phrase: wide on drops, push-in on builds, DJ/top on breaks), plus Stage / Close-up / From above; pinch & wheel zoom |
| Music | Shared playlist synced by server time. Currently **6 CC BY 4.0 tracks by Kevin MacLeod** (credited in-app). `dev/analyze-tracks.mjs` detects BPM, beat offset, per-bar energy and sections → `web/music/tracks.json`. Fallback: built-in synthesized 8-bit/EDM tracks |
| Beat FX | Screen shake + white flashes on drops, live bass-hit detection from the analyser, haptics |
| Telegram gifts | **Wear your real gifts as your character.** On entering, the app reads the player's profile gifts (`getUserGifts`, `tgcloud/lib/gifts.js`). **Only upgraded collectible gifts** (e.g. Plush Pepe #123) are listed/wearable, not regular gifts like the Teddy Bear. Wardrobe (👕) opens on **🎁 My Gifts**: animated cards with title (+ #number), rarity badge (LEGENDARY/EPIC/LIMITED/RARE/UNCOMMON/GIFT), count, Wear / Take off. A worn gift replaces the pixel sprite and dances to the beat (just the gift: no backdrop disc or frame, owner's choice); the name label shows the rarity badge. Server verifies ownership before wearing. Stickers (.tgs Lottie) served by `/api/giftfile` (only owned or currently-worn gifts), cached in DB + phone; played with lottie-web light canvas at 24 fps, one shared renderer per gift, max 12 animating at once |
| Bots | 22 deterministic `BOT`-tagged dancers with synced moves and chat lines (`web/js/bots.js`, `BOTS_ENABLED`) |
| Economy | Two currencies (`web/assets/gold.svg`, `snow.svg`): **Gold**, a gold doubloon with an *original* skull & crossbones (not the One Piece jolly roger, which is copyrighted), the premium coin bought with Telegram Stars (+ some activities later); **Snow**, a snow-crystal emblem, the free currency earned by dancing etc. (earning not wired yet). Tables `balances`, `payments` (charge_id makes crediting idempotent). Spending is atomic (`buyWithGold`) |
| Coins pill | Gold + Snow balances in a pill at the bottom-right of the screen; tap opens the shop on Gold |
| Shop (`web/js/shop.js`) | v0.8 royal treasury: blurred anime kingdom backdrop (`web/assets/shop/kingdom.webp`), static (no rays/stripes), glass header/wallet/chips, gold title, sections with gold diamond + rule, cards with painted art (`web/assets/shop/*.webp`, ~100 KB total), glass name plate, pill tags, green check when owned, smooth fade-up stagger; characters/accessories show the real pixel avatar on a painted backdrop; Love Burst has SVG hearts; confirm pop-up is a glass card (art left, text + buttons right). Commander girl (3D) on the left (slim panel on phones). Sections: Daily Pick (countdown), **Gold** (4 packs for Stars, tags +10%/POPULAR/BEST VALUE), **Characters** (Robot, Skeleton, Ninja, Alien), **Accessories** (Crown, Halo), **Emotes** (Love Burst, Fire Hype). Items cost gold; Stars only buy gold. **Test price 1 ⭐ per pack** (`TEST_PRICE_STARS`) |
| Inventory (`web/js/inventory.js`) | v0.7: character dancing on a glowing pedestal (tap = new move) + a line of icon tabs (gifts, character, colour, hair, hair colour, top, top colour, pants, extras, emotes) with big tiles; locked items show price → shop confirm; dice = random; ✓ saves. Minimal text |
| Settings (`web/js/settings.js`) | Gear top-right: music and sound-effect volume, screen shake, names, bot dancers, high quality. Saved on the phone |
| Emotes | Owned emotes appear in the moves panel; using one bursts emojis above your dancer for everyone (sent via `sync`, `players.emote/emote_ts`) |
| Phones | Telegram fullscreen on open; landscape lock; "turn your phone sideways" screen in portrait |
| Rooms | `room` supported (via `startapp` param); one main room used today |

## 5. Architecture (short)

```
Telegram client ──Mini App (web/)──► Telegram.WebApp.Serverless.call('sync'|'join'|'shop'|'buy')
                                         │
                         tgcloud/endpoints/*.js  (V8 isolate, SQLite via sdk/db)
                         tgcloud/handlers/message.js (/start, successful_payment)
                         tgcloud/handlers/pre_checkout_query.js (Stars checks)
```

- **No websockets/push on Serverless** → clients poll `sync` every ~1.5 s
  (position, move, look, chat in; room state + new chat out). Load ≈ 0.7 req/s per online player.
- **Shared clock:** `sync` returns server time; every client computes the same
  track/bar/beat/section from it (`web/js/music.js` `timeline()`), so music,
  dances, lights, camera cuts and bots match without streaming.
- Front-end is plain ES modules, no build step (`web/`), Three.js vendored in
  `web/vendor/`, pixel font in `web/fonts/` (OFL).
- Key files: `web/js/main.js` (state, sync, loop), `stage3d.js` (3D scene,
  camera director), `sprites.js` (pixel characters, moves), `music.js` (DJ
  engine/timeline), `ui.js` (controls, shop, wardrobe), `bots.js`, `net.js`.
- Local dev: `npm run dev` (mock SDK on SQLite) + `node dev/e2e-landscape.mjs` (Playwright).

## 6. Roadmap (planned, in rough order)

1. **Play-test on real phones** (owner + friend): fullscreen, landscape lock, sync feel, purchases.
2. **Gift & Stars effects on the dance floor:** paid spotlight / shout-out, crowd-wide
   effects (fireworks, bass drop button), "the whale pays, the crowd wins" moments.
3. **Telegram Gifts integration** (friend's priority: *"dancing gifts + chat"*):
   gifts as dancers/accessories on stage, show-off of collectible gifts, real
   gifts as skill/activity prizes.
   **Research (2026-12-03, Bot API 10.5):** bots *can* read a user's profile gifts with
   `getUserGifts(user_id)` (Bot API 9.3+, no business connection needed) → `OwnedGifts`;
   collectibles come as `UniqueGift` (name, number, `model.sticker`, `symbol.sticker`,
   backdrop colours, rarity). Also `getChatGifts`, `getUniqueGift(name)` (10.5),
   `sendGift`, `getAvailableGifts`. **Verified live (2026-12-03):** works for real players
   without any business connection; regular gifts have no title (we name them by emoji);
   sticker files download via `getFileContent` (~60 KB gzipped Lottie). Not yet seen live:
   an upgraded collectible (shape implemented from the docs). Still unknown: hidden/unsaved
   gifts and privacy behaviour. TON: collectibles can be exported as NFTs; bots can't list a wallet's NFTs.
   ✅ Step 1 shipped in v0.5: wear your gift as your character.
4. **Retention:** daily check-in + streaks, scheduled prime-time sets, weekly
   leaderboards, seasons, crews/rooms per Telegram group, shareable clips.
5. **Portals on the walls** leading to separate games (owner's plan, "work for another day").
6. **Side games:** rhythm mini-game ("Drop Run", Geometry-Dash-style one-tap on the beat)
   feeding progression; skill-based prizes only.
7. **Art upgrades:** commissioned anime-style DJ, more character packs (Stream Avatars layout).
8. **Production:** new bot, real prices (`TEST_PRICE_STARS = null`), `BOTS_ENABLED`
   decision (off or clearly labelled), licensed music, load test of polling.

## 7. Hard constraints (do not break)

- **Music:** only licensed/CC/original tracks. *No* popular songs, NCS or
  YouTube rips (the bot is public = distribution; NCS needs a commercial licence
  for apps/games). CC BY tracks must be credited (shown in-app + README).
- **Art:** no Stream Avatars default/Workshop avatars and no Nintendo/game
  characters without written permission. Our sprites are generated originals.
- **Payments:** digital goods only via **Telegram Stars**. No paid random prizes
  (gambling risk); prizes must be skill/activity based.
- **Secrets:** bot tokens and the tgcloud CLI token never go in the repo, notes
  or logs. Use `TGCLOUD_TOKEN` env var for the CLI. (`.tgcloud/` is gitignored.)
- **Serverless limits:** pricing/quotas unpublished; keep `sync` cheap.
- **Profile picture (owner's rule):** a player's in-game profile picture is always their
  **Telegram profile photo** (`initData.user.photo_url`, saved as `players.photo` on join;
  initial-letter circle only when Telegram gives no photo). No custom/uploaded avatars.

## 8. How to work on this (for a new session / new AI)

1. Read this file, then `AGENTS.md` (platform rules) and `README.md`.
2. The owner writes casually and briefly (sometimes Russian/Ukrainian chat);
   act on intent, ask only when a choice really changes the result.
   They want current info looked up on the web, not from memory.
3. Test locally: `npm run dev`, then `NODE_PATH=$(npm root -g) node dev/e2e-landscape.mjs <outDir>`
   and look at the screenshots (phone landscape 844×390 is the main target).
4. Deploy to the test bot: ask the owner for the CLI token if it's not in the
   session, then `TGCLOUD_TOKEN=… npx tgcloud push` (+ `npx tgcloud migrate --safe`
   after schema changes). Never commit the token.
5. Commit and push to `main` on GitHub with a clear message; update this file
   when the vision/plan/decisions change.
6. Adding songs: put licensed MP3s in `web/music/`, run `node dev/analyze-tracks.mjs`
   (needs ffmpeg), check the detected BPM/drops, deploy.

## 9. Decision log

| Date | Decision |
|---|---|
| 2026-12-02 | Build a Telegram Mini App (not a livestream) inspired by the TikTok dancing-viewers stream. Economy later. |
| 2026-12-02 | Host on Telegram Serverless (announced 2 Dec 2026). Polling instead of websockets. |
| 2026-12-02 | v0.1 flat cartoon look rejected → v0.2 3D voxel stage + pixel crowd (matches reference). |
| 2026-12-02 | Stream Avatars art not licensed for reuse → generate original sprites, support SA sheet layout for licensed packs. |
| 2026-12-02 | Phones: landscape only + Telegram fullscreen on open. Repo: public `dmxrolex/dans`. |
| 2026-12-02 | v0.3: bots (tagged), Stars shop, no player walking, move dock, chat bubble, camera views, punchier visuals/music. |
| 2026-12-02 | Popular songs / NCS refused for licensing reasons → CC BY dance tracks (Kevin MacLeod) + beat analysis driving auto camera, shakes and auto-dance. |
| 2026-12-03 | Added this PROJECT.md as the handover guide for future sessions. |
| 2026-12-05 | Disco ball rebuilt (`web/js/discoball.js`): ~500 mirror tiles with fake glass reflections (rainbow, glints, sparkles), 3 pin spots, reflected rays and light spots sweeping the room; light show modes dark/slow/fast/drop per section and bar, the club dims in blackout moments; new `ball` camera shot. |
| 2026-12-05 | Shop host: floating back hair (gravity + spring), preloaded so she opens with the shop, PC framing back to waist-up. |
| 2026-12-05 | Shop host is not interactive (no tap bounce/sfx, no rotate) and is never cut off on phones. |
| 2026-12-05 | Shop character v3 (eyes + blink shape keys): lossless meshopt compression (1.3 MB, no simplification); follows the mouse on PC, blinks, plays look-around on phones; gestures/tap emotes removed; now also shown on phones. |
| 2026-12-05 | Shop character re-delivered with a skeleton: merged to one skinned mesh (1.4 MB), animated procedurally (`rig.js`): idle, pointer look, wave / present / salute. |
| 2026-12-05 | New shop character: the owner's own commander-girl model replaces the armoured girl (arms lowered from T-pose, 3.2 → 1.3 MB). |
| 2026-12-05 | Free roaming: players enter walking (joystick + swipe-look on phones, WASD + mouse on PC, third-person camera) and join/exit the dance show with a button near the floor. New `players.state` column (migrate --safe). Portals on the walls planned next. |
| 2026-12-05 | Start screen is just "TAP TO CONTINUE". Owner's rule: in-game profile picture = Telegram profile photo. |
| 2026-12-04 | Shop v0.8: anime kingdom backdrop (blurred) and painted card art, made with free AI image tools (FLUX.1-schnell Space on Hugging Face; Pollinations.ai when the free GPU quota ran out). Less background animation. Weak art (crown, halo, hoard, hearts backdrop) can be regenerated later and dropped into `web/assets/shop/` with the same names. |
| 2026-12-04 | Mira is now the owner's own 3D model (armoured anime girl), optimised to 1.7 MB and shown waist-up in the shop with no text. The 2D SVG drawing was removed. |
| 2026-12-04 | All 3D Mira work removed (VRM/TRELLIS/Tripo files, three-vrm, GLTFLoader). Owner wants Mira as a detailed 2D anime drawing instead; drawn as SVG by `dev/draw-mira.py`, reusable in other flows. |
| 2026-12-04 | 3D Mira: code-built model rejected (not smooth); paid image-to-3D (Tripo/Meshy) dropped; chosen route is a free VRoid Studio model posed/animated by the app. vork needs an NVIDIA/Metal GPU. |
| 2026-12-03 | v0.7.1: Mira redesigned full-body (coat, cutlass, boots), nameplate instead of lines; PC shop cards fill the height under the tabs. |
| 2026-12-03 | v0.7: Brawl-style shop, new icon inventory, settings, Lilita One font, UI sounds + jelly taps, icon set, mascot Captain Mira. |
| 2026-12-03 | v0.6.1: PC shop layout, coins pill bottom-right, anime shop icon; worn gifts shown without backdrop/frame; gift loading fixed for all phones (fflate + real thumbnail fallback + error reports). |
| 2026-12-03 | v0.6: anime-styling rule for all UI; two currencies (Gold for Stars, Snow free); shop rebuilt (gold packs, characters, accessories, emotes); items now cost gold; emotes; DJ booth monitors on stands. |
| 2026-12-03 | v0.5.1: only collectible (upgraded) gifts can be worn; crowd keeps gaps between players that shrink when crowded. |
| 2026-12-03 | v0.5: players can wear their real Telegram gifts as their dancing character (animated, rarity badges); close-ups hide whoever stands in front of the speaker. |
| 2026-12-03 | v0.4: full venue (closed room, DJ gear, speakers, truss, bar), glowing murals of our own characters instead of meme characters like Pepe (copyrighted), richer chat feed and bot messages. Gift-reading research recorded in roadmap §6.3. |
