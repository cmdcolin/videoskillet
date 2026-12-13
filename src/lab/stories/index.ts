import { ChromakeyPanel } from './chromakey'
import { ClickerPanel } from './clicker'
import { DirtymixerPanel } from './dirtymixer'
import { EnhancerPanel } from './enhancer'
import { FeedbackPanel } from './feedback'
import { KickpatchPanel } from './kickpatch'
import { LoosecablePanel } from './loosecable'
import { PinchfontPanel } from './pinchfont'
import { SlantrollPanel } from './slantroll'
import { WarblePanel } from './warble'

import type { Story } from '../story'

export const STORIES: readonly Story[] = [
  {
    id: 'clicker',
    name: 'TV with a remote',
    group: 'Watch TV',
    says: 'Twelve stations of public-domain television from the Internet Archive, with reception ranging from clear to tired tape, UHF ghosts, fringe snow and scrambling. With the sound on, the empty channels hiss, because the sound detector has no carrier and plays the noise that also appears on screen as snow.\n\nEach station transmits from its own tower, so the ears need aiming again on every channel. Off the bearing the signal weakens into snow, and one side gives a positive ghost and the other an inverted one, and a passing plane makes the ghost flutter.\n\nChannel 3 is a VCR on the aerial input, so the ears do nothing there. ADJUST on the remote trims its tracking, and the tape keys pull noise bars through the picture. Channel 6 is a cable guide keyed in by the character generator, so its listings ride the snow. Channels 13 to 16 are scrambled by four different systems, and the decoder box unscrambles only 13. Click its knob on, then turn it to trim the gate.\n\nCars outside throw ignition sparks across the off-air channels, and the lamp beside the set has a triac dimmer that bunches its hash into two bands rolling with the mains hum. CC turns on the line-21 captions the stations send. Whacking the set jolts the yoke and knocks parts loose, which can fix the picture or make it worse.\n\nWhere this differs from a real set: NTSC puts peak carrier at the sync tip, so a real ignition hit reads as a dark speck, and a big one can knock the line lock, but the engine draws them bright. A real cable system would use a single scrambling system.\n\nKeys: digits, arrows for channel and volume, M, C, P, W, and Backspace for the previous channel.',
    reading: [
      {
        title:
          'Television interference: ignition, dimmers and other impulse noise',
        url: 'https://en.wikipedia.org/wiki/Television_interference',
      },
      {
        title: 'Dimmers and the radio interference a triac makes',
        url: 'https://en.wikipedia.org/wiki/Dimmer',
      },
      {
        title: 'Ghosting, including reflections off passing aircraft',
        url: 'https://en.wikipedia.org/wiki/Ghost_(television)',
      },
      {
        title: 'Analog scrambling systems, from Zenith SSAVI to Oak Orion',
        url: 'https://en.wikipedia.org/wiki/Television_encryption',
      },
      {
        title:
          'The VCR repair FAQ on head switching, tracking and still frames',
        url: 'https://www.repairfaq.org/REPAIR/F_vcrfaqa.html',
      },
      {
        title: 'The Prevue Guide and its scrolling listings',
        url: 'https://en.wikipedia.org/wiki/TVGN',
      },
      {
        title: 'Closed captioning on line 21',
        url: 'https://en.wikipedia.org/wiki/Closed_captioning',
      },
    ],
    Panel: ClickerPanel,
    drivesSet: true,
  },
  {
    id: 'feedback',
    name: 'Video feedback',
    group: 'Studio equipment',
    says: 'A vision mixer with its output patched back into its own input, over a cartoon on channel 2. Every frame the mixer adds the frame before it to the live picture, so whatever the loop does to the picture it does again on the next lap, and the result builds up across the screen. The Feedback fader sets how much of the last frame goes back in. At the bottom no frame returns, and the set shows only what arrives on the channel.\n\nEach lap has to come back on the right phase of the colour subcarrier, which flips on every line and every frame. Every patch here has its delay trimmed so the colour returns in step. A lap a quarter turn off would cancel the colour to grey within a few frames.\n\nThe scrambler is an SSAVI head-end that inverts some lines and switches the inversion on and off with its key. The loop is keyed to the shadows, so only the dark parts of the picture take the returning frame, and the inverted lines stack into stripes there. When the key switches off, the picture comes back positive and the stripes fade out of it.\n\nThe colour wire takes the separator\u2019s chroma output, so brightness never goes round and the edges stay as sharp as the source. Two loops adds a camera turned a quarter of a degree on its monitor. The held frame stops the store for 29 frames at a time, so each ghost jumps on the next grab and never smears.',
    Panel: FeedbackPanel,
  },
  {
    id: 'dirtymixer',
    name: 'Dirty video mixer',
    group: 'Studio equipment',
    says: "Two decks clipped straight onto a mixer bus with alligator leads and nothing to lock them together, the way a dirty mixer is wired. Two outputs share one terminator, so each picture arrives at two thirds of its level. The decks free-run, so each has its own sync, and the set follows whichever sync is stronger on a line while the other picture tears and slides across it. \n\nCrossing a lead swaps the signal and ground wires at the clip. The whole waveform turns upside down, sync pulses included, so the picture goes negative and its sync tip becomes a pulse that competes with the other deck's sync. The set can then lock onto the wrong pulse, and the picture jumps.\n\nPull the clip down off its jack and the contact makes and breaks in bands of lines, so bands of snow and wrong-coloured line starts tear through the picture.\n\nDeck B's tape keys run its tape while A plays on. Off play speed the head crosses several tracks on each sweep and the signal fades at every crossing, so bars of snow sweep down the picture. Each strip between two bars came off a different track and starts its lines at a different time, so the set locks to A on some strips and to B on others. A studio mixer's genlock would line the strips up again and leave only the bars.\n\nA pot clipped into a lead divides the signal against the terminator, which takes down the picture, the burst and the sync together, and a hand on the pot makes it crackle. The plot at the right adds the two decks' lines as they would land if the decks were locked, which shows where the sync pulses cancel or stack when one lead is crossed.",
    Panel: DirtymixerPanel,
  },
  {
    id: 'chromakey',
    name: 'Chroma key',
    group: 'Studio equipment',
    says: "A whirling dervish filmed against a green backing on deck B, keyed over Webb's Cosmic Cliffs in the Carina Nebula. The keyer reads each point of B as a hue and a saturation, and wherever the hue falls inside the wedge on the wheel and the colour is strong enough, it cuts B away so the fill shows through. His white robes carry almost no colour, so they stay at any wedge width.\n\nThe spoke is the hue the keyer cuts, and the second handle sets the wedge's width. A warm lamp lights the backing from the left and a cool one from the right, so its green leans towards yellow on one side and cyan on the other. A narrow wedge leaves both sides of the backing on screen.\n\nColour has a quarter of the bandwidth of brightness in the composite signal, so the cut is soft across the picture and sharp down it. Inverted, the keyer cuts the dervish and keeps the backing. The additive keyer measures how much backing each point holds and swaps in that much fill, so the skirt's soft edges blend in and the side of the backing furthest from the key hue stays as a veil.\n\nThe fill can also be a flat matte or the mixer's frame store. On strobe the store records the keyer's output every sixth frame and holds it, so frozen copies of him stack up and slowly fade. Rainbow turns each recording 30 degrees round the colour wheel, so the copies and the nebula change colour at every recording. Freeze holds one frame.\n\nThe key path and the picture path differ in length, and a late key cuts the hole beside him, so one edge keeps a strip of green and the other loses a strip of robe.",
    Panel: ChromakeyPanel,
  },
  {
    id: 'kickpatch',
    name: 'Sound patched into the picture',
    group: 'Studio equipment',
    says: 'A drum loop on a patch cable, plugged into one part of the video chain at a time, over a cartoon on channel 2. The picture holds between kicks and takes the hit on each one. Pause the loop and the picture is clean.\n\nTwo of the patches carry the waveform itself. Into the deflection and the tint oscillator, the set draws one audio sample per scan line, so a kick shows as a bend down the picture and a band of turned colour. Into the video input, the audio adds to the signal, so it reaches the sync tips and the burst as well as the picture.\n\nThe other two use an envelope follower, a circuit that turns loudness into a control voltage. The voltage jumps on each kick and decays with it. On the scrambler it sets how much sync is suppressed, and on the colour loop it sets how much of the last frame returns.\n\nThe browser synthesizes the Techno and Breakbeat loops, and Bass hit plays one kick.',
    Panel: KickpatchPanel,
  },
  {
    id: 'pinchfont',
    name: 'Character generator faults',
    group: 'Studio equipment',
    says: 'The character generator that keys the lower third, drawn as the app draws it. A counter walks the page memory that holds the words, the character codes address a 2 KiB font ROM, and the ROM hands one row of dots at a time to a shift register and on to the keyer. Holding a page line reads characters from the wrong cells, so the words repeat and walk, and the generator here starts with page line A1 held high.\n\nHolding a low address line puts a seam through every letter, and a high one swaps in another part of the font. A data line held high or low stripes one dot column down every character, and crossing two address lines shuffles the rows inside each letter. The text is keyed in at the station, so the same ghost and bloom appear on it as on the cartoon under it.',
    Panel: PinchfontPanel,
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    group: 'Between the station and the TV',
    says: 'A cartoon through a video enhancer with jumpers soldered across it, patched in between the deck and the set. The enhancer sharpens with a resonator tuned to the fine detail and mixes its ringing back into the picture. Each bend below is one jumper, and the Fault fader runs from the stock box at the bottom to the full bend at the top, so the bent picture sits next to the clean one.\n\nThe ringing bars come from the regeneration rail, the black tears from the stabilizer\u2019s slice level and the snapping loop from the feedback rail.',
    Panel: EnhancerPanel,
  },
  {
    id: 'loosecable',
    name: 'Loose cable',
    group: 'Between the station and the TV',
    says: 'A cartoon arrives over a lead whose plug is half out of the jack. Pick the lead above the drawing.\n\nThe S-video lead is plugged into a composite jack with its luma pin half out of its springs. The set receives mostly the chroma wire, with colour and burst at full strength over a picture and sync scaled down by the contact that is left. The colour glows over a dark picture, and the set holds lock until a saturated patch pulls it away. Seat the luma pin and the picture comes back.\n\nPull the chroma pin instead and the colour fades until the picture is black and white. A lead wired as the mirror image of its plug puts the luma through the capacitor the adapter keeps for the chroma wire, which passes only the edges and turns the sync into a spike at each end of the pulse.\n\nThe RCA plug hangs on its own weight, so bands of lines lose contact and come back, a different set every frame. With the centre pin breaking, each band loses the signal and the sync with it, and goes black. Press the shield instead and the ground lifts, so mains hum appears on a band of lines while the picture and its sync hold. Push the plug home and the picture settles.',
    Panel: LoosecablePanel,
  },
  {
    id: 'slantroll',
    name: 'Rolling and tearing picture',
    group: 'Inside the TV',
    says: 'A cartoon on channel 2, on a set with both hold controls turned low and both oscillators detuned past the range the holds can pull in, so the picture tears and rolls. The receiver draws the picture with two oscillators, one for the lines and one for the fields, and the sync pulses in the broadcast pull each one into step. The hold sets how hard they can pull, which is the shaded range on each rail. Tune the line oscillator inside it and the picture only shifts sideways.\n\nTune it past the edge and every line starts further along than the one above, so the picture shears into slanting bars. The field oscillator works the same way down the screen. Past the edge of its range the picture rolls, faster the further you go, with the black blanking bar passing through it.',
    Panel: SlantrollPanel,
  },
  {
    id: 'warble',
    name: 'Picture warbling with the sound',
    group: 'Inside the TV',
    says: 'Cheap sets ran the sound amplifier and the scan circuits off one unregulated supply. A bass hit is the loudest thing in most music, and the amplifier draws a gulp of current to push the speaker cone out for it, so the supply voltage dips on every kick drum.\n\nThe dip reaches the scan in two ways. The horizontal output stage sees the ripple line by line, so the picture bends with the waveform of the kick itself. The high-voltage supply sags, so the picture swells and springs back. Between kicks the supply recovers and the picture holds.\n\nThe same supply sags on a bright scene, because the tube draws more beam current to light it, so the picture bulges and bends wherever it is bright.\n\nThe volume knob sets how much current the amplifier draws, so turning it down makes the picture move less. A regulated supply holds its voltage whatever the amplifier draws, so the picture stays still at any volume and on any scene, and better sets had one for this reason.\n\nThe browser synthesizes the Techno and Breakbeat loops. Techno puts a kick drum on every beat with quiet hi-hats between, and Breakbeat scatters its kicks between snares. The hats and snares are too quiet to draw much current, so the picture moves on the kicks and holds between them.',
    reading: [
      {
        title: 'Voltage regulators and why a supply needs one',
        url: 'https://en.wikipedia.org/wiki/Voltage_regulator',
      },
      {
        title: 'Sam’s television repair FAQ',
        url: 'https://www.repairfaq.org/sam/tvfaq.htm',
      },
    ],
    Panel: WarblePanel,
  },
]
