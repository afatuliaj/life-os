// One-time Google Calendar authorisation for Life OS.
// Run once:  node scripts/gcal-auth.mjs
// Grants read-only Calendar access and writes .secrets/credentials/gcal_token.json.
import http from 'node:http'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { URL } from 'node:url'
import { exec } from 'node:child_process'
import { dirname, join, parse, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

function findSecretsDir(start) {
  let current = resolve(start)
  const root = parse(current).root
  while (current !== root) {
    const candidate = join(current, '.secrets', 'credentials')
    if (existsSync(candidate)) return candidate
    current = dirname(current)
  }
  return join(resolve(start), '..', '.secrets', 'credentials')
}

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const CRED = findSecretsDir(SCRIPT_DIR)
const CLIENT_PATH = join(CRED, 'gmail_credentials.json')
const TOKEN_PATH = join(CRED, 'gcal_token.json')
const SCOPES = ['https://www.googleapis.com/auth/calendar.readonly']
const PORT = 4599
const REDIRECT = `http://localhost:${PORT}`

if (!existsSync(CLIENT_PATH)) {
  console.error(`Missing OAuth client at ${CLIENT_PATH}`)
  process.exit(1)
}
const raw = JSON.parse(readFileSync(CLIENT_PATH, 'utf-8'))
const c = raw.installed ?? raw.web
if (!c?.client_id) {
  console.error('OAuth client file has no installed/web client.')
  process.exit(1)
}

const authUrl = new URL(c.auth_uri ?? 'https://accounts.google.com/o/oauth2/auth')
authUrl.searchParams.set('client_id', c.client_id)
authUrl.searchParams.set('redirect_uri', REDIRECT)
authUrl.searchParams.set('response_type', 'code')
authUrl.searchParams.set('scope', SCOPES.join(' '))
authUrl.searchParams.set('access_type', 'offline')
authUrl.searchParams.set('prompt', 'consent')
if (process.env.GCAL_LOGIN_HINT) {
  authUrl.searchParams.set('login_hint', process.env.GCAL_LOGIN_HINT)
}

console.log('\n=== Life OS: Google Calendar authorisation ===\n')
console.log('Opening your browser. Sign in to your Google account and approve read-only Calendar access.')
console.log('If it does not open, paste this URL manually:\n')
console.log(authUrl.toString() + '\n')

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, REDIRECT)
  if (u.pathname !== '/' && u.pathname !== '') {
    res.end('')
    return
  }
  const code = u.searchParams.get('code')
  const err = u.searchParams.get('error')
  if (err) {
    res.end(`Authorisation error: ${err}`)
    console.error('Error:', err)
    process.exit(1)
  }
  if (!code) {
    res.end('Waiting for authorisation code…')
    return
  }
  try {
    const body = new URLSearchParams({
      code,
      client_id: c.client_id,
      client_secret: c.client_secret,
      redirect_uri: REDIRECT,
      grant_type: 'authorization_code'
    })
    const tk = await fetch(c.token_uri ?? 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    })
    const j = await tk.json()
    if (!j.refresh_token) {
      res.end('No refresh token returned. Revoke prior access at myaccount.google.com/permissions, then retry.')
      console.error('No refresh_token in response:', j)
      process.exit(1)
    }
    let email = null
    try {
      const cal = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary', {
        headers: { Authorization: `Bearer ${j.access_token}` }
      })
      if (cal.ok) email = (await cal.json()).id ?? null
    } catch {
      /* non-fatal: Calendar API may not be enabled yet */
    }
    const token = {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expiry: Date.now() + (j.expires_in ?? 3600) * 1000,
      scope: j.scope,
      token_type: j.token_type,
      email
    }
    writeFileSync(TOKEN_PATH, JSON.stringify(token, null, 2), 'utf-8')
    res.end('Life OS: Google Calendar connected. You can close this tab.')
    console.log(`\n✓ Saved token to ${TOKEN_PATH}${email ? ` (account: ${email})` : ''}`)
    if (!email) {
      console.log(
        '\n⚠ Could not read your primary calendar. If the app shows no events, enable the\n' +
          '  "Google Calendar API" in Google Cloud Console:\n' +
          '  https://console.cloud.google.com/apis/library/calendar-json.googleapis.com\n'
      )
    }
    setTimeout(() => process.exit(0), 500)
  } catch (e) {
    res.end('Token exchange failed: ' + e.message)
    console.error(e)
    process.exit(1)
  }
})

server.listen(PORT, () => {
  console.log(`Waiting for Google redirect on ${REDIRECT} …\n`)
  exec(`start "" "${authUrl.toString()}"`, () => {})
})
