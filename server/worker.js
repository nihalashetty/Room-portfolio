import { reviews } from './reviews.js'
const files = __PORTFOLIO_FILES__
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/api/session' || path === '/api/reviews') return reviews(request, env)
    const entry = files[path === '/' ? '/index.html' : path]
    if (!Array.isArray(entry)) return new Response('Not found', { status: 404 })
    const [type, payload] = entry
    let body
    if (Uint8Array.fromBase64) body = Uint8Array.fromBase64(payload)
    else {
      const raw = atob(payload)
      body = new Uint8Array(raw.length)
      for (let i = 0; i < raw.length; i++) body[i] = raw.charCodeAt(i)
    }
    return new Response(body, {
      headers: {
        'Content-Type': type,
        ...(type === 'application/pdf'
          ? { 'Content-Disposition': 'attachment; filename="Nihal_A_Shetty_Resume.pdf"' }
          : {}),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': path.startsWith('/assets/')
          ? 'private, max-age=31536000, immutable'
          : 'private, no-cache',
      },
    })
  },
}
