# Using a MIDI controller

Any USB controller that sends **CC messages** works: a MIDI Fighter Twister, a
nanoKONTROL, a Launch Control, the knob row on a keyboard. You also need Web
MIDI, which means Chrome or Edge.

## Connecting

Open the ☰ menu and press **midi**, click **connect a controller**, and allow
the browser prompt. The app reconnects on later visits.

A **midi** button then stays at the top of the panel. It lights green once
connected, and shows **3 waiting** in amber when knobs are waiting to pick up
their control's value (see [Soft takeover](#soft-takeover)). **n/a** means no
Web MIDI in this browser, and **refused** means the browser denied access.

## Binding one knob

Open a slider's **⋮** menu, click **⚟** and wiggle the knob. The button then
reads **CC7**; click it again to move the control to another knob, or `Esc` to
cancel. The MIDI setup has the same button for every control, and **×** there
unbinds.

A CC drives one control at a time. Binding a knob that was already driving
something moves it to the new control.

Three other things take a knob, and none of them does soft takeover:

- **amount**, in the Modulation section, scales every moving control at once.
- **stabs**, in the same section, goes from 0, which is off, to 12 a second.
- **⚟ preset mix**, in the MIDI setup, fades in whichever preset you picked.
  Presets on different knobs layer on top of one another. A preset's weight
  resets once anything else moves the board.

## Pads and keys

Pick a gesture in the MIDI setup, click **⚟ pad** and hit the pad. The gestures
are the one-shot envelopes, the source cue and the jump back to it, and the
transitions. A soft hit gives a small envelope.

A pad bound to a transition holds the fault while it is down and heals it on the
note off, the same as a held fault key. A pad that sends its note off at once
plays the whole fault.

**With nothing bound, any note fires the whole bay.** Bind one pad and notes
then fire only what the list shows.

## Mapping the whole device

**auto-map** and **learn in order** each **wipe every knob binding** first, with
no confirmation. Pads are left alone, and **clear all bindings** takes both.

- **auto-map** is for a MIDI Fighter Twister. It assigns the first 64 controls,
  motion amount first and the rest in signal-path order, to CC 0–63 on channel 1
  across all four banks.
- **learn in order** works with anything: sweep your knobs one at a time and
  each takes the next control down the same list. A knob bumped by accident
  takes the next control, and there is no way to step back. **stop learning** or
  `Esc` keeps what you have bound.

## Soft takeover

A knob that does nothing when you turn it has not caught its control yet. Sweep
it **through** the control's current value and it takes over. An **amber mark**
on the track shows where the knob is waiting.

Knobs lose their catch whenever a value is set from elsewhere: loading a preset,
undoing, randomizing.

## Locking a rate to the beat

The tempo comes from **MIDI clock** if anything is sending it, otherwise from
the top of the **MODULATION** box on the signal path map, where you type it or
**tap** four times. The app sends no clock.

**sweep**, **line offset**, **blanking strobe** and the rate of any moving
control each have a **♩** in their **⋮** menu, which cycles 1/1 → 1/16 → off. A
moving control's rate stops at 10 Hz, which 1/16 reaches at 150 BPM.

## Storage

Bindings, the tempo and the clock locks are saved in this browser. They are
**not** in presets or the URL, and there is no way to export them. The clock
lock on a moving control is the exception: the link stores it.

## Limitations

- **CC and notes only**: pitch bend, program change and aftertouch do nothing,
  and a note is an on/off with a velocity.
- **Absolute knobs only**: endless encoders in relative mode will jump around.
- **No LED feedback**: nothing is sent back to the device.
- **No device picker**: everything plugged in drives the app at once.
- **No per-knob range, invert or curve.**
