import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Settings } from '@/modules/kid/components'
import { playerLoader } from '@/modules/kid/loaders'

export default async function SettingsPage() {
  const { session } = await playerLoader()
  if (!session) redirect('/')

  return (
    <>
      <Link className="back" href="/">
        Back
      </Link>
      <Settings sessionId={session.sessionId} />
    </>
  )
}
