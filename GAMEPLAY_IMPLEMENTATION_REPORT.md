# Gameplay implementation report

Scope: adopt, where the three reference videos actually show it, the gameplay behaviour of Shadow Fight 3 mobile footage into SHADOW CLASH. Observations and coverage limits are in `GAMEPLAY_REFERENCE_ANALYSIS.md`; the feature list and decisions are in `GAMEPLAY_IMPLEMENTATION_PLAN.md`. Nothing from the footage (assets, names, animations) is copied.

## 1. Summary of the three analyses
- **V1 - Journey Begins, Part 1 (26:13):** new-player flow. Strict side-on 2.5D fighting, lunging sword and kick attacks, COMBO n text, orange HEAD HIT / CRITICAL / FIRST STRIKE callouts, knockdowns about 2 s, the "shadow ability" presentation (desaturated scene, dark silhouettes, cyan trails), results screen with stat lines and an XP bar.
- **V2 - Part 38, Final Boss (17:19):** hitstop of about 0.2-0.4 s on strong hits (inferred from repeated frames), shadow-form flash, a large boss that telegraphs for about 1 s and slumps for about 2 s after the player's shadow ability, "ROUND 2" and "YOU WIN / YOU LOSE" cards, mirrored centre HUD.
- **V3 - Itu's Adventure (29:04):** dual-blade vs katana duels, 3-6 hit strings, launcher flip of about 0.8 s, tight letterboxed zoom for specials, orange callouts at the attacker's side, enemy ramps up each round (caption at 24:52).
- **Coverage:** about 25-30% of fight time was inspected densely; stills cannot show hitstop, shake, sound or inputs. Block, parry, jump, dodge and grab inputs were not identified, so none were implemented from the footage.

## 2. Implemented (all tested)

| # | Feature | Reference | What changed | Status |
|---|---|---|---|---|
| F1 | **HEAD HIT / CRITICAL / FIRST STRIKE callouts** | V1 7:03.8, 13:40.0, 14:28.7; V2 0:41.4, 3:15; V3 6:03.8, 6:35 | Orange callouts at the attacker's side for about 1.25 s. Rules (assumed, see analysis section 5): HEAD HIT = a high attack opening a combo on a standing opponent; CRITICAL = counter-hit; FIRST STRIKE = first hit of the round | done + tested (RV1-RV4) |
| F2 | **Bonuses + longer hitstop** | V2 0:41.6-0:41.8, 0:51.2-0:51.6 | HEAD HIT +10% damage; CRITICAL +15% damage and 4 extra hitstop frames. Identical for both fighters | done + tested (RV2, RV4 symmetry) |
| F3 | **Shadow-ability presentation** | V1 14:16, 20:42; V2 0:49.6-0:51.8; V3 5:51, 6:01-6:02.6 | Eased desaturate / cool colour grade on the canvas for 0.8 s (special) or 1.6 s (ultimate); specials also get a short letterbox. Off with Cinematic moments off and on LOW graphics | done + tested (RV8 envelope) + verified live |
| F4 | **Knockdown about 1 s on the floor** | V1 7:27-7:31; V3 2:37-2:44 | Lie time 45 -> 60 frames | done + tested (RV5) |
| F5 | **Combo counter at the attacker's side, both fighters** | V2 6:40; V3 6:35 | Counter shown on the right for the enemy's combos and smaller | done (visual; verified in code and run, no automated pixel test) |
| F6 | **Boss slump after a shadow art** | V2 3:10-3:12, 3:47 | Boss-flagged fighters crouch defenceless for 100 frames when hit by an energy move, instead of being launched | done + tested (RV6) |
| F7 | **SIDE-ON camera preset** | all three | New camera style `sideon` (6 deg pitch, 2 deg yaw, very little rotation); Settings button; saved and migrated; default unchanged | done + tested (camera suites; 2.7 deg/s rotation, 100% in safe area in simulated fights) |
| F8 | **Results stat lines** | V1 8:10-8:18, 14:40-14:50 | HEAD HITS / CRITICAL HITS / FIRST STRIKES added to the result screen | done (not pixel-tested; data path covered by the counters test RV3) |
| F9 | **Enemy tightens each round** | V3 24:52 | `EnemyAI.setRound`: one frame faster per round (floor 2) and +5% combo follow-up; never damage, health or energy | done + tested (RV7) |

