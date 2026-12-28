package io.github.misterpicklestudios.cleverhour;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.FileProvider;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Updates the app outside Google Play. Android itself refuses any file that is not signed with our key.
 * Remove this plugin and its two permissions before publishing on Google Play, which does not allow it.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final String SOURCE = "https://github.com/misterpicklestudios/cleverhour/releases/download/";
    /** Only used by apps that were installed under the first id. */
    private static final String SERVER = "https://clever-hour.misterpicklestudios.workers.dev/u/";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private volatile File ready;

    /** Downloads the new version and checks it. Resolves when it can be installed. */
    @PluginMethod
    public void prepare(PluginCall call) {
        String url = call.getString("url", "");
        String sha256 = call.getString("sha256", "");
        if (!(url.startsWith(SOURCE) || url.startsWith(SERVER)) || !sha256.matches("[0-9a-f]{64}")) {
            call.reject("Unknown source");
            return;
        }
        new Thread(() -> {
            try {
                File folder = new File(getContext().getCacheDir(), "updates");
                File file = new File(folder, sha256.substring(0, 16) + ".apk");
                if (!file.exists() || !sha256.equals(hash(file))) {
                    File[] old = folder.listFiles();
                    if (old != null) for (File f : old) f.delete();
                    folder.mkdirs();
                    File part = new File(folder, "download.part");
                    download(url, part);
                    if (!sha256.equals(hash(part))) throw new IOException("The download is damaged");
                    if (!part.renameTo(file)) throw new IOException("Cannot store the download");
                }
                ready = file;
                call.resolve();
            } catch (Exception e) {
                call.reject("Update failed: " + e.getMessage(), e);
            }
        }).start();
    }

    /** Opens Android's own install screen. It also asks for the permission the first time. */
    @PluginMethod
    public void install(PluginCall call) {
        if (ready == null) {
            call.reject("Nothing to install");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", ready);
        Intent intent = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("Cannot open the installer", e);
        }
    }

    /** Installs without questions once the player has left the app. Android 12 or newer, after one normal update. */
    @PluginMethod
    public void installLater(PluginCall call) {
        call.resolve();
        if (ready == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        if (!getContext().getPackageManager().canRequestPackageInstalls()) return;
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(() -> new Thread(this::installQuietly).start(), 1500);
    }

    /** The player is back already: leave the app alone. */
    @Override
    protected void handleOnResume() {
        handler.removeCallbacksAndMessages(null);
    }

    private void installQuietly() {
        File file = ready;
        if (file == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        Context context = getContext();
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        try {
            // Attempts that Android wanted to ask a question about are still waiting there.
            for (PackageInstaller.SessionInfo old : installer.getMySessions()) installer.abandonSession(old.getSessionId());
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(context.getPackageName());
            params.setSize(file.length());
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(id)) {
                try (InputStream in = new FileInputStream(file); OutputStream out = session.openWrite("app", 0, file.length())) {
                    copy(in, out);
                    session.fsync(out);
                }
                // Nobody listens to the answer: on success this process ends, otherwise the notice in the app stays.
                Intent answer = new Intent(context.getPackageName() + ".UPDATED").setPackage(context.getPackageName());
                session.commit(PendingIntent.getBroadcast(context, id, answer, PendingIntent.FLAG_MUTABLE).getIntentSender());
            }
        } catch (IOException | RuntimeException e) {
            Logger.error("Quiet update failed", e);
        }
    }

    private static void download(String url, File to) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(30_000);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(to)) {
                copy(in, out);
            }
        } finally {
            connection.disconnect();
        }
    }

    private static String hash(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[65536];
        try (InputStream in = new FileInputStream(file)) {
            for (int n; (n = in.read(buffer)) > 0; ) digest.update(buffer, 0, n);
        }
        StringBuilder text = new StringBuilder();
        for (byte b : digest.digest()) text.append(String.format("%02x", b));
        return text.toString();
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[65536];
        for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
    }
}
