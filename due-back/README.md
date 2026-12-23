# Due Back

A 3D walking game for phones. You are a body made of borrowed things: a kettle for a head, a concertina for a chest, an umbrella on the back, a broom and an oar for legs. You walk through straw country in the footprints of the five people who own them, and give each thing back.

## Play

Serve this folder with any static server and open it on a phone:

    python3 -m http.server 8000

- Left half of the screen is the left foot, right half is the right foot. Both thumbs together jump.
- Timing never blocks you. Steps that land on the owner's rhythm spread more colour and play in tune.
- The world runs only while you walk.
- To give something back, hold anywhere, then lift.
- On a keyboard: left and right arrows, space for both.

It takes about four minutes. Your place is kept in the browser's local storage; nothing is sent anywhere.

## How it is made

No build step. Plain ES modules and three.js r180 (in `vendor/`, MIT licence). There are no image, model or sound files: the straw, people, props, sky and music are all generated in code.

| File | What it does |
| --- | --- |
| `js/game.js` | loop, input, story, camera, saving |
| `js/world.js` | terrain, colours, the five trails of footprints |
| `js/field.js` | straw, ground, sky, rain, footprints, and the front that settles outward from each step |
| `js/straw.js` | trees, hedges, stacks, reeds and straw people that assemble as you approach |
| `js/walker.js`, `js/pose.js` | the protagonist: procedural gait with foot IK and springs |
| `js/parts.js`, `js/props.js`, `js/people.js` | borrowed objects, places, owners |
| `js/attention.js`, `js/arcs.js` | the last walk: one untrained attention head over every step you took |
| `js/audio.js` | plucked strings, reeds and footfalls, synthesised with Web Audio |

`?dev` turns off the clock so a test can step frames by hand; `&audio`, `&save`, `&q=0.5` and `&dpr=1` switch parts back on or set quality.

## Sources

The hired body is from Amos Tutuola's *The Palm-Wine Drinkard*. The straw that settles outward from each step is from Gilbert Simondon's account of crystals growing. Fonts: Calistoga and Atkinson Hyperlegible Next (Google Fonts).
