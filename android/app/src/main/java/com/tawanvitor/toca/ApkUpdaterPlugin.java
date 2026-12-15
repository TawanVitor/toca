package com.tawanvitor.toca;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.database.Cursor;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {
    private static final String APK_MIME_TYPE = "application/vnd.android.package-archive";
    private BroadcastReceiver downloadReceiver;

    @PluginMethod
    public void getInstalledVersion(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(
                getContext().getPackageName(),
                0
            );
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject result = new JSObject();
            result.put("versionCode", versionCode);
            result.put("versionName", info.versionName);
            call.resolve(result);
        } catch (Exception exception) {
            call.reject("Não foi possível ler a versão instalada.", exception);
        }
    }

    @PluginMethod
    public void installUpdate(PluginCall call) {
        String url = call.getString("url");
        Uri apkUrl = url == null ? null : Uri.parse(url);
        if (apkUrl == null || !"https".equals(apkUrl.getScheme()) || apkUrl.getHost() == null) {
            call.reject("O link do APK deve ser um endereço HTTPS válido.");
            return;
        }

        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            getActivity().startActivity(settingsIntent);
            JSObject result = new JSObject();
            result.put("permissionRequired", true);
            call.resolve(result);
            return;
        }

        try {
            DownloadManager downloadManager = (DownloadManager) getContext()
                .getSystemService(Context.DOWNLOAD_SERVICE);
            DownloadManager.Request request = new DownloadManager.Request(apkUrl)
                .setTitle("Atualização do Toca")
                .setDescription("Baixando a nova versão do app.")
                .setMimeType(APK_MIME_TYPE)
                .setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                )
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(false)
                .setDestinationInExternalFilesDir(
                    getContext(),
                    Environment.DIRECTORY_DOWNLOADS,
                    "toca-update-" + System.currentTimeMillis() + ".apk"
                );

            long downloadId = downloadManager.enqueue(request);
            watchDownload(downloadManager, downloadId);
            JSObject result = new JSObject();
            result.put("permissionRequired", false);
            call.resolve(result);
        } catch (Exception exception) {
            call.reject("Não foi possível iniciar o download da atualização.", exception);
        }
    }

    private void watchDownload(DownloadManager downloadManager, long downloadId) {
        if (downloadReceiver != null) {
            getContext().unregisterReceiver(downloadReceiver);
        }

        downloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())
                    || intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != downloadId) {
                    return;
                }

                getContext().unregisterReceiver(this);
                downloadReceiver = null;
                openDownloadedApk(downloadManager, downloadId);
            }
        };
        ContextCompat.registerReceiver(
            getContext(),
            downloadReceiver,
            new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            ContextCompat.RECEIVER_EXPORTED
        );
    }

    private void openDownloadedApk(DownloadManager downloadManager, long downloadId) {
        try (Cursor cursor = downloadManager.query(
            new DownloadManager.Query().setFilterById(downloadId)
        )) {
            if (cursor == null || !cursor.moveToFirst()
                || cursor.getInt(cursor.getColumnIndexOrThrow(
                    DownloadManager.COLUMN_STATUS
                )) != DownloadManager.STATUS_SUCCESSFUL) {
                notifyListeners("apkUpdateFailed", new JSObject());
                return;
            }

            Uri apkUri = downloadManager.getUriForDownloadedFile(downloadId);
            if (apkUri == null) {
                notifyListeners("apkUpdateFailed", new JSObject());
                return;
            }

            notifyListeners("apkUpdateReady", new JSObject());
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, APK_MIME_TYPE);
            installIntent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK
            );
            getContext().startActivity(installIntent);
        } catch (Exception exception) {
            JSObject error = new JSObject();
            error.put("message", exception.getMessage());
            notifyListeners("apkUpdateFailed", error);
        }
    }
}
