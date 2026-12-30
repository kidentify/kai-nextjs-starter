export const kidHost = (key: string) =>
  key.includes('_live_') ? 'https://kai-api.k-id.com' : 'https://kai-api.test.k-id.com'

export const PERMISSIONS = [{ name: 'text-chat-public' }, { name: 'custom-username' }] as const

export const CLAIM_COOKIE = 'kid_claim'

export const KID_TIMEOUT_MS = 10_000
