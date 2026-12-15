import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeActivity, type ActivityEntry } from './activity'
import './ActivityBell.css'

type Props = {
  houseId: string | null
  uid: string
  onOpenItem?: (itemId: string) => void
}

const seenKey = (houseId: string, uid: string) =>
  `toca:activity-seen:${houseId}:${uid}`

function readSeen(houseId: string, uid: string): number {
  const seenAt = Number(localStorage.getItem(seenKey(houseId, uid)))
  return Number.isFinite(seenAt) ? seenAt : 0
}

function writeSeen(houseId: string, uid: string, value: number): void {
  localStorage.setItem(seenKey(houseId, uid), String(value))
}

function timeAgo(ms: number): string {
  const minutes = Math.round((Date.now() - ms) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.round(hours / 24)
  return days === 1 ? 'ontem' : `há ${days} dias`
}

function describe(entry: ActivityEntry, uid: string): string {
  const who = entry.actorUid === uid ? 'Você' : entry.actorName
  switch (entry.status) {
    case 'acabou':
      return `${who} avisou que ${entry.itemName} acabou`
    case 'pouco':
      return `${who} avisou que ${entry.itemName} está acabando`
    case 'tem':
      return `${who} marcou ${entry.itemName} como comprado`
  }
}

const statusLabels = {
  acabou: 'Acabou',
  pouco: 'Quase acabando',
  tem: 'Comprado',
} as const

export function ActivityBell({ houseId, uid, onOpenItem }: Props) {
  const [entries, setEntries] = useState<ActivityEntry[]>([])
  const [activityError, setActivityError] = useState('')
  const [open, setOpen] = useState(false)
  const [seenAt, setSeenAt] = useState(() =>
    houseId ? readSeen(houseId, uid) : 0,
  )
  const [highlightSince, setHighlightSince] = useState(Infinity)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!houseId) return
    return subscribeActivity(
      houseId,
      setEntries,
      (error) => setActivityError(error.message),
    )
  }, [houseId, uid])

  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])

  const unread = entries.filter(
    (entry) => entry.actorUid !== uid && entry.createdAt > seenAt,
  ).length

  const toggle = () => {
    if (!houseId) return
    if (!open) {
      setHighlightSince(seenAt)
      const now = Date.now()
      setSeenAt(now)
      writeSeen(houseId, uid, now)
    }
    setOpen((value) => !value)
  }

  if (!houseId) return null

  const label =
    unread > 0
      ? `Novidades da casa, ${unread} não ${unread === 1 ? 'lida' : 'lidas'}`
      : 'Novidades da casa'

  return (
    <div className="activity-bell" ref={rootRef}>
      <button
        type="button"
        className="activity-bell__button"
        onClick={toggle}
        aria-label={label}
        aria-expanded={open}
        aria-controls="activity-bell-panel"
        title="Novidades da casa"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            d="M12 3a6 6 0 0 0-6 6v3.6c0 .5-.2 1-.5 1.4L4 16.5V18h16v-1.5l-1.5-1.5c-.3-.4-.5-.9-.5-1.4V9a6 6 0 0 0-6-6Zm-2 17a2 2 0 0 0 4 0h-4Z"
            fill="currentColor"
          />
        </svg>
        {unread > 0 && (
          <span className="activity-bell__badge" aria-hidden="true">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <section
          id="activity-bell-panel"
          className="activity-bell__panel"
          role="dialog"
          aria-label="Últimas alterações da lista"
        >
          <h2 className="activity-bell__title">Últimas alterações</h2>
          {activityError ? (
            <p className="activity-bell__error" role="alert">
              Não foi possível carregar as atividades: {activityError}
            </p>
          ) : entries.length === 0 ? (
            <p className="activity-bell__empty">
              Nenhuma alteração por aqui. Quando alguém mudar um item, aparece aqui.
            </p>
          ) : (
            <ul className="activity-bell__list">
              {entries.map((entry) => {
                const isNew = entry.actorUid !== uid && entry.createdAt > highlightSince
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className={`activity-bell__entry${isNew ? ' is-new' : ''}`}
                      onClick={() => {
                        onOpenItem?.(entry.itemId)
                        close()
                      }}
                    >
                      <span
                        className={`activity-bell__dot activity-bell__dot--${entry.status}`}
                        aria-hidden="true"
                      />
                      <span className="activity-bell__text">
                        <span className="activity-bell__what">
                          {describe(entry, uid)}
                        </span>
                        <span className="activity-bell__meta">
                          {statusLabels[entry.status]}, {timeAgo(entry.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
