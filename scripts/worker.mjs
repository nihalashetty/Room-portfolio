import { build } from 'vite'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
const types = {
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.bin': 'application/octet-stream',
}
const files = {}
for (const path of readdirSync('dist', { recursive: true })) {
  if (types[extname(path)])
    files['/' + path] = [types[extname(path)], readFileSync('dist/' + path, 'base64')]
}
const result = await build({
  build: {
    write: false,
    lib: { entry: 'server/worker.js', formats: ['es'], fileName: 'index' },
    minify: true,
    copyPublicDir: false,
  },
})
mkdirSync('worker-build/server', { recursive: true })
writeFileSync(
  'worker-build/server/index.js',
  (result[0] ?? result).output[0].code.replace('__PORTFOLIO_FILES__', () => JSON.stringify(files)),
)
