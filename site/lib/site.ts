// Where the site is served from, for the canonical link every page carries.
export const ORIGIN = 'https://videoskillet.com/'

// What the shared site components say about this product: its name, where its
// pages are, and the links the bar and the footer carry.
export const SITE = {
  name: 'videoskillet',
  home: '/',
  icon: '/favicon.svg',
  app: '/app/',
  nav: [
    ['/gallery/', 'Gallery'],
    ['/lab/', 'Lab'],
    ['/guide/', 'User guide'],
    ['/blog/', 'Blog'],
    ['/about/', 'About'],
  ],
  footer: [
    ['/app/', 'Video workstation'],
    ['/cam/', 'Mobile camera'],
    ['/lab/', 'Lab experiments'],
    ['/gallery/', 'Gallery'],
    ['/guide/', 'User guide'],
    ['/blog/', 'Blog'],
    ['/about/', 'About'],
    ['https://github.com/cmdcolin/videoskillet', 'GitHub ↗'],
    ['/privacy/', 'Privacy'],
    ['https://cmdcolin.github.io/bender/', "videoskillet's sibling: bender ↗"],
  ],
} as const
