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

**The source line**, at the top of the sidebar, has one row for each deck: A,
and B, which mixes in a second picture. Each row offers pattern, file, camera,
archive and more, and the lit choice names what is playing. Press pattern again
for the next test pattern, or archive again for another clip. Press the B tag to
turn B on or off. To play your own video, drop it on the window, or paste its
address. Hold Shift while dropping to send it to B.

**Presets**, below the source line, is a shortlist of whole presets: click one
and every control it names moves at once.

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
not in the link.

## Where next

- [Features](FEATURES.md): a tour of everything it can break
- [Effects](EFFECTS.md): every control
- [MIDI](MIDI.md): setting up a controller
- [CLI](CLI.md): getting a picture onto a file, running locally
- [Agentic AI usage](AI-USAGE.md): letting Claude Code drive the app
- [FAQ](FAQ.md): how it works, what runs it, how to bring a recording into a
  video editor
