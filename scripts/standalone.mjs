import { build } from 'vite'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'

// Produce a file:// version in memory without replacing the hosted build.
const { output } = await build({
  mode: 'standalone',
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: 100000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const mime = {
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.bin': 'application/octet-stream',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
}
function dataURL(path) {
  return 'data:' + mime[extname(path)] + ';base64,' + readFileSync('public/' + path, 'base64')
}
const maps = Object.fromEntries(
  readdirSync('public/studio')
    .filter((name) => !name.endsWith('still.webp'))
    .map((name) => [name, dataURL('studio/' + name)]),
)
const chunks = output.filter((item) => item.type === 'chunk')
if (chunks.length !== 1) throw new Error('Expected one self-contained script')
const script = chunks[0].code.replaceAll('</script', '<\\/script')
const css = output
  .find((item) => item.fileName.endsWith('.css'))
  .source.replace(/url\(["']?\/(studio\/[^"')]+)["']?\)/g, (_, path) => 'url(' + dataURL(path) + ')')
const licenses = ['Caveat', 'Kalam']
  .map((font) => readFileSync('public/licenses/' + font + '.txt', 'utf8'))
  .join('\n')
const html = output
  .find((item) => item.fileName === 'index.html')
  .source.replace(/<link rel="preload"[^>]*>/, '')
  .replace('/mark.svg', dataURL('mark.svg'))
  .replace(
    '</body>',
    () => '<script id="font-licenses" type="text/plain">' + licenses + '</script></body>',
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () =>
      '<script id="studio-assets" type="application/json">' +
      JSON.stringify(maps) +
      '</script>' +
      '<script type="module">' +
      script +
      '</script>',
  )
mkdirSync('offline', { recursive: true })
writeFileSync('offline/Nihal-Shetty.html', html)
