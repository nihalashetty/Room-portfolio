import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const sheet = 'xl/worksheets/sheet1.xml'
export const workbookKey = 'private/reviews.xlsx'
const contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const escapeXml = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/_x[0-9a-f]{4}_/gi, (v) => '_x005F_' + v.slice(1))

// Text is always written as literal spreadsheet strings, including leading =, + and @.
function row(i, values) {
  const cells = values.map((v, j) => {
    const ref = String.fromCharCode(65 + j) + i
    return typeof v === 'number'
      ? '<c r="' + ref + '"><v>' + v + '</v></c>'
      : '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + escapeXml(v) + '</t></is></c>'
  })
  return '<row r="' + i + '">' + cells.join('') + '</row>'
}
function template() {
  return {
    '[Content_Types].xml': strToU8(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/${sheet}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Reviews" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    [sheet]: strToU8(
      `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="2" width="29" customWidth="1"/><col min="3" max="3" width="14" customWidth="1"/><col min="4" max="4" width="98" customWidth="1"/><col min="5" max="5" width="39" hidden="1" customWidth="1"/></cols><sheetData>${row(1, ['Received (UTC)', 'Name', 'Stars', 'Review', 'Receipt'])}</sheetData></worksheet>`,
    ),
  }
}

export const emptyWorkbook = () => zipSync(template())
const response = (status, data) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
export async function reviews(request, env) {
  const identity = request.headers.get('oai-authenticated-user-id')
  const email = request.headers.get('oai-authenticated-user-email')
  const owner = Boolean(
    identity && env.REVIEW_OWNER && email?.toLowerCase() === env.REVIEW_OWNER.toLowerCase(),
  )
  if (new URL(request.url).pathname === '/api/session')
    return response(200, { owner, signedIn: !!identity })
  if (!identity) return response(401, { error: 'Sign in to leave a review.' })
  const bucket = env.BUCKET
  if (request.method === 'GET') {
    if (!owner) return response(403, { error: 'Owner only' })
    const latest = await bucket.get(workbookKey)
    return new Response(latest ? latest.body : emptyWorkbook(), {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': 'attachment; filename="Nihal-reviews.xlsx"',
        'Cache-Control': 'private, no-store',
      },
    })
  }
  return submitReview(request, bucket, new URL(request.url).origin)
}

// The public deployment only imports this write path. Never accept identity
// headers from the open internet or expose the workbook through the public API.
export async function submitReview(request, bucket, allowedOrigin) {
  if (request.method !== 'POST') return response(405, {})
  if (
    !allowedOrigin ||
    request.headers.get('Origin') !== allowedOrigin ||
    request.headers.get('content-type') !== 'application/json'
  )
    return response(403, {})
  if (Number(request.headers.get('content-length')) > 8192) return response(413, {})
  // Chunked requests can omit Content-Length. Bound the actual body as well.
  const reader = request.body?.getReader()
  if (!reader) return response(400, {})
  const bytes = new Uint8Array(8192)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > bytes.length) {
      reader.cancel().catch(() => {})
      return response(413, {})
    }
    bytes.set(value, size)
    size += value.length
  }
  let input
  try {
    input = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)))
  } catch {
    return response(400, {})
  }
  const clean = (v) =>
    typeof v === 'string' ? v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').trim() : ''
  const name = clean(input?.name),
    text = clean(input?.text),
    stars = input?.stars,
    id = input?.id
  if (
    !text ||
    text.length > 450 ||
    name.length > 42 ||
    !Number.isInteger(stars) ||
    stars < 1 ||
    stars > 5 ||
    typeof id !== 'string' ||
    !/^[0-9a-f-]{36}$/.test(id)
  )
    return response(400, { error: 'Check the review fields.' })
  // Conditional writes serialize competing appends. Re-read on conflict.
  for (let attempt = 0; attempt < 6; attempt++) {
    const latest = await bucket.get(workbookKey)
    const data = latest ? unzipSync(new Uint8Array(await latest.arrayBuffer())) : template()
    const xml = strFromU8(data[sheet])
    if (xml.includes('>' + id + '</t></is></c></row>')) return response(200, { saved: true })
    const index = Number(xml.slice(xml.lastIndexOf('<row r="') + 8).split('"')[0]) + 1
    if (!Number.isInteger(index) || index > 10000) return response(507, { error: 'Workbook full.' })
    data[sheet] = strToU8(
      xml.replace(
        '</sheetData>',
        () =>
          row(index, [new Date().toISOString(), name || 'Anonymous', stars, text, id]) + '</sheetData>',
      ),
    )
    const saved = await bucket.put(workbookKey, zipSync(data, { level: 2 }), {
      onlyIf: latest ? { etagMatches: latest.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType },
    })
    if (saved) return response(201, { saved: true })
  }
  return response(409, { error: 'Please retry.' })
}
