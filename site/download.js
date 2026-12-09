import { open } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'

const archivePath = new URL('./private/clipex-main.zip', import.meta.url)

function isProfilePost(value) {
  const url = URL.parse(value ?? '')
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return
  if (!['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(url.hostname)) return
  return /^\/prvntwt_\/status\/[0-9]{1,19}\/?$/i.test(url.pathname)
}

export function skillDownload({ SKILL_ZIP_PATH = archivePath }) {
  return async (request, response, next) => {
    if (request.url !== '/api/skill-download') return next()

    response.setHeader('Cache-Control', 'no-store')
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' }).end()
      return
    }
    try {
      const chunks = []
      let size = 0
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > 2048) return response.writeHead(413, { Connection: 'close' }).end()
        chunks.push(chunk)
      }
      if (!isProfilePost(Buffer.concat(chunks).toString().trim())) {
        return response.writeHead(403).end()
      }

      const archive = await open(SKILL_ZIP_PATH, 'r')
      await using file = archive
      const info = await file.stat()
      if (!info.isFile()) return response.writeHead(503).end()
      response.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Length': info.size,
        'Content-Disposition': 'attachment; filename="clipex-skill.zip"',
      })
      await pipeline(file.createReadStream(), response)
    } catch {
      if (!response.headersSent) response.writeHead(503).end()
      else response.destroy()
    }
  }
}
