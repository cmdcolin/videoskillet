// --run script: open the picture window and report which path it took and how
// the engine is doing.
const sleep = ms => new Promise(r => setTimeout(r, ms))
module.exports = async ({ win, showPicture }) => {
  const { screen } = require('electron')
  const js = s => win.webContents.executeJavaScript(s, true)
  // Wait for the engine, which can take several seconds to come up.
  for (let i = 0; i < 60; i++) {
    if (await js('window.vf !== undefined')) break
    await sleep(500)
  }
  await sleep(3000)
  const fps = () =>
    js(
      `new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(+(n / 3).toFixed(1)) }; requestAnimationFrame(f) })`,
    )
  console.log(
    '[pic] before',
    await fps(),
    JSON.stringify(await js('window.vf.renderHealth()')),
  )
  showPicture(screen.getPrimaryDisplay().id)
  await sleep(4000)
  console.log(
    '[pic] open',
    await fps(),
    JSON.stringify(await js('window.vf.renderHealth()')),
  )
  await js(
    `(() => { const w = window.open('', 'vs-output'); return w.document.querySelector('canvas').width + 'x' + w.document.querySelector('canvas').height })()`,
  ).then(s => console.log('[pic] popup canvas', s))
  await sleep(1000)
  const { BrowserWindow } = require('electron')
  let i = 0
  for (const w of BrowserWindow.getAllWindows()) {
    const img = await w.capturePage()
    const f = `${require('os').tmpdir()}/vs-win${i++}.png`
    require('fs').writeFileSync(f, img.resize({ width: 480 }).toPNG())
    console.log('[pic] captured', w.getTitle(), f)
  }
  await sleep(2000)
  console.log(
    '[pic] still',
    await fps(),
    JSON.stringify(await js('window.vf.renderHealth()')),
  )
}
