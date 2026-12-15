import {
  Capacitor,
  type PluginListenerHandle,
} from '@capacitor/core'
import {
  PushNotifications,
} from '@capacitor/push-notifications'
import {
  deleteAndroidDeviceToken,
  saveAndroidDeviceToken,
} from './firestore-data'

const deviceTokenKey = (uid: string) => `toca:android-push-token:${uid}`

export function isAndroidApp(): boolean {
  return Capacitor.getPlatform() === 'android'
}

export async function registerAndroidPush(
  uid: string,
  requestPermission: boolean,
): Promise<boolean> {
  if (!isAndroidApp()) return false

  let permission = await PushNotifications.checkPermissions()
  if (permission.receive !== 'granted') {
    if (!requestPermission) return false
    permission = await PushNotifications.requestPermissions()
    if (permission.receive !== 'granted') {
      throw new Error('A permissão para notificações não foi concedida.')
    }
  }

  let registrationListener: PluginListenerHandle | undefined
  let errorListener: PluginListenerHandle | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined

  try {
    let resolveToken: (token: string) => void = () => {}
    let rejectToken: (error: Error) => void = () => {}
    const tokenResult = new Promise<string>((resolve, reject) => {
      resolveToken = resolve
      rejectToken = reject
    })
    registrationListener = await PushNotifications.addListener(
      'registration',
      (registration) => resolveToken(registration.value),
    )
    errorListener = await PushNotifications.addListener(
      'registrationError',
      (error) => rejectToken(new Error(error.error)),
    )
    timeout = setTimeout(
      () => rejectToken(new Error('O Firebase não retornou o token de notificações.')),
      20_000,
    )
    try {
      await PushNotifications.register()
    } catch (error) {
      rejectToken(
        error instanceof Error ? error : new Error(String(error)),
      )
    }
    const token = await tokenResult

    await saveAndroidDeviceToken(uid, token)
    localStorage.setItem(deviceTokenKey(uid), token)
    return true
  } finally {
    if (timeout) clearTimeout(timeout)
    await Promise.all([
      registrationListener?.remove(),
      errorListener?.remove(),
    ])
  }
}

export async function unregisterAndroidPush(uid: string): Promise<void> {
  const token = localStorage.getItem(deviceTokenKey(uid))
  if (token) {
    await deleteAndroidDeviceToken(uid, token)
    localStorage.removeItem(deviceTokenKey(uid))
  }
  if (isAndroidApp()) {
    await PushNotifications.unregister()
  }
}
