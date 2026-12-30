'use client'

import { Card, StartOverButton } from '@/modules/kid/components'

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Card title="Something went wrong" text="We could not reach k-ID. Try again, or start over.">
      <div className="actions">
        <button type="button" className="button" onClick={() => retry()}>
          Try again
        </button>
        <StartOverButton onDone={retry} />
      </div>
    </Card>
  )
}
