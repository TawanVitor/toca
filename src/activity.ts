import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
} from 'firebase/firestore'
import { db } from './firebase-client'
import type { ItemStatus } from './firestore-data'

export type ActivityEntry = {
  id: string
  itemId: string
  itemName: string
  status: ItemStatus
  actorUid: string
  actorName: string
  createdAt: number
}

function isItemStatus(value: unknown): value is ItemStatus {
  return value === 'tem' || value === 'pouco' || value === 'acabou'
}

function getCreatedAt(value: unknown): number {
  if (
    value
    && typeof value === 'object'
    && 'toMillis' in value
    && typeof value.toMillis === 'function'
  ) {
    return value.toMillis()
  }
  return Date.now()
}

export function subscribeActivity(
  houseId: string,
  onChange: (entries: ActivityEntry[]) => void,
  onError: (error: Error) => void,
  max = 20,
): Unsubscribe {
  if (!db) {
    throw new Error('Configure o Firebase antes de carregar as atividades.')
  }

  const activityQuery = query(
    collection(db, 'houses', houseId, 'activity'),
    orderBy('createdAt', 'desc'),
    limit(max),
  )

  return onSnapshot(
    activityQuery,
    (snapshot) => {
      try {
        const entries = snapshot.docs.map((entry) => {
          const data = entry.data({ serverTimestamps: 'estimate' })
          if (
            typeof data.itemId !== 'string'
            || typeof data.itemName !== 'string'
            || !isItemStatus(data.status)
            || typeof data.actorUid !== 'string'
            || typeof data.actorName !== 'string'
          ) {
            throw new Error(`Dados inválidos para a atividade ${entry.id}.`)
          }
          return {
            id: entry.id,
            itemId: data.itemId,
            itemName: data.itemName,
            status: data.status,
            actorUid: data.actorUid,
            actorName: data.actorName,
            createdAt: getCreatedAt(data.createdAt),
          }
        })
        onChange(entries)
      } catch (error) {
        onError(error instanceof Error ? error : new Error(String(error)))
      }
    },
    onError,
  )
}
