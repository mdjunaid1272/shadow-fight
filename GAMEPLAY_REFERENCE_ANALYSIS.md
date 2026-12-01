# Gameplay reference analysis

Three reference videos were supplied in `gameplay-videos/` (kept in the shared Drive folder, not in git). All three are **Shadow Fight 3 mobile gameplay**. This document records what could actually be seen in them, what could not, and which observations SHADOW CLASH adopts. It is observation only: no assets, names or animations from the footage are copied, and the implementation is original.

## 1. Videos and method

| # | File (short name) | Length | Resolution / fps | Content |
|---|---|---|---|---|
| V1 | "A NEW SHADOW FIGHT 3 JOURNEY BEGINS … PART_1" | 26:13 | 1270x720 / 30 | New-player start: character creation, camp tutorial fight, bamboo fights, results screens, armour/shadow-ability tutorial |
| V2 | "Gameplay Walkthrough Part 38 – Final Boss and Ending" | 17:19 | 1280x720 / 30 | Fight vs a human-sized scythe boss (win), large mech boss (lose, retry), menus, later fights |
| V3 | "Itu's Adventure Full Gameplay Walkthrough (Void's Dream)" | 29:04 | 1280x576 / 29 | Story chapter: dialogue, dojo / forest / red / pool / dark-void fights with dual-blade fighter |

**Method.** FFmpeg is not installed, so `scripts/video-tool.mjs` (headless Chrome) was written to read metadata, build timestamp-labelled contact sheets and extract frames. One 60-frame overview sheet per video located the fights; three independent reviewers then viewed dense strips (0.2-0.4 s spacing) and full-resolution HUD frames, writing notes with timestamps. I re-checked the key claims myself on separate frames (camp tutorial 4:55-5:45 in V1, dojo exchange 2:30-2:46 in V3, guard / shadow ability 6:01-6:05 in V3, boss telegraph 6:40-6:43 in V2) and corrected one estimate (camera zoom, see F).

**Coverage - read this before trusting any "not seen".** The videos are 17-29 minutes and mostly menus and cutscenes. Roughly 25-30% of the fight time was inspected densely. Not examined: V1 10:05, 16:15-17:20, 21:30-23:30; V2 7:00-9:05, 10:10-11:50, 14:45-16:50; V3 1700-1790 s. Stills cannot show **hitstop duration, screen shake, slow motion, sound, input timing or exact zoom ratios**; those are inferred from repeated near-identical frames or marked "unclear". **Block, parry, jump, dodge and grab inputs were not identified in any video.**

## 2. Per-video observations (with timestamps)

### V1 - Journey Begins, Part 1
- **Structure:** camp tutorial fight 4:55-5:50 (tutorial banners: FIRST STRIKE, HEAD HIT), bamboo fights 7:00-8:30 and 13:40-14:50, results screens 8:10-8:18 and 14:40-14:50, shadow-ability tutorial 14:16-14:19, dark arena 20:15-21:30.
- **Movement / spacing:** strict side-on 2.5D plane, fighters always face each other (7:07 vs 7:19 sides swap). Neutral gap about 2-4 body widths (7:11.7, 13:58.3); attacks lunge about one body width (7:03.4-7:03.6). Wide lunge strides 7:54.8 and 14:34.8; an enemy leaps through the air at 21:16.4.
- **Attacks:** high kick - roughly 0.2 s chamber, leg extended about 1.0 s with a yellow contact spark, about 0.4 s recovery (7:03.4-7:04.8). White-trailed sword slashes (7:03.0, 7:15.7, 7:58.7). Banner "HOLD [attack] FOR A HEAVY ATTACK" (7:43.0, 7:50.9).
- **Shadow ability (14:16-14:19, again 20:42-21:09):** banner "[down] + [shadow button]". The scene desaturates to blue-grey, both fighters become dark silhouettes with cyan edge trails; a big arc sends the player upside-down in the air and the enemy ends prone. The shadow button glows yellow when ready; the joystick's chevrons glow cyan.
- **Combo / feedback:** "COMBO 3/4/5" text (7:15.7, 7:19.6, 20:15.0), orange labels HEAD HIT, CRITICAL, FIRST STRIKE beside the hit (7:03.8, 13:40.0, 14:28.7). Strings end in a knockdown with the enemy prone about 2 s (7:27.4-7:31.3); an enemy is launched about a body length (14:01.3). Results: HEAD HIT, SHADOW ABILITY, CRITICAL HIT, FIRST STRIKE, MAX COMBO (10 at 8:18, 11 at 14:50), PERFECT, XP bar.
- **Camera:** side-on, near eye level, letterboxed, ground in the lower third; follows both fighters; closer when they are close.
- **HUD:** names top corners, long orange health bar with a thin cyan bar under it, mirrored; pause button and a centred number; blue diamond of ability icons in each top corner; translucent 4-way joystick bottom-left; three round buttons bottom-right (swirl = shadow ability, fist, open hand/kick).

