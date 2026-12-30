import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

import { KID_TIMEOUT_MS, kidHost } from './constants'

export type Claim = {
  type: 'session' | 'challenge'
  id: string
  emailed?: boolean
}

export type Session = {
  sessionId: string
  status: 'ACTIVE'
  ageStatus?: string
  jurisdiction?: string
  permissions: { name: string; enabled: boolean; managedBy?: 'PLAYER' | 'GUARDIAN' | 'PROHIBITED' }[]
}

export class KidApiError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(status: number, code: string | undefined, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function requireEnv(name: 'KID_SECRET_KEY' | 'KID_COOKIE_SECRET') {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

function parseErrorCode(body: string) {
  try {
    return (JSON.parse(body) as { error?: string }).error
  } catch {
    return undefined
  }
}

async function callKid<T>(path: string, init?: RequestInit): Promise<T> {
  const key = requireEnv('KID_SECRET_KEY')
  const res = await fetch(`${kidHost(key)}/api/v1${path}`, {
    ...init,
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(KID_TIMEOUT_MS),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new KidApiError(res.status, parseErrorCode(body), `k-ID ${path} responded ${res.status}: ${body}`)
  }
  return (await res.json()) as T
}

export async function claim(claimToken: string): Promise<Claim> {
  const res = await callKid<{ type: Claim['type']; sessionId?: string; challengeId?: string }>('/client/claim', {
    method: 'POST',
    body: JSON.stringify({ claimToken }),
  })
  const id = res.type === 'session' ? res.sessionId : res.challengeId
  if (!id) throw new Error(`k-ID claim returned a ${res.type} without its id`)
  return { type: res.type, id }
}

export const getChallengeStatus = (challengeId: string) =>
  callKid<{ status: 'PASS' | 'FAIL' | 'PENDING' | 'IN_PROGRESS'; sessionId?: string }>(
    `/challenge/get-status?challengeId=${encodeURIComponent(challengeId)}`,
  )

export async function resolveSessionId(stored: Claim): Promise<string | null> {
  if (stored.type === 'session') return stored.id
  const challenge = await getChallengeStatus(stored.id)
  return challenge.status === 'PASS' ? (challenge.sessionId ?? null) : null
}

export const getSession = (sessionId: string) =>
  callKid<Session>(`/session/get?sessionId=${encodeURIComponent(sessionId)}`)

// The cookie names a session or challenge, so it is signed: the browser must not choose which one it is.
const signClaim = (value: string) =>
  createHmac('sha256', requireEnv('KID_COOKIE_SECRET')).update(value).digest('base64url')

export function sealClaim(claim: Claim) {
  const value = Buffer.from(JSON.stringify(claim)).toString('base64url')
  return `${value}.${signClaim(value)}`
}

export function openClaim(sealed: string): Claim | null {
  const [value, signature] = sealed.split('.')
  if (!value || !signature) return null
  const expected = Buffer.from(signClaim(value))
  const actual = Buffer.from(signature)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
  return JSON.parse(Buffer.from(value, 'base64url').toString()) as Claim
}
