package com.parthipbinu.ponmudi;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;

/** Lets the one app the player chose in the share sheet read the one picture or clip they shared. Read only, nothing else is visible. */
public final class ShareProvider extends ContentProvider {
    static final String AUTHORITY = "com.parthipbinu.ponmudi.share";

    static Uri uriFor(String name) { return new Uri.Builder().scheme("content").authority(AUTHORITY).appendPath(name).build(); }

    private File file(Uri u) throws FileNotFoundException {
        String name = u.getLastPathSegment();
        if (!Pictures.good(name) || u.getPathSegments().size() != 1) throw new FileNotFoundException();
        File f = new File(Pictures.folder(getContext().getCacheDir()), name);
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override public String getType(Uri u) { String n = u.getLastPathSegment(); return Pictures.good(n) ? Pictures.typeOf(n) : null; }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] want, String where, String[] args, String order) {
        File f;
        try { f = file(u); } catch (FileNotFoundException e) { return null; }
        String[] cols = want != null ? want : new String[] { "_display_name", "_size" };
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) row[i] = "_display_name".equals(cols[i]) ? f.getName() : "_size".equals(cols[i]) ? (Object) Long.valueOf(f.length()) : null;
        MatrixCursor c = new MatrixCursor(cols, 1);
        c.addRow(row);
        return c;
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String where, String[] args) { return 0; }
    @Override public int update(Uri u, ContentValues v, String where, String[] args) { return 0; }
}
