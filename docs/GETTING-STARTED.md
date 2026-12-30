# Getting started

The quickest way to learn videoskillet is to
[open the app](https://videoskillet.com/app/) and press **randomize** until you
like the picture. **undo** takes back anything, and holding **compare** shows
the clean picture.

[The lab](https://videoskillet.com/lab/) is easier to start with: each page has
one effect and a few large controls.

The rest of this page covers what the screen does not tell you. If the app says
it cannot run, [the FAQ](FAQ.md#what-does-it-need-to-run) lists the browsers
that work.

## Three boards to open

Each picture opens in the app with its settings, so you can take it apart.

|                                                                                                                                                                                                                                                                  |                                                                                                                                                                                                                                                                                   |                                                                                                                                                                                               |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| [![Girl with a Pearl Earring split into strips that curl sideways](../public/demos/pearl.webp)](https://videoskillet.com/app/#set=looseOn:1,loosePull:14,looseAt:0.42,looseUnevenUs:34,chromaGain:1.25,noiseIre:1.5&iurl=https://videoskillet.com/lab/pearl.jpg) | [![A swimwear catalogue cover torn and bent, in wrong colours](../public/demos/spicey.webp)](https://videoskillet.com/app/#preset=videoCipher&set=polarityFlip:1,humMod:0.3&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg) | [![A white disc with rainbow stripes spiralling out of it](../public/demos/rainborb.webp)](https://videoskillet.com/app/?p=zD.GNADE4QCRYQDAJgfANYEAvAlAOQBFNwBAdAFL0AIBCKcvgE&mod=&srcb=none) |
|                                                                                                      **Pearl**: the tape is pulled while the deck plays it                                                                                                       |                                                                                                           **Spicey**: a scrambled satellite channel with no descrambler                                                                                                           |                                                                       **Rainborb**: a camera pointed at its own screen                                                                        |

[The gallery](https://videoskillet.com/gallery/) has more.

## Finding your way around

![The videoskillet window with five labels: the picture on the left, and down the right-hand panel the menu, the source line, the presets and the signal path map](img/overview.jpg)

Click a box on the **signal path** map and its controls open underneath. The
**?** beside a control says what it breaks.

- `ctrl+k` finds any control or preset by name. Type a value after the name,
  such as `noise 12`, to set it.
- Drop a video or photo on the window to play it on source A, or hold Shift
  while dropping to send it to B. Pasting the address of a video file works too.
- Shift-drag a box across the picture to zoom in, and double-click to zoom out.
- Click **wipe** in the mix menu again for the next wipe shape.
- The caret beside **randomize** has gentler ways to roll, and the ways to let
  the patch play by itself.
- **This patch** holds **morph**, which sets how long a change takes to arrive.

## Making it move

Open the **⋮** menu on a slider and pick **add modulation** to make that control
move by itself or follow the sound. [A MIDI controller](MIDI.md) can turn the
controls too.

Pick a sound under **♪ sound**, or drop a song on the picture. The app reads a
song file ahead and hits the picture on every kick. With a microphone or a
shared tab it takes about fifteen seconds to learn the beat.
[The FAQ](FAQ.md#how-do-i-drive-it-with-sound-from-youtube-or-another-tab) shows
how to play sound in from another tab.

## Sharing a patch

The page's address holds every control, so copying it shares the patch on
screen. `ctrl+k` → "share this patch" copies a shorter link. A clip opened from
your own disk is not in the link, so record a video or save a still from **This
patch** → **share** instead.

**render video** in the ☰ menu writes a 60 fps file however slowly the app is
running, and it has no sound.