### V2 - Part 38, Final Boss
- **Structure:** fight vs human-sized scythe boss 0:30-1:39 ("YOU WIN!" 1:39.3), XP bar 1:44, loot card 1:50; mech boss 2:55-4:28 ("YOU LOSE!" 4:27.8); menus 4:39-5:21; retry with "ROUND 2" at 6:23.7.
- **Hitstop and flashes:** frames 0:41.6/0:41.8 and 0:51.2-0:51.6 are near-identical, consistent with about 0.2-0.4 s hitstop on strong hits; orange starburst on contact (0:41.4, 6:40.3, 6:43.0). Shadow form: cyan ghost body that shatters into shards (0:49.8) and reappears in the air striking (0:51.0-0:51.2), scene desaturated about 2 s.
- **Boss:** keeps about half a screen away; telegraphs with a raised limb and yellow blade glow for about 1 s (6:41.8-6:43.0) then slams with dust and a fire flash [verified frames 6:40-6:43]; slumps and crouches for about 2 s after taking the player's shadow ability (3:10-3:12, 3:47.2); the thin enemy bar and an infinity timer are shown against the boss.
- **Movement:** dash about 0.3 s stretched lunge (3:10.6); an airborne ability with about 2 s hang (3:11-3:13); a backwards slide-evade away from the boss kick (6:42.1-6:42.4).
- **Combo / HUD:** COMBO counts 3, 4, 7, 5-6 (0:46, 4:18, 6:13, 6:40) fade about 1 s after the last hit; "CRITICAL" and "HEAD HIT" callouts, no damage numbers. Touch buttons as a diamond: star (top), cyan swirl (left), fist (right), foot (bottom); joystick with double chevrons that glow cyan when pushed.
- **Camera:** side-on, slightly elevated, fighters in the lower third; the frame is closer for human-sized melee and wider for the mech (mech about 60% of screen height).

### V3 - Itu's Adventure
- **Structure:** mostly dialogue; fights at 2:31-3:00 (dojo), 4:55-7:05 (forest), 8:22-8:52, 12:17-13:15, 14:43-16:40, 20:05-20:35, 23:00-28:30 (dark void with cyan ghost enemies, quiz overlays).
- **Movement:** side-on 2.5D, no visible depth sidestep. Idle gap 2-3 body widths; exchanges at about one body width. A lunge covers about a third of the screen in about 0.4 s (2:43.6-2:44.0). Backstep with a cyan trail at 24:41.7.
- **Combat:** dual short yellow blades vs a long orange katana and a pole weapon; light strings of 3-6 hits in 1.5-2 s; crossed-weapons guard stance (6:02.8, 6:14); a parry-style flash at 2:54.5; launcher - a hit flips the victim upside down for about 0.8 s, lands on the back, stays down about 1 s (2:43.8-2:44.8) [verified frames 2:36-2:46: flip at 2:36.4, down 2:37.5, crouch-rise 2:38.5].
- **Specials:** a tight zoom with black letterbox bars lasting about 2 s: a full-screen cyan slash wave then a second burst (351.0-353.2 s; 5:51.5, 6:01-6:02.6, 6:42.4, 6:48) [verified: tight letterboxed shot at 6:01.4-6:02.6, wide framing again by 6:03.0].
- **Feedback:** yellow-orange sparks; weapon trails follow the weapon (yellow blades, orange katana, cyan in the void); orange "HEAD HIT" beside the hit side (6:03.8, 6:04.2); COMBO text at the attacker side with CRITICAL / HEAD HIT under it, held at least 1.2 s (6:35-6:36). Caption "ENEMY WILL GET STRONGER EACH ROUND" (24:52); up to ROUND 5.
- **Camera:** side-on, slight downward tilt, horizon about 45% of frame height, fighters 50-60% of frame height; tracks laterally; **zoom changes during a normal exchange are mild** (my own check of 2:30-2:46: fighters stay about the same size while the background pans sideways).
- **HUD:** health bars centre-out, thin white and cyan bars beneath (meaning unclear), pause + countdown timer top-centre, ROUND n / FIGHT! centred text, joystick bottom-left, four buttons in a row bottom-right (swirl, hand, fist, star).

## 3. Comparison

