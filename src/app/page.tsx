import Link from 'next/link'

import { AgeGate, Card, StartOverButton } from '@/modules/kid/components'
import { playerLoader } from '@/modules/kid/loaders'

export default async function Home() {
  const { session, challengeId } = await playerLoader()
  if (!session) return <AgeGate challengeId={challengeId} />

  const chat = session.permissions.find((permission) => permission.name === 'text-chat-public')
  return (
    <Card title="You are in" text="Your server checked this session with k-ID before rendering the page.">
      <dl>
        <dt>Age status</dt>
        <dd>{session.ageStatus ?? 'Unknown'}</dd>
        <dt>Jurisdiction</dt>
        <dd>{session.jurisdiction ?? 'Unknown'}</dd>
        <dt>Public chat</dt>
        <dd>{chat?.enabled ? 'On' : 'Off'}</dd>
      </dl>
      <div className="actions">
        <Link className="button" href="/settings">
          Manage permissions
        </Link>
        <StartOverButton />
      </div>
    </Card>
  )
}
