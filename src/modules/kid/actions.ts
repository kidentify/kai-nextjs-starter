'use server'

import { cookies } from 'next/headers'

import { CLAIM_COOKIE } from './constants'
import { claim, type Claim, openClaim, sealClaim } from './service'

async function storeClaim(stored: Claim) {
  ;(await cookies()).set(CLAIM_COOKIE, sealClaim(stored), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
}

async function getClaim() {
  const sealed = (await cookies()).get(CLAIM_COOKIE)?.value
  return sealed ? openClaim(sealed) : null
}

export async function claimAction(claimToken: string) {
  await storeClaim(await claim(claimToken))
}

export async function markChallengeEmailedAction(challengeId: string) {
  const stored = await getClaim()
  if (stored?.type !== 'challenge' || stored.id !== challengeId) return
  await storeClaim({ ...stored, emailed: true })
}

export async function startOverAction() {
  ;(await cookies()).delete(CLAIM_COOKIE)
}