### Reused systems (not rewritten)
Fixed-timestep `CombatManager` (extended, not replaced), `FightingCamera` + its fit solver and frame guard, the style, move and AI systems from earlier work, the cinematic letterbox and slow motion, the fx pool, `Profile` migration, the result screen.

## 3. Deliberately not implemented
| Item | Why |
|---|---|
| Hold the attack button for a heavy (V1) | SHADOW CLASH has a dedicated heavy button and direction moves |
| 3-4 button touch layout | the game exposes more moves than the references |
| Removing depth sidestep | the footage is strictly 2.5D; the 3D arena is the game's own identity |
| Full dark-silhouette character look | needs per-material shader work; the colour grade + existing cyan effects cover the feel |
| Block / parry / dodge changes "from the footage" | those inputs were not visible, so existing mechanics stay as designed |

## 4. Files
- **New:** `GAMEPLAY_REFERENCE_ANALYSIS.md`, `GAMEPLAY_IMPLEMENTATION_PLAN.md`, `GAMEPLAY_IMPLEMENTATION_REPORT.md`, `scripts/video-tool.mjs` (headless-Chrome video inspector), `src/core/ShadowGrade.ts`.
- **Modified:** `src/combat/CombatManager.ts`, `Fighter.ts`, `types.ts`, `src/core/Game.ts`, `Match.ts`, `Flow.ts`, `src/ai/EnemyAI.ts`, `src/camera/CameraConfig.ts`, `src/progression/Profile.ts`, `src/UI/HUD.ts`, `Screens.ts`, `hud.css`, tests (`scripts/sim.test.ts`, `camera.test.ts`, `camera-scenarios.test.ts`).
- Two existing tests had exact-damage expectations (40 for a jab, 40 + 45x0.9 + 120x0.8 for a combo); they were **updated for the new HEAD HIT bonus**, not loosened.

## 5. Missing animations / assets
No new character animation was required. Not available from footage and not recreated: shadow-form silhouette skinning, scythe / chain and mech boss models, a dedicated upside-down launch flip clip (the existing `LAUNCH` tilt clip is used), dedicated block / dodge clips (none visible). Replacement requirements are unchanged from earlier notes: author clips under the existing names in `AnimationController`.

## 6. Test results
- `tsc --noEmit`: 0 errors. `npm run build`: succeeds.
- `npm test`: **all four suites pass** - sim (about 330 checks including the new RV1-RV9), camera, camera scenarios (including SIDE-ON and roll), animation (16 character x style combinations).
- Fairness checks: a simultaneous trade is symmetric; the same hit gives the same result whichever fighter lands it (the AI gets no bonus); round tightening never touches damage or health.
- Style balance still within bounds after the new bonuses (AI mirror matches: Classic 54%, Iron 44%, Wind 55%, Shadow 47%).
- **Live checks (headless Chrome):** callouts appeared at the attacker's side with the 44-damage hit; the colour filter applied and cleared; SIDE-ON gave a strict side view; no console errors.

## 7. Performance
- No new per-frame simulation cost. The colour grade is a CSS filter on the canvas for about 1-2 s per special and is skipped on LOW quality; on weak mobile GPUs filters on a WebGL canvas can cost frame time, so this has **not** been measured on a real device.
- Headless Chrome (software GL, about 3-10 fps) is not representative; no device performance run was done.

## 8. Remaining bugs / limits
- HEAD HIT / CRITICAL rules and bonus sizes are assumptions (the footage shows only the labels); tune in `CombatManager.ts` (`HEAD_HIT_BONUS`, `CRITICAL_BONUS`, `CRITICAL_HITSTOP`).
- The combo counter's new placement and the results stat lines have no automated visual test.
- Hitstop, shake and sound could not be measured from stills; the existing values were extended only for criticals.
- Boss slump applies to every encounter flagged `boss`: the three story bosses, the tournament final and Survival's elite waves (every 5th wave). It is never applied to the player or to normal opponents.
- Mobile layout still has 11 buttons (see section 3).

## 9. Recommended next steps
1. Re-watch the unexamined windows (V1 16:15-17:20, V2 7:00-9:05, 10:10-11:50, 14:45-16:50) for block / dodge / jump behaviour and confirm or adjust the assumptions.
2. Play-test SIDE-ON and decide whether to make it the default.
3. Measure the colour grade on a mid-range phone; add an animated-uniform alternative if needed.
4. Consider a compact touch layout option that mirrors the reference's large-button diamond for casual play.
