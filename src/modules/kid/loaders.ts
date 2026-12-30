import 'server-only'

import { cookies } from 'next/headers'

import { CLAIM_COOKIE } from './constants'
import { getSession, KidApiError, openClaim, resolveSessionId, type Session } from './service'

export type Player = { session: Session; challengeId: null } | { session: null; challengeId: string | null }

const noPlayer: Player = { session: null, challengeId: null }

export async function playerLoader(): Promise<Player> {
  const sealed = (await cookies()).get(CLAIM_COOKIE)?.value
  const claim = sealed ? openClaim(sealed) : null
  if (!claim) return noPlayer
  try {
    const sessionId = await resolveSessionId(claim)
    if (sessionId) return { session: await getSession(sessionId), challengeId: null }
  } catch (error) {
    // k-ID no longer knows the session or challenge, so the player goes through the gate again.
    if (error instanceof KidApiError && error.code === 'NOT_FOUND') return noPlayer
    throw error
  }
  return { session: null, challengeId: claim.type === 'challenge' && claim.emailed ? claim.id : null }
}
