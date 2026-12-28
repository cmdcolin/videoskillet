// Every image and clip the guide pages embed, declared rather than taken by
// hand. `node scripts/docshots.mjs [name...]` renders them; see that file for
// the vocabulary (targets, actions, callouts).
//
// A spec is a URL plus the smallest set of actions that puts the app in the
// state being documented. Prefer URL params and seeded storage over clicking:
// a param is checked by the app's own parser, a click sequence is not.

// The bundled photo, which every shot uses so they read as one session.
const CAT = { src: 'cat' }

// The look every UI shot sits on. Not the landing state: those shots are of the
// panel, but their "open this in the app" link should still land somewhere
// worth being, and the off-stock lamps and counts only mean something once
// something is off stock. Fixed here rather than borrowed from a gallery roll,
// so re-rolling the gallery doesn't quietly restyle every UI figure — and kept
// off the polarity controls, because a UI shot wants the picture beside it
// legible as a picture.
const WILD = {
  ...CAT,
  set:
    'demodMHz:0.5,lumaMHz:2.8,lumaPeak:0.8,noiseIre:4,agc:0.19,' +
    'ghostDelayUs:1.15,ghostGain:0.08,colorUnderMix:1,underJitterDeg:4,' +
    'dropoutRate:6,headSwitchNoise:0.4,headSwitchShiftUs:0.8,tbJitterNs:190,' +
    'tbWowNs:300,hvSagUs:2.7,hvRing:0.61,phosphor:0.19',
}

// The whole app in frame, with a red box round the thing being described. A
// tight crop of one panel section reads as a screenshot of some other program:
// it drops where the section sits, what it is doing to the picture, and how far
// down the panel you have to go to find it. The box is drawn from the live
// element (see `annotate` in docshots.mjs), so it cannot drift off its target.
//
// Height is per shot: a section that opens tall wants a taller window rather
// than a panel scrolled halfway down.
const WINDOW = { format: 'jpeg', width: 1320, height: 900 }
const boxed = (target, spec) => ({
  ...WINDOW,
  params: WILD,
  ...spec,
  annotations: [{ target, box: true }, ...(spec?.annotations ?? [])],
})

// The chain map at the head of the sidebar — the figure itself in one shot, a
// callout target in others.
const MAP = { selector: 'svg[aria-label="signal chain"]' }

export const SPECS = [
  {
    name: 'overview',
    params: { ...WILD, src: 'portrait' },
    format: 'jpeg',
    width: 1360,
    height: 860,
    // Labelled rather than numbered: a badge sends the reader to a legend and
    // back to find out what it sat on, and the legend then reads as a key
    // rather than as prose. Each pill hangs off the left edge of the thing it
    // names, in the picture rather than in the 360px panel.
    annotations: [
      { target: 'canvas', text: 'the picture', at: 'tl', dx: 40, dy: 40 },
      {
        target: { text: 'randomize' },
        text: 'actions',
        at: 'tl',
        dx: -100,
        dy: 6,
      },
      {
        target: { section: 'Presets' },
        text: 'presets',
        at: 'tl',
        dx: -100,
        dy: 14,
      },
      {
        target: { selector: 'button[aria-label="source A"]' },
        text: 'sources',
        at: 'tl',
        dx: -100,
        dy: 20,
      },
      {
        target: MAP,
        text: 'signal path — click a stage',
        at: 'tl',
        dx: -262,
        dy: 16,
      },
    ],
  },
  // The map is a 304x34 row in a 360px panel, so the box is most of what tells
  // you where to look for it.
  boxed(MAP, { name: 'chain' }),
  // The same map cropped out of the panel instead of boxed inside a window —
  // the inset in the README's figure (`callout.mjs` composes the two), where
  // the job is not "here is where it sits" but "this is what you reach for". At
  // that size the boxes are readable, and the header line comes with the crop,
  // so "Signal path" and its three buttons caption it without a caption.
  {
    ...WINDOW,
    format: 'png',
    name: 'signal-path',
    params: WILD,
    crop: { union: [{ selector: 'div[class*="pathHead"]' }, MAP], pad: 14 },
  },
]
