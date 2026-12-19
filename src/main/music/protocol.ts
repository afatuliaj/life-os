import { protocol, net } from 'electron'
import { pathToFileURL } from 'url'
import { existsSync } from 'fs'
import { resolveTrackPath } from './music'

// media://track/<encoded filename> -> local audio file in the music folder.
export function registerMediaProtocol(): void {
  protocol.handle('media', async (request) => {
    try {
      const url = new URL(request.url)
      const name = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      const filePath = resolveTrackPath(name)
      if (!existsSync(filePath)) return new Response('not found', { status: 404 })
      return net.fetch(pathToFileURL(filePath).toString())
    } catch (err) {
      console.error('[media] failed:', err)
      return new Response('error', { status: 500 })
    }
  })
}
