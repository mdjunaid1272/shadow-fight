# Animation audit

Method: read `AnimationController.ts`, `ProceduralClips.ts`, `FighterModel.ts`, `GltfAvatar.ts`, `Fighter.ts`, `AttackData.ts`, `CharacterData.ts`; ran `npx tsx scripts/anim-audit.ts` (it inspects the registered clips rather than trusting names in code).

## 1. What actually exists
- **GLB assets: none.** `public/` holds only the Draco/Basis decoders. Every clip is `procedural-fallback`. The characters are the code-built bodies in `FighterBody.ts`.
- **Architecture.** A pose is 11 joint rotations plus rootY, rootZ and tilt. A clip is a function (time, frame) -> pose. `AnimationController` crossfades between clips with a smoothstep. `GltfAvatar` can drive a rigged GLB either from these poses or from real `AnimationClip`s through an `AnimationMixer`, but no GLB exists to exercise that path.
- **Attack clips** are generated from frame data: two authored key poses (wind-up, strike) and a timeline of anticipation, accelerating strike, overshoot and eased recovery. Animation and hitbox share the simulation frame count, so combat timing is never driven by the mixer.
- Counts per character: 53-55 clips, 30-32 attacks, 19-20 distinct key-pose sets.

## 2. Findings
| # | Finding | Severity | Status |
|---|---|---|---|
| A1 | No GLB clips; everything is procedural | info | Documented; asset spec in section 4 |
| A2 | Many moves shared one pose set (e.g. Ronin light1, light3, counter, dashstrike, sprintstrike all used LIGHT1) | high | **Fixed for counter, dashstrike, sprintstrike, light3 (all four), rush (Titan), special_f (Ronin)** |
| A3 | Ten pose sets are identical across all four fighters (GRAB, AIRHEAVY, AIRKICK, AXEKICK, BACKKICK, SPINSLASH, SPINKICK, DIVEKICK, AIRSPIN, ULTIMATE entries via shared table) | medium | Open (see section 5) |
| A4 | One generic hit reaction (alternating front A/B plus heavy) regardless of where the hit landed | high | **Fixed: HIT_HEAD, HIT_BODY, HIT_LEG, chosen from the attack level; HIT_BACK kept** |
| A5 | No parry pose; a parry looked like a block | medium | **Fixed: PARRY clip while the counter window is open** (needs an in-game look to confirm it triggers at the right moment) |
| A6 | One idle only | low | **Fixed: IDLE_B alternates with IDLE every 7 s (a second, slower weight shift)**. No separate guard idle |
| A7 | Only one dodge pose per direction; no distinct back-dash, forward dash, roll, turn, sidestep | medium | Open |
| A8 | `AnimationController` has one channel: no layers, no priorities, no action lock, no events | high | Open; see section 5 |
| A9 | Weapon: trail follows the blade socket, hit shapes are swept from fighter state, not from the bone | medium | Open; the visible swing and the hit sweep are tuned together but not bound |
| A10 | Root motion: only `rootZ`/`rootY` offsets on the model; the simulation owns real movement, so no foot sliding comes from the clip, but feet are not planted during walk | low | Open |
| A11 | Missing clips fall back to IDLE with a one-time console warning (never silent) | ok | Kept |

## 3. Done in this pass
- `ID_POSES` in `ProceduralClips.ts`: per-character poses chosen by attack id before the shared set. Ronin: diagonal downward cut (light3), reverse rising counter, lunging thrust dash, advancing special. Shinobi: crossed-blade light3, crossed-blade low-stab counter, low lunge dash. Titan: elbow-smash counter, shoulder-charge dash, double-palm rush. Akira: rising thrust, spinning butt-end counter, long lunge dash.
- `Fighter.hitZone` (head, body, leg) from the attack level; `FighterModel.clipFor` picks HIT_HEAD / HIT_BODY / HIT_LEG. Reaction strength is scaled per character (Titan 0.7, Shinobi 1.25, Akira 1.05, Ronin 1).
- PARRY and IDLE_B clips; `anim.test.ts` now requires them.
- `scripts/anim-audit.ts` reports shared and unique pose sets and GLB presence.
- Checks: the animation suite (every clip of 16 character x style combinations: finite poses, no snap above the limit, visible travel) passes; I had to soften one wind-up (Akira counter, 69 degrees/frame) that the suite rejected.

## 4. Asset requirements for real GLB animation (not created)
Shared humanoid rig, 30 fps, root fixed in place (the simulation moves the character). Required clips, each with its frame data from `AttackData`/`Styles` as the timing source, so key poses should land on the startup/active/recovery frames:
- **Locomotion:** idle x2, guard idle, walk, back-walk, run, sidestep L/R, dash fwd/back, turn L/R.
- **Reactions:** hit head, body, leg, back, stagger, knockback, launch, knockdown, get-up, plus a parry.
- **Per weapon:** the move list in `CharacterData.ts` (about 30 each).
- Skeleton: 11 joints named as in `GltfAvatar.JOINT_NAMES`; weapon socket on the right hand (and left for daggers); a trail base/tip socket pair per weapon.

## 5. Not done in this pass (requested but still open)
- Animation layers (upper/lower body), priorities, action locking, and the AnimationMixer-based controller. The pose controller is a single channel; layering it properly means splitting the pose by joint group, which I did not attempt here.
- The data-driven animation event system (footstep, weapon sound, impact, combo window). The combat events already exist in the simulation (`hit`, `parry`, `guardBroken`, and so on) and sounds hang off them.
- The long unique-move lists in the prompt (about 15 per character, such as sword draw or backflip dodge, spear double thrust). Many map to existing moves; others do not exist as moves yet.
- Unique poses for the ten shared sets in A3.
- No test of combos at multiple simulation frame rates and no mobile run.
- Reaction clips were verified by the test suite only, not by looking at them in a live render.
