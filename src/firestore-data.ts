import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './firebase-client'

export type ItemStatus = 'tem' | 'pouco' | 'acabou'
export type MemberRole = 'owner' | 'member'

export type ShoppingItem = {
  id: string
  name: string
  category: string
  status: ItemStatus
  createdBy: string
  updatedBy: string
}

export type HouseMembership = {
  id: string
  name: string
  role: MemberRole
}

export type HouseholdMember = {
  uid: string
  role: MemberRole
}

type ValueListener<T> = (value: T) => void
type ErrorListener = (error: Error) => void

function getDatabase(): Firestore {
  if (!db) {
    throw new Error('Configure o Firebase antes de usar os dados da casa.')
  }
  return db
}

async function deviceTokenId(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export async function saveAndroidDeviceToken(
  uid: string,
  token: string,
): Promise<void> {
  const id = await deviceTokenId(token)
  await setDoc(doc(getDatabase(), 'users', uid, 'devices', id), {
    token,
    platform: 'android',
    updatedAt: serverTimestamp(),
  })
}

export async function deleteAndroidDeviceToken(
  uid: string,
  token: string,
): Promise<void> {
  const id = await deviceTokenId(token)
  await deleteDoc(doc(getDatabase(), 'users', uid, 'devices', id))
}

function isItemStatus(value: unknown): value is ItemStatus {
  return value === 'tem' || value === 'pouco' || value === 'acabou'
}

function isMemberRole(value: unknown): value is MemberRole {
  return value === 'owner' || value === 'member'
}

export async function createHouse(name: string, user: User): Promise<void> {
  const database = getDatabase()
  const houseRef = doc(collection(database, 'houses'))
  const batch = writeBatch(database)

  batch.set(houseRef, {
    name: name.trim(),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(houseRef, 'members', user.uid), {
    uid: user.uid,
    role: 'owner',
    joinedAt: serverTimestamp(),
  })
  batch.set(doc(database, 'users', user.uid, 'houses', houseRef.id), {
    houseId: houseRef.id,
    role: 'owner',
    joinedAt: serverTimestamp(),
  })

  await batch.commit()
}

export function watchHouseMemberships(
  user: User,
  onValue: ValueListener<HouseMembership[]>,
  onError: ErrorListener,
): Unsubscribe {
  const database = getDatabase()
  const memberships = collection(database, 'users', user.uid, 'houses')
  let revision = 0

  return onSnapshot(
    memberships,
    (snapshot) => {
      const currentRevision = ++revision
      void Promise.all(
        snapshot.docs.map(async (membership) => {
          const role = membership.data().role
          if (!isMemberRole(role)) {
            throw new Error(`Papel de morador inválido na casa ${membership.id}.`)
          }

          const houseSnapshot = await getDoc(
            doc(database, 'houses', membership.id),
          )
          const name = houseSnapshot.data()?.name
          if (!houseSnapshot.exists() || typeof name !== 'string') {
            throw new Error(`Não foi possível carregar a casa ${membership.id}.`)
          }

          return { id: membership.id, name, role }
        }),
      ).then(
        (value) => {
          if (currentRevision === revision) onValue(value)
        },
        (error: unknown) => {
          if (currentRevision === revision) {
            onError(error instanceof Error ? error : new Error(String(error)))
          }
        },
      )
    },
    onError,
  )
}

export function watchHouseMembers(
  houseId: string,
  onValue: ValueListener<HouseholdMember[]>,
  onError: ErrorListener,
): Unsubscribe {
  return onSnapshot(
    collection(getDatabase(), 'houses', houseId, 'members'),
    (snapshot) => {
      try {
        const members = snapshot.docs.map((member) => {
          const role = member.data().role
          if (!isMemberRole(role)) {
            throw new Error(`Papel de morador inválido para ${member.id}.`)
          }
          return { uid: member.id, role }
        })
        onValue(members)
      } catch (error) {
        onError(error instanceof Error ? error : new Error(String(error)))
      }
    },
    onError,
  )
}

export function watchHouseItems(
  houseId: string,
  onValue: ValueListener<ShoppingItem[]>,
  onError: ErrorListener,
): Unsubscribe {
  return onSnapshot(
    collection(getDatabase(), 'houses', houseId, 'items'),
    (snapshot) => {
      try {
        const items = snapshot.docs.map((item) => {
          const data = item.data()
          if (
            typeof data.name !== 'string'
            || typeof data.category !== 'string'
            || typeof data.createdBy !== 'string'
            || typeof data.updatedBy !== 'string'
            || !isItemStatus(data.status)
          ) {
            throw new Error(`Dados inválidos para o item ${item.id}.`)
          }
          return {
            id: item.id,
            name: data.name,
            category: data.category,
            status: data.status,
            createdBy: data.createdBy,
            updatedBy: data.updatedBy,
          }
        })
        onValue(items)
      } catch (error) {
        onError(error instanceof Error ? error : new Error(String(error)))
      }
    },
    onError,
  )
}

export async function addHouseItem(
  houseId: string,
  name: string,
  category: string,
  userId: string,
): Promise<void> {
  await addDoc(collection(getDatabase(), 'houses', houseId, 'items'), {
    name: name.trim(),
    category,
    status: 'tem',
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function setHouseItemStatus(
  houseId: string,
  itemId: string,
  status: ItemStatus,
  userId: string,
  actorName: string,
): Promise<void> {
  const database = getDatabase()
  const itemRef = doc(database, 'houses', houseId, 'items', itemId)
  const itemSnapshot = await getDoc(itemRef)
  if (!itemSnapshot.exists()) {
    throw new Error(`O item ${itemId} não existe mais nesta casa.`)
  }

  const itemName = itemSnapshot.data().name
  if (typeof itemName !== 'string' || itemName.length === 0) {
    throw new Error(`O nome do item ${itemId} é inválido.`)
  }
  if (itemSnapshot.data().status === status) return

  const batch = writeBatch(database)
  batch.update(itemRef, {
    status,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(collection(database, 'houses', houseId, 'activity')), {
    itemId,
    itemName,
    status,
    actorUid: userId,
    actorName: actorName.trim().slice(0, 80) || 'Morador',
    createdAt: serverTimestamp(),
  })
  await batch.commit()
}

export async function addHouseMember(
  houseId: string,
  memberUid: string,
): Promise<void> {
  const database = getDatabase()
  const batch = writeBatch(database)
  batch.set(doc(database, 'houses', houseId, 'members', memberUid), {
    uid: memberUid,
    role: 'member',
    joinedAt: serverTimestamp(),
  })
  batch.set(doc(database, 'users', memberUid, 'houses', houseId), {
    houseId,
    role: 'member',
    joinedAt: serverTimestamp(),
  })
  await batch.commit()
}

export async function removeHouseMember(
  houseId: string,
  memberUid: string,
): Promise<void> {
  const database = getDatabase()
  const batch = writeBatch(database)
  batch.delete(doc(database, 'houses', houseId, 'members', memberUid))
  batch.delete(doc(database, 'users', memberUid, 'houses', houseId))
  await batch.commit()
}
