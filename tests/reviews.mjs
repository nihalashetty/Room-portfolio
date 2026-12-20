import { strict as assert } from 'node:assert'
import { reviews } from '../server/reviews.js'
import { unzipSync, strFromU8 } from 'fflate'
import { writeFile } from 'node:fs/promises'

export class MemoryBucket {
  files = new Map()
  async get(key) {
    const old = this.files.get(key)
    if (!old) return null
    const { body, etag } = old
    return { body, etag, arrayBuffer: async () => body.slice().buffer }
  }
  async put(key, body, { onlyIf }) {
    const current = this.files.get(key)
    if (onlyIf.etagDoesNotMatch === '*' ? current : current?.etag !== onlyIf.etagMatches) return null
    const record = { body, etag: crypto.randomUUID() }
    this.files.set(key, record)
    return record
  }
}
const owner = 'owner@example.com',
  visitor = 'visitor@example.com'
const env = { BUCKET: new MemoryBucket(), REVIEW_OWNER: owner }
function run(user, record, origin = 'https://test.invalid') {
  const headers = { 'content-type': 'application/json', origin }
  if (user)
    Object.assign(headers, {
      'oai-authenticated-user-id': 'test-' + user,
      'oai-authenticated-user-email': user,
    })
  return reviews(
    new Request('https://test.invalid/api/reviews', {
      headers,
      method: record ? 'POST' : 'GET',
      body: record ? JSON.stringify(record) : undefined,
    }),
    env,
  )
}
assert.equal((await run(null)).status, 401)
assert.equal((await run(visitor)).status, 403)
const note = { name: 'Sam & Jo', text: '=SUM(1,2) <nice> 😀', stars: 4, id: crypto.randomUUID() }
assert.equal((await run(visitor, note, 'https://other.invalid')).status, 403)
assert.equal((await run(visitor, { ...note, text: '  ' })).status, 400)
assert.equal((await run(visitor, { ...note, stars: 6 })).status, 400)
const replies = await Promise.all(
  [note, ...[1, 2, 3, 4].map((i) => ({ ...note, id: crypto.randomUUID(), name: 'Visitor ' + i }))].map(
    (record) => run(visitor, record),
  ),
)
assert(replies.every((r) => r.status === 201))
assert.equal((await run(visitor, note)).status, 200)
const bytes = new Uint8Array(await (await run(owner)).arrayBuffer())
const xml = strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml'])
assert.equal(xml.match(/<row /g).length, 6)
assert(!xml.includes('<f>'))
assert(xml.includes('Sam &amp; Jo'))
assert(xml.includes('r="D6"'))
if (process.env.SAMPLE) await writeFile(process.env.SAMPLE, bytes)
console.log('Passed workbook, permissions, validation, retry and concurrent write checks.')
