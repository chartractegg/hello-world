// Ten floors. Each is built around one gesture that pleases everybody at once; `move` is that gesture as a path,
// used for the ghost hint and by the test bots that prove the floor can be won.
// `all: 1` means nobody on that floor may be left unhappy.
(function (MH) {
  const TAU = Math.PI * 2, { lerp, clamp } = MH;
  // One loop: down the left side at x = left[i] (a new column each time round), right along the bottom, up, back over the top.
  const loop = (o = {}) => t => {
    const { rps = .8, left = [24], right = 78, top = 32, bot = 87, down = () => true } = o;
    const u = t * rps, n = Math.floor(u), l = left[((n % left.length) + left.length) % left.length], a = u * TAU, cx = (l + right) / 2, rx = (right - l) / 2; // u = 0 at the right-hand side, going up
    return { x: cx + rx * Math.cos(a), y: (top + bot) / 2 - (bot - top) / 2 * Math.sin(a), down: down(u - Math.floor(u)) };
  };
  // Timed waypoints: [x, y, seconds to get there, down]
  const way = pts => { const T = pts.reduce((s, p) => s + p[2], 0); return t => { t %= T; let a = pts[pts.length - 1]; for (const p of pts) { if (t <= p[2]) { const f = t / p[2], e = p[4] ? f : f * f * (3 - 2 * f); return { x: lerp(a[0], p[0], e), y: lerp(a[1], p[1], e), down: p[3] !== 0 }; } t -= p[2]; a = p; } return { x: a[0], y: a[1], down: false }; }; };
  const cheeks = [21, 30, 46, 38, 16, 51];
  const shave = (x, dur = .5) => [[x, 39, .24, 0], [x, 80, dur, 1]];

  MH.LEVELS = [
    { name: 'Ground floor', ad: 'Wanted: someone to stroke the cat. He will tell you when.', move: 'The slow lap', par: 20, pace: 1, hold: 3, span: 1.39,
      jobs: [{ t: 'cat', at: 2, need: .9 }, { t: 'soup', at: 3, need: .7, late: 1 }], path: loop({ rps: .72, left: [25], right: 80, top: 44, bot: 87 }) },
    { name: 'First floor', ad: 'Wedding at three. Husband unshaven. Soup also in progress.', move: 'The barber\u2019s oval', par: 11, pace: 1, hold: 3.5, span: 1.25,
      jobs: [{ t: 'razor', at: 0 }, { t: 'soup', at: 1, need: .9 }], path: loop({ rps: .8, left: cheeks, right: 80, top: 34, bot: 84 }) },
    { name: 'Second floor', ad: 'Three flats, one of you. We assume you have a system.', move: 'The usual', par: 18, pace: 1, hold: 3.5, span: 1.28,
      jobs: [{ t: 'cat', at: 0, need: 1 }, { t: 'razor', at: 1 }, { t: 'soup', at: 2, need: 1.1 }], path: loop({ rps: .78, left: cheeks, right: 80, top: 34, bot: 88 }) },
    { name: 'Third floor', ad: 'Artist seeks movement. Man seeks shirt. Tram in ten minutes.', move: 'The commute', par: 24, all: 1, pace: 1, hold: 3.5, span: 5,
      jobs: [{ t: 'painter', at: 0, need: 1 }, { t: 'iron', at: 1, need: 1 }, { t: 'soup', at: 3, need: .6 }], path: t => { const cx = 42 + 24 * Math.sin(t * .95), cy = 54 + 22 * Math.sin(t * .52 + 1), a = t * TAU * .85; return { x: cx + 16 * Math.cos(a), y: cy - 17 * Math.sin(a), down: true }; } },
    { name: 'Fourth floor', ad: 'Gentleman requires help with a stiff dial. Discretion assured. All blinds pull down, should you have doubts.', move: 'The polite refusal', par: 20, pace: 1.1, hold: 4.5, span: 1.35, blind: 1,
      jobs: [{ t: 'cat', at: 0, need: 1.1 }, { t: 'soup', at: 1, need: 1.1 }, { t: 'burglar', at: 2 }, { t: 'iron', at: 3, need: .8 }], path: loop({ rps: .74, left: [20, 26, 14], right: 86, top: 40, bot: 86 }) },
    { name: 'Fifth floor', ad: 'Baby finally asleep. If you wake it you may keep it.', move: 'The barber\u2019s J', par: 16, all: 1, pace: 1.15, hold: 4, span: 3.2, win: { razor: 1.9, iron: 1.2, pram: 1.3 },
      jobs: [{ t: 'razor', at: 0 }, { t: 'iron', at: 1, need: .8 }, { t: 'pram', at: 3, need: 1 }], path: way([...shave(20), [44, 84, .5, 1], [22, 88, .5, 1], [40, 82, .4, 1], ...shave(29), [56, 86, .55, 1], [34, 90, .5, 1], [54, 80, .45, 1], ...shave(47), [72, 82, .55, 1], [52, 90, .5, 1], [70, 88, .4, 1], ...shave(38), [66, 86, .55, 1], [88, 78, .5, 1], [70, 68, .45, 1], ...shave(14), [38, 90, .5, 1], [16, 86, .5, 1], [36, 80, .4, 1], ...shave(53), [78, 90, .55, 1], [90, 72, .4, 1], [68, 80, .5, 1]]) },
    { name: 'Sixth floor', ad: 'Dog needs a firm tug, now and then. Not constantly. He is not a lawnmower.', move: 'Snap and crawl', par: 17, pace: 1.2, hold: 4, span: 1.93, win: { cat: 1.6, dog: 2.6, soup: 1.1 },
      jobs: [{ t: 'cat', at: 0, need: 1.1 }, { t: 'dog', at: 1, need: 1 }, { t: 'soup', at: 2, need: 1.2 }], path: way([[24, 58, .3, 1, 1], [32, 82, .28, 1, 1], [56, 88, .32, 1, 1], [80, 80, .34, 1, 1], [84, 58, .28, 1, 1], [76, 36, .3, 1, 1], [28, 36, .1, 1, 1]]) },
    { name: 'Seventh floor', ad: 'Four flats. The painter has all day. The shirt has seconds.', move: 'The long way round', par: 17, pace: 1.5, hold: 4.5, span: 3.2, win: { razor: 3, dog: 3, iron: 1.6, painter: 1.5 },
      jobs: [{ t: 'razor', at: 0 }, { t: 'dog', at: 1, need: 1 }, { t: 'iron', at: 2, need: .7 }, { t: 'painter', at: 3, need: .95 }], path: (() => { const P = []; const L = [20, 30, 47, 38, 14, 53]; const S = [[78, 84], [60, 66], [84, 76], [40, 86], [70, 90], [30, 84]]; L.forEach((l, i) => { P.push([86, 22 + (i % 3) * 5, .35, 0], [84, 22 + (i % 3) * 5, .12, 1], [22, 20 + (i % 3) * 6, .12, 1, 1], [l, 40, .22, 0], [l, 80, .5, 1], [S[i][0], S[i][1], .45, 1], [S[i][0] * .5 + 10, 70 + (i % 3) * 8, .5, 1], [86, 66 + (i % 3) * 9, .55, 1]); }); return way(P); })() },
    { name: 'Eighth floor', ad: 'Locked out of my own safe. That is me on the wall. The last person to offer had a bag.', move: 'The horseshoe', par: 18, pace: 1.3, hold: 5, span: 1.74, win: { cat: 2, razor: 3, pram: 1.7 }, blind: 1,
      jobs: [{ t: 'cat', at: 0, need: 1.1 }, { t: 'pram', at: 1, need: 1.1 }, { t: 'safe', at: 2 }, { t: 'razor', at: 3 }], path: (() => { const P = []; [20, 30, 47, 38, 14, 53].forEach(l => P.push([l, 40, .26, 0], [l, 80, .46, 1], [(l + 84) / 2, 88, .34, 1, 1], [82, 82, .32, 1, 1], [80, 42, .36, 1])); return way(P); })() },
    { name: 'Top floor', ad: 'Last floor. They have been comparing notes.', move: 'Same again, everyone', par: 26, pace: 1.4, hold: 4, span: 1.83, win: { cat: 1.6, razor: 1.7, dog: 2.6, soup: 1.1 },
      jobs: [{ t: 'cat', at: 0, need: 1.3 }, { t: 'razor', at: 1 }, { t: 'soup', at: 2, need: 1.4 }, { t: 'dog', at: 3, need: 1.1 }], path: (() => { const P = []; cheeks.forEach(l => P.push([l, 40, .12, 1], [l, 78, .42, 1, 1], [Math.min(60, l + 24), 88, .3, 1, 1], [82, 80, .32, 1, 1], [84, 56, .26, 1, 1], [76, 32, .3, 1, 1], [24, 30, .11, 1, 1])); return way(P); })() }
  ];
  MH.NAMES = { cat: 'Cat', soup: 'Soup', razor: 'Razor', iron: 'Shirt', pram: 'Pram', dog: 'Dog', burglar: 'Safe', safe: 'Safe', painter: 'Self-Portrait' };

  // The office explains, plainly, what went wrong. Everyone else is less help.
  MH.TIPS = {
    'WRONG WAY': 'Cats run from head to tail. So should you.', 'TOO FAST': 'Slower. They can all feel it.', 'SIDEWAYS': 'Razors go down, never across. Lift off between strokes if you have to.',
    'STOPPED': 'An iron has to keep moving.', 'CREASED': 'Long strokes flatten a shirt. Scribbling puts the creases back.', 'SPILLED': 'Pick a direction and keep stirring that way. Every change of mind lands on the cooker.', 'IGNORED': 'Somebody waited too long. One round shape often covers several flats.',
    'THAT WAS A BURGLARY': 'Look at the portrait. Is that the person asking? If not, pull the blind.', 'HALF DONE': 'Turn a job down before you start it, not after.',
    unison: 'A gold window is a pleased one. When all of them are gold at once, all the work goes faster.'
  };

  // The stairwell noticeboard.
  MH.NOTES = {
    cat: { good: ['The cat now expects this daily. I have a job.', 'He has not looked at me like that in nine years.'], bad: ['That mug was from Sopot. The cat is not sorry and neither, I notice, are you.', 'He went for the glove. I would have gone for the glove.'], refused: ['He waited at the window until four. I have shown him which door is yours.'] },
    soup: { good: ['The soup was acceptable. My sister has been told I made it.', 'I had two bowls. Do not read anything into it.'], bad: ['To those asking about the burning smell: yes. Since Tuesday.', 'The ceiling is pink. The ceiling was not pink.'], refused: ['We had sandwiches.'] },
    razor: { good: ['My husband looks ten years younger. Please put it back.', 'He keeps touching his own face. We are late because of it.'], bad: ['The wedding photographer is charging extra per tissue.', 'He was asked if he had fallen through something.'], refused: ['I did the left side myself. Do not look at the left side.'] },
    iron: { good: ['The shirt is excellent. There were also trousers.', 'I was the best-dressed man at the tram stop. Nobody said so.'], bad: ['My shirt now has a window. The flat already had windows.', 'I am told it is a \u201cstatement\u201d. The statement is an iron.', 'The shirt went in with six creases. It has come back with a family.'], refused: ['I attended the christening in my coat. It was thirty degrees. I kept it buttoned.'] },
    pram: { good: ['Baby asleep. Whoever is drilling on six, I know your car.', 'We slept four hours. My wife and I have been reintroduced.'], bad: ['It is 3:40 a.m. Since I am up: the bins are a disgrace.', 'She can be heard from the bus stop. People have moved the bus stop.'], refused: ['No, no. I will rock it. I have only been awake since March.'] },
    dog: { good: ['The dog is tired for the first time since 2019. Do not ring the bell.', 'He slept through the postman. The postman is upset.'], bad: ['FREE TO COLLECT: sofa, some.', 'We sit on the floor now. He has the rug picked out.'], refused: ['He is taking the rope door to door. Discuss it with him.'] },
    painter: { good: ['The exhibition is on the landing. Attendance has been noted.', 'It sold. We are all being very careful what we say.'], refused: ['She has framed the blank one.'] },
    burglar: { bad: ['My safe is now very easy to open. He left a note.', 'To whoever helped the man with the bag: the police are in my kitchen. He took the toaster.'], refused: ['Someone closed a blind on my colleague mid-sentence. Very unprofessional.', 'A man with a bag left our building looking hurt. Good.'], good: [] },
    safe: { good: ['It was full of chocolate. My doctor is not to be told.', 'Forty years and the combination was my birthday.'], bad: ['Nobody came. I have rung the man with the bag.'], refused: ['It was my safe. That was my face on the wall. I pulled my own blind too.'] }
  };
})(window.MH);
