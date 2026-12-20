import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { BlobsServer } from '@netlify/blobs/server'
import { getStore, setEnvironmentContext } from '@netlify/blobs'
import { unzipSync, strFromU8 } from 'fflate'
import guestbook from '../netlify/functions/guestbook.mjs'
import { workbookKey } from '../server/reviews.js'

const directory = await mkdtemp('node_modules/.test-blobs-')
const server = new BlobsServer({ directory, token: 'local-token' })
try {
  const { port } = await server.start()
  setEnvironmentContext({
    apiURL: 'http://127.0.0.1:' + port,
    siteID: 'local-site',
    deployID: '1234567890abcdef12345678',
    token: 'local-token',
  })
  const origin = 'https://studio.invalid'
  const note = { stars: 4, name: 'Guest', text: '=1+1 & 😀', id: crypto.randomUUID() }
  const run = (body, path = 'reviews', context = 'production', source = origin) =>
    guestbook(new Request(origin + '/api/' + path, {
      headers: {
        origin: source,
        'content-type': 'application/json',
        'oai-authenticated-user-id': 'forged',
        'oai-authenticated-user-email': 'owner@example.com',
      },
      method: body ? 'POST' : 'GET',
      body: body && JSON.stringify(body),
    }), { deploy: { context } })
  const session = await run(null, 'session')
  assert.deepEqual(await session.json(), { canSubmit: true, owner: false })
  assert.equal((await run(null)).status, 405)
  assert.equal((await run(note, 'reviews', 'production', 'https://elsewhere.invalid')).status, 403)
  assert.equal((await run({ ...note, text: 'x'.repeat(9000) })).status, 413)
  assert.equal((await run({ ...note, text: ' ' })).status, 400)
  assert.equal((await run(note, 'reviews', 'deploy-preview')).status, 201)
  assert.equal((await run(note)).status, 201)
  assert.equal((await run(note)).status, 200)
  assert.equal((await run({ ...note, id: crypto.randomUUID(), text: 'Second' })).status, 201)
  assert.equal((await run(null, 'session')).status, 200)
  const store = getStore({ name: 'guestbook', consistency: 'strong' })
  assert.equal((await store.set(workbookKey, 'stale', { onlyIfMatch: '"stale"' })).modified, false)
  const bytes = await store.get(workbookKey, { type: 'arrayBuffer' })
  const xml = strFromU8(unzipSync(new Uint8Array(bytes))['xl/worksheets/sheet1.xml'])
  assert.equal(xml.match(/<row /g).length, 3)
  assert(xml.includes('=1+1 &amp; 😀') && xml.includes('Second') && !xml.includes('<f>'))
  console.log('Netlify workbook, preview isolation, retries, stale writes and read restrictions passed.')
} finally {
  await server.stop()
  await rm(directory, { recursive: true, force: true })
}
