import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { MemoryBucket } from './reviews.mjs'
import { unzipSync, strFromU8 } from 'fflate'

const offline = process.argv.includes('--offline')
const worker = offline ? null : (await import('../worker-build/server/index.js')).default
const base = 'https://studio.invalid'
const env = { REVIEW_OWNER: 'owner@example.invalid', BUCKET: new MemoryBucket() }
const executablePath =
  process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  timeout: 120000,
})
try {
  const page = await browser.newPage({
    acceptDownloads: true,
    viewport: { width: 1008, height: 630 },
    deviceScaleFactor: Number(process.env.DPR) || (process.env.CAPTURE ? 1 : 0.5),
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', (e) => {
    console.log(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.log(m.text().slice(0, 500))
      errors.push(m.text().slice(0, 300))
    }
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = req.url()
    if (offline) {
      if (url === base + '/')
        return route.fulfill({
          contentType: 'text/html',
          body: readFileSync('offline/Nihal-Shetty.html'),
        })
      errors.push(url)
      return route.abort()
    }
    assert(url.startsWith(base + '/'))
    const response = await worker.fetch(
      new Request(url, {
        method: req.method(),
        headers: {
          ...req.headers(),
          'oai-authenticated-user-id': 'owner-1',
          'oai-authenticated-user-email': env.REVIEW_OWNER,
        },
        body: req.postDataBuffer() || undefined,
      }),
      env,
    )
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    })
  })
  const scene = page.locator('#scene')
  async function state(key, value) {
    try {
      await page.waitForFunction(
        ([k, v]) => document.querySelector('#scene').dataset[k] === v,
        [key, value],
        { timeout: 90000 },
      )
    } catch (e) {
      console.log('Scene state', await scene.evaluate((c) => ({ ...c.dataset })), errors)
      throw e
    }
  }
  async function snap(label) {
    if (process.env.CAPTURE && (!process.env.SHOTS || process.env.SHOTS.split(',').includes(label)))
      await page.screenshot({ path: process.env.CAPTURE + label + '.png', timeout: 120000 })
  }
  const framed = async (name) => {
    await state('framed', name)
    console.log('Framed', name)
  }
  async function click(x, y, view) {
    await page.mouse.click(x, y)
    if (view) {
      assert.equal(
        await scene.getAttribute('data-view'),
        view,
        [x, y, view, await scene.getAttribute('data-view')].join(' '),
      )
      await framed(view)
    }
  }
  const back = async () => {
    await page.keyboard.press('Escape')
    await framed('room')
  }
  if (offline) await page.context().setOffline(true)
  await page.goto(base + '/')
  await page.waitForSelector('html.ready', { state: 'attached' })
  await framed('room')
  await page.waitForSelector('#boot', { state: 'detached' })
  await snap('studio')
  async function checkResume() {
    await click(764, 262)
    await state('app', 'Resume.pdf')
    await page.waitForFunction(
      () =>
        performance.getEntriesByType('resource').some((r) => r.name.includes('resume.webp')) ||
        !!document.querySelector('#studio-assets'),
    )
    const painted = () =>
      page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))),
          ),
      )
    await painted()
    await snap('pdf')
    await click(345, 120)
    await page.mouse.move(470, 315)
    await page.mouse.wheel(0, 211)
    await state('view', 'mac')
    await page.mouse.down()
    await page.mouse.move(399, 221, { steps: 2 })
    await page.mouse.up()
    await page.keyboard.press('End')
    await painted()
    await snap('zoom')
    await state('app', 'Resume.pdf')
    const waiting = page.waitForEvent('download', { timeout: 25000 })
    await click(741, 120)
    const file = await waiting
    assert.equal(file.suggestedFilename(), 'Nihal_A_Shetty_Resume.pdf')
    const original = readFileSync('public/studio/' + file.suggestedFilename())
    assert(original.equals(readFileSync(await file.path())))
    console.log('Verified original PDF download', original.length)
    await click(776, 71)
    await state('app', '')
    await click(348, 537)
    await state('app', 'Resume.pdf')
    await click(818, 71)
    await state('app', '')
  }
  await state('phone', 'off')
  await page.mouse.move(768, 471)
  await page.mouse.down()
  await page.mouse.move(798, 500, { steps: 3 })
  await page.mouse.up()
  await state('view', 'room')
  const moved = (await scene.getAttribute('data-mouse')).split(',').map(Number)
  const cursor = (await scene.getAttribute('data-cursor')).split(',').map(Number)
  assert(moved[0] > 4.1 && moved[1] < -3.39 && cursor[0] > 0.5 && cursor[1] > 0.5)
  await snap('mouse')
  // Move the CRT pointer onto My Work. A short click there opens it in place.
  await page.mouse.move(798, 500)
  await page.mouse.down()
  await page.mouse.move(688, 417, { steps: 3 })
  await page.mouse.up()
  await click(740, 462, 'room')
  await state('app', 'My Work')
  await click(639, 253, 'mac')
  await click(770, 110)
  await state('app', '')
  await back()
  await click(401, 455, 'rider')
  await snap('play')
  // Release the movement key on the exact contact frame, even on a software GPU.
  async function holdUntil(code, attribute, value, jump = false) {
    await page.evaluate(
      ([code, attribute, value, jump]) => {
        const c = document.getElementById('scene')
        const stop = new MutationObserver(() => {
          if (c.dataset[attribute] === value) {
            window.dispatchEvent(new KeyboardEvent('keyup', { code }))
            stop.disconnect()
          }
        })
        stop.observe(c, { attributes: true, attributeFilter: ['data-' + attribute] })
        window.dispatchEvent(new KeyboardEvent('keydown', { code }))
        if (jump) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
        }
      },
      [code, attribute, value, jump],
    )
    await state(attribute, value)
    await state('rider', 'idle')
  }
  await holdUntil('KeyD', 'stars', '1', true)
  await state('floor', 'key')
  assert(await scene.getAttribute('data-foot'))
  await snap('landing')
  await holdUntil('ArrowUp', 'floor', 'monitor')
  await snap('summit')
  await click(967, 41, 'room')
  if (!process.env.RIDER_ONLY) {
    await click(330, 570, 'room')
    await click(251, 142, 'room')
    await click(639, 253, 'mac')
    await snap('crt')
    await checkResume()
    await click(236, 250)
    await state('app', 'About Me')
    await snap('about')
    await click(770, 110)
    await state('app', '')
    await click(764, 120, 'notebook')
    await click(650, 114, 'room')
    await click(639, 253, 'mac')
    await click(246, 118)
    await state('app', 'My Work')
    await click(472, 238)
    await state('app', 'Forge')
    await snap('work')
    await back()
    await click(883, 532, 'notebook')
    await snap('notepad')
    if (!offline) {
      await click(500, 224)
      await page.keyboard.insertText('Test guest')
      await click(500, 310)
      await page.keyboard.insertText('A test review')
      const reply = page.waitForResponse((r) => r.url().endsWith('/api/reviews'), { timeout: 10000 })
      await click(601, 535)
      assert.equal((await reply).status(), 201)
      const saved = env.BUCKET.files.get('private/reviews.xlsx')
      const xml = strFromU8(unzipSync(saved.body)['xl/worksheets/sheet1.xml'])
      assert(xml.includes('A test review') && xml.includes('Test guest'))
    }
    await back()

    for (const [x, y, target] of [
      [381, 226, 'photo1'],
      [455, 239, 'photo2'],
      [625, 73, 'photo3'],
    ]) {
      await click(x, y, target)
      await snap(target)
      await click(500, 320, 'room')
    }
    await click(466, 76, 'room')
    await click(221, 369, 'phone')
    await state('phone', 'on')
    await snap('phone')
    await click(498, 519, 'room')
    await state('phone', 'off')
    await click(842, 352, 'room')
    await state('radio', 'on')
    await click(842, 352, 'room')
    await state('radio', 'off')
    await click(550, 467, 'keys')
    await snap('keyboard')
    await page.keyboard.down('w')
    await snap('pressed')
    await page.keyboard.up('w')
    await back()
    await page.mouse.move(288, 290)
    const small = await scene.getAttribute('data-leaf')
    assert(small)
    await click(288, 290, 'room')
    await page.mouse.move(884, 176)
    const big = await scene.getAttribute('data-leaf')
    assert(big && big !== small)
    await click(884, 176, 'room')
    await click(334, 424, 'room')
    await click(700, 419, 'power')
    await state('power', 'off')
    await snap('off')
    await click(688, 526, 'mac')
    await state('power', 'on')
    await back()
    await click(164, 233, 'room')
    await state('lamp', 'off')
    await state('lighting', 'day')
    await snap('lamp')
    await click(164, 233, 'room')
    await state('lamp', 'on')
    const pull = async (mode) => {
      await page.mouse.move(940, 223)
      await page.mouse.down()
      await page.mouse.move(940, 310, { steps: 3 })
      await page.mouse.up()
      await state('lighting', mode)
      await framed('room')
    }
    await click(940, 223, 'room')
    await state('lighting', 'day')
    await pull('evening')
    await snap('evening')
    await click(164, 233, 'room')
    await state('lamp', 'off')
    await snap('dark')
    await click(164, 233, 'room')
    await state('lamp', 'on')
    // Dragging the shade changes only the beam, dragging a joint moves its pivot.
    const pose = async () => (await scene.getAttribute('data-lamp-pose')).split(',').map(Number)
    const home = await pose()
    async function dragLamp(x, y, dx, dy) {
      const previous = await scene.getAttribute('data-lamp-pose')
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + dx, y + dy, { steps: 2 })
      await page.mouse.up()
      await page.waitForFunction(
        (old) => document.querySelector('#scene').dataset.lampPose !== old,
        previous,
      )
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      )
      await state('lamp', 'on')
      await state('view', 'room')
      return pose()
    }
    const aim = await dragLamp(164, 233, 52, -31)
    assert.deepEqual(aim.slice(0, 2), home.slice(0, 2))
    assert(aim[2] > home[2] && aim[3] < home[3])
    await snap('aim')
    const moved = await dragLamp(80, 252, 53, -20)
    assert.deepEqual(moved.slice(2), aim.slice(2))
    assert(moved[0] > home[0] && moved[1] > home[1])
    await snap('move')
    await page.locator('[data-for="resetLamp"]').evaluate((b) => b.click())
    await state('lampPose', home.map((n) => n.toFixed(3)).join(','))
    await pull('day')
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => {
    const canvas = document.getElementById('scene')
    return canvas.clientWidth === 390 && canvas.width < canvas.height
  })
  await snap('mobile')
  await click(50, 580, 'rider')
  await snap('mobile-play')
  await click(342, 50, 'room')
  await click(199, 350, 'mac')
  await snap('mobile-crt')
  if (!process.env.RIDER_ONLY) {
    await click(325, 395)
    await state('app', 'Resume.pdf')
    await page.mouse.move(188, 459)
    await page.mouse.down()
    await page.mouse.move(182, 368, { steps: 2 })
    await page.mouse.up()
    await state('view', 'mac')
    await snap('mobile-pdf')
    await click(350, 301)
    await state('app', '')
  }
  await back()
  await page.mouse.move(367, 445)
  await page.mouse.down()
  await page.mouse.move(31, 445, { steps: 3 })
  await page.mouse.up()
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  )
  await click(283, 616, 'notebook')
  await snap('mobile-pad')
  await back()
  assert.deepEqual(errors, [])
  console.log(offline ? 'Standalone checks passed.' : 'Worker and studio checks passed.')
} finally {
  await browser.close()
}
