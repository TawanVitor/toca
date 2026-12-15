import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from '@capacitor/core'

type InstalledVersion = {
  versionCode: number
  versionName: string
}

type InstallResult = {
  permissionRequired: boolean
}

type ApkUpdaterPlugin = {
  getInstalledVersion(): Promise<InstalledVersion>
  installUpdate(options: { url: string }): Promise<InstallResult>
  addListener(
    eventName: 'apkUpdateFailed' | 'apkUpdateReady',
    listener: (event: { message?: string }) => void,
  ): Promise<PluginListenerHandle>
}

export type AndroidUpdate = {
  versionCode: number
  versionName: string
  downloadUrl: string
  releaseNotes?: string
}

const ApkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater')
const defaultManifestUrl = 'https://toca-eta.vercel.app/android-update.json'

function isAndroidUpdate(value: unknown): value is AndroidUpdate {
  if (!value || typeof value !== 'object') return false
  const manifest = value as Record<string, unknown>
  return Number.isSafeInteger(manifest.versionCode)
    && typeof manifest.versionName === 'string'
    && typeof manifest.downloadUrl === 'string'
    && (
      manifest.releaseNotes === undefined
      || typeof manifest.releaseNotes === 'string'
    )
}

export async function checkAndroidUpdate(): Promise<AndroidUpdate | null> {
  if (Capacitor.getPlatform() !== 'android') return null
  const installed = await ApkUpdater.getInstalledVersion()
  const url = import.meta.env.VITE_ANDROID_UPDATE_MANIFEST_URL
    || defaultManifestUrl
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`Não foi possível verificar atualizações (${response.status}).`)
  }

  const manifest: unknown = await response.json()
  if (!isAndroidUpdate(manifest)) {
    throw new Error('O manifesto de atualização do Android está inválido.')
  }
  if (manifest.versionCode <= installed.versionCode) return null

  let downloadUrl: URL
  try {
    downloadUrl = new URL(manifest.downloadUrl)
  } catch {
    throw new Error('O manifesto de atualização não contém um link de APK válido.')
  }
  if (downloadUrl.protocol !== 'https:') {
    throw new Error('O link de atualização do APK deve usar HTTPS.')
  }

  return manifest
}

export function installAndroidUpdate(downloadUrl: string): Promise<InstallResult> {
  return ApkUpdater.installUpdate({ url: downloadUrl })
}

export function listenForAndroidUpdateFailure(
  listener: (message: string) => void,
): Promise<PluginListenerHandle> {
  return ApkUpdater.addListener('apkUpdateFailed', (event) => {
    listener(event.message || 'O download ou a instalação da atualização falhou.')
  })
}

export function listenForAndroidUpdateReady(
  listener: () => void,
): Promise<PluginListenerHandle> {
  return ApkUpdater.addListener('apkUpdateReady', listener)
}