| Aspect | V1 | V2 | V3 | Agreement |
|---|---|---|---|---|
| Plane | side-on 2.5D | side-on 2.5D | side-on 2.5D | **all** |
| Neutral spacing | 2-4 body widths | 3-4 (human), half screen (boss) | 2-3 | **all** |
| Lunging attacks | ~1 body width | ~0.3 s dash | ~1/3 screen in 0.4 s | **all** |
| Orange HEAD HIT / CRITICAL callouts, no damage numbers | yes (+ FIRST STRIKE) | yes | yes | **all** |
| COMBO n text, fades about 1 s | yes | yes | yes (attacker side) | **all** |
| Knockdown ~1-2 s, launcher flips victim | yes | yes | yes | **all** |
| Shadow-ability presentation | desaturate + silhouettes + cyan trails | desaturate, cyan ghost, shards | tight zoom + letterbox + cyan waves | **all** (different emphasis) |
| Hitstop (inferred from repeated frames) | n/a | 0.2-0.4 s | ~0.2-0.4 s | V2, V3 |
| HUD: mirrored bars, thin energy bar, timer, pause, 4-icon cluster | yes | yes | yes | **all** |
| Touch controls | joystick + 3 buttons | joystick + 4-button diamond | joystick + 4 buttons in a row | joystick left, few large buttons right |
| Boss telegraph / slump | n/a | **yes** (1 s wind-up, 2 s slump) | n/a | V2 only |
| Hold button for heavy | **yes** (tutorial) | not seen | not seen | V1 only |
| Armour "down + shadow" ability input | **yes** | not seen | not seen | V1 only |
| Enemy difficulty ramps per round | n/a | 2 rounds vs boss | up to 5 rounds, caption | V3 (+V2) |

**Common to all three:** side-on framing, spacing, lunge attacks, orange callouts, combo text, knockdown/launch, shadow ability look, HUD structure.
**Unique to V1:** hold-for-heavy, the explicit armour-ability input, results-screen stat lines.
**Unique to V2:** boss telegraph + slump, large-boss framing, hitstop evidence strongest.
**Unique to V3:** letterboxed special zoom with crossed-guard stance, per-round difficulty ramp.

**Where videos differ and what was chosen**
- *Shadow ability emphasis:* V1/V2 desaturate the scene, V3 uses a tight letterboxed zoom. SHADOW CLASH already has a letterbox + zoom for ultimates, so the missing piece (the desaturated, cooled colour treatment) is added and applied to specials as well as ultimates; both are short and eased.
- *Heavy attack input:* V1 shows hold-to-heavy because SF3 has few buttons. SHADOW CLASH has a dedicated heavy button and a full directional move set, so hold-to-heavy is **not** adopted (documented, not a gap).
- *Touch layout:* the references use 3-4 large buttons because SF3 has one attack button family; SHADOW CLASH exposes far more moves. The layout is **not** collapsed in this pass.

## 4. What the footage does and does not tell us about SHADOW CLASH's systems

| Area | Established from footage | Not established |
|---|---|---|
| Movement | side-on 2.5D, facing each other, 2-4 body-width spacing, ~0.3-0.4 s lunges | acceleration, jump / dodge / sidestep inputs, turning |
| Combat | kick and slash timing (about 0.2 s startup, 0.4 s recovery), strings of 3-6 hits, launcher flip ~0.8 s | block / parry / grab inputs, damage values |
| Camera | side-on, slight downward tilt, lateral tracking, mild zoom, tight letterboxed shadow-ability shot, wider for large bosses | exact FOV, pitch, zoom ratios, shake |
| AI | holds 2-3 body widths, lunges after a 0.2-0.4 s wind-up, blocks sometimes, boss telegraphs ~1 s and slumps | decision timing, block / dodge frequency |
| Feedback | orange hit starburst, weapon-coloured trails, debris after specials, desaturation | sound, exact hitstop, shake |
| HUD | see section 2 | meaning of the white bar and the pip segments |

## 5. Assumptions where the footage was silent
- **HEAD HIT / CRITICAL rules.** The footage shows the labels but not how they are earned or their value. Assumption: HEAD HIT = a high attack that lands on a standing, unguarded opponent; CRITICAL = a counter-hit (hitting an opponent who is in the startup or active frames of their own attack). FIRST STRIKE = the first hit of a round. Damage bonuses (HEAD HIT +10%, CRITICAL +15%) are an assumption, applied to both fighters so the AI gets no advantage.
- **Boss slump length.** About 2 s observed; 100 frames (1.7 s) chosen.
- **Camera zoom.** The reference tracks sideways with only mild zoom; the SIDE-ON preset keeps a very small zoom range and does not change the existing distance slider.
