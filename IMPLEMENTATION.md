# Integer Runner 2.1 • Chromebook implementation plan

Target a school laptop at 1366 × 768 and 1280 × 720 with integrated graphics. Prefer 60 frames per second and budget 33 ms per frame for a playable 30. Measure frame intervals as well as script work. A desktop Chromium run is a proxy. Verify on school hardware before claiming a device result.

## Delivery order and acceptance checks

1. Protect rendering. Keep Canvas 2D, the current art, resolution, sprite budgets, stationary arena cache and sleeping runner. Reuse bounded particle slots. Schedule audio only after user input. Keep the sound preference off initially. No external game libraries, accounts, mobile controls or vibration.
2. Build the feedback loop. Use fast expanding sparks and ascending tones for collection, converging particles and descending tones for cancellation, and a distinct last-unit cue. Keep the exact signed result separate from survival. Give attacks a visible direction and change Dr. Fin's reactions as his health falls.
3. Develop combat. Keep the center clear, ×(−1) at near right and independent three-second recharges. Use Shift for a short directional dash with a three-second cooldown and normal collision checks. Telegraph patterns, add wave shelter, scale the professor from 30 through 150 units, and retain a direct 100-unit practice fight. Permit exact mutual cancellation as a special finish. Check ties, sign flips, waves and retreat.
4. Develop seven adventure courses. Preserve the original opening courses. Make the last fork meaningful, especially +32 in Twilight Rush. Use seeded variation, optional small pickup groups and solver checks. Reject variants without viable openings or a choice of finishing moves. Keep retries reproducible. Never require a random pickup for a verified winning route.
5. Add quick retries, local records, three independent goals per course and appearance unlocks. Keep red and blue meanings fixed. No network leaderboard. Local storage failure must leave play available.
6. Connect Adventure, Endless Run, Boss Rush and Survival. Endless chains verified tracks at increasing speed. Rush chains the seven fights with a checkpoint. Survival ramps incoming pressure and tracks time. Keep menus keyboard accessible, transfer focus on arena entry, pause on blur and return focus after exit.
7. Verify before publishing. Exercise generated levels and winning paths, keyboard and mouse, menus, win/loss, stored progress and pause/resume. Test the arena while moving and during peak activity. Compare with 2.0.5 in the same environment. Inspect laptop-sized screenshots for occluded numbers. Commit together on the game repository.

## Classroom validation

Try short first sessions with sound off. Watch whether players can describe their last loss, find a second route and choose when to retreat. Tune first-hit time and first-boss completion from play observations. Avoid time-limited rewards and penalties for leaving.

## Release design

| Course | Dr. Fin | New pressure or opportunity |
|---|---:|---|
| Riverstone Run | 30 | Two predictable groups, no wave, generous starting reinforcements |
| Amber Crossing | 40 | Two groups with varying values, predictable first side |
| Twilight Rush | 50 | Four groups, sign wave and a +32 alternative to division |
| Echo Falls | 65 | Gold shelters and a fork before the positive gate |
| Copper Ridge | 80 | Pursuit and a more urgent late fight |
| Split Summit | 100 | A line of advancing groups |
| Fin’s Citadel | 150 | Intercept reinforcements before they reach the professor |

The attack set expands cumulatively. Phase changes depend on the round and remaining health. A short fight may end before every formation appears. Adventure awards a completion star, a star for keeping the boss from regaining health and a star for a fight of at most 40 seconds. Each earned star persists. New trail colors unlock at 1, 4 and 9 stars. Progress belongs to the current browser profile on this site. School policies may clear it.

### Engine

The runner uses a fixed 60 Hz simulation and the boss caps large steps. The runner sleeps during the iframe fight. The arena redraws its architecture during camera movement, then reuses the last stationary projection. Lighting caches include full-density gradient and text layers keyed by station depth and operation. They are cleared on resize. Ring motion, fading, creature movement and pose blending stay live. Particle storage is limited to 48 slots. The background paints its skyline once per course and size.

### Verification

Run `python tests/check_arcade.py` with Python Playwright and Chromium installed. Set `CHROMIUM` to an alternate browser executable if needed. The suite intercepts requests to use local game files and blocks remote analytics. It replays all solver wins for seven courses, three seeds and three speeds, then checks shelter, sign flip, cooldown, center lane, healing, exact cancellation, keyboard dash, retries and Boss Rush transitions. Some combat states are arranged directly to isolate rules.

| Chromium test at 1366 × 768 | Mean frame interval | 95th percentile |
|---|---:|---:|
| 2.0.5 bridge | 17.03 ms | 16.8 ms |
| 2.1.0 bridge | 16.76 ms | 16.8 ms |
| 2.0.5 moving arena | 43.78 ms | 66.6 ms |
| 2.1.0 moving arena | 16.94 ms | 16.8 ms |

These are short headless measurements, with a 0.5 s warm-up and 6.2 s sample in each scene. The arena workload steered the camera laterally while keeping an army of 40. The bridge sample covers the opening segment. Timings vary across machines and runs. They do not represent guaranteed device performance.

In a separate movement test, a scripted player starting at −2 completed each boss on at least one of 50 seeds. A player that collects matching groups and holds reserves won 33, 13, 30, 28, 21, 23 and 12 times respectively. These results test reachability with one strategy. The difference between battles two and three merits classroom observation.

