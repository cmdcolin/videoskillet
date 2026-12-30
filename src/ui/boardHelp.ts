// What `window.vfBoard.help()` answers, and what the desktop app's MCP server
// says about the same verbs. Each line here is one an agent acts on.
export const BOARD_HELP = `window.vfBoard plays videoskillet. Every verb returns plain JSON, and a verb that changes the patch returns \`problems\`: a sentence for each thing it could not do, naming the nearest valid choice.
- find('tape tear') searches the controls and presets by plain words and returns each control's key, range, value and what it waits for, and each preset's link.
- state() is the whole patch now: preset, sources, every control off stock, every routing running, the sound, and the link that rebuilds it.
- set({ tbStickNs: 4000, noiseIre: 6 }) moves some controls and leaves the rest.
- route({ tbStickNs: { source: 'hit', depth: 0.5 } }) drives a control, and { tbStickNs: null } pulls it. Depth is a share of the slider from 0 to 1. Sources: sine, triangle, walk, smooth, hold and lorenz run at rateHz; hit follows each kick, level the loudness and climb the build-up; trig, pull and ring wait for vf.fireMod(); turn at depth 1 takes a hue round and round.
- sound('video') plays the clip's sound and lets hit, level and climb follow it; sound('off') stops it. A person picks a microphone or a file.
- await measure(3) watches the picture for 3 seconds and says whether it is black, grey, still or moving, and how many of the kicks moved it. It waits for the last change to reach the picture first. Give a beat at least 4 seconds.
- apply('#preset=vhs&set=noiseIre:9&mod=tbStickNs:hit:1:0.5&vurl=https://…') lands a whole patch from a link. What it does not name goes back to stock, and the sources stay.
- await arrive('#preset=wornTape&vurl=https://…', 'roll') lands a patch as apply does, and hides the cut in a fault: tracking, roll, collapse, shuttle or dub. The picture stays broken until the clip has loaded. arrive(link, 'morph', 4) slides the controls there over 4 seconds instead.
- undo() takes back the last set, route, apply or arrive. A source it put on stays.
- read() is the patch as text, demos() lists the gallery's patches with a link each, and controls() lists every control's range.
A picture worth keeping has damage in its signal path, such as tape, sync or RF faults. Look at a full-size frame before calling it done: measure() cannot tell good from bad.`
