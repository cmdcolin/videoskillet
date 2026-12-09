// @vitest-environment jsdom
import { expect, test } from 'vitest'

const IDS = [
  'home',
  'signIn',
  'acct',
  'acctBtn',
  'acctMenu',
  'acctName',
  'avatar',
  'signOut',
  'why',
  'whySignIn',
  'whyTrouble',
  'whyClose',
]

const borrowed = (host: string) =>
  document.querySelectorAll(`${host} .links, ${host} a.demo`).length

test('the signed-in home borrows all of the gallery and hands it back', async () => {
  document.body.innerHTML = `
    ${IDS.map(id => `<div id="${id}"></div>`).join('')}
    <dialog id="whyCard"></dialog>
    <div id="landing">
      <section>
        <div id="galleryHost">
          <p class="links"></p>
          <ul class="grid"><li><a class="demo"></a></li></ul>
        </div>
      </section>
    </div>`
  HTMLDialogElement.prototype.close = () => {}
  const { showHome, showLanding } = await import('../scripts/home')

  showHome({ uid: 'u', name: 'Ann', photo: null }, { profiles: [], recent: [] })
  expect(borrowed('#home')).toBe(2)

  showLanding()
  expect(borrowed('#galleryHost')).toBe(2)
})
