import { getStore, getDeployStore } from '@netlify/blobs'
import { emptyWorkbook, submitReview, workbookKey } from '../../server/reviews.js'

export const config = {
  path: ['/api/session', '/api/reviews'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 12 },
}

function json(status, data) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

// Match the workbook writer's conditional create / replace operations. A lost
// race tells the writer to read the latest version and append again.
function workbookStorage(store) {
  return {
    async get(key) {
      const file = await store.getWithMetadata(key, { type: 'arrayBuffer' })
      if (!file) return null
      if (!file.etag) throw new Error('Missing workbook version')
      return { etag: file.etag, arrayBuffer: async () => file.data }
    },
    async put(key, bytes, { onlyIf }) {
      const condition = onlyIf.etagMatches ? { onlyIfMatch: onlyIf.etagMatches } : { onlyIfNew: true }
      const result = await store.set(key, new Blob([bytes]), condition)
      return result.modified
    },
  }
}

export default async function guestbook(request, context) {
  const { pathname, origin } = new URL(request.url)
  const session = pathname === '/api/session'
  if (!session && pathname !== '/api/reviews') return json(404, {})
  if (request.method !== (session ? 'GET' : 'POST')) return json(405, {})
  try {
    // Preview submissions must never change the production workbook.
    const store = context.deploy.context === 'production'
      ? getStore({ name: 'guestbook', consistency: 'strong' })
      : getDeployStore({ consistency: 'strong' })
    if (session) {
      // Check storage before enabling Send. Only the first visit creates a file.
      if (!(await store.getMetadata(workbookKey))) {
        await store.set(workbookKey, new Blob([emptyWorkbook()]), { onlyIfNew: true })
      }
      return json(200, { canSubmit: true, owner: false })
    }
    return await submitReview(request, workbookStorage(store), origin)
  } catch {
    return json(503, { error: 'Review storage unavailable. Please retry.' })
  }
}
