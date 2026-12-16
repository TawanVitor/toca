import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, test } from 'node:test'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'

const projectId = 'demo-toca-rules'
const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')
let environment

before(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules },
  })
})

after(async () => {
  await environment?.cleanup()
})

beforeEach(async () => {
  await environment.clearFirestore()
  await environment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore()
    await setDoc(doc(database, 'houses/home'), {
      name: 'Casa',
      createdBy: 'owner',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    await setDoc(doc(database, 'houses/home/members/owner'), {
      uid: 'owner',
      role: 'owner',
      joinedAt: serverTimestamp(),
    })
    await setDoc(doc(database, 'houses/home/members/resident'), {
      uid: 'resident',
      role: 'member',
      joinedAt: serverTimestamp(),
    })
    await setDoc(doc(database, 'users/owner/houses/home'), {
      houseId: 'home',
      role: 'owner',
      joinedAt: serverTimestamp(),
    })
    await setDoc(doc(database, 'users/resident/houses/home'), {
      houseId: 'home',
      role: 'member',
      joinedAt: serverTimestamp(),
    })
    await setDoc(doc(database, 'houses/home/items/cafe'), {
      name: 'Café',
      category: 'Mercearia',
      status: 'tem',
      createdBy: 'resident',
      updatedBy: 'resident',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  })
})

test('blocks a non-member from reading a household item', async () => {
  const database = environment.authenticatedContext('outsider').firestore()
  await assertFails(getDoc(doc(database, 'houses/home/items/cafe')))
})

test('allows a member to create an item but blocks an outsider', async () => {
  const memberDatabase = environment.authenticatedContext('resident').firestore()
  await assertSucceeds(
    setDoc(doc(memberDatabase, 'houses/home/items/leite'), {
      name: 'Leite',
      category: 'Mercearia',
      status: 'tem',
      createdBy: 'resident',
      updatedBy: 'resident',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  )

  const outsiderDatabase = environment.authenticatedContext('outsider').firestore()
  await assertFails(
    setDoc(doc(outsiderDatabase, 'houses/home/items/farinha'), {
      name: 'Farinha',
      category: 'Mercearia',
      status: 'tem',
      createdBy: 'outsider',
      updatedBy: 'outsider',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  )
})

test('allows item creators and house owners to delete items, but blocks other members', async () => {
  const residentDatabase = environment.authenticatedContext('resident').firestore()
  await assertSucceeds(deleteDoc(doc(residentDatabase, 'houses/home/items/cafe')))

  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'houses/home/items/owner-item'), {
      name: 'Sabão',
      category: 'Limpeza',
      status: 'tem',
      createdBy: 'owner',
      updatedBy: 'owner',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  })

  await assertFails(
    deleteDoc(doc(residentDatabase, 'houses/home/items/owner-item')),
  )

  const ownerDatabase = environment.authenticatedContext('owner').firestore()
  await assertSucceeds(
    deleteDoc(doc(ownerDatabase, 'houses/home/items/owner-item')),
  )
})

test('allows a user to query only their own household index', async () => {
  const database = environment.authenticatedContext('resident').firestore()
  const ownHouses = collection(database, 'users/resident/houses')
  const snapshot = await assertSucceeds(getDocs(ownHouses))
  assert.equal(snapshot.size, 1)

  const otherHouses = collection(database, 'users/owner/houses')
  await assertFails(getDocs(otherHouses))
})

test('allows users to register and delete only their own Android push token', async () => {
  const residentDatabase = environment.authenticatedContext('resident').firestore()
  const residentToken = doc(residentDatabase, 'users/resident/devices/device-hash')
  await assertSucceeds(setDoc(residentToken, {
    token: 'fcm-registration-token',
    platform: 'android',
    updatedAt: serverTimestamp(),
  }))
  await assertFails(getDoc(residentToken))
  await assertSucceeds(deleteDoc(residentToken))

  const ownerDatabase = environment.authenticatedContext('owner').firestore()
  await assertFails(
    setDoc(doc(ownerDatabase, 'users/resident/devices/another-device'), {
      token: 'fcm-registration-token',
      platform: 'android',
      updatedAt: serverTimestamp(),
    }),
  )
})

test('allows a member to update an item status as themselves', async () => {
  const database = environment.authenticatedContext('resident').firestore()
  const batch = writeBatch(database)
  batch.update(doc(database, 'houses/home/items/cafe'), {
    status: 'pouco',
    updatedBy: 'resident',
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(database, 'houses/home/activity/activity-1'), {
    itemId: 'cafe',
    itemName: 'Café',
    status: 'pouco',
    actorUid: 'resident',
    actorName: 'Morador',
    createdAt: serverTimestamp(),
  })
  await assertSucceeds(batch.commit())
  const activity = await assertSucceeds(
    getDoc(doc(database, 'houses/home/activity/activity-1')),
  )
  assert.equal(activity.data().itemName, 'Café')
})

test('rejects activity entries without a matching item status update', async () => {
  const database = environment.authenticatedContext('resident').firestore()
  await assertFails(
    setDoc(doc(database, 'houses/home/activity/unmatched'), {
      itemId: 'cafe',
      itemName: 'Café',
      status: 'pouco',
      actorUid: 'resident',
      actorName: 'Morador',
      createdAt: serverTimestamp(),
    }),
  )

  const batch = writeBatch(database)
  batch.update(doc(database, 'houses/home/items/cafe'), {
    status: 'acabou',
    updatedBy: 'resident',
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(database, 'houses/home/activity/wrong-actor'), {
    itemId: 'cafe',
    itemName: 'Café',
    status: 'acabou',
    actorUid: 'owner',
    actorName: 'Responsável',
    createdAt: serverTimestamp(),
  })
  await assertFails(batch.commit())
})

test('rejects invalid statuses and attempts to attribute changes to another member', async () => {
  const database = environment.authenticatedContext('resident').firestore()
  const item = doc(database, 'houses/home/items/cafe')

  await assertFails(
    updateDoc(item, {
      status: 'quase',
      updatedBy: 'resident',
      updatedAt: serverTimestamp(),
    }),
  )
  await assertFails(
    updateDoc(item, {
      status: 'acabou',
      updatedBy: 'owner',
      updatedAt: serverTimestamp(),
    }),
  )
})

test('allows a user to join with a valid house invitation and display name', async () => {
  const ownerDatabase = environment.authenticatedContext('owner').firestore()
  const inviteHash = 'a'.repeat(64)
  await assertSucceeds(
    setDoc(doc(ownerDatabase, `houseInviteCodes/${inviteHash}`), {
      houseId: 'home',
      ownerUid: 'owner',
      createdAt: serverTimestamp(),
    }),
  )

  const residentDatabase = environment.authenticatedContext('new-resident').firestore()
  const join = writeBatch(residentDatabase)
  join.set(doc(residentDatabase, 'houses/home/members/new-resident'), {
    uid: 'new-resident',
    role: 'member',
    displayName: 'Ana',
    joinedAt: serverTimestamp(),
  })
  join.set(doc(residentDatabase, 'users/new-resident/houses/home'), {
    houseId: 'home',
    role: 'member',
    inviteHash,
    joinedAt: serverTimestamp(),
  })
  await assertSucceeds(join.commit())

  const member = await assertSucceeds(
    getDoc(doc(residentDatabase, 'houses/home/members/new-resident')),
  )
  assert.equal(member.data().displayName, 'Ana')
})

test('rejects joining without a valid invite and prevents access to stored invite codes', async () => {
  const ownerDatabase = environment.authenticatedContext('owner').firestore()
  await assertSucceeds(
    setDoc(doc(ownerDatabase, 'houseInviteCodes', 'a'.repeat(64)), {
      houseId: 'home',
      ownerUid: 'owner',
      createdAt: serverTimestamp(),
    }),
  )
  await assertSucceeds(
    setDoc(doc(ownerDatabase, 'houses/home/invite/current'), {
      code: 'b'.repeat(32),
      codeHash: 'a'.repeat(64),
      updatedAt: serverTimestamp(),
    }),
  )

  const residentDatabase = environment.authenticatedContext('resident').firestore()
  await assertFails(
    getDoc(doc(residentDatabase, 'houses/home/invite/current')),
  )

  const directAdd = writeBatch(ownerDatabase)
  directAdd.set(doc(ownerDatabase, 'houses/home/members/direct-add'), {
    uid: 'direct-add',
    role: 'member',
    displayName: 'Sem convite',
    joinedAt: serverTimestamp(),
  })
  directAdd.set(doc(ownerDatabase, 'users/direct-add/houses/home'), {
    houseId: 'home',
    role: 'member',
    joinedAt: serverTimestamp(),
  })
  await assertFails(directAdd.commit())

  const invalidJoin = writeBatch(residentDatabase)
  invalidJoin.set(doc(residentDatabase, 'houses/home/members/outsider'), {
    uid: 'outsider',
    role: 'member',
    displayName: 'Pessoa',
    joinedAt: serverTimestamp(),
  })
  invalidJoin.set(doc(residentDatabase, 'users/outsider/houses/home'), {
    houseId: 'home',
    role: 'member',
    inviteHash: 'c'.repeat(64),
    joinedAt: serverTimestamp(),
  })
  await assertFails(invalidJoin.commit())
})

test('allows members to update only their own display name', async () => {
  const residentDatabase = environment.authenticatedContext('resident').firestore()
  await assertSucceeds(
    updateDoc(doc(residentDatabase, 'houses/home/members/resident'), {
      displayName: 'João',
    }),
  )
  await assertFails(
    updateDoc(doc(residentDatabase, 'houses/home/members/owner'), {
      displayName: 'Outro nome',
    }),
  )
})

test('allows the owner to rotate the invite and invalidates the previous code', async () => {
  const ownerDatabase = environment.authenticatedContext('owner').firestore()
  const previousHash = 'a'.repeat(64)
  const nextHash = 'b'.repeat(64)
  await assertSucceeds(
    setDoc(doc(ownerDatabase, 'houseInviteCodes', previousHash), {
      houseId: 'home',
      ownerUid: 'owner',
      createdAt: serverTimestamp(),
    }),
  )
  await assertSucceeds(
    setDoc(doc(ownerDatabase, 'houses/home/invite/current'), {
      code: 'c'.repeat(32),
      codeHash: previousHash,
      updatedAt: serverTimestamp(),
    }),
  )

  const rotation = writeBatch(ownerDatabase)
  rotation.delete(doc(ownerDatabase, 'houseInviteCodes', previousHash))
  rotation.set(doc(ownerDatabase, 'houseInviteCodes', nextHash), {
    houseId: 'home',
    ownerUid: 'owner',
    createdAt: serverTimestamp(),
  })
  rotation.update(doc(ownerDatabase, 'houses/home/invite/current'), {
    code: 'd'.repeat(32),
    codeHash: nextHash,
    updatedAt: serverTimestamp(),
  })
  await assertSucceeds(rotation.commit())

  const residentDatabase = environment.authenticatedContext('resident').firestore()
  const oldInvite = await assertSucceeds(
    getDoc(doc(residentDatabase, 'houseInviteCodes', previousHash)),
  )
  assert.equal(oldInvite.exists(), false)
  const newInvite = await assertSucceeds(
    getDoc(doc(residentDatabase, 'houseInviteCodes', nextHash)),
  )
  assert.equal(newInvite.data().houseId, 'home')
})

test('requires owner member removal to delete both membership records', async () => {
  const ownerDatabase = environment.authenticatedContext('owner').firestore()
  const incompleteRemoval = writeBatch(ownerDatabase)
  incompleteRemoval.delete(doc(ownerDatabase, 'houses/home/members/resident'))
  await assertFails(incompleteRemoval.commit())

  const removal = writeBatch(ownerDatabase)
  removal.delete(doc(ownerDatabase, 'houses/home/members/resident'))
  removal.delete(doc(ownerDatabase, 'users/resident/houses/home'))
  await assertSucceeds(removal.commit())

  const residentDatabase = environment.authenticatedContext('resident').firestore()
  await assertFails(getDoc(doc(residentDatabase, 'houses/home')))
})

test('creates a household and its owner membership atomically', async () => {
  const database = environment.authenticatedContext('new-owner').firestore()
  const batch = writeBatch(database)

  batch.set(doc(database, 'houses/new-home'), {
    name: 'Nova casa',
    createdBy: 'new-owner',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(database, 'houses/new-home/members/new-owner'), {
    uid: 'new-owner',
    role: 'owner',
    displayName: 'Responsável',
    joinedAt: serverTimestamp(),
  })
  batch.set(doc(database, 'users/new-owner/houses/new-home'), {
    houseId: 'new-home',
    role: 'owner',
    joinedAt: serverTimestamp(),
  })

  await assertSucceeds(batch.commit())
})
