# Gameplay implementation plan

Companion to `GAMEPLAY_REFERENCE_ANALYSIS.md` (observations, timestamps, coverage limits). V1 = "Journey Begins Part 1", V2 = "Part 38 Final Boss", V3 = "Itu's Adventure".

## 1. Audit: how SHADOW CLASH already compares

The game already has most of what the footage shows. I traced input -> `Fighter` -> `CombatManager` -> animation / VFX / camera / AI / HUD and compared.

| Observation in the videos | Already in SHADOW CLASH | Gap |
|---|---|---|
| Side-on play, fighters face each other (all) | Fighters always face each other; camera is an elevated 3/4 view, depth sidestep exists | A camera that is truly side-on is not offered |
| Spacing 2-4 body widths, lunging attacks (all) | AI spacing 1.5-2.0 m (about 2-3 body widths); every attack has a data-driven lunge | none |
| Light / kick / slash strings of 3-6 hits (V1, V3) | 2-4 hit light chains, direction moves, chain finishers | none |
| Launcher flips victim ~0.8 s, down ~1-2 s (V1, V3) | `launcher` + capped juggle; knockdown lies 45 frames (0.75 s) | lie time slightly short |
| COMBO n text fading ~1 s (all) | Big centred counter for the player's combos only | enemy combos not shown; not placed on the attacker's side |
| Orange HEAD HIT / CRITICAL / FIRST STRIKE callouts (all) | **missing** | add (rules in the analysis, section 5) |
| Results lines HEAD HIT / CRITICAL / FIRST STRIKE / MAX COMBO (V1) | Result screen shows max combo and damage | add the three counters |
| Hitstop ~0.2-0.4 s on strong hits (V2, V3) | 3-14 frames (0.05-0.23 s) | critical hits should freeze a little longer |
| Shadow ability: desaturated, cooled scene ~1.5-2 s (V1, V2); letterboxed tight zoom (V3) | Ultimates have zoom + letterbox + slow motion; no colour treatment; specials have no letterbox | add colour grade for specials and ultimates, short letterbox for specials |
| Boss: ~1 s telegraph, slumps ~2 s after the player's shadow ability (V2) | Boss telegraph exists (stands still + glow); no slump | add boss slump |
| Enemy gets stronger each round (V3, V2 retry) | none (difficulty fixed per encounter) | add fair per-round AI tightening (decisions only) |
| Mirrored bars + thin energy bar, timer, pause, round cards, results XP (all) | all present | none |
| Joystick + 3-4 big buttons (all) | joystick + 11 buttons (more moves) | **not adopted** |
| Hold attack for heavy (V1) | separate heavy button + directional moves | **not adopted** |

Files involved in the audit: `src/combat/Fighter.ts`, `CombatManager.ts`, `AttackData.ts`, `types.ts`, `src/ai/EnemyAI.ts`, `src/camera/FightingCamera.ts` + `CameraConfig.ts`, `src/core/Game.ts`, `Match.ts`, `src/UI/HUD.ts`, `Screens.ts`, `src/input/*`.

## 2. Features to implement (priority order)

Every item lists: reference, observed behaviour, existing state, change, files, tests.

### F1 - Hit callouts: HEAD HIT, CRITICAL, FIRST STRIKE (priority 1)
- **Reference:** V1 7:03.8, 13:40.0, 14:28.7; V2 0:41.4, 3:15, 3:57; V3 6:03.8, 6:35-6:36.
- **Observed:** orange text beside the hit side; no damage numbers; CRITICAL + HEAD HIT can stack.
- **Existing:** none.
- **Change:** `CombatManager` classifies each landed (unblocked) hit: HEAD HIT = `level: 'high'` attack on a standing, unguarded opponent; CRITICAL = counter-hit (defender was in startup or active frames of their own attack); FIRST STRIKE = first hit of the round. The `hit` event carries the flags; HUD shows the callouts at the attacker's side for about 1.2 s. **Assumption** (documented): the footage shows the labels, not the rules.
- **Files:** `CombatManager.ts`, `Game.ts`, `HUD.ts`, `hud.css`.
- **Tests:** classification for each case, symmetry (same result with fighters swapped), no callouts on blocked or parried hits.

### F2 - Critical / head-hit value and hitstop (priority 1)
- **Reference:** V2 0:41.6-0:41.8 and 0:51.2-0:51.6 (near-identical frames = 0.2-0.4 s hitstop); V1/V2 "CRITICAL" labels.
- **Change:** HEAD HIT +10% damage, CRITICAL +15% and +4 hitstop frames; applied to both fighters equally (no AI bonus). Damage stays inside the existing combo scaling.
- **Files:** `CombatManager.ts`. **Tests:** damage and hitstop deltas, determinism, symmetric.

