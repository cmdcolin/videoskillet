# Using a MIDI controller

A MIDI controller lets you move several controls at once with both hands and
without looking at the panel.

## Requirements

Any USB controller that sends **CC messages** (Control Change, the standard way
a knob reports its position): a MIDI Fighter Twister, a nanoKONTROL, a Launch
Control, the knob row on a keyboard. Plug it in before or after loading the
page. You also need **Web MIDI**, which means Chrome or Edge.

## Connecting

Open the ☰ menu at the top of the panel and press **midi** (or `ctrl+k` →
"midi"), click **connect a controller**, and allow the browser prompt. You
connect once and the app reconnects on later visits.

The MIDI setup takes the panel's place until you press **close** or `Esc`. It
has its own control picker, so you can bind from there.

A **midi** button then stays at the top of the panel. It lights green once
connected, and shows **3 waiting** in amber when knobs are waiting to pick up
their control's value (see [Soft takeover](#soft-takeover)). **n/a** means no
Web MIDI in this browser, and **refused** means the browser denied access.

## Binding one knob

Pick a control in the MIDI setup and click **⚟ knob**, or use the **⚟** in a
slider's **⋮** menu. Click it and wiggle the knob, and the button reads **CC7**;
`Esc` cancels. **×** in the MIDI setup unbinds, and clicking **CC7** re-learns,
so a control can move to another knob without unbinding first.

A CC drives one control at a time. Binding a knob that was already driving
something moves it to the new control.

## The motion amount, the stab rate and preset weights

The **amount** fader in the Modulation section scales every modulation routing
at once and has the same **⚟** button. So does the stab gate's **stabs** row: a
knob on it sweeps the rate from 0, which is off, to 12 a second.

Every preset is a fader too. Choose one in the preset picker, click **⚟ preset
mix** and move a knob, and that knob moves everything the preset touches. Preset
weights bound to different knobs layer on top of one another.

The motion amount, the stab rate and a preset weight do no soft takeover, and
all three take effect on the first message. A weight also resets once anything
else moves the board, so the next turn starts a fresh mix from what is on
screen.

## Pads and keys

A gesture goes on a pad or a key: pick one in the gesture picker, click **⚟
pad**, hit the pad. The picker lists the modulation bay's one-shot envelopes,
all at once or a slot at a time; the source cue and the jump back to it that `i`
and `o` do from the keyboard; and the transitions. The app passes velocity
through, so a soft hit gives a small envelope. Pads do no soft takeover, since
there is no value to catch up to.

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

There are more controls than most controllers have knobs, so some stay
mouse-only.

## Soft takeover

A knob that does nothing when you turn it has not caught its control yet: a knob
at 3 o'clock cannot report that the value is at 10 o'clock, so it stays inert
until you sweep it **through** the current value. An **amber mark** on the track
shows where the knob is waiting, and the MIDI setup lists its name in amber.

Knobs lose their catch whenever a value is set from elsewhere: loading a preset,
recalling a save, undoing, randomising.

A CC is 7 bits, so a knob has 128 positions. On a coarse-stepped slider several
of them land on the same value, and the reading moves in jumps.

## Locking a rate to the beat

The tempo comes from **MIDI clock** if anything is sending it (the MIDI setup
shows **♩ 128.0**), otherwise from the top of the **MODULATION** box on the
signal-path map, where you type it or **tap** four times. Clock takes precedence
while it runs, and the hand-set number applies again once it stops. Asking for a
lock with no tempo sets one at 120 BPM. The app counts clock ticks, ignores
start and continue, and sends no clock.

**sweep**, **line offset**, **blanking strobe** and any modulation slot's rate
each carry a **♩** in their **⋮** menu, cycling 1/1 → 1/16 → off. A lock sets
the Hz you dialled in aside and gives it back when you unlock. A division that
works out higher than the control's range is clamped to the top of it: a slot's
rate stops at 10 Hz, which 1/16 reaches at 150 BPM.

## Storage

Knob bindings, pad bindings, the hand-set tempo and the clock locks are saved in
this browser. They are **not** in presets, saved presets or the URL, and there
is no way to export a mapping. A modulation slot's clock lock is the exception:
the link stores it.

## Limitations

- **CC and notes only**: pitch bend, program change and aftertouch do nothing,
  and a note is an on/off with a velocity.
- **Absolute knobs only**: endless encoders in relative mode will jump around.
- **No LED feedback**: nothing is sent back to the device.
- **No device picker**: everything plugged in drives the app at once.
- **No per-knob range, invert or curve.**