## 2.1.1 balancing pass

- The first two bosses have slower opening swarms and larger counter-sign reinforcements. They keep their original 30 and 40 health totals. Both positive and negative entry values remain playable.
- Warnings display the signed values from a fixed attack plan. Deployment uses that same plan, including the pursuit and reinforcement patterns. The dedicated sign-switch light and center corridor remain unchanged.
- Survival increases movement pressure up to approximately the player's normal speed and uses faster hunters at high rounds. Dash remains available.
- The arena simulation subdivides longer frames to preserve collision checks. The health bar updates on health changes only.
- Defeat reports lowest health reached, best previous health, collected and canceled quantities. Boss Rush accumulates successful fight times across its seven bosses, including checkpoint resumes. Failed attempts are excluded from that record.

In 50 seeded movement simulations with entry values +2 and −2, the same strategy won 49 first-boss encounters and 26 second-boss encounters for each sign. These are strategy-specific synthetic results, not predicted student success rates. Later stages are intentionally challenging and still warrant classroom tuning. The regression suite passed 843 winning courses, seven signed attack previews, arena mechanics, and Boss Rush transitions and cumulative records.

A short comparison in the current headless environment measured 2.1.0 at 25.71 ms per bridge frame and 22.73 ms per moving arena frame. 2.1.1 measured 19.66 ms and 17.03 ms respectively. The test environment varied between runs. No physical Chromebook result is available.

## 2.1.2 grouped enemy pressure

Boss attack cycles retain their original formation and add staggered pairs of signed swarms from alternating flanks. Total groups per cycle are 4, 6, 8, 8, 8, 10 and 10 across Adventure and up to 10 in Survival. Each additional batch receives a signed preview before deployment. Earlier groups remain active as the new ones enter. Individual creatures remain visual members of their signed group, not independent enemies. Existing powerup positions, center passage and sign-switch recharge are unchanged.

The regression suite passed all 843 winning course routes and the new signed group count, deployment and timing checks. A short 1366 × 768 headless Chromium Survival comparison measured the same 17.02 ms mean and 16.8 ms 95th-percentile frame intervals in both 2.1.1 and 2.1.2. This synthetic test does not establish performance on physical school Chromebooks. Later fights now put more pressure on the player and merit classroom playtesting.

## 2.1.3 bridge attacks

Adventure and Endless bridges add optional oncoming signed groups in pairs at predictable gaps between the original encounters. Courses have 4, 6, 8, 8, 10, 12 and 12 additional groups respectively. Each formation contains four to twelve creatures, depending on course and seed. They advance from opposite flanks, can merge or cancel on front contact, and pass behind the player if avoided. The central corridor stays open; no new group is required for the original arithmetic solution. Existing compulsory split, operation pads, powerups and boss mechanics are retained. The renderer uses the original animated creatures, exact number labels and full canvas density; label placement now tries candidate positions lazily.

All 843 original solver routes were replayed with center-lane steering, across seven courses, three speeds and three seeds. Additional tests cover group counts, matching-sign merges, opposite-sign cancellation, exhaustion, avoidance, and movement behind the player. Boss tests still pass.

A fixed-seed 1366 × 768 headless Chromium opening on course seven measured 16.8 ms mean frame intervals in both 2.1.2 and 2.1.3 (95th percentiles 16.7 and 16.8 ms). Mean render callback cost rose from 2.88 to 3.85 ms because more creatures are drawn. An earlier unseeded run had more frame drops. Physical Chromebook testing is still needed.

## 2.1.4 bridge flow and presentation

The active bridge HUD now shows only course number, a thin progress bar, and Pause. Sound, level selection, help, retry and fullscreen remain in the pause panel. Arithmetic history is retained in a collapsed results section; the live text remains available to screen readers. Scene artwork, animated groups, terrain density and canvas density are unchanged. Only the next operation pair, nearby army quantities and the upcoming gate are labeled. A compact physical sign previews the gate before it enters view. Number tags favor positions next to their armies and avoid decision glyphs; the player's number fits below the formation now that the footer is gone.

Base speeds are 82, 120 and 145 units/s, scaled by the square root of course length. Steering responds faster, cancellation pauses last 0.25–0.43 s, and successful sign gates use the existing spark/tone feedback. The center strip of an operation row is a genuine bypass. Signing and size requirements, mandatory encounters, existing seeded arithmetic and all attacking groups remain intact. In two seeded standard-pace runs (courses one and seven), the complete bridge took 26.2 and 30.6 seconds excluding the boss. These are scripted route times, not predictions of student play. Relaxed remains selectable for instructional use.

Verification: all 843 original winning routes, seven-course group counts, flank encounter behavior, neutral pad bypass, initial label separation, pause controls, arena mechanics, attack previews, and Boss Rush records passed. Reviewed 1366 × 768 screenshots at the opening, encounters, sign gates and final approach of courses one and seven. The current change does not retune the boss difficulty.

A ten-second moving-bridge headless Chromium comparison at 1366 × 768 measured mean render callback costs of 4.81 ms in 2.1.3 and 4.79 ms in 2.1.4. Mean frame intervals were 18.21 and 18.97 ms respectively, with 33.3 ms 95th percentiles in both. The faster build travels farther within the sample and the environment drops some frames. This is not a confirmed physical Chromebook benchmark.
