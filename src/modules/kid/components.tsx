'use client'

import {
  KidAgeGate,
  KidAgeGateError,
  KidAgeGateFail,
  KidAgeGatePass,
  KidAgeGatePending,
  KidAgeGateProhibited,
  KidCoreProvider,
  KidSessionProvider,
  KidSettings,
  KidSettingsProvider,
  useKidAgeGate,
} from '@k-id/core-react'
import { useRouter } from 'next/navigation'
import { type ReactNode, useCallback, useEffect, useState, useTransition } from 'react'

import { claimAction, markChallengeEmailedAction, startOverAction } from './actions'
import { kidHost, PERMISSIONS } from './constants'

const publishableKey = process.env.NEXT_PUBLIC_KID_PUBLISHABLE_KEY ?? ''

const appearance = {
  variables: {
    colorPrimary: 'var(--accent)',
    colorOnPrimary: 'var(--on-accent)',
    colorText: 'var(--text)',
    colorTextMuted: 'var(--text-muted)',
    colorSurface: 'var(--surface)',
    colorSurfaceMuted: 'var(--surface-muted)',
    colorBorder: 'var(--border)',
    colorDanger: 'var(--danger)',
    fontFamily: 'var(--font)',
    radius: 'var(--radius)',
  },
}

const logFailure = (what: string) => (error: unknown) => console.error(`Could not ${what}`, error)

export function Providers({ children }: { children: ReactNode }) {
  if (!publishableKey) {
    return (
      <Card
        title="Missing publishable key"
        text="Set NEXT_PUBLIC_KID_PUBLISHABLE_KEY, then restart the dev server or rebuild: Next.js inlines it at build time."
      />
    )
  }
  return (
    <KidCoreProvider
      publishableKey={publishableKey}
      baseUrl={`${kidHost(publishableKey)}/fapi/v1`}
      appearance={appearance}
      declare={{ permissions: [...PERMISSIONS], supportEmail: process.env.NEXT_PUBLIC_KID_SUPPORT_EMAIL ?? '' }}
    >
      {children}
    </KidCoreProvider>
  )
}

export function AgeGate({ challengeId }: { challengeId: string | null }) {
  const router = useRouter()
  const [attempt, setAttempt] = useState(0)
  const [claimFailed, setClaimFailed] = useState(false)
  const onClaim = useCallback(
    (claimToken: string) => {
      claimAction(claimToken).then(
        () => router.refresh(),
        () => setClaimFailed(true),
      )
    },
    [router],
  )

  const startOver = () => {
    setClaimFailed(false)
    setAttempt((n) => n + 1)
  }

  if (claimFailed) {
    return (
      <Card title="Something went wrong" text="We could not check your age. Please try again.">
        <StartOverButton onDone={startOver} />
      </Card>
    )
  }

  return (
    <KidSessionProvider
      key={attempt}
      jurisdiction="auto"
      challengeId={(attempt === 0 && challengeId) || undefined}
      onClaim={onClaim}
      onChallenge={(id) => void markChallengeEmailedAction(id).catch(logFailure('save the consent request'))}
    >
      <KidAgeGate>
        <KidAgeGatePending>
          <Card
            title="Waiting for a grownup to approve"
            text="We emailed them a request. This page continues once they approve."
          >
            <StartOverButton onDone={startOver} />
          </Card>
        </KidAgeGatePending>
        <KidAgeGateProhibited>
          <Card title="Not available" text="Sorry, you are not old enough to use this app." />
        </KidAgeGateProhibited>
        <KidAgeGateFail>
          <Card title="Not approved" text="Your grownup did not approve, or the request expired.">
            <StartOverButton onDone={startOver} />
          </Card>
        </KidAgeGateFail>
        <KidAgeGateError>
          <Card title="Something went wrong" text="We could not check your age. Please try again.">
            <StartOverButton onDone={startOver} />
          </Card>
        </KidAgeGateError>
        <KidAgeGatePass>
          <SigningIn />
        </KidAgeGatePass>
      </KidAgeGate>
      <StartOverWhileAsking onDone={startOver} />
    </KidSessionProvider>
  )
}

function StartOverWhileAsking({ onDone }: { onDone: () => void }) {
  const { status, challengeId } = useKidAgeGate()
  if (status !== 'running' || !challengeId) return null
  return <StartOverButton onDone={onDone} link />
}

function SigningIn() {
  const router = useRouter()
  useEffect(() => router.refresh(), [router])
  return <Card title="Signing you in..." />
}

export function Card({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <section className="card">
      <h1>{title}</h1>
      {text && <p className="muted">{text}</p>}
      {children}
    </section>
  )
}

export function StartOverButton({ onDone, link = false }: { onDone?: () => void; link?: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [failed, setFailed] = useState(false)
  const startOver = () =>
    startTransition(async () => {
      try {
        await startOverAction()
      } catch (error) {
        logFailure('start over')(error)
        setFailed(true)
        return
      }
      setFailed(false)
      onDone?.()
      router.refresh()
    })
  return (
    <>
      <button type="button" className={link ? 'link' : 'button secondary'} disabled={pending} onClick={startOver}>
        Start over
      </button>
      {failed && (
        <p className="danger" role="alert">
          Could not start over. Please try again.
        </p>
      )}
    </>
  )
}

export function Settings({ sessionId }: { sessionId: string }) {
  return (
    <KidSettingsProvider sessionId={sessionId}>
      <KidSettings />
    </KidSettingsProvider>
  )
}
