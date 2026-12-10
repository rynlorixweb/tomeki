package com.rynlorixweb.tomeki;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "TomekiAndroid")
public class TomekiAndroidPlugin extends Plugin {
    @PluginMethod
    public void saveBackup(PluginCall call) {
        String path = call.getString("path", "");
        if (!path.matches("tomeki-backup-[0-9a-f-]{36}") || !backupFile(path).isFile()) {
            call.reject("Backup could not be prepared.");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mimeType", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "Tomeki.json"));
        try {
            startActivityForResult(call, intent, "writeBackup");
        } catch (ActivityNotFoundException e) {
            call.reject("No file picker is available.");
        }
    }

    @ActivityCallback
    private void writeBackup(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }

        getBridge().execute(() -> {
            File file = backupFile(call.getString("path", ""));
            try (FileInputStream input = new FileInputStream(file);
                 OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("File picker returned no output stream");
                byte[] buffer = new byte[65536];
                int read;
                while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            } catch (IOException | SecurityException e) {
                call.reject("Could not write the backup.", e);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    @PluginMethod
    public void browse(PluginCall call) {
        Uri url = Uri.parse(call.getString("url",""));
        if (url.getHost() == null || !("https".equals(url.getScheme()) || "http".equals(url.getScheme()))) {
            call.reject("Invalid website."); return;
        }
        startActivityForResult(call, new Intent(getActivity(),com.rynlorixweb.tomeki.sources.BrowserActivity.class).setData(url), "browserClosed");
    }

    @ActivityCallback
    private void browserClosed(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        JSObject page = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && data != null && data.getData() != null) {
            page.put("url", data.getDataString());
            page.put("title", data.getStringExtra(Intent.EXTRA_TITLE));
        }
        call.resolve(page);
    }

    @PluginMethod
    public void openExternal(PluginCall call) {
        Uri uri = Uri.parse(call.getString("url", ""));
        if ((!"https".equals(uri.getScheme()) && !"http".equals(uri.getScheme())) || uri.getHost() == null) {
            call.reject("Enter an HTTP or HTTPS link.");
            return;
        }

        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, uri));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No app can open this link.", e);
        }
    }

    private File backupFile(String path) {
        return new File(getContext().getCacheDir(), path);
    }
}
