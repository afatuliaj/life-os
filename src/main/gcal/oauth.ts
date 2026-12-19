// Minimal Google OAuth (installed-app / refresh-token flow) using fetch — no SDK.
// The one-time interactive consent is done by scripts/gcal-auth.mjs, which writes
// gcal_token.json. This module only refreshes the short-lived access token.
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { getGcalClientPath, getGcalTokenPath } from '../config/env'

interface OAuthClient {
  client_id: string
  client_secret: string
  token_uri: string
  auth_uri: string
}

export interface StoredToken {
  access_token: string
  refresh_token: string
  expiry: number // epoch ms
  email?: string | null
  scope?: string
  token_type?: string
}

export function loadClient(): OAuthClient | null {
  const p = getGcalClientPath()
  if (!existsSync(p)) return null
  try {
    const j = JSON.parse(readFileSync(p, 'utf-8'))
    const c = j.installed ?? j.web
    if (!c?.client_id) return null
    return {
      client_id: c.client_id,
      client_secret: c.client_secret,
      token_uri: c.token_uri ?? 'https://oauth2.googleapis.com/token',
      auth_uri: c.auth_uri ?? 'https://accounts.google.com/o/oauth2/auth'
    }
  } catch {
    return null
  }
}

export function loadToken(): StoredToken | null {
  const p = getGcalTokenPath()
  if (!existsSync(p)) return null
  try {
    return JSON.parse(readFileSync(p, 'utf-8')) as StoredToken
  } catch {
    return null
  }
}

export function saveToken(t: StoredToken): void {
  writeFileSync(getGcalTokenPath(), JSON.stringify(t, null, 2), 'utf-8')
}

let cached: { token: string; expiry: number } | null = null

// Return a valid access token, refreshing via the stored refresh token if needed.
export async function getAccessToken(): Promise<string | null> {
  const now = Date.now()
  if (cached && cached.expiry - 60_000 > now) return cached.token

  const client = loadClient()
  const stored = loadToken()
  if (!client || !stored?.refresh_token) return null

  if (stored.access_token && stored.expiry - 60_000 > now) {
    cached = { token: stored.access_token, expiry: stored.expiry }
    return stored.access_token
  }

  const body = new URLSearchParams({
    client_id: client.client_id,
    client_secret: client.client_secret,
    refresh_token: stored.refresh_token,
    grant_type: 'refresh_token'
  })
  const res = await fetch(client.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  })
  if (!res.ok) {
    console.error('[gcal] token refresh failed:', res.status, await res.text().catch(() => ''))
    return null
  }
  const j: any = await res.json()
  const expiry = now + (j.expires_in ?? 3600) * 1000
  saveToken({ ...stored, access_token: j.access_token, expiry })
  cached = { token: j.access_token, expiry }
  return j.access_token
}
