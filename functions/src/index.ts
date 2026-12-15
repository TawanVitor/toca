import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { logger } from 'firebase-functions'
import { onDocumentUpdated } from 'firebase-functions/v2/firestore'

if (getApps().length === 0) {
  initializeApp()
}

const firestore = getFirestore()

export const notifyHouseholdWhenItemNeedsRestocking = onDocumentUpdated(
  {
    document: 'houses/{houseId}/items/{itemId}',
    region: 'southamerica-east1',
  },
  async (event) => {
    const change = event.data
    if (!change) return

    const before = change.before.data()
    const after = change.after.data()
    const status = after.status
    const actorUid = after.updatedBy

    if (
      before.status === status
      || (status !== 'pouco' && status !== 'acabou')
      || typeof actorUid !== 'string'
    ) {
      return
    }

    const { houseId, itemId } = event.params
    const members = await firestore
      .collection('houses')
      .doc(houseId)
      .collection('members')
      .get()
    const recipients = members.docs.filter((member) => member.id !== actorUid)
    const deviceSnapshots = await Promise.all(
      recipients.map((member) =>
        firestore.collection('users').doc(member.id).collection('devices').get(),
      ),
    )
    const devices = deviceSnapshots.flatMap((snapshot) =>
      snapshot.docs.map((device) => ({
        ref: device.ref,
        token: device.get('token'),
      })),
    )
    const tokenDevices = devices.filter(
      (device): device is typeof device & { token: string } =>
        typeof device.token === 'string' && device.token.length > 0,
    )

    if (tokenDevices.length === 0) return

    const itemName = typeof after.name === 'string' ? after.name : 'Um item'
    const title = status === 'acabou' ? 'Acabou em casa' : 'Está quase acabando'
    const body = `${itemName} ${status === 'acabou' ? 'acabou' : 'está acabando'}.`
    const messaging = getMessaging()

    for (let offset = 0; offset < tokenDevices.length; offset += 500) {
      const batch = tokenDevices.slice(offset, offset + 500)
      const response = await messaging.sendEachForMulticast({
        tokens: batch.map((device) => device.token),
        notification: { title, body },
        data: {
          title,
          body,
          url: `/?house=${encodeURIComponent(houseId)}&item=${encodeURIComponent(itemId)}`,
        },
        android: {
          priority: 'high',
        },
        webpush: {
          headers: { Urgency: 'high' },
        },
      })

      const staleDevices = response.responses.flatMap((result, index) => {
        const code = result.error?.code
        return code === 'messaging/registration-token-not-registered'
          || code === 'messaging/invalid-registration-token'
          ? [batch[index].ref]
          : []
      })

      if (staleDevices.length > 0) {
        const cleanup = firestore.batch()
        staleDevices.forEach((deviceRef) => cleanup.delete(deviceRef))
        await cleanup.commit()
      }
    }

    logger.info('Notificações da casa processadas.', {
      houseId,
      itemId,
      recipientCount: recipients.length,
      deviceCount: tokenDevices.length,
    })
  },
)
