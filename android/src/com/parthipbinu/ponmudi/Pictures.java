package com.parthipbinu.ponmudi;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Photos and clips on their way out of the game, called from src/explore/share.js as window.PonmudiFiles.
 * The game hands a file over in pieces. It waits in the app's own cache until the player has shared or saved it.
 */
final class Pictures {
    private static final long BIGGEST = 64L * 1024 * 1024, KEEP = 24L * 3600 * 1000;
    private final Activity app;
    private final File dir;

    Pictures(Activity app) { this.app = app; this.dir = folder(app.getCacheDir()); }

    static File folder(File cache) { return new File(cache, "share"); }

    /** Only plain names of the kinds the game makes */
    static boolean good(String name) { return name != null && name.matches("[A-Za-z0-9_-]{1,80}\\.(jpg|mp4|webm)"); }

    static String typeOf(String name) { return name.endsWith(".jpg") ? "image/jpeg" : name.endsWith(".mp4") ? "video/mp4" : "video/webm"; }

    /** Returns the name to use for the file, or "" when it cannot be written */
    @JavascriptInterface
    public synchronized String begin(String name, String type) {
        if (!good(name) || (!dir.isDirectory() && !dir.mkdirs())) return "";
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) if (System.currentTimeMillis() - f.lastModified() > KEEP) f.delete();
        try { new FileOutputStream(new File(dir, name)).close(); return name; } catch (IOException e) { return ""; }
    }

    @JavascriptInterface
    public synchronized boolean add(String name, String base64) {
        if (!good(name)) return false;
        File f = new File(dir, name);
        if (!f.isFile() || f.length() > BIGGEST) return false;
        try {
            byte[] b = Base64.decode(base64, Base64.DEFAULT);
            FileOutputStream out = new FileOutputStream(f, true);
            try { out.write(b); } finally { out.close(); }
            return true;
        } catch (IOException e) { return false; } catch (IllegalArgumentException e) { return false; }
    }

    /** Into the phone's gallery, in an album called Ponmudi. Needs Android 10; before that it would need a storage permission, so the game offers sharing instead */
    @JavascriptInterface
    public boolean save(String name) {
        if (Build.VERSION.SDK_INT < 29 || !good(name)) return false;
        File f = new File(dir, name);
        if (!f.isFile() || f.length() == 0) return false;
        boolean film = !name.endsWith(".jpg");
        ContentResolver r = app.getContentResolver();
        ContentValues v = new ContentValues();
        v.put("_display_name", name);
        v.put("mime_type", typeOf(name));
        v.put("relative_path", film ? "Movies/Ponmudi" : "Pictures/Ponmudi");
        v.put("is_pending", 1);
        Uri to = null;
        try {
            to = r.insert(film ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (to == null) return false;
            InputStream in = new FileInputStream(f);
            try {
                OutputStream out = r.openOutputStream(to);
                if (out == null) throw new IOException("no stream");
                try { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); } finally { out.close(); }
            } finally { in.close(); }
            ContentValues done = new ContentValues();
            done.put("is_pending", 0);
            r.update(to, done, null, null);
            return true;
        } catch (Exception e) {
            if (to != null) try { r.delete(to, null, null); } catch (Exception gone) { /* nothing to tidy */ }
            return false;
        }
    }

    /** Android's own share sheet: WhatsApp, Instagram and whatever else is on the phone */
    @JavascriptInterface
    public boolean share(String name, String text) {
        if (!good(name) || !new File(dir, name).isFile()) return false;
        Uri u = ShareProvider.uriFor(name);
        final Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(typeOf(name));
        send.putExtra(Intent.EXTRA_STREAM, u);
        send.putExtra(Intent.EXTRA_TEXT, text);
        send.setClipData(ClipData.newRawUri("", u));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        final Intent sheet = Intent.createChooser(send, null);
        sheet.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        app.runOnUiThread(new Runnable() {
            @Override public void run() { try { app.startActivity(sheet); } catch (Exception e) { /* nothing to share with */ } }
        });
        return true;
    }
}
