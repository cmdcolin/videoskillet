# Getting started

videoskillet simulates the analog video signal in WebGPU shaders, so it needs a
browser with WebGPU. [The FAQ](FAQ.md#what-does-it-need-to-run) lists which
ones, phones and tablets included.

Visit https://videoskillet.com/app/

## The window

![The videoskillet window with five labels: the picture on the left, and down the right-hand panel the menu, the source line, the presets and the signal path map](img/overview.jpg)

**The picture** is on the left. Shift-drag a box across it to zoom in,
double-click to pull back. **The ☰ menu**, top right, holds stills, recording,
fullscreen and settings.

**The source line**, at the top of the sidebar, names what each deck is playing:
A on the left, and B, which mixes in a second picture, on the right. Click
either name for the list of sources; B's list also turns B off. The fader
between them sets how much of B you see, and the **mix** menu underneath sets
how the two combine: an unlocked sum, a dissolve, a wipe (click it again for the
next shape), a key or an inset. To play your own video, click A and pick _video
or photo file_ at the top of the list, drop the file on the window, or paste the
address of a video file, such as one ending in .mp4 or .webm. Hold Shift while
dropping to send it to B.

**The row under the name** acts on the whole board. **randomize** mixes a few
presets together, and **undo** takes back that or anything else. The **board**
menu holds gentler ways to randomize, how long a change takes to arrive
(**morph**), saved presets, sharing and reset.

**Presets**, below the source line, is a shortlist of whole presets: click one
and every control it names moves at once. The two icons beside the heading show
them as pictures or as names. Hold **compare** to see the clean picture.

**Signal path**, below the presets, is the map of the chain and the main thing
to click. Each box is a stage. Click one and its controls open underneath.

## Three presets to try

|                                                                                          |                                                                                           |                                                                            |
| :--------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------: | :------------------------------------------------------------------------: |
| ![Reversed polarity: every hue complementary, the raster sheared](img/look-negative.jpg) | ![The video synth keyed against itself: hard bands of saturated colour](img/look-key.jpg) | ![A mixer loop past unity, building coloured structure](img/look-loop.jpg) |

- **negative** flips polarity on the composite line, and sync goes with it.
- **key sweep** runs the video synth through the chroma keyer.
- **mixer loop** patches the composite into itself past unity, so the loop's
  output builds on itself.

## Sharing a board

The address bar holds every control, so the page's URL is always a link to the
board on screen, and whoever opens it gets the same board. `ctrl+k` → "share
this board" gives a shorter link to send. A clip opened from your own disk is
not in the link. To pass one on, open the **board** menu, press **share** and
record a video or save a still.

## Where next

- [Features](FEATURES.md): a tour of everything it can break
- [Effects](EFFECTS.md): every control
- [MIDI](MIDI.md): setting up a controller
- [CLI](CLI.md): getting a picture onto a file, running locally
- [Agentic AI usage](AI-USAGE.md): letting Claude Code drive the app
- [FAQ](FAQ.md): how it works, what runs it, how to bring a recording into a
  video editor
