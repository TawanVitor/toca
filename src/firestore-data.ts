import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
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
  displayName: string
  role: MemberRole
}

export type HouseInvite = {
  code: string
  codeHash: string
}

type ValueListener<T> = (value: T) => void
type ErrorListener = (error: Error) => void

function getDatabase(): Firestore {
  if (!db) {
    throw new Error('Configure o Firebase antes de usar os dados da casa.')
  }
  return db
}

async function sha256Id(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export async function saveAndroidDeviceToken(
  uid: string,
  token: string,
): Promise<void> {
  const id = await sha256Id(token)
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
  const id = await sha256Id(token)
  await deleteDoc(doc(getDatabase(), 'users', uid, 'devices', id))
}

function isItemStatus(value: unknown): value is ItemStatus {
  return value === 'tem' || value === 'pouco' || value === 'acabou'
}

function isMemberRole(value: unknown): value is MemberRole {
  return value === 'owner' || value === 'member'
}

export async function createHouse(
  name: string,
  user: User,
  displayName: string,
): Promise<void> {
  const database = getDatabase()
  const houseRef = doc(collection(database, 'houses'))
  const batch = writeBatch(database)
  const memberName = displayName.trim()
  if (!memberName) throw new Error('Informe seu nome antes de criar a casa.')

  batch.set(houseRef, {
    name: name.trim(),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(houseRef, 'members', user.uid), {
    uid: user.uid,
    role: 'owner',
    displayName: memberName,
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
          const displayName = member.data().displayName
          return {
            uid: member.id,
            displayName: typeof displayName === 'string' ? displayName : '',
            role,
          }
        })
        onValue(members)
      } catch (error) {
        onError(error instanceof Error ? error : new Error(String(error)))
      }
    },
    onError,
  )
}

export function watchHouseInvite(
  houseId: string,
  onValue: ValueListener<HouseInvite | null>,
  onError: ErrorListener,
): Unsubscribe {
  return onSnapshot(
    doc(getDatabase(), 'houses', houseId, 'invite', 'current'),
    (snapshot) => {
      if (!snapshot.exists()) {
        onValue(null)
        return
      }

      const data = snapshot.data()
      if (typeof data.code !== 'string' || typeof data.codeHash !== 'string') {
        onError(new Error('O convite desta casa está inválido.'))
        return
      }
      onValue({ code: data.code, codeHash: data.codeHash })
    },
    onError,
  )
}

function generateInviteCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export async function createHouseInvite(
  houseId: string,
  ownerUid: string,
): Promise<string> {
  const database = getDatabase()
  const inviteRef = doc(database, 'houses', houseId, 'invite', 'current')
  const currentInvite = await getDoc(inviteRef)
  const code = generateInviteCode()
  const codeHash = await sha256Id(code)
  const batch = writeBatch(database)
  const currentCodeHash = currentInvite.data()?.codeHash

  if (typeof currentCodeHash === 'string') {
    batch.delete(doc(database, 'houseInviteCodes', currentCodeHash))
  }
  batch.set(doc(database, 'houseInviteCodes', codeHash), {
    houseId,
    ownerUid,
    createdAt: serverTimestamp(),
  })
  batch.set(inviteRef, {
    code,
    codeHash,
    updatedAt: serverTimestamp(),
  })

  await batch.commit()
  return code
}

export async function joinHouseWithInvite(
  value: string,
  user: User,
  displayName: string,
): Promise<string> {
  const database = getDatabase()
  const code = value.trim().toLowerCase()
  if (!/^[0-9a-f]{32}$/.test(code)) {
    throw new Error('Confira o código de convite e tente novamente.')
  }

  const codeHash = await sha256Id(code)
  const inviteSnapshot = await getDoc(
    doc(database, 'houseInviteCodes', codeHash),
  )
  const houseId = inviteSnapshot.data()?.houseId
  if (!inviteSnapshot.exists() || typeof houseId !== 'string') {
    throw new Error('Código inválido ou expirado.')
  }

  const membershipRef = doc(database, 'users', user.uid, 'houses', houseId)
  if ((await getDoc(membershipRef)).exists()) {
    throw new Error('Você já faz parte desta casa.')
  }

  const memberName = displayName.trim()
  if (!memberName) throw new Error('Informe seu nome antes de entrar na casa.')
  const batch = writeBatch(database)
  batch.set(doc(database, 'houses', houseId, 'members', user.uid), {
    uid: user.uid,
    role: 'member',
    displayName: memberName,
    joinedAt: serverTimestamp(),
  })
  batch.set(membershipRef, {
    houseId,
    role: 'member',
    inviteHash: codeHash,
    joinedAt: serverTimestamp(),
  })
  await batch.commit()
  return houseId
}

export async function syncHouseMemberDisplayNames(
  uid: string,
  displayName: string,
): Promise<void> {
  const database = getDatabase()
  const memberships = await getDocs(collection(database, 'users', uid, 'houses'))
  await Promise.all(
    memberships.docs.map(async (membership) => {
      const memberRef = doc(database, 'houses', membership.id, 'members', uid)
      const memberSnapshot = await getDoc(memberRef)
      if (!memberSnapshot.exists()) {
        throw new Error(`O vínculo com a casa ${membership.id} não foi encontrado.`)
      }
      if (memberSnapshot.data().displayName !== displayName) {
        await updateDoc(memberRef, { displayName })
      }
    }),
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

export async function deleteHouseItem(
  houseId: string,
  itemId: string,
): Promise<void> {
  await deleteDoc(doc(getDatabase(), 'houses', houseId, 'items', itemId))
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

// A casa e o vínculo do responsável são apagados por último,
// para que seja possível tentar de novo se algo falhar no meio.
export async function deleteHouse(
  houseId: string,
  ownerUid: string,
): Promise<void> {
  const database = getDatabase()
  const houseRef = doc(database, 'houses', houseId)

  // 1. Invalida o convite para ninguém entrar durante a exclusão
  const inviteRef = doc(database, 'houses', houseId, 'invite', 'current')
  const invite = await getDocFromServer(inviteRef)
  if (invite.exists()) {
    const batch = writeBatch(database)
    const codeHash = invite.data().codeHash
    if (typeof codeHash === 'string') {
      batch.delete(doc(database, 'houseInviteCodes', codeHash))
    }
    batch.delete(inviteRef)
    await batch.commit()
  }

  // 2. Remove os outros moradores
  const members = await getDocsFromServer(
    collection(database, 'houses', houseId, 'members'),
  )
  for (const member of members.docs) {
    if (member.id !== ownerUid) await removeHouseMember(houseId, member.id)
  }

  // 3. Apaga itens e histórico (um lote aceita no máximo 500 operações)
  for (const name of ['items', 'activity']) {
    const snapshot = await getDocsFromServer(
      collection(database, 'houses', houseId, name),
    )
    for (let start = 0; start < snapshot.docs.length; start += 400) {
      const batch = writeBatch(database)
      snapshot.docs.slice(start, start + 400).forEach((entry) => {
        batch.delete(entry.ref)
      })
      await batch.commit()
    }
  }

  // 4. Apaga a casa e o vínculo do responsável de uma só vez
  const batch = writeBatch(database)
  batch.delete(houseRef)
  batch.delete(doc(database, 'houses', houseId, 'members', ownerUid))
  batch.delete(doc(database, 'users', ownerUid, 'houses', houseId))
  await batch.commit()
}
