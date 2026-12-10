import { describe, expect, it } from 'vitest'

import {
  OSD_CUE,
  OSD_PAUSE,
  OSD_PLAY,
  OSD_REV,
  OSD_SLOW,
  OSD_TRACKING,
  OsdState,
  osdLabel,
} from './osdstate'

describe('osdLabel', () => {
  it('names the transport state', () => {
    expect(osdLabel(1)).toBe(OSD_PLAY)
    expect(osdLabel(0)).toBe(OSD_PAUSE)
    expect(osdLabel(0.5)).toBe(OSD_SLOW)
    expect(osdLabel(8)).toBe(OSD_CUE)
    expect(osdLabel(-2)).toBe(OSD_REV)
  })
})

describe('OsdState', () => {
  it('stays down while the display is off', () => {
    const osd = new OsdState()
    expect(
      osd.step(
        {
          on: false,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        0,
      ).visible,
    ).toBe(false)
    expect(
      osd.step(
        {
          on: false,
          shuttleX: 0,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        100,
      ).visible,
    ).toBe(false)
  })

  it('shows PLAY when switched on, and holds it for the hold time', () => {
    const osd = new OsdState()
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        1000,
      ),
    ).toMatchObject({
      label: OSD_PLAY,
      visible: true,
    })
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        4900,
      ).visible,
    ).toBe(true)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5000,
      ).visible,
    ).toBe(false)
  })

  it('restarts the hold when the transport returns to play', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5000,
      ).visible,
    ).toBe(false)
    osd.step(
      {
        on: true,
        shuttleX: 0,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      6000,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        7000,
      ).visible,
    ).toBe(true)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        10999,
      ).visible,
    ).toBe(true)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        11000,
      ).visible,
    ).toBe(false)
  })

  it('keeps pause, slow and search up for as long as the deck is in them', () => {
    const osd = new OsdState()
    for (const speed of [0, 0.5, 8, -2]) {
      expect(
        osd.step(
          {
            on: true,
            shuttleX: speed,
            trackPos: 0.85,
            turned: false,
            holdS: 4,
            muteS: 0,
          },
          0,
        ).visible,
      ).toBe(true)
      expect(
        osd.step(
          {
            on: true,
            shuttleX: speed,
            trackPos: 0.85,
            turned: false,
            holdS: 4,
            muteS: 0,
          },
          60_000,
        ).visible,
      ).toBe(true)
    }
  })

  it('shows again when the display is switched off and on', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    osd.step(
      {
        on: false,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      5000,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        6000,
      ).visible,
    ).toBe(true)
  })

  it('shows the blue background for the mute time and no longer', () => {
    const osd = new OsdState()
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 1.5,
        },
        0,
      ).muted,
    ).toBe(true)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 1.5,
        },
        1400,
      ).muted,
    ).toBe(true)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 1.5,
        },
        1500,
      ).muted,
    ).toBe(false)
  })

  it('never mutes outside the hold, whatever the mute time', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 2,
        muteS: 10,
      },
      0,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 2,
          muteS: 10,
        },
        2000,
      ),
    ).toMatchObject({
      visible: false,
      muted: false,
    })
  })

  it('does not mute with a mute time of 0', () => {
    const osd = new OsdState()
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        0,
      ).muted,
    ).toBe(false)
  })

  it('reports the frame the display is switched on, and no other', () => {
    const osd = new OsdState()
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        0,
      ).engaged,
    ).toBe(true)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        16,
      ).engaged,
    ).toBe(false)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 8,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        32,
      ).engaged,
    ).toBe(false)
    osd.step(
      {
        on: false,
        shuttleX: 8,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      48,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 8,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        64,
      ).engaged,
    ).toBe(true)
  })

  it('does not show a speed change made while the display was off until it is switched on', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: false,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    osd.step(
      {
        on: false,
        shuttleX: 8,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      100,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 8,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        200,
      ),
    ).toMatchObject({
      label: OSD_CUE,
      visible: true,
    })
  })

  it('puts up the tracking bar when the tracking control turns, for the hold', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5000,
      ).visible,
    ).toBe(false)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.5,
          turned: true,
          holdS: 4,
          muteS: 0,
        },
        6000,
      ),
    ).toMatchObject({
      label: OSD_TRACKING,
      bar: 4,
      visible: true,
    })
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.5,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        9999,
      ).label,
    ).toBe(OSD_TRACKING)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.5,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        10000,
      ).visible,
    ).toBe(false)
  })

  it('goes back to the transport word when the tracking bar comes down', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 0,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    osd.step(
      {
        on: true,
        shuttleX: 0,
        trackPos: 0.2,
        turned: true,
        holdS: 4,
        muteS: 0,
      },
      100,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 0,
          trackPos: 0.2,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5000,
      ),
    ).toMatchObject({
      label: OSD_PAUSE,
      visible: true,
    })
  })

  it('shows PLAY, not the tracking bar, on the frame the display is switched on', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: false,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.3,
          turned: true,
          holdS: 4,
          muteS: 0,
        },
        100,
      ).label,
    ).toBe(OSD_PLAY)
  })

  it('ignores the tracking control while the display is off', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    osd.step(
      {
        on: false,
        shuttleX: 1,
        trackPos: 0.3,
        turned: true,
        holdS: 4,
        muteS: 0,
      },
      5000,
    )
    osd.step(
      {
        on: false,
        shuttleX: 1,
        trackPos: 0.4,
        turned: true,
        holdS: 4,
        muteS: 0,
      },
      5100,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.4,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5200,
      ).label,
    ).toBe(OSD_PLAY)
  })

  it('counts tape with the transport: on in play, faster in search, back in review, held in pause', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    for (let t = 50; t <= 2000; t += 50)
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        t,
      )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 0,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        2000,
      ).counterS,
    ).toBeCloseTo(2)
    for (let t = 2050; t <= 3000; t += 50)
      osd.step(
        {
          on: true,
          shuttleX: 0,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        t,
      )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 3,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        3000,
      ).counterS,
    ).toBeCloseTo(2)
    for (let t = 3050; t <= 4000; t += 50)
      osd.step(
        {
          on: true,
          shuttleX: 3,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        t,
      )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: -2,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        4000,
      ).counterS,
    ).toBeCloseTo(5)
    for (let t = 4050; t <= 7000; t += 50)
      osd.step(
        {
          on: true,
          shuttleX: -2,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        t,
      )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: -2,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        7000,
      ).counterS,
    ).toBeCloseTo(-1)
  })

  it('does not wind on by the time a sleeping tab was away', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        60_000,
      ).counterS,
    ).toBeCloseTo(0.1)
  })

  it('leaves the band moving under a glide, a preset or a routing alone', () => {
    const osd = new OsdState()
    osd.step(
      {
        on: true,
        shuttleX: 1,
        trackPos: 0.85,
        turned: false,
        holdS: 4,
        muteS: 0,
      },
      0,
    )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.3,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5000,
      ),
    ).toMatchObject({
      visible: false,
    })
  })

  it('reads zero on the counter when the display comes on', () => {
    const osd = new OsdState()
    for (let t = 0; t <= 5000; t += 50)
      osd.step(
        {
          on: false,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        t,
      )
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5050,
      ).counterS,
    ).toBe(0)
    expect(
      osd.step(
        {
          on: true,
          shuttleX: 1,
          trackPos: 0.85,
          turned: false,
          holdS: 4,
          muteS: 0,
        },
        5100,
      ).counterS,
    ).toBeCloseTo(0.05)
  })
})
