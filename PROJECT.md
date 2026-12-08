# PROJECT.md — Club Neon: vision, plan and handover guide

> **Read this first.** This is the single source of truth for *what* we are
> building and *why*. Code-level rules live in `AGENTS.md` (Telegram Serverless
> platform) and `README.md` (run/deploy). When the vision, a decision or the plan
> changes, **update this file in the same commit** and add a line to the
> [Decision log](#9-decision-log).

Last updated: 2026-12-08 (open-air club on an island; club areas with walk-in zones) · Working title: **Club Neon** (repo: `dmxrolex/dans`)

---

## 1. One-line vision

A **Telegram Mini App 3D social island**: a big island seen from a high,
slightly-behind camera (Brawl Stars style) with the **neon concert stage** at its
centre, where everyone's 3D anime character dances in sync to a live DJ set. Around it: a shop,
game stalls, portals and **creator rooms** (channel owners run their own stage
and audience, earn from gifts). A world chat, profiles and friends tie it together;
free coin drops, items, gifting and later trading give people reasons to come back.

### The owner's plan (2026-12-06)

- **Centre stage** when you open the game (exists; will get bigger and better).
- **Creator rooms:** channel owners create their own sets; people join by link or
  from a rooms list in the menu; they send gifts to the creator. **Creator gets 70%,
  we keep 30%**, paid in **TON** (converted from what came in), **locked 21 days**;
  the withdraw flow comes later.
- **World chat:** a smooth slide-up panel (half the phone screen): last 100 messages,
  **no bot messages**, tap a picture to open a profile, add friends (request/accept).
  Rooms get their own chat; a two-way switch between world chat and room chat.
- **Bigger concert area** you can walk around freely, with **collisions on every asset**.
- **Random drop boxes** at concerts that give the free currency (Snow; name and icon
  will change later). Free drops only, never paid.
- **Gifting items** to each other; later **trading/transfers**.
- **4 proper characters** first, then **costumes**.
- **Portals and stalls:** the island grows; each game has its own stall on the map
  (not a separate app): walk up, play, invite friends, compete.
- **4 games** (to be chosen): **solo play with indirect competition** (high scores,
  friends' scores, overall leaderboards). No live head-to-head multiplayer.
- A clear economy and come-back loops (daily rewards, events, seasons).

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
  stage + pixel crowd direction (v0.2+) was accepted; on 2026-12-06 the owner chose
  to go fully 3D (3D chibi characters, no pixel art) after trying a pixel prototype.

## 3. Product principles

1. **The crowd is the show.** Seeing yourself on stage plus being spotlighted is the core hook.
2. **Everything is synced to the music.** Moves, lights, camera cuts, shakes and
   flashes follow the beat and song structure, identically on every phone.
3. **Status must be visible.** Anything bought (characters, extras, later gifts
   and effects) shows on the dance floor for everyone.
4. **Phones first, landscape only, fullscreen.** Desktop works but is secondary.
5. **Simple controls.** Walk with a joystick (top-down camera), pick a move, chat, shop.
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
   `data-sfx`), icon set `web/assets/icons.svg`, no shop host since 2026-12-08 (the owner's 3D commander girl was removed from the shop at the owner's request; her model, `mira-model.js` and `rig.js` are in git history).

## 4. Current state (what exists now)

Live on the **test bot @ClanWarrior_bot** (Mini App: `https://app8371071817.tgcloud.ai/`).
Production will be a different bot later.

| Area | Status |
|---|---|
| Hosting | Telegram **Serverless** (backend endpoints + SQLite DB + static Mini App hosting) |
| Start screen | Only big pixel text **TAP TO CONTINUE** over the dimmed, blurred club; tap anywhere enters (no logo, no tagline). Errors show as a small line at the bottom |
| Profile picture | Telegram profile photo, shown next to the name in the wardrobe; stored in `players.photo` for later use (chat, spotlight, profiles) |
| Venue (`web/js/venue.js`) | **Open-air club on an island (2026-12-08):** no side/entrance walls and no ceiling; the DJ wall (with its side panels) is the only wall. Polished deck floor with LED edge strips, low LED light posts along the deck sides (were full-height roof columns), bar with neon sign/bottles/stools and a back-bar cabinet at the front, black polished lattice truss (LED strip under each span, ball cross with hoist) on square towers with black ballast bases + par cans, speaker stacks with pumping cones, hanging line arrays, stage (runs back to the DJ wall) with deck texture, scrolling LED skirt on the front and both sides, stairs, crowd barricade, DJ riser; **raised dance floor** (black platform 0.4 m up, two-step stairs on three sides, `DANCE`/`groundAt`). Bevelled geometry everywhere. The wall murals are gone with the walls |
| DJ setup | Desk with front screen (now playing, BPM, section, progress, live spectrum), two decks with spinning jog wheels + screens, mixer with knobs/moving faders, laptop (logo to crowd), booth monitors. **Since 2026-12-09 the DJ is DJ Neko, the owner's own character** (Neko Maid, made in VRoid Studio + Blender, optimised by the owner to ~3.3 MB / 53k tris): shipped as made, `dev/tools/glb-rig-only.mjs` only renames/straightens the bones (no vertex moves), renames the blink/mouth/smile shape keys and adds the spring chains; drawn at `DJ_SCALE` 1.45 so she reads from the floor; `tone` 0.68 in `characters.js` keeps her white/ivory look from blowing out under the lights; her own ears/tail (no catparts); **her own 8 emote clips** (owner-made in Blender: behind-head hip sway, turntable scratch, drop fist pump, crossfader groove, body wave, hip-pop strut, nyan dance, idle groove) are retargeted onto the straightened bones by `glb-rig-only.mjs` (`anims` option, exact: q' = Rparent·q·Rbone⁻¹; humanoid bones + hips position only, hair/skirt/tail stay on the runtime springs) and played by `updateDjClips` in `stage3d.js`: `DJ_CLIP_SETS` picks a clip per section every 4 bars; one loop = one bar on its own clock pulled gently to the beat (no snaps on beat jumps); clips change only on a bar line and never mid-blend (0.6 s eased crossfade); her lowest foot is pinned to the riser each frame (no floating). The booth (desk + all gear) is scaled by `BOOTH_SCALE` 1.45 in `venue.js` so it reaches her waist, and she stands right behind it (`djZ` from `deskBackZ`); the converter's simplification is NOT used on owner models (it damaged her). Earlier DJ: **DJ Mika**, our own cat girl (2026-12-09): VRoid's CC0 **HairSample_Female** (twintails, white dress; from the CC0 VRoid set on opengameart.org) with pink hair (converter `dye`; `build mika` in `build-characters.sh`) + cat ears and a beat-swishing tail made in code (`web/js/catparts.js`; it can also add long hair and bows), with 6 performer-only dances (`humanoid.js` 18–23: Hands Behind Head, Hip Shake, Body Roll, Shoulder Shimmy, Hair Flip, Slow Wind) picked by song section every 4 bars (`DJ_SETS` in `stage3d.js`, same on every phone; slow ones go half-time on fast songs). Owner picked this look over the long-haired/baddie versions. Her hip moves use `booty()` in `humanoid.js` (hips swing, spine/chest counter-rotate so the upper body stays still); joints are smoothed (`smooth`). Booth detail: LED strips with a beat chase, side light bars, mixer VU meters, glowing pads, tempo sliders, headphones, MIKA plate; each speaker cone has an LED ring (two per box = the "8") that flashes on the kick |
| Camera look (`web/js/bloom.js`) | Post effect on the whole club (2026-12-08); speech bubbles are drawn after it on camera layer 1 (else bloom + streaks turn them into white bands), and the bright pass drops NaN/Inf pixels: scene → MSAA HDR target → quarter-res bright pass, blur, long **horizontal light streaks**, lime/white **haze** lift; strength follows energy/kicks/drops, calmer while walking. Haze is only on kicks (0 between beats); the EQ wall is dark and lights up on the kick. `?nopost` turns it off. Performance: static props merged into a few meshes at start (`mergeStatic`), confetti and crowd shadows are single instanced meshes (a drop used to add ~160 draw calls), ~300 calls in a full show; `adaptQuality` steps down from 2× to 1.5×, then turns off the post effect, then down to 1× (never lower), and climbs back when there is headroom; textures use anisotropic filtering. The EQ wall follows the music with log-spaced bands and per-bar auto-gain (raw levels of loud tracks made a solid wall) |
| Stage (Three.js) | Voxel EQ wall in a black frame (LED blocks with dark gaps, glowing tips, unlit cells dark), 3D DJ, mirror disco ball (glass glints, pin spots, reflected rays, light spots; dark/slow/fast/drop light shows), LED pillars, wide + sharp sweeping beams, lasers on drops, neon rings, glowing checker floor with neon grid, confetti |
| Crowd | **Pixel characters (2026-12-08, default):** 16 original characters in `web/js/pixelchars.js`: Neko (cat girl), Froggo, Bolt (robot), Bones (skeleton punk), Boo (ghost), Shroomie, Kit (fox), Kage (ninja, katana + headband tails), Pengu, Zork (alien), Astro, Gloop (slime), Jack (pumpkin head), Rumble (kaiju: giant lizard with glowing back plates and tail), Midnight (caped masked hero, crescent-moon emblem), Hopper (DJ bunny), Flutter (butterfly, not human: big patterned wings with veins and rim dots, six thin legs, striped abdomen, curly glowing antennae; **wings flap**: two extra wing joints in `pixelchars.js` (upper chest turned about its vertical axis at the wing root, `wingAngle`): one flap per beat while dancing, two per stride running, a slow drift idle; wing pieces use an exact ray-ellipsoid raster so the thin layers stay right at any angle; species 32, added 2026-12-09, `LOOK_SIZES[0]` 33 on client and server; looks outside the pixel range still hash onto the first 16 so nobody's old character changes) (Kage/Rumble/Midnight replaced Pandy/Dino/Bruno on 2026-12-09, same slots so saved looks still work), each with 4 colourways. They are drawn in code: primitives on the shared humanoid rig (`humanoid.js` poses: idle, run, all 18 dances, front/back/side), rasterised per pixel with depth, an 8-tone ramp, dithering, neon rim light and outlines, then cached as frames (budgeted per frame) and shown as card textures. Look species 16–31 = pixel characters (2nd number = colourway); 13 = Rubi 3D (needs the `char_rubi` item); any other look maps to a pixel character. Check them with `dev/tools/pixel-lab.html`. **Older 3D notes:**  7 characters, 3 male (Kaito, Ren, Sora) and 4 female (Vita, Shibu, Rubi, Shino), made from **CC0 VRoid sample avatars** (licence checked inside each file) by `dev/tools/build-characters.sh` → `web/assets/characters/<id>.glb` (~250 KB each, 8.5–11k triangles, 3 draw calls, WebP atlas) + `<id>.webp` portraits. Loaded by `web/js/characters.js` (toon shading, one clone per dancer), animated by `web/js/humanoid.js` (procedural, no clips): relaxed pose, idle, run cycle, all 18 dances on the beat, hand shapes (relaxed, fist, point, open, flat, thumb; each dance picks its own), blinking, smiling on drops, hair/skirt follow-through. Look species 8–14 = the 3D characters; older pixel looks (0–7) map to one of them, so everyone is 3D. Bots and new players get a 3D character. They turn towards where they walk and face the camera in the show. Gift wearers stay animated gift cards. The pixel sprite code (`sprites.js`) is now only a fallback card while a model loads, and the wall murals |
| Names / chat | Feed lines show the sender's character portrait + a colour per name; big pixel-font names; comment → pixel bubble on the speaker + camera zoom (other labels hide); TikTok-style feed bottom-left; chat bubble button opens keyboard, Enter sends |
| Crowd spacing | Dancers keep personal space (≈ a body-width when few, shrinking as the floor fills); server spawns new players in the emptiest spot; dance area spans the whole floor |
| Roaming (`web/js/controls.js`) | Players spawn at the club entrance and **walk around freely** with the walking camera below. Phone: floating joystick where the thumb lands on the **left half** of the screen (not on a button, field or open panel; chat lines never take touches); **dragging on the right half (or a second finger) turns the camera** (free look, 2026-12-08). PC: WASD/arrows to walk, **mouse drag (or Q/E) to look around**. Directions are screen directions (up = the way the camera looks). Characters show **front / back / side (mirrored)** views and keep the last one when they stop. **Collisions** (`web/js/collide.js`): walkers are circles pushed out of shapes the venue registers (bar counter, stools, posts, every prop; see Club areas). Near the dance floor a **♪ JOIN THE SHOW** button appears; joining switches to the show (dancing, moves dock, auto-director camera) and shows **⟵ EXIT**, which goes back to roaming. Others see roaming players running in real time (`players.state` bits: SHOW=1, WALK=2) |
| Computer keys (`web/js/pckeys.js`, 2026-12-08) | **Mouse (controls.js):** moving the mouse over the club turns the camera with no button held (it keeps turning while the cursor rests at the left/right edge); holding the right button orbits the camera round your character (`look.orbit`, walking direction unchanged) and it swings back behind you on release; left drag still turns. On a mouse + keyboard device (`(hover: hover) and (pointer: fine)`) every HUD action has a key and the button shows a small key badge: F join/exit/sit/stand, Space jumps (a 0.6 s hop synced to everyone as the free `jump` emote; holding Space, or the round jump button left of the plane on phones, keeps jumping; 3D characters like Rubi crouch, tuck their legs and throw their arms up), hold Shift to charge and throw the plane, Enter or T opens the chat with the cursor in the box (Esc closes), 1–6 dance moves, B shop, I wardrobe, C circles, P friends, V camera, M sound, H toggles a key help card (shown for 12 s after entering). Keys press the real buttons, so the logic stays in one place |
| Social panels (2026-12-08) | Friends, Circles and Rooms cards share one fixed size (480×640, smaller on short phones) whatever they hold; lists scroll inside; each has an accent (Friends pink→violet, Circles teal→violet, Rooms amber→pink) used for the header glow, active tab, buttons and the empty-state badge; empty states sit centred with a visible help line. Keys use the physical key (`keyOf` in controls.js), so they work on any keyboard layout |
| Desktop layout (`style.css`, end of file, 2026-12-08) | From 1000×620 up (phones untouched): HUD, settings/friends/circles/profile cards and chat scale with the window (`--dz` CSS zoom: 1.15 / 1.3 from 1300×780 / 1.5 from 1700×980); the shop and wardrobe are centred windows (max 1180–1440 × 760–920) over the dimmed club, with bigger cards (168 px+), larger type and buy button, hover states and a visible thin scrollbar; chat is a floating panel at the left instead of a bottom sheet |
| Walking camera (`stage3d.js` `topDown`) | Full-resolution 3D (no pixel filter). **Since 2026-12-09 low behind you** (owner: the old 52° view was too high): pitch 0.42 rad ≈ 24°, FOV 44°, 10.5 m, looks at chest height (`TOPDOWN`); **free look (2026-12-08):** drag to turn around you (yaw) and tilt (pitch); below the lowest orbit angle the camera stays low and tilts up to the sky (it also moves closer), and nothing is cut while looking up. Follows you everywhere, also past the deck edge over the island (no clamp since 2026-12-08). Signs fade when they stand between the camera and you, and read from both sides. Standing characters keep their world facing, so turning the camera shows their side or back. The full light show stays on while walking; only the front bar shelves hide; the room is cut above 11 m. Character cards turn to the camera's heading and each card measures its own on-screen shape and is stretched back to it (`fixAt`), so characters away from the screen centre no longer look stretched or squashed. Names keep a small on-screen size near the camera. 3D characters are drawn 1.6× life size while walking (readable from this high camera) and 1.28× in the show |
| Moves | 18 dance moves locked to the beat (Bounce, Hands up, Sway, Jump, Pump, Spin, Shuffle, Wave + the disco set: Disco Point, Hustle, Bump, Twist, Step Clap, Robot, Floss, Charleston, Cabbage Patch, Sprinkler; all procedural on the shared skeleton, so every character can do every move; check poses with `dev/tools/pose-lab.html`); right-side dock with 3 quick moves + arrow for all moves (LRU swap); **Auto-dance** toggle (moves follow song sections) |
| Camera | 🎬 **Auto director** (default: cuts by section/phrase: wide on drops, push-in on builds, DJ/top on breaks), plus Stage / Close-up / From above; pinch & wheel zoom |
| Music | Shared playlist synced by server time. Since 2026-12-08 **8 heavy CC BY 4.0 tracks by Kevin MacLeod** (rock/metal/hard electronic: Metalmania, Summon the Rawk, Exhilarate, Ready Aim Fire, Blown Away, Club Diver, Video Dungeon Boss, Go Cart), credited in-app and README. `bpmHint` in tracks.json steers the tempo search. `dev/analyze-tracks.mjs` detects BPM, beat offset, per-bar energy and sections → `web/music/tracks.json`. Fallback: built-in synthesized 8-bit/EDM tracks |
| Beat FX | Screen shake + white flashes on drops, live bass-hit detection from the analyser, haptics |
| Telegram gifts | **Wear your real gifts as your character.** On entering, the app reads the player's profile gifts (`getUserGifts`, `tgcloud/lib/gifts.js`). **Only upgraded collectible gifts** (e.g. Plush Pepe #123) are listed/wearable, not regular gifts like the Teddy Bear. Wardrobe (👕) opens on **🎁 My Gifts**: animated cards with title (+ #number), rarity badge (LEGENDARY/EPIC/LIMITED/RARE/UNCOMMON/GIFT), count, Wear / Take off. A worn gift replaces the pixel sprite and dances to the beat (just the gift: no backdrop disc or frame, owner's choice); the name label shows the rarity badge. Server verifies ownership before wearing. Stickers (.tgs Lottie) served by `/api/giftfile` (only owned or currently-worn gifts), cached in DB + phone; played with lottie-web light canvas at 24 fps, one shared renderer per gift, max 12 animating at once |
| Friends + profiles | Since 2026-12-09 (`web/js/social.js`). **Tap any dancer** (or a name in the chat) → profile card: their character dancing, Telegram photo, name, character kind, bio (80 chars, editable on your own card), worn gift, stats (plane points all-time, friends, rooms made, member since); online status + room only for friends or people in your room. Buttons by relation: Add friend / Requested·cancel / Accept·decline / Friends·unfriend, **Join** a friend in their room. **👥 button** (right side, red badge = waiting requests, refreshed every minute): Friends tab (online first, "in <room>", Join) and Requests tab (accept/decline, sent requests with cancel). **Search players by Telegram @username** (since 2026-12-08: `players.username`, lowercase, saved on join; endpoint `players_search`, prefix match). Your own face is no longer in the Friends header. A new request pings the other player in the bot chat with an "Open friends" button (`?open=friends`). Server: `profiles` + `friends` tables (one row per pair `lo|hi`, status 0 request / 1 friends), `lib/friends.js`, endpoints `profile`, `profile_save`, `friend`, `friends`; limits 300 friends, 50 pending sent. Bots have no profile |
| HUD (iOS style) | Since 2026-12-09 (`web/js/hud.js`, `glyphs.js`, CSS block "iOS redesign"). Glass buttons, one accent (violet `--tint`), gold only for premium, system font, one set of line icons (`glyphs.js`). **Profile pill** top left: round character face, Telegram @username (first name if none), **level + XP bar**. Level curve: level 2 at 250 XP, each next level needs double (250, 500, 1000…) (`levelOf`, `XP_FIRST_LEVEL`); XP is stored in `progress`, earning it comes later. **Fixed HUD slots (nothing shifts or overlaps):** top-left profile pill, then shop / wardrobe / Circles; top-centre track pill, score pill, comment spotlight; top-right wallet (Stars + Coins), then settings / friends / camera (camera only in the show); bottom-left chat; bottom-centre the dance moves row (show only, all-moves sheet opens above it); bottom-right the **paper plane** button (Telegram-style white plane, no label; hold to charge = white ring fills, let go to throw, then a **7 s cooldown** sweep with a countdown) and right above it one slot shared by the round **Join show / Exit** button. Explanations live in **(i) buttons** whose text floats in a popover (`ios.js`), never in the layout. Shop and wardrobe use the same dark glass style (system font, white/violet chips, flat price buttons). The quick-items tray and the big pink Join banner are gone. **No jelly/bounce on press** anywhere (a quick dim instead). iOS spinner for loading. Switches and segmented controls are fully round (2026-12-08) |
| Chat sheet | Since 2026-12-09 (`web/js/chatsheet.js`). The chat button opens a half-screen sheet (left side, drag the grabber down or tap outside to close; no close button) with a segmented control: **World** (the room chat, iOS bubbles, tap any line for that player's profile) and **Circle** (your Circle's chat, polled every 2.5 s while open). Unread badge on the chat button for World. Messages still float over the club too (no welcome line since 2026-12-08) |
| Circles | Since 2026-12-09 (`web/js/circles.js`). Chill groups linked to a **Telegram channel** (name chosen to avoid squad/clan). Create: "Add to my channel" opens Telegram's own add-bot-as-admin picker (`t.me/<bot>?startchannel&admin=post_messages`); the `my_chat_member` handler remembers the channel and DMs the owner a "Create the Circle" button; the app lists those channels (or type @channel). Server checks with Telegram that the bot is an admin **and the caller is the channel's creator**, then copies the channel's title, @username, description and photo (refreshed daily). One Circle at a time per player, **no member limit**, up to 3 owned. Circle page: picture, name, @channel link, members/online, Invite (share) / Copy link, Join / Leave, owner can Delete; tabs Members (online first, owner crown, tap for profile) and **Events** (placeholder: owners will host events later). Public link `t.me/<bot>?start=c_<slug>` → bot replies with a Join button (`?circle=<slug>`). Rooms panel is now reached from the score pill and the Circles hub. Server: tables `circles`, `circle_members`, `circle_chat` (kept 7 days), `bot_channels`, `progress`; `lib/circles.js`; endpoints `circle`, `circle_create`, `circle_join`, `circle_chat` |
| Rooms (creator rooms) | Since 2026-12-09. 🏠 button (left bar) opens the rooms panel (`web/js/rooms.js`): the room you're in (title, creator, people here, level, activities, invite button, creator's ⚙️ edit), its activity board, rooms open now (by people online) and my rooms. Anyone can create up to 3 rooms (`room_save`: name → link slug with a random tail; activities; optional prize note the creator hands out themselves). Invite link `t.me/<bot>?start=r_<slug>`: the bot answers with an "Enter <room>" button (`MINI_APP_URL?room=<slug>`); switching rooms reloads into `?room=`. Level 1 = 2 activity slots (`ROOM_LEVELS`); more levels/activities later (planned: bought with Stars by the creator). `main` is built in (Plane Targets on). Server: `rooms`, `scores` tables; `lib/rooms.js`; endpoints `rooms`, `room_save`, `score` |
| Activity: Plane Targets | `web/js/targets.js`: 15 glowing floor cells (5×3, 10/25/50/100 pts, 100 in the centre) at z 11–20, a white throw line at z 33 with "THROW FROM HERE" painted on the floor. Hold the plane button to charge (0.16–1.1 s), let go to throw towards the stage; charged throws only do cosmetic tricks and settle into a steady glide, so power ≈ distance (half to ¾ charge reaches the grid). My plane resting in a cell → "+pts" pop, sound, `/api/score` (only cell values 0/10/25/50/100, ≥1 s apart, 20 000/day cap) → daily room board (top 10, my rank) and the ✈️ score pill under the left bar. Others' planes only flash the cells |
| Dance flair | Since 2026-12-09 every pixel character has its own thing while dancing (`DANCE_FLAIR` in `pixelchars.js`, applied by `danceFlair` in `stage3d.js`): Flutter flies (0.65 m up, bobbing), Boo/Astro/Zork hover, Hopper/Gloop/Froggo/Kage/Kit/Rumble/Neko hop on the beat, and themed symbols float up every few beats (⚡ Bolt, 🔥 Kit/Rumble, ❄️ Pengu, 🎵 Hopper, 🌙 Midnight, 🌸 Flutter…) |
| Room size | Since 2026-12-09 the club deck is **4× the floor area**: x ±34 m, entrance edge at z 44 m; the DJ wall, stage, booth and EQ screen are unchanged. Walk area `WALK` in `main.js` x ±32.6, z −12.2–42.8 (the space behind the stage is walkable since 2026-12-08); server `POS_X`/`POS_Y` match (POS_Y −1.45–4.85); camera far plane 180 m |
| Island (`web/js/island.js`, 2026-12-08) | The club stands on an island: night sky as an equirectangular background (gradient, stars, moon over the stage; turns with free look; `skyTexture`), fog colour `NIGHT` so the sea fades into it. **Island v2 (2026-12-08):** wobbly natural shoreline (`shore()` shared by sand, wet-sand slope, foam and water rings), rippled moonlit sand, grass with tufts, shallow turquoise water fading into the deep sea (vertex-alpha ring), animated wave texture, moonlight glitter path towards the moon; ~26 palms with leaf-textured fronds (alphaTest) and ringed trunks; ~70 bushes with flowers; front beach with striped umbrellas, loungers and towels, a bonfire with stones, logs and a glow; a wooden pier with a lantern and a bobbing boat (front right); a red-and-white lighthouse on a rocky islet with a sweeping beam (left, out at sea); far islands with green tops and palm silhouettes; fireflies over the grass; glass railing with chrome posts (gap at the front steps); 12 flickering tiki torches. **Far view (owner: far things looked blurred):** fog 140–560 m (was 55–165), camera far plane 700 m, sea plane 1600 m, anisotropic filtering up to 16×, and no height cut any more (it chopped the lighthouse and palm tops). The walking camera follows you to the edge and looks out over the island |
| Club areas (`web/js/props.js`, 2026-12-08) | Props built by `buildProps` (shared materials, merged by `mergeStatic`): **Circles plaza** (glowing pad with rings and a beam, left behind the stage; walking onto it opens Circles), **Snacks** (4 vending machines against the DJ wall, right; walking up opens the shop), **Arcade** (4 cabinets), **Lounge** (two sofa sets with rugs, lamps, plants; left), **Café** (counter with espresso machine, pastry case, menu board on posts; 5 round tables with chairs; right), bar high tables with stools near the front, pool table with benches (front left), **Rooms portal** (animated swirl, front right; opens Rooms). Zones are circles in `v.zones`, checked by `checkZones` in `main.js` (opens once per visit, not over open panels). **Sitting (2026-12-08):** the lounge sofas and armchairs register seats (`v.seats`: spot, height, facing); next to a free one the round right-side button becomes **Sit**, then **Stand** (pushing the stick also stands you up); free look works while sitting. A shared `sit` pose in `humanoid.js` (thighs level, knees bent, hands on the knees) makes `sit` frames for pixel characters (front/back/side) and poses the 3D ones; synced with state bit `SIT=8` (others see you sitting on that seat). Collisions: box/circle colliders with optional `top` height, bucketed by `grid()` in `collide.js` for fast lookups; player movement is sub-stepped. Café chairs are scenery (owner chose the sofas for sitting) |
| Activities (quick items) | Paper-plane button under the wardrobe opens a small tray (only **Paper Plane** for now, free, 1.2 s cooldown). Throwing launches a big pure-white folded paper dart (`web/js/paperplane.js`, drawn 2.3× its model size) from your hand the way you walk (towards the stage when standing or in the show). Glider physics (lift ∝ speed², 7:1 glide ratio: climbs, dips, recovers), wandering bank, and **random tricks at random times** from each plane's own seed (loop, barrel roll, swoop, carving turn, wobble), so no two flights match. **Collisions:** island bounds, pillars, props (by their heights), bar, stools, the DJ booth/stage front and dancers; a hit or a steep dive makes it bounce off and flutter down tumbling, a gentle touchdown skids; either way it lies on the floor ~3 s and fades. Soft white trail + floor shadow. Synced as the free `plane` emote (server allows it without ownership) so everyone sees it |
| Screen shake | Since 2026-12-09 only up-down: each beat kicks the camera down and a slightly underdamped spring brings it back (`beatBob` in `stage3d.js`); hardest on drops and on bar starts, building up through builds, none in breaks; respects the shake setting and reduced motion. The old sideways CSS jitter is gone |
| Bots | 22 deterministic `BOT`-tagged dancers with synced moves (chat lines off since 2026-12-09, `BOTS_CHAT`) (`web/js/bots.js`, `BOTS_ENABLED`) |
| Economy | **Since 2026-12-08 (owner):** two currencies. **Stars** (`web/assets/star.svg`, the owner's Telegram star sticker converted from Lottie) = the premium currency, **1:1 with Telegram Stars**: top-ups `STAR_PACKS` (50/100/250/500/1000/2500, you get exactly what you pay) and, later, sometimes earned in the game. **Coins** (`web/assets/coin.svg`, a detailed gold coin with a reeded edge, beaded rim and embossed music note) = the free currency earned in the game (earning not wired yet). Every shop item is priced in Stars: paid from the Stars balance when it covers the price (`/api/spend`, atomic `buyWithStars`), otherwise straight with Telegram Stars (`/api/buy {item}` invoice → `grantItem`). DB columns kept: `balances.gold` = Stars, `balances.snow` = Coins (no data move). Tables `balances`, `payments` (charge_id makes crediting idempotent). Old Gold/Snow art and gold-pack paintings removed |
| Wallet pill | Stars + Coins balances, top right; tap opens the shop on Stars |
| Shop (`web/js/shop.js`) | **"The showcase" (2026-12-08, owner asked for a new creative, logical, easy shop and no 3D host).** Left: a spotlight stage (light cone, slowly turning rays, rising motes, glowing podium) that shows whatever tile you tap, big, with kicker, name, **one buy button** and a one-line note; no pop-ups. Right: round tabs **For you** (Daily Pick wide tile with countdown, every item, a Top up tile) / **Characters** / **Emotes** / **Stars** (1:1 top-ups 50–2500, stacked-star art) over a grid of glass tiles (price pill, Owned check, tags). Buying: balance covers it → "Buy ★N", **tap twice** (second tap within 3 s confirms); balance short → "Pay ★N" opens the Telegram Stars invoice (Telegram confirms); owned characters → Wear / Wearing. Wallet chips (Stars with +, Coins) in the top bar. Lalalisa 2500 ⭐ (`realStars`), Love Burst 25, Fire Hype 50. Test bot: every invoice 1 ⭐ except Lalalisa, and the note says so. CSS block "shop: the showcase" (`sx-*`); the old treasury shop, its painted backdrops and gold-pack art are gone |
| Inventory (`web/js/inventory.js`) | **2026-12-08:** pixel character dancing on the pedestal; Character tab = Rubi tile (3D badge, ⭐2500, lock until bought) + the 16 pixel characters + colourway swatches; chat feed faces are pixel heads. Older v0.9 notes:  your **3D character dancing on a glowing pedestal** (own small WebGL canvas, `web/js/charpreview.js`; tap = new move) + icon tabs (gifts, character, emotes). Character tab = portrait tiles of the 7 characters (all free); dice = random character; ✓ saves. The pixel-era tabs (colour, hair, top, pants, extras) are gone |
| Languages (`web/js/i18n.js`, 2026-12-08) | English source text + a Russian dictionary keyed by the exact English string, plus regex patterns for strings with numbers/names. A MutationObserver translates text nodes and aria-label/placeholder/title/data-tip as the page is built, so modules keep plain English; `[data-noi18n]` (chat lines, names, spotlight text) is never touched; canvas text in the 3D club stays English. Default: saved choice, else Telegram `language_code` (ru and neighbouring languages → Russian), else English. Switching reloads the page. To add a language: an entry in `LANGS` and a dictionary in `DICTS` |
| Settings (`web/js/settings.js`) | Gear top-right: music and sound-effect volume, screen shake, names, bot dancers, **Language (English / Русский, 2026-12-08)**, **Look sensitivity** slider (0.25×–4× camera turn speed for mouse, drag and touch; middle = 1×) and **Graphics Low / Medium / High** (low: 0.75× resolution, no glow pass, view distance 260 m; medium: 1× with glow; high: up to 2× with glow; adaptive quality stays inside the chosen level; replaces the old High quality switch, which maps off → Medium). Saved on the phone |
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

## 6. Art direction, stack and roadmap (agreed 2026-12-06)

### Art direction

> **Update 2026-12-08 (owner):** the crowd is **pixel characters** again, the default for
> everyone: 16 original, polished hi-res pixel characters, most of them not human
> (`web/js/pixelchars.js`). The 3D pipeline stays. Only **Rubi** (blonde girl in the white/pink
> dress) is kept as a **premium 3D character for 2500 ⭐ Stars**; the DJ stays 3D (DJ Mika, our cat girl, since 2026-12-09). The other
> 3D characters are retired from the wardrobe. The stage gets the reference stream's
> "phone filming a stage" intensity (`web/js/bloom.js`). The 3D notes below still describe
> the 3D path used by Rubi and the DJ.

- **Full 3D, no pixel filter** (owner's decision 2026-12-06, after playing the pixel
  prototype). The world (island, stage, lights, disco ball) stays real-time 3D at full
  resolution; stylised, bright, low-poly with clean shapes (Brawl Stars / Fall Guys feel),
  not realistic.
- **Camera:** walking: high and a little behind the shoulder (Brawl Stars), fixed, no
  turning; mostly top-down so you see around you. Concert: the cinematic show cameras.
- **Characters: 3D anime** (owner's request 2026-12-06: "cool anime characters from open
  source"). Whole characters for now, from **CC0 VRoid avatars**, converted by our own
  pipeline (`dev/tools/vrm-to-character.mjs`): VRM bone names kept, so **one procedural
  animator drives every character**; hidden skin under clothes removed (only where the covering cloth is opaque in its texture, so cut-out sleeves/gloves stay), body/hair simplified,
  one WebP atlas, 3 draw calls, ~9–11k triangles, ~250 KB. Recolours via the converter's
  `dye` option (Sora = recoloured Ren). Swappable costume parts on the shared VRM skeleton
  are the Phase 2 plan. If 30 dancers are too heavy on mid-range phones: LOD (simpler far
  characters) or fewer triangles via the converter's `hair`/`body` ratios.
- **How we get the models:** first try to build them ourselves (code or Blender scripts);
  if that isn't good enough, the owner uses third-party tools (AI image-to-3D such as
  Meshy/Tripo, VRoid, auto-rigging such as Mixamo). CC0 bases (e.g. Quaternius, Kenney)
  are allowed as a starting point. Characters go through `dev/tools/build-characters.sh`
  (VRM → game GLB + meshopt; refuses any file whose own licence isn't CC0); other models
  through the lossless pipeline (`dev/tools/join-skinned.mjs` + meshopt), like the shop host.
- **UI and portraits:** anime illustration (shop art, the 3D anime shop host). Rule of thumb:
  *anime in the UI, stylised 3D in the world.*
- **Dropped (2026-12-06):** pixel-art world, sprite sheets as the final characters, and
  the sprite tools (`sprite-stacking`, `agent-sprite-forge`). `wrong-nebula/forma`
  (GPL-3.0, headless 3D modelling) is still a possible tool, never shipped in the game.

### Stack

| Layer | Choice |
|---|---|
| Rendering | Three.js (vendored), full resolution, perspective walking camera, skinned characters with shared animations, instancing for props |
| Assets | glTF + meshopt (characters, parts, props), texture atlases, WebP textures |
| Loading | Island split into zones, loaded when near; first load target under 8 MB |
| Backend | Telegram Serverless (accounts, economy, payments, chat, rooms, friends, leaderboards) |
| Realtime | Polling `sync` (~1.5 s). Enough: games are solo with leaderboards (no realtime server) |
| Payouts | Ledger in what actually came in (Stars), converted to TON at payout; 21-day lock |
| Budget | Mid-range Android in Telegram: ~100 draw calls, ~30 fully drawn nearby players (measured 2026-12-06: 24 dancers ≈ 300k triangles in the whole frame, 72 character draw calls, ~2 ms/frame animating them in a desktop VM) |

### Roadmap

| Phase | Build | Why here |
|---|---|---|
| **0a. Camera + collisions** ✅ (2026-12-06) | Brawl Stars-style walking camera, screen-direction controls, flat 2D collisions (bar, stools, columns), dollhouse cut-away | Walking feels right before anything else |
| **0b. 3D characters** ✅ (2026-12-06) | 7 CC0 VRoid anime characters through our own VRM → game pipeline, one shared procedural animator (idle, run, 18 dances, hand shapes, blink, smile), whole crowd + DJ in 3D, wardrobe picker with live 3D preview; gifts stay wearable. Still to do: check 30 dancers on a real mid-range phone | Locks the look and performance before building more |
| **1. Social core** | World chat slide-up (100 msgs, no bots), profiles, friends, report/block/mute + rate limits | Social glue; moderation from day one |
| **2. Characters v1** | More characters, costume parts (swap on the shared VRM skeleton), paid wardrobe items, gifting items | Gives the economy something to earn and buy |
| **3. Island v1** | Bigger island with the stage at the centre, collisions on all assets, free drop boxes at concerts, shop as a place | Free walking with things to find |
| **4. Creator rooms** | Create a room, invite links (`startapp`), rooms list, room/world chat switch, gifts → 70/30 ledger in TON with 21-day lock | Each creator brings an audience |
| **5. Game stalls** | 4 solo games with friends' scores and leaderboards (server-checked scores) | Daily reason to play |
| **6. Economy depth** | Daily quests, streaks, events, seasons, then trading/transfers, withdraw flow | Long-term retention |

Still useful from the earlier plan: Telegram Gifts research (Bot API 10.5: `getUserGifts`
works without a business connection; wearing collectible gifts shipped in v0.5),
production checklist (new bot, real prices `TEST_PRICE_STARS = null`, `BOTS_ENABLED`
decision, licensed music, polling load test).

## 7. Hard constraints (do not break)

- **Music:** only licensed/CC/original tracks. *No* popular songs, NCS or
  YouTube rips (the bot is public = distribution; NCS needs a commercial licence
  for apps/games). CC BY tracks must be credited (shown in-app + README).
- **Art:** no Stream Avatars default/Workshop avatars and no Nintendo/game
  characters without written permission. Our sprites are generated originals.
  3D characters only from files whose **own embedded licence is CC0** (VRM meta), credited
  in the README; the converter refuses anything else.
- **Payments:** digital goods only via **Telegram Stars**. No paid random prizes
  (gambling risk); prizes must be skill/activity based.
- **Creator earnings (owner's rule):** creators get 70%, we keep 30%, paid in TON, held
  21 days. Record earnings in what actually came in; never promise a payout larger than received.
- **Games:** solo play with leaderboards only (no live head-to-head multiplayer).
  Scores must be checked on the server (seeded runs, plausibility limits).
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
| 2026-12-06 | Owner: hands never closed and Vita's gloves/arms were invisible; wanted 9–10 disco steps for everyone. Fingers now take per-dance hand shapes (fist, point, open, flat, relaxed, thumb) with a proper thumb fold; the converter's hidden-skin removal now reads the cloth texture's alpha (Vita's cut-out sleeves had counted as covering). 10 disco moves added (8–17), server `MOVES = 18`, moves sheet 6 columns. |
| 2026-12-08 | Owner: pixel characters instead of 3D (but 3D must still work); keep Rubi as a 2500 ⭐ premium 3D character; unique polished pixel characters, not only humans; stage as intense as the reference stream; heavy music. → 16 code-drawn pixel characters on the shared rig (`pixelchars.js`), Rubi sold for Stars (`/api/buy {item}`, `grantItem`), bloom/streak/haze post effect (`bloom.js`), 8 heavy CC BY Kevin MacLeod tracks. No conflict: pixel and 3D avatars are two render paths chosen per look (`avatar.js`). |
| 2026-12-09 | Owner sent an Oguri Cap (Uma Musume) model zip for the DJ. Not used: no licence in the zip and its texture/material names (`chr1006`, `bdy1006`) are the game's own assets, i.e. extracted from Cygames' game; shipping it would break the licensed-art rule. DJ is now CC0 Vita instead, with 6 new sexy/performer dances chosen automatically per section. A licensed or commissioned model can replace her later through the VRM pipeline. |
| 2026-12-09 | Owner also offered Uruha Rushia (Hololive, CC BY-NC, non-commercial) and Vanilla (Nekopara fan art, file metadata shows a Sketchfab upload by another author); both refused: franchise characters and/or non-commercial licence in a game that sells Stars items. Built an **original cat-girl DJ, Mika**, instead: CC0 Vita recoloured + code-made ears/tail. Rule: outside models must be original characters under CC0/CC BY (no NC/ND), checked against the file's own metadata. |
| 2026-12-09 | Owner reported a permanent green overlay, lag, the DJ swaying her whole body instead of her hips, and asked for a more detailed booth with LED "8" speakers. Cause of the overlay: the EQ wall's resting colour was pale and bloom/haze turned it into a constant wash; now dark at rest, flashing on kicks. Lag: ~500 draw calls → static mesh merge + adaptive quality. DJ: hip-only `booty()` motion, smoothing, higher-quality model build (2048 atlas). |
| 2026-12-09 | Owner: game looks low quality, characters look stretched away from the screen centre, camera too high, the wall behind the DJ doesn't follow the beat bars. Asked whether to go 3D for a behind-the-back camera; owner chose to keep pixel characters, fix the stretch and lower the camera. Stretch cause: one global vertical stretch (to undo the high camera's squash) plus cards turned towards the camera position. Fixed with per-card on-screen correction; camera lowered; quality: never below 1× resolution, anisotropic textures, light show while walking, smaller names; perf: instanced confetti and shadows. No engine change: three.js/WebGL is the same technology heavy browser games use; the gains come from fewer draw calls and resolution management. |
| 2026-12-09 | Owner made their own DJ (Neko Maid, VRoid Studio + Blender; owner-made, so shippable). Our converter's simplification/texture repack damaged her, so owner models ship as made: `glb-rig-only.mjs` only fixes the rig. Owner optimised the file themselves; she is the DJ (DJ Neko). Her emote animations come next. |
| 2026-12-09 | Owner: DJ glitched when clips switched and seemed to float; booth too small and too far. → beat-smoothed clip clock, bar-line switching, eased 0.6 s blends, foot grounding, booth ×1.45 with the DJ right behind it. Also: **bots no longer chat** (`BOTS_CHAT = false`, they still dance); **Rubi renamed Lalalisa** (file/id stay `rubi`); **Lalalisa costs the real 2500 ⭐ even on the test bot** (`realStars` on the item overrides `TEST_PRICE_STARS`). |
| 2026-12-09 | Owner: shake should be a beautiful up-down bounce; no pixel fonts (ugly); don't post the playing song in chat; first activity = a quick-access item tray with a paper plane that flies with natural physics. → vertical spring bounce on the beat, Pixelify Sans replaced by Lilita One (titles/game text) + Rubik (body), "Now playing" chat line removed, paper planes (glider physics, trail, shadow, synced). More quick items can be added to the tray later. |
| 2026-12-09 | Owner: plane bigger and pure white, random trick animations so every flight differs, and collisions (hit → falls, disappears after a few seconds). Done in `paperplane.js` with 2D venue colliders + heights (no mesh raycasts, cheap on phones). |
| 2026-12-09 | Owner: make the concert room 4× bigger, DJ wall stays, other three walls move out. → width and depth doubled (ROOM x 34, zFront 44), everything that was tied to the walls follows. |
| 2026-12-08 | Owner: Friends / Circles / Rooms need better colours and a stable size (not a card that grows as the API fills it); keys don't work on a Russian keyboard layout. → the three panels are one fixed size (480×640, lists scroll inside) with their own accent (Friends pink, Circles teal, Rooms amber), centred empty states with a help line; keys read the physical key (`keyOf(e)` = `e.code`), so WASD/F/Space/… work on any layout. |
| 2026-12-08 | Owner: add a sensitivity option and a graphics low/high option in Settings. → Look sensitivity slider and Graphics Low/Medium/High segment (settings.js, `Stage3D.setGraphics`). |
| 2026-12-08 | Owner: camera should follow the mouse without holding a button; right button to look at your character from all sides. → hover mouse-look with edge turning; right-drag orbit that swings back on release. |
| 2026-12-08 | Owner: shop and the other interfaces look tiny and empty on a computer (built for phones only). → a desktop layer in style.css: scaled HUD and cards, shop and wardrobe as centred windows with bigger cards, floating chat panel. Phone layouts unchanged. |
| 2026-12-08 | Owner: holding jump keeps jumping; add jump on phones; a jump animation for the 3D girl (Rubi). → `holdJump()` in main.js hops again as soon as one lands; `#jumpBtn` (hold) left of the plane button; humanoid.js `s.jump` pose (take-off crouch, tucked legs, arms up, landing bend) replaces run/dance while airborne. |
| 2026-12-08 | Owner: Space should make the character jump; the paper plane moves to Shift. → `jump` is a free emote (sync.js accepts it like `plane`), shown to everyone as a short hop; plane charges while Shift is held. |
| 2026-12-08 | Owner: rework the raw-steel truss, give the floating disco ball real support, fix the wall behind the DJ and the open area behind the stage, raise the dance floor with black stairs on three sides, cover the stage sides, and make the controls PC friendly. → Truss is black polished with an LED strip under every span and black ballast bases with a neon band; the floating stage towers are gone (spans stand on the island towers). A truss cross over the floor carries a motor hoist; the ball hangs from it on a chain. The EQ LED wall sits in a black frame and unlit cells stay as dark LEDs (no more floating blocks). The stage runs back to the DJ wall and its sides carry the LED skirt. Dance floor is a black platform 0.4 m up (`DANCE`, `groundAt()` in venue.js) with two-step neon-nosed stairs on the front and sides; dancers, shadows, planes and the walking camera follow its height. Computer keys (`pckeys.js`): F join/exit/sit/stand, hold Space plane, Enter/T chat (Esc closes), 1–6 moves, B/I/C/P/V/M buttons, H help; badges on the buttons on computers only. |
| 2026-12-08 | Owner: make the bigger map logical and full: seating areas, tables, vending machines, café, a circle you walk into that opens Circles; better collisions. → `props.js` areas with walk-in zones (Circles, shop at the vending machines, Rooms portal), grid-bucketed colliders with heights, sub-stepped movement, behind-the-stage area walkable. |
| 2026-12-08 | Owner: make the island better and stop far things looking blurred; DJ Neko glitches when an emote ends and the next begins (hands change, then the emote plays); add Russian/English in settings. → island v2 + far fog/aniso/no cut. DJ cause: the procedural animator still wrote her body and finger bones under the mocap clips, and three's mixer only rewrites a bone when the clip value changes, so held poses and clip switches showed the procedural hands for a moment (a frame-by-frame replay found jumps up to 2.5 rad at every switch; 0 after the fix). Now `clipDriven` leaves the body to the clips (hair/tail springs and blinking stay). Language: `i18n.js` page-level translation, Russian first. |
| 2026-12-08 | Owner: free look while walking and sitting (look around, look up); sit on the lounge sofas instead of café chairs; white blocks flashing on PC. → drag-to-look camera (left half joystick, right half look on phones; mouse drag/Q-E on PC), equirectangular sky, seats + Sit/Stand button + shared sit pose + `SIT` state bit. White blocks = white speech bubbles blown out by bloom and smeared sideways by the streak pass: bubbles now drawn on their own camera layer after the post effect; the bright pass also drops NaN/Inf pixels. |
| 2026-12-08 | Owner: remove the three walls, the club is on an island, and the camera should follow the player past the club's edge. → walls, ceiling and murals removed; `island.js` (sky, sea, beach, palms, torches, glass railing); truss stands on towers; roof columns became low light posts; walking camera unclamped. |
| 2026-12-09 | Owner: some pixel characters look alike (bear, panda, dino); asked for unique ones like a Godzilla or Batman parody. Godzilla/Batman are trademarked franchise characters (hard constraint), so made **original** archetypes instead: Rumble the kaiju, Midnight the caped hero (no bat ears/logo), Kage the ninja; they replace Bruno, Dino and Pandy in the same slots. |
| 2026-12-09 | Owner asked for a butterfly character (not human). Added Flutter as the 17th pixel character (new species 32). |
| 2026-12-09 | Owner: make Flutter's wings flap while she dances. Done per frame in the pixel renderer (wing joints + exact ellipsoid raster), no change to the shared rig or other characters. |
| 2026-12-09 | Owner: Flutter should fly while dancing and every character should get something special when dancing → `DANCE_FLAIR`. |
| 2026-12-09 | Next step: **rooms + activities for creators.** A partner's idea (via the owner): influencers/creators open rooms, buy activities for them with Stars, room levels give more activity slots and places, paper planes land in cells with points/gifts, top scorers get rewarded, sponsors fund it (a nod to Durov's paper planes). Owner: too far for now, start with the creator rooms and activities. Built: creator rooms (create/edit/share/switch), Plane Targets with a daily board, a prize note the creator fulfils themselves. **Not built on purpose:** automatic Stars/gift payouts and random gift cells (paid random prizes are a hard constraint, and paying out Stars needs its own rules check); buying room levels/activities with Stars comes next. |
| 2026-12-09 | Owner: build friends and profiles. Tap-to-profile in the world and chat, friend requests with bot-chat pings, friends list with join-their-room. Location is friends-only (privacy). |
| 2026-12-09 | Owner: big HUD/social redesign in **iOS style** (few colours, polished icons, consistent sizes, loading animations). Built: profile pill with level/XP (250 XP for level 2, doubling), **Circles** in place of the rooms button (channel-linked groups; ownership proven by making the bot a channel admin; owner asked for a chill name, not squad/clan), World/Circle chat sheet, new coin + snow art, plane as a right-side action button with a 7 s cooldown, small round Join/Exit on the right, jelly press effect removed app-wide. Circle events, XP earning and the earnable currency's sources come later. Shop and wardrobe panels keep their older look for now. |
| 2026-12-09 | Owner: buttons were inconsistent (Join appeared and pushed the plane), the plane needed a better icon (Telegram's plane, white, no text), chat doesn't need a close button, Circles/profiles/friends needed a creative redesign with less text (explanations in (i) buttons that float), shop and wardrobe in the same iOS style. → fixed HUD slots, profile card with a dancing stage + icon stats + round actions, Circle cover page with member grid, friends with icon actions, (i) popovers, restyled shop + wardrobe. |
| 2026-12-08 | Owner: **the paid currency is Telegram Stars itself, 1:1** (players may also earn some Stars in the game later); the other currency is **Coins**, earned in the game. Gold and Snow are gone: Stars use the owner's star icon, Coins a new detailed gold coin. Items are priced in Stars, paid from the balance or straight from Telegram Stars. Kept the `gold`/`snow` columns to avoid a data move. Also: joystick starts anywhere free (chat lines no longer block it), no welcome line in chat, no own face in the Friends list, player search by @username, round switches/segmented controls. Player identity = the numeric Telegram id (`players.tg_id`, primary key) everywhere. |
| 2026-12-08 | Owner: open anyone's profile from the World chat; redesign the whole shop in a new, creative, logical and easy way; remove the 3D host ("pirate") from the shop. → the whole chat line (face, name, bubble) opens the profile; the shop is now "the showcase" (spotlight preview + one buy button + tile grid, no pop-ups, two-tap buy from the balance); the commander-girl host, her rig code and the old shop art were removed. |
| 2026-12-06 | **Phase 0b: 3D anime crowd.** Owner asked for 3–4 male and female anime characters from open source. Picked CC0 VRoid sample avatars (madjin/vrm-samples; licence read from each file's VRM meta, AvatarSample_C left out because its terms couldn't be verified): Kaito, Ren, Sora (recoloured Ren), Vita, Shibu, Rubi, Shino. Own converter (`dev/tools/vrm-to-character.mjs`) + procedural animator (`humanoid.js`); whole crowd, DJ, wardrobe and chat faces now 3D. Chibi base + parts idea replaced by whole anime characters for now; pixel-era shop items retired (not sold, still valid if owned). |
| 2026-12-06 | **Direction change: full 3D, no pixel art.** After playing the pixel prototype the owner chose 3D: pixel filter removed, walking camera now perspective, high and a little behind (Brawl Stars). Characters will be 3D chibi (rigged base + swappable parts); pixel sprites stay only until then. Art direction, stack and roadmap (§6) rewritten; Phase 0 split into 0a (camera + collisions, done) and 0b (3D character base, next). |
| 2026-12-06 | **Phase 0 built (pixel version, superseded the same day):** pixel look on by default (world at ~270 lines, whole-number upscale, sharp names/bubbles in a second pass); top-down orthographic walk camera with pixel snapping, dollhouse cut above 7 m, show light effects hidden from above; front/back/side character views; screen-direction joystick (no more swipe-look / Q-E turning); 2D collisions registered by the venue. Characters became upright camera-turning cards instead of sprites. |
| 2026-12-06 | **Big plan agreed:** pixel-art world (proposed: low-res 3D + pixel sprites, crisp UI), top-down camera, chibi paper-doll characters, solo games with leaderboards (no realtime server), creator rooms with 70/30 split paid in TON after a 21-day lock, world chat + friends, island with collisions, drops, gifting, later trading. Roadmap phases 0–6 in §6. |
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