### F3 - Shadow-ability presentation (priority 2)
- **Reference:** V1 14:16-14:19, 20:42-21:09; V2 0:49.6-0:51.8; V3 5:51.5, 6:01-6:02.6, 351-353 s.
- **Observed:** desaturated, cool-tinted scene 1.5-2 s; tight letterboxed shot; cyan effects.
- **Existing:** ultimate zoom + letterbox + slow motion; no colour grade; specials have none.
- **Change:** `Game` applies an eased CSS colour grade (desaturate, slight cool tint) to the canvas for about 1.2 s on a special and 2 s on an ultimate; specials also get a short letterbox. Respects the Cinematic moments toggle.
- **Files:** `Game.ts`, `hud.css`/canvas style. **Tests:** pure timing function for the grade (ease in / hold / out), off when cinematics are off.

### F4 - Knockdown lasts about 1 s on the floor (priority 2)
- **Reference:** V1 7:27.4-7:31.3, 14:04.3; V3 2:37.5-2:44.6 (down about 1 s, get-up crouch about 1 s).
- **Change:** `KO_LIE_FRAMES` 45 -> 60. **Files:** `Fighter.ts`. **Tests:** lie time; existing knockdown / get-up tests.

### F5 - Combo counter on the attacker's side, shown for both fighters (priority 2)
- **Reference:** V2 6:40; V3 6:35-6:36; fades about 1 s (V2).
- **Change:** `showCombo(count, side)`; enemy combos are shown on the right; faint text with an eased fade. **Files:** `Game.ts`, `HUD.ts`, `hud.css`.

### F6 - Boss slump after a shadow art (priority 3)
- **Reference:** V2 3:10-3:12, 3:47.2 (about 2 s), plus the 1 s telegraph at 6:41.8-6:43.0 (already matched).
- **Change:** a fighter flagged `boss` hit by a move that costs shadow energy is staggered (defenceless) for 100 frames instead of launched. Only bosses; the player is unaffected. **Files:** `types.ts`, `CombatManager.ts`, `Game.ts`. **Tests:** slump length, only bosses, damage still applied.

### F7 - SIDE-ON camera preset (priority 3)
- **Reference:** all three: side-on, slight downward tilt, lateral tracking, mild zoom; V2 wider for large bosses.
- **Existing:** HYBRID (3/4 elevated), CALM, DYNAMIC.
- **Change:** a fourth style `sideon` (pitch about 6 deg, yaw about 2 deg, very small depth rotation, same fit solver and frame guard, same zoom limits). Selectable in Settings; saved setting migrates safely; defaults unchanged (HYBRID).
- **Files:** `CameraConfig.ts`, `Profile.ts`, `Screens.ts`, `Game.ts`. **Tests:** style normalisation / migration, fighters stay framed (all aspect ratios), measured pitch and yaw.

### F8 - Results stat lines (priority 3)
- **Reference:** V1 8:10-8:18, 14:40-14:50.
- **Change:** `Game` counts HEAD HIT / CRITICAL / FIRST STRIKE for the player and passes them to the result screen. **Files:** `Game.ts`, `Flow.ts`, `HUD.ts`.

### F9 - Enemy tightens each round (priority 3)
- **Reference:** V3 24:52 caption, rounds up to 5; V2 retry.
- **Change:** `EnemyAI.setRound(n)`: from round 2 the AI reacts a frame sooner and chains slightly more (decision quality only; never damage, health or energy). **Files:** `EnemyAI.ts`, `Game.ts`. **Tests:** monotone reaction, bounded, no damage change.

## 3. Deliberately not adopted

| Item | Reason |
|---|---|
| Hold attack for heavy (V1) | SHADOW CLASH has a dedicated heavy button and a larger move set; hold-to-heavy would conflict with direction moves |
| 3-4 button touch layout | the game exposes more moves than the reference; collapsing it would remove moves. Layout stays |
| Removing depth sidestep | the footage is strictly 2.5D; SHADOW CLASH's 3D movement is a deliberate difference |
| Full dark-silhouette character rendering | needs per-material shader work; the colour grade + existing cyan effects cover the look |
| Sound | no audio could be judged from stills |

## 4. Missing animations / assets (honest list)
No new character animations are required for F1-F9 (callouts, grading, timing and camera only). Not available from the footage and not recreated: shadow-form silhouette skinning, scythe / chain and mech boss models, the upside-down launch flip as a dedicated clip (the existing `LAUNCH` tilt clip is used), and dedicated block / dodge clips (none were visible).

## 5. Verification plan
After each feature: `tsc`, `npm test` (sim, camera, camera scenarios, animation), `npm run build`, a live headless run of the changed behaviour, then the next feature. Final `GAMEPLAY_IMPLEMENTATION_REPORT.md` records results, remaining gaps and performance.
