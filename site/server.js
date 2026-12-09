import { createServer } from 'node:http'
import { open } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { skillDownload } from './download.js'

const dist = fileURLToPath(new URL('./dist', import.meta.url))
const download = skillDownload(process.env)
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
}

async function serveSite(request, response) {
  try {
    const { pathname } = new URL(request.url, 'http://localhost')
    const path = resolve(dist, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`)
    const type = contentTypes[extname(path)]
    if (!path.startsWith(dist + sep) || !type) return response.writeHead(404).end()
    if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405, { Allow: 'GET, HEAD' }).end()

    await using file = await open(path, 'r')
    const info = await file.stat()
    if (!info.isFile()) return response.writeHead(404).end()
    const headers = { 'Content-Type': type, 'Content-Length': info.size }
    const range = type === 'video/mp4' && request.headers.range?.match(/^bytes=(\d*)-(\d*)$/)
    if (type === 'video/mp4') headers['Accept-Ranges'] = 'bytes'
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]))
      const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1
      if (start > end) return response.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end()
      response.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${start}-${end}/${info.size}`,
        'Content-Length': end - start + 1,
      })
      if (request.method === 'HEAD') return response.end()
      await pipeline(file.createReadStream({ start, end }), response)
      return
    }
    response.writeHead(200, headers)
    if (request.method === 'HEAD') return response.end()
    await pipeline(file.createReadStream(), response)
  } catch {
    if (!response.headersSent) response.writeHead(404).end()
    else response.destroy()
  }
}

createServer((request, response) => download(request, response, () => serveSite(request, response)))
  .listen(process.env.PORT || 4173)
