# Blog posts

A post is an announcement from the people who made the thing. It says "we made X
to do Y!" and invites the reader to try it. The reader is a person who likes
weird video, and the post should sound like a friend showing off something new.

The clips and the links to try them are the post. Keep the text to an opening of
two or three sentences, a short caption under each clip and the credits: no
history sections, no lists of every control. Lead with one hero at full width
and cut the rest. Of four small clips in a grid, Colin said "we need like one
good hero, not a million little ones".

The scrambler post covers three systems, so it keeps a section and a picture for
each, the decoder box photo, and the 1984 catalogue cover as its hero. Colin
asked for its text to be trimmed because "no one will read it", with left and
right splits for some pictures (`postPair`). An earlier cut to a few lines and
two small clips "looks boring", so keep the pictures when you trim. A clip where
only the colour cycles looks static: give a preset like that a link in the text.
A post Colin has already published keeps its pictures and length unless he asks
for a cut.

This overrides the neutral register in `docs/WRITING.md`, which is for docs and
comments. Posts are not reference pages.

## Voice

- Open with what we made and what it does for you. Name the feature and the
  payoff in the first sentence, for example "We made the keyer cut out
  transparent images, so you can put a fox in a misty forest without a green
  screen!"
- Write "we" for the makers and "you" for the reader. The software is never the
  subject of a paragraph.
- Say what we did to get each look, in the active voice with "we" as the
  subject: "We simulated the channels that old Jerrold and General Instrument
  boxes decoded, by weakening the sync pulses". A look is something we built on
  purpose, so never make the preset, the app or a control the actor, as in "Our
  scrambled channel copies those boxes" or "It makes the line oscillator drift".
  Name the real systems or brands we simulated.
- Use no passive voice, in the history as well: "channels the broadcasters sold
  only to subscribers", not "channels that were sold only to subscribers".
- Use active verbs and ordinary words, and describe what the reader sees. "We
  made the keyer show its own last frame wherever the green screen was" beats
  "The fill is sourced from the prior output".
- Show enthusiasm with specifics. Say what looks good about the result, in words
  you would say aloud.
- Put the link to try it near the top, then explain.
- Say why the picture does what it does, in two to four sentences about the
  physical machine: what the tape, head or TV does, and how that moves the
  picture. Colin asked for this after reading "The picture splits into
  horizontal strips that slide left and right": "but why". Check the reason
  against the shader and `public/llms-full.txt`.
- Where an AI agent can do the setup, give the reader a prompt to paste in place
  of a walk through the controls. Give the steps when they are quick, or when
  only a person can do them, such as picking a tab in Chrome's share window.
- Explain a jargon term in a few words the first time, such as "the burst gate
  samples the wrong part of each line". For a concept many readers won't know,
  such as a colour crystal, a head-end or a PLL, link it to Wikipedia or explain
  it in parentheses the first time it appears, and link a company or system by
  name the first time too.

## Do not write

- A stunt with a punchline. Colin called this opening "very inhuman" and "silly
  sounding": "We yanked the tape inside our simulated video deck while it played
  Girl with a Pearl Earring, and her face came apart in curls!" Say what the
  effect is and what the picture does: "The first is pulled tape, which
  simulates the tape being pulled while the VCR reads it. The picture splits
  into horizontal strips that slide left and right." A post needs no exclamation
  mark.
- Neutral spec sentences, such as "Key source switches the keyer's key input
  from the chroma slice of B to B's alpha channel". Say what you can now do.
- Hype adjectives such as `groundbreaking`, `stunning` and `powerful`, and
  claims we have not made, such as "our best yet". The checklist in
  `docs/WRITING.md` still applies to these.
- Section openers that name the program as the actor, such as "It runs" or "The
  preset models".
- A feeling we do not have. Add "we love" only where it is true.

## Keep

- Figures, captions, alt text, look links and licence credits stay as they are.
- Headings name the subject, in plain words.
- Titles name the feature first, as the published ones do: "Audio-reactive
  glitches", "Keying by alpha", "Scrambled cable and satellite channels". Write
  "Bending the picture with a magnet" for "Hold a magnet to the TV", and
  "Satellite dish glitches" for "Watch space on a mistuned satellite dish".
- Write `videoskillet` in lowercase everywhere, including at the start of a
  title or sentence.
- Dated updates stay at the bottom, and each says what we changed in the same
  voice.
