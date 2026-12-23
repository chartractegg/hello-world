# Many Hands

A phone game for one finger. You are a rubber glove, hired by every flat in a tower block at the same time.
Whatever you do in one kitchen, you also do in three others. Stroke the cat too fast and somebody loses an eyebrow.

- **Play**: serve `many-hands/` with any static server and open it, for example `npx serve many-hands` or `python3 -m http.server`. There is no build step and nothing to install. Fonts come from Google Fonts; without a connection it falls back to system fonts.
- **Control**: drag on the red doormat, or straight on a window. Pull the ring to close a blind and turn a job down.
- **Scoring**: a pleased window is lined in gold. When every window is gold at once, the mat's border fills, and a full border names the move you found.
- **Scribbling**: soup spills when you keep changing direction, and scrubbing puts the creases back into a shirt. On the third and fifth floors one complaint ends the floor.
- **Modes**: ten floors, a Double Shift that speeds up until three flats complain, and Today's Block, which is the same building for everybody on a given date.

## Files

| Path | What it holds |
| --- | --- |
| `js/game.js` | State machine, camera, layout, input, fixed-step loop, results, saving |
| `js/levels.js` | The ten floors: adverts, jobs, and the path of the intended gesture (used by the hint glove and by the test bots) |
| `js/jobs/*.js` | One file per kind of flat: cat, soup, razor, iron, pram, dog, painter, burglar (which also holds the old lady who owns the safe) |
| `js/kit.js` | Drawing helpers, faces, gloves, pooled particles |
| `js/facade.js` | The building, its neighbours, the sky and the empty flats |
| `js/sound.js` | All music and sound effects, synthesised in the browser; there are no audio files |

## Terms from the hypercho.com games dictionary, and where they went

| Term | Where it is in the game |
| --- | --- |
| [Core Loop](https://hypercho.com/dictionary/games/core-loop) | Read the rooms, try a gesture, see who minds, adjust |
| [Difficulty Curve](https://hypercho.com/dictionary/games/difficulty-curve) | One job, then two, three, four; patience shortens from the fourth floor up |
| [Risk-Reward](https://hypercho.com/dictionary/games/risk-reward) | One gesture for everybody pays faster than serving flats in turn, and can upset them all |
| [Random Seeds](https://hypercho.com/dictionary/games/random-seeds) | Today's Block is seeded by the date |
| [Pseudo-Random Distribution](https://hypercho.com/dictionary/games/pseudo-random-distribution) | Double Shift draws jobs from a shuffled bag, so none is missing for long |
| [Fixed Timestep](https://hypercho.com/dictionary/games/fixed-timestep) | Rooms simulate at 120 steps a second whatever the screen does |
| [Hit Stop](https://hypercho.com/dictionary/games/hit-stop) | 85 ms freeze when a flat gives up on you; input is still read |
| [Screen Shake](https://hypercho.com/dictionary/games/screen-shake) | Driven by a trauma value that decays, and off under reduced motion |
| [Squash & Stretch](https://hypercho.com/dictionary/games/squash-and-stretch), [Follow-Through](https://hypercho.com/dictionary/games/follow-through) | Springs on the cat's back, the dog, tails and glove |
| [Anticipation](https://hypercho.com/dictionary/games/anticipation), [Telegraphing](https://hypercho.com/dictionary/games/telegraphing) | Faces, tags and red windows warn you before a complaint is filed |
| [Haptic Feedback](https://hypercho.com/dictionary/games/haptic-feedback) | Short buzz on nicks, tugs and complaints, on phones whose browser allows it |
| [Easing Curves](https://hypercho.com/dictionary/games/easing-curves), [Camera Lag / Smoothing](https://hypercho.com/dictionary/games/camera-smoothing) | Every camera move, including the pull-back on the ground floor |
| [Fluid Simulation](https://hypercho.com/dictionary/games/fluid-simulation) | The beetroot soup is a small fluid solver; the cream is the dye and the progress bar |
| [Trail Renderers](https://hypercho.com/dictionary/games/trail-renderers) | The line your finger leaves on the mat |
| [Particle Systems](https://hypercho.com/dictionary/games/particle-systems), [Object Pooling](https://hypercho.com/dictionary/games/object-pooling) | Foam, steam, stuffing, hearts and smoke share one recycled pool per room |
| [Secondary Motion](https://hypercho.com/dictionary/games/secondary-motion) | Ears, tail, moustache, tie |
| [Adaptive Music](https://hypercho.com/dictionary/games/adaptive-music), [Procedural Audio](https://hypercho.com/dictionary/games/procedural-audio) | Each pleased flat brings in its own instrument; unison is the whole band |
| [Diegetic UI](https://hypercho.com/dictionary/games/diegetic-ui) | The building is the level select, the doormat is the controller, complaints are slips of paper |
| [Environmental Storytelling](https://hypercho.com/dictionary/games/environmental-storytelling) | Flats stay as you left them, burnt soup included |
| [Color Script](https://hypercho.com/dictionary/games/color-script) | The shift runs from morning at the ground floor to night on the roof |
| [Dynamic Resolution](https://hypercho.com/dictionary/games/dynamic-resolution), [Frustum Culling](https://hypercho.com/dictionary/games/frustum-culling) | Drops one notch on slow phones; only visible windows are drawn |
